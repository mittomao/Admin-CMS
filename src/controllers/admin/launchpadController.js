const LaunchpadApp = require('../../models/LaunchpadApp');
require('../../models/Role');
const logger = require('../../utils/logger');
const branding = require('../../config/branding');
const itemService = require('../../services/itemService');

// Icon fallback mapping helper to ensure 100% Tabler icon font usage
const mapToTablerIcon = (icon) => {
  if (!icon) return 'ti ti-apps';
  if (icon.startsWith('ti-') || icon.startsWith('ti ')) {
    return icon.startsWith('ti ti-') ? icon : `ti ${icon}`;
  }

  const emojiMap = {
    '📑': 'ti ti-article',
    '🖥️': 'ti ti-device-desktop',
    '🖼️': 'ti ti-photo',
    '📥': 'ti ti-inbox',
    '👥': 'ti ti-users',
    '🛡️': 'ti ti-shield-lock',
    '🔍': 'ti ti-lock-access',
    '⚙️': 'ti ti-settings',
    '🗑️': 'ti ti-trash',
    '📜': 'ti ti-history',
  };

  return emojiMap[icon] || 'ti ti-apps';
};

// 4 Balanced Treecraft Studio Sections (6 · 5 · 5 · 6)
const GROUP_ORDER = [
  'Biên tập & Xuất bản',
  'Website, Cấu trúc & SEO',
  'Phân quyền & Bảo mật',
  'Hệ thống & Công cụ DevOps',
];

const groupMetaMap = {
  'Biên tập & Xuất bản': {
    titleEn: 'Content & Publishing',
    icon: 'ti ti-article',
    colorClass: 'text-emerald-600',
    subtitle: 'Quản lý cây nội dung, media, quy trình phê duyệt, menu và xuất bản',
  },
  'Website, Cấu trúc & SEO': {
    titleEn: 'Sites, Structure & SEO',
    icon: 'ti ti-world-cog',
    colorClass: 'text-teal-600',
    subtitle: 'Quản lý đa domain, cài đặt thương hiệu & SEO, template, ngôn ngữ và thùng rác',
  },
  'Phân quyền & Bảo mật': {
    titleEn: 'Access & Security',
    icon: 'ti ti-shield-lock',
    colorClass: 'text-purple',
    subtitle: 'Quản lý tài khoản, vai trò, bảng phân quyền theo item và bảo vệ truy cập',
  },
  'Hệ thống & Công cụ DevOps': {
    titleEn: 'System & DevOps Tools',
    icon: 'ti ti-terminal-2',
    colorClass: 'text-indigo',
    subtitle: 'Giám sát hệ thống, Script IDE, đồng bộ dữ liệu, sao lưu và nhật ký kiểm toán',
  },
};

