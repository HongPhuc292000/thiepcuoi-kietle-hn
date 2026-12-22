# Thiệp cưới Minimalism Đỏ Đậm

Bản giao diện chạy độc lập được sao chép từ mẫu công khai:
https://chungdoi.com/vi/mau-thiep/minimalism-do-dam/demo

## Chạy tại máy

Cần Node.js 20 trở lên. Trong thư mục dự án, chạy:

```sh
npm run dev
```

Mở **http://localhost:3000**. Mở **http://localhost:3000/?open=1** để vào thẳng nội dung thiệp. Có thể đổi cổng bằng `npm run dev -- --port 8080`.

Website dùng HTML, CSS và JavaScript thuần. Không cần cài thư viện để chạy. Có thể mở trực tiếp `index.html`, tuy nhiên nên dùng máy chủ local để các chức năng lưu dữ liệu và tải tài nguyên hoạt động nhất quán.

## Nội dung và chức năng

- Trang bìa, hiệu ứng mở thiệp, nền giấy, hoa trang trí và phông chữ theo mẫu.
- Mở thiệp theo mẫu: dấu sáp phóng nhẹ rồi tan biến với vòng sáng, tấm thiệp bay lên và trái tim tỏa ra, sau đó hiện nội dung (khoảng 1,4 giây).
- Tự cuộn nhẹ khoảng 2 giây sau khi hiệu ứng mở thiệp kết thúc (2,6 giây khi mở thẳng bằng URL), tốc độ 32px/giây. Dừng khi khách cuộn, chạm, nhấn phím điều hướng hoặc tương tác; không tự cuộn nếu thiết bị bật chế độ giảm chuyển động.
- Thông tin hai gia đình, lễ thành hôn, tiệc cưới, lịch và lịch trình.
- Album 7 ảnh với hiệu ứng 3D, chuyển ảnh, vuốt trên điện thoại và xem toàn màn hình trong hộp thoại.
- Đồng hồ đếm ngược đến 18:00 ngày 23/01/2027, giờ Việt Nam.
- Bản đồ, chỉ đường và thêm sự kiện vào Google Calendar.
- Xác nhận tham dự, sổ lưu bút, gợi ý lời chúc và tải QR mừng cưới.
- Hộp quà mừng với hai phong bì nổi nhẹ, bóng đổ và ánh sao nhấp nháy; rê chuột hoặc dùng bàn phím để phóng nhẹ và lắc phong bì theo mẫu. Nhấn/chạm để mở hộp QR.
- Nhạc nền “50 năm về sau” theo bản demo, phát lặp khi mở thiệp, nút bật/tắt ở góc dưới bên phải. Nếu trình duyệt chặn tự phát, nhấn nút nhạc để nghe.

Ảnh, CSS và phông chữ đã lưu trong `assets/`. Bản đồ, chỉ đường và Google Calendar cần Internet.

**Phạm vi:** Đây là bản sao giao diện trang demo, không bao gồm mã nguồn backend, trang quản trị, dịch vụ tạo thiệp hay AI của hệ thống gốc. Xác nhận tham dự vẫn lưu bằng `localStorage` trên trình duyệt hiện tại. Sổ lời chúc đã tích hợp Google Sheets + Apps Script, chờ duyệt và đọc danh sách công khai, không dùng CAPTCHA. Cần cấu hình theo [GOOGLE-SHEETS-SETUP.md](GOOGLE-SHEETS-SETUP.md) để bật nhận lời chúc; khi chưa cấu hình, nút gửi khóa và danh sách ghi rõ là mẫu. Nút gợi ý lời chúc dùng các câu soạn sẵn.

Tên, ngày cưới, địa chỉ, hình ảnh, lời chúc mẫu và thông tin ngân hàng/QR được giữ theo trang demo. Thay thông tin mẫu trước khi dùng cho thiệp thật. Tài nguyên của mẫu giữ quyền sở hữu theo nguồn gốc của chúng.

## Chỉnh sửa

- `index.html`: tên, ngày, gia đình, địa chỉ, ảnh, lịch trình, ngân hàng và các liên kết.
- `styles.css`: các hiệu ứng và phần CSS bổ sung.
- `app.js`: tương tác, lưu dữ liệu và thời điểm đếm ngược. Nếu đổi ngày cưới, cần cập nhật cả lịch hiển thị, liên kết Google Calendar và mốc thời gian trong file này.
- `guestbook.js`, `guestbook-config.js`: gửi/đọc lời chúc và cấu hình công khai (URL Web App).
- `google-apps-script/`: mã để triển khai bằng tài khoản Google; cấu hình SPREADSHEET_ID trong Script Properties.
- `assets/wedding-music.mp3`: nhạc nền tải từ `https://cdn.chungdoi.com/music/50-nam-ve-sau.mp3`; thay file này để đổi bài hát.
- `assets/`: tài nguyên tải về. `manifest.json` ghi lại ánh xạ URL nguồn sang file tại máy.
- `server.cjs`: máy chủ tĩnh local, mặc định cổng 3000.

## Kiểm tra

```sh
npm run check
```

Bài kiểm tra trình duyệt dùng `playwright-core` với Chrome cài sẵn trên Windows. Chạy `npm install`, khởi động website rồi chạy:

```sh
node scripts/verify.cjs
```

Kiểm tra giao diện ở chiều rộng 320, 390, 768 và 1440px; mở thiệp, album, lightbox, lưu xác nhận, khóa sổ lời chúc khi chưa cấu hình và tải QR. Ảnh chụp kiểm tra lưu ở `artifacts/` (không đưa vào Git). Bản đồ được thay bằng nội dung giả trong bài kiểm tra để không phụ thuộc mạng; tích hợp Google Maps thực tế cần kiểm tra với Internet.

Chạy `npm run test:guestbook` để kiểm tra logic bảo vệ Apps Script bằng mô phỏng dịch vụ; chạy `node scripts/verify-guestbook.cjs` để kiểm tra giao diện/API giả lập. Google Sheets thật phải được kiểm tra sau khi thiết lập tài khoản theo hướng dẫn.
