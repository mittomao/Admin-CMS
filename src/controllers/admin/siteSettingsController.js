'use strict';

const siteSettingsService = require('../../services/siteSettingsService');
const mailService = require('../../services/mailService');
const branding = require('../../config/branding');
const logger = require('../../utils/logger');

const siteSettingsController = {
  async renderIndex(req, res, next) {
    try {
      const [settings, redirects, notFoundLogs, mailSettings] = await Promise.all([
        siteSettingsService.getSettings(),
        siteSettingsService.listRedirects(),
        siteSettingsService.listNotFoundLogs(100),
        mailService.getSettings(),
      ]);

      const tabParam = String(req.query.tab || 'general').toLowerCase();
      const activeTab = ['redirects', '404', 'email'].includes(tabParam) ? tabParam : 'general';

      return res.render('admin/site-settings/index', {
        layout: 'layouts/shell',
        title: `Cài đặt Website & SEO — ${branding.PROJECT_NAME}`,
        activeApp: 'site-settings',
        settings,
        redirects,
        notFoundLogs,
        mailSettings,
        activeTab,
        prefillSource: typeof req.query.source === 'string' ? req.query.source.trim() : '',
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

  async deleteNotFoundLog(req, res) {
    try {
      await siteSettingsService.deleteNotFoundLog(req.params.id);
      return res.redirect('/admin/site-settings?tab=404&toast=' + encodeURIComponent('Đã xóa bản ghi lỗi 404.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=404&toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },

  async clearNotFoundLogs(req, res) {
    try {
      await siteSettingsService.clearNotFoundLogs();
      return res.redirect('/admin/site-settings?tab=404&toast=' + encodeURIComponent('Đã dọn sạch toàn bộ nhật ký lỗi 404.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=404&toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },

  async saveMailSettings(req, res) {
    try {
      const username = req.user?.username || 'admin';
      await mailService.updateSettings(req.body, username);
      return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent('Đã lưu cấu hình Email & Thông báo thành công.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent(err.message || 'Lỗi lưu cấu hình Email.') + '&status=error');
    }
  },

  async sendTestEmail(req, res) {
    try {
      const toEmail = String(req.body.testEmail || req.user?.email || '').trim();
      if (!toEmail) {
        return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent('Vui lòng nhập địa chỉ email nhận thử nghiệm.') + '&status=error');
      }
      const result = await mailService.sendTestEmail(toEmail);
      if (result.sent) {
        return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent(`Đã gửi Email Test thành công tới ${toEmail}!`) + '&status=success');
      }
      return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent(result.reason || 'Không thể gửi email test.') + '&status=error');
    } catch (err) {
      return res.redirect('/admin/site-settings?tab=email&toast=' + encodeURIComponent(err.message || 'Lỗi gửi Email Test.') + '&status=error');
    }
  },
};

module.exports = siteSettingsController;
