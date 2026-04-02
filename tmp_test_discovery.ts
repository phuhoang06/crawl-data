
import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";

chromium.use(stealth());

async function test() {
    console.log("Launching...");
    const browser = await chromium.launch({ headless: false });
    const page = await browser.newPage();
    console.log("Navigating...");
    const resp = await page.goto('https://jerseyloco.com/product-category/2026-world-cup/', { waitUntil: 'domcontentloaded' });
    console.log("Status:", resp?.status());
    console.log("Headers:", resp?.headers());
    console.log("Page loaded");
    const links = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('a')).map((a: any) => a.href).filter(h => h.includes('/product/'));
    });
    console.log("Links found:", links.length);
    if (links.length > 0) console.log("First link:", links[0]);
    await browser.close();
}

test().catch(console.error);
