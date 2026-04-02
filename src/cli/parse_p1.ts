import fs from 'fs';
import * as cheerio from 'cheerio';

const html = fs.readFileSync('dump_p1.html', 'utf-8');
const $ = cheerio.load(html);

console.log('--- PHÂN TÍCH DOM SẢN PHẨM 1 ---');

const title = $('h1').first().text().trim();
console.log('Title:', title);

// 1. Thử tìm JSON sản phẩm của Shopify
let productJson: any = null;
$('script[type="application/json"], script[type="application/ld+json"]').each((i, el) => {
    const text = $(el).html();
    if (text && (text.includes('"variants":') || text.includes('"sku":'))) {
        try {
            const parsed = JSON.parse(text);
            if (parsed.variants || parsed.offers) {
                productJson = parsed;
            }
        } catch(e) {}
    }
});

// 2. Thử bắt script gán biến biến global của trang (thường có obj product)
if (!productJson) {
  $('script').each((i, el) => {
      const text = $(el).html() || '';
      if (text.includes('var meta = {"product":') || text.includes('window.ShopifyAnalytics.meta =')) {
          const match = text.match(/"product":\s*(\{.*?\})\s*}/s);
          if (match) {
              try {
                  productJson = JSON.parse(match[1]);
              } catch(e) {}
          }
      }
  });
}

if (productJson && productJson.variants) {
    console.log('\n✅ BẮT ĐƯỢC SHOPIFY JSON GỐC!');
    console.log('Price:', productJson.price);
    console.log('Compare at price:', productJson.compare_at_price);
    console.log('Số lượng Variants:', productJson.variants.length);
    console.log('Sample Variant 1:', productJson.variants[0].title, '-', productJson.variants[0].price);
} else {
    console.log('\n❌ Không tìm thấy JSON chuẩn, quét qua DOM:');
    const price = $('.price, [data-price], .product-price, .price__regular').first().text().replace(/\s+/g, ' ').trim();
    console.log('Price (DOM):', price);
    
    const compare = $('.compare-price, s, del, .price__sale s').first().text().replace(/\s+/g, ' ').trim();
    console.log('Compare Price (DOM):', compare);
    
    const desc = $('.rte, .product-description, .description').first().text().substring(0, 150).replace(/\s+/g, ' ').trim();
    console.log('Description Snippet:', desc + '...');
    
    const images: string[] = [];
    $('img').each((i, el) => {
        const src = $(el).attr('src');
        if (src && src.includes('product') && images.length < 3) {
            images.push(src);
        }
    });
    console.log('Images (DOM):', images);
}
