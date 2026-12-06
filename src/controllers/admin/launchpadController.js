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

// Group metadata for 2-Tier Card Hierarchy (Icons & Semantic colors)
const groupMetaMap = {
  'Content Editing': {
    titleEn: 'Content Editing',
    icon: 'ti ti-article',
    colorClass: 'text-primary',
    subtitle: 'Quản lý cây nội dung, biên tập và cấu trúc trang web',
  },
  'Access Management': {
    titleEn: 'Access Management',
    icon: 'ti ti-shield-lock',
    colorClass: 'text-purple',
    subtitle: 'Quản lý tài khoản, vai trò và bảng phân quyền truy cập',
  },
  'Control Panel & Maintenance': {
    titleEn: 'Control Panel & Tools',
    icon: 'ti ti-settings',
    colorClass: 'text-danger',
    subtitle: 'Cấu hình hệ thống, dọn dẹp thùng rác và nhật ký kiểm toán',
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

      return {
        name: app.name,
        description: resolvedDesc || app.description,
        icon: mapToTablerIcon(resolvedIcon || app.icon),
        iconBg: app.iconBg || 'blue',
        group: app.group || 'Content Editing',
        url: resolvedUrl,
        isStub: resolvedStub,
      };
    });

    // Group active (non-stub) apps by category
    const activeApps = normalizedApps.filter((app) => !app.isStub);

    // Ensure new built-in Customer-Ready apps (Site Settings & Lead Inbox) are always available
    if (!activeApps.some((a) => a.url === '/admin/site-settings')) {
      activeApps.push({
        name: 'Site Settings & SEO',
        description: 'Cấu hình thương hiệu, liên hệ, Google Analytics và chuyển hướng 301/302',
        icon: 'ti ti-world-cog',
        iconBg: 'emerald',
        group: 'Control Panel',
        url: '/admin/site-settings',
        isStub: false,
      });
    }
    if (!activeApps.some((a) => a.url === '/admin/forms')) {
      activeApps.push({
        name: 'Lead Inbox (Forms)',
        description: 'Hộp thư tiếp nhận liên hệ từ website công khai và xuất dữ liệu CSV',
        icon: 'ti ti-mail-opened',
        iconBg: 'blue',
        group: 'Content Editing',
        url: '/admin/forms',
        isStub: false,
      });
    }
    if (!activeApps.some((a) => a.url === '/admin/menus')) {
      activeApps.push({
        name: 'Menu Builder',
        description: 'Thiết kế thanh điều hướng Header, Footer và menu đa cấp cho website',
        icon: 'ti ti-menu-deep',
        iconBg: 'indigo',
        group: 'Content Editing',
        url: '/admin/menus',
        isStub: false,
      });
    }

    const groupedApps = activeApps.reduce((acc, app) => {
      const groupName = app.group || 'Applications';
      if (!acc[groupName]) {
        acc[groupName] = [];
      }
      acc[groupName].push(app);
      return acc;
    }, {});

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