// Canonical Vietnamese descriptions, groups & ordering for all built-in Launchpad apps
const APP_CANONICAL_MAP = {
  'Content Editor': {
    group: 'Biên tập & Xuất bản',
    order: 10,
    description: 'Quản lý cây nội dung phân cấp, biên tập trang và các trường dữ liệu',
  },
  'Media Library': {
    group: 'Biên tập & Xuất bản',
    order: 20,
    description: 'Tải lên, sắp xếp và quản lý kho hình ảnh, tài liệu đa phương tiện',
  },
  Workbox: {
    group: 'Biên tập & Xuất bản',
    order: 30,
    description: 'Xem xét, phê duyệt và điều phối các bài viết trong quy trình Workflow',
  },
  Publishing: {
    group: 'Biên tập & Xuất bản',
    order: 40,
    description: 'Xuất bản nội dung từ kho soạn thảo Master sang kho công khai Web',
  },
  'Publish Manager': {
    group: 'Biên tập & Xuất bản',
    order: 40,
    description: 'Xuất bản nội dung từ kho soạn thảo Master sang kho công khai Web',
  },
  'Menu Builder': {
    group: 'Biên tập & Xuất bản',
    order: 50,
    description: 'Thiết kế thanh điều hướng Header, Footer và menu đa cấp cho website',
  },
  'Lead Inbox (Forms)': {
    group: 'Biên tập & Xuất bản',
    order: 60,
    description: 'Hộp thư tiếp nhận liên hệ từ website công khai và xuất dữ liệu CSV',
  },
  'Multi-Site Manager': {
    group: 'Website, Cấu trúc & SEO',
    order: 10,
    description: 'Quản lý đa domain (Host Routing), nhánh Content và SEO riêng từng site',
  },
  'Site Settings & SEO': {
    group: 'Website, Cấu trúc & SEO',
    order: 20,
    description: 'Cấu hình thương hiệu, liên hệ, Google Analytics và chuyển hướng 301/302',
  },
  'Template Manager': {
    group: 'Website, Cấu trúc & SEO',
    order: 30,
    description: 'Thiết kế cấu trúc Template, Section, định nghĩa trường và Standard Values',
  },
  'Language Manager': {
    group: 'Website, Cấu trúc & SEO',
    order: 40,
    description: 'Quản lý danh mục ngôn ngữ, hướng đọc LTR/RTL và ngôn ngữ mặc định',
  },
  'Recycle Bin': {
    group: 'Website, Cấu trúc & SEO',
    order: 50,
    description: 'Khôi phục các nội dung lỡ xóa hoặc dọn dẹp vĩnh viễn khỏi hệ thống',
  },
  'User Manager': {
    group: 'Phân quyền & Bảo mật',
    order: 10,
    description: 'Tạo và quản lý tài khoản quản trị viên, biên tập viên và thông tin cá nhân',
  },
  'Role Manager': {
    group: 'Phân quyền & Bảo mật',
    order: 20,
    description: 'Định nghĩa vai trò người dùng và nhóm quyền thao tác trên hệ thống',
  },
  'Security Editor': {
    group: 'Phân quyền & Bảo mật',
    order: 30,
    description: 'Thiết lập ma trận phân quyền chi tiết (Read/Write/Publish) trên từng item',
  },
  'Access Viewer': {
    group: 'Phân quyền & Bảo mật',
    order: 40,
    description: 'Kiểm tra quyền hiệu lực thực tế và kế thừa bảo mật của người dùng trên cây',
  },
  'Basic Auth': {
    group: 'Phân quyền & Bảo mật',
    order: 50,
    description: 'Bảo vệ website staging hoặc phân vùng quản trị bằng HTTP Basic Auth',
  },
  'Control Panel': {
    group: 'Hệ thống & Công cụ DevOps',
    order: 10,
    description: 'Giám sát sức khỏe máy chủ, trạng thái MongoDB và xóa cache trang web',
  },
  'Script IDE': {
    group: 'Hệ thống & Công cụ DevOps',
    order: 20,
    description: 'Chạy kịch bản tự động hóa CMS an toàn (Sandbox JS, Dry-Run, Export CSV)',
  },
  Databases: {
    group: 'Hệ thống & Công cụ DevOps',
    order: 30,
    description: 'Tổng quan và đối soát dữ liệu giữa kho Master và kho phân phối Web',
  },
  Serialization: {
    group: 'Hệ thống & Công cụ DevOps',
    order: 40,
    description: 'Xuất/nhập cấu trúc content, template, layout và rendering theo chuẩn YAML/JSON',
  },
  'Backup & Restore': {
    group: 'Hệ thống & Công cụ DevOps',
    order: 50,
    description: 'Sao lưu định kỳ và phục hồi cơ sở dữ liệu MongoDB Master/Web an toàn',
  },
  'Audit Log': {
    group: 'Hệ thống & Công cụ DevOps',
    order: 60,
    description: 'Theo dõi lịch sử thao tác người dùng, xuất bản và các thay đổi hệ thống',
  },
};

