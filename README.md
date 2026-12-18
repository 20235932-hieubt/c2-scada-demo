# C2 SCADA

**[Vercel + MongoDB Atlas](MONGODB.md)** · Cấu hình đề xuất cho demo mới. Không cần Supabase khi dùng MongoDB.

[Triển khai Vercel và Supabase](VERCEL.md) · [SQL khởi tạo](supabase/setup.sql). Mật khẩu demo mặc định trong phần chạy cục bộ không dùng được trên Vercel.

[Hướng dẫn đưa bản demo lên Render](RENDER.md) · Chọn một Web Service Node.js cho cả giao diện và API.

Giao diện vận hành hai màn hình theo [thiết kế chính](https://www.figma.com/design/NAinONNDkJ0f21PEMZwraP/?node-id=140-76742). Ứng dụng chạy cục bộ với dữ liệu mô phỏng. Không kết nối hệ thống điều khiển thật.

## Cài đặt

Dùng Node.js 22.23.3 và npm 10.9.9 như môi trường kiểm thử. Cần Internet trong bước cài gói. Từ thư mục chứa package.json chạy

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra. Trang đăng nhập tương ứng #/25. Dùng các tab nghiệp vụ để thao tác. [Bảng đối chiếu](IMPLEMENTATION.md) ghi các mã giao diện. Những bước phụ thuộc vào quyền hoặc dữ liệu sẽ kiểm tra trạng thái phiên kể cả khi mở bằng URL. Mỗi bảng tự điều chỉnh lưới, chữ và biểu đồ theo chiều rộng cửa sổ. Ở 3840 × 1080, hai bảng nằm cạnh nhau. Chế độ gộp cũng dùng hai cột từ 3600 px hoặc khi rộng tối thiểu 2200 px với tỷ lệ ngang/dọc từ 2,5. Các cửa sổ khác xếp bảng giám sát trên bảng thao tác. Dưới 960 px, cuộn ngang bên trong từng bảng để giữ chữ và nút đủ lớn. Bảng vận hành giữ tỷ lệ 16∶9, vì vậy cửa sổ thấp có thể cần cuộn dọc.

## Demo với hai cửa sổ riêng

1. Chọn Extend trong Windows + P. Đặt hai màn hình Full HD ở mức hiển thị 100%.
2. Chạy **npm run dual** thay cho npm run dev. Nếu Vite đang chạy, mở đường dẫn **/#/dual** trên cùng địa chỉ và cổng Vite.
3. Nhấn **Mở hai màn hình**. Cho phép cửa sổ bật lên nếu trình duyệt chặn. Có thể mở thủ công **/#/monitor** và **/#/workspace** trong hai cửa sổ cùng hồ sơ trình duyệt, cùng giao thức, tên miền và cổng.
4. Đưa cửa sổ giám sát sang màn 01, cửa sổ thao tác sang màn 02. Nhấn F11 trong từng cửa sổ. Đăng nhập tại màn 02.
5. Thử cuong với mật khẩu demo. Chọn trạm ở màn 01 để xem chi tiết ở màn 02. Mở cảnh báo áp suất cao và tiếp nhận ở màn 02, kiểm tra số cảnh báo chưa nhận ở màn 01.

Cặp cửa sổ này dùng một phiên đăng nhập. Khi đăng nhập ở workspace, monitor kiểm tra phiên với máy chủ. Đăng xuất sẽ khóa cả hai. Các tab thông thường giữ nguyên quy tắc khóa phiên khi đổi tài khoản. Không mở cặp này ở hai hồ sơ trình duyệt riêng hoặc hai máy khác nhau. Mỗi cửa sổ đo kích thước độc lập. 1920 × 1080 ở mức thu phóng 100% là kích thước gốc của bảng. Khi dùng hai màn có độ phân giải khác nhau, đưa từng cửa sổ lên màn tương ứng và nhấn F11. Các khung nền tối và tiếng Anh có trong thiết kế được hiển thị đồng thời ở hai bên, phạm vi vẫn theo các frame mẫu. Không có cơ chế tự di chuyển cửa sổ sang màn vật lý.

## Đăng nhập và vai trò

Khi chưa có phiên, ứng dụng mở #/25. Trên màn hình hẹp, ô tài khoản ở bảng thứ hai được lấy nét tự động. Điền tên tài khoản, nhập mật khẩu và nhấn Enter hoặc Đăng nhập. Bấm tên ở góc trên bên phải rồi chọn Đăng xuất để chuyển người dùng. Dùng cửa sổ riêng tư hoặc hồ sơ trình duyệt khác khi thử nhiều phiên đồng thời.

**Mật khẩu demo mặc định cho cả 9 tài khoản là demo.** Tài khoản được khởi tạo tự động khi máy chủ chạy. Để thay mật khẩu chung, đặt biến môi trường tiến trình C2_DEMO_PASSWORD trước khi chạy npm run dev hoặc npm start. Ví dụ trong PowerShell dùng $env:C2_DEMO_PASSWORD = 'mat-khau-thu'. Bộ kiểm thử tự động dùng mật khẩu mặc định.

| Vai trò | Tên đăng nhập | Trang đầu | Quyền minh họa |
|---|---|---|---|
| Vận hành | cuong, an, van | #/1 hoặc phiếu chờ nhận | Tiếp nhận cảnh báo, gửi yêu cầu, bàn giao và nhận ca |
| Trưởng ca | thanh, ha | Yêu cầu chờ duyệt, rà soát hoặc sự cố | Duyệt, từ chối, phân công và xác nhận hoàn thành |
| Kỹ sư | bao | Biểu đồ hoặc rà soát chờ kiểm tra | Kiểm tra tín hiệu, gửi kết luận và cập nhật xử lý |
| Bảo trì | minh, lan | Tổng quan hoặc công việc được giao | Cập nhật xử lý sự cố |
| Quản lý | dung | #/26 | Xem báo cáo, lưu kết luận và xuất CSV |

Quyền demo dựa trên sơ đồ trang, storyboard và 7 hành trình trong báo cáo VuaGiaoDien. Chưa có ma trận quyền chính thức. Các trang tổng quan và nhiều dữ liệu mẫu dùng chung. Truy cập màn hình bị giới hạn bằng URL sẽ đưa người dùng về trang đầu theo vai trò.

### Quy tắc làm việc trong phiên

Tài khoản chỉ thay đổi sau khi đăng xuất và đăng nhập. Các tab dùng chung cookie. Khi một tab thay đổi phiên đăng nhập, các tab khác bị khóa ở màn đăng nhập. Muốn thử đồng thời nhiều vai trò, mở các hồ sơ trình duyệt riêng biệt. Máy chủ cập nhật trạng thái trong phiên khoảng mỗi 1 giây và khi lấy lại tiêu điểm.

Màn giám sát giữ vị trí cố định. Màn thao tác hiển thị công việc của người đang đăng nhập. Khi chưa có việc, một số tab được giữ nguyên vị trí nhưng không mở được. URL không đủ điều kiện sẽ đưa người dùng về màn phù hợp với chính phiên đó. Sau khi gửi yêu cầu, dùng lại tab tương ứng để xem quyết định khi người có trách nhiệm đã xử lý.

### Chuyển màn hình

Khi chuyển tab, bảng hiện tại vẫn hiển thị trong lúc tải giao diện tiếp theo. Các bước chỉ có khung thao tác như bộ lọc, xác nhận và lịch sử vẫn giữ bảng giám sát. Trên trình duyệt hỗ trợ View Transitions, vùng thao tác chuyển mờ trong 155 ms. Menu và hộp chi tiết xuất hiện trong 110 ms. Tùy chọn giảm chuyển động của hệ điều hành sẽ tắt các hiệu ứng này.

### Cách chọn đúng hồ sơ

- Chọn trạm và thiết bị cần thao tác. Khi có nhiều hồ sơ, chọn mã tương ứng trong tab **Xin quyền** hoặc **Rà soát nhiễu**. Có thể tạo yêu cầu cho thiết bị khác từ sơ đồ trạm hoặc từ danh sách. Mỗi bơm chỉ có một yêu cầu dừng đang xử lý. Mỗi tín hiệu cảnh báo chỉ có một lượt rà soát đang mở.
- Với yêu cầu dừng và rà soát, người gửi chọn Thành hoặc Hà. Khi vận hành lập sự cố, người phụ trách là trưởng ca trực hiện tại, ban đầu là Thành. Trưởng ca tự lập sự cố sẽ phụ trách hồ sơ đó. Người được giao có thể là Minh, Lan hoặc Bảo. Để ghi nhận tin báo qua điện thoại, trưởng ca mở trạm, chọn **Lập sự cố** và nhập mô tả.
- Khi có nhiều sự cố, chọn đúng mã INC trong danh sách. Không tự đóng hồ sơ khi lưu kết quả, nhận ca hoặc gắn cờ nghi nhiễu. Nếu hai phiên cùng sửa, phiên dùng phiên bản cũ phải kiểm tra lại dữ liệu mới.
- Khi lệnh dừng quá hạn, mở **Lập sự cố** tại kết quả lệnh. Hồ sơ liên kết chỉ được tạo một lần. Bàn giao giữ cả mã lệnh và trạng thái chưa xác minh. Đóng sự cố không thay thế phản hồi thiết bị. Sau khi lưu kết quả kiểm tra, trưởng ca phụ trách cần đối soát trước khi đóng hồ sơ.
- Khi không đăng nhập, bảng tổng quan chỉ nhận trạng thái thiết bị và cảnh báo. Đăng nhập vào tài khoản được chọn để nhận ca và xác nhận. Mỗi ca demo có tối đa một phiếu đang chờ nhận. Lịch sử phiếu chỉ dành cho người giao và người nhận. Chọn mã sự cố trong phiếu đã lưu để tra trạng thái hiện tại.

### Các thao tác bổ sung

Bấm tên tài khoản ở góc trên của màn thao tác để mở menu. Với hai màn hình, thao tác tại cửa sổ workspace. Các phiên của những người khác nhau phải dùng hồ sơ trình duyệt riêng.

| Tài khoản | Cách thử | Kết quả cần thấy |
|---|---|---|
| Vận hành | Mở **Công việc của tôi**, chọn mã yêu cầu hoặc sự cố | Đúng hồ sơ, trạm và trạng thái của người đăng nhập |
| Người giao ca | Gửi phiếu, bấm **Thu hồi phiếu** khi chưa được nhận | Có thể chọn người khác và gửi lại bằng mã mới. Phiếu đã nhận giữ nguyên |
| Thành và Hà | Thành chọn **Trưởng ca trực**, giao cho Hà. Hà vào cùng mục để nhận trực | Sau khi Hà xác nhận, các sự cố mở do Thành phụ trách chuyển cho Hà. Người xử lý hiện tại vẫn giữ nhiệm vụ. Các yêu cầu gửi đích danh giữ người duyệt cũ |
| Trưởng ca phụ trách | Trong sự cố đang xử lý, mở menu tài khoản và chọn **Đổi người xử lý** | Phải ghi lý do. Người cũ mất quyền cập nhật. Người mới nhập kết quả mới. Menu **Lịch sử hồ sơ** lưu các lần cập nhật |
| Bảo và trưởng ca | Bảo nhập bằng chứng, kết luận và chọn **Đề xuất sửa chữa**. Trưởng ca nhập phản hồi, chọn **Phản hồi và lập sự cố** | Mã REV và INC có liên kết. Người gắn cờ mở sự cố từ phản hồi. Nút **Gửi kết quả** chỉ phản hồi |
| Trưởng ca | Chọn **Ghi nhận ngoại lệ** và nhập trạm, loại sự kiện, bằng chứng | Nhật ký và báo cáo cập nhật theo thời điểm ghi nhận. Việc ghi nhận không tự tắt hay ẩn cảnh báo |
| Dung | Ở Báo cáo, chọn phạm vi rồi bấm bảng đối chiếu hoặc mở **Số liệu hệ thống cũ** trong menu | Nhập nguồn, tỷ lệ ACK theo %, thời gian theo giây và bốn số đếm. Lưu, kiểm tra chênh lệch và xuất CSV |

**Cách đọc báo cáo.** Cảnh báo bị bỏ sót, cảnh báo tạm gác và lỗi thao tác là số ngoại lệ đã được trưởng ca ghi nhận kèm bằng chứng. Giá trị 0 nghĩa là chưa có bản ghi trong khoảng được theo dõi. Dấu gạch cho biết thiếu dữ liệu. Tỷ lệ ACK so sánh bằng điểm phần trăm. Không dùng số minh họa của thiết kế làm số liệu cũ. Cần tự đối chiếu nguồn và phạm vi trước khi nhập. Hệ thống lưu riêng từng bộ số và kết luận theo ngày, trạm và ca.

**Thử lệnh quá hạn.** Trong .env đặt VITE_MOCK_PLC=timeout, khởi động lại Vite và thử với một bơm đang chạy. Từ kết quả quá hạn chọn **Lập sự cố**. Sau khi phân công và lưu cập nhật, trưởng ca mở **Đối soát PLC mô phỏng**. Phép đọc mới do VITE_MOCK_READBACK quy định. Giá trị running trả về đang chạy, stopped trả về đã dừng, unavailable giữ trạng thái chưa xác minh. Mặc định dùng running. Thay đổi biến cần khởi động lại máy chủ. Thao tác này không gửi lại lệnh cũ. Chỉ sau khi có số đo mới, trưởng ca mới được xác nhận hoàn thành. Lịch sử vẫn ghi nhận lần quá hạn.

### Thử nghiệm nhiều vai trò

1. Dùng cuong chọn một bơm đang chạy, chọn Dừng, nhập lý do, chọn Thành rồi gửi yêu cầu. Đăng nhập thanh, chọn Xin quyền để đến #/14. Sau khi trưởng ca duyệt, đăng nhập lại cuong và chọn Xin quyền để đến #/15. Máy chủ kiểm tra đúng người gửi. Phản hồi sau xác nhận chỉ là mô phỏng.
2. Dùng cuong tại #/21, chọn An và gửi bàn giao. Dùng an, chọn Bàn giao để đến #/23 và nhận ca. Máy chủ từ chối người nhận khác.
3. Để rà soát, dùng cuong tại #/29, bao tại #/30, thanh tại #/31 rồi xem kết quả tại #/32 với cuong. Người gắn cờ xem phản hồi sau khi trưởng ca đã gửi kết quả. Trước đó, kỹ sư mới có thể gửi đánh giá và chỉ trưởng ca đã chọn được kết luận.
4. Từ cảnh báo Trạm 03, dùng cuong lập sự cố. Người lập theo dõi tiến độ. Dùng thanh mở Sự cố và phân công cho lan. Chỉ lan và trưởng ca cập nhật được kết quả của hồ sơ này. Chỉ trưởng ca được xác nhận hoàn thành. Người vận hành mở Sự cố để xem kết quả.
5. Dùng dung xem báo cáo. Không có thao tác phê duyệt hay phân công trong phiên này.

### Dữ liệu vận hành

Máy chủ lưu nghiệp vụ trong `.c2/operations.json`. Mỗi thao tác hợp lệ cập nhật hồ sơ và nhật ký trong cùng một lần ghi. Khi khởi động lại, đăng nhập lại để tiếp tục. Chỉ chạy một tiến trình cho mỗi thư mục dữ liệu. Muốn tạo ca demo sạch, dừng Vite, đổi tên thư mục .c2 để giữ bản cũ, chạy lại rồi dùng hồ sơ trình duyệt mới để tránh lấy bộ lọc và bản nháp trước đó.

- Chọn thẻ trạm ở màn 01. Trạm 04 mất kết nối, không cho gửi lệnh. Tại Trạm 03 hoặc 05, tiếp nhận cảnh báo sẽ đổi bộ đếm và ghi người nhận trong lịch sử. Cảnh báo còn hiệu lực sau khi tiếp nhận. Với Trạm 04, chọn Tiếp nhận trong vùng trạng thái mất kết nối.
- Thử hai phiên riêng biệt. Ở phiên cuong chọn Trạm 02, Dừng tại dòng Bơm 02, nhập lý do, chọn Hà và gửi. Ở phiên ha mở Xin quyền. Kiểm tra trạm và bơm, duyệt hoặc nhập ý kiến để từ chối. Khi được duyệt, cuong xác nhận ở phiên ban đầu. Chỉ phản hồi thành công của PLC mô phỏng mới đổi trạng thái bơm. Chọn Mở trạm, Bật và xác nhận để thử bước tiếp theo.
- Tại Sự cố, mỗi hồ sơ có trạng thái, người thực hiện và lịch sử riêng. Chọn bộ lọc Tất cả để tìm hồ sơ đã đóng. Chọn phiếu khác trong danh sách để xem, chọn lại phiếu hiện tại để đọc chi tiết. Mỗi phiên có lựa chọn riêng. Khi hai người cùng cập nhật, máy chủ kiểm tra phiên bản hồ sơ.
- Khi nhận ca, hệ thống lưu người giao, người nhận, ghi chú và danh sách cảnh báo, sự cố mở tại thời điểm đó. Mở Lịch sử bàn giao rồi Xem chi tiết để xem bản lưu.
- Tại Biểu đồ, chọn trạm, tín hiệu và khoảng thời gian. Di chuyển con trỏ trên đường biểu diễn hoặc dùng phím mũi tên khi biểu đồ có tiêu điểm. Các điểm đo được tạo từ dữ liệu mô phỏng. Trạm 04 mất kết nối nên không cung cấp số đo mới.
- Nhật ký lấy các sự kiện đã ghi từ máy chủ. Bấm vào một dòng để đọc chi tiết. Khi vào từ kết quả lệnh, dùng Xóa bộ lọc để trở lại toàn bộ nhật ký.
- Báo cáo dùng giờ Việt Nam. Ca ngày từ 07:00 đến trước 19:00. Lọc theo ngày dương lịch, trạm và ca. ACK và thời gian phản hồi dựa trên ba cảnh báo khởi tạo trong phạm vi đã chọn. Lệnh chờ tính các lệnh dừng đã gửi chưa có kết quả xác nhận, từ chối hoặc đối soát đến hết ngày cuối kỳ.


### Phiên và giới hạn

- server/auth.ts tạo phiên ngẫu nhiên trên máy chủ, đặt cookie HttpOnly với SameSite Strict và thời hạn tuyệt đối 8 giờ. Tải lại trang sẽ kiểm tra lại phiên. Đăng xuất thu hồi phiên. Khởi động lại máy chủ xóa phiên đăng nhập. Dữ liệu nghiệp vụ giữ nguyên. Yêu cầu dừng, rà soát và sự cố có mã và trạng thái riêng. Khi đọc tệp ca cũ, hệ thống chuyển hồ sơ còn lưu sang danh sách mới và giữ nhật ký. Không khôi phục được các trường đã bị ghi đè trước đó.
- src/access.ts định nghĩa quyền, src/Session.tsx kiểm tra route, src/auth.ts gọi API. POST /api/login, /api/logout, /api/action cần header X-C2 bằng 1. GET /api/session trả hồ sơ và trạng thái đã lọc theo người dùng. src/workflow.ts quyết định màn hiển thị. Máy chủ xác minh vai trò cho các thao tác đã nối API. Các lựa chọn cục bộ và bản nháp lưu riêng theo khóa c2.<tên đăng nhập> trong localStorage. Không lưu mật khẩu vào localStorage. Không dùng thông tin thật.
- Không bắt buộc tạo .env. VITE_MOCK_PLC nhận confirmed, rejected hoặc timeout. Thay đổi biến này cần khởi động lại Vite để áp dụng cho lệnh dừng tiếp theo.

## Mã nguồn

React 19, TypeScript strict, Vite 8, Tailwind CSS 4, CSS Modules, React Router, React Hook Form và Zod. Font Be Vietnam Pro tải từ gói Fontsource khi build và được phục vụ tại chỗ.

- src/design chứa dữ liệu phân cấp của các frame. Mỗi mục gồm kích thước, tọa độ tương đối trong nhóm, tham chiếu kiểu và nội dung hoặc danh sách mục con. Dữ liệu được tải theo route.
- src/model.ts tạo các đường lưới dùng chung từ biên của các phần tử cùng cấp. src/App.tsx dựng các ô CSS Grid, văn bản, trường nhập và hình SVG. src/styles.json và src/tokens.css chứa kiểu và bảng màu. public chứa các SVG xuất từ Figma.
- src/operations.tsx xử lý tương tác, src/routes.ts ánh xạ đích, src/stations.ts cập nhật dữ liệu trạm, src/Calendar.tsx dựng lịch. src/service.ts chứa các hàm mô phỏng, lưu trữ, lọc và tạo CSV.
- server/store/ledger.ts lưu trạng thái, giao dịch, nhật ký và phản hồi PLC mô phỏng. server/store/jobs.ts quản lý từng yêu cầu và quyền truy cập. server/shift.ts kiểm tra người tham gia và thứ tự xử lý. src/project.ts ánh xạ dữ liệu vào bố cục, src/Trend.tsx vẽ biểu đồ và src/analytics.ts tính báo cáo.
- tests chứa Vitest, Playwright và chương trình so sánh ảnh. Chạy npm run format để định dạng bằng Prettier.

## Kiểm thử và build

```sh
npm run lint
npm run typecheck
npm run test
npm run e2e
npm run build
node tests/timeout.mjs
```

Sau bước build, tests/timeout.mjs mở bản preview trên cổng 5192 với dữ liệu tạm riêng để thử lệnh quá hạn, liên kết sự cố, chuyển ca và tra cứu lại hồ sơ. Các bài kiểm thử dùng dữ liệu riêng và chạy theo thứ tự trong tệp. Playwright mặc định dùng Microsoft Edge đã cài và tự chạy Vite trên cổng 5181. Có thể cài Chromium bằng npx playwright install chromium rồi đặt biến môi trường CHANNEL=chromium. Để đo lại Pixelmatch, xuất các frame Figma riêng biệt ở 1x vào references/1.png đến references/73.png theo bảng đối chiếu. Ảnh tham chiếu chỉ dùng kiểm thử và không nằm trong mã chạy. Chạy npm run dev -- --port 5181 và ở terminal khác chạy node tests/visual.mjs 1 13 hoặc bỏ các số để kiểm tra các ảnh tham chiếu. Các trạng thái chưa đủ điều kiện trong phiên hiện tại sẽ được bỏ qua. Kết quả lưu trong visual-results.

## Chạy bản build và tích hợp

Sau npm run build, chạy npm start để kiểm tra bản build cục bộ cùng API. Cần giữ thư mục server, src, vite.config.ts, các gói phát triển và dist. Chỉ phục vụ dist bằng máy chủ tĩnh sẽ thiếu API đăng nhập.

Không dùng Vite preview cho dịch vụ công khai. Trên Render dùng npm run start:render và chỉ dùng dữ liệu mô phỏng. Trước triển khai thực tế, thay tài khoản dùng chung bằng hệ thống danh tính chính thức, lưu phiên và nhật ký bền vững, kiểm tra quyền từng đối tượng trên backend, kết nối API nghiệp vụ và xác nhận ma trận quyền. Không có kết nối PLC thật.
