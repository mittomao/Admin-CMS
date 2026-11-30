---
phase: NAVIGATE
title: Triển khai Tab NAVIGATE trong Content Editor
status: Hoàn thành
depends_on: [2, 3, 4, 7, 8, 8.1, 9, 10, L1]
---

# Giai đoạn NAVIGATE: Triển khai Tab NAVIGATE trong Content Editor

## 1. Mục tiêu & Phạm vi
Kích hoạt và hoàn thiện tab **NAVIGATE** trên ribbon Content Editor với 3 nhóm chức năng chuẩn mực:
1. **Nhóm Write:** `Save` (dùng chung logic & trạng thái với tab HOME).
2. **Nhóm Navigate:** `Open ▾`, `Back`, `Forward`, `Up`, `Subitems ▾`, `Home`, `Favorites ▾`, `Links ▾`.
3. **Nhóm Search:** `Search` (Panel tìm kiếm nâng cao có cấu trúc + đồng bộ tìm nhanh).

**Ràng buộc kiến trúc:**
- Tuân thủ 100% hệ thống giao diện hiện có (Tailwind CSS `tailwind.admin.config.js`, Tabler UI, biến CSS trong `public/css/admin.css`, icon registry); **không** bắt chước giao diện Sitecore, **không** dùng `style=""` inline, **không** thêm thư viện ngoài.
- Mọi quyền hạn kiểm tra qua `canPerform` / `filterReadable`; trạng thái bật/tắt của nút do server cung cấp qua `GET /api/navigate/context`.
- Hoạt động đầy đủ cả ở chế độ `db=web` (chỉ đọc), trừ nút `Save` (tắt ở Web). Mọi điều hướng bảo toàn ngữ cảnh `db`, `lang`, `version`.

---

## 2. Thiết kế Chi tiết Từng Nút (Button Specifications)

### 2.1. Nhóm Write — `Save`
- **Hành vi:** Gọi cùng hàm `submitItemForm()` như nút Save ở tab HOME (`data-action="save"`).
- **Điều kiện bật/tắt:** Bật khi `isFormDirty === true`, `db === 'master'`, và user có quyền `write` trên item hiện tại. Tắt khi form chưa thay đổi, ở chế độ `db=web`, hoặc thiếu quyền ghi.
- **Ngữ cảnh `db/lang/version`:** Lưu vào đúng `lang` và `version` đang mở (chỉ áp dụng `master`).
- **Quyền:** `canPerform(user, item, 'item:write')`.
- **Truy cập bàn phím:** `Ctrl+S` (đã có), `Tab` / `Enter`.

### 2.2. Nhóm Navigate — `Open ▾` (Dropdown)
- **Hành vi:** Mở menu gồm 3 phần:
  1. **"Mở item…":** Mở `window.ItemPicker` cho phép duyệt cây và chọn bất kỳ item nào user có quyền `read`.
  2. **"Mở theo đường dẫn hoặc ID":** Hiển thị ô nhập nhanh (inline trong dropdown hoặc mini-modal) nhận `/root/...` hoặc `ObjectId` 24 ký tự; validate đầu vào, gọi `GET /api/items/resolve-path`.
  3. **"Mở gần đây" (Recent Items):** Danh sách tối đa 20 item mở gần nhất của chính user hiện tại (mới nhất trên cùng), hiển thị icon theo registry + tên + đường dẫn rút gọn; click để `navigateTo(itemId)`.
- **Điều kiện bật/tắt:** Luôn bật khi user đã đăng nhập.
- **API & Dữ liệu:** `GET /api/items/resolve-path?path=&id=&db=`, `GET /api/me/recent`, `POST /api/me/recent` (ghi bất đồng bộ khi `navigateTo` thành công, gộp trùng, cắt tối đa 20).
- **Ngữ cảnh `db/lang/version`:** Tôn trọng `db` đang chọn (`master`/`web`), giữ `lang`, `version` hiện tại khi nhảy (nếu item đích không có version đó thì fallback mặc định của workspace loader).
- **Trạng thái rỗng/lỗi:** Nếu đường dẫn/ID không tồn tại hoặc thiếu quyền `read` $\rightarrow$ hiển thị thông báo lỗi rõ ràng ngay trong ô nhập / toast; danh sách Recent rỗng hiển thị `"Chưa có item mở gần đây"`. Các item đã xoá hoặc mất quyền được tự động lọc bỏ bởi `filterReadable`.
- **Truy cập bàn phím:** `Esc` đóng dropdown, `ArrowUp`/`ArrowDown` di chuyển giữa các mục menu.

