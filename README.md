# Treecraft CMS — Enterprise Hierarchical Content Management System

[![Documentation](https://img.shields.io/badge/Docs-Treecraft%20Portal-059669.svg)](https://mittomao.github.io/Admin-CMS/)
[![Node.js Version](https://img.shields.io/badge/Node.js-v20%2B%20LTS-brightgreen.svg)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/Database-MongoDB%208.0%20(Replica%20Set)-green.svg)](https://www.mongodb.com/)
[![Architecture](https://img.shields.io/badge/Architecture-Monolith%20SSR%20EJS-blue.svg)](#1-điểm-nhấn-kiến-trúc--tính-năng-nổi-bật)
[![Test Suite](https://img.shields.io/badge/Tests-67%20suites-success.svg)](#5-bảng-lệnh-cli-thường-dùng-cheatsheet)

<p align="center">
  <img src="docs-site/public/images/hero-treecraft.svg" alt="Treecraft CMS Studio Architecture" width="520" />
</p>

**Treecraft CMS** là hệ thống quản trị nội dung cấp doanh nghiệp (Enterprise CMS) dựa trên triết lý **"Mọi thứ là Item"** (*Everything is an Item*), tổ chức toàn bộ nội dung, cấu trúc và giao diện theo cây phân cấp (Hierarchical Tree) với gốc chuẩn hóa `/root`.

Ứng dụng vận hành theo mô hình monolithic hiệu năng cao: **Node.js (v20+ LTS) + Express.js + EJS SSR (100% Server-Side Rendering) + MongoDB (Mongoose)** kết hợp giao diện quản trị **Treecraft Studio Desktop IDE 4 vùng** (Launchpad, Studio Command Bar với Inline Submenu, Content Tree, Workspace Editor & Inspector).

> [!TIP]
> ### 📚 Cổng Tài Liệu Trực Tuyến (Documentation Portal)
> Xem tài liệu giới thiệu và hướng dẫn chi tiết đầy đủ tại: **[https://mittomao.github.io/Admin-CMS/](https://mittomao.github.io/Admin-CMS/)**
>
> - 🚀 [Giới thiệu & Kiến trúc tổng quan](https://mittomao.github.io/Admin-CMS/guide/introduction) · [Cài đặt nhanh (Quick Start)](https://mittomao.github.io/Admin-CMS/guide/quick-start)
> - ✍️ [Hướng dẫn Biên tập viên (Content Editor & Tab NAVIGATE)](https://mittomao.github.io/Admin-CMS/editor/content-editor)
> - 💻 [Hướng dẫn Lập trình viên (Templates, Custom Fields & EJS Presentation)](https://mittomao.github.io/Admin-CMS/developer/templates-and-fields)
> - 🛡️ [Vận hành, Bảo mật ACL, Backup K1 & Docker](https://mittomao.github.io/Admin-CMS/ops/security)

---

## 1. Điểm Nhấn Kiến Trúc & Tính Năng Nổi Bật

<p align="center">
  <img src="docs-site/public/images/master-web-concept.svg" alt="Master Authoring vs Web Delivery Architecture" width="760" />
</p>

1. **Mô hình Cây Phân cấp & Triết lý "Mọi thứ là Item":**
   Mọi thực thể trong hệ thống (Trang nội dung, Template định nghĩa, Presentation Layout/Placeholder/Rendering, Media Cloudinary, Ngôn ngữ) đều nằm dưới cây `/root` với Materialized Path tốc độ cao.
2. **Tách biệt Master & Web Store trong 1 Database:**
   - `items_master`: Kho soạn thảo của biên tập viên (lưu nháp, đa phiên bản `v1/v2...`, đa ngôn ngữ động chuẩn BCP 47, quy trình phê duyệt Workflow & Workbox).
   - `items_web`: Kho xuất bản chỉ đọc tối ưu cho Public Site Renderer (phản hồi `&lt; 50ms` với Render Cache).
3. **Treecraft Studio UI (Desktop IDE 4 Vùng):**
   - **Studio Command Bar (Single-Row Ribbon):** Hỗ trợ dàn trải **Inline Submenu** mượt mà kèm nút đóng `×` / `Esc`, và **Tab NAVIGATE** đầy đủ (`Open ▾`, `Back/Forward`, `Up`, `Subitems ▾`, `Home`, `Favorites ▾`, `Links ▾` 2 chiều, `Search` nâng cao 7 bộ lọc).
   - **Content Tree & Inspector:** Cây Fancytree có thanh kéo đổi độ rộng, cột Inspector hiển thị mục lục nhảy Section nhanh và Quick Info metadata.
4. **33 Universal Custom Fields & Server-Side EJS Presentation:**
   - Đầy đủ trường từ Rich Text (TinyMCE), Cloudinary Media Picker, Repeater kéo thả (SortableJS), Conditional Visibility đến Field-level ACL.
   - Kết xuất 100% HTML phía server qua cơ chế `Layout` $\rightarrow$ `Placeholder` $\rightarrow$ `Rendering` + `Datasource` có Error Boundary cô lập lỗi từng component.
5. **Multi-Site & Bảo Mật Đa Lớp (Defense in Depth):**
   - **Multi-Site Manager (`/admin/sites`):** Host Routing đa tên miền, cấu hình SEO & views riêng từng site.
   - **An ninh toàn diện:** Item-level ACL (`canPerform` / `filterReadable`), chốt chặn môi trường `dbGuard`, HTTP Basic Auth, CSRF/XSS Protection, Audit Log và Backup/Restore K1 (AES-256-GCM + SHA-256).

---

## 2. Cấu Trúc Thư Mục Dự Án (`Repository Structure`)

```text
Admin CMS/
├── src/                # Mã nguồn Core CMS (Controllers, Services, Models, Routes, EJS Views, Scripts)
├── public/             # Tài nguyên tĩnh đã biên dịch (Admin/Site CSS, JS, SVG Icons)
├── starter/            # Dữ liệu mẫu khởi đầu & YAML Serialization (corporate starter)
├── tests/              # Bộ kiểm thử tự động Jest (Unit, Integration, Security, Parity)
├── docs/               # Tài liệu nội bộ, Decision Logs (DEC-001 → DEC-059), Guides & Reports
├── docs-site/          # Cổng tài liệu tĩnh VitePress (Deploy tự động lên GitHub Pages)
└── docker-compose*.yml # Cấu hình MongoDB Replica Set & triển khai Docker
```

---

## 3. Yêu Cầu Môi Trường & Khởi Động Nhanh (Quickstart)

### Yêu cầu môi trường
- **Node.js:** `v20.x` LTS trở lên (`node -v`) & **NPM** `v10.x` trở lên.
- **MongoDB:** `7.0` hoặc `8.0` chạy dưới dạng **Replica Set (`rs0`)** (hỗ trợ Mongoose Transactions).
- **Docker & Docker Compose** (Khuyến nghị cho khởi chạy nhanh).

### Cách 1: Chạy trực tiếp trên máy phát triển (Local Dev)
```bash
# 1. Cài đặt thư viện dependencies
npm install

# 2. Khởi động MongoDB Replica Set bằng Docker
npm run db:up

# 3. Đồng bộ dữ liệu mẫu khởi đầu (Starter Templates, Layouts & Pages)
npm run tree:sync

# 4. Kiểm tra sức khỏe hệ thống (System Doctor)
npm run doctor

# 5. Khởi chạy máy chủ phát triển
npm run dev
```

### Cách 2: Triển khai bằng Docker Compose (Staging / Production)
```bash
docker compose -f docker-compose.staging.yml up -d --build
```

### Cách 3: Chạy Cổng Tài Liệu VitePress tại Local
```bash
cd docs-site
npm install
npm run docs:dev
# Truy cập http://localhost:5173
```

---

## 4. Các Đường Dẫn Truy Cập Chính

| Điểm truy cập | URL (Local Mặc Định) | Mục đích |
| :--- | :--- | :--- |
| **Cổng Tài Liệu (Online Docs)** | [https://mittomao.github.io/Admin-CMS/](https://mittomao.github.io/Admin-CMS/) | Trang tài liệu giới thiệu & hướng dẫn VitePress |
| **Trang chủ Website (SSR)** | [http://localhost:4000/](http://localhost:4000/) | Website công khai kết xuất HTML phía server |
| **Bảng Điều khiển Launchpad** | [http://localhost:4000/admin](http://localhost:4000/admin) | Cổng khởi động ứng dụng quản trị CMS |
| **Content Editor** | [http://localhost:4000/admin/content-editor](http://localhost:4000/admin/content-editor) | Biên tập cây nội dung 4 vùng, Ribbon & Inspector |
| **Template Manager** | [http://localhost:4000/admin/template-manager](http://localhost:4000/admin/template-manager) | Thiết kế Template, Sections & 33 Custom Fields |
| **Multi-Site Manager** | [http://localhost:4000/admin/sites](http://localhost:4000/admin/sites) | Quản lý đa tên miền (Host Routing) & nhánh Site |
| **Backup & Restore** | [http://localhost:4000/admin/backups](http://localhost:4000/admin/backups) | Sao lưu & phục hồi cơ sở dữ liệu K1 |
| **Control Panel** | [http://localhost:4000/admin/control-panel](http://localhost:4000/admin/control-panel) | Giám sát RAM, DB, Site Cache và vận hành |
| **Health Probes** | `/health` · `/ready` | Kiểm tra Liveness & Readiness MongoDB |

*Tài khoản quản trị mặc định (Dev): `admin` / `Admin@123456`.*

---

## 5. Bảng Lệnh CLI Thường Dùng (Cheatsheet)

```bash
# === KIỂM TRA & CHẨN ĐOÁN ===
npm test                    # Chạy toàn bộ test suites (Jest)
npm run lint                # Kiểm tra quy chuẩn mã nguồn (ESLint)
npm run doctor              # Chẩn đoán sức khỏe hệ thống ở chế độ chỉ đọc
npm run check:branding      # Kiểm tra tuân thủ thương hiệu Treecraft & root "/root"
npm run check:env           # Kiểm tra tính toàn vẹn biến môi trường

# === DỮ LIỆU & ĐỒNG BỘ ===
npm run tree:sync           # Đồng bộ dữ liệu mẫu starter vào MongoDB
npm run tree:compare        # Đối soát 100% tính toàn vẹn cây nội dung (Tree Parity)
npm run serialize:section   # Đồng bộ Template, Layout, Content dạng YAML

# === SAO LƯU & KHÔI PHỤC (K1) ===
npm run backup:create       # Tạo bản sao lưu toàn diện (AES-256-GCM + SHA-256)
npm run backup:list         # Xem danh sách các bản sao lưu
npm run backup:verify <id>  # Xác minh toàn vẹn Checksum SHA-256
npm run backup:restore <id> # Phục hồi dữ liệu an toàn

# === CỔNG TÀI LIỆU (DOCS SITE) ===
cd docs-site && npm run docs:dev   # Xem trước trang tài liệu tại http://localhost:5173
cd docs-site && npm run docs:build # Build tĩnh trang tài liệu VitePress
```

---

## 6. Tài Liệu Nội Bộ & Kiến Trúc (`docs/`)

Bên cạnh [Cổng Tài Liệu VitePress](https://mittomao.github.io/Admin-CMS/), toàn bộ tài liệu kỹ thuật nội bộ được lưu trữ trong thư mục `docs/`:

* **Hướng dẫn vận hành chi tiết (Guides):**
  * [Khởi tạo dự án mới (Fresh Install)](docs/guides/fresh-install.md)
  * [Hướng dẫn sử dụng Tab NAVIGATE](docs/guides/navigate-tab.md)
  * [Sao lưu & Phục hồi thảm họa K1 (Backup & Restore)](docs/guides/backup-and-restore.md)
  * [Kiến trúc tách biệt Core & Site](docs/guides/core-and-site.md)
  * [Triển khai hệ thống bằng Docker & Compose](docs/guides/deployment-docker.md)
  * [Thiết lập an ninh môi trường Production](docs/guides/security-hardening.md)
  * [Quy trình Đồng bộ YAML Serialization theo Section](docs/guides/serialization.md)
* **Quy tắc & Kiến trúc hệ thống:**
  * [Quy trình làm việc AI Agent & Workflow](docs/rules/00-workflow.md) · [Tech Stack](docs/rules/02-tech-stack.md) · [Conventions](docs/rules/03-conventions.md) · [Security Rules](docs/rules/05-security.md)
  * [Mô hình Item & Cây phân cấp](docs/data-model/items-and-tree.md)
  * [Danh mục các quyết định kiến trúc (DEC-001 → DEC-059)](docs/decisions/README.md)
  * [Lộ trình & Tiến độ các giai đoạn phát triển](docs/phases/README.md)

---

## 7. Giấy Phép (License)
Dự án Treecraft CMS được phát triển cho mục đích quản trị nội dung cấp doanh nghiệp. Bản quyền &copy; 2026 Treecraft Core Team.
