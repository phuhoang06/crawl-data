import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import type { Browser, BrowserContext } from "playwright";
import { createLogger, type LogLevel } from "../util/logger";
import { DomainRateLimiter } from "../util/rateLimiter";
import { ProxyPool } from "../util/proxyPool";
import { ShadowDomExtractor } from "../extractors/shadowDomExtractor";
import { extractProductViaNetworkPilot } from "../extractors/networkExtractor";
import type { Product } from "../domain/productSchema";

chromium.use(stealth());

export interface FetchWorkerOpts {
  timeoutMs?: number;
  networkPilotLimitPerDomain?: number;
  networkRetries?: number;
  logLevel?: LogLevel;
  maxRequestsPerBrowser?: number;
  /** Min ms between requests to the same domain. Default: 1500 */
  minDelayMs?: number;
  /** ProxyPool instance. Pass ProxyPool.fromEnv() or ProxyPool.fromString(...) */
  proxyPool?: ProxyPool;
  /** Max consecutive proxy failures before marking proxy dead. Default: 3 */
  maxProxyFailures?: number;
}

export interface FetchResult {
  url: string;
  domain: string;
  html: string;
  preExtractedProduct?: Product | unknown;
}

/**
 * fetchPage — fetches a single URL with:
 *   - Rate limiting (DomainRateLimiter)
 *   - Proxy rotation (ProxyPool — Round-Robin with markFailed)
 *   - Cloudflare bypass (mouse simulation + waitForFunction)
 *   - Shadow DOM flattening (auto-detected)
 *   - Network XHR interception (NetworkPilot)
 *
 * Designed to be called by SemaphoreRunner for true parallel execution.
 */
