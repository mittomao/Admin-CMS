/**
 * Template Icon Library — Single Source of Truth
 * ~95 curated Tabler Icons across 10 common industries & CMS use cases,
 * with Vietnamese + English Auto-Suggest keywords and color presets.
 */

const ICON_COLOR_PRESETS = [
  { hex: '#3b82f6', label: 'Xanh dương (Blue)' },
  { hex: '#14b8a6', label: 'Xanh ngọc (Teal)' },
  { hex: '#6366f1', label: 'Chàm (Indigo)' },
  { hex: '#ec4899', label: 'Hồng (Pink)' },
  { hex: '#f59e0b', label: 'Vàng cam (Amber)' },
  { hex: '#10b981', label: 'Lục bảo (Emerald)' },
  { hex: '#8b5cf6', label: 'Tím (Purple)' },
  { hex: '#ef4444', label: 'Đỏ (Rose)' },
  { hex: '#06b6d4', label: 'Xanh lơ (Cyan)' },
  { hex: '#64748b', label: 'Xám đá (Slate)' },
];

const ICON_CATEGORIES = [
  { id: 'core', label: 'Nội dung & Trang web', icon: 'ti ti-file-text', defaultColor: '#3b82f6' },
  { id: 'ecommerce', label: 'Thương mại điện tử', icon: 'ti ti-shopping-bag', defaultColor: '#14b8a6' },
  { id: 'corporate', label: 'Doanh nghiệp & B2B', icon: 'ti ti-building', defaultColor: '#6366f1' },
  { id: 'realestate', label: 'Bất động sản & Kiến trúc', icon: 'ti ti-building-skyscraper', defaultColor: '#f59e0b' },
  { id: 'hospitality', label: 'Ẩm thực & Du lịch', icon: 'ti ti-tools-kitchen-2', defaultColor: '#ec4899' },
  { id: 'health', label: 'Y tế & Làm đẹp', icon: 'ti ti-stethoscope', defaultColor: '#ef4444' },
  { id: 'education', label: 'Giáo dục & Đào tạo', icon: 'ti ti-school', defaultColor: '#8b5cf6' },
  { id: 'tech', label: 'Công nghệ & SaaS', icon: 'ti ti-code', defaultColor: '#06b6d4' },
  { id: 'finance', label: 'Tài chính & Pháp lý', icon: 'ti ti-coins', defaultColor: '#10b981' },
  { id: 'system', label: 'Hệ thống & Thành phần', icon: 'ti ti-template', defaultColor: '#64748b' },
];

