'use strict';

const fs = require('fs');
const path = require('path');

const PACKAGE_JSON_PATH = path.resolve(__dirname, '../../package.json');

const RISK_META = {
  safe: {
    key: 'safe',
    label: 'An toàn',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
  },
  caution: {
    key: 'caution',
    label: 'Ghi dữ liệu',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  },
  danger: {
    key: 'danger',
    label: 'Cẩn trọng cao',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900',
  },
};

const SCRIPT_CATEGORIES = [
  { id: 'runtime', title: 'Khởi chạy & Build giao diện', icon: 'ti-rocket', color: 'blue', desc: 'Chạy server Node.js và biên dịch Tailwind CSS cho Admin & Public Site.' },
  { id: 'quality', title: 'Kiểm tra chất lượng & Guardrails', icon: 'ti-shield-check', color: 'emerald', desc: 'Lint, format, chạy unit test và các bộ kiểm tra tuân thủ kiến trúc.' },
  { id: 'database', title: 'Cơ sở dữ liệu & Docker MongoDB', icon: 'ti-database', color: 'indigo', desc: 'Bật/tắt Docker MongoDB Replica Set và thao tác sao chép/dọn DB.' },
  { id: 'seed', title: 'Khởi tạo dữ liệu mẫu (Seed & Media)', icon: 'ti-plant-2', color: 'teal', desc: 'Tạo sẵn System Templates, Presentation, trang mẫu và đồng bộ ảnh.' },
  { id: 'serialization', title: 'Đồng bộ YAML Serialization & Cây nội dung', icon: 'ti-file-code', color: 'cyan', desc: 'Xuất/nhập cấu trúc Template, Layout, Rendering, Content dạng YAML và chụp snapshot cây.' },
  { id: 'backup', title: 'Sao lưu & Bảo trì (Backup & Maintenance)', icon: 'ti-archive', color: 'amber', desc: 'Sao lưu mã hóa AES-256, phục hồi DB và bật/tắt chế độ bảo trì 503.' },
  { id: 'upgrade', title: 'Nâng cấp Core CMS (Core Upgrade)', icon: 'ti-refresh-alert', color: 'purple', desc: 'Kiểm tra tương thích, chuẩn bị, xác minh và hoàn tác khi nâng cấp Core.' },
  { id: 'migrate', title: 'Di chuyển dữ liệu (Migrations)', icon: 'ti-arrows-exchange', color: 'orange', desc: 'Các script nâng cấp cấu trúc dữ liệu DB khi lên phiên bản mới.' },
  { id: 'ops', title: 'Vận hành & Bảo mật khác', icon: 'ti-lock-cog', color: 'rose', desc: 'Dọn thùng rác hết hạn, dọn nhật ký audit và quản lý Basic Auth qua CLI.' },
  { id: 'other', title: 'Khác (Chưa phân loại)', icon: 'ti-terminal-2', color: 'slate', desc: 'Các script mới bổ sung trong package.json.' },
];

const SCRIPT_PLAYBOOKS = [
  {
    id: 'fresh-dev',
    title: '1. Khởi tạo máy Dev mới từ đầu',
    desc: 'Bật MongoDB Docker, seed dữ liệu cốt lõi + trang mẫu, build CSS và chạy server dev.',
    badge: 'Khởi đầu',
    commands: [
      'npm run db:up',
      'npm run seed',
      'npm run seed:presentation',
      'npm run seed:sample',
      'npm run build:css',
      'npm run dev',
    ],
  },
  {
    id: 'pre-commit',
    title: '2. Kiểm tra chuẩn trước khi Commit / Push',
    desc: 'Build lại CSS và chạy toàn bộ bộ kiểm tra sạch EJS, cmsUtils.js, ESLint và Jest.',
    badge: 'Trước Commit',
    commands: [
      'npm run build:css',
      'npm run check:cms-helpers',
      'npm run check:ejs-clean',
      'npm run lint',
      'npm test',
    ],
  },
  {
    id: 'prod-maintenance',
    title: '3. Sao lưu & Bảo trì an toàn trên Production',
    desc: 'Bật trang bảo trì 503, tạo bản backup mã hóa, kiểm tra toàn vẹn rồi mở lại website.',
    badge: 'Production',
    commands: [
      'npm run maintenance:on',
      'npm run backup:create',
      'npm run core:verify',
      'npm run maintenance:off',
    ],
  },
  {
    id: 'scaffold-component',
    title: '4. Tạo nhanh Component mới trong 1 lệnh',
    desc: 'Sinh đồng thời Component Template (Section Config + Auto-Icon), Rendering Item, file EJS chuẩn và YAML.',
    badge: 'Developer DX',
    commands: [
      'npm run add:component -- PricingTable',
      'npm run add:component -- SpaService --fields "Title:text,Banner:image,Items:repeater"',
      'npm run check:cms-helpers',
    ],
  },
];

