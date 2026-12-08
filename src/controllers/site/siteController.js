const path = require('path');
const ejs = require('ejs');
const siteResolver = require('../../services/siteResolver');
const siteRenderer = require('../../services/siteRenderer');
const siteSettingsService = require('../../services/siteSettingsService');
const PublishedItem = require('../../models/PublishedItem');
const Template = require('../../models/Template');
const { isFolderItem } = require('../../config/icons');
const { NotFoundError } = require('../../utils/errors');
const logger = require('../../utils/logger');
const env = require('../../config/env');
const branding = require('../../config/branding');
const sitePaths = require('../../config/sitePaths');

const VIEWS_SITE_DIR = sitePaths.VIEWS_DIR;

class SiteController {
  /**
   * Main Public Site Request Handler (GET / and GET /*)
   */
  async renderPage(req, res, next) {
    // 1. Method check: only GET and HEAD are allowed on public pages
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return res.status(405).send('Method Not Allowed');
    }

    // 2. Collision guard: System and admin routes must never fall through here
    const p = req.path.toLowerCase();
    if (
      p.startsWith('/admin') ||
      p.startsWith('/api') ||
      p.startsWith('/media') ||
      p.startsWith('/health')
    ) {
      return next();
    }

    try {
      const siteContext = req.siteContext || null;
      const siteKey = siteContext?.key || 'default';

      // 2.5. Check custom 301/302 Redirect Rules (SEO Redirect Manager - scoped by siteKey)
      const matchedRedirect = await siteSettingsService.matchRedirect(req.path, siteKey);
      if (matchedRedirect && matchedRedirect.targetUrl) {
        return res.redirect(matchedRedirect.statusCode || 301, matchedRedirect.targetUrl);
      }

      // 3. Resolve URL to published item scoped to current siteContext
      const resolution = await siteResolver.resolve(req.path, { siteContext });

      // Handle 301 Redirect for trailing slashes or aliases
      if (resolution.redirect) {
        return res.redirect(resolution.statusCode || 301, resolution.redirect);
      }

      const { item, lang } = resolution;

      // 4. Render HTML
      const { html, etag } = await siteRenderer.render(item, lang, { req, res, siteContext });

      // 5. ETag / 304 Handling
      if (etag) {
        res.setHeader('ETag', etag);
        if (req.headers['if-none-match'] === etag) {
          return res.status(304).end();
        }
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.send(html);
    } catch (err) {
      if (err instanceof NotFoundError || err.statusCode === 404) {
        return this.render404(req, res, err.message);
      }

      logger.error(`[SiteController] Rendering error on ${req.path}: ${err.message}`, {
        path: req.path,
        stack: err.stack,
      });

      return this.render500(req, res, err);
    }
  }

  /**
   * Render custom 404 Not Found Page for Site
   */
  async render404(req, res, message = 'Trang bạn yêu cầu không tồn tại hoặc đã bị gỡ bỏ.') {
    // Record 404 hit asynchronously for SEO 404 Monitor (never blocks response)
    if (req && req.path && siteSettingsService && typeof siteSettingsService.recordNotFound === 'function') {
      siteSettingsService.recordNotFound(req.path, {
        referrer: typeof req.get === 'function' ? req.get('referer') || '' : '',
        userAgent: typeof req.get === 'function' ? req.get('user-agent') || '' : '',
        siteKey: req.siteContext?.key || 'default',
      }).catch(() => {});
    }

    try {
      const viewPath = path.resolve(VIEWS_SITE_DIR, 'errors/404.ejs');
      const fallbackPath = path.resolve(VIEWS_SITE_DIR, '404.ejs');
      const fileToRender = require('fs').existsSync(viewPath) ? viewPath : fallbackPath;

      const html = await ejs.renderFile(fileToRender, {
        title: '404 - Trang Không Tồn Tại',
        message,
        url: req.path,
        lang: 'vi',
      });

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(404).send(html);
    } catch {
      return res.status(404).send('<h1>404 - Trang Không Tồn Tại</h1><p>Nội dung này không tồn tại trên hệ thống.</p>');
    }
  }

