import "dotenv/config";
import { profileDomain } from "../profiling/profiler";
import { compileRuleConfigFromProfiler } from "../rules/ruleCompiler";
import { saveRuleConfig } from "../rules/ruleRegistry";
import { InMemoryQueue } from "../queue/inMemoryQueue";
import { startFetchWorker, fetchPage, type FetchJob, type HtmlJob } from "../fetcher/fetchWorker";
import { startParserWorker } from "../parser/parserWorker";
import { resetMetrics, metrics } from "../monitoring/metrics";
import { RunReportSchema } from "../domain/reports";
import { evaluateCircuit } from "../monitoring/circuitBreaker";
import { startFallbackWorker, type FallbackJob } from "../fallback/fallbackWorker";
import { createLogger, type LogLevel } from "../util/logger";
import { writeShopifyCsv } from "../formatters/shopifyCsvFormatter";
import { SemaphoreRunner } from "../queue/semaphoreRunner";
import { ProxyPool } from "../util/proxyPool";
import { discoverUrlsWithPagination } from "../fetcher/sessionCrawler";
import path from "path";

// ─── CLI Argument Parser ──────────────────────────────────────────────────────

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const part = argv[i];
    if (part.startsWith("--")) {
      const key = part.slice(2);
      const value = argv[i + 1];
      if (value && !value.startsWith("--")) {
        args[key] = value;
        i++;
      } else {
        args[key] = "true";
      }
    }
  }
  return args;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  const domain = args.domain;
  if (!domain) {
    console.error("Missing --domain");
    process.exit(1);
  }

  const mode = args.mode ?? "canary";
  const limit = parseInt(args.limit ?? "50", 10);
  const fallbackLimit = parseInt(args.fallbackLimit ?? "5", 10);
  const logLevel = (args.logLevel ?? "info") as LogLevel;
  const outputFormat = args.output ?? "json";
  const concurrency = parseInt(args.concurrency ?? "3", 10);
  const minDelayMs = parseInt(args.minDelay ?? "1500", 10);
  const sampleUrl = args.sampleUrl ?? `https://${domain}`;

  // Pagination flags
  const usePagination = args.paginate === "true";
  const loadMoreSelector = args["load-more-selector"] ?? ".load-more, .woocommerce-button.button.load-more, a.next.page-numbers";
  const productLinkSelector = args["product-selector"] ?? "a[href*='/product/'], a[href*='/products/'], .product a, h2.woocommerce-loop-product__title a, .wc-block-product-template a";
  const maxPages = parseInt(args["max-pages"] ?? "10", 10);

  // Proxy setup — CLI flag takes precedence over env var
  const proxyString = args.proxy ?? "";
  const proxyPool = proxyString
    ? ProxyPool.fromString(proxyString)
    : ProxyPool.fromEnv();

  const log = createLogger(logLevel);
  resetMetrics();

  log.info("RUN_START", {
    domain, mode, limit, sampleUrl, fallbackLimit, logLevel,
    concurrency, minDelayMs,
    proxyCount: proxyPool.size,
    usePagination,
  });

  // ─── Phase 1: URL Discovery ────────────────────────────────────────────────

  const urls: string[] = [];
  log.info("DISCOVERY_PHASE", { targetUrl: sampleUrl });

  const isCollectionPage = (
    sampleUrl.includes("/collection") ||
    sampleUrl.includes("/product-category/") ||
    sampleUrl.includes("/category/") ||
    sampleUrl.includes("/shop") ||
    sampleUrl.includes("/catalog")
  );

  if (isCollectionPage) {
    if (usePagination) {
      // ✅ NEW: Session-based pagination (js_only pattern)
      log.info("DISCOVERY_MODE", { mode: "SESSION_PAGINATION", loadMoreSelector, maxPages });
      const discovered = await discoverUrlsWithPagination(sampleUrl, {
        loadMoreSelector,
        productLinkSelector,
        maxClicks: maxPages,
        waitAfterClickMs: 2000,
        logLevel,
      });
      urls.push(...discovered.slice(0, limit));
      log.info("DISCOVERY_SESSION_DONE", { urlsFound: discovered.length, limited: urls.length });
    } else {
      // Legacy: ?page=N navigation
      log.info("DISCOVERY_MODE", { mode: "LEGACY_PAGINATION" });
      const { chromium } = await import("playwright-extra");
      const stealth = (await import("puppeteer-extra-plugin-stealth")).default;
      chromium.use(stealth());

      const browser = await chromium.launch({ headless: false }) as any;
      const context = await browser.newContext();
      const page = await context.newPage();
      const collectedUrls = new Set<string>();
      let currentPage = sampleUrl;
      let pageNum = 1;

      while (collectedUrls.size < limit) {
        log.info("DISCOVERY_Scraping_Page", { url: currentPage });
        try {
          await page.goto(currentPage, { waitUntil: "networkidle", timeout: 45000 });
          await page.waitForTimeout(3000);
          await page.evaluate(async () => {
            await new Promise<void>((resolve) => {
              let totalHeight = 0;
              const distance = 500;
              const timer = setInterval(() => {
                const scrollHeight = (document as any).body.scrollHeight;
                (window as any).scrollBy(0, distance);
                totalHeight += distance;
                if (totalHeight >= scrollHeight - (window as any).innerHeight) {
                  clearInterval(timer);
                  resolve();
                }
              }, 200);
            });
          });

          const links = await page.evaluate(() => {
            const allAs = Array.from(document.querySelectorAll("a"));
            return allAs
              .map((a: any) => a.href)
              .filter(
                (href: string) =>
                  href.includes("/product/") ||
                  href.includes("/products/") ||
                  href.includes("/campaign/"),
              );
          });

          links.forEach((l: string) => collectedUrls.add(l));
          log.info("DISCOVERY_Page_Done", { collectedSoFar: collectedUrls.size });

          if (links.length === 0) break;
          if (collectedUrls.size >= limit) break;

          pageNum++;
          const baseUrl = sampleUrl.split("?")[0];
          currentPage = `${baseUrl}?page=${pageNum}`;
        } catch (e) {
          log.error("DISCOVERY_Error", { msg: (e as any).message });
          break;
        }
      }

      await browser.close();
      urls.push(...Array.from(collectedUrls).slice(0, limit));
    }
  } else {
    urls.push(sampleUrl);
  }

  log.info("DISCOVERY_PHASE_COMPLETE", { urlsFound: urls.length });

  if (urls.length === 0) {
    log.error("RUN_ABORT", { message: "No URLs discovered, stopping." });
    return;
  }

  // ─── Profiling ─────────────────────────────────────────────────────────────

  const firstProductUrl = urls[0];
  log.info("PROFILING_PRODUCT", { url: firstProductUrl });
  const profilerReport = await profileDomain({ domain, sampleUrls: [firstProductUrl] });
  const ruleConfig = compileRuleConfigFromProfiler(profilerReport);
  await saveRuleConfig(ruleConfig);

  if (mode === "compile-rule") {
    console.log("Compiled RuleConfig for product:");
    console.log(JSON.stringify(ruleConfig, null, 2));
    return;
  }

  // ─── Phase 2: Extraction ───────────────────────────────────────────────────

  const extractedProducts: any[] = [];
  const runReport = RunReportSchema.parse({
    domain,
    totalUrls: urls.length,
    passed: 0,
    failed: 0,
    nullPrice: 0,
    failures: [],
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
  });

  if (concurrency > 1) {
    // ✅ NEW: True parallel execution with SemaphoreRunner
    log.info("EXTRACTION_MODE", { mode: "SEMAPHORE_PARALLEL", concurrency });

    const htmlQueue = new InMemoryQueue<HtmlJob>("html");
    const dlq = new InMemoryQueue<FallbackJob>("dlq");

    await startParserWorker(htmlQueue, dlq, [], extractedProducts, runReport, { logLevel });
    await startFallbackWorker(dlq, [], extractedProducts, runReport, fallbackLimit, { logLevel });

    const runner = new SemaphoreRunner({
      concurrency,
      onProgress: (done, total, url) => {
        log.info("PROGRESS", { done, total, url });
      },
    });

    await runner.run(urls, async (url) => {
      metrics.totalUrls += 1;
      const result = await fetchPage(url, domain, {
        timeoutMs: 45_000,
        networkPilotLimitPerDomain: 20,
        networkRetries: 3,
        logLevel,
        minDelayMs,
        proxyPool: proxyPool.isEmpty ? undefined : proxyPool,
      });

      if (result) {
        await htmlQueue.publish({
          url: result.url,
          domain: result.domain,
          html: result.html,
          preExtractedProduct: result.preExtractedProduct,
        });
      }
      return null;
    });

    // Wait for parser pipeline to drain
    const waitStart = Date.now();
    while (metrics.passed + metrics.failed < metrics.totalUrls) {
      if (Date.now() - waitStart > 10 * 60 * 1000) {
        log.warn("RUN_TIMEOUT", { message: "Wait timeout reached." });
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } else {
    // Fallback: legacy sequential InMemoryQueue pipeline
    log.info("EXTRACTION_MODE", { mode: "LEGACY_SEQUENTIAL" });

    const fetchQueue = new InMemoryQueue<FetchJob>("fetch-jobs");
    const htmlQueue = new InMemoryQueue<HtmlJob>("html");
    const dlq = new InMemoryQueue<FallbackJob>("dlq");

    await startFetchWorker(fetchQueue, htmlQueue, {
      networkPilotLimitPerDomain: 20,
      networkRetries: 3,
      timeoutMs: 45_000,
      logLevel,
      minDelayMs,
      proxyPool: proxyPool.isEmpty ? undefined : proxyPool,
    });

    await startParserWorker(htmlQueue, dlq, [], extractedProducts, runReport, { logLevel });
    await startFallbackWorker(dlq, [], extractedProducts, runReport, fallbackLimit, { logLevel });

    for (const url of urls) {
      metrics.totalUrls += 1;
      await fetchQueue.publish({ url, domain });
    }

    const waitStart = Date.now();
    while (metrics.passed + metrics.failed < metrics.totalUrls) {
      if (Date.now() - waitStart > 10 * 60 * 1000) {
        log.warn("RUN_TIMEOUT", { message: "Wait timeout reached." });
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  // ─── Output ────────────────────────────────────────────────────────────────

  runReport.finishedAt = new Date().toISOString();
  log.info("RUN_DONE", { passed: metrics.passed, failed: metrics.failed, total: metrics.totalUrls });

  const breaker = evaluateCircuit(domain, runReport.passed, runReport.failed, runReport.nullPrice, {
    nullPriceThreshold: 0.3,
    minUrls: 10,
  });

  if (outputFormat === "csv") {
    const ts = new Date().getTime();
    const csvPath = path.join(process.cwd(), `output_${domain}_${ts}.csv`);
    await writeShopifyCsv(extractedProducts, csvPath);
    log.info("CSV_WRITTEN", { path: csvPath, rows: extractedProducts.length });
  } else {
    console.log(
      JSON.stringify(
        { mode, runReport, metrics, circuitBreaker: breaker, sample: extractedProducts.slice(0, 5) },
        null,
        2,
      ),
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
