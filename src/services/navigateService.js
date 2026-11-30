const mongoose = require('mongoose');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');
const Template = require('../models/Template');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const aclService = require('./aclService');
const userPreferenceService = require('./userPreferenceService');
const referenceService = require('./referenceService');
const itemService = require('./itemService');
const languageService = require('./languageService');
const branding = require('../config/branding');
const sitePaths = require('../config/sitePaths');
const { resolveItemIcon, getIconUrl } = require('../config/icons');
const { NotFoundError, ForbiddenError, ValidationError } = require('../utils/errors');

const navigateService = {
  /**
   * Resolve Home (Start) item ID from siteConfig with safe fallback to Content root
   */
  async resolveHomeItem(user, db = 'master') {
    const Repo = db === 'web' ? PublishedItem : Item;
    const siteConfig = sitePaths.resolveSiteConfig() || {};
    const startPath = siteConfig.startItemPath || `${branding.PATHS.CONTENT}/Home`;

    const startItem = await Repo.findOne({
      path: startPath,
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id name displayName path ancestors')
      .lean();

    if (startItem && (await aclService.canPerform(user, startItem, 'read'))) {
      return { homeItemId: startItem._id.toString(), isHomeFallback: false };
    }

    const contentRoot = await Repo.findOne({
      path: branding.PATHS.CONTENT,
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id name displayName path ancestors')
      .lean();

    if (contentRoot && (await aclService.canPerform(user, contentRoot, 'read'))) {
      return { homeItemId: contentRoot._id.toString(), isHomeFallback: true };
    }

    return { homeItemId: null, isHomeFallback: true };
  },

  /**
   * Single context endpoint for NAVIGATE ribbon tab state & badges (no N+1)
   */
  async getContext(user, itemId, db = 'master', _lang = 'vi') {
    const cleanDb = itemService.validateDb(db);

    if (cleanDb === 'web') {
      const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
      if (!canReadWeb) {
        throw new ForbiddenError('Bạn không có quyền truy cập Web database.');
      }
    }

    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ValidationError('itemId không hợp lệ.');
    }

    const Repo = cleanDb === 'web' ? PublishedItem : Item;
    const item = await Repo.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id name displayName path parentId ancestors templateId presentation fields sharedFields languages')
      .lean();

    if (!item) {
      throw new NotFoundError('Item không tồn tại.');
    }

    const canRead = await aclService.canPerform(user, item, 'read');
    if (!canRead) {
      throw new ForbiddenError('Bạn không có quyền xem item này.');
    }

    // Check write permission for Save button
    const canSave =
      cleanDb === 'master' ? await aclService.canPerform(user, item, 'item:write') : false;

    // Check Up navigation permission (parent must exist and be readable)
    let parentId = item.parentId ? item.parentId.toString() : null;
    let canNavigateUp = false;
    if (parentId && item.path !== branding.PATHS.ROOT) {
      const parentItem = await Repo.findOne({
        _id: new mongoose.Types.ObjectId(parentId),
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      })
        .select('_id ancestors')
        .lean();

      if (parentItem && (await aclService.canPerform(user, parentItem, 'read'))) {
        canNavigateUp = true;
      } else {
        parentId = null;
      }
    } else {
      parentId = null;
    }

    // Count readable direct subitems (1 query + 1 batch ACL check)
    const rawChildren = await Repo.find({
      parentId: item._id,
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id ancestors')
      .lean();
    const readableChildren = await aclService.filterReadable(user, rawChildren);
    const subitemsCount = readableChildren.length;

    // Check favorite status, resolve home item, and count readable links
    const userId = user && (user._id || user.id);
    const [isFavorite, homeInfo, incomingLinks, outgoingLinks] = await Promise.all([
      userPreferenceService.isFavorite(userId, item._id),
      this.resolveHomeItem(user, cleanDb),
      referenceService.findIncomingLinksForUser(user, item, cleanDb),
      referenceService.findOutgoingLinksForUser(user, item, cleanDb),
    ]);

    return {
      itemId: item._id.toString(),
      db: cleanDb,
      canSave,
      canNavigateUp,
      parentId,
      subitemsCount,
      isFavorite,
      referrersCount: incomingLinks.length,
      linksCount: outgoingLinks.length,
      homeItemId: homeInfo.homeItemId,
      isHomeFallback: homeInfo.isHomeFallback,
    };
  },

  /**
   * Get direct readable subitems of an item sorted by sortOrder (no N+1)
   */
  async getSubitems(user, itemId, { db = 'master', limit = 50, cursor = 0 } = {}) {
    const cleanDb = itemService.validateDb(db);
    if (cleanDb === 'web') {
      const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
      if (!canReadWeb) {
        throw new ForbiddenError('Bạn không có quyền truy cập Web database.');
      }
    }

    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ValidationError('itemId không hợp lệ.');
    }

    const Repo = cleanDb === 'web' ? PublishedItem : Item;
    const parentItem = await Repo.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id ancestors')
      .lean();

    if (!parentItem) {
      throw new NotFoundError('Item không tồn tại.');
    }
    if (!(await aclService.canPerform(user, parentItem, 'read'))) {
      throw new ForbiddenError('Bạn không có quyền xem item này.');
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 50);
    const offset = Math.max(parseInt(cursor, 10) || 0, 0);

    const children = await Repo.find({
      parentId: parentItem._id,
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .sort({ sortOrder: 1, name: 1 })
      .select('_id name displayName path icon templateId ancestors sortOrder')
      .populate('templateId', 'name displayName icon')
      .lean();

    const readable = await aclService.filterReadable(user, children);
    const totalCount = readable.length;
    const sliced = readable.slice(offset, offset + safeLimit);
    const hasMore = offset + safeLimit < totalCount;
    const nextCursor = hasMore ? offset + safeLimit : null;

    // Batch check whether sliced items have children (1 query via aggregation)
    const slicedIds = sliced.map((c) => c._id);
    const childCountsMap = new Map();
    if (slicedIds.length > 0) {
      const counts = await Repo.aggregate([
        {
          $match: {
            parentId: { $in: slicedIds },
            deleted: { $ne: true },
            isDeleted: { $ne: true },
          },
        },
        { $group: { _id: '$parentId', count: { $sum: 1 } } },
      ]);
      for (const c of counts) {
        childCountsMap.set(c._id.toString(), c.count);
      }
    }

    const items = sliced.map((doc) => {
      const iconKey = resolveItemIcon(doc, doc.templateId);
      return {
        _id: doc._id.toString(),
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path,
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        childCount: childCountsMap.get(doc._id.toString()) || 0,
      };
    });

    return { items, totalCount, hasMore, nextCursor };
  },

  /**
   * Structured Advanced Search with ReDoS protection, ACL filtering & pagination
   */
  async advancedSearch(user, params = {}) {
    const cleanDb = itemService.validateDb(params.db || 'master');
    if (cleanDb === 'web') {
      const canReadWeb = await aclService.canPerform(user, null, 'database:web:read');
      if (!canReadWeb) {
        throw new ForbiddenError('Bạn không có quyền truy cập Web database.');
      }
    }

    const Repo = cleanDb === 'web' ? PublishedItem : Item;
    const queryFilter = {
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    };

    // 1. Keyword filter (escaped regex, max 100 chars)
    const rawQ = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
    if (rawQ) {
      const escaped = rawQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      queryFilter.$or = [{ name: regex }, { displayName: regex }, { path: regex }];
    }

    // 2. Template filter
    if (params.templateId && mongoose.Types.ObjectId.isValid(params.templateId)) {
      queryFilter.templateId = new mongoose.Types.ObjectId(params.templateId);
    }

    // 3. Location (subtree) filter
    if (params.locationId && mongoose.Types.ObjectId.isValid(params.locationId)) {
      const locId = new mongoose.Types.ObjectId(params.locationId);
      const locCondition = [{ _id: locId }, { ancestors: locId }];
      if (queryFilter.$or) {
        queryFilter.$and = [{ $or: queryFilter.$or }, { $or: locCondition }];
        delete queryFilter.$or;
      } else {
        queryFilter.$or = locCondition;
      }
    }

    // 4. Language & Workflow State filters
    if (params.lang && typeof params.lang === 'string' && params.lang.trim()) {
      queryFilter['languages.code'] = params.lang.trim().toLowerCase();
    }
    if (params.workflowState && mongoose.Types.ObjectId.isValid(params.workflowState)) {
      queryFilter['languages.versions.workflowState'] = new mongoose.Types.ObjectId(params.workflowState);
    }

    // 5. Updated By & Date Range filters
    if (params.updatedBy && mongoose.Types.ObjectId.isValid(params.updatedBy)) {
      queryFilter.updatedBy = new mongoose.Types.ObjectId(params.updatedBy);
    }
    if (params.updatedFrom || params.updatedTo) {
      queryFilter.updatedAt = {};
      if (params.updatedFrom) {
        const dFrom = new Date(params.updatedFrom);
        if (!Number.isNaN(dFrom.getTime())) queryFilter.updatedAt.$gte = dFrom;
      }
      if (params.updatedTo) {
        const dTo = new Date(params.updatedTo);
        if (!Number.isNaN(dTo.getTime())) {
          dTo.setHours(23, 59, 59, 999);
          queryFilter.updatedAt.$lte = dTo;
        }
      }
      if (Object.keys(queryFilter.updatedAt).length === 0) {
        delete queryFilter.updatedAt;
      }
    }

    const page = Math.max(parseInt(params.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(params.limit, 10) || 20, 1), 50);

    const candidates = await Repo.find(queryFilter)
      .sort({ updatedAt: -1 })
      .select('_id name displayName path icon templateId ancestors languages updatedAt updatedBy')
      .populate('templateId', 'name displayName icon')
      .limit(500)
      .lean();

    let readable = await aclService.filterReadable(user, candidates);

    // 6. Publish Status filter (against PublishedItem)
    const publishStatusFilter = params.publishStatus || 'all';
    if (cleanDb === 'master' && (publishStatusFilter === 'published' || publishStatusFilter === 'unpublished')) {
      const candidateIds = readable.map((r) => r._id);
      const publishedDocs = await PublishedItem.find({
        _id: { $in: candidateIds },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();
      const pubSet = new Set(publishedDocs.map((p) => p._id.toString()));

      readable = readable.filter((r) => {
        const isPub = pubSet.has(r._id.toString());
        return publishStatusFilter === 'published' ? isPub : !isPub;
      });
    }

    const totalCount = readable.length;
    const totalPages = Math.max(Math.ceil(totalCount / limit), 1);
    const offset = (page - 1) * limit;
    const sliced = readable.slice(offset, offset + limit);

    const items = sliced.map((doc) => {
      const iconKey = resolveItemIcon(doc, doc.templateId);
      const langs = Array.isArray(doc.languages) ? doc.languages.map((l) => l.code) : [];
      return {
        _id: doc._id.toString(),
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path,
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        templateName: doc.templateId ? doc.templateId.displayName || doc.templateId.name : 'Unknown',
        languages: langs,
        updatedAt: doc.updatedAt,
      };
    });

    return {
      items,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasPrev: page > 1,
        hasNext: page < totalPages,
      },
    };
  },

  /**
   * Metadata for Advanced Search Filter Dropdowns
   */
  async getSearchMetadata() {
    const [templates, languages, users, workflows] = await Promise.all([
      Template.find({}).sort({ name: 1 }).select('_id name displayName').lean(),
      languageService.getAll ? languageService.getAll() : [],
      User.find({ isActive: true }).sort({ username: 1 }).select('_id username fullName').lean(),
      Workflow.find({}).select('name states').lean(),
    ]);

    const workflowStates = [];
    for (const wf of workflows || []) {
      for (const st of wf.states || []) {
        if (st && st._id) {
          workflowStates.push({
            _id: st._id.toString(),
            name: `${wf.name}: ${st.name}`,
          });
        }
      }
    }

    return {
      templates: templates.map((t) => ({
        _id: t._id.toString(),
        name: t.displayName || t.name,
      })),
      languages: (languages || []).map((l) => ({
        code: l.code,
        name: l.name || l.displayName || l.code,
      })),
      workflowStates,
      users: users.map((u) => ({
        _id: u._id.toString(),
        name: u.fullName || u.username,
      })),
    };
  },
};

module.exports = navigateService;