export async function fetchPage(
  url: string,
  domain: string,
  opts: FetchWorkerOpts = {},
): Promise<FetchResult | null> {
  const options = {
    timeoutMs: 45_000,
    networkPilotLimitPerDomain: 20,
    networkRetries: 3,
    logLevel: "info" as LogLevel,
    maxRequestsPerBrowser: 50,
    minDelayMs: 1500,
    maxProxyFailures: 3,
    ...opts,
  };

  const log = createLogger(options.logLevel);
  const rateLimiter = new DomainRateLimiter({ minDelayMs: options.minDelayMs });

  // Rate limit BEFORE launching browser
  const waitMs = rateLimiter.timeUntilReady(domain);
  if (waitMs > 0) {
    log.info("RATE_LIMIT_WAIT", { domain, waitMs });
  }
  await rateLimiter.acquire(domain);

  // Determine proxy for this request
  const proxy = options.proxyPool?.getNext() ?? null;
  const proxyFailures = new Map<string, number>();

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;

  try {
    browser = (await chromium.launch({
      headless: false,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--window-size=1920,1080",
        "--disable-features=IsolateOrigins,site-per-process",
      ],
      ignoreDefaultArgs: ["--enable-automation"],
    })) as any;

    const contextOpts: Parameters<Browser["newContext"]>[0] = {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
        "sec-ch-ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
      },
      viewport: { width: 1920, height: 1080 },
      locale: "en-US",
      timezoneId: "America/New_York",
    };

    // Inject proxy if available
    if (proxy) {
      log.info("PROXY_ROTATE", { domain, proxy: proxy.replace(/:\/\/.*@/, "://*@") }); // mask credentials
      contextOpts.proxy = { server: proxy };
    }

    context = await browser!.newContext(contextOpts);

    // Override navigator.webdriver
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });

    const page = await context.newPage();
    let preExtractedProduct: unknown | undefined;

    // Network XHR Interception (NetworkPilot)
    try {
      const res = await extractProductViaNetworkPilot(context, page, url, {
        timeoutMs: options.timeoutMs,
        maxJsonResponses: 25,
      });
      if (res.ok) {
        preExtractedProduct = res.product;
        log.info("NETWORK_OK", { domain, url, sourceUrl: res.sourceUrl });
      } else {
        log.warn("NETWORK_FAIL", { domain, url, reason: res.reason });
      }
    } catch (netErr: any) {
      log.warn("NETWORK_PILOT_SKIP", { domain, url, message: netErr?.message });
    }

    // Navigate
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: options.timeoutMs });

    // Cloudflare bypass
    const title = await page.title();
    const cfElement = await page.$(
      ".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper",
    );

    if (cfElement || title.includes("Just a moment")) {
      log.warn("CLOUDFLARE_CHALLENGE_DETECTED", { domain, url });
      try {
        await page.mouse.move(Math.random() * 500 + 100, Math.random() * 500 + 100, { steps: 5 });
        await page.waitForTimeout(500 + Math.random() * 1000);
        await page.mouse.move(Math.random() * 800 + 100, Math.random() * 800 + 100, { steps: 10 });

        await page.waitForFunction(
          () => {
            const hasChallenge = document.querySelector(
              ".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper",
            );
            return !hasChallenge && !document.title.includes("Just a moment");
          },
          { timeout: 15_000, polling: 1000 },
        );

        log.info("CLOUDFLARE_BYPASSED", { domain, url });
        await page.waitForTimeout(1500);

        // If proxy was used and we bypassed, it's working
        if (proxy) {
          const failures = proxyFailures.get(proxy) ?? 0;
          proxyFailures.set(proxy, 0); // reset on success
          log.debug("PROXY_SUCCESS", { proxy: proxy.replace(/:\/\/.*@/, "://*@"), failures });
        }
      } catch (cfErr: any) {
        log.error("CLOUDFLARE_BYPASS_TIMEOUT", { domain, url, err: cfErr?.message });

        // Mark proxy as failed if it can't bypass Cloudflare
        if (proxy) {
          const failures = (proxyFailures.get(proxy) ?? 0) + 1;
          proxyFailures.set(proxy, failures);
          if (failures >= options.maxProxyFailures) {
            options.proxyPool?.markFailed(proxy);
            log.warn("PROXY_MARKED_FAILED", { proxy: proxy.replace(/:\/\/.*@/, "://*@"), failures });
          }
        }
      }
    }

    // Auto-detect Shadow DOM and flatten if needed
    let html = await page.content();
    if (ShadowDomExtractor.hasWebComponents(html)) {
      log.info("SHADOW_DOM_DETECTED", { domain, url });
      html = await ShadowDomExtractor.flatten(page, { logLevel: options.logLevel });
    }

    await page.close();
    return { url, domain, html, preExtractedProduct };
  } catch (err: any) {
    log.error("FETCH_ERROR", { domain, url, message: err?.message ?? "UNKNOWN" });

    // Mark proxy as failed on connection errors
    if (proxy && (err?.message?.includes("net::ERR") || err?.message?.includes("ECONNREFUSED"))) {
      options.proxyPool?.markFailed(proxy);
      log.warn("PROXY_CONNECTION_FAILED", { proxy: proxy.replace(/:\/\/.*@/, "://*@") });
    }

    return null;
  } finally {
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  }
}


// ─── Legacy Worker (kept for backward compat with InMemoryQueue flow) ─────────

export type FetchJob = { url: string; domain: string };
export type HtmlJob = {
  url: string;
  domain: string;
  html: string;
  preExtractedProduct?: unknown;
  fingerprintHint?: string;
};

import type { InMemoryQueue } from "../queue/inMemoryQueue";
import { metrics } from "../monitoring/metrics";

/**
 * @deprecated Use `fetchPage()` + `SemaphoreRunner` instead.
 * Kept for backward compatibility with the InMemoryQueue-based pipeline.
 */
