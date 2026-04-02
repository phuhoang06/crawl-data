import fs from 'fs';
import * as cheerio from 'cheerio';

const html = fs.readFileSync('dump_p1.html', 'utf-8');
const $ = cheerio.load(html);

console.log('--- TÌM KIẾM DỮ LIỆU VARIANTS / OPTIONS ---');

// Quét toàn bộ thẻ script để tìm dữ liệu sản phẩm bị ẩn (Next.js __NEXT_DATA__, window.__INITIAL_STATE__, v.v.)
let foundJson = false;

$('script').each((i, el) => {
    const text = $(el).html() || '';
    // Tìm các cụm từ đặc trưng của biến thể sản phẩm
    if (text.includes('"variants":') || text.includes('variants:[')) {
        console.log(`\n🔍 Phát hiện Script thứ ${i} chứa 'variants'. Độ dài: ${text.length} ký tự.`);
        
        // Thử Regex để tách mảng variants
        const match = text.match(/"variants"\s*:\s*(\[.*?\])/s);
        if (match) {
            try {
                // Tách lấy 200 ký tự đầu tiên của mảng variants để xem thử
                const snippet = match[1].substring(0, 200);
                console.log(`\n📦 Mẫu JSON Variants: \n${snippet}...`);
                foundJson = true;
            } catch(e) {}
        }
    }
});

if (!foundJson) {
   // Rơi vào trường hợp web render HTML tĩnh hoàn toàn
   console.log('\nKhông tìm thấy mảng JSON Variants. Kiểm tra DOM HTML gốc...');
   
   // Các nút chọn Size/Color
   $('.variant-input, .swatch-element, .option-selection, select option, input[type="radio"]').each((i, el) => {
       if (i < 5) {
           console.log(`Variant Option (DOM): ${$(el).text().trim() || $(el).attr('value')}`);
       }
   });
}
