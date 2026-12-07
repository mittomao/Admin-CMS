'use strict';

/**
 * Curated Built-in Sample Scripts for Treecraft Script IDE (SPE-inspired)
 */

const SCRIPT_SAMPLES = [
  {
    id: 'sample-seo-audit',
    name: 'Kiểm tra SEO thiếu MetaDescription',
    category: 'SEO Audit',
    description: 'Quét toàn bộ trang dưới /root/content để tìm các trang chưa điền PageTitle hoặc MetaDescription.',
    code: `// Quét toàn bộ trang dưới /root/content để kiểm tra SEO (vi)
const items = await cms.getChildren('/root/content', { recursive: true, limit: 200 });
const report = [];

for (const it of items) {
  if (it.templateName === 'Folder') continue;
  const title = it.fields.PageTitle || '';
  const desc = it.fields.MetaDescription || '';
  if (!title || !desc) {
    report.push({
      Name: it.displayName || it.name,
      Path: it.path,
      Template: it.templateName,
      PageTitle: title ? 'OK' : 'Thiếu',
      MetaDescription: desc ? 'OK' : 'Thiếu',
    });
  }
}

cms.log(\`Đã quét \${items.length} mục. Phát hiện \${report.length} trang cần bổ sung SEO.\`);
cms.table(report, 'Báo cáo trang thiếu SEO');
`,
  },
  {
    id: 'sample-media-alt',
    name: 'Tìm ảnh Media chưa có Alt Text',
    category: 'Media Audit',
    description: 'Liệt kê các tệp ảnh dưới /root/media library chưa có văn bản thay thế (altText) để tối ưu SEO & Accessibility.',
    code: `// Tìm các ảnh trong Media Library thiếu altText
const mediaItems = await cms.getChildren('/root/media library', { recursive: true, limit: 300 });
const missingAlt = [];

for (const m of mediaItems) {
  if (m.templateName === 'Media Folder' || m.templateName === 'Folder') continue;
  const alt = m.sharedFields.altText || m.fields.altText || '';
  if (!alt.trim()) {
    missingAlt.push({
      Name: m.displayName || m.name,
      Path: m.path,
      Format: m.sharedFields.format || m.sharedFields.extension || '-',
      URL: m.sharedFields.secureUrl || '-',
    });
  }
}

cms.log(\`Tổng ảnh kiểm tra: \${mediaItems.length} | Thiếu Alt Text: \${missingAlt.length}\`);
cms.table(missingAlt, 'Ảnh thiếu Alt Text');
`,
  },
  {
    id: 'sample-template-stats',
    name: 'Thống kê số lượng Item theo Template',
    category: 'Reporting',
    description: 'Đếm số lượng nội dung đang sử dụng từng Template dưới /root/content.',
    code: `// Thống kê phân bổ Template dưới /root/content
const items = await cms.getChildren('/root/content', { recursive: true, limit: 500 });
const counts = {};

for (const it of items) {
  const tpl = it.templateName || '(Không xác định)';
  counts[tpl] = (counts[tpl] || 0) + 1;
}

const rows = Object.entries(counts)
  .sort((a, b) => b[1] - a[1])
  .map(([Template, Count]) => ({ Template, Count }));

cms.log(\`Tổng cộng \${items.length} mục thuộc \${rows.length} Template.\`);
cms.table(rows, 'Thống kê Template');
`,
  },
  {
    id: 'sample-unpublished',
    name: 'Liệt kê trang chưa Publish sang Web',
    category: 'Publishing',
    description: 'Đối chiếu Master và Web để tìm các trang dưới /root/content chưa có trên Web DB.',
    code: `// Tìm các trang dưới /root/content chưa xuất bản sang kho Web
const items = await cms.getChildren('/root/content', { recursive: true, limit: 300 });
const unpublished = [];

for (const it of items) {
  const status = await cms.getPublishStatus(it.id);
  if (status !== 'PUBLISHED') {
    unpublished.push({
      Name: it.displayName || it.name,
      Path: it.path,
      Template: it.templateName,
      Status: status,
    });
  }
}

cms.log(\`Tìm thấy \${unpublished.length} mục chưa xuất bản hoặc có thay đổi mới.\`);
cms.table(unpublished, 'Danh sách chưa đồng bộ Web');
`,
  },
  {
    id: 'sample-bulk-update',
    name: 'Cập nhật trường dữ liệu hàng loạt (Dry-Run)',
    category: 'Bulk Update',
    description: 'Ví dụ tìm và cập nhật một trường dữ liệu cho nhiều mục dưới /root/content (bật Dry-Run để xem trước an toàn).',
    code: `// Ví dụ cập nhật MetaDescription mặc định cho các trang chưa có
// Mẹo: Chạy ở chế độ Dry-Run trước để kiểm tra danh sách sẽ bị thay đổi!
const items = await cms.findItems({ pathPrefix: '/root/content', limit: 100 });
const changed = [];

for (const it of items) {
  if (it.templateName === 'Folder') continue;
  if (!it.fields.MetaDescription) {
    const newDesc = \`\${it.displayName || it.name} — Treecraft CMS\`;
    await cms.updateField(it.id, 'MetaDescription', newDesc, { lang: 'vi' });
    changed.push({
      Name: it.displayName || it.name,
      Path: it.path,
      NewMetaDescription: newDesc,
    });
  }
}

cms.log(\`Hoàn tất: \${changed.length} trang được xử lý.\`);
cms.table(changed, 'Kết quả cập nhật MetaDescription');
`,
  },
  {
    id: 'sample-public-urls',
    name: 'Xuất danh sách URL công khai (Sitemap Check)',
    category: 'SEO Audit',
    description: 'Liệt kê toàn bộ đường dẫn URL công khai của các trang dưới /root/content để kiểm tra hoặc xuất CSV.',
    code: `// Xuất bảng toàn bộ URL công khai dưới /root/content
const items = await cms.getChildren('/root/content', { recursive: true, limit: 300 });
const rows = items
  .filter((it) => it.templateName !== 'Folder')
  .map((it) => {
    const rel = it.path.replace(/^\\/root\\/content\\/home/i, '').replace(/^\\/root\\/content/i, '') || '/';
    return {
      DisplayName: it.displayName || it.name,
      PublicURL: rel,
      Template: it.templateName,
      UpdatedAt: it.updatedAt || '-',
    };
  });

cms.log(\`Tổng số trang công khai: \${rows.length}\`);
cms.table(rows, 'Danh sách Public URLs');
`,
  },
];

const SDK_SNIPPETS = [
  { label: 'getItem(path)', code: `const item = await cms.getItem('/root/content/home');\ncms.log(item);\n` },
  { label: 'getChildren(path)', code: `const list = await cms.getChildren('/root/content', { recursive: true, limit: 100 });\ncms.log('Count:', list.length);\n` },
  { label: 'findItems({...})', code: `const found = await cms.findItems({ pathPrefix: '/root/content', template: 'Home', limit: 50 });\ncms.table(found);\n` },
  { label: 'updateField(...)', code: `await cms.updateField('/root/content/home', 'MetaDescription', 'Mô tả mới', { lang: 'vi' });\n` },
  { label: 'publishItem(...)', code: `await cms.publishItem('/root/content/home', { subitems: false, languages: ['vi', 'en'] });\n` },
  { label: 'cms.table(rows)', code: `cms.table([{ Name: 'Home', Path: '/root/content/home' }], 'Kết quả');\n` },
];

module.exports = {
  SCRIPT_SAMPLES,
  SDK_SNIPPETS,
};
