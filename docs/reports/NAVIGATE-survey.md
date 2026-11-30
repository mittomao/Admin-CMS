# Báo Cáo Khảo Sát Hiện Trạng — GĐ NAVIGATE (Tab Navigate Trong Content Editor)

> **Ngày khảo sát:** 2026-11-30  
> **Mục tiêu:** Đánh giá kiến trúc hiện tại của Ribbon, Content Editor, cây Fancytree, ACL, `referenceService`, Search, ItemPicker và User Preferences để phục vụ thiết kế GĐ NAVIGATE.  
> **Phạm vi:** Chỉ đọc mã nguồn (không chỉnh sửa code ứng dụng).

---

## 1. Cấu trúc Ribbon & Tình Trạng Tab NAVIGATE

### 1.1. File cấu hình dữ liệu Ribbon (`src/config/ribbon.js`)
- Ribbon được cấu hình 100% theo dữ liệu (`ribbonConfig.tabs`), render qua partial `src/views/partials/ribbon.ejs`.
- Mỗi Tab gồm `{ id, title, isActive, isDisabled, phaseNotice, groups }`.
- Mỗi Group gồm `{ id, title, actions }`.
- Mỗi Action hiện hỗ trợ: `{ id, title, icon, size: 'large'|'small', isDestructive, tooltip, action }`.
- **Hiện trạng Tab `navigate` (dòng 144-150):**
  ```javascript
  {
    id: 'navigate',
    title: 'Navigate',
    isActive: false,
    isDisabled: true,
    phaseNotice: 'Will be enabled in GĐ 10 (Full-Text Search & Tree Quick Navigation)',
    groups: [],
  }
  ```
- **Nhóm Write của Tab `home` (dòng 15-35):**
  - Nút `Save`: `{ id: 'btn-save', title: 'Save', icon: 'ti ti-device-floppy', size: 'large', tooltip: 'Save item fields (Ctrl+S)', action: 'save' }`.
  - Khi bấm trên client (`public/js/admin/content-editor.js`), `initRibbonEvents()` bắt sự kiện `[data-action]` và gọi `handleRibbonAction('save')` $\rightarrow$ `submitItemForm()`.
  - Như vậy, nếu cấu hình action trên tab `navigate` cùng `action: 'save'` (với `id: 'btn-nav-save'` hoặc selector theo `[data-action="save"]`), toàn bộ logic lưu và cập nhật trạng thái nút Save có thể dùng chung từ một nguồn duy nhất mà không nhân đôi code.

### 1.2. Hỗ trợ Dropdown trên Ribbon (`src/views/partials/ribbon.ejs`)
- Hiện tại `ribbon.ejs` chỉ render `<button>` phẳng (`large` hoặc `small`), **chưa có cơ chế render nút dạng Dropdown (`type: 'dropdown'`)** hoặc badge số lượng động (`badgeId` / `data-badge`).
- Cần mở rộng nhẹ `ribbon.ejs` (vẫn dùng Bootstrap 5 Dropdown + Tabler UI sẵn có) để hỗ trợ `isDropdown: true` (hoặc `hasMenu: true`) cho các nút `Open ▾`, `Subitems ▾`, `Favorites ▾`, `Links ▾`.

---

## 2. Client Content Editor (`public/js/admin/content-editor.js`)

### 2.1. Chọn Item, Cây Fancytree & URL
- **Hàm `navigateToItem(targetId, triggerEvents = true)` (dòng 293):**
  - Kiểm tra node có trong cây không (`treeInstance.getNodeByKey(targetId)`).
  - Nếu chưa lazy-load, gọi `GET /api/items/resolve-path?id=...&db=...` lấy mảng `ancestors` và gọi `treeInstance.loadKeyPath(keyPath)` để mở rộng cây tới node đích.
- **Hàm `loadItemWorkspace(itemId, mode, lang, version)` (dòng 377):**
  - Fetch partial HTML từ `/admin/content-editor/item/:id/form` hoặc `/folder`, gán vào `#editorWorkspace`.
  - Cập nhật URL bằng `window.history.replaceState` hoặc `pushState` với `?db=...&lang=...&version=...`.
