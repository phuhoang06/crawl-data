Dưới đây là sơ đồ luồng (Flow) chuẩn kỹ thuật cho kiến trúc Thuần Playwright + AI Agent cào dữ liệu đa năng. Luồng này được thiết kế theo dạng Pipeline xử lý bất đồng bộ (Async Pipeline).

1. Luồng chạy tổng thể (End-to-End Flow)
[ INPUT ] Danh sách URLs
│
▼
[ 1. Điều phối luồng (Concurrency Control) ]
│   * Giới hạn N tab chạy đồng thời (Semaphore).
│   * Khởi tạo Singleton Browser (Chỉ bật 1 instance Chromium).
│
├──► [ 2. Trình duyệt thực thi (Playwright Context) ]
│       │   * Tạo BrowserContext ẩn danh mới.
│       │   * Bật Route.abort(): Chặn tải Ảnh, CSS, Fonts, Video.
│       │   * Navigate URL -> Đợi networkidle (Chờ JS render xong giá/biến thể).
│       │
│       ▼
├──► [ 3. Tiền xử lý tại Client (DOM Pruning) ]
│       │   * Inject Javascript trực tiếp vào Page.
│       │   * Cắt bỏ thẻ rác: <svg>, <style>, <footer>, <iframe>.
│       │   * Xóa các block nhiễu: "Related Products", "Header Menu".
│       │   * Trích xuất document.body.innerHTML (Lúc này chỉ còn ~10-20% dung lượng gốc).
│       │
│       ▼
├──► [ 4. Trí tuệ nhân tạo (AI Agent Extraction) ]
│       │   * Nạp HTML sạch + Data Schema (Pydantic/JSON format) vào LLM (Gemini 2.5 Pro).
│       │   * Tham số bắt buộc: Temperature = 0 (Cấm sáng tạo), response_format = JSON.
│       │   * AI tự động map các node HTML lộn xộn vào đúng format yêu cầu.
│       │
│       ▼
├──► [ 5. Hậu xử lý & Dọn dẹp (Validation & Teardown) ]
│           * Parse JSON từ AI trả về.
│           * Validate qua Schema (Check giá > 0, tên không rỗng).
│           * BẮT BUỘC: Đóng BrowserContext ngay lập tức để xả RAM.
│
▼
[ OUTPUT ] JSON/CSV chuẩn xác -> Import vào DB.

2. Mô phỏng luồng vòng đời của 1 URL (Sequence Flow)
Để nhìn rõ hơn cách các component tương tác, hãy xem xét vòng đời của một request:

Worker: Nhận URL store.com/item-1 từ Queue.

Worker -> Playwright: "Mở tab ẩn danh, chặn hết ảnh cho tôi, truy cập URL này".

Playwright -> Target Site: GET HTML, thực thi JS của trang (React/Vue render giá).

Playwright: "Trang đã load xong, không còn request mạng nào chạy ngầm (networkidle)".

Worker -> Playwright: "Chạy đoạn JS xén rác này trên trình duyệt, rồi lấy innerHTML trả về đây".

Worker -> LLM (Gemini): "Đây là đoạn HTML đã cắt gọt (Input), đây là cấu trúc tôi cần (Schema). Trả về JSON, cấm chế thêm".

LLM -> Worker: Trả về JSON { "title": "Áo Thun", "price": 150000, "variants": [...] }.

Worker -> Playwright: "Đóng tab, giải phóng bộ nhớ".

Worker: Lưu DB, đánh dấu task store.com/item-1 done, nhận URL tiếp theo.

Flow này tập trung hoàn toàn vào việc giải quyết nút thắt cổ chai lớn nhất của kiến trúc này: Token Limit của AI (giải quyết tại Bước 3) và Memory Leak của Trình duyệt (giải quyết tại Bước 5)



muốn hiểu csv thế nào thì đọc thử letemall_products_part3_2_3_1.csv đây là mẫu csv đủ để import 
letemall_products_part3_2_3_2.csv là rộng hơn 