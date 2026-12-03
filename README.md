# ELREPO

ELREPO là một ứng dụng song ngữ để khám phá repository công khai trên GitHub. Giao diện lấy bố cục tìm kiếm và mục lục từ ảnh tham chiếu dashboard, kết hợp minh họa rừng tự vẽ, nền giấy và hệ màu lấy mẫu từ ảnh nhật ký.

## Chạy ứng dụng

Yêu cầu Node.js 24 trở lên và npm. Máy chủ cần kết nối mạng đến GitHub.

~~~powershell
npm ci
Copy-Item .env.example .env
npm run build
npm start
~~~

Mở http://localhost:4173. Có thể đổi cổng qua biến PORT. Khi phát triển, chạy npm run dev để dùng máy chủ Vite và cập nhật giao diện khi sửa mã. Nếu môi trường hiện tại chặn tiến trình con của Vite, dùng npm run build rồi npm start.

## Cấu hình máy chủ

| Biến | Vai trò |
| --- | --- |
| GITHUB_TOKEN | Token GitHub tùy chọn để tăng hạn mức. Ứng dụng chỉ phục vụ repository công khai. |
| GITHUB_API_VERSION | Phiên bản GitHub REST API, mặc định 2022-11-28. |
| AI_PROVIDER | Dùng gemini cho Gemini API, openai-compatible cho nhà cung cấp tương thích Chat Completions, hoặc none để tắt AI. |
| AI_BASE_URL | URL gốc của nhà cung cấp openai-compatible. Gemini dùng địa chỉ API chính thức được định sẵn. |
| AI_MODEL | Tên mô hình của nhà cung cấp. Mô hình cần hỗ trợ trả nội dung JSON trong tin nhắn phản hồi. |
| AI_API_KEY | Khóa AI được gửi từ máy chủ nếu endpoint yêu cầu xác thực. |
| AI_CALLS_PER_MINUTE, AI_CALLS_PER_DAY | Giới hạn gọi AI theo từng tiến trình hoặc Worker isolate. Mặc định 8 lần mỗi phút và 80 lần mỗi ngày. Kết quả đã có trong bộ đệm không tính vào giới hạn. |
| RECOMMENDATION_WEIGHTS | Đối tượng JSON để điều chỉnh trọng số của từng yếu tố. Ví dụ có trong .env.example. |
| PORT, HOST | Địa chỉ lắng nghe của bản chạy sản xuất. Mặc định là 127.0.0.1:4173. |

Các khóa nằm ở máy chủ. Lưu khóa sản xuất dưới dạng Secret của Cloudflare Worker. Khi chạy cục bộ, dùng tệp `.env` hoặc `.dev.vars` đã được Git bỏ qua. Khi AI tắt, gặp lỗi hoặc chạm giới hạn, tìm kiếm vẫn hoạt động bằng từ khóa, chủ đề và quy tắc nhận diện cụm từ. Trang chi tiết vẫn hiển thị dữ liệu GitHub, tài liệu gốc và các lệnh trích được.

## Kiến trúc và dữ liệu

