# Triển Khai Production Với Docker

Treecraft CMS cung cấp sẵn cấu hình Docker đa tầng (Multi-stage Dockerfile) tối ưu dung lượng và bảo mật (chạy dưới non-root user).

---

## 1. Kiến Trúc Triển Khai

- **App Container (`treecraft-app`):** Node.js 20 Alpine, sẵn sàng biên dịch Tailwind CSS admin/site và phục vụ qua cổng `4000`.
- **MongoDB Replica Set (`mongo:8.0`):** Khởi tạo sẵn `rs0` để hỗ trợ Mongoose Transactions khi xuất bản và di chuyển cây nội dung.
- **Healthcheck Endpoint (`GET /health`):** Kiểm tra trạng thái tiến trình Node.js và kết nối MongoDB phục vụ Load Balancer / Docker Swarm / Kubernetes.

---

## 2. Các Bước Chạy Production Stack

1. Chuẩn bị tệp `.env.production` với các biến môi trường bắt buộc (`MONGO_URI`, `SESSION_SECRET`, `APP_ENV=production`, `CLOUDINARY_*`, `BACKUP_ENCRYPTION_KEY`).
2. Khởi chạy Docker Compose:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
3. Kiểm tra trạng thái hoạt động:
   ```bash
   docker compose -f docker-compose.prod.yml ps
   curl http://localhost:4000/health
   ```

::: tip Giám sát hệ thống
Truy cập **Control Panel** (`/admin/control-panel`) để theo dõi thời gian thực mức sử dụng CPU, RAM, dung lượng đĩa, trạng thái kết nối MongoDB và dọn dẹp Render Cache khi cần.
:::
