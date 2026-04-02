import type { InMemoryQueue } from "../queue/inMemoryQueue";
import { loadLatestRuleConfig } from "../rules/ruleRegistry";
import { applyRuleConfig } from "./ruleEngine";
import { ProductSchema } from "../domain/productSchema";
import { UrlFailureSchema } from "../domain/reports";
import { metrics } from "../monitoring/metrics";
import type { HtmlJob } from "../fetcher/fetchWorker";
import type { FallbackJob } from "../fallback/fallbackWorker";
import { createLogger, type LogLevel } from "../util/logger";
import { extractHiddenNextJsProduct } from "../extractors/hiddenJsonExtractor";

export async function startParserWorker(
  inputQueue: InMemoryQueue<HtmlJob>,
  dlq: InMemoryQueue<FallbackJob>,
  results: Array<{ url: string; domain: string; ok: boolean; errors?: string[]; source?: string }>,
  extractedProducts: Array<any>,
  runReport: any,
  opts?: Partial<{ logLevel: LogLevel }>,
) {
  const log = createLogger(opts?.logLevel ?? "info");
  inputQueue.subscribe(async (msg) => {
    const job = msg.payload;
    const startedAt = Date.now();
    log.info("PARSE_START", { domain: job.domain, url: job.url, hasNetwork: !!job.preExtractedProduct });

    // Nếu C đã extract được product thì validate luôn
    if (job.preExtractedProduct) {
      try {
        const product = ProductSchema.parse(job.preExtractedProduct);
        results.push({ url: job.url, domain: job.domain, ok: true, source: "network" });
        extractedProducts.push(product);
        runReport.passed += 1;
        metrics.passed += 1;
        if (product.price === 0) {
          runReport.nullPrice += 1;
          metrics.nullPrice += 1;
        }
        log.info("PARSE_OK_NETWORK", { domain: job.domain, url: job.url, ms: Date.now() - startedAt });
        return;
      } catch {
        // fallthrough: treat as parse failure and go normal path
        log.warn("PARSE_INVALID_NETWORK_PRODUCT", { domain: job.domain, url: job.url });
      }
    }

    // THỬ TRÍCH XUẤT TỪ JSON ẨN TRONG HTML (Next.js / Shopify Headless) TRƯỚC
    const hiddenProduct = extractHiddenNextJsProduct(job.html, job.url);
    if (hiddenProduct) {
      try {
        results.push({ url: job.url, domain: job.domain, ok: true, source: "hidden_json" });
        extractedProducts.push(hiddenProduct);
        runReport.passed += 1;
        metrics.passed += 1;
        if (hiddenProduct.price === 0) {
          runReport.nullPrice += 1;
          metrics.nullPrice += 1;
        }
        log.info("PARSE_OK_HIDDEN_JSON", { domain: job.domain, url: job.url, ms: Date.now() - startedAt });
        return;
      } catch(e) {
        log.warn("PARSE_INVALID_HIDDEN_JSON", { domain: job.domain, url: job.url });
      }
    }

    const ruleConfig = await loadLatestRuleConfig(job.domain);
    if (!ruleConfig) {
      results.push({
        url: job.url,
        domain: job.domain,
        ok: false,
        errors: ["NO_RULE_CONFIG"],
      });
      runReport.failed += 1;
      metrics.failed += 1;
      runReport.failures.push(
        UrlFailureSchema.parse({
          url: job.url,
          errors: [{ field: "rule", message: "Missing rule config" }],
        }),
      );
      log.warn("PARSE_NO_RULE_CONFIG", { domain: job.domain, url: job.url });
      await dlq.publish({ url: job.url, domain: job.domain, html: job.html });
      return;
    }

    const partial = applyRuleConfig(ruleConfig, {
      html: job.html,
      url: job.url,
    });

    try {
      const product = ProductSchema.parse(partial);
      if (product.price === 0) {
        runReport.nullPrice += 1;
        metrics.nullPrice += 1;
      }
      results.push({ url: job.url, domain: job.domain, ok: true, source: "rule" });
      extractedProducts.push(product);
      runReport.passed += 1;
      metrics.passed += 1;
      log.info("PARSE_OK_RULE", { domain: job.domain, url: job.url, ms: Date.now() - startedAt });
    } catch (err: any) {
      const errors: string[] = [];
      if (err && typeof err === "object" && "issues" in err) {
        const zErr: any = err;
        for (const issue of zErr.issues ?? []) {
          errors.push(`${issue.path.join(".")}: ${issue.message}`);
        }
      } else {
        errors.push("UNKNOWN_VALIDATION_ERROR");
      }

      results.push({ url: job.url, domain: job.domain, ok: false, errors, source: "rule" });
      runReport.failed += 1;
      metrics.failed += 1;
      runReport.failures.push(
        UrlFailureSchema.parse({
          url: job.url,
          errors: errors.map((e) => ({ field: "product", message: e })),
        }),
      );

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

