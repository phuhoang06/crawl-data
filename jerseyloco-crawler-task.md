# TASK PLAN: Crawl 100 Products from JerseyLoco Collection

## 1. Mục tiêu (Objective)
- **Target URL**: `https://jerseyloco.com/product-category/2026-world-cup/`
- **Output**: File CSV bao gồm 100 sản phẩm, định dạng chuẩn 52 cột của Shopify (dựa theo `letemall_products_part3_2_3_2.csv`).

## 2. Phân tích Chiến thuật (Tactical Analysis)
- **Discovery Strategy**: Đi qua trang Collection truyền vào, lấy các link có chứa `/product/` để nhặt ra 100 link sản phẩm.
- **Extraction Strategy**: Không dùng API vì hệ thống chặn Cloudflare IP ban. 
  - Khởi tạo **Playwright (headless: false)** + Stealth Plugin để vượt rào Cloudflare.
  - Sử dụng chiến thuật Zero-Token: Ép tìm dữ liệu cấu trúc (JSON nằm ẩn trong DOM) qua `hiddenJsonExtractor`. 
  - Giai đoạn tuyệt vọng: Gọi AI Agent (Gemini) để Fallback nếu DOM bị obfuscate.
- **Formatter Output**: Xử lý dữ liệu lấy được và đổ vào file `jerseyloco_products_output.csv`. Data Variant cần được bóc tách và tách thành nhiều dòng khác nhau tương tự mảng CSV mẫu dựa theo Cấu hình định dạng như Handle, Title, Option1, Price, Image, v.v.

## 3. Các bước triển khai (Implementation Steps)

### Phase 1: Reconnaissance (Thu thập URL)
- Dùng trình duyệt Playwright hoặc crawler đệ quy vào URL được cung cấp.
- Lọc và thu thập đúng tối đa 100 URLs hợp lệ. (Độ sâu chỉ giới hạn trong danh mục 2026 World Cup).

### Phase 2 & 3: Rút ruột Data (Trích xuất)
- Bắn duyệt tuần tự các URL (Sử dụng Concurrency = 2 để tránh ăn RAM và ban IP).
- Chạy Extractor lấy JSON.
- Đổ dữ liệu JSON thu được qua Data Validator (Zod Schema) nhằm xác minh tính toàn vẹn.

### Phase 4: Xuất CSV
- Gọi module `shopifyCsvFormatter` để wrap dữ liệu thành chuẩn 52 cột của Shopify.
- Export thành `jerseyloco_100_products.csv`.

## 4. Kiểm thử
- Check file log. Đảm bảo file được map đúng 100 sản phẩm với các Biến thể (Variants).
- Đối chiếu sample `letemall_products_part3_2_3_2.csv`.