export async function startFetchWorker(
  inputQueue: InMemoryQueue<FetchJob>,
  outputQueue: InMemoryQueue<HtmlJob>,
  opts?: Partial<FetchWorkerOpts & { concurrency: number }>,
) {
  const options = {
    timeoutMs: 45_000,
    networkPilotLimitPerDomain: 20,
    networkRetries: 3,
    logLevel: "info" as LogLevel,
    maxRequestsPerBrowser: 50,
    concurrency: 2,
    minDelayMs: 1500,
    ...opts,
  };
  const log = createLogger(options.logLevel);
  const rateLimiter = new DomainRateLimiter({ minDelayMs: options.minDelayMs });

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let requestCount = 0;

  const networkAttemptsPerDomain = new Map<string, number>();

  const initBrowser = async () => {
    if (browser) {
      await context?.close().catch(() => {});
      await browser.close().catch(() => {});
    }
    log.info("BROWSER_INIT", { message: "Starting new Playwright browser instance..." });
    browser = (await chromium.launch({
      headless: false,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--window-size=1920,1080",
        "--disable-features=IsolateOrigins,site-per-process",
      ],
      ignoreDefaultArgs: ["--enable-automation"],
    })) as any;

    context = await browser!.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
        "sec-ch-ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
      },
      viewport: { width: 1920, height: 1080 },
      locale: "en-US",
      timezoneId: "America/New_York",
    });

    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });
    requestCount = 0;
  };

  await initBrowser();

  inputQueue.subscribe(async (msg) => {
    const { url, domain } = msg.payload;

    requestCount++;
    if (requestCount > options.maxRequestsPerBrowser) {
      log.info("BROWSER_RECYCLE", {
        message: `Reached max requests (${options.maxRequestsPerBrowser}), restarting browser...`,
      });
      await initBrowser();
    }

    const page = await context!.newPage();
    const startedAt = Date.now();
    let preExtractedProduct: unknown | undefined;

    const used = networkAttemptsPerDomain.get(domain) ?? 0;
    const canUseNetwork = used < options.networkPilotLimitPerDomain;

    try {
      // Rate limiting
      const waitMs = rateLimiter.timeUntilReady(domain);
      if (waitMs > 0) {
        log.info("RATE_LIMIT_WAIT", { domain, url, waitMs });
      }
      await rateLimiter.acquire(domain);

      log.info("FETCH_START", { domain, url, canUseNetwork });
      if (canUseNetwork) {
        networkAttemptsPerDomain.set(domain, used + 1);
        metrics.networkUsed += 1;

        const res = await extractProductViaNetworkPilot(context!, page, url, {
          timeoutMs: options.timeoutMs,
          maxJsonResponses: 25,
        });
        if (res.ok) {
          metrics.networkSucceeded += 1;
          preExtractedProduct = res.product;
          log.info("NETWORK_OK", { domain, url, sourceUrl: res.sourceUrl });
        } else {
          metrics.networkFailed += 1;
          log.warn("NETWORK_FAIL", { domain, url, reason: res.reason });
        }
      }

      await page.goto(url, { waitUntil: "domcontentloaded", timeout: options.timeoutMs });

      // Cloudflare bypass
      const title = await page.title();
      const cfElement = await page.$(
        ".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper",
      );
      if (cfElement || title.includes("Just a moment")) {
        log.warn("CLOUDFLARE_CHALLENGE_DETECTED", { domain, url });
        try {
          await page.mouse.move(Math.random() * 500 + 100, Math.random() * 500 + 100, { steps: 5 });
          await page.waitForTimeout(500 + Math.random() * 1000);
          await page.mouse.move(Math.random() * 800 + 100, Math.random() * 800 + 100, { steps: 10 });
          await page.waitForFunction(
            () => {
              const hasChallenge = document.querySelector(
                ".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper",
              );
              return !hasChallenge && !document.title.includes("Just a moment");
            },
            { timeout: 15_000, polling: 1000 },
          );
          log.info("CLOUDFLARE_BYPASSED", { domain, url });
          await page.waitForTimeout(1500);
        } catch (cfErr: any) {
          log.error("CLOUDFLARE_BYPASS_TIMEOUT", { domain, url, err: cfErr?.message });
        }
      }

      // Shadow DOM
      let html = await page.content();
      if (ShadowDomExtractor.hasWebComponents(html)) {
        log.info("SHADOW_DOM_DETECTED", { domain, url });
        html = await ShadowDomExtractor.flatten(page, { logLevel: options.logLevel });
      }

      await outputQueue.publish({ url, domain, html, preExtractedProduct });
      log.info("FETCH_DONE", { domain, url, ms: Date.now() - startedAt, htmlBytes: html.length });
    } catch (e: any) {
      log.error("FETCH_ERROR", { domain, url, message: e?.message ?? "UNKNOWN" });
    } finally {
      await page.close();
    }
  });

  const cleanup = async () => {
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  };
  process.on("SIGINT", () => void cleanup());
  process.on("SIGTERM", () => void cleanup());
}
