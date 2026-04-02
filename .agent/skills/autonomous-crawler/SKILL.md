---
description: Universal E-commerce Crawler Architecture & Instruction (AI-Agentic Implementation Plan). A complete guide to building a scalable, API-first scraper for an entire domain.
---

# SKILL: Autonomous Universal E-commerce Crawler (Next Gen)

> **Mục đích**: Bản hướng dẫn này được thiết kế để BẤT KỲ AI NÀO (Claude, GPT, Gemini) khi đọc vào cũng thừa sức đập bỏ code cũ và tự code lại từ đầu một Crawler "Vạn Năng" cào TOÀN BỘ WEBSITE, KHÔNG phân biệt danh mục (collection).

## 1. MỤC TIÊU TỐI THƯỢNG (THE PRIME DIRECTIVE)
- **Input**: Bất kỳ URL nào (Trang chủ, Collection, Product) của một Domain bán hàng e-commerce.
- **Output**: 1 file CSV chứa TẤT CẢ SẢN PHẨM của Website đó (Định dạng BurgerShop 52 cột).
- **Core Principle**: "Lười biếng một cách thông minh" (Smart Laziness). Tuyệt đối KHÔNG giả lập thao tác người dùng (click Next Page, cuộn chuột) trừ phi đó là đường cùng. 

---

## 2. KIẾN TRÚC MỚI: 3 GIAI ĐOẠN (THE 3 PHASES)

Nếu bạn (AI) là người viết code, bạn PHẢI chia Crawler thành 3 Phase độc lập (như 3 Microservices):

### PHASE 1: RECONNAISSANCE (Do thám toàn cục Domain)
Mục tiêu: Đưa ra danh sách TẤT CẢ các đường link sản phẩm (`productUrls`) từ Domain đó.
*Priority của AI khi code:*
1. **Sitemap Hunter**: Truy xuất thẳng `domain.com/robots.txt` → Tìm đường dẫn sitemap gốc. Nếu không có? Quét mù `domain.com/sitemap.xml`. Tìm tất cả `.xml` con chứa từ khoá "product".
2. **API Endpoint Scan**: Rất nhiều site e-commerce phơi API (Shopify có `.json`, Woo có `wp-json`). Bắn thử 1 request lấy giới hạn 250 sản phẩm đầu tiên để test. 
3. **BFS (Breadth-First Search) Spider (Fallback)**: Nếu site ẩn sitemap và API? Code một con nhện đệ quy. Chạy qua Trang Chủ -> Tìm mọi link trong Header/Menu -> Quét Category -> Lọc ra link có dấu hiệu sản phẩm (chứa chữ `/product/`, `/p/`).

### PHASE 2: MASS EXTRACTION (Rút ruột data - Fast Path First)
Mục tiêu: Biến mảng `[URL_1, URL_2, ... URL_10000]` thành `[JSON_Product_1, ...]`.
Trái tim của hệ thống nằm ở **API-First Routing**. Tùy thuộc vào kết quả của Phase 1, luồng thực thi sẽ nhảy xuống các Skill cụ thể:
*Lưu ý: Mọi liên kết mạng trong Phase 1 & 2 đều phải thông qua một lớp HTTP Client trung gian, cho phép Auto-Fallback sang khởi chạy Playwright browser nếu Axios bị chặn bởi Cloudflare/Rate limit (Lỗi 403, 429).*
1. **Shopify Skill**: Gọi thẳng `domain.com/products/xxx.json`. Nhận data JSON, convert thành 52 cột ngay lập tức (Thời gian thực thi: <0.1s/sản phẩm).
2. **WooCommerce Skill**: Gọi `domain.com/wp-json/wc/store/products?slug=xxx`. 
3. **LD+JSON Skill**: Tải source HTML (bằng fetch thường, KHÔNG dùng Puppeteer/Playwright vì nặng máy). Parse bằng kìm `cheerio`. Tìm dải JSON chứa `schema.org/Product`.
4. **Window State Skill**: Nhiều trang JAMStack (Next.js, Nuxt) nhét thẳng JSON ở cuối file HTML (`window.__INITIAL_STATE__`). Dùng Regex moi nó ra.

### PHASE 3: AI DIRECT EXTRACTION (Giai đoạn tuyệt vọng - The Fallback)
Mục tiêu: Bóc tách sản phẩm khi website được code custom dở tệ, khóa API, JavaScript render nặng.
*Chỉ kích hoạt Phase này nếu CẢ 4 Skill ở Phase 2 thất bại.*
1. Khởi chạy Headless Browser.
2. Ném file HTML summary cho AI (Gemini/Claude) dưới dạng JSON schema để nó tự bóc Title, Price, Meta.
3. DOM Ảnh chụp: Viết script query tất cả `<img src>` trong khung `[role="main"]` để tự nhặt hình ảnh.

---

## 3. THIẾT KẾ CẤU TRÚC FOLDER (Dành cho AI set up project)

Thay vì dồn vào `engine.js` như một đống bùi nhùi, AI phải tổ chức code theo Strategy Pattern thuần túy:

