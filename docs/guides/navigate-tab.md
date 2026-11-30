# Hướng Dẫn Sử Dụng Tab NAVIGATE Trong Content Editor

Tài liệu hướng dẫn chi tiết cách sử dụng toàn bộ 3 nhóm chức năng và 10 nút điều khiển trên tab **NAVIGATE** của Treecraft CMS Content Editor (`/admin/content-editor`).

---

## 1. Nút `Save` (Nhóm Write)
1. **Mục đích:** Lưu các thay đổi trên form chỉnh sửa của item hiện tại (dùng chung hành động với nút Save ở tab HOME).
2. **Điều kiện trước:** Đang ở chế độ `Master DB`, form có thay đổi chưa lưu (`Unsaved Changes`), và tài khoản có quyền ghi (`write`) trên item.
3. **Các bước thực hiện:** Chỉnh sửa dữ liệu trường $\rightarrow$ Bấm nút **Save** (hoặc nhấn `Ctrl+S`).
4. **Kết quả mong đợi:** Dữ liệu được lưu vào phiên bản và ngôn ngữ hiện tại; huy hiệu `Unsaved Changes` biến mất và nút **Save** chuyển sang trạng thái tắt.
5. **Cách kiểm tra:** Bấm tải lại trang (`F5`), giá trị mới vẫn được giữ nguyên.
6. **Lỗi thường gặp:** Nút bị mờ không bấm được $\rightarrow$ Kiểm tra xem có đang xem chế độ `Web DB (Chỉ đọc)` hay form chưa có thay đổi nào.
7. **Cảnh báo:** Nếu chuyển sang item khác khi chưa bấm Save, hệ thống sẽ hiện hộp thoại hỏi xác nhận Lưu hoặc Bỏ thay đổi.

---

## 2. Nút `Open ▾` (Nhóm Navigate)
1. **Mục đích:** Mở nhanh một item bất kỳ thông qua cây chọn **ItemPicker**, nhập đường dẫn/ObjectId trực tiếp, hoặc chọn từ danh sách **Mở gần đây**.
2. **Điều kiện trước:** Đã đăng nhập vào Content Editor và có quyền đọc (`read`) trên item muốn mở.
3. **Các bước thực hiện:**
   - Bấm **Open ▾** trên thanh Ribbon.
   - Chọn **Mở item…** để duyệt qua cửa sổ ItemPicker, **hoặc** nhập `/root/...` / ObjectId 24 ký tự vào ô *"Mở theo đường dẫn hoặc ID"* rồi nhấn `Enter` / nút **Đi**, **hoặc** chọn một mục trong danh sách **Mở gần đây** (tối đa 20 mục gần nhất).
4. **Kết quả mong đợi:** Hệ thống tự động mở rộng cây tới item đích, tải form chỉnh sửa và cập nhật URL.
5. **Cách kiểm tra:** Quan sát cây Fancytree bên trái trỏ đúng vào item vừa mở và nội dung form hiển thị chính xác.
6. **Lỗi thường gặp:** *"Không tìm thấy item hoặc bạn không có quyền đọc"* $\rightarrow$ Kiểm tra chính tả đường dẫn hoặc quyền ACL trên item đích.
7. **Cảnh báo:** Danh sách *Mở gần đây* được lưu riêng cho từng tài khoản; item bị xóa hoặc bị thu hồi quyền sẽ tự động biến mất khỏi danh sách.

---

## 3. Nút `Back` & `Forward` (Nhóm Navigate)
1. **Mục đích:** Di chuyển lùi hoặc tiến trong ngăn xếp lịch sử điều hướng nội bộ của Content Editor (tối đa 50 bước, độc lập với nút Back/Forward của trình duyệt).
2. **Điều kiện trước:** Đã mở ít nhất 2 item khác nhau trong phiên làm việc hiện tại của tab trình duyệt.
3. **Các bước thực hiện:**
   - Bấm **Back** để quay về item vừa xem trước đó.
   - Sau khi đã Back, bấm **Forward** để tiến lại item phía trước.
4. **Kết quả mong đợi:** Hệ thống chuyển lại đúng item trong lịch sử mà không tải lại toàn bộ trang web. Khi bạn mở một item mới sau khi đã Back, nhánh Forward phía trước sẽ được làm mới.
5. **Cách kiểm tra:** Mở lần lượt A $\rightarrow$ B $\rightarrow$ C, bấm Back về B (Forward sáng lên), bấm Forward về lại C (Forward tự tắt).
6. **Lỗi thường gặp:** Nút Forward bị mờ $\rightarrow$ Do bạn đang ở mục mới nhất trong lịch sử.
7. **Cảnh báo:** Nếu một item trong lịch sử vừa bị xóa hoặc mất quyền đọc, hệ thống sẽ tự bỏ qua mục đó và hiển thị thông báo ngắn.

