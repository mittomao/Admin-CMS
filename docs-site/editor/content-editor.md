# Sử Dụng Content Editor

**Content Editor** (`/admin/content-editor`) là trung tâm làm việc chính của biên tập viên, thiết kế theo bố cục **Desktop IDE 4 vùng**:

![Bố cục Desktop IDE 4 vùng của Content Editor](/images/diagrams/content-editor-layout.svg)

*Hình: Giao diện 4 vùng gồm Studio Command Bar, Content Tree, Workspace Editor và Inspector.*

1. **Thanh công cụ trên cùng (Studio Command Bar / Ribbon):** Chứa các nút thao tác nhanh (`Save`, `Refresh`, `Preview`, `Thêm mục`), nhóm submenu mở rộng ngang (**Thao tác**, **Workflow**, **Publish**, **Versions**, **Presentation**, **Security**, **View**) và các nút điều hướng góc phải.
2. **Cây nội dung bên trái (Content Tree):** Duyệt toàn bộ item theo cấu trúc phân cấp (`/root/...`), hỗ trợ kéo thả sắp xếp, tìm kiếm nhanh theo tên và chuyển đổi giữa **Master DB** (soạn thảo) và **Web DB** (xem bản đã xuất bản). Có thanh kéo chuột ở cạnh phải để thay đổi độ rộng cây.
3. **Vùng soạn thảo chính (Workspace):** Chỉnh sửa từng trường dữ liệu theo Section, hỗ trợ chuyển đổi Ngôn ngữ (`vi`, `en`...) và Phiên bản (`v1`, `v2`...).
4. **Cột Inspector bên phải:** Hiển thị danh sách nhảy nhanh tới từng Section (**Mục nội dung**) và hộp **Quick Info** (Item ID, Path, Template, Owner, Database) kèm nút copy nhanh.

---

## Inline Submenu Trên Ribbon

Khi click vào một mục có mũi tên (như **Thao tác**, **Workflow**, **Publish**, **Versions**, **Presentation**, **Security**, **View**):
- Thanh công cụ sẽ dàn trải toàn bộ nút con ra theo hàng ngang để bạn thao tác liên tiếp (ví dụ bấm `Up` / `Down` để sắp xếp thứ tự nhiều lần).
- Bấm nút **`×`** ở góc trái hoặc nhấn phím **`Esc`** để đóng submenu và quay về thanh công cụ đầy đủ.

---

## Bộ Chuyển Database (`Master DB` vs `Web DB`)

Ở góc dưới cùng của cây nội dung, bạn có thể chuyển sang chế độ **Web DB (Chỉ đọc)** để kiểm tra chính xác dữ liệu đang hiển thị cho người dùng cuối. Ở chế độ này, mọi nút chỉnh sửa và nút `Save` đều được khóa an toàn để tránh sửa nhầm dữ liệu xuất bản.
