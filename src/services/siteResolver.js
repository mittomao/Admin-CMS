const mongoose = require('mongoose');
const PublishedItem = require('../models/PublishedItem');
const Template = require('../models/Template');
const { isFolderItem } = require('../config/icons');
const { NotFoundError, AppError } = require('../utils/errors');
const logger = require('../utils/logger');
const branding = require('../config/branding');
const languageService = require('./languageService');

function isNonPageTemplate(tpl) {
  if (!tpl) return false;
  const tplPath = (tpl.path || '').toLowerCase();
  const templatesRoot = (branding.PATHS.TEMPLATES || '/root/templates').toLowerCase();
  return (
    tplPath.startsWith(`${templatesRoot}/project/data`) ||
    tplPath.startsWith(`${templatesRoot}/feature/settings`)
  );
}

class SiteResolver {
  constructor() {
    this.startItemPath = process.env.SITE_START_ITEM || branding.PATHS.START_ITEM;
  }

  /**
   * Resolve an incoming URL path to a PublishedItem in the Web store
   * @param {string} rawUrl 
   * @param {object} options 
   * @returns {Promise<{ item: object, lang: string, cleanPath: string } | { redirect: string, statusCode: number }>}
   */
  async resolve(rawUrl, options = {}) {
    if (!rawUrl || typeof rawUrl !== 'string') {
      throw new NotFoundError('Invalid URL path');
    }

    // Fast-fail if MongoDB is not connected (e.g. unit/smoke tests without DB)
    if (mongoose.connection.readyState !== 1) {
      throw new NotFoundError('Database connection is not available');
    }

    // 1. Sanitize & Length Check
    let path = rawUrl.trim();
    if (path.length > 1000) {
      throw new AppError('URL exceeds maximum supported length', 414);
    }

    // Strip duplicate slashes
    path = path.replace(/\/+/g, '/');

    // Chặn Directory Traversal
    if (path.includes('..') || path.includes('\\')) {
      throw new AppError('Invalid path characters', 400);
    }

    // 2. Fetch enabled languages and default language from Web store (DEC-048)
    const siteContext = options.siteContext || null;
    const enabledLanguages = await languageService.list({ enabledOnly: true, store: 'web' });
    const defaultLanguageObj = await languageService.getDefault({ store: 'web' });
    const defaultLangCode = options.defaultLang || siteContext?.defaultLanguage || defaultLanguageObj.code;

    // 3. Extract Language Prefix
    let lang = defaultLangCode;
    let cleanPath = path;

    const segments = path.split('/').filter(Boolean);
    let hasLangPrefix = false;
    if (segments.length > 0) {
      const firstSegment = segments[0].toLowerCase();
      const matchedLang = enabledLanguages.find(
        (l) => (l.urlPrefix && l.urlPrefix.toLowerCase() === firstSegment) || l.code.toLowerCase() === firstSegment
      );

      if (matchedLang) {
        lang = matchedLang.code;
        hasLangPrefix = true;
        // Remaining path after language prefix
        segments.shift();
        cleanPath = segments.length > 0 ? '/' + segments.join('/') : '/';
      }
    }

    // 4. Trailing Slash Check (DEC-034): 301 Redirect for non-root paths ending in /
    if (cleanPath.length > 1 && cleanPath.endsWith('/')) {
      const trimmedClean = cleanPath.replace(/\/+$/, '') || '/';
      const redirectTarget = hasLangPrefix ? `/${lang}${trimmedClean}` : trimmedClean;
      return { redirect: redirectTarget, statusCode: 301 };
    }

    // 4. Resolve Item Path from Segments (DEC-034 + Multi-Site Host Routing)
    const contentRoot = branding.PATHS.CONTENT || '/root/content';
    const siteRootPath = siteContext?.rootPath || contentRoot;
    const siteStartPath = siteContext?.startItemPath || this.startItemPath;
    const isLegacyDefaultSite = !siteContext || siteContext.isVirtualDefault || siteRootPath.toLowerCase() === contentRoot.toLowerCase();

    let candidatePaths = [];

    if (cleanPath === '/') {
      candidatePaths = [siteStartPath];
      if (isLegacyDefaultSite && siteStartPath !== '/root/content/Home') {
        candidatePaths.push('/root/content/Home');
      }
    } else {
      // Create segment search path (e.g. ['about-us', 'team'])
      const joinedSegments = segments.join('/');
      // Also try replacing hyphens with spaces for CMS Item names: 'about-us' -> 'about us'
      const spacedSegments = segments.map((s) => s.replace(/-/g, ' ')).join('/');

      candidatePaths = [
        // Child under Site Start Item (e.g. /root/content/brand-a/Home/about-us)
        `${siteStartPath}/${joinedSegments}`,
        `${siteStartPath}/${spacedSegments}`,
        // Sibling under Site Root (e.g. /root/content/brand-a/about-us)
        `${siteRootPath}/${joinedSegments}`,
        `${siteRootPath}/${spacedSegments}`,
      ];

      if (isLegacyDefaultSite) {
        candidatePaths.push(
          `/root/content/${joinedSegments}`,
          `/root/content/${spacedSegments}`,
          `/root/content/Home/${joinedSegments}`,
          `/root/content/Home/${spacedSegments}`
        );
      }
    }

    // Deduplicate candidatePaths preserving order
    candidatePaths = Array.from(new Set(candidatePaths));

    // 5. Query Web Store (PublishedItem) via B-tree indexed pathLower (1 query instead of N regex COLLSCANs)
    let item = null;
    const lowerCandidates = candidatePaths.map((p) => p.toLowerCase());
    const matchedDocs = await PublishedItem.find({
      pathLower: { $in: lowerCandidates },
      isDeleted: { $ne: true },
    }).lean();

    if (matchedDocs.length > 0) {
      for (const lp of lowerCandidates) {
        const hit = matchedDocs.find((d) => (d.pathLower || (d.path || '').toLowerCase()) === lp);
        if (hit) {
          item = hit;
          break;
        }
      }
    }

    // Legacy fallback if a test inserted docs without pathLower populated
    if (!item && matchedDocs.length === 0) {
      for (const cPath of candidatePaths) {
        const escaped = cPath.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
        item = await PublishedItem.findOne({
          path: { $regex: new RegExp(`^${escaped}$`, 'i') },
          isDeleted: { $ne: true },
        }).lean();
        if (item) break;
      }
    }

    // Fallback: Segment-by-segment hierarchical tree traversal scoped to Site Root
    if (!item && cleanPath !== '/') {
      item = await this.resolveHierarchically(segments, siteContext);
    }

    if (!item) {
      logger.debug(`[SiteResolver] Item not found in Web store for URL: ${rawUrl} (cleanPath: ${cleanPath}, site: ${siteContext?.key || 'default'})`);
      throw new NotFoundError(`Page not found: ${rawUrl}`);
    }

    // 6. Validations
    // 6.0. Cross-Site Isolation Guard: prevent leaking items outside current site's rootPath
    const lowerPath = item.path.toLowerCase();
    const lowerSiteRoot = siteRootPath.toLowerCase();
    if (lowerPath !== lowerSiteRoot && !lowerPath.startsWith(`${lowerSiteRoot}/`)) {
      logger.warn(`[SiteResolver] Cross-site access blocked: site=${siteContext?.key || 'default'} requested ${item.path}`);
      throw new NotFoundError(`Page not found: ${rawUrl}`);
    }
    if (
      lowerPath.startsWith(branding.PATHS.MEDIA.toLowerCase()) ||
      lowerPath.startsWith(branding.PATHS.TEMPLATES.toLowerCase()) ||
      lowerPath.startsWith(branding.PATHS.SYSTEM.toLowerCase()) ||
      lowerPath.startsWith(branding.PATHS.LAYOUT.toLowerCase()) ||
      lowerPath.startsWith('/root/media library') ||
      lowerPath.startsWith('/root/templates') ||
      lowerPath.startsWith('/root/system') ||
      lowerPath.startsWith('/root/layout')
    ) {
      throw new NotFoundError(`Path is not a public page: ${rawUrl}`);
    }

    // 6.1b. Exclude Folder items and Data items (non-page templates) from public URL resolution
    const itemTpl = item.templateId ? await Template.findById(item.templateId).select('_id name displayName path').lean() : null;
    if (isFolderItem(item, itemTpl) || isNonPageTemplate(itemTpl)) {
      throw new NotFoundError(`Path is not a public page: ${rawUrl}`);
    }

    // 6.2. Verify language is published for this item
    const languages = Array.isArray(item.languages) ? item.languages : [];
    const langEntry = languages.find((l) => l.code === lang.toLowerCase());
    if (!langEntry || !langEntry.publishedVersion || langEntry.publishedVersion <= 0) {
      throw new NotFoundError(`Language [${lang}] is not published for page: ${rawUrl}`);
    }

    // 6.3. Verify Ancestors are all published in Web Store
    await this.verifyPublishedAncestors(item, siteContext);

    return {
      item,
      lang,
      cleanPath,
      rawUrl,
      siteContext,
      publishedVersion: langEntry.publishedVersion,
    };
  }

