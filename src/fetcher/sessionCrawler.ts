import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import type { BrowserContext } from "playwright";
import { createLogger, type LogLevel } from "../util/logger";

chromium.use(stealth());

export interface PaginationOpts {
  /** CSS selector for the "Load More" button */
  loadMoreSelector: string;
  /** CSS/XPath selector for product link <a> elements */
  productLinkSelector: string;
  /** Max number of Load More clicks. Default: 10 */
  maxClicks?: number;
  /** Delay (ms) after each click to wait for items to render. Default: 2000 */
  waitAfterClickMs?: number;
  logLevel?: LogLevel;
}

/**
 * SessionCrawler — discovers product URLs using a single browser session.
 * Inspired by Crawl4AI's js_only=True + session_id pagination pattern.
 *
 * ✅ Uses ONE page, clicks "Load More" N times (no reload)
 * ✅ Falls back gracefully if no "Load More" button found (WooCommerce ?page=N)
 * ✅ Handles Cloudflare challenge before attempting discovery
 */
export class SessionCrawler {
  private readonly opts: Required<PaginationOpts>;

  constructor(opts: PaginationOpts) {
    this.opts = {
      maxClicks: 10,
      waitAfterClickMs: 2000,
      logLevel: "info",
      ...opts,
    };
  }

  async discoverUrls(context: BrowserContext, collectionUrl: string): Promise<string[]> {
    const log = createLogger(this.opts.logLevel);
    const page = await context.newPage();

    try {
      log.info("SESSION_CRAWLER_START", { url: collectionUrl });
      await page.goto(collectionUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });

      // Handle Cloudflare challenge before any DOM interaction
      const title = await page.title().catch(() => "");
      const cfEl = await page.$(".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper").catch(() => null);

      if (cfEl || title.includes("Just a moment")) {
        log.warn("SESSION_CRAWLER_CF_CHALLENGE", { url: collectionUrl });
        try {
          await page.mouse.move(300 + Math.random() * 300, 300 + Math.random() * 300, { steps: 5 });
          await page.waitForTimeout(1000 + Math.random() * 1000);
          await page.waitForFunction(
            () => {
              const el = document.querySelector(
                ".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper"
              );
              return !el && !document.title.includes("Just a moment");
            },
            { timeout: 20_000, polling: 1500 },
          );
          log.info("SESSION_CRAWLER_CF_BYPASSED", { url: collectionUrl });
          await page.waitForTimeout(1500);
        } catch {
          log.warn("SESSION_CRAWLER_CF_TIMEOUT", { url: collectionUrl, note: "Collecting whatever is visible" });
        }
      }

      // Try clicking "Load More" button if it exists
      let clicksDone = 0;
      while (clicksDone < this.opts.maxClicks) {
        // Use a soft check — don't throw if not found
        const btn = await page.$(this.opts.loadMoreSelector).catch(() => null);
        if (!btn) {
          log.info("SESSION_CRAWLER_NO_BTN", {
            clicksDone,
            selector: this.opts.loadMoreSelector,
            note: "No Load More button found — site may use standard pagination",
          });
          break;
        }

        const isVisible = await btn.isVisible().catch(() => false);
        if (!isVisible) {
          log.info("SESSION_CRAWLER_BTN_NOT_VISIBLE", { clicksDone });
          break;
        }

        try {
          await btn.scrollIntoViewIfNeeded({ timeout: 3000 });
          await btn.click({ timeout: 5000 });
          clicksDone++;
          log.info("SESSION_CRAWLER_CLICK", { clicksDone, maxClicks: this.opts.maxClicks });
          await page.waitForTimeout(this.opts.waitAfterClickMs);
        } catch (clickErr: any) {
          log.warn("SESSION_CRAWLER_CLICK_FAIL", { clicksDone, reason: clickErr?.message?.split("\n")[0] });
          break;
        }
      }

      // Collect all product URLs visible on page
      const urls = await page.$$eval(
        this.opts.productLinkSelector,
        (els) =>
          Array.from(new Set(
            (els as HTMLAnchorElement[])
              .map((el) => el.href)
              .filter((href) => href && !href.endsWith("#") && !href.includes("javascript:"))
          )),
      ).catch(() => [] as string[]);

      log.info("SESSION_CRAWLER_DONE", { clicksDone, urlsFound: urls.length });
      return urls;
    } catch (err: any) {
      log.error("SESSION_CRAWLER_ERROR", { url: collectionUrl, message: err?.message?.split("\n")[0] });
      return [];
    } finally {
      await page.close().catch(() => {});
    }
  }
}

/**
 * Standalone helper — bootstraps its own browser if you don't have an existing context.
 */
export async function discoverUrlsWithPagination(
  collectionUrl: string,
  opts: PaginationOpts,
): Promise<string[]> {
  const log = createLogger(opts.logLevel ?? "info");
  log.info("SESSION_CRAWLER_BOOTSTRAP", { url: collectionUrl });

  const browser = (await chromium.launch({
    headless: false,
    args: [
      "--disable-blink-features=AutomationControlled",
      "--no-sandbox",
      "--window-size=1920,1080",
    ],
    ignoreDefaultArgs: ["--enable-automation"],
  })) as any;

  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    viewport: { width: 1920, height: 1080 },
  });

  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });

  try {
    const crawler = new SessionCrawler(opts);
    return await crawler.discoverUrls(context, collectionUrl);
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