---

## 4. Nút `Up` (Nhóm Navigate)
1. **Mục đích:** Nhảy nhanh lên item cha trực tiếp (`parentId`) của item đang chọn.
2. **Điều kiện trước:** Item hiện tại không phải là gốc `/root` và người dùng có quyền đọc (`read`) trên item cha.
3. **Các bước thực hiện:** Chọn một item con (ví dụ `/root/content/Home`) $\rightarrow$ Bấm nút **Up**.
4. **Kết quả mong đợi:** Cây điều hướng chọn và hiển thị item cha (`/root/content`).
5. **Cách kiểm tra:** Breadcrumb trên thanh công cụ rút ngắn lại đúng một cấp.
6. **Lỗi thường gặp:** Nút **Up** bị tắt $\rightarrow$ Do đang đứng tại node gốc `/root` hoặc tài khoản bị từ chối quyền `read` trên item cha.
7. **Cảnh báo:** Luôn lưu thay đổi trước khi bấm **Up** (nếu quên, hộp thoại xác nhận sẽ bảo vệ dữ liệu).

---

## 5. Nút `Subitems ▾` (Nhóm Navigate)
1. **Mục đích:** Xem danh sách các item con trực tiếp của item hiện tại (kèm icon, số lượng con) và nhảy nhanh vào một item con mà không cần mở rộng cây.
2. **Điều kiện trước:** Item hiện tại có ít nhất 1 item con mà tài khoản có quyền đọc.
3. **Các bước thực hiện:** Bấm **Subitems ▾** $\rightarrow$ Click vào item con muốn mở trong danh sách thả xuống.
4. **Kết quả mong đợi:** Item con được mở ngay trên workspace và cây bên trái tự động bung nhánh tới đó. Nếu có nhiều hơn 50 mục con, xuất hiện nút *"Xem thêm trong cây..."*.
5. **Cách kiểm tra:** Số huy hiệu nhỏ trên góc nút **Subitems ▾** khớp với số lượng item con có quyền xem.
6. **Lỗi thường gặp:** Nút **Subitems ▾** bị mờ $\rightarrow$ Item hiện tại là node lá (không có con nào hoặc toàn bộ con bị ẩn bởi ACL).
7. **Cảnh báo:** Danh sách được sắp xếp đúng theo `sortOrder` trên cây nội dung.

---

## 6. Nút `Home` (Nhóm Navigate)
1. **Mục đích:** Quay về trang gốc bắt đầu của website (Start Item cấu hình trong `site.config.js`, mặc định là `/root/content/Home`).
2. **Điều kiện trước:** Đã đăng nhập vào Content Editor và có quyền đọc trên Start Item hoặc gốc `/root/content`.
3. **Các bước thực hiện:** Đứng ở bất kỳ nhánh sâu nào trên cây $\rightarrow$ Bấm nút **Home**.
4. **Kết quả mong đợi:** Chuyển ngay về Start Item của site. Nếu Start Item chưa tồn tại hoặc thiếu quyền đọc, hệ thống tự chuyển về gốc `/root/content` kèm thông báo.
5. **Cách kiểm tra:** Breadcrumb hiển thị `root / content / Home`.
6. **Lỗi thường gặp:** Bị chuyển về `/root/content` thay vì `Home` $\rightarrow$ Kiểm tra lại xem node `Home` có bị xóa hay bị Deny quyền `read` không.
7. **Cảnh báo:** Nút **Home** hoạt động ở cả chế độ `Master DB` và `Web DB`.

---

## 7. Nút `Favorites ▾` (Nhóm Navigate)
1. **Mục đích:** Lưu đánh dấu các item thường dùng vào danh sách yêu thích cá nhân (tối đa 50 mục), nhảy nhanh và quản lý sắp xếp thứ tự.
2. **Điều kiện trước:** Tài khoản có quyền đọc trên item muốn thêm vào yêu thích.
3. **Các bước thực hiện:**
   - Bấm **Favorites ▾** $\rightarrow$ Chọn **Thêm item này vào yêu thích** (hoặc **Bỏ khỏi yêu thích** nếu đã lưu).
   - Bấm vào tên một item trong danh sách để mở ngay item đó.
   - Bấm **Quản lý yêu thích…** để mở cửa sổ sắp xếp thứ tự (lên/xuống) hoặc xóa bớt mục.
