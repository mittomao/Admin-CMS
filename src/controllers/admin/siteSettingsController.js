'use strict';

const siteSettingsService = require('../../services/siteSettingsService');
const branding = require('../../config/branding');
const logger = require('../../utils/logger');

const siteSettingsController = {
  async renderIndex(req, res, next) {
    try {
      const [settings, redirects] = await Promise.all([
        siteSettingsService.getSettings(),
        siteSettingsService.listRedirects(),
      ]);

      return res.render('admin/site-settings/index', {
        layout: 'layouts/shell',
        title: `Cài đặt Website & SEO — ${branding.PROJECT_NAME}`,
        activeApp: 'site-settings',
        settings,
        redirects,
        activeTab: req.query.tab === 'redirects' ? 'redirects' : 'general',
        csrfToken: req.session?.csrfToken || res.locals?.csrfToken || '',
      });
    } catch (err) {
      logger.error(`[SiteSettingsController] Render error: ${err.message}`);
      return next(err);
    }
  },

  async saveSettings(req, res) {
    try {
      const username = req.user?.username || 'admin';
      await siteSettingsService.updateSettings(req.body, username);
      return res.redirect('/admin/site-settings?toast=' + encodeURIComponent('Đã lưu Cài đặt Website & SEO và làm mới cache thành công.') + '&status=success');
    } catch (err) {
      logger.error(`[SiteSettingsController] Save error: ${err.message}`);
      return res.redirect('/admin/site-settings?toast=' + encodeURIComponent(err.message || 'Lỗi khi lưu cài đặt.') + '&status=error');
    }
  },

  async createRedirect(req, res) {
    try {
      const username = req.user?.username || 'admin';
      await siteSettingsService.createRedirect(req.body, username);
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent('Đã thêm quy tắc chuyển hướng thành công.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent(err.message || 'Lỗi khi thêm quy tắc chuyển hướng.') + '&status=error');
    }
  },

  async toggleRedirect(req, res) {
    try {
      await siteSettingsService.toggleRedirect(req.params.id);
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent('Đã cập nhật trạng thái chuyển hướng.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },

  async deleteRedirect(req, res) {
    try {
      await siteSettingsService.deleteRedirect(req.params.id);
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent('Đã xóa quy tắc chuyển hướng.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=redirects&toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },
};

module.exports = siteSettingsController;
