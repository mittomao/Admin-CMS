'use strict';

const NavigationMenu = require('../models/NavigationMenu');
const renderCache = require('../utils/renderCache');
const logger = require('../utils/logger');

const CACHE_TTL_MS = 60 * 1000;
let publicMenusCache = { data: null, expiresAt: 0 };

function sanitizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '/';
  if (/^(javascript|data|vbscript):/i.test(s)) return '#';
  if (s.startsWith('/') || s.startsWith('#') || s.startsWith('http://') || s.startsWith('https://') || s.startsWith('mailto:') || s.startsWith('tel:')) {
    return s.slice(0, 500);
  }
  return '/' + s.slice(0, 499);
}

function sanitizeMenuItems(rawItems, depth = 0) {
  if (!Array.isArray(rawItems) || depth > 2) return [];
  const clean = [];
  for (let i = 0; i < rawItems.length && clean.length < 50; i++) {
    const node = rawItems[i];
    if (!node || typeof node !== 'object') continue;
    const label = String(node.label || '').trim().slice(0, 120);
    if (!label) continue;
    clean.push({
      id: String(node.id || `m_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 60),
      label,
      url: sanitizeUrl(node.url),
      target: node.target === '_blank' ? '_blank' : '_self',
      children: sanitizeMenuItems(node.children || [], depth + 1),
    });
  }
  return clean;
}

const menuService = {
  invalidateCache() {
    publicMenusCache = { data: null, expiresAt: 0 };
    if (renderCache && typeof renderCache.clear === 'function') {
      renderCache.clear();
    }
  },

  async ensureDefaultMenus() {
    const count = await NavigationMenu.countDocuments({});
    if (count > 0) return;

    await NavigationMenu.insertMany([
      {
        slug: 'header',
        name: 'Menu Chính (Header)',
        description: 'Thanh điều hướng chính ở đầu trang website (hỗ trợ menu con cấp 2). Nếu để trống, website sẽ tự động lấy từ cây Content.',
        items: [],
        isActive: true,
        updatedBy: 'system',
      },
      {
        slug: 'footer',
        name: 'Menu Chân trang (Footer)',
        description: 'Danh sách liên kết nhanh hiển thị ở cuối trang website.',
        items: [],
        isActive: true,
        updatedBy: 'system',
      },
    ]).catch(() => {});
  },

  async listMenus() {
    await this.ensureDefaultMenus();
    return NavigationMenu.find({}).sort({ slug: 1 }).lean();
  },

  async createMenu({ slug, name, description = '' }, username = 'admin') {
    const cleanSlug = String(slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    const cleanName = String(name || '').trim().slice(0, 120);
    if (!cleanSlug || cleanSlug.length < 2) {
      throw new Error('Mã định danh (slug) menu phải có ít nhất 2 ký tự (a-z, 0-9, -, _).');
    }
    if (!cleanName) {
      throw new Error('Tên menu không được để trống.');
    }

    const exists = await NavigationMenu.findOne({ slug: cleanSlug }).lean();
    if (exists) {
      throw new Error(`Menu với mã "${cleanSlug}" đã tồn tại.`);
    }

    const doc = await NavigationMenu.create({
      slug: cleanSlug,
      name: cleanName,
      description: String(description || '').trim().slice(0, 300),
      items: [],
      isActive: true,
      updatedBy: username,
    });
    this.invalidateCache();
    return doc;
  },

  async saveMenu(slug, { name, description, isActive, items }, username = 'admin') {
    const menu = await NavigationMenu.findOne({ slug: String(slug || '').toLowerCase().trim() });
    if (!menu) throw new Error('Không tìm thấy menu cần lưu.');

    if (name !== undefined && String(name).trim()) {
      menu.name = String(name).trim().slice(0, 120);
    }
    if (description !== undefined) {
      menu.description = String(description || '').trim().slice(0, 300);
    }
    if (isActive !== undefined) {
      menu.isActive = isActive === true || isActive === 'on' || isActive === 'true';
    }
    if (items !== undefined) {
      let parsed = items;
      if (typeof items === 'string') {
        try {
          parsed = JSON.parse(items);
        } catch {
          throw new Error('Dữ liệu cấu trúc menu không hợp lệ.');
        }
      }
      menu.items = sanitizeMenuItems(parsed);
      menu.markModified('items');
    }
    menu.updatedBy = username;
    await menu.save();
    this.invalidateCache();
    return menu;
  },

  async deleteMenu(slug) {
    const cleanSlug = String(slug || '').toLowerCase().trim();
    if (cleanSlug === 'header' || cleanSlug === 'footer') {
      throw new Error('Không thể xóa menu mặc định "header" hoặc "footer". Bạn có thể xóa các mục bên trong nếu muốn.');
    }
    const deleted = await NavigationMenu.findOneAndDelete({ slug: cleanSlug });
    if (!deleted) throw new Error('Không tìm thấy menu cần xóa.');
    this.invalidateCache();
    return deleted;
  },

  async getPublicMenus() {
    if (publicMenusCache.data && Date.now() < publicMenusCache.expiresAt) {
      return publicMenusCache.data;
    }

    try {
      const docs = await NavigationMenu.find({ isActive: true }).lean();
      const map = {};
      for (const doc of docs) {
        map[doc.slug] = Array.isArray(doc.items) ? doc.items : [];
      }
      publicMenusCache = { data: map, expiresAt: Date.now() + CACHE_TTL_MS };
      return map;
    } catch (err) {
      logger.debug(`[MenuService] Public menus lookup skipped: ${err.message}`);
      return {};
    }
  },
};

module.exports = menuService;
