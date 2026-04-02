import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import * as cheerio from "cheerio";
import fs from "fs";

chromium.use(stealth());

async function analyzeProducts() {
  const collectionUrl = "https://fendory.com/collections/star-wars--the-art-awakens";
  
  const browser = await chromium.launch({
    headless: false,
    args: ['--disable-blink-features=AutomationControlled', '--window-size=1920,1080'],
    ignoreDefaultArgs: ['--enable-automation']
  });

  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    viewport: { width: 1920, height: 1080 },
    locale: "en-US"
  });

  const page = await context.newPage();
  
  try {
    console.log(`1. Đang vào trang danh mục: ${collectionUrl}`);
    await page.goto(collectionUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(3000);

    const html = await page.content();
    const $ = cheerio.load(html);
    const productLinks: string[] = [];

    // Lấy 3 link sản phẩm đầu tiên
    $('.wrap-product a, .item-grid-box a, .product-card a').each((i, el) => {
      const href = $(el).attr('href');
      if (href && href.includes('/products/')) {
        const fullUrl = href.startsWith('http') ? href : 'https://fendory.com' + href;
        if (!productLinks.includes(fullUrl) && productLinks.length < 3) {
          productLinks.push(fullUrl);
        }
      }
    });

    console.log(`2. Đã tìm thấy 3 sản phẩm mẫu:`, productLinks);

    // Vào từng trang sản phẩm để lưu HTML
    for (let i = 0; i < productLinks.length; i++) {
      console.log(`-> Đang quét sản phẩm ${i + 1}: ${productLinks[i]}`);
      await page.goto(productLinks[i], { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(4000); // Chờ load ảnh và giá
      
      const productHtml = await page.content();
      fs.writeFileSync(`dump_p${i + 1}.html`, productHtml, "utf-8");
      console.log(`   [Xong] Đã lưu dump_p${i + 1}.html (${productHtml.length} bytes)`);
    }

  } catch (e: any) {
    console.error(`[Lỗi]: ${e.message}`);
  } finally {
    await browser.close();
  }
}

analyzeProducts();
