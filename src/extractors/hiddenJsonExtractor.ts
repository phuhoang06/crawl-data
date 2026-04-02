import { ProductSchema, type Product } from "../domain/productSchema";

/**
 * Thuật toán đếm ngoặc để trích xuất JSON bị ẩn trong mã nguồn HTML (ví dụ: Next.js payload, Shopify __INITIAL_STATE__)
 */
export function extractHiddenNextJsProduct(html: string, sourceUrl: string): Product | null {
  const startPattern = '\\"product\\":{';
  let startIndex = html.indexOf(startPattern);

  while (startIndex !== -1) {
    let braceCount = 0;
    let inString = false;
    let endIndex = -1;

    const objStart = startIndex + startPattern.length - 1;

    for (let i = objStart; i < html.length; i++) {
      const char = html[i];
      const prevChar = i > 0 ? html[i - 1] : '';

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
      const rawJsonStr = html.substring(objStart, endIndex + 1);

      // Chỉ lấy block JSON nếu nó thực sự chứa mảng variants (để loại trừ các từ điển đa ngôn ngữ)
      if (rawJsonStr.includes('\\"variants\\":[')) {
        try {
          const cleanJsonStr = rawJsonStr.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
          const rawProduct = JSON.parse(cleanJsonStr);

          // Ánh xạ sang ProductSchema
          const variants = (rawProduct.variants || []).map((v: any) => ({
            id: v.sku || String(v.id),
            price: typeof v.price === 'string' ? parseFloat(v.price) : v.price,
            originalPrice: typeof v.compare_price === 'string' ? parseFloat(v.compare_price) : v.compare_price,
            title: v.name || v.title,
            available: true,
          }));

          const mainImage = rawProduct.mockup?.src || rawProduct.mockups?.[0]?.src || null;
          
          let price = typeof rawProduct.price === 'string' ? parseFloat(rawProduct.price) : rawProduct.price;
          
          // Trả về đối tượng khớp với Zod Schema của Product
          const mappedProduct = {
            url: sourceUrl,
            title: rawProduct.title,
            description: rawProduct.description || "",
            price: price || (variants.length > 0 ? variants[0].price : 0),
            currency: "USD", // Mặc định hoặc bóc từ cấu hình
            images: mainImage ? [mainImage] : [],
            variants: variants,
          };

          return ProductSchema.parse(mappedProduct);
        } catch (e: any) {
          // Bỏ qua lỗi parse của block này, tìm block tiếp theo
        }
      }
    }
    // Tìm block tiếp theo
    startIndex = html.indexOf(startPattern, startIndex + 1);
  }

  return null;
}
