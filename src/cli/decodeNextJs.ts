import fs from 'fs';

function extractNextJsProduct(htmlFile: string) {
    const html = fs.readFileSync(htmlFile, 'utf-8');
    
    // Tìm tất cả các vị trí có thể bắt đầu bằng `\"product\":{`
    const startPattern = '\\"product\\":{';
    let startIndex = html.indexOf(startPattern);
    
    while (startIndex !== -1) {
        let braceCount = 0;
        let inString = false;
        let endIndex = -1;
        
        const objStart = startIndex + startPattern.length - 1; 

        for (let i = objStart; i < html.length; i++) {
            const char = html[i];
            const prevChar = i > 0 ? html[i-1] : '';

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
            
            // Chỉ lấy block JSON nếu nó chứa mảng variants
            if (rawJsonStr.includes('\\"variants\\":[')) {
                try {
                    let cleanJsonStr = rawJsonStr.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
                    const product = JSON.parse(cleanJsonStr);
                    
                    console.log(`\n✅ TÌM THẤY DỮ LIỆU SẢN PHẨM TRONG: ${htmlFile}`);
                    console.log(`- ID: ${product.id}`);
                    console.log(`- Title: ${product.title}`);
                    console.log(`- Price: $${product.price} (Giá gốc: $${product.compare_price})`);
                    console.log(`- Ảnh chính: ${product.mockup?.src || product.mockups?.[0]?.src}`);
                    
                    if (product.options) {
                        console.log(`- Tùy chọn (Options):`, product.options.map((o:any)=> o.name).join(', '));
                    }

                    if (product.variants && product.variants.length > 0) {
                        console.log(`- Tổng số biến thể: ${product.variants.length}`);
                        console.log('  Mẫu 3 biến thể đầu tiên:');
                        product.variants.slice(0, 3).forEach((v: any, idx: number) => {
                            console.log(`    ${idx + 1}. Tên: ${v.name} | SKU: ${v.sku} | Giá: $${v.price} (Gốc: $${v.compare_price})`);
                        });
                    }
                    return; // Tìm thấy rồi thì thoát hàm
                } catch(e: any) {
                     // Bỏ qua lỗi parse thử block khác
                }
            }
        }
        
        // Tìm block tiếp theo
        startIndex = html.indexOf(startPattern, startIndex + 1);
    }
    console.log(`❌ Không tìm thấy block dữ liệu hợp lệ trong ${htmlFile}`);
}

extractNextJsProduct('dump_p1.html');
extractNextJsProduct('dump_p2.html');
extractNextJsProduct('dump_p3.html');