### 2.3. Nhóm Navigate — `Back` & `Forward`
- **Hành vi:** Quản lý ngăn xếp lịch sử điều hướng **nội bộ Content Editor** lưu trong `sessionStorage` theo từng tab trình duyệt (bọc `try/catch` an toàn).
  - Mỗi lần `navigateTo` sang item khác (từ cây, nút, link, search) sẽ push một mục `{ itemId, db }` (đổi `lang`/`version` trên cùng item dùng `replaceState`, không tạo mục mới).
  - **Back:** Lùi lại mục trước đó trong stack.
  - **Forward:** Tiến tới mục phía trước trong stack. Khi người dùng điều hướng tới một item mới sau khi đã Back, toàn bộ nhánh Forward phía sau bị cắt bỏ.
  - Giới hạn stack tối đa **50 mục** (vượt 50 tự cắt mục cũ nhất).
  - **Không xung đột với nút Back/Forward của trình duyệt:** Hai cơ chế tách biệt hoàn toàn; đồng bộ URL thanh địa chỉ bằng `window.history.replaceState`.
- **Điều kiện bật/tắt:** `Back` tắt khi con trỏ lịch sử đang ở vị trí `<= 0`. `Forward` tắt khi con trỏ ở cuối stack (`index >= stack.length - 1`).
- **Trạng thái rỗng/lỗi:** Nếu mục lịch sử trỏ tới item đã bị xoá hoặc user vừa bị thu hồi quyền `read` $\rightarrow$ bỏ qua mục đó, nhảy tiếp hoặc dừng kèm toast thông báo `"Mục trước đó không còn tồn tại hoặc bạn không có quyền truy cập"`.

### 2.4. Nhóm Navigate — `Up`
- **Hành vi:** Điều hướng lên item cha (`parentId`) của item hiện tại thông qua `navigateTo(parentId)`, đồng thời mở rộng/cuộn cây tới item cha.
- **Điều kiện bật/tắt:** Tắt khi item hiện tại là root (`/root`, `parentId === null`), hoặc khi `context.canNavigateUp === false` (item cha không tồn tại hoặc user không có quyền `read` trên item cha — xử lý nhất quán với mô hình tổ tiên chỉ điều hướng của ACL).
- **API & Ngữ cảnh:** Dựa vào `parentId` và `canNavigateUp` từ `GET /api/navigate/context`; giữ nguyên `db`, `lang`, `version`.

### 2.5. Nhóm Navigate — `Subitems ▾` (Dropdown)
- **Hành vi:** Hiển thị danh sách các item con trực tiếp của item hiện tại (icon theo registry, tên hiển thị, số con trực tiếp nếu có), sắp xếp theo `sortOrder`. Bấm vào một con để gọi `navigateTo(childId)`.
- **Điều kiện bật/tắt:** Tắt (disabled) khi `context.subitemsCount === 0` (item hiện tại không có con nào có quyền đọc).
- **API & Dữ liệu:** `GET /api/items/:id/subitems?db=&limit=50&cursor=` — truy vấn con trực tiếp (không N+1), lọc quyền qua `aclService.filterReadable(user, children)`. Nếu tổng số > 50, hiển thị thêm dòng `"Xem thêm trong cây..."` ở cuối menu (bấm vào sẽ mở rộng node cha trên cây Fancytree).
- **Trạng thái rỗng/lỗi:** Hiển thị trạng thái loading spinner trong khi fetch; nếu rỗng hiển thị `"Không có mục con"`.

### 2.6. Nhóm Navigate — `Home`
- **Hành vi:** Điều hướng về Start Item của site.
- **Dữ liệu & Fallback:** Đọc `siteConfig.startItemPath` (mặc định `${branding.PATHS.CONTENT}/Home`, không hardcode). Server phân giải ID trong endpoint `GET /api/navigate/context` (trả `homeItemId` và `isHomeFallback`). Nếu Start Item chưa được tạo hoặc user không có quyền `read` trên đó, tự động fallback về `${branding.PATHS.CONTENT}` (nếu có quyền) và hiển thị toast ngắn `"Đã chuyển về gốc nội dung (Start item không khả dụng)"`.
- **Điều kiện bật/tắt:** Bật khi tồn tại ít nhất Start Item hoặc Content Root mà user có quyền `read`.

