import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import fs from "fs/promises";

chromium.use(stealth());

async function debugFetch() {
  const url = process.argv[2] || "https://fendory.com/collections/star-wars--the-art-awakens";
  
  const browser = await chromium.launch({ 
    headless: false, // Mở UI thật
    args: [
      '--disable-blink-features=AutomationControlled',
      '--window-size=1920,1080'
    ],
    ignoreDefaultArgs: ['--enable-automation']
  });
  
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    viewport: { width: 1920, height: 1080 },
    locale: "en-US",
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
  });

  const page = await context.newPage();
  console.log(`Đang truy cập thẳng vào: ${url}...`);
  
  try {
    // Thay đổi từ networkidle sang domcontentloaded để không bị timeout bởi các file tracking/ads ẩn chạy nền.
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    
    // Đợi thêm 3s để các script JS lazy-load render xong giao diện
    await page.waitForTimeout(3000);
    
    const html = await page.content();
    await fs.writeFile("dump.html", html, "utf-8");
    
    console.log(`[Thành công] Đã tải xong ${html.length} bytes HTML.`);
    console.log(`[Thành công] Đã lưu mã nguồn vào file "dump.html". Bạn (AI) có thể đọc file này để trích xuất dữ liệu.`);
  } catch (e: any) {
    console.error(`[Lỗi]: ${e.message}`);
  } finally {
    await browser.close();
  }
}

debugFetch();