const defaultFallbackApps = [
  {
    name: 'Content Editor',
    description: 'Manage hierarchical content tree and item fields',
    icon: 'ti ti-article',
    iconBg: 'blue',
    group: 'Content Editing',
    url: '/admin/content-editor',
  },
  {
    name: 'Experience Editor',
    description: 'WYSIWYG live page layout editing',
    icon: 'ti ti-device-desktop',
    iconBg: 'indigo',
    group: 'Content Editing',
    url: '/admin/content-editor?openPreview=1',
    isStub: true,
  },
  {
    name: 'Media Library',
    description: 'Upload, organize and manage digital assets',
    icon: 'ti ti-photo',
    iconBg: 'green',
    group: 'Content Editing',
    url: '/admin/media-library',
    isStub: false,
  },
  {
    name: 'Workbox',
    description: 'Review and approve workflow items',
    icon: 'ti ti-inbox',
    iconBg: 'amber',
    group: 'Content Editing',
    url: '/admin/workbox',
    isStub: false,
  },
  {
    name: 'User Manager',
    description: 'Create and manage administrator and editor accounts',
    icon: 'ti ti-users',
    iconBg: 'purple',
    group: 'Access Management',
    url: '/admin/security/users',
    isStub: false,
  },
  {
    name: 'Role Manager',
    description: 'Define user roles and group permissions',
    icon: 'ti ti-shield-lock',
    iconBg: 'purple',
    group: 'Access Management',
    url: '/admin/security/roles',
    isStub: false,
  },
  {
    name: 'Security Editor',
    description: 'Assign item-level access rights and permissions',
    icon: 'ti ti-lock',
    iconBg: 'purple',
    group: 'Access Management',
    url: '/admin/security/security-editor',
    isStub: false,
  },
  {
    name: 'Access Viewer',
    description: 'Inspect item-level security and permission inheritance',
    icon: 'ti ti-lock-access',
    iconBg: 'purple',
    group: 'Access Management',
    url: '/admin/security/access-viewer',
    isStub: false,
  },
  {
    name: 'Databases',
    description: 'Overview and reconciliation between Master and Web databases',
    icon: 'ti ti-database',
    iconBg: 'cyan',
    group: 'Control Panel & Maintenance',
    url: '/admin/databases',
    isStub: false,
  },
  {
    name: 'Control Panel',
    description: 'System Health, hardware metrics, database status, and cache management',
    icon: 'ti ti-activity-heartbeat',
    iconBg: 'rose',
    group: 'Control Panel & Maintenance',
    url: '/admin/control-panel',
    isStub: false,
  },
  {
    name: 'Recycle Bin',
    description: 'Restore or permanently delete removed items',
    icon: 'ti ti-trash',
    iconBg: 'rose',
    group: 'Control Panel & Maintenance',
    url: '/admin/recycle-bin',
    isStub: false,
  },
  {
    name: 'Audit Log',
    description: 'Track author actions, publish history, and changes',
    icon: 'ti ti-history',
    iconBg: 'amber',
    group: 'Control Panel & Maintenance',
    url: '/admin/audit-log',
    isStub: false,
  },
  {
    name: 'Basic Auth',
    description: 'Protect public website with HTTP Basic Authentication',
    icon: 'ti ti-door-enter',
    iconBg: 'cyan',
    group: 'Control Panel & Maintenance',
    url: '/admin/basic-auth',
    isStub: false,
  },
  {
    name: 'Serialization',
    description: 'Export and import content, templates, layouts, and renderings as JSON packages',
    icon: 'ti ti-package-export',
    iconBg: 'cyan',
    group: 'Control Panel & Maintenance',
    url: '/admin/serialization',
    isStub: false,
  },
  {
    name: 'Backup & Restore',
    description: 'Sao lưu và phục hồi cơ sở dữ liệu MongoDB Master/Web an toàn',
    icon: 'ti ti-database-export',
    iconBg: 'indigo',
    group: 'Control Panel & Maintenance',
    url: '/admin/backups',
    isStub: false,
  },
];