const TEMPLATE_ICON_CATALOG = [
  // 1. Nội dung & Trang web (Core CMS) — 15 icons
  { icon: 'ti ti-home', label: 'Trang chủ', category: 'core', color: '#3b82f6', keywords: ['home', 'homepage', 'trang chu', 'index', 'landing', 'start'] },
  { icon: 'ti ti-file-text', label: 'Trang nội dung', category: 'core', color: '#3b82f6', keywords: ['page', 'trang', 'content', 'noi dung', 'document', 'tai lieu', 'detail'] },
  { icon: 'ti ti-article', label: 'Bài viết / Blog', category: 'core', color: '#3b82f6', keywords: ['blog', 'post', 'article', 'bai viet', 'editorial', 'story', 'journal'] },
  { icon: 'ti ti-news', label: 'Tin tức / Báo chí', category: 'core', color: '#3b82f6', keywords: ['news', 'tin tuc', 'press', 'bao chi', 'announcement', 'thong bao'] },
  { icon: 'ti ti-help-circle', label: 'Hỏi đáp (FAQ)', category: 'core', color: '#3b82f6', keywords: ['faq', 'question', 'help', 'hoi dap', 'cau hoi', 'support', 'ho tro'] },
  { icon: 'ti ti-photo', label: 'Thư viện ảnh', category: 'core', color: '#3b82f6', keywords: ['photo', 'image', 'gallery', 'hinh anh', 'album', 'banner', 'hero'] },
  { icon: 'ti ti-video', label: 'Video / Media', category: 'core', color: '#3b82f6', keywords: ['video', 'movie', 'clip', 'youtube', 'media', 'podcast', 'stream'] },
  { icon: 'ti ti-forms', label: 'Biểu mẫu (Form)', category: 'core', color: '#3b82f6', keywords: ['form', 'bieu mau', 'register', 'dang ky', 'survey', 'khao sat', 'lead'] },
  { icon: 'ti ti-mail', label: 'Liên hệ (Contact)', category: 'core', color: '#3b82f6', keywords: ['contact', 'lien he', 'email', 'mail', 'newsletter', 'inbox'] },
  { icon: 'ti ti-message-circle', label: 'Bình luận / Đánh giá', category: 'core', color: '#3b82f6', keywords: ['comment', 'binh luan', 'feedback', 'phan hoi', 'testimonial', 'cam nhan', 'chat'] },
  { icon: 'ti ti-users', label: 'Đội ngũ / Tác giả', category: 'core', color: '#3b82f6', keywords: ['team', 'doi ngu', 'staff', 'nhan su', 'author', 'tac gia', 'member', 'thanh vien', 'people'] },
  { icon: 'ti ti-map-pin', label: 'Địa điểm / Chi nhánh', category: 'core', color: '#3b82f6', keywords: ['location', 'dia diem', 'branch', 'chi nhanh', 'address', 'dia chi', 'map', 'ban do'] },
  { icon: 'ti ti-layout-collage', label: 'Landing Page / Showcase', category: 'core', color: '#3b82f6', keywords: ['landing', 'showcase', 'portfolio', 'bo suu tap', 'grid', 'feature'] },
  { icon: 'ti ti-blockquote', label: 'Trích dẫn (Quote)', category: 'core', color: '#3b82f6', keywords: ['quote', 'trich dan', 'review', 'callout'] },
  { icon: 'ti ti-tag', label: 'Danh mục / Thẻ', category: 'core', color: '#3b82f6', keywords: ['category', 'danh muc', 'tag', 'the', 'topic', 'chu de', 'taxonomy'] },

  // 2. Thương mại điện tử (E-Commerce) — 11 icons
  { icon: 'ti ti-shopping-bag', label: 'Sản phẩm', category: 'ecommerce', color: '#14b8a6', keywords: ['product', 'san pham', 'item', 'hang hoa', 'merchandise', 'catalog'] },
  { icon: 'ti ti-shopping-cart', label: 'Giỏ hàng / Mua sắm', category: 'ecommerce', color: '#14b8a6', keywords: ['cart', 'gio hang', 'checkout', 'thanh toan', 'ecommerce', 'shop', 'mua sam'] },
  { icon: 'ti ti-building-store', label: 'Cửa hàng / Showroom', category: 'ecommerce', color: '#14b8a6', keywords: ['store', 'cua hang', 'showroom', 'retail', 'ban le', 'boutique', 'mart'] },
  { icon: 'ti ti-tags', label: 'Thương hiệu / Nhóm SP', category: 'ecommerce', color: '#14b8a6', keywords: ['brand', 'thuong hieu', 'collection', 'bo suu tap', 'price', 'gia'] },
  { icon: 'ti ti-discount-2', label: 'Khuyến mãi / Voucher', category: 'ecommerce', color: '#14b8a6', keywords: ['discount', 'khuyen mai', 'sale', 'giam gia', 'coupon', 'voucher', 'promo', 'deal'] },
  { icon: 'ti ti-package', label: 'Đơn hàng / Gói hàng', category: 'ecommerce', color: '#14b8a6', keywords: ['order', 'don hang', 'package', 'goi hang', 'combo', 'bundle', 'box'] },
  { icon: 'ti ti-truck-delivery', label: 'Vận chuyển / Giao hàng', category: 'ecommerce', color: '#14b8a6', keywords: ['shipping', 'van chuyen', 'delivery', 'giao hang', 'logistics', 'kho van'] },
  { icon: 'ti ti-credit-card', label: 'Thanh toán', category: 'ecommerce', color: '#14b8a6', keywords: ['payment', 'thanh toan', 'card', 'the', 'billing', 'subscription'] },
  { icon: 'ti ti-star', label: 'Đánh giá / Nổi bật', category: 'ecommerce', color: '#14b8a6', keywords: ['rating', 'review', 'danh gia', 'featured', 'noi bat', 'bestseller'] },
  { icon: 'ti ti-gift', label: 'Quà tặng / Ưu đãi', category: 'ecommerce', color: '#14b8a6', keywords: ['gift', 'qua tang', 'reward', 'loyalty', 'uu dai'] },
  { icon: 'ti ti-barcode', label: 'SKU / Kho hàng', category: 'ecommerce', color: '#14b8a6', keywords: ['sku', 'inventory', 'kho hang', 'warehouse', 'stock'] },

  // 3. Doanh nghiệp & B2B (Corporate) — 10 icons
  { icon: 'ti ti-building', label: 'Giới thiệu công ty', category: 'corporate', color: '#6366f1', keywords: ['company', 'cong ty', 'corporate', 'doanh nghiep', 'about', 'gioi thieu', 'office'] },
  { icon: 'ti ti-briefcase', label: 'Tuyển dụng / Dịch vụ', category: 'corporate', color: '#6366f1', keywords: ['career', 'tuyen dung', 'job', 'viec lam', 'service', 'dich vu', 'business', 'kinh doanh'] },
  { icon: 'ti ti-chart-bar', label: 'Báo cáo / Thống kê', category: 'corporate', color: '#6366f1', keywords: ['report', 'bao cao', 'analytics', 'thong ke', 'metric', 'kpi', 'investor', 'co dong'] },
  { icon: 'ti ti-target-arrow', label: 'Sứ mệnh / Tầm nhìn', category: 'corporate', color: '#6366f1', keywords: ['mission', 'su menh', 'vision', 'tam nhin', 'goal', 'muc tieu', 'strategy', 'chien luoc'] },
  { icon: 'ti ti-award', label: 'Giải thưởng / Thành tựu', category: 'corporate', color: '#6366f1', keywords: ['award', 'giai thuong', 'achievement', 'thanh tuu', 'iso', 'certification', 'chung nhan'] },
  { icon: 'ti ti-heart-handshake', label: 'Đối tác / Khách hàng', category: 'corporate', color: '#6366f1', keywords: ['partner', 'doi tac', 'client', 'khach hang', 'agency', 'b2b', 'sponsor'] },
  { icon: 'ti ti-calendar-event', label: 'Sự kiện / Hội thảo', category: 'corporate', color: '#6366f1', keywords: ['event', 'su kien', 'webinar', 'hoi thao', 'conference', 'schedule', 'lich trinh'] },
  { icon: 'ti ti-presentation', label: 'Dự án / Case Study', category: 'corporate', color: '#6366f1', keywords: ['case study', 'project', 'du an', 'solution', 'giai phap', 'pitch'] },
  { icon: 'ti ti-world', label: 'Toàn cầu / Đa quốc gia', category: 'corporate', color: '#6366f1', keywords: ['global', 'toan cau', 'international', 'quoc te', 'network', 'export'] },
  { icon: 'ti ti-checklist', label: 'Quy trình / Tiêu chuẩn', category: 'corporate', color: '#6366f1', keywords: ['process', 'quy trinh', 'workflow', 'checklist', 'standard', 'tieu chuan'] },

  // 4. Bất động sản & Kiến trúc (Real Estate) — 8 icons
  { icon: 'ti ti-building-skyscraper', label: 'Tòa nhà / Chung cư', category: 'realestate', color: '#f59e0b', keywords: ['apartment', 'chung cu', 'can ho', 'condo', 'tower', 'toa nha', 'real estate', 'bat dong san', 'bds'] },
  { icon: 'ti ti-home-2', label: 'Nhà phố / Biệt thự', category: 'realestate', color: '#f59e0b', keywords: ['villa', 'biet thu', 'house', 'nha pho', 'nha o', 'property', 'homestay'] },
  { icon: 'ti ti-key', label: 'Cho thuê / Bàn giao', category: 'realestate', color: '#f59e0b', keywords: ['rent', 'cho thue', 'lease', 'handover', 'ban giao', 'key', 'chia khoa'] },
  { icon: 'ti ti-compass', label: 'Kiến trúc / Thiết kế', category: 'realestate', color: '#f59e0b', keywords: ['architecture', 'kien truc', 'interior', 'noi that', 'design', 'thiet ke'] },
  { icon: 'ti ti-trees', label: 'Khu đô thị / Cảnh quan', category: 'realestate', color: '#f59e0b', keywords: ['landscape', 'canh quan', 'urban', 'khu do thi', 'park', 'cong vien', 'eco'] },
  { icon: 'ti ti-ruler-measure', label: 'Mặt bằng / Diện tích', category: 'realestate', color: '#f59e0b', keywords: ['floorplan', 'mat bang', 'blueprint', 'ban ve', 'area', 'dien tich'] },
  { icon: 'ti ti-crane', label: 'Xây dựng / Thi công', category: 'realestate', color: '#f59e0b', keywords: ['construction', 'xay dung', 'thi cong', 'contractor', 'nha thau', 'progress', 'tien do'] },
  { icon: 'ti ti-map-2', label: 'Quy hoạch / Vị trí', category: 'realestate', color: '#f59e0b', keywords: ['masterplan', 'quy hoach', 'zone', 'phan khu', 'land', 'dat nen'] },

  // 5. Ẩm thực, Du lịch & Khách sạn (F&B / Hospitality) — 9 icons
  { icon: 'ti ti-tools-kitchen-2', label: 'Nhà hàng / Thực đơn', category: 'hospitality', color: '#ec4899', keywords: ['restaurant', 'nha hang', 'menu', 'thuc don', 'food', 'mon an', 'dish', 'am thuc', 'dining'] },
  { icon: 'ti ti-coffee', label: 'Cà phê / Đồ uống', category: 'hospitality', color: '#ec4899', keywords: ['coffee', 'cafe', 'ca phe', 'tea', 'tra', 'drink', 'do uong', 'beverage'] },
  { icon: 'ti ti-cake', label: 'Bánh ngọt / Tiệc', category: 'hospitality', color: '#ec4899', keywords: ['bakery', 'banh', 'cake', 'dessert', 'trang mieng', 'party', 'tiec', 'catering'] },
  { icon: 'ti ti-glass-full', label: 'Bar / Rượu vang', category: 'hospitality', color: '#ec4899', keywords: ['wine', 'ruou', 'bar', 'cocktail', 'lounge', 'pub'] },
  { icon: 'ti ti-bed', label: 'Khách sạn / Phòng nghỉ', category: 'hospitality', color: '#ec4899', keywords: ['hotel', 'khach san', 'room', 'phong', 'suite', 'accommodation', 'luu tru'] },
  { icon: 'ti ti-plane', label: 'Chuyến bay / Tour du lịch', category: 'hospitality', color: '#ec4899', keywords: ['travel', 'du lich', 'tour', 'flight', 'chuyen bay', 'airline', 'trip', 'hanh trinh'] },
  { icon: 'ti ti-beach', label: 'Resort / Nghỉ dưỡng', category: 'hospitality', color: '#ec4899', keywords: ['resort', 'nghi duong', 'beach', 'bien', 'vacation', 'ky nghi'] },
  { icon: 'ti ti-luggage', label: 'Điểm đến / Cẩm nang', category: 'hospitality', color: '#ec4899', keywords: ['destination', 'diem den', 'itinerary', 'lich trinh', 'luggage', 'guide'] },
  { icon: 'ti ti-ticket', label: 'Đặt vé / Booking', category: 'hospitality', color: '#ec4899', keywords: ['ticket', 've', 'booking', 'dat cho', 'reservation', 'pass'] },

  // 6. Y tế, Sức khỏe & Làm đẹp (Healthcare / Spa) — 8 icons
  { icon: 'ti ti-stethoscope', label: 'Bác sĩ / Chuyên khoa', category: 'health', color: '#ef4444', keywords: ['doctor', 'bac si', 'physician', 'specialty', 'chuyen khoa', 'medical', 'y te'] },
  { icon: 'ti ti-heartbeat', label: 'Phòng khám / Sức khỏe', category: 'health', color: '#ef4444', keywords: ['clinic', 'phong kham', 'health', 'suc khoe', 'wellness', 'cardio', 'checkup'] },
  { icon: 'ti ti-pill', label: 'Nhà thuốc / Dược phẩm', category: 'health', color: '#ef4444', keywords: ['pharmacy', 'nha thuoc', 'medicine', 'thuoc', 'duoc pham', 'supplement'] },
  { icon: 'ti ti-first-aid-kit', label: 'Cấp cứu / Dịch vụ y tế', category: 'health', color: '#ef4444', keywords: ['hospital', 'benh vien', 'first aid', 'cap cuu', 'treatment', 'dieu tri', 'dental', 'nha khoa'] },
  { icon: 'ti ti-sparkles', label: 'Spa / Thẩm mỹ / Làm đẹp', category: 'health', color: '#ef4444', keywords: ['spa', 'beauty', 'lam dep', 'tham my', 'skincare', 'cham soc da', 'salon', 'cosmetic'] },
  { icon: 'ti ti-barbell', label: 'Gym / Thể hình', category: 'health', color: '#ef4444', keywords: ['gym', 'fitness', 'the hinh', 'workout', 'yoga', 'sport', 'the thao'] },
  { icon: 'ti ti-leaf', label: 'Thiên nhiên / Hữu cơ', category: 'health', color: '#ef4444', keywords: ['organic', 'huu co', 'natural', 'thien nhien', 'herbal', 'thao duoc', 'nutrition', 'dinh duong'] },
  { icon: 'ti ti-vaccine', label: 'Tiêm chủng / Xét nghiệm', category: 'health', color: '#ef4444', keywords: ['vaccine', 'tiem chung', 'lab', 'xet nghiem', 'diagnostic'] },

  // 7. Giáo dục & Đào tạo (Education / LMS) — 8 icons
  { icon: 'ti ti-school', label: 'Trường học / Học viện', category: 'education', color: '#8b5cf6', keywords: ['school', 'truong hoc', 'academy', 'hoc vien', 'university', 'dai hoc', 'education', 'giao duc'] },
  { icon: 'ti ti-book', label: 'Khóa học / Giáo trình', category: 'education', color: '#8b5cf6', keywords: ['course', 'khoa hoc', 'curriculum', 'giao trinh', 'ebook', 'sach', 'library', 'thu vien'] },
  { icon: 'ti ti-certificate', label: 'Chứng chỉ / Bằng cấp', category: 'education', color: '#8b5cf6', keywords: ['certificate', 'chung chi', 'diploma', 'bang cap', 'degree', 'graduation'] },
  { icon: 'ti ti-chalkboard', label: 'Giảng viên / Lớp học', category: 'education', color: '#8b5cf6', keywords: ['teacher', 'giang vien', 'instructor', 'class', 'lop hoc', 'training', 'dao tao', 'workshop'] },
  { icon: 'ti ti-backpack', label: 'Học viên / Sinh viên', category: 'education', color: '#8b5cf6', keywords: ['student', 'hoc vien', 'sinh vien', 'alumni', 'cuu sinh vien', 'admission', 'tuyen sinh'] },
  { icon: 'ti ti-bulb', label: 'Bài kiểm tra / Kiến thức', category: 'education', color: '#8b5cf6', keywords: ['quiz', 'exam', 'kiem tra', 'knowledge', 'kien thuc', 'tip', 'idea', 'tutorial', 'huong dan'] },
  { icon: 'ti ti-notebook', label: 'Bài học / Ghi chú', category: 'education', color: '#8b5cf6', keywords: ['lesson', 'bai hoc', 'module', 'syllabus', 'note'] },
  { icon: 'ti ti-trophy', label: 'Học bổng / Cuộc thi', category: 'education', color: '#8b5cf6', keywords: ['scholarship', 'hoc bong', 'contest', 'cuoc thi', 'ranking', 'leaderboard'] },

  // 8. Công nghệ & SaaS (Tech / Software) — 10 icons
  { icon: 'ti ti-code', label: 'Mã nguồn / Developer', category: 'tech', color: '#06b6d4', keywords: ['code', 'dev', 'developer', 'lap trinh', 'sdk', 'snippet', 'tech', 'cong nghe'] },
  { icon: 'ti ti-cpu', label: 'Phần cứng / AI / IoT', category: 'tech', color: '#06b6d4', keywords: ['ai', 'hardware', 'phan cung', 'cpu', 'chip', 'iot', 'robotics', 'automation'] },
  { icon: 'ti ti-cloud', label: 'Cloud / Hosting', category: 'tech', color: '#06b6d4', keywords: ['cloud', 'dam may', 'hosting', 'server', 'saas', 'infrastructure'] },
  { icon: 'ti ti-device-laptop', label: 'Phần mềm / Ứng dụng', category: 'tech', color: '#06b6d4', keywords: ['software', 'phan mem', 'app', 'ung dung', 'platform', 'nen tang', 'dashboard'] },
  { icon: 'ti ti-rocket', label: 'Tính năng / Ra mắt', category: 'tech', color: '#06b6d4', keywords: ['feature', 'tinh nang', 'launch', 'ra mat', 'startup', 'release', 'changelog', 'upgrade'] },
  { icon: 'ti ti-shield-lock', label: 'Bảo mật / Quyền riêng tư', category: 'tech', color: '#06b6d4', keywords: ['security', 'bao mat', 'privacy', 'quyen rieng tu', 'auth', 'cyber'] },
  { icon: 'ti ti-database', label: 'Cơ sở dữ liệu / Data', category: 'tech', color: '#06b6d4', keywords: ['database', 'data', 'du lieu', 'storage', 'luu tru', 'backup'] },
  { icon: 'ti ti-terminal-2', label: 'CLI / Tài liệu kỹ thuật', category: 'tech', color: '#06b6d4', keywords: ['cli', 'terminal', 'docs', 'documentation', 'tai lieu ky thuat', 'manual'] },
  { icon: 'ti ti-api', label: 'API / Tích hợp', category: 'tech', color: '#06b6d4', keywords: ['api', 'webhook', 'integration', 'tich hop', 'plugin', 'connector'] },
  { icon: 'ti ti-device-mobile', label: 'Ứng dụng di động', category: 'tech', color: '#06b6d4', keywords: ['mobile', 'di dong', 'ios', 'android', 'smartphone'] },

  // 9. Tài chính, Luật & Bảo hiểm (Finance / Legal) — 8 icons
  { icon: 'ti ti-coins', label: 'Bảng giá / Gói dịch vụ', category: 'finance', color: '#10b981', keywords: ['pricing', 'bang gia', 'plan', 'goi dich vu', 'fee', 'phi', 'finance', 'tai chinh'] },
  { icon: 'ti ti-wallet', label: 'Ngân hàng / Ví điện tử', category: 'finance', color: '#10b981', keywords: ['bank', 'ngan hang', 'wallet', 'vi dien tu', 'fintech', 'loan', 'vay von'] },
  { icon: 'ti ti-scale', label: 'Pháp lý / Điều khoản', category: 'finance', color: '#10b981', keywords: ['law', 'luat', 'legal', 'phap ly', 'terms', 'dieu khoan', 'policy', 'chinh sach', 'compliance'] },
  { icon: 'ti ti-file-invoice', label: 'Hóa đơn / Báo giá', category: 'finance', color: '#10b981', keywords: ['invoice', 'hoa don', 'quote', 'bao gia', 'tax', 'thue', 'accounting', 'ke toan'] },
  { icon: 'ti ti-piggy-bank', label: 'Đầu tư / Tiết kiệm', category: 'finance', color: '#10b981', keywords: ['invest', 'dau tu', 'saving', 'tiet kiem', 'fund', 'quy', 'stock', 'chung khoan'] },
  { icon: 'ti ti-shield-check', label: 'Bảo hiểm / Bảo hành', category: 'finance', color: '#10b981', keywords: ['insurance', 'bao hiem', 'warranty', 'bao hanh', 'guarantee', 'cam ket'] },
  { icon: 'ti ti-calculator', label: 'Công cụ tính toán', category: 'finance', color: '#10b981', keywords: ['calculator', 'tinh toan', 'estimate', 'du toan', 'interest', 'lai suat'] },
  { icon: 'ti ti-building-bank', label: 'Tổ chức tài chính', category: 'finance', color: '#10b981', keywords: ['treasury', 'institution', 'asset', 'tai san', 'wealth'] },

  // 10. Hệ thống CMS & Thành phần UI (System / Components) — 10 icons
  { icon: 'ti ti-template', label: 'Template / Mẫu dữ liệu', category: 'system', color: '#64748b', keywords: ['template', 'mau', 'base', 'abstract', 'schema'] },
  { icon: 'ti ti-layout', label: 'Layout / Bố cục trang', category: 'system', color: '#64748b', keywords: ['layout', 'bo cuc', 'master', 'shell', 'frame'] },
  { icon: 'ti ti-layout-grid-add', label: 'Placeholder / Vùng chứa', category: 'system', color: '#64748b', keywords: ['placeholder', 'slot', 'vung chua', 'container'] },
  { icon: 'ti ti-components', label: 'Component / Rendering', category: 'system', color: '#64748b', keywords: ['component', 'rendering', 'widget', 'block', 'khoi', 'module', 'section'] },
  { icon: 'ti ti-folder', label: 'Thư mục chứa (Folder)', category: 'system', color: '#64748b', keywords: ['folder', 'thu muc', 'directory', 'group', 'nhom'] },
  { icon: 'ti ti-settings', label: 'Cấu hình / Site Settings', category: 'system', color: '#64748b', keywords: ['settings', 'cau hinh', 'config', 'configuration', 'option', 'global', 'site'] },
  { icon: 'ti ti-speakerphone', label: 'CTA / Kêu gọi hành động', category: 'system', color: '#64748b', keywords: ['cta', 'call to action', 'promo', 'campaign', 'chien dich', 'marketing', 'ads'] },
  { icon: 'ti ti-slideshow', label: 'Slider / Carousel', category: 'system', color: '#64748b', keywords: ['slider', 'carousel', 'slide', 'hero', 'marquee'] },
  { icon: 'ti ti-menu-2', label: 'Điều hướng / Header / Footer', category: 'system', color: '#64748b', keywords: ['navigation', 'nav', 'header', 'footer', 'dieu huong', 'link', 'sitemap'] },
  { icon: 'ti ti-seo', label: 'SEO / Metadata', category: 'system', color: '#64748b', keywords: ['seo', 'meta', 'metadata', 'og', 'schema', 'redirect'] },
];