- **Điểm cần chuẩn hóa:** Hiện tại chưa có một hàm `navigateTo(itemId, options)` hợp nhất việc: kiểm tra `isFormDirty`, cập nhật lịch sử Back/Forward (`sessionStorage`), ghi `recentItems` lên server, mở rộng cây, tải workspace và cập nhật context của tab NAVIGATE. Các luồng click cây, breadcrumb, search result, modal đang gọi phân tán.

### 2.2. Cờ `isFormDirty` & Modal Xác Nhận (`dirtyConfirmModal`)
- Hệ thống đã có `let isFormDirty = false` và modal `#dirtyConfirmModal` (xác nhận Lưu / Bỏ thay đổi / Huỷ).
- Khi chuyển node trên cây (`beforeActivate`) đã có kiểm tra `isFormDirty`, nhưng cần đưa vào hàm điều hướng thống nhất `navigateTo(...)` để mọi nút trong tab NAVIGATE (Back, Forward, Up, Subitems, Home, Open, Favorites, Links, Search) đều tự động bảo vệ dữ liệu chưa lưu.

### 2.3. Ô Tìm Kiếm Cây & ItemPicker
- **Tìm kiếm cây (`initTreeSearch()`, dòng 1943):** Gõ vào `#treeSearchInput` gọi `GET /api/items/search?q=...&db=...` và hiển thị danh sách dropdown `#treeSearchResults`.
- **ItemPicker (`public/js/admin/item-picker.js`):** Modal `#itemPickerModal` sẵn có, dùng chung toàn hệ thống thông qua `window.ItemPicker.open({ title, rootId, onSelect })`. Rất phù hợp để tái sử dụng cho mục **"Mở item…"** trong `Open ▾` và chọn **"Vị trí (Location)"** trong `Search`.

---

## 3. API Hiện Có & Khoảng Trống

| Endpoint hiện tại | Trạng thái | Ghi chú khảo sát |
| :--- | :--- | :--- |
| `GET /api/items/:id/children` | Có sẵn | Trả về mảng node con định dạng Fancytree; lọc quyền bằng `aclService.filterReadable` và sắp xếp theo `sortOrder`. |
| `GET /api/items/resolve-path?path=&id=&db=` | Có sẵn | Phân giải item theo đường dẫn hoặc ObjectId, có kiểm tra quyền `read` và `database:web:read`. |
| `GET /api/items/search?q=&db=` | Có sẵn (cơ bản) | Chỉ tìm theo `name` và `displayName` bằng Regex (`limit = 20`), **chưa có bộ lọc có cấu trúc** (template, location, language, workflow, publish, author/date) và **chưa phân trang**. |
| `GET /api/items/:id/references` | Có sẵn (nhưng thiếu lọc quyền) | Gọi `referenceService.findReferences(targetItem, { includeDescendants: true })`. Phục vụ xóa an toàn, **chưa hỗ trợ `direction=out` (liên kết đi)**, chưa nhóm theo field cho UI và **chưa lọc quyền `read` trên từng item nguồn**. |
| `GET /api/items/:id/quick-info` | Có sẵn | Trả metadata cơ bản (ID, path, template, owner, createdFrom). |
| `GET /api/navigate/context` | **Chưa có** | Cần tạo mới để trả trạng thái bật/tắt các nút + badge số lượng trong 1 request duy nhất. |
| `GET /api/me/favorites`, `recent` | **Chưa có** | Cần tạo mới cùng collection `user_preferences`. |

---

## 4. Khảo Sát Quyền (`aclService.js`), Tham Chiếu (`referenceService.js`) & Tìm Kiếm

### 4.1. `aclService.js` (`canPerform` & `filterReadable`)
- `canPerform(user, itemOrId, action)` hỗ trợ đầy đủ ánh xạ action sang right (`read`, `write`, `create`, `delete`, `publish`, `workflow:execute`...).
- `filterReadable(user, items)` lọc hàng loạt danh sách item chỉ với **1 query DB duy nhất** lấy ACL trên item và tổ tiên (không gây N+1).
- **Lưu ý về tổ tiên "chỉ điều hướng" (Navigation-only ancestors):** Trong thuật toán `filterReadable` / `canPerform`, nếu một item con được Explicit Allow `read` trong khi item cha bị Deny `read`, cây Fancytree có thể hiển thị node cha ở dạng chỉ điều hướng hoặc ẩn. Với nút **Up**: nếu item cha thực sự không có quyền `read` (`canPerform(user, parent, 'read') === false`), nút **Up** phải bị tắt (disabled) để không làm lộ hoặc truy cập trái phép item cha.

