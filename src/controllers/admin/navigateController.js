const mongoose = require('mongoose');
const navigateService = require('../../services/navigateService');
const userPreferenceService = require('../../services/userPreferenceService');
const referenceService = require('../../services/referenceService');
const itemService = require('../../services/itemService');
const aclService = require('../../services/aclService');
const Item = require('../../models/Item');
const PublishedItem = require('../../models/PublishedItem');

const navigateController = {
  /**
   * GET /api/navigate/context?itemId=&db=&lang=
   */
  async getContext(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const { itemId, db = 'master', lang = 'vi' } = req.query;
      const context = await navigateService.getContext(user, itemId, db, lang);
      res.json({ success: true, data: context });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/me/recent?db=
   */
  async getRecentItems(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const db = itemService.validateDb(req.query.db || 'master');
      if (db === 'web') {
        const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
        if (!canReadWeb) {
          return res.status(403).json({ success: false, message: 'Forbidden: Web database read not permitted.' });
        }
      }
      const items = await userPreferenceService.getRecentItems(user, db);
      res.json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/me/recent
   * Body: { itemId, db }
   */
  async recordRecentItem(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const userId = user && (user._id || user.id);
      const { itemId, db = 'master' } = req.body || {};

      if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
        return res.status(400).json({ success: false, message: 'Invalid itemId.' });
      }

      const cleanDb = itemService.validateDb(db);
      if (cleanDb === 'web') {
        const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
        if (!canReadWeb) {
          return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
      }

      const Repo = cleanDb === 'web' ? PublishedItem : Item;
      const item = await Repo.findOne({
        _id: new mongoose.Types.ObjectId(itemId),
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      })
        .select('_id ancestors')
        .lean();

      if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found.' });
      }

      const canRead = await aclService.canPerform(user, item, 'read');
      if (!canRead) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have read access to this item.' });
      }

      await userPreferenceService.recordRecentItem(userId, itemId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/items/:id/subitems?db=&limit=&cursor=
   */
  async getSubitems(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const { id } = req.params;
      const { db = 'master', limit = 50, cursor = 0 } = req.query;
      const data = await navigateService.getSubitems(user, id, { db, limit, cursor });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/me/favorites?db=
   */
  async getFavorites(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const db = itemService.validateDb(req.query.db || 'master');
      if (db === 'web') {
        const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
        if (!canReadWeb) {
          return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
      }
      const items = await userPreferenceService.getFavorites(user, db);
      res.json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/me/favorites
   */
  async addFavorite(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const { itemId, db = 'master' } = req.body || {};
      const cleanDb = itemService.validateDb(db);
      if (cleanDb === 'web') {
        const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
        if (!canReadWeb) {
          return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
      }
      const favorites = await userPreferenceService.addFavorite(user, itemId, cleanDb);
      res.json({ success: true, data: favorites });
    } catch (error) {
      next(error);
    }
  },

  /**
   * DELETE /api/me/favorites/:itemId
   */
  async removeFavorite(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const userId = user && (user._id || user.id);
      const { itemId } = req.params;
      const favorites = await userPreferenceService.removeFavorite(userId, itemId);
      res.json({ success: true, data: favorites });
    } catch (error) {
      next(error);
    }
  },

  /**
   * PUT /api/me/favorites/order
   */
  async reorderFavorites(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const userId = user && (user._id || user.id);
      const { orderedItemIds } = req.body || {};
      const favorites = await userPreferenceService.reorderFavorites(userId, orderedItemIds);
      res.json({ success: true, data: favorites });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/items/:id/links?direction=in|out&db=&cursor=&limit=
   */
  async getItemLinks(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const { id } = req.params;
      const { direction = 'in', db = 'master', cursor = 0, limit = 50 } = req.query;
      const cleanDb = itemService.validateDb(db);

      if (cleanDb === 'web') {
        const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
        if (!canReadWeb) {
          return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
      }

      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid item id.' });
      }

      const Repo = cleanDb === 'web' ? PublishedItem : Item;
      const item = await Repo.findOne({
        _id: new mongoose.Types.ObjectId(id),
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      }).lean();

      if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found.' });
      }

      const canRead = await aclService.canPerform(user, item, 'read');
      if (!canRead) {
        return res.status(403).json({ success: false, message: 'Forbidden.' });
      }

      const dir = direction === 'out' ? 'out' : 'in';
      const result = await referenceService.getLinksPaginated(user, item, dir, {
        db: cleanDb,
        cursor,
        limit,
      });
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/search
   */
  async advancedSearch(req, res, next) {
    try {
      const user = req.user || req.session?.user;
      const result = await navigateService.advancedSearch(user, req.query);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/navigate/search-meta
   */
  async getSearchMeta(req, res, next) {
    try {
      const meta = await navigateService.getSearchMetadata();
      res.json({ success: true, data: meta });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = navigateController;
