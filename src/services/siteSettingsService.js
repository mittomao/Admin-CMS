'use strict';

const Setting = require('../models/Setting');
const RedirectRule = require('../models/RedirectRule');
const NotFoundLog = require('../models/NotFoundLog');
const branding = require('../config/branding');
const renderCache = require('../utils/renderCache');
const logger = require('../utils/logger');

const SITE_SETTINGS_KEY = 'site_settings';
const CACHE_TTL_MS = 60 * 1000;

const DEFAULT_SITE_SETTINGS = {
  siteName: branding.PROJECT_NAME || 'Treecraft',
  tagline: 'Hệ thống Quản trị Nội dung Doanh nghiệp',
  logoUrl: '',
  faviconUrl: '',
  contactEmail: '',
  hotline: '',
  address: '',
  footerText: '',
  defaultMetaDescription: '',
  defaultOgImage: '',
  analyticsCode: '',
  showAdminLinkInHeader: false,
};

let settingsCache = { data: null, expiresAt: 0 };

function normalizeSourcePath(input) {
  let p = String(input || '').trim();
  if (!p) return '';
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p.toLowerCase();
}

const siteSettingsService = {
  async getSettings() {
    if (settingsCache.data && Date.now() < settingsCache.expiresAt) {
      return settingsCache.data;
    }

    try {
      const doc = await Setting.findOne({ key: SITE_SETTINGS_KEY }).lean();
      const merged = {
        ...DEFAULT_SITE_SETTINGS,
        ...(doc && doc.value && typeof doc.value === 'object' ? doc.value : {}),
      };
      settingsCache = { data: merged, expiresAt: Date.now() + CACHE_TTL_MS };
      return merged;
    } catch (err) {
      logger.warn(`[SiteSettingsService] Fallback to defaults: ${err.message}`);
      return { ...DEFAULT_SITE_SETTINGS };
    }
  },

  invalidateCache() {
    settingsCache = { data: null, expiresAt: 0 };
  },

  async updateSettings(payload = {}, username = 'admin') {
    const clean = {
      siteName: String(payload.siteName || DEFAULT_SITE_SETTINGS.siteName).trim().slice(0, 120),
      tagline: String(payload.tagline || '').trim().slice(0, 300),
      logoUrl: String(payload.logoUrl || '').trim().slice(0, 500),
      faviconUrl: String(payload.faviconUrl || '').trim().slice(0, 500),
      contactEmail: String(payload.contactEmail || '').trim().slice(0, 160),
      hotline: String(payload.hotline || '').trim().slice(0, 60),
      address: String(payload.address || '').trim().slice(0, 300),
      footerText: String(payload.footerText || '').trim().slice(0, 500),
      defaultMetaDescription: String(payload.defaultMetaDescription || '').trim().slice(0, 320),
      defaultOgImage: String(payload.defaultOgImage || '').trim().slice(0, 500),
      analyticsCode: String(payload.analyticsCode || '').trim().slice(0, 100),
      showAdminLinkInHeader: payload.showAdminLinkInHeader === true || payload.showAdminLinkInHeader === 'on' || payload.showAdminLinkInHeader === 'true',
    };

    await Setting.findOneAndUpdate(
      { key: SITE_SETTINGS_KEY },
      { $set: { value: clean, updatedBy: username } },
      { upsert: true, new: true }
    );

    this.invalidateCache();
    if (renderCache && typeof renderCache.clear === 'function') {
      renderCache.clear();
    }
    return clean;
  },

  async listRedirects() {
    return RedirectRule.find({}).sort({ createdAt: -1 }).lean();
  },

  async createRedirect({ sourcePath, targetUrl, statusCode = 301, note = '', siteKey = '*' }, username = 'admin') {
    const normalized = normalizeSourcePath(sourcePath);
    const target = String(targetUrl || '').trim();
    const code = Number(statusCode) === 302 ? 302 : 301;
    const cleanSiteKey = String(siteKey || '*').trim().toLowerCase() || '*';

    if (!normalized || normalized === '/') {
      throw new Error('Đường dẫn nguồn không hợp lệ (không được để trống hoặc trùng trang chủ "/").');
    }
    if (normalized.startsWith('/admin') || normalized.startsWith('/api')) {
      throw new Error('Không được tạo chuyển hướng đè lên đường dẫn hệ thống /admin hoặc /api.');
    }
    if (!target || (!target.startsWith('/') && !target.startsWith('http://') && !target.startsWith('https://'))) {
      throw new Error('Đường dẫn đích phải bắt đầu bằng "/", "http://" hoặc "https://".');
    }
    if (normalized === target.toLowerCase()) {
      throw new Error('Đường dẫn nguồn và đích không được trùng nhau (tránh vòng lặp chuyển hướng).');
    }

    const exists = await RedirectRule.findOne({ sourcePath: normalized }).lean();
    if (exists) {
      throw new Error(`Đường dẫn nguồn "${normalized}" đã tồn tại trong danh sách chuyển hướng.`);
    }

    const created = await RedirectRule.create({
      sourcePath: normalized,
      siteKey: cleanSiteKey,
      targetUrl: target,
      statusCode: code,
      isActive: true,
      note: String(note || '').trim().slice(0, 200),
      createdBy: username,
    });

    // Automatically remove matching 404 log once redirected
    NotFoundLog.deleteOne({ path: normalized }).catch(() => {});
    return created;
  },

  async toggleRedirect(id) {
    const rule = await RedirectRule.findById(id);
    if (!rule) throw new Error('Không tìm thấy quy tắc chuyển hướng.');
    rule.isActive = !rule.isActive;
    await rule.save();
    return rule;
  },

  async deleteRedirect(id) {
    const deleted = await RedirectRule.findByIdAndDelete(id);
    if (!deleted) throw new Error('Không tìm thấy quy tắc chuyển hướng.');
    return deleted;
  },

  async matchRedirect(reqPath, siteKey = 'default') {
    const normalized = normalizeSourcePath(reqPath);
    if (!normalized || normalized === '/') return null;
    const sKey = String(siteKey || 'default').trim().toLowerCase();

    try {
      // Match site-specific redirect first, then global wildcard '*' or legacy null/missing siteKey
      const candidates = await RedirectRule.find({
        sourcePath: normalized,
        isActive: true,
        $or: [{ siteKey: sKey }, { siteKey: '*' }, { siteKey: { $exists: false } }, { siteKey: null }],
      }).lean();

      if (!candidates || candidates.length === 0) return null;
      const rule = candidates.find((c) => c.siteKey === sKey) || candidates[0];

      // Increment hitCount asynchronously without blocking redirect response
      RedirectRule.updateOne({ _id: rule._id }, { $inc: { hitCount: 1 } }).catch(() => {});

      return {
        targetUrl: rule.targetUrl,
        statusCode: rule.statusCode || 301,
      };
    } catch (err) {
      logger.debug(`[SiteSettingsService] Redirect lookup skipped: ${err.message}`);
      return null;
    }
  },

  async recordNotFound(reqPath, { referrer = '', userAgent = '', siteKey = 'default' } = {}) {
    const normalized = normalizeSourcePath(reqPath);
    if (!normalized || normalized === '/' || normalized.length > 500) return;

    // Ignore admin/api/static asset paths
    if (
      normalized.startsWith('/admin') ||
      normalized.startsWith('/api') ||
      normalized.startsWith('/media') ||
      normalized.startsWith('/public') ||
      normalized.startsWith('/.well-known')
    ) {
      return;
    }
    if (/\.(ico|map|png|jpe?g|gif|svg|webp|css|js|mjs|woff2?|ttf|eot|otf|mp4|webm|pdf|zip)$/i.test(normalized)) {
      return;
    }

    try {
      await NotFoundLog.findOneAndUpdate(
        { path: normalized },
        {
          $inc: { hitCount: 1 },
          $set: {
            siteKey: String(siteKey || 'default').trim().toLowerCase(),
            lastSeenAt: new Date(),
            lastReferrer: String(referrer || '').slice(0, 500),
            lastUserAgent: String(userAgent || '').slice(0, 300),
          },
        },
        { upsert: true, new: true }
      );
    } catch (err) {
      logger.debug(`[SiteSettingsService] 404 log skipped: ${err.message}`);
    }
  },

  async listNotFoundLogs(limit = 100) {
    return NotFoundLog.find({}).sort({ hitCount: -1, lastSeenAt: -1 }).limit(limit).lean();
  },

  async deleteNotFoundLog(id) {
    return NotFoundLog.findByIdAndDelete(id);
  },

  async clearNotFoundLogs() {
    return NotFoundLog.deleteMany({});
  },
};

module.exports = siteSettingsService;
