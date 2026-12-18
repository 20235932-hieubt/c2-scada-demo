# Báo cáo triển khai C2 SCADA

## Bố cục và chuyển cảnh

Lưới CSS trong từng bảng dùng đơn vị theo chiều rộng khung chứa. Điều chỉnh kích thước cửa sổ cũng cập nhật vùng tương tác của biểu đồ. Trước khi sửa, bảng 1920 px để trống 640 px bên phải trong cửa sổ 2560 px. Sau khi sửa, đã đo bảng giám sát và bảng thao tác ở 1280, 1366, 1536, 1920 và 2560 px trên Edge. Bộ lọc ở chế độ gộp 3840 × 1080 giữ hai bảng liền nhau.

Máy khách lưu tạm các mẫu giao diện đã tải và tải trước đích khi trỏ chuột hoặc chuyển tiêu điểm đến liên kết. Đã thử giữ yêu cầu tải Nhật ký để kiểm tra bảng cũ vẫn hiển thị khi chờ. Chuyển mờ dùng View Transitions 155 ms trên vùng thao tác. Bỏ hiệu ứng nếu người dùng bật giảm chuyển động hoặc trình duyệt không hỗ trợ. Thử nghiệm kích thước và chuyển cảnh dùng cửa sổ trình duyệt tự động, chưa đo tốc độ khung hình trên máy trình diễn thực tế.

## Chế độ hai cửa sổ

Thêm #/dual, #/monitor và #/workspace. Mã điều hướng dùng chung theo tài khoản và thời điểm hết phiên. Các sự kiện storage đồng bộ hai cửa sổ cùng trình duyệt. Playwright mở hai cửa sổ Edge, kiểm tra mỗi cửa sổ chỉ có một bảng 1920 × 1080, xác thực, chọn trạm, nhận cảnh báo, đổi khung nền tối và tiếng Anh, tải lại, mở danh sách và đăng xuất. Chưa thử vị trí cửa sổ trên hai màn hình vật lý.

## Phiên và trạng thái theo vai trò