  /**
   * Traverse segments hierarchically in items_web scoped to Site Root
   * @param {string[]} segments
   * @param {object|null} siteContext
   * @returns {Promise<object|null>}
   */
  async resolveHierarchically(segments, siteContext = null) {
    if (!segments || segments.length === 0) return null;

    const siteStartPath = siteContext?.startItemPath || this.startItemPath;
    const siteRootPath = siteContext?.rootPath || branding.PATHS.CONTENT;

    // Start node: Site Start Item first, then Site Root (B-tree indexed pathLower)
    let currentParent = await PublishedItem.findOne({
      pathLower: siteStartPath.toLowerCase(),
      isDeleted: { $ne: true },
    }).lean();

    if (!currentParent) {
      currentParent = await PublishedItem.findOne({
        pathLower: siteRootPath.toLowerCase(),
        isDeleted: { $ne: true },
      }).lean();
    }

    if (!currentParent) return null;

    let currentNode = currentParent;
    for (const segment of segments) {
      const normSegment = segment.replace(/-/g, ' ');
      const escapedNorm = normSegment.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      const escapedRaw = segment.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');

      const child = await PublishedItem.findOne({
        parentId: currentNode._id,
        $or: [
          { name: { $regex: new RegExp(`^${escapedRaw}$`, 'i') } },
          { name: { $regex: new RegExp(`^${escapedNorm}$`, 'i') } },
        ],
        isDeleted: { $ne: true },
      }).lean();

      if (!child) return null;
      currentNode = child;
    }

    return currentNode;
  }

  /**
   * Verify all ancestors up to siteRootPath or /root/content are published in Web Store
   * @param {object} item
   * @param {object|null} siteContext
   */
  async verifyPublishedAncestors(item, siteContext = null) {
    const siteRootLower = (siteContext?.rootPath || '/root/content').toLowerCase();
    let currParentId = item.parentId;
    while (currParentId) {
      const parent = await PublishedItem.findOne({
        _id: currParentId,
        isDeleted: { $ne: true },
      }).lean();

      if (!parent) {
        throw new NotFoundError(`An ancestor of the item is not published or unavailable`);
      }

      const pLower = (parent.path || '').toLowerCase();
      // Stop once we reach siteRootPath, /root/content, or /root
      if (pLower === siteRootLower || pLower === '/root/content' || pLower === '/root' || !parent.parentId) {
        break;
      }

      currParentId = parent.parentId;
    }
  }
}

module.exports = new SiteResolver();
