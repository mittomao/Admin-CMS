# DEC-059: Kiến Trúc Tab NAVIGATE, Điều Hướng Thống Nhất & Lưu Trữ User Preferences

- **Ngày quyết định:** 2026-11-30
- **Giai đoạn liên quan:** GĐ NAVIGATE (Content Editor Navigation & Search)
- **Trạng thái:** Đang áp dụng (Accepted)

---

## 1. Bối cảnh
Tab **NAVIGATE** trên Ribbon của Content Editor đang ở trạng thái vô hiệu hóa. Để đạt chuẩn trải nghiệm Desktop IDE cho biên tập viên (tìm kiếm nâng cao, lịch sử điều hướng Back/Forward, lên cây cha, duyệt con, về trang chủ, yêu thích cá nhân, kiểm tra liên kết 2 chiều), cần thiết lập các chuẩn mực kiến trúc để không làm phình bảng `User`, không tạo xung đột với nút Back của trình duyệt, và không gây N+1 query.

---

## 2. Quyết Định Kiến Trúc

### 2.1. Collection Riêng `user_preferences` Cho Favorites & Recent Items
- **Quyết định:** Tạo collection `user_preferences` (Model `UserPreference`) tách biệt hoàn toàn với collection `users` và collection `items_master`/`items_web`.
- **Cấu trúc:**
  ```javascript
  {
    userId: ObjectId (unique index),
    favorites: [{ itemId: ObjectId, addedAt: Date, order: Number }], // max 50
    recentItems: [{ itemId: ObjectId, openedAt: Date }]             // max 20
  }
  ```
- **Hệ quả:**
  - `recentItems` được ghi bất đồng bộ mỗi khi user mở item mà không gây tranh chấp ghi (write lock) lên bảng `users`.
  - Favorites và Recent Items **không phải Item**, **không bị serialize ra YAML** và **không được publish sang `items_web`**, nhưng vẫn nằm trong database nên tự động được bảo vệ bởi cơ chế Backup/Restore (GĐ K1).

### 2.2. Một Endpoint Ngữ Cảnh Duy Nhất (`GET /api/navigate/context`)
- **Quyết định:** Mọi trạng thái bật/tắt nút và số lượng badge trên tab NAVIGATE (`canSave`, `canNavigateUp`, `parentId`, `subitemsCount`, `isFavorite`, `referrersCount`, `linksCount`, `homeItemId`) được tính toán tại server và trả về qua một endpoint duy nhất `GET /api/navigate/context?itemId=&db=&lang=`.
- **Hệ quả:** Client không tự suy luận quyền hạn và không phải gửi nhiều request rời rạc mỗi lần người dùng click chọn một node trên cây.

### 2.3. Lịch Sử Back/Forward Độc Lập Trong `sessionStorage` & Hàm `navigateTo` Duy Nhất
- **Quyết định:**
  - Chuẩn hóa một hàm điều hướng duy nhất `navigateTo(itemId, { db, lang, version, source })` dùng chung cho cây Fancytree, Breadcrumb, Open, Back, Forward, Up, Subitems, Home, Favorites, Links và Search. Mọi luồng đều phải đi qua kiểm tra `isFormDirty` (mở `#dirtyConfirmModal` nếu có thay đổi chưa lưu).
  - Ngăn xếp Back/Forward nội bộ (tối đa 50 mục) lưu trong `sessionStorage` theo từng tab trình duyệt (bọc `try/catch`).
  - Việc đồng bộ URL trên thanh địa chỉ khi điều hướng sử dụng `window.history.replaceState` để **không làm ô nhiễm lịch sử Back/Forward gốc của trình duyệt**.
  - Thay đổi `lang` hoặc `version` trên cùng một item không tạo mục mới trong stack Back/Forward.

### 2.4. Bộ Lọc Tìm Kiếm Có Cấu Trúc & Kiểm Soát Quyền Đọc
- Tìm kiếm nâng cao (`GET /api/search`) chỉ nhận các tham số có cấu trúc đã whitelist (`q`, `templateId`, `locationId`, `lang`, `workflowState`, `publishStatus`, `updatedBy`, `updatedFrom`, `updatedTo`, `page`, `limit <= 50`), escape regex và giới hạn độ dài từ khoá `<= 100` ký tự để chống ReDoS.
- Mọi kết quả trả về (Search, Subitems, Favorites, Recent, Links) bắt buộc đi qua `aclService.filterReadable(user, items)` trước khi xuất ra UI.
