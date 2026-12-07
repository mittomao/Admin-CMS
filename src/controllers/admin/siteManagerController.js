'use strict';

const siteContextService = require('../../services/siteContextService');
const languageService = require('../../services/languageService');
const branding = require('../../config/branding');
const AuditLog = require('../../models/AuditLog');

const siteManagerController = {
  async renderPage(req, res, next) {
    try {
      const [sites, languages] = await Promise.all([
        siteContextService.listSites(),
        languageService.list({ enabledOnly: true, store: 'master' }),
      ]);

      res.render('admin/sites/index', {
        title: 'Multi-Site Manager - Treecraft CMS',
        currentPath: '/admin/sites',
        activeApp: 'sites',
        layout: 'layouts/shell',
        sites,
        languages,
        contentRoot: branding.PATHS.CONTENT || '/root/content',
      });
    } catch (err) {
      next(err);
    }
  },

  async apiList(req, res) {
    try {
      const sites = await siteContextService.listSites();
      res.json({ success: true, data: sites });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async apiCreate(req, res) {
    try {
      const userId = req.user?._id || req.session?.user?.id || null;
      const doc = await siteContextService.createSite(req.body || {}, userId);
      AuditLog.create({
        action: 'SITE_CREATED',
        entityType: 'SiteDefinition',
        entityId: doc._id?.toString(),
        username: req.user?.username || req.session?.user?.username || 'admin',
        ip: req.ip || '',
        details: { key: doc.key, hostnames: doc.hostnames, rootPath: doc.rootPath },
      }).catch(() => {});
      res.json({ success: true, message: `Đã tạo site "${doc.name}" (${doc.key}).`, data: doc });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },

  async apiUpdate(req, res) {
    try {
      const userId = req.user?._id || req.session?.user?.id || null;
      const doc = await siteContextService.updateSite(req.params.id, req.body || {}, userId);
      AuditLog.create({
        action: 'SITE_UPDATED',
        entityType: 'SiteDefinition',
        entityId: doc._id?.toString(),
        username: req.user?.username || req.session?.user?.username || 'admin',
        ip: req.ip || '',
        details: { key: doc.key, hostnames: doc.hostnames, rootPath: doc.rootPath },
      }).catch(() => {});
      res.json({ success: true, message: `Đã cập nhật site "${doc.name}".`, data: doc });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },

  async apiDelete(req, res) {
    try {
      const deleted = await siteContextService.deleteSite(req.params.id);
      AuditLog.create({
        action: 'SITE_DELETED',
        entityType: 'SiteDefinition',
        entityId: deleted._id?.toString(),
        username: req.user?.username || req.session?.user?.username || 'admin',
        ip: req.ip || '',
        details: { key: deleted.key, hostnames: deleted.hostnames },
      }).catch(() => {});
      res.json({ success: true, message: `Đã xóa site "${deleted.name}".` });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },

  async apiTestResolve(req, res) {
    try {
      const hostname = String(req.query.hostname || '').trim();
      const sites = await siteContextService.getAllCached();
      const matched = siteContextService.resolveFromList(sites, hostname);
      res.json({ success: true, hostname, matched });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },
};

module.exports = siteManagerController;
