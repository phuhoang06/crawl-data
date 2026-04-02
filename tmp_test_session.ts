import { discoverUrlsWithPagination } from "./src/fetcher/sessionCrawler";

async function main() {
  console.log("Testing SessionCrawler on jerseyloco.com...");
  try {
    const urls = await discoverUrlsWithPagination(
      "https://jerseyloco.com/product-category/2026-world-cup/",
      {
        loadMoreSelector: ".load-more, a.woocommerce-button, a.next.page-numbers, button.load-more",
        productLinkSelector: "a[href*='/product/'], .woocommerce-loop-product__link, .product a",
        maxClicks: 3,
        waitAfterClickMs: 3000,
        logLevel: "debug",
      }
    );
    console.log("=== RESULT ===");
    console.log("URLs found:", urls.length);
    urls.slice(0, 5).forEach((u) => console.log(" -", u));
  } catch (err: any) {
    console.error("ERROR:", err.message);
    console.error("STACK:", err.stack?.split('\n').slice(0,5).join('\n'));
  }
}

main();
