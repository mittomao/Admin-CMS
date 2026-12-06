'use strict';

/**
 * Interactive Developer Field Guide Catalog (33 Normalized Custom Fields - 7 Categories)
 * Uses canonical cmsUtils.js helpers: GetString, GetInt, GetFloat, GetBool, GetDate,
 * GetImage, GetGallery, GetLink, GetList, GetJson, GetRepeater, await GetMultipleList.
 */

const CATEGORY_META = [
  { key: 'Text', label: 'Văn bản (Text)', description: 'Tiêu đề, đoạn văn, bài viết HTML, Markdown và đường dẫn URL.' },
  { key: 'Numeric', label: 'Số & Định lượng (Numeric)', description: 'Số nguyên/thập phân, tiền tệ, phần trăm và thanh trượt.' },
  { key: 'DateTime', label: 'Ngày & Giờ (DateTime)', description: 'Ngày, giờ, thời điểm đầy đủ và khoảng thời gian.' },
  { key: 'Selection', label: 'Lựa chọn & Công tắc (Selection)', description: 'Bật/tắt, chọn một, chọn nhiều và nhập thẻ từ khóa.' },
  { key: 'Media', label: 'Đa phương tiện (Media)', description: 'Ảnh đơn, bộ sưu tập ảnh, tệp đính kèm và nhúng video.' },
  { key: 'Relationship', label: 'Liên kết & Quan hệ (Relationship)', description: 'Tham chiếu Item/Thư mục nguồn, chọn nhiều Item và liên kết ngoài.' },
  { key: 'Layout & Advanced', label: 'Giao diện, Bố cục & Nâng cao', description: 'Màu sắc, biểu tượng, danh sách lặp Repeater, tọa độ bản đồ và JSON.' },
];

