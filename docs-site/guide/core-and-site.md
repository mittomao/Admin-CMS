# Kiến Trúc Tách Biệt Core & Site

Treecraft CMS được thiết kế theo mô hình phân tách rành mạch giữa **Core Engine** (lõi xử lý chung) và **Site Project** (giao diện, cấu hình, nội dung của từng website cụ thể).

---

## 1. Hai Thành Phần Cốt Lõi

1. **Treecraft Core (`src/`):**
   - Chứa toàn bộ engine quản trị: cây Materialized Path, Master/Web store, Authentication, Presentation engine, REST/Admin API, và giao diện Desktop-like tại `/admin`.
   - Core là **bất biến (Read-Only)**: Không tự ý ghi log, backup hay upload tạm vào thư mục mã nguồn lõi.
2. **Site Project (`site/`):**
   - Chứa cấu hình định danh dự án (`site/site.config.js`), biến môi trường (`site/.env*`).
   - Chứa giao diện công khai (`site/views/layouts/`, `site/views/components/`), tài nguyên tĩnh (`site/public/`), bản sao lưu (`site/backups/`) và các file YAML Serialization (`site/serialization/`).

---

## 2. Cơ Chế Định Vị Tài Nguyên (`sitePaths.js`)

Mọi đường dẫn thư mục trong hệ thống đều được phân giải tập trung thông qua module `src/config/sitePaths.js` (không hardcode đường dẫn tuyệt đối):
- Tự động nhận diện `CORE_DIR` và `SITE_DIR`.
- Tự động đọc `site.config.js` để cấu hình tên thương hiệu, tiền tố database (`treecraft_<slug>`), và đường dẫn Start Item mặc định cho Website.

---

## 3. Lợi Ích Khi Bảo Trì & Nâng Cấp

- **Độc lập dữ liệu:** Mỗi dự án sở hữu database riêng (`treecraft_<slug>`), không bao giờ lẫn lộn nội dung giữa các website.
- **Định danh bảo mật:** Chốt chặn `environmentFingerprint` bảo vệ dữ liệu môi trường Production khỏi việc bị kết nối nhầm từ môi trường Dev.
- **Kiểm tra toàn vẹn cây (`tree:compare`):** Dễ dàng đối soát 100% cấu trúc cây nội dung giữa môi trường cục bộ và môi trường Staging/Production.
