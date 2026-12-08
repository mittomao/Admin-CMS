# Templates & Hệ Thống 30+ Custom Fields

**Template** đóng vai trò là bản thiết kế (Schema) định nghĩa cấu trúc trường dữ liệu, giá trị mặc định và quy tắc kế thừa cho mọi Item.

---

## 1. Template Manager (`/admin/template-manager`)

Mỗi Template được lưu dưới `/root/templates/` và bao gồm:
- **Sections & Fields:** Nhóm các trường dữ liệu theo từng mục logic (ví dụ: *Hero Banner*, *SEO Metadata*, *Content*). Mỗi field có `fieldId` bất biến để đổi tên kỹ thuật không làm mất dữ liệu cũ.
- **Base Templates (Kế thừa đa tầng):** Một Template có thể kế thừa trường từ nhiều Base Templates khác (tích hợp phát hiện vòng lặp Cycle Detection).
- **Dynamic Standard Values (`__Standard Values`):** Định nghĩa giá trị mặc định, Presentation Layout mặc định, và token động (`$name`, `$now`, `$date`).
- **Insert Options:** Quy định loại Template con nào được phép tạo nhanh bên dưới item dùng Template này.

---

## 2. Hệ Thống 30+ Universal Custom Fields

Treecraft cung cấp sẵn **33 loại trường dữ liệu** theo kiến trúc Field Registry:
- **Văn bản & Nội dung:** `Single-Line Text`, `Multi-Line Text`, `Rich Text (TinyMCE)`, `Markdown`, `Slug`.
- **Media & Liên kết:** `Image`, `Gallery`, `File Attachment`, `Video Embed`, `External Link`, `Content Reference`, `Multi-Item List`.
- **Dữ liệu có cấu trúc & Động:** `Repeater` (kéo thả SortableJS), `Field Group`, `Key-Value Map`, `JSON Data`, `Tag Input`.
- **Số liệu & Thời gian:** `Number`, `Currency`, `Percentage`, `Range Slider`, `Date`, `Time`, `Date-Time`, `Date Range`.
- **Lựa chọn & Bật/Tắt:** `Checkbox`, `Checkbox List`, `Droplist`, `Radio Group`, `Toggle Switch`, `Color Picker`, `Icon Picker`, `Geo Location`.

Hỗ trợ **Conditional Visibility** (ẩn/hiện field theo giá trị field khác) và **Field-level ACL** (`read`/`write`/`hidden` tới từng trường).