Đã kiểm tra danh mục tám page Figma. Nguồn nghiệp vụ chính là [04 • Nguyên tắc HCI và kiểm thử theo vai trò](https://www.figma.com/design/NAinONNDkJ0f21PEMZwraP/?node-id=113-28410) và [06 • Prototype hai màn hình](https://www.figma.com/design/NAinONNDkJ0f21PEMZwraP/?node-id=178-6590) gồm 51 frame và 13 điểm đầu. Đã kiểm tra liên kết thao tác của các luồng và đối chiếu thêm mẫu xác thực trong page 07. Page 00–03 cung cấp tổng quan, nền tảng và thư viện thành phần. Page 05 cung cấp các màn hình thiết kế chính.

Các liên kết trình diễn xuyên vai trò trên prototype được diễn giải là chuyển việc. Phiên của người gửi không trở thành phiên của người nhận. Không tự động mở bước phê duyệt cho người gửi, không chuyển người duyệt thành người xác nhận và không mở phiếu nhận ca cho người giao. Người dùng chỉ thấy trạng thái phù hợp với vai trò, người được chọn và bước xử lý. Quyền còn thiếu trong thiết kế là giả định demo theo README. Chưa có quy trình nghiệp vụ để xác nhận ma trận quyền chính thức.

| Mã ứng dụng mới | Frame prototype | Nội dung |
|---|---|---|
| #/74 | 38 | Trưởng ca xác nhận người xử lý |
| #/75 | 39 | Kết quả đã lưu, chưa hoàn thành |
| #/76 | 40 | Theo dõi sự cố trong ca |
| #/77 | 41 | Thông báo kết quả cho người đang trực |
| #/78 | 42 | Lập sự cố tại Trạm 03 |
| #/79 | 47 | Rà soát cảm biến mức |
| #/80 | 43 | Trạm 02 |
| #/81 | 44 | Trạm 05 |
| #/82 | 45 | Trạm 06 |
| #/83 | 46 | Tiếp nhận cảnh báo mực nước Trạm 05 |
| #/84 | 48 | Trạm 03 sau khi Bơm 01 đã dừng |
| #/85 | 49 | Xác nhận bật lại bơm |
| #/86 | 50 | Kết quả bật bơm |

## Đối chiếu bảy hành trình trong sản phẩm

Đối chiếu VuaGiaoDien Prototyping Sitemap Wireframes, Storyboards và User Journey Scenarios Report. Giữ nguyên tệp Figma, dữ liệu khung và kiểu giao diện. Các ví dụ dùng thiết bị và người nhận khác nhau nên máy chủ lưu lựa chọn thực tế của từng hồ sơ.

| Hành trình | Quy tắc và cách kiểm tra |
|---|---|
| UJ1 | Vận hành nhận cảnh báo, chọn đúng bơm, gửi lý do. Chỉ trưởng ca được chỉ định duyệt hoặc trả lại kèm lý do. Chỉ người gửi xác nhận tiếp. |
| UJ2 | Người nhận kiểm tra ghi chú và việc mở trước khi xác nhận. Đăng nhập chưa phải nhận ca. Xác nhận giữ nguyên cảnh báo, yêu cầu và sự cố còn mở. |
| UJ3 | Trưởng ca chọn từng mã sự cố và giao một người. Người phụ trách lưu kết quả. Trưởng ca phụ trách kiểm tra và đóng hồ sơ. Người lập theo dõi kết quả. |
| UJ4 | Vận hành gắn cờ áp suất Trạm 03 hoặc mực nước Trạm 05. Bảo đọc lý do và nhập bằng chứng, kết luận hoặc đề xuất sửa chữa. Trưởng ca được chọn trả lời người gắn cờ. |
| UJ5 | Dung lọc báo cáo theo ngày, trạm và ca. Lưu nhận xét theo phạm vi và xuất CSV. Ba chỉ số ngoại lệ được đếm từ nhật ký đã xác nhận. Dữ liệu gốc được nhập theo từng phạm vi và có thông tin nguồn. Không suy ra chênh lệch nếu thiếu mốc đối chiếu. |
| UJ6 | Lịch sử lưu dữ liệu tại thời điểm xác nhận. Chọn mã sự cố để xem diễn biến về sau. Phiếu đã lưu không thay đổi khi hồ sơ đóng. |
| UJ7 | Lệnh mô phỏng có mã riêng, liên kết yêu cầu và thời điểm phản hồi. Khi quá hạn, giữ trạng thái chưa xác minh, khóa thao tác và cho lập sự cố liên kết. |

Thành trực ban đầu. Sau xác nhận giao trực, người nhận phụ trách các hồ sơ mở được bàn giao và các sự cố mới do vận hành lập. Trưởng ca tự tạo hồ sơ sẽ phụ trách hồ sơ đó. Dùng các phiên độc lập khi thử nhiều người. Các hướng dẫn theo ngữ cảnh chỉ là thông tin mô phỏng. Chưa có danh bạ trực, quy trình đã duyệt hay nguồn xác minh trạng thái thực tế.

## Phần bổ sung ngày 16/12/2026

- Các trang cảnh báo và hướng dẫn tính số việc mở theo dữ liệu ca. Bảng giám sát cho xem thông tin cảnh báo khi chưa đăng nhập. Nhật ký đã loại bỏ các dòng mẫu cố định.
- Dùng menu tài khoản cho công việc, lịch sử hồ sơ, giao trực, đổi người xử lý, ghi nhận ngoại lệ và nhập số đối chiếu. Các hộp thoại mới dùng kiểu giao diện hiện có. Không sửa dữ liệu khung Figma.
- Mỗi lần giao trực, đổi người, đối soát hoặc thu hồi đều có kiểm tra theo người phụ trách và mã hoặc phiên bản. Giao trực cần người nhận xác nhận. Xác nhận không chuyển quyền duyệt đích danh.
- Khi chấp nhận đề xuất sửa chữa, trưởng ca có thể phản hồi và lập một hồ sơ duy nhất trong cùng một giao dịch. Phản hồi và hồ sơ liên kết qua mã REV và INC.
- Phản hồi quá hạn là sự kiện lịch sử. Đối soát dùng số đo mô phỏng riêng và không gửi lại lệnh. Không cho hoàn tất sự cố liên quan khi chưa xác minh.
- Số liệu so sánh cần nhập bằng tài khoản quản lý. Chỉ số ngoại lệ phụ thuộc vào bản ghi của trưởng ca. Không có kết nối hệ thống cũ, dữ liệu đo thật hoặc lịch phân ca từ hệ thống nhân sự.

## Cập nhật luồng tương tác

Các khung Figma giữ bố cục và kiểu hiển thị. Dữ liệu nghiệp vụ được lấy từ phiên trên máy chủ. Bộ lọc sự cố, chọn tín hiệu và đổi khoảng thời gian được xử lý ngay trên giao diện. Mô phỏng lệnh dừng lưu thời điểm phản hồi, phục hồi sau khi khởi động lại và chỉ ghi nhận dừng thành công một lần. Các tài khoản dùng chung dữ liệu, mỗi tài khoản giữ vai trò đăng nhập. Có thể mở nhiều hồ sơ sự cố, phân công từng hồ sơ và xem lịch sử. Bàn giao lưu ảnh chụp dữ liệu tại thời điểm nhận. Báo cáo, CSV và nhật ký lấy dữ liệu từ cùng nguồn.

Đã xem lại ảnh chụp Edge của các màn 02, 09, 16, 17, 21, 26 với dữ liệu demo ở bố cục 3840 × 1080. Đã kiểm tra hiển thị sơ đồ, đồ thị, bảng, nội dung form và vùng thao tác. Các menu động, hộp chi tiết, nội dung phụ thuộc dữ liệu và đồ thị vẽ theo thời điểm có thể khác ảnh mẫu.

Bảng Pixelmatch cuối tài liệu chỉ áp dụng cho bản thiết kế chính ban đầu. Chưa đo lại toàn bộ các biến thể của từng tài khoản hoặc 13 frame bổ sung.

## Cập nhật xác thực

Đã bổ sung 9 tài khoản, 5 vai trò, cookie phiên 8 giờ, đăng xuất, bảo vệ route và kiểm tra thao tác qua API Node. Xem README để thử chéo tài khoản. Bảng Pixelmatch bên dưới ghi kết quả bản giao ban đầu trước thay đổi xác thực. Tên trên thanh điều hành hiện lấy theo phiên.

## Phạm vi

Đã dựng 32 cặp màn hình vận hành, 17 mẫu lựa chọn và 24 trạng thái bổ sung. Frame lớn chứa các nhóm và tiêu đề trong file Figma được dùng làm mục lục. Ứng dụng mở từng trạng thái theo mã ở bảng bên dưới.

Các luồng đã chạy thử gồm đăng nhập mẫu, chuyển trạm, chuyển trang, tiếp nhận cảnh báo, gửi và duyệt yêu cầu, kiểm tra lý do từ chối, xác nhận lệnh mô phỏng, phân công và đóng sự cố, bàn giao, rà soát tín hiệu, lọc người thực hiện và tải CSV.

## Kiểm tra

- npm ci, npm run dev, npm run lint, npm run typecheck, npm run test, npm run e2e và npm run build đã chạy thành công. Bộ kiểm thử gồm 21 trường hợp Vitest, 31 trường hợp Playwright và kịch bản timeout.mjs cho bản build. npm cảnh báo ESLint 9 đã hết hỗ trợ.
- Edge đã kiểm tra 86 URL với cả trường hợp chuyển về màn được phép, kiểm tra tải font, giải mã hình, kích thước hình khác 0 và lỗi console. Đã kiểm tra chiều rộng tài liệu ở 390, 768 và 1920 px. Chưa xác minh trên thiết bị cảm ứng hoặc trình duyệt khác.
- Đo ảnh Edge ở kích thước gốc từng frame, DPR 1, so sánh với PNG Figma 1x bằng Pixelmatch, threshold 0.1 và bỏ qua các điểm được nhận dạng là khử răng cưa. Đã sửa lỗi xuống dòng, thứ tự lớp, điểm xoay đường biểu đồ và nền trong suốt. Bảng ghi số pixel khác vượt ngưỡng. Sai khác còn thấy ở chữ, ký hiệu, một số đường nét và mép SVG. Chưa xác định toàn bộ nguyên nhân. Chưa đạt yêu cầu sai lệch 0 px.

## Giới hạn

- Page 05 cung cấp bố cục, page 06 cung cấp tương tác. Chưa xác minh từng liên kết phụ trong prototype. Các mẫu component độc lập, giao diện tiếng Anh, nền tối và một số trang hướng dẫn vẫn theo trạng thái mẫu. Các giá trị khởi tạo, lịch sử trước khi tạo ca, tín hiệu trạm và phản hồi PLC là dữ liệu mô phỏng.
- Máy chủ giữ phiên trong bộ nhớ và lưu hồ sơ vào tệp JSON tại máy chạy Vite. Nhiều hồ sơ có thể xử lý song song theo thiết bị, tín hiệu và người phụ trách. Mỗi lúc có một phiếu bàn giao chờ nhận. Chỉ hai bên xem phiếu đã nhận. Xem README về cách tính các chỉ số, số liệu minh họa và giới hạn thử nghiệm.
- Không có thiết kế mobile hoặc tablet riêng. Hai bảng ở chế độ gộp sẽ xếp dọc nếu không đủ không gian. Mỗi bảng vận hành cuộn ngang khi chiều rộng dưới 960 px. Các điều khiển lịch và menu động có thể khác các mẫu tĩnh. Chưa nghiệm thu production.
- Bản giao chỉ gồm mã nguồn, tài nguyên, tài liệu và kiểm thử. Không deploy.

## Bảng đối chiếu

| Route | Frame | Kích thước | Pixel khác |
|---|---|---:|---:|
| #/1 | 01 · Trạm hoạt động bình thường | 3840 × 1080 | 27100 |
| #/2 | 02 · Áp suất cao tại Bơm 02 | 3840 × 1080 | 28793 |
| #/3 | 03 · Mất kết nối PLC | 3840 × 1080 | 26786 |
| #/4 | 04 · Thông số trên sơ đồ lớn | 3840 × 1080 | 26555 |
| #/5 | 05 · Danh sách và lịch sử | 3840 × 1080 | 28062 |
| #/6 | 06 · Cảnh báo chưa tiếp nhận | 3840 × 1080 | 29384 |
| #/7 | 07 · Đã tiếp nhận, cảnh báo còn hiệu lực | 3840 × 1080 | 29248 |
| #/8 | 08 · Hướng dẫn vận hành | 3840 × 1080 | 27987 |
| #/9 | 09 · Xu hướng áp suất | 3840 × 1080 | 26771 |
| #/10 | 10 · Chọn trạm trên biểu đồ | 3840 × 1080 | 27304 |
| #/11 | 11 · Chọn tín hiệu đo | 3840 × 1080 | 27767 |
| #/12 | 12 · Khoảng trống dữ liệu | 3840 × 1080 | 25622 |
| #/13 | 13 · Xin quyền dừng bơm | 3840 × 1080 | 24976 |
| #/14 | 14 · Trưởng ca phê duyệt hoặc từ chối | 3840 × 1080 | 24749 |
| #/15 | 15 · Đã duyệt · Chờ người vận hành | 3840 × 1080 | 24538 |
| #/16 | 16 · Nhật ký · Quyền và phản hồi PLC | 3840 × 1080 | 26535 |
| #/17 | 17 · Tiếp nhận và chọn người xử lý | 3840 × 1080 | 27339 |
| #/18 | 18 · Lập sự cố từ Cảm biến mức | 3840 × 1080 | 22738 |
| #/19 | 19 · Cập nhật kết quả và xác nhận | 3840 × 1080 | 28464 |
| #/20 | 20 · Đã xử lý · Kết quả và lịch sử | 3840 × 1080 | 29103 |
| #/21 | 21 · Chọn người nhận ca | 3840 × 1080 | 25060 |
| #/22 | 22 · Gửi toàn bộ cảnh báo và việc còn mở | 3840 × 1080 | 24888 |
| #/23 | 23 · Người nhận kiểm tra phiếu | 3840 × 1080 | 24607 |
| #/24 | 24 · Đã nhận ca · Giữ nguyên việc mở | 3840 × 1080 | 24629 |
| #/25 | 25 · Đăng nhập ca trực | 3840 × 1080 | 17802 |
| #/26 | 26 · Báo cáo · So sánh và xuất CSV | 3840 × 1080 | 25562 |
| #/27 | 27 · Hai màn hình nền tối | 3840 × 1080 | 25455 |
| #/28 | 28 · English · Đồng bộ hai màn hình | 3840 × 1080 | 24856 |
| #/29 | 29 · Gắn cờ và ghi lý do | 3840 × 1080 | 23330 |
| #/30 | 30 · Bằng chứng và kết luận kỹ sư | 3840 × 1080 | 23791 |
| #/31 | 31 · Trưởng ca xem xét đề xuất | 3840 × 1080 | 24626 |
| #/32 | 32 · Thông báo cho người gắn cờ | 3840 × 1080 | 24763 |
| #/33 | Biểu đồ / station | 784 × 570 | 958 |
| #/34 | Biểu đồ / signal | 784 × 570 | 1390 |
| #/35 | Xin quyền / approval | 784 × 570 | 809 |
| #/36 | Rà soát nhiễu / review | 784 × 570 | 745 |
| #/37 | Nhật ký / person | 784 × 570 | 883 |
| #/38 | Nhật ký / logstation | 784 × 570 | 1281 |
| #/39 | Nhật ký / operation | 784 × 570 | 1627 |
| #/40 | Thanh điều hành / account | 784 × 570 | 751 |
| #/41 | Báo cáo / reportstation | 784 × 570 | 2105 |
| #/42 | Báo cáo / shift | 784 × 570 | 909 |
| #/43 | Báo cáo / start | 784 × 570 | 1387 |
| #/44 | Nhật ký / end | 784 × 570 | 1296 |
| #/45 | Nhật ký   /   Đầu danh sách / person | 784 × 570 | 903 |
| #/46 | Nhật ký   /   Cuộn xuống / person | 784 × 570 | 2158 |
| #/47 | Nhật ký   /   Cuối danh sách / person | 784 × 570 | 2806 |
| #/48 | Nhật ký   /   Sau khi chọn / closed | 784 × 570 | 1187 |
| #/49 | Bàn giao ca / Người tiếp nhận | 3232 × 570 | 5665 |
| #/50 | Phản hồi / Đang chờ phản hồi của PLC | 1920 × 1080 | 7567 |
| #/51 | Phản hồi / Bơm 01 đã dừng | 1920 × 1080 | 7814 |
| #/52 | Phản hồi / PLC từ chối lệnh dừng | 1920 × 1080 | 7461 |
| #/53 | Phản hồi / Quá thời gian chờ | 1920 × 1080 | 7255 |
| #/54 | Phản hồi / Trưởng ca đã từ chối | 1920 × 1080 | 9250 |
| #/55 | Mở / Trưởng ca tiếp nhận / 13 | 1920 × 1080 | 8568 |
| #/56 | Mở / Người thực hiện / 16 | 1920 × 1080 | 10798 |
| #/57 | Mở / Trạm / 16 | 1920 × 1080 | 11288 |
| #/58 | Mở / Loại thao tác / 16 | 1920 × 1080 | 11757 |
| #/59 | Mở / Trạm / 26 | 1920 × 1080 | 10447 |
| #/60 | Mở / Ca trực / 26 | 1920 × 1080 | 10297 |
| #/61 | Mở / Trưởng ca xem xét / 30 | 1920 × 1080 | 6821 |
| #/62 | Lịch sử bàn giao | 1920 × 1080 | 8133 |
| #/63 | Ca mới   /   Sau khi xác nhận | 1920 × 1080 | 8684 |
| #/64 | Chi tiết phiếu đã nhận   /   Chỉ đọc | 1920 × 1080 | 7173 |
| #/65 | Sau khi xử lý xong INC-103   /   Còn 1 sự cố | 1920 × 1080 | 8310 |
| #/66 | Lọc theo trạng thái | 1920 × 1080 | 11567 |
| #/67 | Lọc theo thời gian | 1920 × 1080 | 12120 |
| #/68 | Lọc theo trạm | 1920 × 1080 | 11798 |
| #/69 | Lọc theo người lập | 1920 × 1080 | 11557 |
| #/70 | Ca trước   /   INC-102 | 1920 × 1080 | 12162 |
| #/71 | Đã xử lý   /   INC-098 | 1920 × 1080 | 12251 |
| #/72 | Không có kết quả | 1920 × 1080 | 6072 |
| #/73 | Khoảng thời gian tùy chọn | 1920 × 1080 | 10817 |
