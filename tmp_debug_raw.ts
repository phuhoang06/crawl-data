import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";

chromium.use(stealth());

async function main() {
  const log: string[] = [];
  const w = (s: string) => { log.push(s); fs.appendFileSync("debug_out.txt", s + "\n"); };

  w("Starting test...");
  const browser = await chromium.launch({
    headless: false,
    args: ["--disable-blink-features=AutomationControlled", "--no-sandbox"],
    ignoreDefaultArgs: ["--enable-automation"],
  }) as any;

  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    viewport: { width: 1920, height: 1080 },
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });

  const page = await context.newPage();

  try {
    w("Navigating to jerseyloco...");
    await page.goto("https://jerseyloco.com/product-category/2026-world-cup/", {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });

    const title = await page.title();
    w(`Page title: ${title}`);

    // Check Cloudflare
    const cf = await page.$(".cf-browser-verification, #cf-please-wait, #challenge-stage, #turnstile-wrapper");
    w(`CF challenge present: ${!!cf}`);

    await page.waitForTimeout(5000);

    const title2 = await page.title();
    w(`Title after 5s wait: ${title2}`);

    // Try to find any product links
    const links = await page.$$eval("a", (els: Element[]) =>
      (els as HTMLAnchorElement[]).map(el => el.href).filter(h => h.includes("/product/"))
    ).catch((e: any) => { w("$$eval error: " + e.message); return []; });

    w(`Product links found: ${links.length}`);
    links.slice(0, 3).forEach((l: string) => w("  - " + l));

    // Also check page HTML snippet
    const html = await page.content().catch(() => "");
    w(`HTML length: ${html.length}`);
    w(`HTML snippet: ${html.slice(0, 500).replace(/\n/g, " ")}`);

  } catch (err: any) {
    w(`ERROR: ${err.message.split("\n")[0]}`);
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    w("Done.");
    fs.writeFileSync("debug_out.txt", log.join("\n"));
    console.log(log.join("\n"));
  }
}

main();