### 2.7. Nhóm Navigate — `Favorites ▾` (Dropdown + Modal Quản lý)
- **Hành vi:** Mở menu gồm:
  1. Nút **"Thêm item này vào yêu thích"** hoặc **"Bỏ khỏi yêu thích"** (tự động đổi nhãn/icon theo `context.isFavorite`).
  2. Danh sách các item yêu thích của riêng user hiện tại (tối đa **50** mục, sắp xếp theo `order`), click để nhảy qua `navigateTo`. Nếu item đã bị xoá hoặc mất quyền `read`, hiển thị nhãn mờ `"(Không khả dụng)"` kèm nút gỡ nhanh ngay bên cạnh (tuyệt đối không làm lộ tên item nếu mất quyền).
  3. Nút **"Quản lý yêu thích…"** mở modal cho phép kéo/đổi thứ tự (`up`/`down` hoặc SortableJS) và xoá bớt mục.
- **Dữ liệu:** Lưu trong collection `user_preferences` theo `userId` (`favorites: [{ itemId, addedAt, order }]`). Không phải item trên cây, không serialize YAML, không publish, được sao lưu trong backup K1.
- **API & Bảo mật:** `GET /api/me/favorites`, `POST /api/me/favorites`, `DELETE /api/me/favorites/:itemId`, `PUT /api/me/favorites/order` — tất cả xác thực qua `req.user` (chống IDOR) và CSRF token.

### 2.8. Nhóm Navigate — `Links ▾` (Dropdown + Panel/Modal)
- **Hành vi:** Mở menu gồm 2 mục kèm badge số lượng:
  1. **"Tham chiếu đến (Referrers)" (`N`):** Những item khác đang trỏ tới item hiện tại.
  2. **"Liên kết đi (Links)" (`M`):** Những item/tài nguyên mà item hiện tại đang trỏ tới.
  Bấm một trong 2 mục sẽ mở **Modal/Drawer Links** hiển thị danh sách nhóm theo loại trường/vị trí (`Presentation Layout`, `Rendering`, `Datasource`, `Template`, `Image / Media`, `Rich Text Link`, `Content Reference / Item Picker`). Mỗi dòng hiển thị icon, tên, đường dẫn tương đối, nhãn field; bấm để gọi `navigateTo(targetId)`.
- **API & Quyền:** `GET /api/items/:id/links?direction=in|out&db=&cursor=&limit=50`.
  - Dùng `referenceService` làm nguồn duy nhất.
  - Mọi item trả về bắt buộc đi qua `aclService.filterReadable(user, items)` — item không có quyền `read` bị ẩn hoàn toàn (không lộ tên/path).
  - Hỗ trợ phân trang (`cursor` / `limit`).
  - **Giới hạn đã biết:** Ghi rõ danh sách các field type phức tạp chưa có hook trích xuất tham chiếu (nếu có) vào báo cáo nghiệm thu.

### 2.9. Nhóm Search — `Search`
- **Hành vi:** Mở **Panel Tìm kiếm Nâng cao** (trượt/overlay hoặc modal lớn không làm rời form đang soạn).
  - Ô tìm kiếm từ khoá (tìm theo tên, tên hiển thị, đường dẫn).
  - **Bộ lọc có cấu trúc (Structured Filters):**
    - Template (`templateId` dropdown lấy từ danh sách templates).
    - Vị trí (`locationId` chọn qua `ItemPicker`, tìm trong nhánh `ancestors`).
    - Ngôn ngữ (`lang` lấy từ `languageService`).
    - Trạng thái Workflow (`workflowState`).
    - Trạng thái Publish (`publishStatus`: `all` | `published` | `unpublished`).
    - Người cập nhật (`updatedBy`) & Khoảng thời gian cập nhật (`updatedFrom` – `updatedTo`).
  - Kết quả phân trang (`page`, `limit` tối đa 50), hiển thị icon, tên, đường dẫn, template, ngôn ngữ; bấm vào kết quả để gọi `navigateTo(itemId)` (có đi qua Back/Forward và kiểm tra `isFormDirty`).
  - Ô tìm kiếm nhanh ở đầu cây (`#treeSearchInput`) giữ nguyên vai trò tìm nhanh theo tên; có thêm liên kết/nút chuyển sang tìm nâng cao.
