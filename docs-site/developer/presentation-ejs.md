# Presentation Engine & Server-Side EJS Rendering

Treecraft CMS kết xuất 100% HTML tại phía máy chủ (SSR) bằng EJS thông qua kiến trúc **Layout — Placeholder — Rendering**.

![Luồng kết xuất Presentation Engine](/images/diagrams/presentation-pipeline.svg)

*Hình: Quy trình lắp ghép Standard/Shared/Final Presentation thành HTML EJS SSR.*

---

## 1. Ba Nhánh Presentation Dưới `/root/layout`

1. **Layouts (`/root/layout/Layouts`):** Khung HTML tổng thể của trang (ví dụ `layouts/HomeLayout.ejs`).
2. **Placeholders (`/root/layout/Placeholders`):** Khai báo các vùng chứa (`main`, `header`, `footer`...) và giới hạn danh sách Rendering được phép gắn vào.
3. **Renderings (`/root/layout/Renderings`):** Từng khối giao diện tái sử dụng (ví dụ `components/HeroBanner.ejs`, `components/FeatureGrid.ejs`). Mỗi Rendering có thể gắn với một **Component Template** để tự động sinh form nhập liệu trên trang dùng nó.

---

## 2. Shared Layout vs Final Layout & Error Boundary

- **Shared Presentation:** Áp dụng chung cho mọi ngôn ngữ và phiên bản của Item.
- **Final Presentation:** Ghi đè riêng cho từng ngôn ngữ/phiên bản cụ thể (tính toán qua `getFinalPresentation()`).
- **Helper `placeholder(key)` trong EJS:**
  ```ejs
  <main>
    <%- await placeholder('main') %>
  </main>
  ```
- **Error Boundary:** Mỗi Rendering được bọc trong `try/catch` riêng biệt. Nếu một component gặp lỗi EJS runtime, lỗi được ghi log và cô lập tại chỗ, **tuyệt đối không làm sập cả trang web**.

---

## 3. Bảo Mật `viewPath`

Mọi `viewPath` đều được chuẩn hóa qua `path.resolve` và bắt buộc nằm trong thư mục `views/site/` với đuôi `.ejs`, chặn hoàn toàn Path Traversal (`../`).
