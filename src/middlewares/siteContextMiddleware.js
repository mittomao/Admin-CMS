'use strict';

const siteContextService = require('../services/siteContextService');
const logger = require('../utils/logger');

/**
 * Resolve req.siteContext from incoming hostname (Multi-Site Host Routing)
 * Only mounted on public site routes (never blocks /admin, /api, /media, /health).
 */
async function siteContextMiddleware(req, res, next) {
  try {
    const p = (req.path || '').toLowerCase();
    if (
      p.startsWith('/admin') ||
      p.startsWith('/api') ||
      p.startsWith('/media') ||
      p.startsWith('/health') ||
      p.startsWith('/ready')
    ) {
      return next();
    }

    const siteContext = await siteContextService.resolveByRequest(req);
    req.siteContext = siteContext;
    res.locals.site = siteContext;

    if (siteContext && siteContext.isActive === false) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Retry-After', '300');
      return res.status(503).send(
        `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${siteContext.name} - Tạm ngưng hoạt động</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;"><div style="text-align:center;max-width:460px;padding:32px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;"><h1 style="margin:0 0 8px;font-size:1.4rem;">Website đang tạm bảo trì</h1><p style="margin:0;color:#64748b;font-size:0.95rem;">Trang <strong>${siteContext.name}</strong> hiện đang tạm ngưng phục vụ. Vui lòng quay lại sau ít phút.</p></div></body></html>`
      );
    }

    return next();
  } catch (err) {
    logger.warn(`[SiteContextMiddleware] Fallback to virtual default: ${err.message}`);
    req.siteContext = siteContextService.buildVirtualDefaultSite(req.hostname || '');
    res.locals.site = req.siteContext;
    return next();
  }
}

module.exports = siteContextMiddleware;