### 4.2. `referenceService.js`
- Hiện chỉ có `findReferences(itemOrId)` quét **tham chiếu đến (Incoming / Referrers)** trên các nguồn:
  1. Presentation (`shared` / `final` / `Standard Presentation` trên Template).
  2. Kế thừa & Schema (`componentTemplate`, `baseTemplates`, `templateId`).
  3. Datasource (`datasourceId` trong renderings).
  4. Rich Text (`data-media-id`, `data-item-id` trong `fields` và `languages.versions.fields`).
  5. Image fields / Multi-item fields (`TreeList`, `ItemPicker` lưu mảng/chuỗi ObjectId).
- **Khoảng trống cho nút Links ▾:**
  - Chưa có hàm `findOutgoingLinks(itemOrId, db)` để trích xuất từ một item xem **nó đang trỏ đi đâu** (Template của nó, Datasource trong các rendering, Media/Item ID trong các fields của version hiện tại).
  - Một số custom field type mới (ví dụ Repeater lồng nhau hoặc các field JSON đặc thù) nếu chưa có hook `extractReferences` sẽ được ghi nhận rõ giới hạn trong báo cáo.

### 4.3. Text Index & Bộ Lọc Tìm Kiếm (`src/models/Item.js`)
- `Item` đã có các index sau:
  - `{ name: 'text', displayName: 'text' }` (theo DEC-049 có `default_language: 'none'`).
  - `{ templateId: 1 }`, `{ ancestors: 1 }`, `{ 'languages.code': 1 }`, `{ 'languages.versions.workflowState': 1 }`, `{ deleted: 1 }`.
- **Các bộ lọc dữ liệu hiện có hỗ trợ tốt:**
  1. Từ khoá (`q` theo name / displayName / path).
  2. `templateId` (theo index `templateId`).
  3. `locationId` (lọc theo `ancestors: locationId` hoặc chính item đó).
  4. `lang` (lọc theo `languages.code`).
  5. `workflowState` (lọc theo `languages.versions.workflowState`).
  6. `publishStatus` (có thể lọc bằng cách đối chiếu tồn tại trong `items_web`, hoặc đánh dấu trên kết quả).
  7. `updatedBy` & khoảng `updatedAt` (`from` - `to`, dùng trường `updatedAt` / `updatedBy` có sẵn trên Item).
- **Ràng buộc an toàn:** Không nhận query JSON tự do từ client; mọi điều kiện lọc đều được whitelist và gán vào cấu trúc query cố định; chuỗi regex tìm kiếm phải qua `escapeRegex` và giới hạn độ dài từ khoá (tối đa 100 ký tự) để chống ReDoS.

---

## 5. Lưu Thiết Lập Người Dùng (`User` vs `UserPreference`)
- Model `src/models/User.js` hiện chỉ lưu thông tin tài khoản, roles và trạng thái kích hoạt; **chưa có trường hoặc collection preferences**.
- **Đề xuất kiến trúc:** Tạo collection riêng `user_preferences` (Model `UserPreference`) với cấu trúc:
  ```javascript
  {
    userId: ObjectId (unique index),
    favorites: [{ itemId: ObjectId, addedAt: Date, order: Number }], // max 50
    recentItems: [{ itemId: ObjectId, openedAt: Date }]             // max 20
  }
  ```
- **Lợi ích:** Tách biệt hoàn toàn dữ liệu biến động thường xuyên (`recentItems` ghi mỗi khi mở item) khỏi bảng `users` (bảo mật, đăng nhập), tránh phình document `User`, không bị serialize vào YAML, và tự động đi theo backup K1.

---

## 6. Cấu Hình Start Item Cho Nút Home
- `src/config/branding.js` đã đọc `siteConfig = sitePaths.resolveSiteConfig()`.
- `branding.PATHS.CONTENT` trả về đường dẫn gốc vùng nội dung (`/root/content`).
- Nút **Home** sẽ đọc `siteConfig.startItemPath` (nếu có cấu hình trong `site.config.js`), mặc định là `${branding.PATHS.CONTENT}/Home` (không viết cứng `/root/content/Home`). Nếu item không tồn tại hoặc user thiếu quyền `read`, tự động fallback về `branding.PATHS.CONTENT` và hiển thị toast thông báo ngắn.
