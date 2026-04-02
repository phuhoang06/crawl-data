import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import * as cheerio from "cheerio";
import { createObjectCsvWriter } from "csv-writer";
import fs from "fs";

chromium.use(stealth());

async function extractToCsv() {
  const url = process.argv[2] || "https://fendory.com/collections/star-wars--the-art-awakens";
  console.log(`Bắt đầu cào dữ liệu từ: ${url}`);

  const browser = await chromium.launch({
    headless: false, // Mở UI để vượt Cloudflare
    args: [
      '--disable-blink-features=AutomationControlled',
      '--window-size=1920,1080'
    ],
    ignoreDefaultArgs: ['--enable-automation']
  });

  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    viewport: { width: 1920, height: 1080 },
    locale: "en-US"
  });

  const page = await context.newPage();
  const products: any[] = [];

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(4000); // Chờ JS render grid sản phẩm

    const html = await page.content();
    const $ = cheerio.load(html);

    $('.wrap-product, .item-grid-box, .product-card, .grid__item').each((i, el) => {
      // Giới hạn lấy 10 sản phẩm để test
      if (i >= 10) return;

      const productUrl = $(el).find('a').attr('href');
      const title = $(el).find('.product_title, .title, h3, h2').first().text().trim();
      let priceText = $(el).find('.product_current_price, .price, .money').first().text().trim();
      const image = $(el).find('img').attr('src');

      if (!title || !productUrl) return; // Bỏ qua element rác

      // Xử lý giá (Loại bỏ ký hiệu $, khoảng trắng)
      let price = priceText.replace(/[^0-9.]/g, '');
      if (!price) price = "0";

      // Tạo handle từ URL (ví dụ: /products/star-wars-mug -> star-wars-mug)
      const handleMatch = productUrl.match(/\/products\/([^\/\?]+)/);
      const handle = handleMatch ? handleMatch[1] : title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      
      const fullUrl = productUrl.startsWith('http') ? productUrl : 'https://fendory.com' + productUrl;
      const fullImage = image && image.startsWith('//') ? 'https:' + image : image;

      products.push({
        handle: handle,
        title: title,
        body: `<p><a href="${fullUrl}">View Product</a></p>`,
        option1Name: 'Title',
        option1Value: 'Default Title',
        variantSku: handle + '-01',
        variantPrice: price,
        imageSrc: fullImage,
        status: 'active'
      });
    });

    console.log(`Đã trích xuất được ${products.length} sản phẩm từ giao diện.`);

    if (products.length > 0) {
      const csvWriter = createObjectCsvWriter({
        path: 'output_crawler_test.csv',
        header: [
          { id: 'handle', title: 'Handle' },
          { id: 'title', title: 'Title' },
          { id: 'body', title: 'Body (HTML)' },
          { id: 'option1Name', title: 'Option1 Name' },
          { id: 'option1Value', title: 'Option1 Value' },
          { id: 'variantSku', title: 'Variant SKU' },
          { id: 'variantPrice', title: 'Variant Price' },
          { id: 'imageSrc', title: 'Image Src' },
          { id: 'status', title: 'Status' }
        ]
      });

      await csvWriter.writeRecords(products);
      console.log(`[Thành công] Đã lưu file CSV: output_crawler_test.csv`);
    } else {
      console.log(`[Cảnh báo] Không tìm thấy dữ liệu. Có thể selector CSS cần được tinh chỉnh cho site này.`);
    }

  } catch (e: any) {
    console.error(`[Lỗi Crawler]: ${e.message}`);
  } finally {
    await browser.close();
  }
}

extractToCsv();
