# C2 SCADA trên Vercel và Supabase

Nếu dùng MongoDB, xem [hướng dẫn MongoDB](MONGODB.md) thay cho các bước bên dưới. MONGODB_URI được ưu tiên khi có cả hai cấu hình.

Một dự án Vercel phục vụ giao diện Vite và các API Node trong api/[operation].ts. Một dự án Supabase riêng lưu trạng thái ca demo. Không cần chạy đồng thời Render. Phiên bản này không kết nối PLC hoặc nguồn dữ liệu thật.

## 1. Chuẩn bị Supabase

1. Tạo dự án riêng trên https://supabase.com/dashboard. Nên chọn Singapore nếu có sẵn và đặt vùng chạy Functions trên Vercel gần cơ sở dữ liệu.
2. Mở SQL Editor, tạo truy vấn mới, dán toàn bộ [supabase/setup.sql](supabase/setup.sql) và chạy một lần. Chạy lại không xóa dữ liệu ca.
3. Trong Connect hoặc Settings → API Keys, lấy Project URL, Secret key và Publishable key. Giữ Secret key riêng trong biến môi trường máy chủ. Không gửi khóa qua chat hay đưa vào Git.

## 2. Tạo dự án Vercel

Đưa nội dung mã nguồn đã giải nén lên kho GitHub riêng tư. Thư mục gốc của kho phải chứa package.json, api, server, src, public và vercel.json. Không đưa dữ liệu cá nhân, .env, .c2 hay node_modules lên kho.

Mở https://vercel.com/new và import kho. Chọn Vite, Node.js 22.x, giữ mặc định bước cài đặt. Lệnh build là npm run build, kết quả ở dist. Vercel nhận API từ thư mục api. Không đặt dist làm Root Directory.

### Biến môi trường

Khai báo tại Settings → Environment Variables trước khi Deploy. Ưu tiên phạm vi Production. Không kết nối nhánh thử nghiệm không tin cậy vào cùng cơ sở dữ liệu.

| Tên | Giá trị |
|---|---|
| SUPABASE_URL | Project URL dạng https://PROJECT.supabase.co |
| SUPABASE_SECRET_KEY | Secret key dạng sb_secret_… chỉ dùng trên máy chủ |
| C2_DEMO_PASSWORD | Mật khẩu demo riêng từ 12 đến 128 ký tự |
| VITE_SUPABASE_URL | Cùng Project URL như SUPABASE_URL |
| VITE_SUPABASE_PUBLISHABLE_KEY | Publishable key dạng sb_publishable_… dành cho trình duyệt |

Hai biến VITE_SUPABASE dùng cho Realtime. Nếu bỏ cả hai, giao diện vẫn kiểm tra định kỳ qua API. Sau khi thay đổi biến, triển khai lại. Tuyệt đối không đặt khóa bí mật trong biến VITE_.

Với demo nhiều người, giữ kín mật khẩu chung và đặt mật khẩu riêng 12–128 ký tự cho từng người bằng C2_PASSWORD_CUONG, C2_PASSWORD_VAN, C2_PASSWORD_AN, C2_PASSWORD_THANH, C2_PASSWORD_HA, C2_PASSWORD_BAO, C2_PASSWORD_MINH, C2_PASSWORD_LAN, C2_PASSWORD_DUNG. Người biết mật khẩu chung có thể đăng nhập mọi tài khoản chưa đặt mật khẩu riêng. Danh sách người dùng và vai trò vẫn do máy chủ C2 quản lý. Đây không phải Supabase Auth.

## 3. Kiểm tra sau khi Deploy

- Mở /api/health trên tên miền Vercel. Kết quả {"ok":true} xác nhận máy chủ có thể đọc dòng dữ liệu. Nếu trả 503, kiểm tra phạm vi biến, khóa máy chủ, dự án Supabase và kết quả chạy SQL.
- Mở /#/dual để dùng hai màn hình. Cho phép popup hoặc mở /#/monitor và /#/workspace trong cùng hồ sơ trình duyệt. Đăng nhập ở workspace.
- Dùng cuong gửi yêu cầu, mở hồ sơ trình duyệt khác đăng nhập thanh để duyệt. Quay lại cuong, kiểm tra quyết định, tải lại trang và kiểm tra nhật ký. Dùng cùng tên miền cho các phiên.
- Lần chạy đầu tạo ca demo mới. Dữ liệu ở D:\uiux\.c2 không tự đồng bộ. Hai dự án Vercel cùng kết nối một Supabase sẽ dùng chung ca.

## Phạm vi lưu trữ

Bảng c2_state lưu ca, hồ sơ, nhật ký, trạng thái công việc, mã băm của phiên 8 giờ và giới hạn đăng nhập trong một bản ghi JSONB. Mỗi lần cập nhật phải khớp phiên bản trước đó, nếu xung đột máy chủ tải lại và kiểm tra quyền lần nữa. Thiết kế dành cho nhóm demo nhỏ. Không dùng cho dữ liệu sản xuất hoặc nhật ký lớn. Hết hạn phản hồi PLC mô phỏng được xử lý tại lần gọi API kế tiếp.

Bảng c2_signal chỉ phát số phiên bản khi có thay đổi nghiệp vụ. Dữ liệu chi tiết được tải bằng API theo quyền. Nếu mất WebSocket, ứng dụng vẫn kiểm tra định kỳ. Chỉ cho phép đọc công khai bảng tín hiệu. Không thêm c2_state vào kênh Realtime công khai.

## Kiểm thử cục bộ

Dùng Node.js 22.18 trở lên trong nhánh 22.x. Chạy npm ci, npm run build, npm test và npm run test:vercel. Bài thử Vercel tạo các tiến trình Node riêng với API PostgREST giả lập, không cần khóa thật. npm run dual vẫn chạy chế độ cục bộ theo README. Các lệnh kiểm thử này không xác minh cấu hình tài khoản Vercel, SQL hay WebSocket trên dự án Supabase thật.
