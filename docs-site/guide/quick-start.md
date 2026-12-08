# Cài Đặt Nhanh (Quick Start)

Hướng dẫn thiết lập và khởi chạy Treecraft CMS trên môi trường máy cá nhân trong vài phút.

---

## 1. Yêu Cầu Môi Trường

- **Node.js:** Phiên bản `v20.x` LTS trở lên (`node -v`).
- **NPM:** Phiên bản `v10.x` trở lên (`npm -v`).
- **MongoDB:** Phiên bản `7.0` hoặc `8.0` chạy dưới dạng **Replica Set (`rs0`)** để hỗ trợ Mongoose Transactions.
- **Docker & Docker Compose** (Khuyến nghị để khởi động MongoDB Replica Set nhanh chóng).

---

## 2. Các Bước Khởi Chạy Dự Án

### Bước 1: Tải mã nguồn và cài đặt thư viện
```bash
git clone https://github.com/mittomao/Admin-CMS.git treecraft-cms
cd treecraft-cms
npm install
```

### Bước 2: Khởi động MongoDB Replica Set bằng Docker
```bash
npm run db:up
```

### Bước 3: Đồng bộ dữ liệu khởi đầu & kiểm tra hệ thống
```bash
# Đồng bộ Starter Templates, Layouts, Renderings và Trang mẫu
npm run tree:sync

# Kiểm tra sức khỏe toàn hệ thống (Node, MongoDB, quyền thư mục)
npm run doctor
```

### Bước 4: Khởi chạy máy chủ phát triển
```bash
npm run dev
```

---

## 3. Truy Cập Hệ Thống

- **Trang quản trị (Admin CMS):** `http://localhost:4000/admin`
- **Website công khai (Public Site):** `http://localhost:4000/`
- **Tài khoản mặc định (Dev):** `admin` / `Admin@123456` *(Hãy đổi mật khẩu ngay khi triển khai lên môi trường thật)*.

::: warning Lưu ý cổng 3000 / 4000
Mặc định Treecraft CMS chạy tại cổng `4000`. Nếu bạn cấu hình `PORT` trong `.env`, hãy đảm bảo cổng đó chưa bị ứng dụng khác (như Docker container hoặc Vite) chiếm dụng.
:::