crawler-v2/
├── index.js                  # Start script
├── orchestrator.js           # Bộ não trung tâm: Điều phối Phase 1 -> Phase 2 -> Phase 3
├── config/
│   ├── burgershop-csv.js     # Template CSV 52 cột bắt buộc.
│   └── domain-memory.json    # 🧠 Bộ nhớ tự học (Auto-generated, càng cào càng khôn)
├── utils/
│   ├── browser-manager.js    # Trình quản lý tái sử dụng Headless Browser (Playwright)
│   ├── csv-writer.js         # Ghi file Incremental Buffer
│   ├── domain-memory.js      # 🧠 Domain Memory Engine (Học & Ghi nhớ Edge Cases)
│   ├── http-client.js        # Axios Client bọc auto-fallback bypass Cloudflare
│   └── queue-manager.js      # Pool song song auto retry
├── discovery/                # Phase 1: Mò URL
│   ├── sitemap-hunter.js     # Skill giăng lưới Sitemap gốc
│   └── spider-crawler.js     # Nhện quét link đệ quy nếu mất Sitemap
└── extractors/               # Phase 2 & 3: Moi Data
    ├── shopify-api.js        
    ├── woo-rest-api.js       
    ├── ld-json.js            
    └── ai-dom-fallback.js    # Giai đoạn Fallback AI
```

---

## 4. QUY TẮC SỐNG CÒN CỦA PROJECT NÀY (FOR THE AI CODER)

1. **API là Vua**: Mọi luồng logic đều phải ưu tiên hỏi "Tôi có thể lấy data này bằng API ngầm / Sitemap không?" trước khi nghĩ đến DOM.
2. **Zero-AI First**: Nếu có data thô ở dạng JSON (từ API hoặc Header script), cấm dùng AI để tổng hợp. Hãy hard-code logic Mapping JSON -> CSV. Việc dùng API LLM (Gemini/GPT) để đọc/hiểu JSON thuần là sự lãng phí tài nguyên khủng khiếp.
3. **Chống Hallucination Tối Đa**: URLs hình ảnh BẮT BUỘC lấy bằng Regex trong source code HTML hoặc API. Tuyệt đối không để AI Vision "tưởng tượng" ra links ảnh (ví dụ: cấm `via.placeholder.com`).
4. **Data Integrity (Kiệm toàn vẹn data)**: SKU và Handle phải tồn tại và unique. Variant Price bắt buộc phải là số thuần (`19.99` chứ không phải `$19.99`).

---

## 5. HỆ THỐNG TỰ HỌC: DOMAIN MEMORY (🧠 Càng Cào Càng Khôn)

Crawler V2 tích hợp hệ thống **Domain Memory** — một bộ nhớ dài hạn lưu trữ tất cả bài học kinh nghiệm sau mỗi lần cào. File lưu trữ: `config/domain-memory.json`.

### 5.1 Các Loại Bộ Nhớ
| Loại | Mô tả | Ví dụ |
|------|--------|-------|
| **Domain Profile** | Hồ sơ của từng tên miền đã cào | `gearcarcover.com: { winningExtractor: "Shopify API", axiosBlocked: true }` |
| **Winning Extractor** | Extractor nào thắng nhiều nhất trên domain này | Lần sau ưu tiên nó lên đầu hàng đợi, bỏ qua các extractor thua |
| **Anti-Bot Detection** | Domain nào chặn Axios (403/429)? | Lần sau bỏ qua Axios, nhảy thẳng vào Playwright |
| **Discovery Strategy** | Sitemap hay Spider thắng ở Phase 1? | Lần sau dùng lại strategy cũ đã work |
| **Edge Cases** | Lỗi bất thường xảy ra kèm giải pháp | Cloudflare challenge, JSON parse lỗi, network timeout |
| **Crawl Stats** | Số lượng sản phẩm, tỉ lệ thành công, thời gian | Theo dõi tiến trình qua các lần cào |

### 5.2 Các Edge Case Tự Động Ghi Nhận
- `AXIOS_BLOCKED`: Domain chặn HTTP thuần (403/429/503)
- `CLOUDFLARE_CHALLENGE`: Phát hiện trang "Just a moment" của Cloudflare  
- `JSON_PARSE_FAILED`: API trả về nhưng JSON không parse được
- `NETWORK_ERROR`: Lỗi mạng (DNS, timeout, connection refused)
- `PLAYWRIGHT_FAILED`: Trình duyệt headless cũng bị chặn
- `ALL_EXTRACTORS_FAILED`: Không có extractor nào bóc được data
- `NO_PRODUCTS_FOUND`: Cả sitemap lẫn spider đều không tìm thấy sản phẩm
- `EXTRACTOR_ERROR_*`: Lỗi cụ thể từ từng extractor

### 5.3 Cơ Chế Tự Tối Ưu
1. **Extractor Priority Reorder**: Nếu domain A dùng Shopify, lần sau Shopify API sẽ được thử TRƯỚC các extractor khác (Ưu tiên người thắng).
2. **Skip Axios Entirely**: Nếu domain B đã bị đánh dấu `axiosBlocked`, HttpClient sẽ KHÔNG gọi Axios nữa mà nhảy thẳng vào Playwright (tiết kiệm 1 round-trip bị block).
3. **Strategy Replay**: Nếu Phase 1 dùng spider thành công ở domain C, lần sau sẽ dùng spider TRƯỚC sitemap.
4. **Edge Case Deduplication**: Cùng 1 loại lỗi trên cùng 1 domain chỉ ghi 1 lần, nhưng đếm `hitCount` tăng dần.

---

**Kết luận**: Với SKILL hướng dẫn này, bất cứ AI tiên tiến nào nhận được file `SKILL.md` (hoặc prompt nguyên văn) cũng có thể đập bỏ `engine.js` cũ, và tự tin viết lại cho bạn một hệ thống cào Web toàn cục tốc độ ánh sáng, có trí nhớ dài hạn giúp nó KHÔNG bao giờ lặp lại sai lầm cũ.