const getLaunchpad = async (req, res) => {
  try {
    const user = req.user || req.session.user;
    const userRoleIds = (user && user.roles) ? user.roles.map((r) => r.id || r._id ? (r.id || r._id).toString() : r.toString()) : [];
    const isAdmin = user && (user.isAdmin || (user.roleNames && user.roleNames.some((r) => r.toLowerCase() === 'administrator')));

    let apps = [];
    try {
      apps = await LaunchpadApp.find({ isEnabled: true })
        .populate('allowedRoles')
        .sort({ sortOrder: 1 });
    } catch (dbErr) {
      logger.warn(`Could not fetch Launchpad apps from DB (${dbErr.message}), using fallback apps.`);
    }

    if (!apps || apps.length === 0) {
      apps = defaultFallbackApps;
    } else {
      // Đảm bảo các built-in apps mới (như Basic Auth) không bị thiếu nếu collection DB chưa cập nhật
      const existingAppNames = new Set(apps.map((a) => a.name));
      const missingApps = defaultFallbackApps.filter((fbApp) => !existingAppNames.has(fbApp.name));
      if (missingApps.length > 0) {
        apps = [...apps, ...missingApps];
      }
    }

    // Role-based filtering
    const canReadBasicAuth = await itemService.canPerform(user, null, 'basicauth:read');

    const visibleApps = apps.filter((app) => {
      if (app.name === 'Basic Auth') {
        return canReadBasicAuth;
      }
      if (isAdmin) return true;
      if (!app.allowedRoles || app.allowedRoles.length === 0) return true;
      return app.allowedRoles.some((role) => userRoleIds.includes((role._id || role).toString()));
    });

    // Normalize icons to Tabler class and resolve operational apps
    const normalizedApps = visibleApps.map((app) => {
      let resolvedUrl = app.url;
      let resolvedStub = Boolean(app.isStub);
      let resolvedIcon = app.icon;
      let resolvedDesc = app.description;

      if (app.name === 'Media Library') {
        resolvedUrl = '/admin/media-library';
        resolvedStub = false;
      } else if (app.name === 'Workbox') {
        resolvedUrl = '/admin/workbox';
        resolvedStub = false;
      } else if (app.name === 'Databases') {
        resolvedUrl = '/admin/databases';
        resolvedStub = false;
      } else if (app.name === 'User Manager') {
        resolvedUrl = '/admin/security/users';
        resolvedStub = false;
      } else if (app.name === 'Role Manager') {
        resolvedUrl = '/admin/security/roles';
        resolvedStub = false;
      } else if (app.name === 'Security Editor') {
        resolvedUrl = '/admin/security/security-editor';
        resolvedStub = false;
      } else if (app.name === 'Access Viewer') {
        resolvedUrl = '/admin/security/access-viewer';
        resolvedStub = false;
      } else if (app.name === 'Recycle Bin') {
        resolvedUrl = '/admin/recycle-bin';
        resolvedStub = false;
      } else if (app.name === 'Audit Log') {
        resolvedUrl = '/admin/audit-log';
        resolvedStub = false;
      } else if (app.name === 'Basic Auth') {
        resolvedUrl = '/admin/basic-auth';
        resolvedStub = false;
      } else if (app.name === 'Experience Editor') {
        resolvedUrl = '/admin/content-editor?openPreview=1';
        resolvedStub = true;
      } else if (app.name === 'Control Panel') {
        resolvedUrl = '/admin/control-panel';
        resolvedStub = false;
        resolvedIcon = 'ti ti-activity-heartbeat';
        resolvedDesc = 'System Health, hardware metrics, database status, and cache management';
      }

      const canonical = APP_CANONICAL_MAP[app.name] || null;
      return {
        name: app.name,
        description: canonical ? canonical.description : (resolvedDesc || app.description),
        icon: mapToTablerIcon(resolvedIcon || app.icon),
        iconBg: app.iconBg || 'blue',
        group: canonical ? canonical.group : (app.group || 'Biên tập & Xuất bản'),
        order: canonical ? canonical.order : (app.sortOrder || 99),
        url: resolvedUrl,
        isStub: resolvedStub,
      };
    });

    // Group active (non-stub) apps by category and deduplicate identical URLs
    const seenUrls = new Set();
    const activeApps = normalizedApps.filter((app) => {
      if (app.isStub) return false;
      if (app.url && app.url !== '#') {
        if (seenUrls.has(app.url)) return false;
        seenUrls.add(app.url);
      }
      return true;
    });

    // Ensure built-in Customer-Ready apps (Site Settings, Lead Inbox, Menu Builder) are always available
    if (!activeApps.some((a) => a.url === '/admin/site-settings')) {
      activeApps.push({
        name: 'Site Settings & SEO',
        description: APP_CANONICAL_MAP['Site Settings & SEO'].description,
        icon: 'ti ti-world-cog',
        iconBg: 'emerald',
        group: APP_CANONICAL_MAP['Site Settings & SEO'].group,
        order: APP_CANONICAL_MAP['Site Settings & SEO'].order,
        url: '/admin/site-settings',
        isStub: false,
      });
    }
    if (!activeApps.some((a) => a.url === '/admin/forms')) {
      activeApps.push({
        name: 'Lead Inbox (Forms)',
        description: APP_CANONICAL_MAP['Lead Inbox (Forms)'].description,
        icon: 'ti ti-mail-opened',
        iconBg: 'blue',
        group: APP_CANONICAL_MAP['Lead Inbox (Forms)'].group,
        order: APP_CANONICAL_MAP['Lead Inbox (Forms)'].order,
        url: '/admin/forms',
        isStub: false,
      });
    }
    if (!activeApps.some((a) => a.url === '/admin/menus')) {
      activeApps.push({
        name: 'Menu Builder',
        description: APP_CANONICAL_MAP['Menu Builder'].description,
        icon: 'ti ti-menu-deep',
        iconBg: 'indigo',
        group: APP_CANONICAL_MAP['Menu Builder'].group,
        order: APP_CANONICAL_MAP['Menu Builder'].order,
        url: '/admin/menus',
        isStub: false,
      });
    }

    const bucketMap = activeApps.reduce((acc, app) => {
      const groupName = app.group || 'Biên tập & Xuất bản';
      if (!acc[groupName]) acc[groupName] = [];
      acc[groupName].push(app);
      return acc;
    }, {});

    // Sort apps inside each group & preserve canonical 4-section order
    const groupedApps = {};
    const orderedGroupNames = [
      ...GROUP_ORDER.filter((g) => bucketMap[g] && bucketMap[g].length > 0),
      ...Object.keys(bucketMap).filter((g) => !GROUP_ORDER.includes(g)),
    ];
    for (const gName of orderedGroupNames) {
      groupedApps[gName] = bucketMap[gName].sort((a, b) => (a.order || 99) - (b.order || 99));
    }

    // Quick Dashboard Overview Metrics (non-blocking)
    const dashboardStats = {
      totalContent: 0,
      publishedContent: 0,
      awaitingApproval: 0,
      lastPublish: null,
      recentItems: [],
    };

    try {
      const Item = require('../../models/Item');
      const PublishedItem = require('../../models/PublishedItem');
      const PublishJob = require('../../models/PublishJob');
      const workboxService = require('../../services/workboxService');
      const contentPrefix = new RegExp(`^${branding.PATHS.CONTENT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/|$)`, 'i');

      const [totalContent, publishedContent, recentItems, lastPublish, wbSummary] = await Promise.all([
        Item.countDocuments({ path: contentPrefix, isDeleted: { $ne: true } }).catch(() => 0),
        PublishedItem.countDocuments({ path: contentPrefix }).catch(() => 0),
        Item.find({ path: contentPrefix, isDeleted: { $ne: true } })
          .sort({ updatedAt: -1 })
          .limit(5)
          .select('_id name displayName path updatedAt')
          .lean()
          .catch(() => []),
        PublishJob.findOne({})
          .sort({ createdAt: -1 })
          .select('status mode createdAt')
          .lean()
          .catch(() => null),
        workboxService.getWorkboxSummary(user).catch(() => []),
      ]);

      dashboardStats.totalContent = totalContent;
      dashboardStats.publishedContent = publishedContent;
      dashboardStats.recentItems = recentItems;
      dashboardStats.lastPublish = lastPublish;
      dashboardStats.awaitingApproval = (wbSummary || []).reduce((sum, wf) => {
        const pending = (wf.states || [])
          .filter((st) => !st.isInitial && !st.isFinal)
          .reduce((s, st) => s + (st.itemCount || 0), 0);
        return sum + pending;
      }, 0);
    } catch (statsErr) {
      logger.debug(`[Launchpad] Dashboard stats fallback: ${statsErr.message}`);
    }

    res.render('admin/launchpad/index', {
      layout: 'layouts/shell',
      title: `${branding.PROJECT_NAME} Launchpad`,
      activeApp: 'launchpad',
      topbarTheme: 'navy',
      groupedApps,
      groupMetaMap,
      dashboardStats,
      user,
    });
  } catch (error) {
    logger.error(`Error rendering Launchpad: ${error.message}`);
    res.status(500).render('errors/500', {
      title: 'Launchpad Error',
      statusCode: 500,
      message: 'Failed to load Launchpad tiles.',
      currentPath: req.originalUrl,
      activeApp: 'launchpad',
    });
  }
};

module.exports = {
  getLaunchpad,
};
