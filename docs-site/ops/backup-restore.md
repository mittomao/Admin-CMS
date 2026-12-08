# Sao Lưu & Phục Hồi Cơ Sở Dữ Liệu (Backup & Restore)

Hệ thống Backup & Restore (`/admin/backups`) bảo vệ dữ liệu MongoDB (`items_master`, `items_web`, `users`, `user_preferences`, `acl`...) trước mọi sự cố hoặc trước khi nâng cấp phiên bản.

---

## 1. Tính Năng Chính

- **Dual-Engine:** Tự động dùng `mongodump` (tốc độ cao) hoặc dự phòng **NDJSON Stream Engine** thuần Node.js khi máy chủ không cài `mongodump`.
- **Mã hóa & Toàn vẹn:** Hỗ trợ mã hóa **AES-256-GCM** (qua `BACKUP_ENCRYPTION_KEY`) và kiểm tra chữ ký băm **SHA-256** cho từng tệp trong `manifest.json`.
- **Chế độ Khôi phục An toàn:**
  - `target-db`: Khôi phục sang một database mới để kiểm tra trước.
  - `in-place`: Tự động chụp bản **pre-restore backup** trước khi ghi đè; hỗ trợ cờ `--dry-run` và bật **Maintenance Mode (HTTP 503)** trong lúc phục hồi.

---

## 2. Lệnh CLI Vận Hành

```bash
# Tạo bản sao lưu thủ công
npm run backup:create

# Liệt kê danh sách bản sao lưu
npm run backup:list

# Kiểm tra tính toàn vẹn SHA-256 của một bản sao lưu
npm run backup:verify -- <backupId>

# Khôi phục cơ sở dữ liệu
npm run backup:restore -- <backupId>
```
