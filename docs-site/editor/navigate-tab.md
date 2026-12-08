# Tab NAVIGATE & Tìm Kiếm Nâng Cao

Hệ thống điều hướng trên Content Editor giúp biên tập viên di chuyển nhanh trong cây dữ liệu lớn mà không bị mất ngữ cảnh.

---

## 1. Các Nút Điều Hướng Nhanh

| Nút | Chức năng chính | Lưu ý quan trọng |
| :--- | :--- | :--- |
| **Open ▾** | Mở item qua **ItemPicker**, nhập trực tiếp `/root/...` hoặc `ObjectId`, hoặc chọn từ **Mở gần đây** (tối đa 20 mục). | Tự động lọc bỏ item đã xóa hoặc mất quyền đọc. |
| **Back / Forward** | Lùi / tiến trong lịch sử điều hướng nội bộ của Content Editor (tối đa 50 bước). | Độc lập hoàn toàn với nút Back của trình duyệt. |
| **Up** | Nhảy lên item cha trực tiếp (`parentId`). | Tự động tắt khi đang ở gốc `/root` hoặc thiếu quyền xem cha. |
| **Subitems ▾** | Liệt kê tối đa 50 item con trực tiếp kèm icon và số lượng con. | Sắp xếp đúng theo `sortOrder`. |
| **Home** | Nhảy về Start Item của website (mặc định `/root/content/Home`). | Tự chuyển về `/root/content` nếu Start Item không khả dụng. |
| **Favorites ▾** | Lưu danh sách item yêu thích cá nhân (tối đa 50 mục), kèm cửa sổ sắp xếp thứ tự. | Dữ liệu riêng của từng người dùng, không publish ra Web. |
| **Links ▾** | Kiểm tra 2 chiều **Tham chiếu đến (Referrers)** và **Liên kết đi (Links)**. | Ẩn hoàn toàn item không có quyền `read`. |

---

## 2. Tìm Kiếm Nâng Cao (`Search`)

Nút **Search** mở hộp thoại tìm kiếm không làm rời khỏi form đang soạn, hỗ trợ **7 bộ lọc có cấu trúc**:
1. Từ khoá (Tên hoặc Đường dẫn)
2. Template
3. Vị trí (Nhánh cây chọn qua ItemPicker)
4. Ngôn ngữ
5. Trạng thái Workflow
6. Trạng thái Publish (`Đã xuất bản` / `Chưa xuất bản`)
7. Người cập nhật & Khoảng ngày cập nhật

::: tip Bảo vệ dữ liệu chưa lưu
Mọi thao tác điều hướng (bấm Back, Up, Home, Favorites, Links hay kết quả Search) đều tự động kiểm tra thay đổi chưa lưu và hiển thị hộp thoại xác nhận **Lưu / Bỏ thay đổi / Huỷ** trước khi chuyển trang.
:::
