const workboxService = require('../../services/workboxService');
const itemService = require('../../services/itemService');
const languageService = require('../../services/languageService');
const logger = require('../../utils/logger');

const workboxController = {
  /**
   * Render Workbox UI
   * GET /admin/workbox
   */
  async renderWorkbox(req, res, next) {
    try {
      if (!(await itemService.canPerform(req.user, null, 'workbox:read'))) {
        return res.status(403).render('errors/403', {
          title: '403 - Forbidden',
          message: 'Bạn không có quyền truy cập ứng dụng Workbox.',
          currentPath: req.originalUrl,
          activeApp: 'workbox',
          user: req.user,
        });
      }

      const summary = await workboxService.getWorkboxSummary(req.user);

      // Determine selected state
      let selectedStateId = req.params.stateId || req.query.stateId || null;
      let selectedState = null;
      let selectedWorkflow = null;

      if (!selectedStateId) {
        // Pick first state that has items, or first state overall
        for (const wf of summary) {
          const stateWithItems = wf.states.find((s) => s.itemCount > 0);
          if (stateWithItems) {
            selectedStateId = stateWithItems.id;
            selectedState = stateWithItems;
            selectedWorkflow = wf;
            break;
          }
        }
        if (!selectedStateId && summary[0]?.states[0]) {
          selectedStateId = summary[0].states[0].id;
          selectedState = summary[0].states[0];
          selectedWorkflow = summary[0];
        }
      } else {
        for (const wf of summary) {
          const matched = wf.states.find((s) => s.id === selectedStateId);
          if (matched) {
            selectedState = matched;
            selectedWorkflow = wf;
            break;
          }
        }
      }

      const itemsData = selectedStateId
        ? await workboxService.getWorkboxItems(selectedStateId, req.query, req.user)
        : { items: [], total: 0, page: 1, limit: 20, totalPages: 1 };

      const canBulk = await itemService.canPerform(req.user, null, 'workbox:bulk');
      const languages = await languageService.list({ enabledOnly: true });

      res.render('admin/workbox/index', {
        title: 'Workbox - Phê duyệt Nội dung',
        layout: 'layouts/shell',
        activeApp: 'workbox',
        user: req.user,
        workflows: summary,
        selectedStateId,
        selectedState,
        selectedWorkflow,
        itemsData,
        languages,
        query: req.query,
        canBulk,
        csrfToken: req.session?.csrfToken || res.locals?.csrfToken || (req.csrfToken ? req.csrfToken() : ''),
      });
    } catch (err) {
      logger.error(`[WorkboxController] Error rendering workbox: ${err.message}`, err);
      next(err);
    }
  },

  /**
   * API: Get summary counts
   * GET /api/workbox/summary
   */
  async getSummary(req, res, next) {
    try {
      if (!(await itemService.canPerform(req.user, null, 'workbox:read'))) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
      const summary = await workboxService.getWorkboxSummary(req.user);
      res.json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  },

  /**
   * API: Get items for a state
   * GET /api/workbox/items
   */
  async getItems(req, res, next) {
    try {
      if (!(await itemService.canPerform(req.user, null, 'workbox:read'))) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
      const { stateId } = req.query;
      if (!stateId) {
        return res.status(400).json({ success: false, message: 'stateId is required' });
      }
      const data = await workboxService.getWorkboxItems(stateId, req.query, req.user);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  /**
   * API: Execute bulk workflow command
   * POST /api/workbox/bulk
   */
  async executeBulk(req, res, next) {
    try {
      const { stateId, command, items, comment } = req.body;
      if (!stateId || !command || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng cung cấp stateId, command và danh sách items cần thao tác.',
        });
      }

      const result = await workboxService.executeBulk(stateId, command, items, comment, req.user);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  /**
   * API: Live Notifications for Admin Topbar Bell
   * GET /api/workbox/notifications
   */
  async getNotifications(req, res) {
    try {
      const notifications = [];

      // 1. Pending items in Workbox (awaiting approval states)
      try {
        const canReadWorkbox = await itemService.canPerform(req.user, null, 'workbox:read');
        if (canReadWorkbox) {
          const summary = await workboxService.getWorkboxSummary(req.user);
          for (const wf of summary || []) {
            for (const st of wf.states || []) {
              if (!st.isInitial && !st.isFinal && st.itemCount > 0) {
                notifications.push({
                  type: 'warning',
                  icon: 'ti-clock-hour-4',
                  title: `${st.itemCount} nội dung ở trạng thái "${st.displayName || st.name}"`,
                  subtitle: wf.displayName || wf.name,
                  url: `/admin/workbox?stateId=${st.id}`,
                });
              }
            }
          }
        }
      } catch (e) {
        logger.debug(`[Notifications] Workbox check skipped: ${e.message}`);
      }

      // 2. Recent failed publish job
      try {
        const PublishJob = require('../../models/PublishJob');
        const lastFailedPublish = await PublishJob.findOne({ status: 'failed' })
          .sort({ createdAt: -1 })
          .select('mode createdAt error')
          .lean();
        if (lastFailedPublish && Date.now() - new Date(lastFailedPublish.createdAt).getTime() < 24 * 60 * 60 * 1000) {
          notifications.push({
            type: 'danger',
            icon: 'ti-alert-triangle',
            title: `Tác vụ xuất bản (${lastFailedPublish.mode || 'publish'}) thất bại`,
            subtitle: 'Kiểm tra chi tiết tại Publish Manager',
            url: '/admin/publish',
          });
        }
      } catch (e) {
        logger.debug(`[Notifications] Publish check skipped: ${e.message}`);
      }

      // 3. Recent failed backup job
      try {
        const BackupJob = require('../../models/BackupJob');
        const lastFailedBackup = await BackupJob.findOne({ status: 'failed' })
          .sort({ createdAt: -1 })
          .select('createdAt')
          .lean();
        if (lastFailedBackup && Date.now() - new Date(lastFailedBackup.createdAt).getTime() < 48 * 60 * 60 * 1000) {
          notifications.push({
            type: 'danger',
            icon: 'ti-database-exclamation',
            title: 'Bản sao lưu tự động gần nhất bị lỗi',
            subtitle: 'Kiểm tra tại Backup & Restore',
            url: '/admin/backups',
          });
        }
      } catch (e) {
        logger.debug(`[Notifications] Backup check skipped: ${e.message}`);
      }

      return res.json({
        success: true,
        count: notifications.length,
        notifications,
      });
    } catch (err) {
      logger.warn(`[Notifications] Error: ${err.message}`);
      return res.json({ success: true, count: 0, notifications: [] });
    }
  },
};

module.exports = workboxController;