const SCRIPTS_METADATA = {
  // 1. Runtime & Build
  start: {
    category: 'runtime',
    risk: 'safe',
    description: 'Khởi chạy ứng dụng Treecraft CMS ở chế độ chuẩn (Production/Staging) bằng Node.js.',
    whenToUse: 'Dùng trên server Production, Staging hoặc khi chạy qua PM2 / Docker.',
  },
  dev: {
    category: 'runtime',
    risk: 'safe',
    description: 'Khởi chạy ứng dụng ở chế độ phát triển với Nodemon — tự động restart server khi sửa file JS.',
    whenToUse: 'Dùng hàng ngày trên máy local khi lập trình.',
  },
  'build:css': {
    category: 'runtime',
    risk: 'safe',
    description: 'Biên dịch & nén (minify) đồng thời cả CSS của Public Site và Admin CMS.',
    whenToUse: 'Chạy sau khi thêm/sửa class Tailwind trong file EJS hoặc file `src/styles/**`.',
  },
  'build:css:site': {
    category: 'runtime',
    risk: 'safe',
    description: 'Biên dịch & minify riêng file CSS cho Public Site (`public/site/css/tailwind.css`).',
    whenToUse: 'Khi chỉ chỉnh sửa giao diện website công khai.',
  },
  'build:css:admin': {
    category: 'runtime',
    risk: 'safe',
    description: 'Biên dịch & minify riêng file CSS cho giao diện quản trị Admin (`public/css/tailwind-admin.css`).',
    whenToUse: 'Khi chỉ chỉnh sửa giao diện `/admin`.',
  },
  'watch:css:site': {
    category: 'runtime',
    risk: 'safe',
    description: 'Chạy Tailwind ở chế độ theo dõi liên tục (watch) và tự build lại CSS Public Site mỗi khi lưu file.',
    whenToUse: 'Mở ở một tab Terminal riêng khi đang cắt giao diện Public Site.',
  },
  'watch:css:admin': {
    category: 'runtime',
    risk: 'safe',
    description: 'Chạy Tailwind ở chế độ theo dõi liên tục (watch) và tự build lại CSS Admin mỗi khi lưu file.',
    whenToUse: 'Mở ở một tab Terminal riêng khi đang chỉnh sửa UI Admin.',
  },

  // 2. Quality & Guardrails
  lint: {
    category: 'quality',
    risk: 'safe',
    description: 'Kiểm tra chuẩn mã nguồn JavaScript bằng ESLint trong toàn bộ thư mục `src/` và `tests/`.',
    whenToUse: 'Chạy trước khi tạo commit / pull request.',
  },
  'lint:fix': {
    category: 'quality',
    risk: 'caution',
    description: 'Tự động sửa các lỗi cú pháp/format đơn giản theo quy tắc ESLint.',
    whenToUse: 'Khi `npm run lint` báo các lỗi có thể tự động sửa.',
  },
  format: {
    category: 'quality',
    risk: 'caution',
    description: 'Định dạng đồng nhất code (indentation, dấu nháy, xuống dòng) bằng Prettier cho `src/` và `public/`.',
    whenToUse: 'Khi muốn chuẩn hóa style toàn bộ mã nguồn.',
  },
  test: {
    category: 'quality',
    risk: 'safe',
    description: 'Chạy toàn bộ bộ kiểm thử tự động Jest (unit test & integration test trên MongoDB Memory Server).',
    whenToUse: 'Chạy sau mỗi đợt chỉnh sửa logic backend hoặc trước khi release.',
  },
  'check:branding': {
    category: 'quality',
    risk: 'safe',
    description: 'Quét codebase đảm bảo tính nhất quán thương hiệu Treecraft và cấu hình đường dẫn `/root`.',
    whenToUse: 'Chạy khi audit codebase hoặc sau khi đổi tên/thêm tài liệu mới.',
  },
  'check:languages': {
    category: 'quality',
    risk: 'safe',
    description: 'Kiểm tra tính hợp lệ của cấu hình đa ngôn ngữ và các dữ liệu ngôn ngữ trong hệ thống.',
    whenToUse: 'Khi thêm ngôn ngữ mới hoặc kiểm tra lỗi hiển thị đa ngôn ngữ.',
  },
  'check:env': {
    category: 'quality',
    risk: 'safe',
    description: 'Kiểm tra đầy đủ và hợp lệ các biến môi trường bắt buộc trong file `.env` (Mongo URI, Session Secret, Cloudinary...).',
    whenToUse: 'Chạy đầu tiên khi cài đặt môi trường mới hoặc deploy lên server.',
  },
  'check:cms-helpers': {
    category: 'quality',
    risk: 'safe',
    description: 'Kiểm tra 100% file EJS Public Site & Starter chỉ dùng helper `cmsUtils.js` (cấm truy cập thô `fields.xxx`, bắt buộc `await` các hàm async).',
    whenToUse: 'Bắt buộc chạy trước khi commit bất kỳ component EJS Public Site/Submodule nào.',
  },
  'check:ejs-clean': {
    category: 'quality',
    risk: 'safe',
    description: 'Kiểm tra toàn bộ file `.ejs` đảm bảo 0 thẻ `<style>` và 0 thẻ `<script>` thực thi nội tuyến.',
    whenToUse: 'Chạy sau khi tạo hoặc sửa bất kỳ file view `.ejs` nào.',
  },
  doctor: {
    category: 'quality',
    risk: 'safe',
    description: 'Chẩn đoán tổng thể sức khỏe môi trường (Node version, kết nối MongoDB, biến môi trường, quyền thư mục).',
    whenToUse: 'Chạy khi gặp lỗi khởi động hoặc cần kiểm tra nhanh trạng thái máy chủ.',
  },
  'verify:fresh-install': {
    category: 'quality',
    risk: 'safe',
    description: 'Kịch bản kiểm thử luồng cài đặt mới từ đầu (fresh install) để xác nhận quy trình seed & khởi chạy không lỗi.',
    whenToUse: 'Chạy trước khi đóng gói phiên bản phát hành mới.',
  },

  // 3. Database & Docker
  'db:up': {
    category: 'database',
    risk: 'safe',
    description: 'Khởi động container MongoDB Replica Set (`rs0`) ở chế độ nền bằng Docker Compose.',
    whenToUse: 'Chạy khi bắt đầu làm việc trên máy local.',
  },
  'db:down': {
    category: 'database',
    risk: 'caution',
    description: 'Dừng và gỡ container MongoDB Docker (dữ liệu trong volume vẫn được giữ lại).',
    whenToUse: 'Khi kết thúc phiên làm việc và muốn giải phóng RAM.',
  },
  'db:status': {
    category: 'database',
    risk: 'safe',
    description: 'Xem trạng thái hoạt động và cổng đang mở của các container Docker Compose.',
    whenToUse: 'Kiểm tra nhanh xem MongoDB local đã chạy chưa.',
  },
  'db:clean-tmp': {
    category: 'database',
    risk: 'danger',
    description: 'Xóa các cơ sở dữ liệu tạm (`tmp_*`) sinh ra trong quá trình thử nghiệm hoặc kiểm thử.',
    whenToUse: 'Khi cần giải phóng dung lượng MongoDB trên môi trường dev/staging.',
  },
  'db:clone-from-remote': {
    category: 'database',
    risk: 'danger',
    description: 'Sao chép (clone) dữ liệu MongoDB từ môi trường từ xa về máy local để debug dữ liệu thực tế.',
    whenToUse: 'Khi cần kéo dữ liệu Staging/Remote về local (lưu ý ghi đè DB local).',
  },
  'db:init-fingerprint': {
    category: 'database',
    risk: 'caution',
    description: 'Khởi tạo hoặc cập nhật dấu vân tay (fingerprint) định danh môi trường cho cơ sở dữ liệu.',
    whenToUse: 'Chạy một lần khi thiết lập DB mới để chống nhầm lẫn môi trường khi restore/sync.',
  },

  // 4. Seed & Media
  seed: {
    category: 'seed',
    risk: 'caution',
    description: 'Khởi tạo dữ liệu nền cốt lõi (tài khoản Admin mặc định, Roles, 18 System Templates chuẩn hóa, cây `/root`). Idempotent — chạy lại an toàn.',
    whenToUse: 'Bắt buộc chạy trên DB mới hoặc khi cần đồng bộ lại 18 System Templates.',
  },
  'seed:presentation': {
    category: 'seed',
    risk: 'caution',
    description: 'Khởi tạo dữ liệu mẫu cho Master Layout, Placeholders và Renderings cơ bản trong nhánh `/root/layout`.',
    whenToUse: 'Chạy sau `npm run seed` khi dựng website mới.',
  },
  'seed:sample': {
    category: 'seed',
    risk: 'caution',
    description: 'Tạo trang chủ mẫu (Home) và xuất bản sẵn sang Web DB để xem ngay website.',
    whenToUse: 'Dùng trên môi trường dev hoặc demo cho khách hàng.',
  },
  'add:component': {
    category: 'seed',
    risk: 'caution',
    description: 'Scaffold trọn gói 1 Component mới: Component Template (Section "Config" + Auto-Suggest Icon), Rendering Item, file EJS chuẩn cmsUtils.js và tự xuất YAML.',
    whenToUse: 'Chạy mỗi khi cần tạo khối giao diện mới: `npm run add:component -- PricingTable` (hỗ trợ `--fields`, `--empty`, `--section`, `--no-sync`).',
  },
  'media:sync': {
    category: 'seed',
    risk: 'caution',
    description: 'Đồng bộ danh sách ảnh/tệp tin từ Cloudinary về kho Media Library trong MongoDB.',
    whenToUse: 'Khi đã upload ảnh trực tiếp trên bảng điều khiển Cloudinary và muốn CMS nhận diện.',
  },

  // 5. Serialization & Tree
  'serialize:section': {
    category: 'serialization',
    risk: 'safe',
    description: 'CLI tổng quát của hệ thống YAML Serialization theo từng Section (template, layout, rendering, placeholder, content).',
    whenToUse: 'Dùng khi cần truyền lệnh/tham số tùy biến vào CLI Serialization.',
    example: 'npm run serialize:section -- diff template',
  },
  'serialize:diff': {
    category: 'serialization',
    risk: 'safe',
    description: 'So sánh sự khác biệt giữa dữ liệu trong MongoDB và các file YAML trong thư mục `Serialization/`.',
    whenToUse: 'Chạy trước khi Sync hoặc Reserialize để xem trước những mục sẽ thay đổi.',
    example: 'npm run serialize:diff -- template',
  },
  'serialize:reserialize': {
    category: 'serialization',
    risk: 'caution',
    description: 'Xuất (ghi đè) dữ liệu từ MongoDB ra các file YAML trong thư mục `Serialization/` để commit lên Git.',
    whenToUse: 'Chạy sau khi thiết kế/sửa Template, Layout, Rendering trên máy dev.',
    example: 'npm run serialize:reserialize -- template',
  },
  'serialize:sync': {
    category: 'serialization',
    risk: 'caution',
    description: 'Đồng bộ dữ liệu từ các file YAML trong `Serialization/` vào MongoDB theo thứ tự phụ thuộc chuẩn.',
    whenToUse: 'Chạy sau khi `git pull` code mới có thay đổi Template/Layout/Rendering.',
    example: 'npm run serialize:sync -- template',
  },
  'serialize:migrate-layout': {
    category: 'serialization',
    risk: 'caution',
    description: 'Chuyển đổi cấu trúc thư mục Serialization cũ sang bố cục rút gọn chuẩn (DEC-054).',
    whenToUse: 'Chỉ chạy 1 lần khi nâng cấp dự án cũ dùng cấu trúc thư mục YAML phiên bản trước.',
  },
  'tree:snapshot': {
    category: 'serialization',
    risk: 'safe',
    description: 'Chụp ảnh toàn bộ cấu trúc cây Content/Template hiện tại ra file JSON để làm mốc đối chiếu.',
    whenToUse: 'Chạy trước khi thực hiện migration hoặc tái cấu trúc lớn.',
  },
  'tree:compare': {
    category: 'serialization',
    risk: 'safe',
    description: 'So sánh cấu trúc cây hiện tại với bản snapshot đã chụp trước đó để phát hiện sai lệch.',
    whenToUse: 'Chạy sau khi migration/sync để kiểm chứng không bị mất node.',
  },

  // 6. Backup & Maintenance
  'backup:create': {
    category: 'backup',
    risk: 'safe',
    description: 'Tạo gói sao lưu toàn bộ MongoDB (Master + Web) có nén và mã hóa AES-256.',
    whenToUse: 'Chạy định kỳ hoặc bắt buộc chạy trước khi nâng cấp/restore.',
  },
  'backup:list': {
    category: 'backup',
    risk: 'safe',
    description: 'Liệt kê tất cả các bản sao lưu hiện có kèm thời gian, kích thước và mã kiểm tra.',
    whenToUse: 'Xem danh sách file backup để chọn bản cần verify hoặc restore.',
  },
  'backup:verify': {
    category: 'backup',
    risk: 'safe',
    description: 'Kiểm tra tính toàn vẹn chữ ký SHA-256 và khả năng giải mã của một gói backup.',
    whenToUse: 'Chạy để chắc chắn file backup không bị hỏng trước khi dùng.',
    example: 'npm run backup:verify -- <backup-filename>',
  },
  'backup:restore': {
    category: 'backup',
    risk: 'danger',
    description: 'Phục hồi toàn bộ cơ sở dữ liệu từ một gói backup mã hóa (ghi đè dữ liệu hiện tại).',
    whenToUse: 'Dùng khi gặp sự cố dữ liệu hoặc khôi phục bản lưu cũ (nên bật `maintenance:on` trước).',
    example: 'npm run backup:restore -- <backup-filename>',
  },
  'backup:prune': {
    category: 'backup',
    risk: 'danger',
    description: 'Dọn dẹp, xóa bớt các file backup quá cũ theo chính sách lưu trữ để tiết kiệm ổ đĩa.',
    whenToUse: 'Chạy định kỳ theo cron hoặc khi ổ cứng chứa backup đầy.',
  },
  'maintenance:on': {
    category: 'backup',
    risk: 'caution',
    description: 'Bật chế độ bảo trì — khách truy cập Public Site sẽ thấy trang 503 chuyên nghiệp (Admin vẫn vào được).',
    whenToUse: 'Bật ngay trước khi thực hiện nâng cấp DB hoặc restore backup trên Production.',
  },
  'maintenance:off': {
    category: 'backup',
    risk: 'caution',
    description: 'Tắt chế độ bảo trì và mở lại website công khai hoạt động bình thường.',
    whenToUse: 'Chạy sau khi hoàn tất bảo trì và kiểm tra website ổn định.',
  },
  'maintenance:status': {
    category: 'backup',
    risk: 'safe',
    description: 'Kiểm tra nhanh website hiện đang ở trạng thái hoạt động bình thường hay đang bật bảo trì.',
    whenToUse: 'Kiểm tra trạng thái trước/sau khi thao tác bảo trì.',
  },

  // 7. Core Upgrade
  'core:check': {
    category: 'upgrade',
    risk: 'safe',
    description: 'Kiểm tra phiên bản Core API hiện tại và các yêu cầu tương thích trước khi nâng cấp Core CMS.',
    whenToUse: 'Bước 1 trong quy trình nâng cấp Core CMS cho dự án Submodule.',
  },
  'core:prepare': {
    category: 'upgrade',
    risk: 'caution',
    description: 'Chuẩn bị môi trường, chụp snapshot an toàn và kiểm tra điều kiện trước khi áp dụng bản Core mới.',
    whenToUse: 'Bước 2 ngay trước khi pull bản Core mới.',
  },
  'core:verify': {
    category: 'upgrade',
    risk: 'safe',
    description: 'Xác minh hệ thống sau khi nâng cấp Core (DB, routes, templates, view helpers).',
    whenToUse: 'Bước 3 ngay sau khi hoàn tất nâng cấp Core.',
  },
  'core:rollback': {
    category: 'upgrade',
    risk: 'danger',
    description: 'Hoàn tác trạng thái về mốc chuẩn bị trước đó nếu quá trình nâng cấp Core gặp sự cố.',
    whenToUse: 'Chỉ dùng khi `core:verify` phát hiện lỗi nghiêm trọng cần quay lui.',
  },

  // 8. Migrations
  migrate: {
    category: 'migrate',
    risk: 'caution',
    description: 'Chuyển đổi cấu trúc Item cũ sang mô hình hỗ trợ đa phiên bản (versions) và đa ngôn ngữ (languages).',
    whenToUse: 'Chỉ chạy 1 lần khi nâng cấp từ dữ liệu phiên bản cũ chưa có mảng `languages.versions`.',
  },
  'migrate:field-ids': {
    category: 'migrate',
    risk: 'caution',
    description: 'Chuẩn hóa và gán định danh `fieldId` cố định cho các trường trong Template để đổi tên không mất dữ liệu.',
    whenToUse: 'Chạy khi nâng cấp Template cũ chưa có `fieldId`.',
  },
  'migrate:languages': {
    category: 'migrate',
    risk: 'caution',
    description: 'Đồng bộ các ngôn ngữ từ collection cũ sang cây Item chuẩn dưới `/root/system/Languages`.',
    whenToUse: 'Chạy khi nâng cấp hệ thống đa ngôn ngữ từ phiên bản cũ.',
  },
  'migrate:phase-09': {
    category: 'migrate',
    risk: 'caution',
    description: 'Bổ sung các trường metadata cho cơ chế Thùng rác (Recycle Bin) vào dữ liệu hiện có.',
    whenToUse: 'Chỉ chạy 1 lần khi nâng cấp DB từ trước GĐ 9.',
  },
  'migrate:phase-11': {
    category: 'migrate',
    risk: 'caution',
    description: 'Cập nhật danh sách ứng dụng Launchpad mặc định cho GĐ 11 (Serialization, Backup, Control Panel...).',
    whenToUse: 'Chạy khi cần cập nhật danh sách ứng dụng Launchpad trong DB cũ.',
  },

  // 9. Ops & Security
  'recyclebin:purge-expired': {
    category: 'ops',
    risk: 'danger',
    description: 'Xóa vĩnh viễn các mục đã nằm trong Thùng rác quá số ngày lưu trữ quy định.',
    whenToUse: 'Chạy định kỳ (cron) hoặc dọn dẹp dữ liệu rác lâu ngày.',
  },
  'audit:prune': {
    category: 'ops',
    risk: 'danger',
    description: 'Xóa bớt các bản ghi nhật ký kiểm toán (Audit Log) quá hạn lưu trữ để giữ DB nhẹ và nhanh.',
    whenToUse: 'Chạy định kỳ (cron hàng tuần/tháng) trên Production.',
  },
  'basicauth:disable': {
    category: 'ops',
    risk: 'caution',
    description: 'Tắt khẩn cấp lớp khóa HTTP Basic Authentication của Public Site qua dòng lệnh.',
    whenToUse: 'Dùng khi quên mật khẩu Basic Auth hoặc cần mở khóa nhanh từ SSH.',
  },
  'basicauth:add-user': {
    category: 'ops',
    risk: 'caution',
    description: 'Thêm nhanh một tài khoản truy cập HTTP Basic Authentication cho Public Site (thường dùng cho Staging).',
    whenToUse: 'Khi muốn cấp tài khoản xem bản Staging cho khách hàng qua CLI.',
    example: 'npm run basicauth:add-user -- <username> <password>',
  },
};

