/**
 * Ký ức hệ thống: Next.js & Headless Shopify JSON Extractor Case
 * 
 * Vấn đề:
 * - Các trang web eCommerce hiện đại (như fendory.com) sử dụng Next.js làm frontend và Shopify làm backend (Headless Shopify).
 * - Dữ liệu sản phẩm (Title, Price, Variants, Images) không nằm rải rác trên DOM HTML tĩnh mà bị nén lại thành một object JSON khổng lồ.
 * - Object này thường bị mã hóa (escaped) bên trong biến Javascript toàn cục như `self.__next_f.push` hoặc nằm trong `<script id="__NEXT_DATA__">`.
 * - Việc dùng Cheerio/CSS Selectors thông thường (hoặc gọi AI LLM dựa trên DOM thuần) sẽ thất bại hoặc bỏ sót dữ liệu rất quan trọng (đặc biệt là danh sách Variants và Compare Price).
 * 
 * Giải pháp (Đã được kiểm chứng):
 * - Không cố gắng parse HTML DOM.
 * - Sử dụng thuật toán đếm ngoặc (Brace Matching) để tìm vị trí bắt đầu của chuỗi `"product":{` hoặc `\"product\":{` bên trong file HTML thô.
 * - Quét vòng lặp để đóng gói đủ khối ngoặc `{}`, trích xuất chuỗi string thô.
 * - Unescape chuỗi (`\\"` -> `"`) và `JSON.parse` để thu được object dữ liệu gốc.
 * - Từ object này, ta ánh xạ sang `ProductSchema` chuẩn của hệ thống.
 * 
 * Áp dụng:
 * Đoạn code thực thi logic này được đặt tại `src/extractors/hiddenJsonExtractor.ts` và được gọi như một bước trung gian trong `parserWorker.ts` trước khi bị đẩy vào Queue LLM Fallback.
 */