  /**
   * Render custom 500 Server Error Page for Site
   */
  async render500(req, res, err) {
    try {
      const viewPath = path.resolve(VIEWS_SITE_DIR, 'errors/500.ejs');
      if (require('fs').existsSync(viewPath)) {
        const html = await ejs.renderFile(viewPath, {
          title: '500 - Lỗi Máy Chủ Nội Bộ',
          message: 'Hệ thống đang gặp sự cố tạm thời khi xử lý yêu cầu của bạn.',
          error: env.isDev ? err : null,
          url: req.path,
          lang: 'vi',
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(500).send(html);
      }
    } catch {
      // Fallback below
    }

    return res.status(500).send('<h1>500 - Lỗi Máy Chủ Nội Bộ</h1><p>Đã xảy ra lỗi trong quá trình kết xuất trang.</p>');
  }

  /**
   * Serve dynamic robots.txt (Multi-Site aware)
   */
  async getRobotsTxt(req, res) {
    const host = req.get('host') || 'localhost:4000';
    const protocol = (req.headers?.['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const disallowAll = Boolean(req.siteContext?.robotsDisallowAll);
    const content = disallowAll
      ? ['User-agent: *', 'Disallow: /'].join('\n')
      : [
          'User-agent: *',
          'Allow: /',
          'Disallow: /admin/',
          'Disallow: /api/',
          '',
          `Sitemap: ${protocol}://${host}/sitemap.xml`,
        ].join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(content);
  }

  /**
   * Serve dynamic sitemap.xml strictly scoped to current SiteContext
   */
  async getSitemapXml(req, res, next) {
    try {
      const host = req.get('host') || 'localhost:4000';
      const protocol = (req.headers?.['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
      const baseUrl = `${protocol}://${host}`;

      const siteRootPath = req.siteContext?.rootPath || branding.PATHS.CONTENT || '/root/content';
      const siteStartPath = req.siteContext?.startItemPath || branding.PATHS.HOME || '/root/content/Home';
      const escapedRootLower = siteRootPath.toLowerCase().replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');

      // Query only published pages strictly inside this site's rootPath using B-tree indexed pathLower prefix
      const contentPattern = new RegExp(`^${escapedRootLower}(/|$)`);
      const publishedPages = await PublishedItem.find({
        pathLower: { $regex: contentPattern },
        isDeleted: { $ne: true },
      }).lean();

      const urls = [
        `  <url>\n    <loc>${baseUrl}/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
      ];

      const tplIds = Array.from(new Set(publishedPages.map((p) => p.templateId?.toString()).filter(Boolean)));
      const tpls = tplIds.length > 0 ? await Template.find({ _id: { $in: tplIds } }).select('_id name displayName path').lean() : [];
      const tplMap = new Map(tpls.map((t) => [t._id.toString(), t]));

      const rootLower = siteRootPath.toLowerCase();
      const startLower = siteStartPath.toLowerCase();

      for (const item of publishedPages) {
        const pLower = (item.path || '').toLowerCase();
        if (pLower === startLower || pLower === rootLower) continue;

        const tpl = item.templateId ? tplMap.get(item.templateId.toString()) : null;
        const tplPath = (tpl?.path || '').toLowerCase();
        const templatesRoot = (branding.PATHS.TEMPLATES || '/root/templates').toLowerCase();
        if (
          isFolderItem(item, tpl) ||
          tplPath.startsWith(`${templatesRoot}/project/data`) ||
          tplPath.startsWith(`${templatesRoot}/feature/settings`)
        ) {
          continue;
        }

        // Compute clean relative URL path from startItemPath or rootPath
        let rel = '';
        if (pLower.startsWith(`${startLower}/`)) {
          rel = item.path.slice(siteStartPath.length);
        } else if (pLower.startsWith(`${rootLower}/`)) {
          rel = item.path.slice(siteRootPath.length);
        } else {
          rel = `/${item.name}`;
        }

        const slugPath = rel
          .split('/')
          .filter(Boolean)
          .map((seg) => encodeURIComponent(seg.toLowerCase().replace(/\s+/g, '-')))
          .join('/');

        if (!slugPath) continue;

        const lastMod = item.publishedAt
          ? new Date(item.publishedAt).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0];

        urls.push(`  <url>\n    <loc>${baseUrl}/${slugPath}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`);
      }

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        urls.join('\n'),
        '</urlset>',
      ].join('\n');

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(xml);
    } catch (err) {
      return next(err);
    }
  }
}

module.exports = new SiteController();

