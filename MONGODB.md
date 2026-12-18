# C2 SCADA trên Vercel và MongoDB Atlas

## Tạo cơ sở dữ liệu

1. Tạo cluster riêng trong [MongoDB Atlas](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/). Chọn vùng gần Vercel Functions.
2. Tạo Database User với quyền readWrite chỉ trên c2_demo. Trong Network Access, cho phép IP đầu ra của môi trường chạy API. Nếu cần danh sách IP cố định, cấu hình IP đầu ra tĩnh cho Functions. Tránh mở cho mọi IP. Khi nhập dữ liệu từ máy cá nhân, chỉ cấp thêm IP máy đó trong thời gian nhập.
3. Chọn Connect → Drivers → Node.js, sao chép URI dạng mongodb+srv và thay thông tin đăng nhập. Mã hóa phần tên và mật khẩu có ký tự đặc biệt theo chuẩn URL. Không đưa URI vào Git, chat hoặc biến VITE_.

## Biến môi trường Vercel

Trong Settings → Environment Variables, đặt cho Production trước khi build. Dùng database và tài khoản riêng cho Preview.

| Biến | Giá trị |
| --- | --- |
| MONGODB_URI | Chuỗi kết nối bí mật từ Atlas |
| MONGODB_DB | Tên database, mặc định c2_demo. Biến này quyết định nơi lưu kể cả khi URI có tên database khác |
| C2_DEMO_PASSWORD | Mật khẩu demo riêng từ 12 đến 128 ký tự |

Đặt mật khẩu riêng cho từng người bằng C2_PASSWORD_CUONG, C2_PASSWORD_VAN, C2_PASSWORD_AN, C2_PASSWORD_THANH, C2_PASSWORD_HA, C2_PASSWORD_BAO, C2_PASSWORD_MINH, C2_PASSWORD_LAN, C2_PASSWORD_DUNG. Tài khoản chưa đặt riêng dùng mật khẩu chung. Phân quyền do API quản lý.

Khi có MONGODB_URI, API dùng MongoDB và dừng nếu kết nối lỗi. Không cần cấu hình Supabase. Nếu bỏ MONGODB_URI, cấu hình [Supabase](VERCEL.md) cũ vẫn dùng được. Sau khi đổi biến hãy triển khai lại để cập nhật cả giao diện. Hai kho không tự sao chép dữ liệu.

## Nhập ca cũ nếu cần

Bỏ qua bước này nếu muốn bắt đầu ca demo mới. Để giữ ca hiện tại, hoàn tất lệnh mô phỏng đang chờ, dừng thao tác trên hệ thống cũ và sao lưu trước khi chuyển. Nhập vào database mới trước lần đăng nhập đầu tiên. Có thể dùng tệp cục bộ hoặc tệp JSON xuất đúng một dòng c2_state từ Supabase. Giữ kín bản xuất vì có thể chứa phiên đăng nhập.

Dùng Node.js 22.18 trở lên trong nhánh 22.x, chạy npm ci tại thư mục dự án. Kiểm tra tệp trước, thay đường dẫn nếu dùng bản xuất khác.

```powershell
npm run import:mongo -- .c2/operations.json
```

Sau khi kiểm tra số phiếu và sự kiện, đặt MONGODB_URI và MONGODB_DB trong môi trường terminal cục bộ trỏ đến đúng database đích. Lệnh sau mới ghi dữ liệu.

```powershell
npm run import:mongo -- .c2/operations.json --apply
```

Lệnh từ chối ghi đè ca đã có dữ liệu. Phiên đăng nhập và số lần đăng nhập sai không được chuyển. Đăng nhập lại và đối chiếu nhật ký trước khi cho người khác sử dụng.

## Triển khai và kiểm tra

1. Import kho mã nguồn riêng tư tại [Vercel](https://vercel.com/new). Root Directory chứa package.json, api, server, src và vercel.json. Chọn Vite, Node.js 22.x, npm run build, đầu ra dist.
2. Sau khi deploy, mở /api/health và kiểm tra {"ok":true}. Nếu lỗi 503, kiểm tra biến môi trường, IP, quyền database và mật khẩu đã mã hóa.
3. Mở /#/dual, cho phép popup và đăng nhập ở workspace. Dùng hồ sơ trình duyệt khác để thử người duyệt. Tạo yêu cầu, duyệt, rồi tải lại để kiểm tra trạng thái. Hai màn hình lấy cập nhật định kỳ qua API.
4. npm run dual và Render vẫn dùng tệp cục bộ. Dữ liệu demo trên Vercel nằm trong một tài liệu shift của collection c2_state, giới hạn [16 MiB](https://www.mongodb.com/docs/manual/reference/limits/) cho cả ca. Chỉ dùng cho demo quy mô nhỏ, không điều khiển PLC thật.