- **API & An toàn:** `GET /api/search` (hoặc mở rộng `GET /api/items/search`):
  - Giới hạn độ dài từ khoá `<= 100` ký tự, escape regex chống ReDoS, chặn `limit <= 50`.
  - Không nhận query MongoDB thô từ client; lọc quyền `read` qua `filterReadable`.

---

## 3. Kế hoạch Triển khai Theo Lô (Bước 2 — Chỉ chạy sau khi được duyệt)

- **Lô 1 — Hạ tầng dữ liệu, Context & Điều hướng cốt lõi:**
  - Model `UserPreference` + `userPreferenceService` (Favorites & Recent Items) + bảo vệ IDOR/CSRF.
  - Service/Controller `navigateController` & API `GET /api/navigate/context`, `GET/POST /api/me/recent`.
  - Cập nhật `src/config/ribbon.js` (kích hoạt tab `navigate`, 3 nhóm, 9 nút) & `src/views/partials/ribbon.ejs` (hỗ trợ dropdown + badge).
  - Chuẩn hóa hàm điều hướng thống nhất `navigateTo(itemId, options)` trong `public/js/admin/content-editor.js`, tích hợp `isFormDirty`, `sessionStorage` Back/Forward stack, cập nhật nút `Save`, `Back`, `Forward`, `Up`, `Home`.
- **Lô 2 — Dropdown động: `Open ▾`, `Subitems ▾`, `Favorites ▾`:**
  - API `GET /api/items/:id/subitems`, CRUD `favorites` (`/api/me/favorites*`).
  - UI dropdown động + Modal "Quản lý yêu thích" (sắp xếp, xoá, xử lý item mất quyền).
  - UI "Mở theo đường dẫn hoặc ID" + tích hợp `ItemPicker` + danh sách "Mở gần đây".
- **Lô 3 — `Links ▾` & `Search` nâng cao:**
  - Mở rộng `referenceService` thêm `findOutgoingLinks(itemOrId, db)` + `GET /api/items/:id/links?direction=in|out` có lọc ACL và phân trang.
  - Modal/Panel hiển thị Referrers & Outgoing Links nhóm theo field.
  - Mở rộng `itemService.advancedSearch` + `GET /api/search` với bộ lọc có cấu trúc an toàn (chống ReDoS), phân trang, và UI Panel Search.
- **Lô 4 — Kiểm thử, Tài liệu & Hoàn thiện:**
  - Viết bộ test Jest + Integration đầy đủ cho tất cả nhóm chức năng, quyền `canPerform`, IDOR, CSRF, XSS, ReDoS, hiệu năng 1.000 con.
  - Viết tài liệu `docs/guides/navigate-tab.md` (chuẩn 7 mục cho **từng nút**).
  - Cập nhật `CHANGELOG.md`, `package.json` version / `coreApiVersion`, `docs/phases/README.md`, `docs/reports/phase-NAVIGATE-report.md`.

---

## 4. Definition of Done (DoD)
- [x] Tab NAVIGATE bật hoạt động đủ 3 nhóm và các nút: `Save`, `Open ▾`, `Back`, `Forward`, `Up`, `Subitems ▾`, `Home`, `Favorites ▾`, `Links ▾`, `Search`.
- [x] Trạng thái bật/tắt nút và badge số lượng do server cung cấp qua `GET /api/navigate/context`.
- [x] Một hàm điều hướng duy nhất `navigateTo`; form chưa lưu luôn được hỏi xác nhận ở mọi đường vào.
- [x] Hoạt động đầy đủ ở chế độ `db=web` (chỉ đọc), `Save` tắt ở `db=web`.
- [x] Favorites và Recent Items riêng từng user, không lộ item ngoài quyền, không serialize/publish.
- [x] `Links ▾` dùng `referenceService`, ẩn item không quyền, ghi rõ phần chưa phủ nếu có.
- [x] `Search` dùng bộ lọc có cấu trúc, chống ReDoS, có phân trang.
- [x] Tài liệu `docs/guides/navigate-tab.md` đạt chuẩn 7 mục cho từng nút.
- [x] `npm run lint` (0 errors) và `npm test` (100% suites pass).
- [x] Cập nhật `CHANGELOG.md`, `coreApiVersion`, `docs/phases/README.md`, `docs/reports/phase-NAVIGATE-report.md`.
