# 🧠 AI Knowledge Base: Adaptive Crawler & Antigravity Kit

> **Dành cho AI Agent:** Hãy đọc file này trước tiên để hiểu toàn bộ bối cảnh dự án, tiết kiệm Token và tránh đi lại các vết xe đổ đã xử lý.

---

## 1. Tổng quan hệ thống (System Overview)
- **Mục tiêu**: Crawler thương mại điện tử đa năng, ưu tiên trích xuất dữ liệu không tốn Token AI (Logic-first), chỉ dùng LLM làm Fallback.
- **Công nghệ**: TypeScript, Playwright-extra (Stealth plugin), Cheerio, Zod (Validation), Google Gemini SDK.
- **Kiến trúc**: Pipeline dạng Queue-Worker (In-memory).
- **Framework quản lý**: **Antigravity Kit** (Thư mục `.agent/`). Sử dụng các lệnh `/` (slash commands) để điều khiển workflow.

---

## 2. Kiến thức cốt lõi (Critical Discoveries) - "THE GOLD"

### 🛡️ Chiến thuật Vượt rào (Anti-bot Bypass)
- **Vấn đề**: Cloudflare/Akamai chặn Headless Browser (403 Forbidden).
- **Giải pháp**: 
  - Luôn dùng `headless: false` trong `fetchWorker.ts`.
  - Sử dụng `playwright-extra` + `stealth plugin`.
  - Cấu hình `AutomationControlled` và xóa dấu vết `navigator.webdriver`.
  - Không được chặn (abort) request assets (CSS/Images) vì Cloudflare Turnstile cần chúng để xác minh "người thật".

### 💎 Trích xuất dữ liệu "Zero Token" (Hidden JSON Extraction)
- **Vấn đề**: Các trang Next.js/Shopify Headless giấu dữ liệu trong payload JS, DOM tĩnh thường thiếu Variants/Compare Price.
- **Giải pháp**: Sử dụng thuật toán **Brace Matching (Đếm ngoặc)** để săn lùng chuỗi `\"product\":{` trong HTML thô.
- **Module quan trọng**: `src/extractors/hiddenJsonExtractor.ts`. 
- **Ưu tiên**: Luôn chạy Extractor này trước khi gọi LLM. Tỷ lệ thành công 100% trên các site hiện đại (vd: fendory.com).

---

## 3. Cấu trúc mã nguồn (Codebase Map)
- `src/cli/crawlCommand.ts`: Entry point chính. Hỗ trợ `--output csv`.
- `src/fetcher/fetchWorker.ts`: Lái trình duyệt. Có cơ chế **Browser Recycling** (khởi động lại sau mỗi 50 request) để xả RAM.
- `src/parser/parserWorker.ts`: Điều phối trích xuất (Hidden JSON -> Rule-based -> Fallback).
- `src/formatters/shopifyCsvFormatter.ts`: Biến đổi JSON sang CSV chuẩn Shopify.
- `checkpoints/rules/`: Chứa các CSS selector tĩnh cho từng domain.

---

## 4. Workflow vận hành (Operational Commands)

### 🚀 Lệnh cào dữ liệu chuẩn (Full Flow)
```powershell
npx ts-node src/cli/crawlCommand.ts --domain [domain] --sampleUrl [url] --limit [n] --output csv --logLevel info
```

### 🛠️ Workflow Antigravity (Dành cho AI)
- `/status`: Kiểm tra sức khỏe dự án.
- `/plan [task]`: Lên kế hoạch TRƯỚC KHI code (nghiêm cấm code ngay).
- `/orchestrate [task]`: Phối hợp đa Agent (Planning -> Approval -> Implementation).
- `/debug [lỗi]`: Phân tích lỗi theo phương pháp khoa học (Hypothesis-testing).

---

## 5. Lưu ý bảo trì (Maintenance Notes)
- **RAM**: Playwright UI ngốn rất nhiều RAM (~500MB/tab). Đảm bảo `concurrency` không quá cao (mặc định là 2).
- **API Key**: Gemini API chỉ dùng cho `FallbackWorker`. Tên model mặc định: `gemini-2.5-flash` (hoặc model khả dụng theo key).
- **CSV**: Shopify yêu cầu Handle, Title, Variant Price... Logic trong `shopifyCsvFormatter.ts` đã xử lý việc tách Variant thành từng dòng riêng.

---
**HẾT - Hãy kế thừa các kiến thức này để tiếp tục phát triển.**
