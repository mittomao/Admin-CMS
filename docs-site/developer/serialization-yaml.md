# YAML Serialization & Đồng Bộ Môi Trường

Để đội ngũ lập trình viên có thể quản lý cấu trúc **Templates, Layouts, Placeholders, Renderings và Content** bằng **Git**, Treecraft cung cấp công cụ **YAML Serialization & Sync** theo từng Section phân cấp.

---

## 1. Cấu Trúc Thư Mục YAML (`site/serialization/`)

Dữ liệu được xuất thành các tệp `.yml` gọn nhẹ (kèm đầy đủ định nghĩa Sections & Fields của Template):
- `templates/` — Toàn bộ Template & `__Standard Values`.
- `layout/` — Layouts, Placeholders & Renderings.
- `content/` — Cấu trúc cây nội dung mẫu / trang cốt lõi.

---

## 2. Các Lệnh CLI Thường Dùng

```bash
# Đồng bộ toàn bộ Starter YAML vào MongoDB (theo thứ tự topo: template -> layout -> placeholder -> rendering -> content)
npm run tree:sync

# Đối soát độ đồng nhất (Parity) 100% giữa manifest chuẩn và database hiện tại
npm run tree:compare

# Chụp snapshot cây hiện tại ra manifest
npm run tree:snapshot
```

Ngoài ra, bạn có thể thao tác trực quan bằng giao diện **YAML Sync** tại `/admin/serialization` (hỗ trợ **Dry-Run** xem trước danh sách Create/Update/Unchanged trước khi ghi vào database).
