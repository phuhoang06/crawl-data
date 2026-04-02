import fs from 'fs';

function extractNextJsProduct(htmlFile: string) {
    const html = fs.readFileSync(htmlFile, 'utf-8');
    
    // Tìm chuỗi `"product":{` hoặc `\"product\":{`
    const startPattern = '\\"product\\":{';
    let startIndex = html.indexOf(startPattern);
    
    if (startIndex === -1) {
         return;
    }
    
    // Thuật toán đếm ngoặc {} 
    let braceCount = 0;
    let inString = false;
    let endIndex = -1;
    
    // Bắt đầu đếm từ dấu '{' của \"product\":{
    const objStart = startIndex + startPattern.length - 1; 

    for (let i = objStart; i < html.length; i++) {
        const char = html[i];
        const prevChar = i > 0 ? html[i-1] : '';

        // Xử lý chuỗi
        if (char === '"' && prevChar !== '\\') {
            inString = !inString;
        }

        if (!inString) {
            if (char === '{') braceCount++;
            else if (char === '}') braceCount--;

            if (braceCount === 0) {
                endIndex = i;
                break;
            }
        }
    }

    if (endIndex !== -1) {
        let rawJsonStr = html.substring(objStart, endIndex + 1);
        try {
            // Unescape
            let cleanJsonStr = rawJsonStr.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            const product = JSON.parse(cleanJsonStr);
            
            // LƯU TOÀN BỘ JSON ĐỂ XEM
            fs.writeFileSync('debug_json.json', JSON.stringify(product, null, 2));
            console.log('✅ Đã lưu cấu trúc JSON thật vào debug_json.json!');
            
        } catch(e: any) {
            console.error('❌ Lỗi khi parse JSON:', e.message);
        }
    }
}

extractNextJsProduct('dump_p1.html');