- Giao diện React/Vite nằm trong thư mục src. Máy chủ TypeScript trong server xử lý cùng một API ở chế độ phát triển và sản xuất. Các mô hình dữ liệu dùng chung nằm trong src/model.ts.
- Dữ liệu GitHub được lấy theo yêu cầu. Bộ nhớ đệm theo tiến trình giới hạn kích thước và gộp yêu cầu đang chạy trùng khóa. Truy vấn có thời hạn khoảng 5 phút, bảng xếp hạng và tài liệu khoảng 15 phút, phân tích AI tối đa 24 giờ. Khởi động lại máy chủ sẽ xóa bộ nhớ đệm.
- Bookmark, lịch sử xem và ngôn ngữ được lưu trên từng trình duyệt. Các số liệu trên trang chủ mô tả tập ứng viên đã tải, gồm số repository, số chủ đề khác nhau, tổng sao tích lũy và số repository được tạo trong 7 ngày.
- Trang chi tiết tải README và tối đa bốn tệp liên quan ở thư mục gốc, thư mục docs hoặc một thư mục hướng dẫn bên trong docs. AI phân tích một phần nội dung có giới hạn và trả ghi chú tiếng Việt, tiếng Anh. Máy chủ giữ từng ghi chú khi trích đoạn đối chiếu khớp nguyên văn với tài liệu đã gửi. Khối lệnh và các đoạn hướng dẫn được trích trực tiếp, kèm liên kết nguồn.
- Khi GitHub giới hạn API hồ sơ, máy chủ thử lấy metadata công khai qua GitHub Search và đọc README công khai. Các trường chỉ có trong API hồ sơ, như số người theo dõi, sẽ được đánh dấu chưa có dữ liệu.
- Màu và trạng thái dùng chung được khai báo qua biến CSS trong src/style.css. Minh họa SVG và kết cấu giấy nằm trong public/assets. Phông chữ được phục vụ cùng ứng dụng, kèm giấy phép trong public/assets/fonts. Ảnh tham chiếu chỉ dùng khi thiết kế.

### Tìm kiếm và điểm đề xuất

Tìm kiếm dùng tên dự án, từ khóa, câu mô tả hoặc cú pháp chủ đề như topic:automation. Bộ lọc công nghệ dùng các chủ đề GitHub. Khi có AI, máy chủ có thể chuyển câu tự nhiên thành cụm tìm kiếm ngắn và diễn giải điểm dựa trên các tín hiệu đã tính.

Mỗi truy vấn lấy tối đa 72 ứng viên từ GitHub, sau đó chấm điểm và phân trang 9 mục. Trọng số mặc định là 40 độ liên quan, 20 hoạt động gần đây, 15 tín hiệu bảo trì, 10 tài liệu, 8 sao, 4 fork và 3 người theo dõi. Điểm sao, fork và người theo dõi dùng thang logarit có giới hạn. Độ liên quan dựa trên tên, chủ đề, ngôn ngữ và mô tả. Tín hiệu bảo trì dựa trên trạng thái GitHub và thời gian kể từ lần đẩy mã. Chất lượng tài liệu là ước lượng từ độ dài và các đề mục README. Máy chủ đọc README và số người theo dõi cho tối đa năm ứng viên đầu của truy vấn có từ khóa. Yếu tố chưa có dữ liệu được bỏ khỏi mẫu số và được đánh dấu trong bảng giải thích điểm. Điểm là thước đo của ELREPO.

### Xếp hạng

Tuần, tháng và năm là cửa sổ trượt 7, 30 và 365 ngày tính từ thời điểm lấy dữ liệu. Máy chủ lấy tối đa 50 dự án công khai có ít nhất 10 sao trong từng nhóm vừa được tạo hoặc có lần đẩy mã gần nhất trong kỳ, gộp hai nhóm và hiển thị tối đa 20 hồ sơ. Xếp hạng mặc định dùng 65% sao tích lũy theo thang logarit, 25% độ gần của lần tạo hoặc đẩy mã mới nhất và 10% fork tích lũy theo thang logarit. Mục Đang thịnh hành dùng 30% sao, 60% độ gần của hoạt động và 10% fork. Số sao hiển thị là tổng hiện tại; bản này chưa lưu lịch sử tăng sao. Ngày, cỡ mẫu và cách tính được hiển thị trong giao diện.

## Kiểm thử

~~~powershell
npm test
npm run build
npm start
~~~

Kiểm thử tự động bao gồm nhận diện truy vấn song ngữ, điểm đề xuất, xếp hạng theo kỳ, bộ đệm, giới hạn GitHub, repository riêng tư, trích lệnh và xác minh nguồn với phản hồi AI mô phỏng. Bộ kiểm thử không cần token.

Khi chạy website, thử các tình huống sau trên màn hình rộng và điện thoại.

