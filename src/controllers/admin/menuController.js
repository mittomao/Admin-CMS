'use strict';

const menuService = require('../../services/menuService');
const PublishedItem = require('../../models/PublishedItem');
const branding = require('../../config/branding');
const logger = require('../../utils/logger');

const menuController = {
  async renderIndex(req, res, next) {
    try {
      const [menus, publishedPages] = await Promise.all([
        menuService.listMenus(),
        PublishedItem.find({
          isDeleted: { $ne: true },
          path: /^\/root\/content/i,
          presentation: { $ne: null },
        })
          .select('name displayName path')
          .sort({ path: 1 })
          .limit(120)
          .lean(),
      ]);

      const requestedSlug = String(req.query.slug || '').toLowerCase().trim();
      const activeMenu = menus.find((m) => m.slug === requestedSlug) || menus[0] || null;

      // Map published pages to public URLs for quick-pick selector
      const pageOptions = publishedPages
        .filter((p) => !/\/fields-guide$/i.test(p.path || ''))
        .map((p) => {
          const rel = String(p.path || '').replace(/^\/root\/content\/Home/i, '') || '/';
          const url = rel.startsWith('/root/content') ? rel.replace(/^\/root\/content/i, '') || '/' : rel;
          return {
            label: p.displayName || p.name,
            url: url.toLowerCase(),
            path: p.path,
          };
        });

      return res.render('admin/menus/index', {
        layout: 'layouts/shell',
        title: `Quản lý Menu Đa cấp — ${branding.PROJECT_NAME}`,
        activeApp: 'menus',
        menus,
        activeMenu,
        pageOptions,
        csrfToken: req.session?.csrfToken || res.locals?.csrfToken || '',
      });
    } catch (err) {
      logger.error(`[MenuController] Render error: ${err.message}`);
      return next(err);
    }
  },

  async createMenu(req, res) {
    try {
      const username = req.user?.username || 'admin';
      const created = await menuService.createMenu(req.body, username);
      return res.redirect(
        `/admin/menus?slug=${encodeURIComponent(created.slug)}&toast=` +
          encodeURIComponent(`Đã tạo menu "${created.name}" thành công.`) +
          '&status=success'
      );
    } catch (err) {
      return res.redirect('/admin/menus?toast=' + encodeURIComponent(err.message || 'Lỗi tạo menu.') + '&status=error');
    }
  },

  async saveMenu(req, res) {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    try {
      const username = req.user?.username || 'admin';
      await menuService.saveMenu(slug, req.body, username);
      return res.redirect(
        `/admin/menus?slug=${encodeURIComponent(slug)}&toast=` +
          encodeURIComponent('Đã lưu cấu trúc Menu và làm mới cache website!') +
          '&status=success'
      );
    } catch (err) {
      return res.redirect(
        `/admin/menus?slug=${encodeURIComponent(slug)}&toast=` +
          encodeURIComponent(err.message || 'Lỗi lưu menu.') +
          '&status=error'
      );
    }
  },

  async deleteMenu(req, res) {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    try {
      await menuService.deleteMenu(slug);
      return res.redirect('/admin/menus?toast=' + encodeURIComponent(`Đã xóa menu "${slug}".`) + '&status=success');
    } catch (err) {
      return res.redirect(
        `/admin/menus?slug=${encodeURIComponent(slug)}&toast=` +
          encodeURIComponent(err.message || 'Lỗi xóa menu.') +
          '&status=error'
      );
    }
  },
};

module.exports = menuController;
