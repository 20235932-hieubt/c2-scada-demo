# Ca demo cho 9 tài khoản

Chạy npm run demo:roles từ thư mục dự án sau khi cài gói bằng npm ci với Node 22.18 trở lên. Mở http://127.0.0.1:5188/#/dual và đăng nhập tại workspace. Mật khẩu cục bộ mặc định là demo nếu chưa đặt mật khẩu riêng. Dùng hồ sơ trình duyệt riêng cho mỗi người. Dữ liệu lưu tại .c2/demo/operations.json. Chạy lại giữ nguyên tiến độ.

## Dùng trên Vercel

Làm theo [hướng dẫn Atlas](MONGODB.md), chọn database riêng c2_demo_roles và cấp quyền readWrite trên database này. Đặt MONGODB_DB=c2_demo_roles cùng MONGODB_URI và C2_DEMO_PASSWORD trong Vercel, triển khai bản mã nguồn mới rồi mở /#/dual. Lượt gọi API nghiệp vụ đầu tiên tự tạo ca khi database chưa có dữ liệu. /api/health chỉ kiểm tra kết nối. Không cần nhập tệp. Nếu đã có ca tại đây, ứng dụng giữ nguyên ca đó. Dữ liệu cục bộ và Atlas độc lập.

## Thử theo vai trò

| Tài khoản | Thao tác gợi ý |
| --- | --- |
| cuong và thanh | Thành mở yêu cầu tại trạm 03, duyệt hoặc từ chối. Cường kiểm tra phản hồi. |
| an và ha | Hà xem yêu cầu riêng tại trạm 06. An kiểm tra quyết định. |
| van và bao | Bảo xem hồ sơ mực nước trạm 05 do Vân gửi, ghi nhận kết quả kiểm tra. |
| lan và thanh | Lan xem kết quả đã lưu trên INC-103. Thành kiểm tra rồi hoàn tất phiếu. |
| minh | Xem INC-104 đã hoàn tất và cập nhật INC-105 đang xử lý. |
| thanh | Phân công INC-106 tại trạm 04, kiểm tra phiếu xuất hiện cho đúng người nhận. |
| van | Xem bàn giao từ An và xác nhận nhận ca. |
| dung | Xem nhật ký và báo cáo trước và sau khi xử lý phiếu. |

Tất cả số liệu và tương tác thiết bị đều mô phỏng. Mật khẩu trên Vercel do người quản trị cấu hình.
