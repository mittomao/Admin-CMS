# Bảo Mật Hệ Thống & Phân Quyền ACL

Treecraft CMS được xây dựng theo kiến trúc **Defense in Depth** (phòng thủ nhiều lớp):

---

## 1. Phân Quyền Chi Tiết Theo Item (Item-Level ACL)

Mọi quyền trên cây nội dung được phân giải tập trung qua `canPerform(user, item, action)` và `filterReadable(user, items)` theo thứ tự ưu tiên:
$$\text{Explicit Deny} > \text{Explicit Allow} > \text{Inherited Deny} > \text{Inherited Allow} > \text{Default Deny}$$

- **10 Rights hỗ trợ:** `read`, `write`, `create`, `rename`, `delete`, `publish`, `administer`, `presentation:read`, `presentation:write`, `workflow:execute`.
- Công cụ **Security Editor** và **Access Viewer** giúp quản trị viên trực quan hóa quyền hiệu dụng của từng User/Role trên bất kỳ nhánh cây nào.

---

## 2. Các Lớp Bảo Vệ Khác

- **HTTP Basic Auth (`/admin/basic-auth`):** Lớp lá chắn chu vi bảo vệ phân vùng quản trị hoặc website staging bằng chuẩn RFC 7617 (chống timing attack, rate-limit khóa 15 phút khi sai 5 lần).
- **Chống CSRF & XSS:** Xác thực CSRF token trên toàn bộ form và AJAX request; tự động escape EJS `<%= %>` và khử độc Rich Text / SVG qua `sanitize-html` tại server.
- **Session & Brute-Force:** Lưu session trong MongoDB (`connect-mongo`), tái tạo Session ID sau khi đăng nhập chống Session Fixation, giới hạn tốc độ đăng nhập qua `express-rate-limit`.
- **Audit Log (`/admin/audit-log`):** Ghi nhận bất đồng bộ toàn bộ hành động đăng nhập, sửa đổi, xuất bản và xóa dữ liệu qua Event Bus.