const FIELDS_GUIDE_CATALOG = [
  // ===================== 1. TEXT (5) =====================
  {
    type: 'Single-Line Text',
    fieldName: 'demoSingleLine',
    category: 'Text',
    icon: 'ti ti-input-text',
    storageType: 'String',
    helperName: "GetString('demoSingleLine')",
    summary: 'Chuỗi văn bản ngắn 1 dòng (tiêu đề, slogan, tên tác giả, nhãn nút bấm).',
    setupSteps: [
      'Trong Template Manager → Chọn Field Type: Single-Line Text.',
      'Đặt Field Name dạng camelCase (ví dụ: heroTitle) và bật Required nếu bắt buộc.',
      'Có thể nhập Default Value hoặc Standard Value để tự điền khi tạo trang mới.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const title = GetString('demoSingleLine', 'Tiêu đề mặc định'); %>
<h2 class="text-xl font-bold"><%= title %></h2>`,
    notes: 'GetString() hỗ trợ truyền mảng tên field dự phòng: GetString(["PageTitle", "HeroTitle"], "Mặc định"). Luôn dùng <%= ... %> để tự escape HTML.',
  },
  {
    type: 'Multi-Line Text',
    fieldName: 'demoMultiLine',
    category: 'Text',
    icon: 'ti ti-align-left',
    storageType: 'String',
    helperName: "GetString('demoMultiLine')",
    summary: 'Đoạn văn bản nhiều dòng thuần text (mô tả ngắn, sapo, Meta Description).',
    setupSteps: [
      'Chọn Field Type: Multi-Line Text.',
      'Dùng cho các đoạn mô tả không cần định dạng HTML phức tạp.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const summary = GetString('demoMultiLine'); %>
<% if (summary) { %>
  <p class="whitespace-pre-line text-slate-600"><%= summary %></p>
<% } %>`,
    notes: 'Thêm class whitespace-pre-line để giữ nguyên các dấu xuống dòng mà biên tập viên đã nhập.',
  },
  {
    type: 'Rich Text',
    fieldName: 'demoRichText',
    category: 'Text',
    icon: 'ti ti-typography',
    storageType: 'String (Sanitized HTML)',
    helperName: "await GetRichText('demoRichText')",
    summary: 'Trình soạn thảo WYSIWYG (TinyMCE) hỗ trợ định dạng bài viết, bảng biểu, chèn ảnh và link nội bộ.',
    setupSteps: [
      'Chọn Field Type: Rich Text.',
      'Biên tập viên có thể chèn ảnh từ Media Library trực tiếp trong khung soạn thảo.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const htmlBody = await GetRichText('demoRichText'); %>
<% if (htmlBody) { %>
  <div class="prose max-w-none"><%- htmlBody %></div>
<% } %>`,
    notes: 'GetRichText() là hàm bất đồng bộ (async), PHẢI có await ở top-level EJS để xuất HTML sạch và tự động phân giải đường dẫn ảnh/link nội bộ.',
  },
  {
    type: 'Markdown',
    fieldName: 'demoMarkdown',
    category: 'Text',
    icon: 'ti ti-markdown',
    storageType: 'String (Markdown)',
    helperName: "GetString('demoMarkdown')",
    summary: 'Văn bản định dạng Markdown phù hợp cho tài liệu kỹ thuật, changelog hoặc ghi chú developer.',
    setupSteps: [
      'Chọn Field Type: Markdown.',
      'Biên tập viên nhập cú pháp Markdown (# Heading, **bold**, - list, ```code```).',
    ],
    sourceExample: '',
    ejsSnippet: `<% const md = GetString('demoMarkdown'); %>
<pre class="whitespace-pre-wrap text-sm bg-slate-50 p-3 rounded-lg"><%= md %></pre>`,
    notes: 'Dữ liệu lưu dạng chuỗi Markdown gốc. Nếu chuyển sang HTML trên site, hãy lọc qua sanitize-html.',
  },
  {
    type: 'Slug',
    fieldName: 'demoSlug',
    category: 'Text',
    icon: 'ti ti-link',
    storageType: 'String (URL-safe)',
    helperName: "GetString('demoSlug')",
    summary: 'Đường dẫn thân thiện SEO (chỉ gồm chữ thường không dấu, số và dấu gạch ngang).',
    setupSteps: [
      'Chọn Field Type: Slug.',
      'Hệ thống tự chuẩn hóa bỏ dấu tiếng Việt, chuyển chữ thường và thay khoảng trắng bằng "-".',
    ],
    sourceExample: '',
    ejsSnippet: `<% const slug = GetString('demoSlug'); %>
<a href="/<%= slug %>">/<%= slug %></a>`,
    notes: 'Thích hợp dùng cho đường dẫn bài viết, mã định danh URL hoặc anchor section (#slug).',
  },

  // ===================== 2. NUMERIC (4) =====================
  {
    type: 'Number',
    fieldName: 'demoNumber',
    category: 'Numeric',
    icon: 'ti ti-numbers',
    storageType: 'Number',
    helperName: "GetInt('demoNumber', 0)",
    summary: 'Giá trị số nguyên hoặc số thập phân (số thứ tự, số lượng, năm thành lập).',
    setupSteps: [
      'Chọn Field Type: Number.',
      'Có thể cấu hình min/max trong Validation nếu cần giới hạn khoảng giá trị.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const qty = GetInt('demoNumber', 0); %>
<!-- Dùng GetFloat('demoNumber', 0) nếu cần số thập phân -->
<span class="font-mono font-bold"><%= qty.toLocaleString('vi-VN') %></span>`,
    notes: 'GetInt() / GetFloat() / GetNumber() tự động ép kiểu an toàn, bỏ dấu phẩy ngăn cách và trả về fallback nếu rỗng.',
  },
  {
    type: 'Currency',
    fieldName: 'demoCurrency',
    category: 'Numeric',
    icon: 'ti ti-currency-dollar',
    storageType: 'Number',
    helperName: "GetFloat('demoCurrency', 0)",
    summary: 'Giá tiền sản phẩm/dịch vụ với định dạng tiền tệ.',
    setupSteps: [
      'Chọn Field Type: Currency.',
      'Nhập số tiền thuần (ví dụ 15900000), hệ thống lưu dạng Number để dễ tính toán/lọc giá.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const price = GetFloat('demoCurrency', 0); %>
<span class="font-bold text-red-600">
  <%= new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price) %>
</span>`,
    notes: 'Dùng GetFloat() kết hợp Intl.NumberFormat để định dạng linh hoạt theo VND, USD, EUR...',
  },
  {
    type: 'Percentage',
    fieldName: 'demoPercentage',
    category: 'Numeric',
    icon: 'ti ti-percentage',
    storageType: 'Number (0 - 100)',
    helperName: "GetFloat('demoPercentage', 0)",
    summary: 'Tỷ lệ phần trăm (mức giảm giá, tiến độ hoàn thành, tỷ trọng).',
    setupSteps: [
      'Chọn Field Type: Percentage.',
      'Giá trị mặc định nằm trong khoảng 0 đến 100.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const pct = Math.min(100, Math.max(0, GetFloat('demoPercentage', 0))); %>
<div class="w-full bg-slate-200 rounded-full h-2.5">
  <div class="bg-emerald-600 h-2.5 rounded-full" style="width: <%= pct %>%"></div>
</div>
<span class="text-xs font-mono"><%= pct %>%</span>`,
    notes: 'Nên kẹp giá trị trong đoạn [0, 100] trước khi gán vào thuộc tính style width.',
  },
  {
    type: 'Range Slider',
    fieldName: 'demoRangeSlider',
    category: 'Numeric',
    icon: 'ti ti-adjustments-horizontal',
    storageType: 'Number',
    helperName: "GetInt('demoRangeSlider', 50)",
    summary: 'Thanh kéo chọn giá trị số trực quan (độ mờ overlay, mức độ ưu tiên, điểm đánh giá).',
    setupSteps: [
      'Chọn Field Type: Range Slider.',
      'Cấu hình min, max, step trong config của field (mặc định 0 → 100, bước 1).',
    ],
    sourceExample: '',
    ejsSnippet: `<% const level = GetInt('demoRangeSlider', 50); %>
<span>Mức độ: <strong><%= level %></strong> / 100</span>`,
    notes: 'Phù hợp cho cấu hình hiển thị trực quan như độ đậm nền phủ banner (opacity).',
  },

  // ===================== 3. DATETIME (4) =====================
  {
    type: 'Date',
    fieldName: 'demoDate',
    category: 'DateTime',
    icon: 'ti ti-calendar',
    storageType: 'String (YYYY-MM-DD)',
    helperName: "GetDate('demoDate')",
    summary: 'Chọn ngày dương lịch (ngày đăng bài, ngày diễn ra sự kiện).',
    setupSteps: [
      'Chọn Field Type: Date.',
      'Giá trị lưu chuẩn ISO YYYY-MM-DD.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const dateObj = GetDate('demoDate'); %>
<% if (dateObj) { %>
  <time datetime="<%= dateObj.toISOString() %>"><%= dateObj.toLocaleDateString('vi-VN') %></time>
<% } %>`,
    notes: 'GetDate() trả về đối tượng Date hợp lệ hoặc null (không bao giờ trả về Invalid Date).',
  },
  {
    type: 'Time',
    fieldName: 'demoTime',
    category: 'DateTime',
    icon: 'ti ti-clock',
    storageType: 'String (HH:mm)',
    helperName: "GetString('demoTime', '08:00')",
    summary: 'Chọn giờ trong ngày (giờ mở cửa, khung giờ hội thảo).',
    setupSteps: [
      'Chọn Field Type: Time.',
      'Giá trị lưu dạng chuỗi 24h "HH:mm" (ví dụ "09:30").',
    ],
    sourceExample: '',
    ejsSnippet: `<% const openTime = GetString('demoTime', '08:00'); %>
<span class="font-mono"><%= openTime %></span>`,
    notes: 'Dùng GetString() để hiển thị trực tiếp chuỗi HH:mm mà không bị lệch múi giờ.',
  },
  {
    type: 'Date Time',
    fieldName: 'demoDateTime',
    category: 'DateTime',
    icon: 'ti ti-calendar-time',
    storageType: 'String (ISO DateTime)',
    helperName: "GetDate('demoDateTime')",
    summary: 'Chọn đầy đủ ngày và giờ (thời điểm đếm ngược Flash Sale, lịch livestream).',
    setupSteps: [
      'Chọn Field Type: Date Time.',
      'Giá trị lưu chuẩn ISO "YYYY-MM-DDTHH:mm".',
    ],
    sourceExample: '',
    ejsSnippet: `<% const dt = GetDate('demoDateTime'); %>
<% if (dt) { %>
  <time datetime="<%= dt.toISOString() %>"><%= dt.toLocaleString('vi-VN') %></time>
<% } %>`,
    notes: 'GetDate() parse sẵn sang Date object để dễ định dạng hoặc truyền vào JS countdown.',
  },
  {
    type: 'Date Range',
    fieldName: 'demoDateRange',
    category: 'DateTime',
    icon: 'ti ti-calendar-event',
    storageType: 'Object ({ start, end })',
    helperName: "GetJson('demoDateRange', {})",
    summary: 'Chọn khoảng thời gian bắt đầu – kết thúc (thời gian khuyến mãi, khóa học).',
    setupSteps: [
      'Chọn Field Type: Date Range.',
      'Hệ thống tự validate ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const range = GetJson('demoDateRange', {}); %>
<% if (range.start || range.end) { %>
  <span>Từ <strong><%= range.start || '...' %></strong> đến <strong><%= range.end || '...' %></strong></span>
<% } %>`,
    notes: 'GetJson() tự parse nếu dữ liệu là chuỗi JSON và luôn trả về {} an toàn khi chưa có dữ liệu.',
  },

  // ===================== 4. SELECTION (6) =====================
  {
    type: 'Checkbox',
    fieldName: 'demoCheckbox',
    category: 'Selection',
    icon: 'ti ti-square-check',
    storageType: 'Boolean',
    helperName: "GetBool('demoCheckbox', false)",
    summary: 'Hộp kiểm đúng/sai cơ bản (đánh dấu bài viết nổi bật, hiển thị trên trang chủ).',
    setupSteps: [
      'Chọn Field Type: Checkbox.',
      'Có thể đặt Default Value là true hoặc false.',
    ],
    sourceExample: '',
    ejsSnippet: `<% if (GetBool('demoCheckbox', false)) { %>
  <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">Nổi bật</span>
<% } %>`,
    notes: 'GetBool() nhận diện chuẩn cả boolean (true/false), số (1/0) và chuỗi ("true", "yes", "on").',
  },
  {
    type: 'Toggle Switch',
    fieldName: 'demoToggle',
    category: 'Selection',
    icon: 'ti ti-toggle-right',
    storageType: 'Boolean',
    helperName: "GetBool('demoToggle', false)",
    summary: 'Công tắc gạt Bật/Tắt trực quan (bật banner thông báo, bật chế độ dark hero).',
    setupSteps: [
      'Chọn Field Type: Toggle Switch.',
      'Trải nghiệm UI dạng nút gạt hiện đại, phù hợp cho các tùy chọn Bật/Tắt tính năng.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const isActive = GetBool('demoToggle', false); %>
<span class="<%= isActive ? 'text-emerald-600' : 'text-slate-400' %>">
  <%= isActive ? 'Đang bật' : 'Đang tắt' %>
</span>`,
    notes: 'Dùng GetBool() giống Checkbox để kiểm tra cờ bật/tắt.',
  },
  {
    type: 'Droplist',
    fieldName: 'demoDroplist',
    category: 'Selection',
    icon: 'ti ti-select',
    storageType: 'String',
    helperName: "GetString('demoDroplist', 'left')",
    summary: 'Danh sách thả xuống chọn 1 giá trị cố định (kiểu bố cục, danh mục tĩnh, kích thước).',
    setupSteps: [
      'Chọn Field Type: Droplist.',
      'Tại ô Options Source, nhập mỗi lựa chọn trên 1 dòng.',
    ],
    sourceExample: 'left\ncenter\nright',
    ejsSnippet: `<% const align = GetString('demoDroplist', 'left'); %>
<div class="text-<%= align %>">Nội dung căn lề: <%= align %></div>`,
    notes: 'Tách từng lựa chọn bằng dấu xuống dòng trong mục Options Source của Template Manager.',
  },
  {
    type: 'Radio Group',
    fieldName: 'demoRadioGroup',
    category: 'Selection',
    icon: 'ti ti-circle-dot',
    storageType: 'String',
    helperName: "GetString('demoRadioGroup')",
    summary: 'Nhóm nút Radio chọn duy nhất 1 phương án khi số lựa chọn ít (2–5 lựa chọn).',
    setupSteps: [
      'Chọn Field Type: Radio Group.',
      'Nhập danh sách lựa chọn vào Options Source (mỗi lựa chọn 1 dòng).',
    ],
    sourceExample: 'Light Theme\nDark Theme\nBrand Red',
    ejsSnippet: `<% const theme = GetString('demoRadioGroup', 'Light Theme'); %>
<span class="px-2.5 py-1 rounded bg-slate-100 text-xs font-semibold"><%= theme %></span>`,
    notes: 'Giúp biên tập viên nhìn thấy ngay tất cả lựa chọn mà không cần bấm mở dropdown.',
  },
  {
    type: 'Checkbox List',
    fieldName: 'demoCheckboxList',
    category: 'Selection',
    icon: 'ti ti-checkbox',
    storageType: 'Array<String>',
    helperName: "GetList('demoCheckboxList')",
    summary: 'Chọn nhiều tùy chọn cố định cùng lúc (tiện ích phòng, tính năng hỗ trợ, nền tảng).',
    setupSteps: [
      'Chọn Field Type: Checkbox List.',
      'Nhập danh sách tùy chọn vào Options Source (mỗi dòng 1 mục).',
    ],
    sourceExample: 'SEO Friendly\nSSR Fast\nMulti-Language\nDark Mode',
    ejsSnippet: `<% const features = GetList('demoCheckboxList'); %>
<ul class="flex flex-wrap gap-2">
  <% features.forEach(ft => { %>
    <li class="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium"><%= ft %></li>
  <% }) %>
</ul>`,
    notes: 'GetList() luôn trả về Array<String> sạch (tự parse cả Array, JSON string lẫn chuỗi cách dấu phẩy).',
  },
  {
    type: 'Tag Input',
    fieldName: 'demoTagInput',
    category: 'Selection',
    icon: 'ti ti-tags',
    storageType: 'Array<String>',
    helperName: "GetList('demoTagInput')",
    summary: 'Nhập tự do nhiều thẻ từ khóa (tags bài viết, từ khóa SEO, kỹ năng).',
    setupSteps: [
      'Chọn Field Type: Tag Input.',
      'Biên tập viên gõ từ khóa rồi nhấn Enter hoặc dấu phẩy để thêm thẻ.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const tags = GetList('demoTagInput'); %>
<div class="flex flex-wrap gap-1.5">
  <% tags.forEach(tag => { %>
    <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">#<%= tag %></span>
  <% }) %>
</div>`,
    notes: 'Khác với Checkbox List (danh sách cố định), Tag Input cho phép biên tập viên tự tạo thẻ mới.',
  },

  // ===================== 5. MEDIA (4) =====================
  {
    type: 'Image',
    fieldName: 'demoImage',
    category: 'Media',
    icon: 'ti ti-photo',
    storageType: 'String (Media URL / ID)',
    helperName: "GetImage('demoImage')",
    summary: 'Chọn 1 hình ảnh từ Media Library (Cloudinary) hoặc nhập URL ảnh trực tiếp.',
    setupSteps: [
      'Chọn Field Type: Image.',
      'Trong Content Editor, bấm "Chọn ảnh..." để mở Media Library hoặc dán URL.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const imgSrc = GetImage('demoImage'); %>
<% if (imgSrc) { %>
  <img src="<%= imgSrc %>" alt="<%= GetString('demoSingleLine', 'Image') %>" class="w-full h-48 object-cover rounded-xl" loading="lazy" />
<% } %>`,
    notes: 'GetImage() tự trích xuất URL sạch từ cả chuỗi URL lẫn object media { secure_url, url }.',
  },
  {
    type: 'Gallery',
    fieldName: 'demoGallery',
    category: 'Media',
    icon: 'ti ti-photo-plus',
    storageType: 'Array<String>',
    helperName: "GetGallery('demoGallery')",
    summary: 'Chọn nhiều hình ảnh tạo thành bộ sưu tập / slider ảnh sản phẩm, dự án.',
    setupSteps: [
      'Chọn Field Type: Gallery.',
      'Biên tập viên chọn nhiều ảnh từ Media Library và kéo thả sắp xếp thứ tự.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const photos = GetGallery('demoGallery'); %>
<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
  <% photos.forEach((photo, idx) => { %>
    <img src="<%= imageUrl(photo) %>" alt="Ảnh <%= idx + 1 %>" class="w-full h-28 object-cover rounded-lg" loading="lazy" />
  <% }) %>
</div>`,
    notes: 'GetGallery() luôn trả về Array ảnh đã parse an toàn, kết hợp imageUrl() cho từng phần tử.',
  },
  {
    type: 'File Attachment',
    fieldName: 'demoFileAttachment',
    category: 'Media',
    icon: 'ti ti-file-upload',
    storageType: 'String (URL / Media ID)',
    helperName: "GetImage('demoFileAttachment')",
    summary: 'Đính kèm tài liệu tải xuống (PDF, Brochure, Báo giá, Hướng dẫn sử dụng).',
    setupSteps: [
      'Chọn Field Type: File Attachment.',
      'Chọn tệp đã tải lên Media Library hoặc nhập đường dẫn file.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const fileUrl = GetImage('demoFileAttachment'); %>
<% if (fileUrl) { %>
  <a href="<%= fileUrl %>" target="_blank" rel="noopener" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">
    Tải tài liệu đính kèm
  </a>
<% } %>`,
    notes: 'GetImage() hỗ trợ đọc URL cho cả Image lẫn File Attachment. Thêm rel="noopener" khi mở tab mới.',
  },
  {
    type: 'Video Embed',
    fieldName: 'demoVideoEmbed',
    category: 'Media',
    icon: 'ti ti-video',
    storageType: 'String (YouTube/Vimeo URL)',
    helperName: "GetVideoEmbed('demoVideoEmbed')",
    summary: 'Nhúng video an toàn từ YouTube hoặc Vimeo (tự động chặn domain lạ và URL độc hại).',
    setupSteps: [
      'Chọn Field Type: Video Embed.',
      'Biên tập viên chỉ cần dán link YouTube (watch?v=... hoặc youtu.be/...) hoặc Vimeo thông thường.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const embedSrc = GetVideoEmbed('demoVideoEmbed'); %>
<% if (embedSrc) { %>
  <div class="aspect-video rounded-xl overflow-hidden bg-slate-900">
    <iframe src="<%= embedSrc %>" class="w-full h-full" frameborder="0" allowfullscreen loading="lazy"></iframe>
  </div>
<% } %>`,
    notes: 'GetVideoEmbed() tự kiểm tra whitelist YouTube/Vimeo và chuyển link thường sang youtube-nocookie.com/embed/... an toàn.',
  },

  // ===================== 6. RELATIONSHIP (3) =====================
  {
    type: 'Datasource',
    fieldName: 'demoDatasource',
    category: 'Relationship',
    icon: 'ti ti-database-search',
    storageType: 'String (Item ObjectId)',
    helperName: "GetString('demoDatasource') / GetLink('demoDatasource')",
    summary: 'Tham chiếu 1 Item hoặc Thư mục nguồn dữ liệu (đã gộp từ Content Reference).',
    setupSteps: [
      'Chọn Field Type: Datasource (nhận gộp cả Content Reference).',
      'Mặc định chọn Thư mục nguồn để cấp dữ liệu cho Multilist, hoặc chọn 1 Item tham chiếu đơn lẻ.',
      'Đặt Field Name rõ ràng (ví dụ: demoDatasource) để Multilist tham chiếu lại bằng datasource=demoDatasource.',
    ],
    sourceExample: '/root/content',
    ejsSnippet: `<% const dsId = GetString('demoDatasource'); %>
<% const targetLink = GetLink('demoDatasource', '#'); %>
<span class="font-mono text-xs">ID: <%= dsId %> | Link: <%= targetLink %></span>`,
    notes: 'GetLink() tự động chuyển ObjectId 24 ký tự sang đường dẫn /item/<id>. Field tự validate ObjectId và được ReferenceService bảo vệ.',
  },
  {
    type: 'Multilist',
    fieldName: 'demoMultilist',
    category: 'Relationship',
    icon: 'ti ti-list-check',
    storageType: 'Array<String (Item ObjectId)>',
    helperName: "await GetMultipleList('demoMultilist')",
    summary: 'Chọn & sắp xếp nhiều Item từ Datasource (bài viết liên quan, dịch vụ nổi bật, đối tác).',
    setupSteps: [
      'Bước 1: Tạo 1 field kiểu Datasource (ví dụ: demoDatasource) trỏ tới thư mục chứa danh sách item.',
      'Bước 2: Tạo field kiểu Multilist (ví dụ: demoMultilist).',
      'Bước 3: Tại ô Source, cấu hình: datasource=demoDatasource;template=Guide Sample Card;max=6',
    ],
    sourceExample: 'datasource=demoDatasource;template=Guide Sample Card;max=6',
    ejsSnippet: `<% const cards = await GetMultipleList('demoMultilist'); %>
<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
  <% cards.forEach(card => { %>
    <div class="p-3 rounded-xl border border-slate-200 bg-white">
      <div class="font-bold text-sm"><%= cms.GetString(card, 'CardTitle') %></div>
      <p class="text-xs text-slate-500 mt-1"><%= cms.GetString(card, 'CardSummary') %></p>
    </div>
  <% }) %>
</div>`,
    notes: 'GetMultipleList() (alias: GetMultilist) là hàm async nên PHẢI có await! Tự động đọc Master khi Preview và Web Store khi Public.',
  },
  {
    type: 'External Link',
    fieldName: 'demoExternalLink',
    category: 'Relationship',
    icon: 'ti ti-link',
    storageType: 'Object ({ url, text, target, nofollow })',
    helperName: "GetExternalLink('demoExternalLink')",
    summary: 'Liên kết đầy đủ gồm URL, nhãn hiển thị, mở tab mới (_blank) và rel nofollow (đã chặn XSS javascript:).',
    setupSteps: [
      'Chọn Field Type: External Link.',
      'Biên tập viên nhập URL, nhãn nút bấm, chọn mở tab mới và tùy chọn nofollow SEO.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const cta = GetExternalLink('demoExternalLink'); %>
<% if (cta.hasUrl) { %>
  <a href="<%= cta.url %>"
     target="<%= cta.target %>"
     rel="<%= cta.rel %>"
     class="inline-flex items-center px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold">
    <%= cta.text %>
  </a>
<% } %>`,
    notes: 'GetExternalLink() trả về object chuẩn { url, text, target, nofollow, rel, hasUrl } an toàn 1 bước (hoặc dùng GetLink() nếu chỉ cần chuỗi URL).',
  },

  // ===================== 7. LAYOUT & ADVANCED (7) =====================
  {
    type: 'Color Picker',
    fieldName: 'demoColorPicker',
    category: 'Layout & Advanced',
    icon: 'ti ti-color-swatch',
    storageType: 'String (HEX Color)',
    helperName: "GetString('demoColorPicker', '#dc2626')",
    summary: 'Bảng chọn mã màu HEX (màu nền section, màu nhấn thương hiệu, màu nhãn badge).',
    setupSteps: [
      'Chọn Field Type: Color Picker.',
      'Có thể đặt Default Value là mã HEX hợp lệ (ví dụ #e03131).',
    ],
    sourceExample: '',
    ejsSnippet: `<% const accent = GetString('demoColorPicker', '#e03131'); %>
<span class="inline-flex items-center gap-2 text-xs font-mono">
  <span class="w-4 h-4 rounded-full border" style="background-color: <%= accent %>"></span>
  <%= accent %>
</span>`,
    notes: 'Dữ liệu lưu chuẩn HEX (#RRGGBB).',
  },
  {
    type: 'Icon Picker',
    fieldName: 'demoIconPicker',
    category: 'Layout & Advanced',
    icon: 'ti ti-icons',
    storageType: 'String (Icon class)',
    helperName: "GetString('demoIconPicker')",
    summary: 'Chọn tên class biểu tượng (Tabler Icons như ti ti-rocket, ti ti-shield-check).',
    setupSteps: [
      'Chọn Field Type: Icon Picker.',
      'Chọn nhanh icon có sẵn trong Content Editor.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const iconClass = GetString('demoIconPicker', 'ti ti-sparkles'); %>
<span class="font-mono text-xs px-2 py-1 rounded bg-slate-100"><%= iconClass %></span>`,
    notes: 'Nếu muốn hiển thị icon class trên Public Site, đảm bảo đã nạp bộ font icon tương ứng hoặc ánh xạ sang SVG.',
  },
  {
    type: 'Repeater',
    fieldName: 'demoRepeater',
    category: 'Layout & Advanced',
    icon: 'ti ti-list-details',
    storageType: 'Array<Object>',
    helperName: "GetRepeater('demoRepeater')",
    summary: 'Danh sách các mục con lặp lại linh hoạt có kéo thả sắp xếp (FAQ, tính năng, thông số kỹ thuật).',
    setupSteps: [
      'Chọn Field Type: Repeater.',
      'Cấu hình danh sách subFields (ví dụ: title, detail) trong Template Manager.',
      'Biên tập viên bấm "+ Thêm mục" và kéo thả thay đổi thứ tự trực tiếp.',
    ],
    sourceExample: 'subFields: [{ name: "title", type: "Single-Line Text" }, { name: "detail", type: "Multi-Line Text" }]',
    ejsSnippet: `<% const rows = GetRepeater('demoRepeater'); %>
<div class="space-y-2">
  <% rows.forEach((row, idx) => { %>
    <div class="p-3 rounded-lg border border-slate-200 bg-white">
      <div class="font-bold text-xs"><%= idx + 1 %>. <%= row.title %></div>
      <div class="text-xs text-slate-600 mt-0.5"><%= row.detail %></div>
    </div>
  <% }) %>
</div>`,
    notes: 'GetRepeater() tự parse an toàn cả Array lẫn chuỗi JSON và luôn trả về mảng hợp lệ.',
  },
  {
    type: 'Field Group',
    fieldName: 'demoFieldGroup',
    category: 'Layout & Advanced',
    icon: 'ti ti-layout-grid',
    storageType: 'Object',
    helperName: "GetJson('demoFieldGroup', {})",
    summary: 'Gom nhóm nhiều trường con thành một khối bố cục gọn gàng trong 1 Object (ví dụ khối CTA hoặc SEO).',
    setupSteps: [
      'Chọn Field Type: Field Group.',
      'Khai báo các trường con bên trong cấu hình nhóm của Template.',
    ],
    sourceExample: 'subFields: [{ name: "heading", type: "Single-Line Text" }, { name: "buttonText", type: "Single-Line Text" }]',
    ejsSnippet: `<% const grp = GetJson('demoFieldGroup', {}); %>
<div>
  <div class="font-bold text-sm"><%= grp.heading || '' %></div>
  <span class="text-xs text-slate-500"><%= grp.buttonText || '' %></span>
</div>`,
    notes: 'Dùng GetJson("fieldName", {}) để đọc object các trường con an toàn.',
  },
  {
    type: 'Geo Location',
    fieldName: 'demoGeoLocation',
    category: 'Layout & Advanced',
    icon: 'ti ti-map-pin',
    storageType: 'Object ({ lat, lng, address })',
    helperName: "GetJson('demoGeoLocation', {})",
    summary: 'Lưu tọa độ địa lý vĩ độ/kinh độ và địa chỉ (chi nhánh cửa hàng, địa điểm sự kiện).',
    setupSteps: [
      'Chọn Field Type: Geo Location.',
      'Biên tập viên nhập vĩ độ (lat), kinh độ (lng) và địa chỉ mô tả.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const geo = GetJson('demoGeoLocation', {}); %>
<% if (geo.lat && geo.lng) { %>
  <a href="https://maps.google.com/?q=<%= geo.lat %>,<%= geo.lng %>" target="_blank" rel="noopener" class="text-blue-600 underline text-xs">
    <%= geo.address || (geo.lat + ', ' + geo.lng) %>
  </a>
<% } %>`,
    notes: 'Có thể dùng geo.lat, geo.lng để nhúng Leaflet, Google Maps hoặc tạo link chỉ đường.',
  },
  {
    type: 'Key-Value Map',
    fieldName: 'demoKeyValueMap',
    category: 'Layout & Advanced',
    icon: 'ti ti-key',
    storageType: 'Object ({ [key]: value })',
    helperName: "GetJson('demoKeyValueMap', {})",
    summary: 'Lưu cặp Khóa – Giá trị linh hoạt (bảng thông số kỹ thuật sản phẩm, cấu hình thuộc tính).',
    setupSteps: [
      'Chọn Field Type: Key-Value Map.',
      'Biên tập viên thêm từng dòng Key / Value tùy ý mà không cần sửa Template.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const specs = GetJson('demoKeyValueMap', {}); %>
<dl class="divide-y divide-slate-200 text-xs">
  <% Object.entries(specs).forEach(([k, v]) => { %>
    <div class="py-1.5 flex justify-between gap-4">
      <dt class="font-semibold text-slate-600"><%= k %></dt>
      <dd class="text-slate-900 font-mono"><%= v %></dd>
    </div>
  <% }) %>
</dl>`,
    notes: 'Dùng GetJson() + Object.entries() để duyệt và hiển thị dạng bảng thông số rất gọn.',
  },
  {
    type: 'JSON Data',
    fieldName: 'demoJsonData',
    category: 'Layout & Advanced',
    icon: 'ti ti-braces',
    storageType: 'Object / Array (JSON)',
    helperName: "GetJson('demoJsonData', {})",
    summary: 'Lưu dữ liệu JSON có cấu trúc tùy biến cho biểu đồ, schema JSON-LD hoặc cấu hình nâng cao.',
    setupSteps: [
      'Chọn Field Type: JSON Data.',
      'Hệ thống tự kiểm tra cú pháp JSON hợp lệ trước khi lưu vào DB.',
    ],
    sourceExample: '',
    ejsSnippet: `<% const cfg = GetJson('demoJsonData', {}); %>
<pre class="text-xs font-mono bg-slate-900 text-emerald-300 p-3 rounded-lg overflow-x-auto"><%= JSON.stringify(cfg, null, 2) %></pre>`,
    notes: 'Chỉ dùng cho developer hoặc cấu hình kỹ thuật; với biên tập viên phổ thông nên ưu tiên Repeater hoặc Key-Value Map.',
  },
];

module.exports = {
  CATEGORY_META,
  FIELDS_GUIDE_CATALOG,
};
