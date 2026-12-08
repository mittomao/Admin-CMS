# Giới Thiệu Treecraft CMS

**Treecraft CMS** là hệ thống quản trị nội dung phân cấp (Hierarchical Content Management System) được xây dựng theo triết lý **"Mọi thứ là Item"** (*Everything is an Item*), vận hành trên nền tảng **Node.js (v20+ LTS) + Express.js + EJS SSR (100% Server-Side Rendering) + MongoDB (Mongoose)**.

---

## 1. Triết Lý Thiết Kế Cốt Lõi

### Mọi thứ là Item (`/root`)
Thay vì tách rời hàng chục bảng dữ liệu rời rạc, Treecraft tổ chức toàn bộ hệ thống dưới một cây phân cấp duy nhất bắt đầu từ `/root`:
- `/root/content`: Chứa cây trang web công khai (Home, About Us, Tin tức, Sản phẩm...).
- `/root/templates`: Chứa định nghĩa kiểu dữ liệu (Template, Section, Field, Standard Values).
- `/root/layout`: Chứa cấu trúc giao diện (Layouts, Placeholders, Renderings).
- `/root/media library`: Quản lý tài sản hình ảnh, tài liệu đồng bộ với Cloudinary CDN.
- `/root/system`: Quản lý Ngôn ngữ, Workflow và cấu hình hệ thống.

![Cấu trúc cây phân cấp Treecraft CMS](/images/diagrams/tree-architecture.svg)

*Hình 1: Cây phân cấp thống nhất bắt đầu từ gốc `/root`.*

### Tách biệt Master và Web trong cùng 1 Database
Mỗi dự án sử dụng **1 database MongoDB** (`treecraft_<slug>`) gồm hai collection độc lập:
1. **`items_master`:** Kho soạn thảo của biên tập viên. Hỗ trợ lưu nháp, đa phiên bản (Versions), đa ngôn ngữ (Languages), và quy trình phê duyệt Workflow.
2. **`items_web`:** Kho xuất bản tối ưu cho Public Site Renderer (chỉ đọc). Website công khai chỉ đọc từ `items_web` nên người dùng cuối không bao giờ thấy bản nháp chưa được duyệt.

![Kiến trúc tách biệt Master và Web Store](/images/master-web-concept.svg)

*Hình 2: Cơ chế tách biệt kho soạn thảo `items_master` và kho phân phối công khai `items_web`.*

---

## 2. Đối Tượng Sử Dụng

| Vai trò | Công cụ chính | Nhiệm vụ |
| :--- | :--- | :--- |
| **Biên tập viên (Editor / Author)** | Content Editor, Media Library, Workbox | Soạn thảo nội dung, quản lý đa ngôn ngữ, gửi duyệt và xuất bản trang. |
| **Lập trình viên (Developer)** | Template Manager, Presentation, EJS Views, YAML Sync | Thiết kế schema dữ liệu, viết EJS Layout/Component, đồng bộ cấu trúc qua Git. |
| **Quản trị viên (Admin / DevOps)** | Security Editor, Multi-Site, Backup & Restore, Control Panel | Phân quyền ACL, bảo vệ Basic Auth, sao lưu dữ liệu và triển khai Docker. |
