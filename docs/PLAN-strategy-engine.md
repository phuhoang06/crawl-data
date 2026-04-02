# 🎯 PLAN: Strategy Engine Architecture (Agentic Crawler)

> **Mục tiêu:** Biến Crawler hiện tại từ một luồng tuần tự tĩnh (Static Flow) thành một hệ thống thông minh, tự động chọn "Skill" (Chiến lược trích xuất) tối ưu nhất dựa trên Platform vừa nhận diện được.

---

## 1. Triết lý Thiết kế: "Skill-based Extraction"
Hệ thống sẽ không còn chạy chung một luồng `_processProductPage()` khổng lồ nữa. Thay vào đó, mỗi Platform sẽ có một **Profile** riêng chứa danh sách các "Skill" (Phương thức) xếp theo thứ tự ưu tiên.

*Nguyên tắc:* Skill nào **Mất ít chi phí nhất, Nhanh nhất ráp trước**. Hết cách mới dùng AI.

---

## 2. Các Modules (Skills) Đề Xuất

### 🟢 Nhóm 1: URL Collection Skills (Tìm link sản phẩm)
1. **`API_Collection_Skill`**: Gọi API lấy trọn ổ link (Chỉ dùng cho Shopify, Woo).
2. **`Sitemap_Intersection_Skill`**: Khéo léo lấy `sitemap.xml`, bóc ra toàn bộ URL. Tiếp tục dùng đường dẫn cha (Parent URL) của Collection để **Filter** ra các sản phẩm thuộc đúng danh mục người dùng muốn.
3. **`DOM_Pagination_Skill`**: (Dự phòng) Khởi tạo Trình duyệt + Click "Next Page" liên tục. Dùng cho Custom Sites giấu API.

### 🟡 Nhóm 2: Data Extraction Skills (Trích xuất dữ liệu sản phẩm)
1. **`Native_API_Skill`**: 
   - *Shopify*: Gọi `.js` hoặc `.json`.
   - *WooCommerce*: Chọc vào public WP-JSON endpoints (`/wp-json/wc/store/products`).
   - *Shoplazza/Shopline*: Decode payload JSON ẩn.
2. **`Structured_Data_Skill`**: Bóc `ld+json`, `window.__INITIAL_STATE__`, OG Meta. Nhanh, rẻ, chính xác cao.
3. **`AI_Scout_DataMap_Skill`**: Quét DOM, cho Gemini lập bản đồ (Data Map) CSS Selector. Re-use cho các link khác.
4. **`AI_Direct_Extraction_Skill`**: Đọc trực tiếp DOM và nhổ ra Output. Chậm nhất, đắt nhất, nhưng vạn năng.

---

## 3. Kiến trúc mới cho Router (The Director)

Trình `platform-detector.js` sau khi quét trang xong sẽ trả về Tên Platform. `StrategyDirector` sẽ phân phát Plan như sau:

### Kịch bản 1: Bot phát hiện ra WooCommerce (jerseyloco.com)
- **Thu thập URL**: Chạy `Sitemap_Intersection_Skill` (Cực chuẩn trên WP) → Nếu sitemap lỗi, chạy `DOM_Pagination_Skill`.
- **Lấy Data**: Thử `Native_API_Skill` qua REST API tiêu chuẩn của Woo. Nếu admin khóa API? Giáng cấp xuống `Structured_Data_Skill`. Nếu vẫn không đủ data → Cuối cùng gọi `AI_Scout_DataMap_Skill`.

### Kịch bản 2: Bot phát hiện Custom Platform (steeltowntees.com)
- Vẫn thử `Sitemap_Intersection_Skill` xem Dev có tạo sitemap chuẩn SEO không.
- Thử móc `Structured_Data_Skill` (rất nhiều platform có `ld+json`).
- Platform lạ, không có API chuẩn → Bắn thẳng xuống `AI_Scout_DataMap_Skill` để lập bản đồ khai thác.

---

## 4. Kế hoạch Refactor (Chia Giai Đoạn)

### Giai đoạn 1: Xây dựng Sitemap Intersection Engine 
- Tách `_trySitemap()` ra thành module riêng, thông minh hơn.
- Logic: `Lấy URL Collection gốc` -> `Tìm điểm chung (Pattern) của thư mục` -> `Bóc sitemap` -> `Lọc URL theo điểm chung đó.`
- *Lợi ích tức thì*: Tốc độ lấy danh sách sản phẩm nhanh x10 lần so với dùng DOM.

### Giai đoạn 2: Xây Plugin Core "Native API Skill"
- Tạo file cấu trúc chiến lược cho WooCommerce và Shoplazza để đánh lừa/chọc API.

### Giai đoạn 3: Phân mảnh `engine.js` thành các Class "Skill" độc lập
- Design Pattern: Strategy Pattern. 
- Giúp dễ dàng bảo trì và bổ sung platform mơí trong tương lai (Ví dụ bạn muốn làm cho Wix, BigCommerce thì chỉ việc thêm 1 file skill mới).
