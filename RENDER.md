# Đưa C2 SCADA lên Render

Bản demo dùng một Web Service Node.js để phục vụ giao diện React và API cùng tên miền. Tệp cấu hình mặc định dùng gói Free ở Singapore. Không đưa dữ liệu vận hành thật vào dịch vụ này. Địa chỉ demo có thể truy cập công khai, gồm cả bảng giám sát mô phỏng trước khi đăng nhập.

## Dùng Blueprint

1. Giải nén mã nguồn và đưa nội dung vào một kho GitHub riêng tư. Đặt `package.json`, `package-lock.json` và `render.yaml` ngay thư mục gốc của kho. Không đưa `.env`, `.c2`, `dist`, `node_modules` hoặc tệp ZIP vào kho.
2. Trong [Render Dashboard](https://dashboard.render.com/), chọn **New → Blueprint**. Kết nối GitHub, cấp quyền đọc kho này rồi chọn kho và nhánh.
3. Để đường dẫn mặc định **render.yaml** cho demo Free. Nếu cần giữ lịch sử lâu dài, chọn **render-disk.yaml** ngay từ đầu. Cấu hình thứ hai có phí cho Web Service và ổ đĩa. Chỉ chọn một trong hai. Kiểm tra gói và chi phí trước khi xác nhận.
4. Nhập biến bí mật **C2_DEMO_PASSWORD** gồm 12–128 ký tự. Dùng mật khẩu riêng cho demo, tránh dùng lại mật khẩu cá nhân. Tên dịch vụ mặc định là c2-scada-demo. Đổi trường name nếu tên trùng. Kiểm tra danh sách tài nguyên rồi chọn **Deploy Blueprint**.
5. Khi dịch vụ chuyển sang **Live**, mở URL Render cung cấp. Kiểm tra đường dẫn `/healthz` trả về `ok`. Mở `/#/dual` trên cùng tên miền để chạy hai màn hình. Nếu trình duyệt chặn cửa sổ mới, mở `/#/monitor` và `/#/workspace` trong cùng hồ sơ trình duyệt. Đăng nhập ở màn thao tác.
6. Dùng tài khoản cuong để gửi yêu cầu, dùng thanh trong hồ sơ trình duyệt khác để duyệt. Không mở hai tài khoản trong hai tab chung phiên. Xem [README](README.md) để thử các luồng còn lại.

Cấu hình tắt tự triển khai mã sau mỗi lần đẩy commit. Để cập nhật mã thủ công, mở Web Service rồi chọn **Manual Deploy → Deploy latest commit**. Các thay đổi cấu hình Blueprint vẫn có thể được đồng bộ riêng.

## Nếu tạo Web Service thủ công

| Trường | Giá trị |
|---|---|
| Runtime | Node |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:render` |
| Health Check Path | `/healthz` |
| NODE_VERSION | `>=22.18.0 <23` |
| C2_DEMO_PASSWORD | Tạo dưới dạng biến bí mật, không ghi vào Git |
| C2_DATA_DIR | `./.c2` trên Free hoặc `/var/data/c2` khi đã gắn ổ đĩa ở `/var/data` |

Render tự cấp PORT. Dịch vụ nhận kết nối trên 0.0.0.0 khi RENDER=true. Dùng một instance vì dữ liệu nghiệp vụ lưu trong tệp JSON. Trên Free, khởi động lại, ngủ hoặc triển khai lại có thể làm mất toàn bộ thay đổi. Tệp trên máy cá nhân không đồng bộ lên dịch vụ. Phiên đăng nhập nằm trong RAM, nên sau khi khởi động lại cần đăng nhập lại kể cả khi có ổ đĩa.

## Phân quyền và thông tin đăng nhập

Các tài khoản chưa đặt mật khẩu riêng cùng dùng C2_DEMO_PASSWORD. Người biết mật khẩu chung có thể đăng nhập mọi tài khoản chưa đổi. Để demo đúng quyền giữa nhiều người, giữ kín mật khẩu chung và đặt biến riêng cho từng người tại **Environment** trên Render, ví dụ `C2_PASSWORD_CUONG` và `C2_PASSWORD_THANH`. Tên còn lại dùng hậu tố VAN, AN, HA, BAO, MINH, LAN, DUNG. Mật khẩu phải dài 12–128 ký tự. Không dùng tiền tố VITE_ cho mật khẩu. Render giới hạn 10 lần đăng nhập sai mỗi tài khoản trong một phút.

## Kiểm thử cục bộ

Chạy `npm ci`, `npm run build` và `npm run test:render`. Bài thử chạy Edge trên máy, dùng thư mục tạm và mật khẩu ngẫu nhiên, kiểm tra API, đăng nhập, khởi động lại và hai cửa sổ. Đặt CHANNEL=chromium nếu đã cài Chromium của Playwright. Tệp render.yaml được áp dụng trên hạ tầng Render khi tạo Blueprint.

Tham khảo [Blueprint](https://render.com/docs/infrastructure-as-code), [Web Services](https://render.com/docs/web-services), [Free](https://render.com/docs/free) và [Persistent Disks](https://render.com/docs/disks).
