# Media Library & Multi-Site Manager

---

## 1. Media Library (Quản Lý Tài Nguyên Trên Cloudinary)

Trong Treecraft CMS, **mọi hình ảnh và tệp tin đều là một Item** nằm dưới `/root/media library`:
- **Tải lên an toàn:** Kiểm tra định dạng bằng **Magic Bytes** thực tế trong bộ nhớ, tự động làm sạch mã độc SVG (`sanitize-html`) và hỗ trợ nén ảnh phía trình duyệt trước khi tải lên **Cloudinary CDN**.
- **Media Picker Modal:** Khi soạn thảo trường `Image`, `Gallery`, hoặc `Rich Text`, bấm chọn ảnh trực tiếp từ cây Media Library.
- **Xóa an toàn:** Hệ thống kiểm tra tham chiếu trước khi xóa; chỉ xóa tệp vật lý trên Cloudinary khi thực hiện Purge vĩnh viễn và không còn item nào khác dùng chung `publicId`.

---

## 2. Multi-Site Manager (`/admin/sites`)

**Multi-Site Manager** cho phép vận hành nhiều website độc lập (ví dụ `brand-a.com`, `brand-b.com`) trên cùng một hệ thống CMS:

![Cơ chế định tuyến đa tên miền Multi-Site Host Routing](/images/diagrams/multisite-routing.svg)

*Hình: SiteContextMiddleware ánh xạ tên miền vào đúng nhánh cây và thư mục view tương ứng.*

- **Host Routing:** Ánh xạ tên miền (`Host` header) tới đúng nhánh nội dung (`startItemPath`, ví dụ `/root/content/BrandA/Home`).
- **Tùy biến giao diện riêng:** Hỗ trợ chỉ định thư mục view riêng (`viewsSubdir`, ví dụ `sites/brand-a`) hoặc dùng chung bộ views mặc định.
- **SEO & Cấu hình riêng từng Site:** Mỗi website có bộ `Site Settings & SEO` (Logo, Hotline, Google Analytics, Meta Tags, Chuyển hướng 301/302) hoàn toàn độc lập.