4. **Kết quả mong đợi:** Danh sách yêu thích cập nhật tức thì và tách biệt hoàn toàn giữa các người dùng khác nhau.
5. **Cách kiểm tra:** Đăng nhập bằng tài khoản khác sẽ không thấy danh sách yêu thích của tài khoản trước.
6. **Lỗi thường gặp:** Hiển thị dòng `(Không khả dụng)` $\rightarrow$ Item đó đã bị xóa hoặc bạn vừa bị thu hồi quyền đọc; hãy bấm dấu `×` bên cạnh để gỡ khỏi danh sách.
7. **Cảnh báo:** Dữ liệu Favorites là thiết lập cá nhân, không phải Item trên cây nội dung, không bị serialize YAML và không publish ra website công khai.

---

## 8. Nút `Links ▾` (Nhóm Navigate)
1. **Mục đích:** Kiểm tra hai chiều các mối liên kết của item hiện tại: **Tham chiếu đến (Referrers)** và **Liên kết đi (Links)**, giúp biết rõ trước khi sửa hoặc xóa item.
2. **Điều kiện trước:** Đang chọn một item và có quyền đọc trên item đó.
3. **Các bước thực hiện:**
   - Bấm **Links ▾** $\rightarrow$ Chọn **Tham chiếu đến (Referrers)** hoặc **Liên kết đi (Links)**.
   - Trong cửa sổ chi tiết, có thể chuyển qua lại 2 tab, bấm vào bất kỳ item liên kết nào để nhảy tới đó.
4. **Kết quả mong đợi:** Các liên kết được gom nhóm rõ ràng theo **Template**, **Presentation (Layout/Rendering)**, **Datasource** và **Fields (Rich Text / Reference)** kèm icon và đường dẫn.
5. **Cách kiểm tra:** Chọn một Rendering hoặc Trang con đang được gắn vào Home $\rightarrow$ Kiểm tra tab *Tham chiếu đến* sẽ liệt kê đúng trang Home.
6. **Lỗi thường gặp:** Không thấy một item nào đó trong danh sách dù biết có liên kết $\rightarrow$ Tài khoản hiện tại không có quyền `read` trên item đó nên hệ thống tự động ẩn để bảo mật.
7. **Cảnh báo:** Một số liên kết nằm quá sâu (> 5 cấp) trong cấu trúc JSON phức tạp hoặc sinh động lúc runtime sẽ không được liệt kê và có ghi chú ở cuối hộp thoại.

---

## 9. Nút `Search` (Nhóm Search)
1. **Mục đích:** Mở hộp thoại **Tìm kiếm nâng cao** với 7 bộ lọc có cấu trúc và phân trang mà không làm rời khỏi form đang soạn thảo.
2. **Điều kiện trước:** Đã đăng nhập vào Content Editor.
3. **Các bước thực hiện:**
   - Bấm nút **Search** trên tab NAVIGATE.
   - Nhập từ khoá (tối đa 100 ký tự) và chọn kết hợp các bộ lọc: **Template**, **Vị trí (nhánh cây)**, **Ngôn ngữ**, **Trạng thái Workflow**, **Trạng thái Publish**, **Người cập nhật**, **Khoảng ngày**.
   - Bấm **Tìm kiếm**, sau đó click vào một dòng kết quả để nhảy tới item đó.
4. **Kết quả mong đợi:** Hiển thị bảng kết quả chính xác theo điều kiện lọc (chỉ gồm các item user có quyền đọc), có phân trang Trước/Sau.
5. **Cách kiểm tra:** Lọc theo *Trạng thái Publish = Đã xuất bản* sẽ chỉ trả về các trang đã được publish lên Web.
6. **Lỗi thường gặp:** Không thấy kết quả mong muốn $\rightarrow$ Kiểm tra lại bộ lọc Vị trí hoặc Ngôn ngữ đang chọn; bấm **Đặt lại** để xóa bộ lọc cũ.
7. **Cảnh báo:** Các ký tự đặc biệt trong từ khoá được xử lý an toàn chống ReDoS và giới hạn tối đa 50 kết quả mỗi trang. Ô tìm kiếm nhanh ở đầu cây bên trái vẫn được giữ nguyên cho thao tác tìm nhanh theo tên.
