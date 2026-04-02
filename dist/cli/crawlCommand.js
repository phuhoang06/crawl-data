"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const profiler_1 = require("../profiling/profiler");
const ruleCompiler_1 = require("../rules/ruleCompiler");
const ruleRegistry_1 = require("../rules/ruleRegistry");
const inMemoryQueue_1 = require("../queue/inMemoryQueue");
const fetchWorker_1 = require("../fetcher/fetchWorker");
const parserWorker_1 = require("../parser/parserWorker");
const metrics_1 = require("../monitoring/metrics");
const reports_1 = require("../domain/reports");
const circuitBreaker_1 = require("../monitoring/circuitBreaker");
const fallbackWorker_1 = require("../fallback/fallbackWorker");
const logger_1 = require("../util/logger");
function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        const part = argv[i];
        if (part.startsWith("--")) {
            const key = part.slice(2);
            const value = argv[i + 1];
            if (value && !value.startsWith("--")) {
                args[key] = value;
                i++;
            }
            else {
                args[key] = "true";
            }
        }
    }
    return args;
}
async function run() {
    const argv = process.argv.slice(2);
    const args = parseArgs(argv);
    const domain = args.domain;
    if (!domain) {
        // eslint-disable-next-line no-console
        console.error("Missing --domain");
        process.exit(1);
    }
    const mode = args.mode ?? "canary";
    const limit = parseInt(args.limit ?? "50", 10);
    const fallbackLimit = parseInt(args.fallbackLimit ?? "5", 10);
    const logLevel = (args.logLevel ?? "info");
    const log = (0, logger_1.createLogger)(logLevel);
    const sampleUrl = args.sampleUrl ?? `https://${domain}`;
    if (mode === "profiling") {
        const report = await (0, profiler_1.profileDomain)({
            domain,
            sampleUrls: [sampleUrl],
        });
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(report, null, 2));
        return;
    }
    const profilerReport = await (0, profiler_1.profileDomain)({
        domain,
        sampleUrls: [sampleUrl],
    });
    const ruleConfig = (0, ruleCompiler_1.compileRuleConfigFromProfiler)(profilerReport);
    await (0, ruleRegistry_1.saveRuleConfig)(ruleConfig);
    if (mode === "compile-rule") {
        // eslint-disable-next-line no-console
        console.log("Compiled RuleConfig:");
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(ruleConfig, null, 2));
        return;
    }
    (0, metrics_1.resetMetrics)();
    const fetchQueue = new inMemoryQueue_1.InMemoryQueue("fetch-jobs");
    const htmlQueue = new inMemoryQueue_1.InMemoryQueue("html");
    const dlq = new inMemoryQueue_1.InMemoryQueue("dlq");
    const parseResults = [];
    const now = new Date().toISOString();
    const runReport = reports_1.RunReportSchema.parse({
        domain,
        totalUrls: limit,
        passed: 0,
        failed: 0,
        nullPrice: 0,
        failures: [],
        startedAt: now,
        finishedAt: now,
    });
    log.info("RUN_START", { domain, mode, limit, sampleUrl, fallbackLimit, logLevel });
    await (0, fetchWorker_1.startFetchWorker)(fetchQueue, htmlQueue, {
        networkPilotLimitPerDomain: 20,
        networkRetries: 3,
        timeoutMs: 45_000,
        logLevel,
    });
    await (0, parserWorker_1.startParserWorker)(htmlQueue, dlq, parseResults, runReport, { logLevel });
    await (0, fallbackWorker_1.startFallbackWorker)(dlq, parseResults, runReport, fallbackLimit, { logLevel });
    const urls = [];
    for (let i = 0; i < limit; i++)
        urls.push(sampleUrl);
    for (const url of urls) {
        metrics_1.metrics.totalUrls += 1;
        log.debug("ENQUEUE", { domain, url, totalUrls: metrics_1.metrics.totalUrls });
        await fetchQueue.publish({ url, domain });
    }
    // simple wait; trong thực tế nên dùng signal hoàn thành
    await new Promise((resolve) => setTimeout(resolve, 60_000));
    runReport.finishedAt = new Date().toISOString();
    const breaker = (0, circuitBreaker_1.evaluateCircuit)(domain, runReport.passed, runReport.failed, runReport.nullPrice, {
        nullPriceThreshold: 0.3,
        minUrls: 10,
    });
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({
        mode,
        runReport,
        metrics: metrics_1.metrics,
        circuitBreaker: breaker,
        sample: parseResults.slice(0, 5),
    }, null, 2));
}
run().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
});
