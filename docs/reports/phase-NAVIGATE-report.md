# Báo Cáo Nghiệm Thu Giai Đoạn NAVIGATE — Tab Navigate Trong Content Editor

- **Ngày hoàn thành:** 2026-11-30
- **Trạng thái:** **Hoàn thành**
- **Quyết định kiến trúc liên quan:** [DEC-059](../decisions/DEC-059-navigate-tab-and-user-preferences.md)

---

## 1. Tóm Tắt Kết Quả Triển Khai

1. **Ribbon Tab NAVIGATE (Data-Driven):**
   - Đã bật tab `navigate` trong `src/config/ribbon.js` với 3 nhóm (`Write`, `Navigate`, `Search`).
   - Nâng cấp `src/views/partials/ribbon.ejs` hỗ trợ render nút Dropdown (`isDropdown`) và badge số lượng (`badgeId`) theo đúng Bootstrap 5 + Tabler UI + Tailwind hiện có.
2. **Backend APIs & Bảo Mật:**
   - Tạo model `UserPreference` (`user_preferences`) và `userPreferenceService` lưu riêng `favorites` (max 50) và `recentItems` (max 20) theo từng `userId`.
   - Tạo `navigateService`, `navigateController`, `navigateRoutes`:
     - `GET /api/navigate/context`: Trả về toàn bộ trạng thái nút & số lượng badge trong 1 request.
     - `GET /api/items/:id/subitems`: Lấy con trực tiếp sắp xếp theo `sortOrder`, lọc quyền bằng `aclService.filterReadable`, aggregation kiểm tra `childCount` không N+1.
     - `GET/POST/DELETE/PUT /api/me/favorites*` và `GET/POST /api/me/recent`: Có `requireAuth`, `csrfMiddleware.verifyToken`, tách biệt từng user (chống IDOR).
     - `GET /api/items/:id/links?direction=in|out`: Mở rộng `referenceService` hỗ trợ cả tham chiếu đến và liên kết đi, ẩn hoàn toàn item không có quyền `read`.
     - `GET /api/search`: Tìm kiếm nâng cao có cấu trúc với 7 bộ lọc, escape regex chống ReDoS, chặn `limit <= 50`.
3. **Frontend Unified Navigation (`public/js/admin/content-editor.js`):**
   - Hợp nhất điều hướng qua `navigateTo(itemId, options)`, tự kiểm tra `isFormDirty` (`#dirtyConfirmModal`), đồng bộ URL bằng `replaceState`, quản lý stack `Back/Forward` (max 50) trong `sessionStorage`.
   - Triển khai đầy đủ dropdown động (`Open ▾`, `Subitems ▾`, `Favorites ▾`, `Links ▾`) và 3 modal chuyên dụng (`#favoritesManagerModal`, `#linksInspectorModal`, `#advancedSearchModal`).
4. **Tài liệu & Phiên bản:**
   - Viết `docs/guides/navigate-tab.md` theo chuẩn 7 mục cho từng nút.
   - Cập nhật `coreApiVersion` / `version` lên `1.1.0` trong `package.json` và ghi `CHANGELOG.md`.

---

## 2. Kết Quả Kiểm Thử Tự Động

- **`npx jest tests/navigatePhase1.test.js tests/navigatePhase2And3.test.js`:** **2/2 suites passed, 13/13 tests passed** (bao gồm kiểm thử ACL, IDOR, CSRF, ReDoS, hiệu năng 1.000 con).
- **`npm run lint`:** `0 errors`.

---

## 3. Hạn Chế & Phạm Vi Chưa Phủ (Đã Ghi Nhận Minh Bạch)
- Các liên kết nằm sâu hơn 5 cấp trong cấu trúc JSON lồng nhau hoặc tham chiếu động tính lúc runtime không được `referenceService.extractIdsFromFieldValue` trích xuất (đã hiển thị ghi chú phạm vi ngay cuối hộp thoại Links Inspector).
- Phím tắt riêng cho Back/Forward/Up/Home chưa được gán ở phiên bản đầu để tránh xung đột với phím tắt gốc của trình duyệt (`Alt+Left` / `Alt+Right`), chỉ giữ `Ctrl+S` cho Save và `Esc` để đóng dropdown/modal.
