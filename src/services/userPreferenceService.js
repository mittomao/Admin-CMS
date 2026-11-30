const mongoose = require('mongoose');
const UserPreference = require('../models/UserPreference');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');
const aclService = require('./aclService');
const { resolveItemIcon, getIconUrl } = require('../config/icons');
const { ValidationError } = require('../utils/errors');

const MAX_FAVORITES = 50;
const MAX_RECENT_ITEMS = 20;

const userPreferenceService = {
  MAX_FAVORITES,
  MAX_RECENT_ITEMS,

  /**
   * Resolve repository model based on database mode
   */
  getRepo(db = 'master') {
    return db === 'web' ? PublishedItem : Item;
  },

  /**
   * Get or create UserPreference document for a user
   */
  async getOrCreate(userId) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError('Invalid userId for UserPreference.');
    }
    const uid = new mongoose.Types.ObjectId(userId);
    let pref = await UserPreference.findOne({ userId: uid });
    if (!pref) {
      pref = await UserPreference.create({ userId: uid, favorites: [], recentItems: [] });
    }
    return pref;
  },

  /**
   * Record an item as recently opened by the user (deduplicated, newest first, max 20)
   */
  async recordRecentItem(userId, itemId) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return null;
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) return null;

    const pref = await this.getOrCreate(userId);
    const idStr = itemId.toString();

    const filtered = (pref.recentItems || []).filter(
      (entry) => entry.itemId && entry.itemId.toString() !== idStr
    );

    const updated = [
      { itemId: new mongoose.Types.ObjectId(itemId), openedAt: new Date() },
      ...filtered,
    ].slice(0, MAX_RECENT_ITEMS);

    pref.recentItems = updated;
    await pref.save();
    return pref.recentItems;
  },

  /**
   * Get recently opened items for user, filtered by read ACL (no N+1)
   */
  async getRecentItems(user, db = 'master') {
    const userId = user && (user._id || user.id);
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return [];

    const pref = await UserPreference.findOne({ userId: new mongoose.Types.ObjectId(userId) }).lean();
    if (!pref || !Array.isArray(pref.recentItems) || pref.recentItems.length === 0) {
      return [];
    }

    const orderedIds = pref.recentItems.map((e) => e.itemId).filter(Boolean);
    if (orderedIds.length === 0) return [];

    const Repo = this.getRepo(db);
    const docs = await Repo.find({
      _id: { $in: orderedIds },
      isDeleted: { $ne: true },
      deleted: { $ne: true },
    })
      .select('_id name displayName path icon templateId ancestors')
      .populate('templateId', 'name displayName icon')
      .lean();

    const readableDocs = await aclService.filterReadable(user, docs);
    const docMap = new Map(readableDocs.map((d) => [d._id.toString(), d]));

    const results = [];
    for (const entry of pref.recentItems) {
      const doc = entry.itemId ? docMap.get(entry.itemId.toString()) : null;
      if (!doc) continue;
      const iconKey = resolveItemIcon(doc, doc.templateId);
      results.push({
        _id: doc._id.toString(),
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path,
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        openedAt: entry.openedAt,
      });
    }

    return results;
  },

  /**
   * Check whether itemId is in user's favorites
   */
  async isFavorite(userId, itemId) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return false;
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) return false;

    const pref = await UserPreference.findOne({
      userId: new mongoose.Types.ObjectId(userId),
      'favorites.itemId': new mongoose.Types.ObjectId(itemId),
    })
      .select('_id')
      .lean();

    return !!pref;
  },

  /**
   * Get user's favorites list with availability & read ACL check (never leaks unreadable item names)
   */
  async getFavorites(user, db = 'master') {
    const userId = user && (user._id || user.id);
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return [];

    const pref = await UserPreference.findOne({ userId: new mongoose.Types.ObjectId(userId) }).lean();
    if (!pref || !Array.isArray(pref.favorites) || pref.favorites.length === 0) {
      return [];
    }

    const sortedFavs = [...pref.favorites].sort((a, b) => (a.order || 0) - (b.order || 0));
    const itemIds = sortedFavs.map((f) => f.itemId).filter(Boolean);

    const Repo = this.getRepo(db);
    const docs = await Repo.find({
      _id: { $in: itemIds },
      isDeleted: { $ne: true },
      deleted: { $ne: true },
    })
      .select('_id name displayName path icon templateId ancestors')
      .populate('templateId', 'name displayName icon')
      .lean();

    const readableDocs = await aclService.filterReadable(user, docs);
    const readableMap = new Map(readableDocs.map((d) => [d._id.toString(), d]));

    return sortedFavs.map((fav) => {
      const idStr = fav.itemId.toString();
      const doc = readableMap.get(idStr);
      if (!doc) {
        return {
          itemId: idStr,
          available: false,
          displayName: 'Không khả dụng',
          path: '',
          icon: 'alert-circle',
          iconUrl: getIconUrl('page'),
          addedAt: fav.addedAt,
          order: fav.order,
        };
      }
      const iconKey = resolveItemIcon(doc, doc.templateId);
      return {
        itemId: idStr,
        available: true,
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path,
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        addedAt: fav.addedAt,
        order: fav.order,
      };
    });
  },

  /**
   * Add item to user's favorites (max 50, requires read permission)
   */
  async addFavorite(user, itemId, db = 'master') {
    const userId = user && (user._id || user.id);
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError('Invalid user.');
    }
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ValidationError('Invalid itemId.');
    }

    const Repo = this.getRepo(db);
    const item = await Repo.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      isDeleted: { $ne: true },
      deleted: { $ne: true },
    }).lean();

    if (!item) {
      throw new ValidationError('Item not found.');
    }

    const canRead = await aclService.canPerform(user, item, 'read');
    if (!canRead) {
      throw new ValidationError('Bạn không có quyền đọc item này.');
    }

    const pref = await this.getOrCreate(userId);
    const idStr = itemId.toString();
    const existing = (pref.favorites || []).find(
      (f) => f.itemId && f.itemId.toString() === idStr
    );
    if (existing) {
      return pref.favorites;
    }

    if ((pref.favorites || []).length >= MAX_FAVORITES) {
      throw new ValidationError(`Danh sách yêu thích đã đạt giới hạn tối đa ${MAX_FAVORITES} mục.`);
    }

    const maxOrder = (pref.favorites || []).reduce((max, f) => Math.max(max, f.order || 0), -1);
    pref.favorites.push({
      itemId: new mongoose.Types.ObjectId(itemId),
      addedAt: new Date(),
      order: maxOrder + 1,
    });
    await pref.save();
    return pref.favorites;
  },

  /**
   * Remove item from user's favorites
   */
  async removeFavorite(userId, itemId) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError('Invalid user.');
    }
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ValidationError('Invalid itemId.');
    }

    const pref = await this.getOrCreate(userId);
    const idStr = itemId.toString();
    pref.favorites = (pref.favorites || []).filter(
      (f) => f.itemId && f.itemId.toString() !== idStr
    );
    // Re-normalize order
    pref.favorites.forEach((f, idx) => {
      f.order = idx;
    });
    await pref.save();
    return pref.favorites;
  },

  /**
   * Reorder user's favorites based on ordered array of itemIds
   */
  async reorderFavorites(userId, orderedItemIds = []) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError('Invalid user.');
    }
    if (!Array.isArray(orderedItemIds)) {
      throw new ValidationError('orderedItemIds must be an array.');
    }

    const pref = await this.getOrCreate(userId);
    const favMap = new Map(
      (pref.favorites || []).map((f) => [f.itemId.toString(), f])
    );

    const newFavorites = [];
    const seen = new Set();

    for (const rawId of orderedItemIds) {
      const idStr = String(rawId);
      if (favMap.has(idStr) && !seen.has(idStr)) {
        seen.add(idStr);
        const entry = favMap.get(idStr);
        entry.order = newFavorites.length;
        newFavorites.push(entry);
      }
    }

    // Append any remaining favorites not included in orderedItemIds
    for (const [idStr, entry] of favMap.entries()) {
      if (!seen.has(idStr)) {
        entry.order = newFavorites.length;
        newFavorites.push(entry);
      }
    }

    pref.favorites = newFavorites;
    await pref.save();
    return pref.favorites;
  },
};

module.exports = userPreferenceService;
