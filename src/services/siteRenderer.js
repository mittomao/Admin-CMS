const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const webItemService = require('./webItemService');
const presentationService = require('./presentationService');
const versionService = require('./versionService');
const itemService = require('./itemService');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');
const Template = require('../models/Template');
const { isFolderItem } = require('../config/icons');
const { parseSource: parseMultilistSource, parseValue: parseMultilistValue } = require('../fields/definitions/multilist');
const renderCache = require('../utils/renderCache');
const { resolveRichText } = require('../utils/richTextHelper');
const { AppError, NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');
const env = require('../config/env');
const branding = require('../config/branding');
const sitePaths = require('../config/sitePaths');
const languageService = require('./languageService');
const siteSettingsService = require('./siteSettingsService');
const menuService = require('./menuService');
const coreCmsUtils = require('../utils/cmsUtils');
const { CATEGORY_META, FIELDS_GUIDE_CATALOG } = require('../config/fieldsGuideCatalog');

let siteCmsUtils = null;
try {
  const cmsUtilsPath = path.join(sitePaths.SITE_DIR, 'utils/cmsUtils.js');
  if (fs.existsSync(cmsUtilsPath)) {
    siteCmsUtils = require(cmsUtilsPath);
  }
} catch {
  siteCmsUtils = null;
}

class SiteRenderer {
  constructor() {
    this.viewsSiteDir = sitePaths.VIEWS_DIR;
  }

  /**
   * Validate and resolve safe viewPath inside site views directory (DEC-033 / DEC-056 + Multi-Site viewsSubdir)
   * @param {string} rawViewPath
   * @param {object|null} siteContext
   * @returns {string} Absolute file path
   */
  resolveSafeViewPath(rawViewPath, siteContext = null) {
    if (!rawViewPath || typeof rawViewPath !== 'string') {
      throw new AppError('View path is required', 400);
    }

    let normalized = rawViewPath.trim().replace(/\\/g, '/');
    if (normalized.startsWith('site/')) {
      normalized = normalized.substring(5);
    } else if (normalized.startsWith('/site/')) {
      normalized = normalized.substring(6);
    }

    if (!normalized.endsWith('.ejs')) {
      normalized += '.ejs';
    }

    if (normalized.includes('..') || path.isAbsolute(normalized)) {
      throw new AppError(`Path traversal or absolute view path is forbidden: ${rawViewPath}`, 403);
    }

    // Multi-Site optional viewsSubdir override (Phương án A: prefer site subdir if file exists, else fallback to shared views)
    const subdir = siteContext?.viewsSubdir ? String(siteContext.viewsSubdir).trim().replace(/^\/+|\/+$/g, '') : '';
    if (subdir && !subdir.includes('..')) {
      const subResolved = path.resolve(this.viewsSiteDir, subdir, normalized);
      if (sitePaths.isPathInside(this.viewsSiteDir, subResolved) && fs.existsSync(subResolved)) {
        return subResolved;
      }
    }

    const resolved = path.resolve(this.viewsSiteDir, normalized);

    // Whitelist check
    if (!sitePaths.isPathInside(this.viewsSiteDir, resolved)) {
      throw new AppError(`Access forbidden: view path outside allowed site views directory: ${rawViewPath}`, 403);
    }

    if (!fs.existsSync(resolved)) {
      throw new NotFoundError(`View template file not found on disk: ${normalized}`);
    }

    return resolved;
  }

  /**
   * Render a public page or admin preview page
   * @param {object} item 
   * @param {string} lang 
   * @param {object} options { isPreview, req, res }
   * @returns {Promise<{ html: string, etag: string, fromCache?: boolean }>}
   */
  async render(item, lang = null, options = {}) {
    if (!item) {
      throw new AppError('Item is required for rendering', 400);
    }

    const siteContext = options.siteContext || options.req?.siteContext || null;
    const siteKey = siteContext?.key || 'default';
    const defaultLang = await languageService.getDefault('web');
    const code = (lang || siteContext?.defaultLanguage || defaultLang.code).toLowerCase();
    const isPreview = Boolean(options.isPreview);

    // 1. In-Memory Cache Check (Only for public requests)
    let cacheKey = null;
    if (!isPreview) {
      const languages = Array.isArray(item.languages) ? item.languages : [];
      const langEntry = languages.find((l) => l.code === code);
      const pubVersion = langEntry?.publishedVersion || 1;

      cacheKey = renderCache.createKey(item._id, code, pubVersion, siteKey);
      const cached = renderCache.get(cacheKey);
      if (cached) {
        return {
          html: cached.html,
          etag: cached.etag,
          fromCache: true,
        };
      }
    }

    // 2. Resolve Presentation & Fields
    let presentation = null;
    let resolvedFieldsData = null;

    if (isPreview) {
      // Preview reads from Master Database
      const targetVersion = item.version || 1;
      presentation = await presentationService.getFinalPresentation(item._id, code, targetVersion);
      const resolved = await versionService.resolveFields(item, code, targetVersion);
      resolvedFieldsData = {
        itemId: item._id,
        path: item.path,
        name: item.name,
        displayName: item.displayName || item.name,
        language: code,
        fields: {
          ...(resolved.fields || {}),
          ...(options.previewFields || {}),
        },
      };
    } else {
      // Public Site reads from Web Database
      presentation = await webItemService.getFinalPresentation(item, code);
      resolvedFieldsData = await webItemService.resolveFields(item, code);
    }

    const pageFields = resolvedFieldsData.fields || {};

    // 3. Resolve Navigation Items (Child pages of Site Start Item or /root/content)
    const navItems = await this.resolveNavItems(isPreview, siteContext);

    // 4. View Helpers
    const helpers = {
      field: (fieldName, fallback = '') => {
        const val = pageFields[fieldName];
        return val !== undefined && val !== null && val !== '' ? val : fallback;
      },
      richText: (htmlContent) => {
        if (!htmlContent) return '';
        return resolveRichText(htmlContent, {
          resolveItemLink: (targetId) => `/item/${targetId}`,
          resolveMediaLink: (mediaId) => `/media/file/${mediaId}`,
        });
      },
      imageUrl: (mediaVal, _preset = 'f_auto,q_auto') => {
        if (!mediaVal) return '';
        if (typeof mediaVal === 'string') return mediaVal;
        return mediaVal.secure_url || mediaVal.url || '';
      },
      link: (targetId) => {
        if (!targetId) return '#';
        return `/item/${targetId}`;
      },
      navItems: () => navItems,
      videoEmbedUrl: (rawUrl) => {
        const videoDef = require('../fields/definitions/video-embed');
        return videoDef.toEmbedUrl(rawUrl);
      },
      galleryUrls: (rawVal, preset = 'f_auto,q_auto') => {
        let list = [];
        if (Array.isArray(rawVal)) {
          list = rawVal;
        } else if (typeof rawVal === 'string' && rawVal.trim()) {
          try {
            const parsed = JSON.parse(rawVal);
            list = Array.isArray(parsed) ? parsed : rawVal.split(',').map((s) => s.trim()).filter(Boolean);
          } catch {
            list = rawVal.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }
        return list.map((m) => helpers.imageUrl(m, preset)).filter(Boolean);
      },
      items: (fieldName, opts = {}) =>
        this.resolveMultilistFieldItems(fieldName, pageFields, item, code, isPreview, opts),
      fieldsGuideCatalog: FIELDS_GUIDE_CATALOG,
      fieldsGuideCategories: CATEGORY_META,
    };
    if (coreCmsUtils && typeof coreCmsUtils.createCmsHelpers === 'function') {
      Object.assign(helpers, coreCmsUtils.createCmsHelpers({
        field: helpers.field,
        fields: pageFields,
        items: helpers.items,
        richText: helpers.richText,
        videoEmbedUrl: helpers.videoEmbedUrl,
      }));
    }
    if (siteCmsUtils && typeof siteCmsUtils.createCmsHelpers === 'function') {
      Object.assign(helpers, siteCmsUtils.createCmsHelpers({
        field: helpers.field,
        fields: pageFields,
        items: helpers.items,
        richText: helpers.richText,
        videoEmbedUrl: helpers.videoEmbedUrl,
      }));
    }
    const [globalSiteSettings, resolvedPublicMenus, resolvedLangInfo, resolvedAvailableLanguages] = await Promise.all([
      siteSettingsService.getSettings(),
      menuService.getPublicMenus(),
      languageService.getByCode(code, { store: isPreview ? 'master' : 'web' }),
      languageService.list({ enabledOnly: true, store: isPreview ? 'master' : 'web' }),
    ]);

    // Merge site-specific settings overrides (only non-empty values override global defaults)
    const siteOverrides = {};
    if (siteContext?.settings && typeof siteContext.settings === 'object') {
      for (const [k, v] of Object.entries(siteContext.settings)) {
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          siteOverrides[k] = v;
        }
      }
    }
    const resolvedSiteSettings = {
      ...globalSiteSettings,
      ...siteOverrides,
    };

    const ejsViewsDirs = [this.viewsSiteDir];
    if (siteContext?.viewsSubdir) {
      const subDirFull = path.resolve(this.viewsSiteDir, siteContext.viewsSubdir);
      if (sitePaths.isPathInside(this.viewsSiteDir, subDirFull) && fs.existsSync(subDirFull)) {
        ejsViewsDirs.unshift(subDirFull);
      }
    }

    Object.assign(helpers, {
      site: {
        key: siteKey,
        name: resolvedSiteSettings.siteName || siteContext?.name || branding.PROJECT_NAME,
        rootPath: siteContext?.rootPath || branding.PATHS.CONTENT,
        startItem: siteContext?.startItemPath || branding.PATHS.START_ITEM,
        viewsSubdir: siteContext?.viewsSubdir || '',
        host: options.req?.headers?.host || 'localhost:4000',
        protocol: (options.req?.headers?.['x-forwarded-proto'] || options.req?.protocol || (env.isProd ? 'https' : 'http')).split(',')[0].trim(),
        isDev: Boolean(env.isDev),
        assetVersion: options.req?.app?.locals?.assetVersion || '1',
        menus: resolvedPublicMenus || {},
      },
      siteSettings: resolvedSiteSettings,
      lang: resolvedLangInfo?.code || code,
      direction: resolvedLangInfo?.direction || 'ltr',
      langInfo: resolvedLangInfo || { code, direction: 'ltr', displayName: code },
      availableLanguages: resolvedAvailableLanguages,
      item,
      fields: pageFields,
      isPreview,
    });

    // 5. Placeholder Rendering Function
    const renderPlaceholder = async (placeholderKey) => {
      const renderings = presentation.placeholders?.[placeholderKey] || [];
      if (!renderings.length) return '';

      const renderedHtmlBlocks = [];

      for (const rendering of renderings) {
        try {
          // Resolve Component View Path
          const componentViewPath = this.resolveSafeViewPath(rendering.viewPath, siteContext);

          // Resolve Datasource if defined
          let datasourceFields = null;
          if (rendering.datasourceId) {
            datasourceFields = await this.resolveDatasourceFields(rendering.datasourceId, code, isPreview);
          }

          // Component Fields: Datasource fields override or fallback to page fields
          const componentFields = datasourceFields ? { ...pageFields, ...datasourceFields } : pageFields;

          // Component Execution Context
          const compFieldFn = (fieldName, fallback = '') => {
            const val = componentFields[fieldName];
            return val !== undefined && val !== null && val !== '' ? val : fallback;
          };
          const compItemsFn = (fieldName, opts = {}) =>
            this.resolveMultilistFieldItems(fieldName, componentFields, item, code, isPreview, { ...opts, rendering });
          const coreCompCmsHelpers = coreCmsUtils && typeof coreCmsUtils.createCmsHelpers === 'function'
            ? coreCmsUtils.createCmsHelpers({ field: compFieldFn, fields: componentFields, items: compItemsFn, richText: helpers.richText, videoEmbedUrl: helpers.videoEmbedUrl })
            : {};
          const siteCompCmsHelpers = siteCmsUtils && typeof siteCmsUtils.createCmsHelpers === 'function'
            ? siteCmsUtils.createCmsHelpers({ field: compFieldFn, fields: componentFields, items: compItemsFn, richText: helpers.richText, videoEmbedUrl: helpers.videoEmbedUrl })
            : {};
          const componentContext = {
            ...helpers,
            ...coreCompCmsHelpers,
            ...siteCompCmsHelpers,
            item,
            fields: componentFields,
            datasource: datasourceFields,
            field: compFieldFn,
            items: compItemsFn,
            params: rendering.parameters || {},
            rendering,
            placeholder: renderPlaceholder,
          };

          const html = await ejs.renderFile(componentViewPath, componentContext, {
            async: true,
            views: ejsViewsDirs,
          });

          renderedHtmlBlocks.push(html);
        } catch (err) {
          logger.error(`[SiteRenderer] Component render error [${rendering.name || 'Component'}]: ${err.message}`, {
            renderingId: rendering.renderingId,
            placeholder: placeholderKey,
            viewPath: rendering.viewPath,
            stack: err.stack,
          });

          // Error Boundary (DEC-033)
          if (env.isDev || isPreview) {
            renderedHtmlBlocks.push(`
              <div class="site-component-error" style="border: 1px dashed #f87171; background-color: #fef2f2; color: #991b1b; padding: 12px; margin: 8px 0; border-radius: 6px; font-family: monospace; font-size: 12px;">
                <strong>⚠️ Component Error:</strong> ${rendering.displayName || rendering.name} (${rendering.viewPath})<br>
                <span style="color: #7f1d1d;">${err.message}</span>
              </div>
            `);
          } else {
            renderedHtmlBlocks.push(`<!-- Error rendering component: ${rendering.name || 'Component'} -->`);
          }
        }
      }

      return renderedHtmlBlocks.join('\n');
    };

    // 6. Resolve Layout View Path
    const layoutView = presentation.layout?.viewPath || 'layouts/HomeLayout.ejs';
    const layoutPath = this.resolveSafeViewPath(layoutView, siteContext);

    // 7. Render Layout Template
    const layoutContext = {
      ...helpers,
      placeholders: presentation.placeholders || {},
      placeholder: renderPlaceholder,
    };

    let renderedHtml = await ejs.renderFile(layoutPath, layoutContext, {
      async: true,
      views: ejsViewsDirs,
    });

    // 8. Inject Preview Banner for Admin Preview Mode (skip when embedded inside Preview Modal iframe)
    if (isPreview && !options.hidePreviewBanner) {
      const bannerHtml = `
        <div id="treecraftPreviewBanner" style="position: sticky; top: 0; z-index: 999999; background: #0f172a; color: #f8fafc; padding: 10px 16px; border-bottom: 3px solid #ef4444; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="background: #ef4444; color: #fff; font-weight: 700; font-size: 11px; padding: 2px 6px; border-radius: 4px; text-transform: uppercase;">Preview</span>
            <strong>${branding.PROJECT_NAME} Preview Mode</strong>
            <span style="background: #334155; padding: 2px 8px; border-radius: 4px; font-size: 11px; color: #cbd5e1;">Master Store</span>
            <span style="color: #94a3b8; font-size: 11px;">${item.path} [${code.toUpperCase()}]</span>
          </div>
          <div>
            <a href="/admin/content-editor/${item._id}" style="color: #60a5fa; text-decoration: none; font-weight: 500; font-size: 12px; display: flex; align-items: center; gap: 4px;">
              ← Back to Content Editor
            </a>
          </div>
        </div>
      `;

      if (renderedHtml.includes('<body')) {
        renderedHtml = renderedHtml.replace(/(<body[^>]*>)/i, `$1\n${bannerHtml}`);
      } else {
        renderedHtml = bannerHtml + '\n' + renderedHtml;
      }
    }

    // 9. Cache Result (if public)
    let etag = '';
    if (cacheKey) {
      etag = renderCache.set(cacheKey, renderedHtml);
    }

    return {
      html: renderedHtml,
      etag,
      fromCache: false,
    };
  }

  /**
   * Resolve Datasource Item Fields
   */
  async resolveDatasourceFields(datasourceId, lang, isPreview) {
    try {
      if (isPreview) {
        const dsItem = await itemService.getById(datasourceId);
        if (!dsItem) return null;
        return dsItem.fields instanceof Map ? Object.fromEntries(dsItem.fields) : (dsItem.fields || {});
      } else {
        const dsItem = await webItemService.getById(datasourceId);
        if (!dsItem) return null;
        const resolved = await webItemService.resolveFields(dsItem, lang);
        return resolved.fields || {};
      }
    } catch (err) {
      logger.warn(`[SiteRenderer] Failed to resolve datasource ${datasourceId}: ${err.message}`);
      return null;
    }
  }

  /**
   * Resolve navigation items for header/menu scoped to current SiteContext
   */
  async resolveNavItems(isPreview, siteContext = null) {
    try {
      const startPath = siteContext?.startItemPath || branding.PATHS.HOME;
      let homeNode = null;
      if (isPreview) {
        homeNode = (await itemService.getByPath(startPath)) || (await itemService.getByPath('/root/content/Home'));
      } else {
        homeNode = (await webItemService.getByPath(startPath)) || (await webItemService.getByPath('/root/content/Home'));
      }

      if (!homeNode) return [];

      let children = [];
      if (isPreview) {
        children = await itemService.getChildren(homeNode._id);
      } else {
        children = await webItemService.getChildren(homeNode._id);
      }

      return children
        .filter((c) => !isFolderItem(c, c.templateId))
        .map((c) => ({
          id: c._id.toString(),
          name: c.name,
          displayName: c.displayName || c.name,
          path: c.path,
          url: '/' + c.name.toLowerCase().replace(/\s+/g, '-'),
        }));
    } catch {
      return [];
    }
  }

  /**
   * Resolve Multilist field items strictly scoped to the companion `datasource` field ID.
   * Out-of-datasource items are skipped and logged; returns clean DTOs without internal IDs or Settings paths.
   * @param {string} fieldName
   * @param {object} contextFields
   * @param {object} ownerItem
   * @param {string} lang
   * @param {boolean} isPreview
   * @param {object} [options]
   * @returns {Promise<Array<object>>}
   */
  async resolveMultilistFieldItems(fieldName, contextFields = {}, ownerItem = null, lang = 'vi', isPreview = false, options = {}) {
    try {
      if (!fieldName) return [];

      // Determine datasourceId & fieldDef from options or template field definition
      let dsId = options.datasourceId ? String(options.datasourceId).trim() : '';
      let includeSubfolders = options.includeSubfolders !== false;
      let templateFilter = options.template || '';

      const findFieldDefInTemplate = (tplObj) => {
        if (!tplObj || !Array.isArray(tplObj.sections)) return null;
        for (const sec of tplObj.sections) {
          const fDef = (sec.fields || []).find((f) => f.name === fieldName);
          if (fDef) return fDef;
        }
        return null;
      };

      let fDef = null;
      if (ownerItem && ownerItem.templateId) {
        const tplId = ownerItem.templateId._id || ownerItem.templateId;
        const tpl = await Template.findById(tplId).select('sections').lean();
        fDef = findFieldDefInTemplate(tpl);
      }
      if (!fDef && options.rendering) {
        const compTplId = options.rendering.componentTemplate?._id || options.rendering.componentTemplate;
        if (compTplId) {
          const compTpl = await Template.findById(compTplId).select('sections').lean();
          fDef = findFieldDefInTemplate(compTpl);
        } else if (options.rendering.name) {
          const compTpl = await Template.findOne({ name: options.rendering.name }).select('sections').lean();
          fDef = findFieldDefInTemplate(compTpl);
        }
      }
      if (!fDef) {
        const fallbackTpl = await Template.findOne({ 'sections.fields': { $elemMatch: { name: fieldName, type: 'Multilist' } } })
          .select('sections')
          .lean();
        fDef = findFieldDefInTemplate(fallbackTpl);
      }

      const rawVal = contextFields[fieldName] !== undefined && contextFields[fieldName] !== ''
        ? contextFields[fieldName]
        : (fDef ? fDef.defaultValue : undefined);
      const selectedIds = parseMultilistValue(rawVal);
      if (selectedIds.length === 0) return [];

      if (!dsId && fDef) {
        const parsed = parseMultilistSource(fDef.source || '');
        const dsVal = parsed.datasource || fDef.config?.datasourceId || '';
        if (mongoose.Types.ObjectId.isValid(dsVal)) {
          dsId = dsVal;
        } else if (dsVal && contextFields[dsVal]) {
          dsId = String(contextFields[dsVal]).trim();
        }
        if (options.includeSubfolders === undefined) includeSubfolders = parsed.includeSubfolders;
        if (!templateFilter) templateFilter = parsed.template || fDef.config?.template || '';
      }

      if (!dsId || !mongoose.Types.ObjectId.isValid(dsId)) {
        logger.warn(`[SiteRenderer] items('${fieldName}') skipped: missing or invalid datasource on template`);
        return [];
      }

      const Model = isPreview ? Item : PublishedItem;
      const dsQuery = isPreview
        ? { _id: dsId, deleted: { $ne: true }, isDeleted: { $ne: true } }
        : { _id: dsId, isDeleted: { $ne: true } };
      const dsItem = await Model.findOne(dsQuery).select('_id').lean();
      if (!dsItem) {
        logger.warn(`[SiteRenderer] items('${fieldName}') skipped: datasource '${dsId}' not found in ${isPreview ? 'master' : 'web'}`);
        return [];
      }

      const validObjectIds = selectedIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (validObjectIds.length === 0) return [];

      const itemsQuery = isPreview
        ? { _id: { $in: validObjectIds }, deleted: { $ne: true }, isDeleted: { $ne: true } }
        : { _id: { $in: validObjectIds }, isDeleted: { $ne: true } };

      const docs = await Model.find(itemsQuery).lean();
      const docMap = new Map(docs.map((d) => [d._id.toString(), d]));

      let expectedTemplateId = null;
      if (templateFilter) {
        if (mongoose.Types.ObjectId.isValid(templateFilter)) {
          expectedTemplateId = templateFilter;
        } else {
          const escaped = templateFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const tplDoc = await Template.findOne({ name: { $regex: new RegExp(`^${escaped}$`, 'i') } }).select('_id').lean();
          if (tplDoc) expectedTemplateId = tplDoc._id.toString();
        }
      }

      const result = [];
      for (const id of validObjectIds) {
        const doc = docMap.get(id);
        if (!doc) {
          logger.warn(`[SiteRenderer] items('${fieldName}') skipped missing/unpublished item '${id}'`);
          continue;
        }

        const inScope = includeSubfolders
          ? Array.isArray(doc.ancestors) && doc.ancestors.some((a) => a.toString() === dsId)
          : doc.parentId && doc.parentId.toString() === dsId;

        if (!inScope) {
          logger.warn(`[SiteRenderer] items('${fieldName}') skipped item '${id}' outside datasource '${dsId}'`);
          continue;
        }

        if (expectedTemplateId && doc.templateId && doc.templateId.toString() !== expectedTemplateId) {
          logger.warn(`[SiteRenderer] items('${fieldName}') skipped item '${id}' with non-matching template`);
          continue;
        }

        const resolved = isPreview
          ? await versionService.resolveFields(doc, lang, doc.version || 1)
          : await webItemService.resolveFields(doc, lang);

        // Return clean DTO only (never expose internal _id, path, or Settings metadata)
        result.push({ ...(resolved.fields || {}) });
      }

      return result;
    } catch (err) {
      logger.warn(`[SiteRenderer] items('${fieldName}') error: ${err.message}`);
      return [];
    }
  }
}

module.exports = new SiteRenderer();