1. Tìm “Python machine learning projects for beginners” và “dự án Python về học máy”. Đổi bộ lọc, thứ tự sắp xếp và trang.
2. Mở trang xếp hạng, chọn tuần, tháng và năm. Kiểm tra mốc thời gian, sao tích lũy và liên kết repository.
3. Mở một repository có lệnh cài đặt trong README. Kiểm tra nhãn nguồn, nút sao chép, bookmark và lịch sử xem.
4. Đổi ngôn ngữ giao diện rồi tải lại. Khi có nhà cung cấp AI đã cấu hình, tạo tóm tắt và đổi ngôn ngữ ghi chú ở trang chi tiết.
5. Chạy với AI tắt và thử một truy vấn không có kết quả để kiểm tra trạng thái dự phòng và trạng thái rỗng.

Tài liệu kỹ thuật tham chiếu gồm [GitHub REST API](https://docs.github.com/en/rest) và [cú pháp tìm kiếm repository](https://docs.github.com/en/search-github/searching-on-github/searching-for-repositories).

## Triển khai Cloudflare Workers

`wrangler.jsonc` khai báo Worker `elrepo` và mở địa chỉ công khai `workers.dev`. Bản dựng Vite đóng gói giao diện và API vào `dist/server/index.js`. Worker phục vụ cả hai trên cùng tên miền, dùng Web APIs và không cần cờ tương thích Node.js, cơ sở dữ liệu hay ID tài khoản trong mã nguồn.

### Đăng nhập và kiểm tra bản dựng

1. Đăng nhập vào tài khoản Cloudflare của bạn từ thư mục dự án.

   ~~~powershell
   npm ci
   npx wrangler login
   npx wrangler whoami
   ~~~

   Chọn đúng tài khoản đích khi Wrangler liệt kê nhiều tài khoản. Nếu trình duyệt không thể kết nối với cổng xác thực cục bộ, dùng `npx wrangler login --device`. Trong **Workers & Pages**, đặt tên miền phụ `workers.dev` cho tài khoản nếu chưa có. [Đăng nhập Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/general/#wrangler-login) · [Thiết lập workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

2. Kiểm tra gói phát hành và chạy thử trong môi trường Worker cục bộ.

   ~~~powershell
   npm test
   npm run cf:check
   npm run cf:dev
   ~~~

   Mở http://127.0.0.1:8787. Dừng máy chủ thử trước khi chuyển sang triển khai.

### Phát hành và cấu hình biến

1. Chạy `npm run cf:deploy` để dựng và phát hành Worker. Wrangler in URL thực tế theo mẫu `https://elrepo.<ten-mien-phu-tai-khoan>.workers.dev`.
2. Trong **Workers & Pages → elrepo → Settings → Variables and Secrets**, thêm biến theo bảng cấu hình phía trên. Tạo khóa cho môi trường mới và lưu `GITHUB_TOKEN` cùng `AI_API_KEY` dưới dạng **Secret**. Các biến còn lại là **Text**. Để dùng Gemini, điền `AI_PROVIDER=gemini` và tên mô hình tại `AI_MODEL`. `AI_BASE_URL` chỉ cần cho chế độ `openai-compatible`. GitHub công khai dùng được khi chưa có token, với hạn mức thấp hơn.
3. Có thể nhập bí mật trực tiếp qua Wrangler sau lần triển khai đầu tiên. Khi lệnh nhắc nhập, điền giá trị tương ứng. [Quản lý bí mật Worker](https://developers.cloudflare.com/workers/configuration/secrets/)

   ~~~powershell
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put AI_API_KEY
   ~~~

4. Mở URL công khai và kiểm tra `/api/health`, một truy vấn tìm kiếm, ba kỳ xếp hạng và một URL hồ sơ. Trường `aiConfigured` cho biết Worker đã nhận cấu hình AI. Tạo một bản phân tích trên trang hồ sơ để xác minh kết nối thực tế tới nhà cung cấp.

Bookmark, lịch sử xem và ngôn ngữ lưu trong trình duyệt theo từng tên miền. Khi mở địa chỉ mới, người dùng sẽ bắt đầu với dữ liệu cục bộ riêng của địa chỉ đó.