// Fast lookup map by icon class
const TEMPLATE_ICON_MAP = new Map();
for (const entry of TEMPLATE_ICON_CATALOG) {
  TEMPLATE_ICON_MAP.set(entry.icon, entry);
}

/**
 * Normalize Vietnamese + camelCase/snake_case/kebab-case text for keyword matching
 * @param {string} input
 * @returns {string}
 */
function normalizeSearchText(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/([a-z])([A-Z])/g, '$1 $2') // split camelCase: BlogPost -> Blog Post
    .replace(/[_-]+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Auto-suggest the best matching icon entry from a Template's name/displayName
 * @param {string} nameOrDisplayName
 * @returns {{ icon: string, label: string, category: string, color: string, matchedKeyword: string } | null}
 */
function suggestTemplateIcon(nameOrDisplayName) {
  const normalized = normalizeSearchText(nameOrDisplayName);
  if (!normalized || normalized.length < 2) return null;

  const tokens = normalized.split(' ').filter(Boolean);
  let bestEntry = null;
  let bestScore = 0;
  let bestKeyword = '';

  for (const entry of TEMPLATE_ICON_CATALOG) {
    let entryScore = 0;
    let entryKeyword = '';

    for (const rawKw of entry.keywords) {
      const kw = normalizeSearchText(rawKw);
      if (!kw) continue;

      let score = 0;
      if (normalized === kw) {
        score = 100 + kw.length;
      } else if (tokens.includes(kw)) {
        score = 70 + kw.length;
      } else if (kw.includes(' ') && normalized.includes(kw)) {
        score = 80 + kw.length;
      } else if (kw.length >= 3 && normalized.includes(kw)) {
        score = 40 + kw.length;
      } else if (tokens.some((t) => t.length >= 3 && kw.startsWith(t))) {
        score = 25;
      }

      if (score > entryScore) {
        entryScore = score;
        entryKeyword = rawKw;
      }
    }

    if (entryScore > bestScore) {
      bestScore = entryScore;
      bestEntry = entry;
      bestKeyword = entryKeyword;
    }
  }

  if (!bestEntry || bestScore < 25) return null;
  return {
    icon: bestEntry.icon,
    label: bestEntry.label,
    category: bestEntry.category,
    color: bestEntry.color,
    matchedKeyword: bestKeyword,
  };
}

/**
 * Look up default color for an icon class from the catalog
 * @param {string} iconClass
 * @returns {string}
 */
function getCatalogIconColor(iconClass) {
  if (!iconClass || typeof iconClass !== 'string') return '';
  const entry = TEMPLATE_ICON_MAP.get(iconClass.trim());
  return entry ? entry.color : '';
}

/**
 * Validate a hex color string (#rrggbb)
 * @param {string} hex
 * @returns {string}
 */
function normalizeHexColor(hex) {
  if (!hex || typeof hex !== 'string') return '';
  const trimmed = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : '';
}

module.exports = {
  ICON_COLOR_PRESETS,
  ICON_CATEGORIES,
  TEMPLATE_ICON_CATALOG,
  TEMPLATE_ICON_MAP,
  normalizeSearchText,
  suggestTemplateIcon,
  getCatalogIconColor,
  normalizeHexColor,
};
