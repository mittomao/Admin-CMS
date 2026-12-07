'use strict';

const mongoose = require('mongoose');
const SiteDefinition = require('../models/SiteDefinition');
const Item = require('../models/Item');
const Template = require('../models/Template');
const itemService = require('./itemService');
const branding = require('../config/branding');
const env = require('../config/env');
const eventBus = require('../utils/eventBus');
const logger = require('../utils/logger');

const CACHE_TTL_MS = 60 * 1000;
let sitesCache = { list: null, expiresAt: 0 };

function normalizeHostname(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let h = raw.trim().toLowerCase();
  // Strip protocol if pasted
  h = h.replace(/^https?:\/\//i, '');
  // Strip trailing path
  h = h.split('/')[0];
  // Strip port (handle IPv4/domain:port)
  h = h.replace(/:\d+$/, '');
  return h.trim();
}

function normalizeHostnamesList(input) {
  let rawList = [];
  if (Array.isArray(input)) {
    rawList = input;
  } else if (typeof input === 'string') {
    rawList = input.split(/[\n,;]+/);
  }
  const seen = new Set();
  const result = [];
  for (const entry of rawList) {
    const clean = normalizeHostname(entry);
    if (!clean) continue;
    // Allow standard hostnames and leading wildcard *.domain.com
    if (!/^(\*\.)?[a-z0-9.-]+$/.test(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

function normalizeCmsPath(rawPath, fallback) {
  let p = String(rawPath || '').trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!p) return fallback;
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

function normalizeViewsSubdir(raw) {
  const clean = String(raw || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!clean) return '';
  if (clean.includes('..')) {
    throw new Error('viewsSubdir không được chứa ký tự ".." (chống path traversal).');
  }
  return clean;
}

function extractRequestHostname(req) {
  if (!req) return '';
  const forwarded = req.headers && req.headers['x-forwarded-host'];
  if (forwarded && typeof forwarded === 'string') {
    const first = forwarded.split(',')[0].trim();
    if (first) return normalizeHostname(first);
  }
  if (req.hostname) return normalizeHostname(req.hostname);
  if (req.headers && req.headers.host) return normalizeHostname(req.headers.host);
  return '';
}

function wildcardMatches(pattern, hostname) {
  if (!pattern || !hostname || !pattern.startsWith('*.')) return false;
  const suffix = pattern.slice(1); // '.brand.com'
  return hostname.endsWith(suffix) && hostname.length > suffix.length;
}

function buildVirtualDefaultSite(resolvedHostname = '') {
  const startItemPath = process.env.SITE_START_ITEM || branding.PATHS.START_ITEM || '/root/content/Home';
  const rootPath = branding.PATHS.CONTENT || '/root/content';
  return {
    _id: null,
    key: 'default',
    name: branding.PROJECT_NAME || 'Default Site',
    hostnames: [],
    rootPath,
    startItemPath,
    viewsSubdir: '',
    defaultLanguage: '',
    isDefault: true,
    isActive: true,
    robotsDisallowAll: false,
    settings: {},
    resolvedHostname,
    isVirtualDefault: true,
  };
}

function toSiteContext(doc, resolvedHostname = '') {
  return {
    _id: doc._id ? doc._id.toString() : null,
    key: doc.key || 'default',
    name: doc.name || doc.key || 'Site',
    hostnames: Array.isArray(doc.hostnames) ? doc.hostnames : [],
    rootPath: doc.rootPath || branding.PATHS.CONTENT || '/root/content',
    startItemPath: doc.startItemPath || branding.PATHS.START_ITEM || '/root/content/Home',
    viewsSubdir: doc.viewsSubdir || '',
    defaultLanguage: doc.defaultLanguage || '',
    isDefault: Boolean(doc.isDefault),
    isActive: doc.isActive !== false,
    robotsDisallowAll: Boolean(doc.robotsDisallowAll),
    settings: doc.settings && typeof doc.settings === 'object' ? doc.settings : {},
    resolvedHostname,
    isVirtualDefault: false,
  };
}

const siteContextService = {
  normalizeHostname,
  normalizeHostnamesList,
  extractRequestHostname,
  buildVirtualDefaultSite,

  invalidateCache() {
    sitesCache = { list: null, expiresAt: 0 };
  },

  async getAllCached() {
    if (sitesCache.list && Date.now() < sitesCache.expiresAt) {
      return sitesCache.list;
    }
    if (mongoose.connection.readyState !== 1) {
      return [];
    }
    try {
      const list = await SiteDefinition.find({}).sort({ isDefault: -1, name: 1 }).lean();
      sitesCache = { list, expiresAt: Date.now() + CACHE_TTL_MS };
      return list;
    } catch (err) {
      logger.warn(`[SiteContextService] Could not load SiteDefinitions: ${err.message}`);
      return [];
    }
  },

  /**
   * Resolve SiteContext for a given hostname (pure lookup, easy to unit test)
   */
  resolveFromList(sites, hostname, overrideSiteKey = '') {
    const cleanHost = normalizeHostname(hostname);
    const list = Array.isArray(sites) ? sites : [];

    // 1. Explicit site key override (dev or admin preview via ?__site=<key>)
    if (overrideSiteKey) {
      const keyLower = String(overrideSiteKey).trim().toLowerCase();
      const byKey = list.find((s) => s.key === keyLower);
      if (byKey) return toSiteContext(byKey, cleanHost);
    }

    if (list.length === 0) {
      return buildVirtualDefaultSite(cleanHost);
    }

    // 2. Exact hostname match
    if (cleanHost) {
      const exact = list.find(
        (s) => Array.isArray(s.hostnames) && s.hostnames.some((h) => normalizeHostname(h) === cleanHost)
      );
      if (exact) return toSiteContext(exact, cleanHost);

      // 3. Wildcard hostname match (*.domain.com)
      const wildcard = list.find(
        (s) => Array.isArray(s.hostnames) && s.hostnames.some((h) => wildcardMatches(normalizeHostname(h), cleanHost))
      );
      if (wildcard) return toSiteContext(wildcard, cleanHost);
    }

    // 4. Fallback to configured default site (Phương án A: 100% backward compatible)
    const defaultSite = list.find((s) => s.isDefault);
    if (defaultSite) return toSiteContext(defaultSite, cleanHost);

    return buildVirtualDefaultSite(cleanHost);
  },

  async resolveByRequest(req) {
    const sites = await this.getAllCached();
    const hostname = extractRequestHostname(req);
    const allowOverride = env.isDev || Boolean(req?.session?.user);
    const overrideKey = allowOverride && req?.query?.__site ? String(req.query.__site) : '';
    return this.resolveFromList(sites, hostname, overrideKey);
  },

  async listSites() {
    return SiteDefinition.find({}).sort({ isDefault: -1, createdAt: 1 }).lean();
  },

  async getSiteById(id) {
    return SiteDefinition.findById(id).lean();
  },

  sanitizeSettingsPayload(raw = {}) {
    const keys = [
      'siteName',
      'tagline',
      'logoUrl',
      'faviconUrl',
      'contactEmail',
      'hotline',
      'address',
      'footerText',
      'defaultMetaDescription',
      'defaultOgImage',
      'analyticsCode',
    ];
    const clean = {};
    for (const k of keys) {
      clean[k] = typeof raw[k] === 'string' ? raw[k].trim() : '';
    }
    return clean;
  },

  async assertUniqueHostnames(hostnames, excludeId = null) {
    if (!hostnames || hostnames.length === 0) return;
    const query = { hostnames: { $in: hostnames } };
    if (excludeId) query._id = { $ne: excludeId };
    const conflict = await SiteDefinition.findOne(query).select('key name hostnames').lean();
    if (conflict) {
      const dup = conflict.hostnames.find((h) => hostnames.includes(h));
      throw new Error(`Hostname "${dup}" đã được gán cho site "${conflict.name}" (${conflict.key}).`);
    }
  },

  async createSite(payload = {}, userId = null) {
    const key = String(payload.key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-');
    if (!key) throw new Error('Vui lòng nhập Site Key (ví dụ: brand-a).');

    const name = String(payload.name || '').trim();
    if (!name) throw new Error('Vui lòng nhập Tên Website.');

    const hostnames = normalizeHostnamesList(payload.hostnames);
    await this.assertUniqueHostnames(hostnames);

    const contentRoot = branding.PATHS.CONTENT || '/root/content';
    const rootPath = normalizeCmsPath(payload.rootPath, `${contentRoot}/${key}`);
    const startItemPath = normalizeCmsPath(payload.startItemPath, `${rootPath}/Home`);
    const viewsSubdir = normalizeViewsSubdir(payload.viewsSubdir);

    if (!rootPath.toLowerCase().startsWith(contentRoot.toLowerCase())) {
      throw new Error(`Root Path phải nằm trong nhánh "${contentRoot}".`);
    }
    if (!startItemPath.toLowerCase().startsWith(rootPath.toLowerCase())) {
      throw new Error(`Start Item Path phải nằm bên trong Root Path "${rootPath}".`);
    }

    const isDefault = payload.isDefault === true || payload.isDefault === 'true' || payload.isDefault === 'on';
    if (isDefault) {
      await SiteDefinition.updateMany({ isDefault: true }, { $set: { isDefault: false } });
    }

    const doc = await SiteDefinition.create({
      key,
      name,
      hostnames,
      rootPath,
      startItemPath,
      viewsSubdir,
      defaultLanguage: String(payload.defaultLanguage || '').trim().toLowerCase(),
      isDefault,
      isActive: payload.isActive !== false && payload.isActive !== 'false',
      robotsDisallowAll: payload.robotsDisallowAll === true || payload.robotsDisallowAll === 'true' || payload.robotsDisallowAll === 'on',
      description: String(payload.description || '').trim().slice(0, 300),
      settings: this.sanitizeSettingsPayload(payload.settings || {}),
      createdBy: userId,
      updatedBy: userId,
    });

    if (payload.scaffoldTree === true || payload.scaffoldTree === 'true' || payload.scaffoldTree === 'on') {
      await this.scaffoldSiteTree(doc, userId);
    }

    this.invalidateCache();
    eventBus.emit('site.updated', { siteKey: doc.key });
    return doc.toObject();
  },

  async updateSite(id, payload = {}, userId = null) {
    const existing = await SiteDefinition.findById(id);
    if (!existing) throw new Error('Không tìm thấy cấu hình Site.');

    const name = String(payload.name || existing.name).trim();
    if (!name) throw new Error('Tên Website không được để trống.');

    const hostnames =
      payload.hostnames !== undefined ? normalizeHostnamesList(payload.hostnames) : existing.hostnames;
    await this.assertUniqueHostnames(hostnames, existing._id);

    const contentRoot = branding.PATHS.CONTENT || '/root/content';
    const rootPath = normalizeCmsPath(payload.rootPath || existing.rootPath, existing.rootPath);
    const startItemPath = normalizeCmsPath(payload.startItemPath || existing.startItemPath, existing.startItemPath);
    const viewsSubdir =
      payload.viewsSubdir !== undefined ? normalizeViewsSubdir(payload.viewsSubdir) : existing.viewsSubdir;

    if (!rootPath.toLowerCase().startsWith(contentRoot.toLowerCase())) {
      throw new Error(`Root Path phải nằm trong nhánh "${contentRoot}".`);
    }
    if (!startItemPath.toLowerCase().startsWith(rootPath.toLowerCase())) {
      throw new Error(`Start Item Path phải nằm bên trong Root Path "${rootPath}".`);
    }

    const isDefault = payload.isDefault === true || payload.isDefault === 'true' || payload.isDefault === 'on';
    if (isDefault && !existing.isDefault) {
      await SiteDefinition.updateMany({ _id: { $ne: existing._id }, isDefault: true }, { $set: { isDefault: false } });
    }

    existing.name = name;
    existing.hostnames = hostnames;
    existing.rootPath = rootPath;
    existing.startItemPath = startItemPath;
    existing.viewsSubdir = viewsSubdir;
    existing.defaultLanguage =
      payload.defaultLanguage !== undefined
        ? String(payload.defaultLanguage || '').trim().toLowerCase()
        : existing.defaultLanguage;
    existing.isDefault = isDefault;
    existing.isActive = payload.isActive !== false && payload.isActive !== 'false';
    existing.robotsDisallowAll =
      payload.robotsDisallowAll === true || payload.robotsDisallowAll === 'true' || payload.robotsDisallowAll === 'on';
    existing.description =
      payload.description !== undefined ? String(payload.description || '').trim().slice(0, 300) : existing.description;
    if (payload.settings && typeof payload.settings === 'object') {
      existing.settings = this.sanitizeSettingsPayload(payload.settings);
    }
    existing.updatedBy = userId;

    await existing.save();

    if (payload.scaffoldTree === true || payload.scaffoldTree === 'true' || payload.scaffoldTree === 'on') {
      await this.scaffoldSiteTree(existing, userId);
    }

    this.invalidateCache();
    eventBus.emit('site.updated', { siteKey: existing.key });
    return existing.toObject();
  },

  async deleteSite(id) {
    const deleted = await SiteDefinition.findByIdAndDelete(id).lean();
    if (!deleted) throw new Error('Không tìm thấy cấu hình Site để xóa.');
    this.invalidateCache();
    eventBus.emit('site.deleted', { siteKey: deleted.key });
    return deleted;
  },

  /**
   * Optional helper: ensure /root/content/<site> folder & Home page exist in Master DB
   */
  async scaffoldSiteTree(siteDoc, userId = null) {
    try {
      const contentRootPath = branding.PATHS.CONTENT || '/root/content';
      const contentRoot = await Item.findOne({
        path: new RegExp(`^${contentRootPath.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i'),
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      }).lean();
      if (!contentRoot) return;

      const folderTpl = await Template.findOne({ name: 'Folder' }).select('_id').lean();
      const pageTpl =
        (await Template.findOne({ name: 'Page' }).select('_id').lean()) ||
        (await Template.findOne({ name: 'Sample Item' }).select('_id').lean()) ||
        folderTpl;
      if (!folderTpl || !pageTpl) return;

      let parentItem = contentRoot;

      // Create site root folder if rootPath is deeper than /root/content
      if (siteDoc.rootPath.toLowerCase() !== contentRootPath.toLowerCase()) {
        const rel = siteDoc.rootPath.slice(contentRootPath.length).replace(/^\/+/, '');
        const segs = rel.split('/').filter(Boolean);
        let currPath = contentRootPath;

        for (const seg of segs) {
          currPath = `${currPath}/${seg}`;
          let found = await Item.findOne({
            path: new RegExp(`^${currPath.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i'),
            deleted: { $ne: true },
            isDeleted: { $ne: true },
          }).lean();

          if (!found) {
            found = await itemService.createItem({
              name: seg,
              displayName: seg === siteDoc.key ? siteDoc.name : seg,
              parentId: parentItem._id,
              templateId: folderTpl._id,
              createdBy: userId,
            });
          }
          parentItem = found;
        }
      }

      // Create Start Item (e.g. Home) if it doesn't exist
      const startExists = await Item.findOne({
        path: new RegExp(`^${siteDoc.startItemPath.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i'),
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      }).lean();

      if (!startExists && siteDoc.startItemPath.toLowerCase() !== siteDoc.rootPath.toLowerCase()) {
        const startName = siteDoc.startItemPath.split('/').filter(Boolean).pop() || 'Home';
        await itemService.createItem({
          name: startName,
          displayName: `${siteDoc.name} - ${startName}`,
          parentId: parentItem._id,
          templateId: pageTpl._id,
          createdBy: userId,
        });
      }
    } catch (err) {
      logger.warn(`[SiteContextService] scaffoldSiteTree skipped for ${siteDoc.key}: ${err.message}`);
    }
  },
};

module.exports = siteContextService;
