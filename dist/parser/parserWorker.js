"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startParserWorker = startParserWorker;
const ruleRegistry_1 = require("../rules/ruleRegistry");
const ruleEngine_1 = require("./ruleEngine");
const productSchema_1 = require("../domain/productSchema");
const reports_1 = require("../domain/reports");
const metrics_1 = require("../monitoring/metrics");
const logger_1 = require("../util/logger");
async function startParserWorker(inputQueue, dlq, results, runReport, opts) {
    const log = (0, logger_1.createLogger)(opts?.logLevel ?? "info");
    inputQueue.subscribe(async (msg) => {
        const job = msg.payload;
        const startedAt = Date.now();
        log.info("PARSE_START", { domain: job.domain, url: job.url, hasNetwork: !!job.preExtractedProduct });
        // Nếu C đã extract được product thì validate luôn
        if (job.preExtractedProduct) {
            try {
                const product = productSchema_1.ProductSchema.parse(job.preExtractedProduct);
                results.push({ url: job.url, domain: job.domain, ok: true, source: "network" });
                runReport.passed += 1;
                metrics_1.metrics.passed += 1;
                if (product.price === 0) {
                    runReport.nullPrice += 1;
                    metrics_1.metrics.nullPrice += 1;
                }
                log.info("PARSE_OK_NETWORK", { domain: job.domain, url: job.url, ms: Date.now() - startedAt });
                return;
            }
            catch {
                // fallthrough: treat as parse failure and go normal path
                log.warn("PARSE_INVALID_NETWORK_PRODUCT", { domain: job.domain, url: job.url });
            }
        }
        const ruleConfig = await (0, ruleRegistry_1.loadLatestRuleConfig)(job.domain);
        if (!ruleConfig) {
            results.push({
                url: job.url,
                domain: job.domain,
                ok: false,
                errors: ["NO_RULE_CONFIG"],
            });
            runReport.failed += 1;
            metrics_1.metrics.failed += 1;
            runReport.failures.push(reports_1.UrlFailureSchema.parse({
                url: job.url,
                errors: [{ field: "rule", message: "Missing rule config" }],
            }));
            log.warn("PARSE_NO_RULE_CONFIG", { domain: job.domain, url: job.url });
            await dlq.publish({ url: job.url, domain: job.domain, html: job.html });
            return;
        }
        const partial = (0, ruleEngine_1.applyRuleConfig)(ruleConfig, {
            html: job.html,
            url: job.url,
        });
        try {
            const product = productSchema_1.ProductSchema.parse(partial);
            if (product.price === 0) {
                runReport.nullPrice += 1;
                metrics_1.metrics.nullPrice += 1;
            }
            results.push({ url: job.url, domain: job.domain, ok: true, source: "rule" });
            runReport.passed += 1;
            metrics_1.metrics.passed += 1;
            log.info("PARSE_OK_RULE", { domain: job.domain, url: job.url, ms: Date.now() - startedAt });
        }
        catch (err) {
            const errors = [];
            if (err && typeof err === "object" && "issues" in err) {
                const zErr = err;
                for (const issue of zErr.issues ?? []) {
                    errors.push(`${issue.path.join(".")}: ${issue.message}`);
                }
            }
            else {
                errors.push("UNKNOWN_VALIDATION_ERROR");
            }
            results.push({ url: job.url, domain: job.domain, ok: false, errors, source: "rule" });
            runReport.failed += 1;
            metrics_1.metrics.failed += 1;
            runReport.failures.push(reports_1.UrlFailureSchema.parse({
                url: job.url,
                errors: errors.map((e) => ({ field: "product", message: e })),
            }));
            log.warn("PARSE_FAIL_RULE", {
                domain: job.domain,
                url: job.url,
                ms: Date.now() - startedAt,
                errors: errors.slice(0, 5),
            });
            await dlq.publish({ url: job.url, domain: job.domain, html: job.html });
        }
    });
}