function buildScriptsGuideData() {
  let pkgScripts = {};
  try {
    const raw = fs.readFileSync(PACKAGE_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    pkgScripts = parsed.scripts || {};
  } catch {
    pkgScripts = {};
  }

  const categoryMap = new Map();
  for (const cat of SCRIPT_CATEGORIES) {
    categoryMap.set(cat.id, { ...cat, scripts: [] });
  }

  const entries = Object.entries(pkgScripts);
  const counts = { total: entries.length, safe: 0, caution: 0, danger: 0 };

  for (const [name, command] of entries) {
    const meta = SCRIPTS_METADATA[name] || {
      category: 'other',
      risk: 'caution',
      description: 'Script tùy chỉnh trong package.json (chưa có mô tả chi tiết trong catalog).',
      whenToUse: 'Xem câu lệnh gốc bên dưới trước khi chạy.',
    };
    const riskKey = RISK_META[meta.risk] ? meta.risk : 'caution';
    counts[riskKey] = (counts[riskKey] || 0) + 1;

    const bucket = categoryMap.get(meta.category) || categoryMap.get('other');
    bucket.scripts.push({
      name,
      runCmd: `npm run ${name}`,
      rawCommand: command,
      description: meta.description,
      whenToUse: meta.whenToUse || '',
      example: meta.example || '',
      risk: RISK_META[riskKey],
      categoryId: bucket.id,
      categoryTitle: bucket.title,
    });
  }

  const categories = Array.from(categoryMap.values()).filter((c) => c.scripts.length > 0);
  return {
    categories,
    playbooks: SCRIPT_PLAYBOOKS,
    counts,
    riskMeta: RISK_META,
  };
}

module.exports = {
  SCRIPT_CATEGORIES,
  SCRIPT_PLAYBOOKS,
  SCRIPTS_METADATA,
  RISK_META,
  buildScriptsGuideData,
};
