const mongoose = require('mongoose');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');
const Template = require('../models/Template');
const branding = require('../config/branding');
const logger = require('../utils/logger');

/**
 * Reference Service (GĐ 9 / DEC-044)
 * Single source of truth for reference integrity & dependency discovery across the CMS.
 */
class ReferenceService {
  /**
   * Check if a path is a protected system node
   * @param {string} path
   * @returns {boolean}
   */
  isProtectedPath(path) {
    if (!path) return false;
    const clean = path.trim().toLowerCase();
    const root = branding.PATHS.ROOT.toLowerCase();
    const content = branding.PATHS.CONTENT.toLowerCase();
    const media = branding.PATHS.MEDIA.toLowerCase();
    const templates = branding.PATHS.TEMPLATES.toLowerCase();
    const system = branding.PATHS.SYSTEM.toLowerCase();
    const layout = branding.PATHS.LAYOUT.toLowerCase();

    return (
      clean === root ||
      clean === content ||
      clean === media ||
      clean === templates ||
      clean === system ||
      clean === layout
    );
  }

  /**
   * Find all incoming references to an item (or all items in its subtree)
   * @param {string|Object} itemOrId - Target item doc, plain object, or ObjectId
   * @param {Object} [options]
   * @returns {Promise<Object>} Reference analysis result
   */
  async findReferences(itemOrId, _options = {}) {
    const references = [];

    // 1. Resolve Target Item
    let item = null;
    if (itemOrId && typeof itemOrId === 'object' && itemOrId._id) {
      item = itemOrId;
    } else if (itemOrId) {
      item = await Item.findById(itemOrId).lean();
    }

    if (!item) {
      return {
        canDelete: true,
        hasWarnings: false,
        blockingCount: 0,
        warningCount: 0,
        references: [],
      };
    }

    const itemIdStr = item._id.toString();

    // 2. Fetch all descendants in the branch
    const descendants = await Item.find({
      ancestors: item._id,
      deleted: false,
    })
      .select('_id name displayName path templateId sharedFields')
      .lean();

    const allTargets = [item, ...descendants];
    const targetIdMap = new Map();
    allTargets.forEach((t) => {
      targetIdMap.set(t._id.toString(), t);
    });
    const targetIdList = Array.from(targetIdMap.keys()).map((id) => new mongoose.Types.ObjectId(id));

    // 3. System Node Protection
    for (const target of allTargets) {
      if (this.isProtectedPath(target.path)) {
        references.push({
          targetId: target._id.toString(),
          targetName: target.displayName || target.name,
          targetPath: target.path,
          sourceId: null,
          sourceName: 'System Core',
          sourcePath: target.path,
          sourceType: 'System',
          referenceType: 'SYSTEM_NODE',
          severity: 'BLOCK',
          description: `Node hệ thống '${target.path}' được bảo vệ tuyệt đối, không thể xoá.`,
        });
      }
    }

    // 4. System Template Protection
    const templatesInBranch = await Template.find({
      _id: { $in: targetIdList },
    }).lean();

    for (const tpl of templatesInBranch) {
      if (tpl.isSystem) {
        references.push({
          targetId: tpl._id.toString(),
          targetName: tpl.displayName || tpl.name,
          targetPath: tpl.path || '',
          sourceId: null,
          sourceName: 'System Core',
          sourcePath: tpl.path || '',
          sourceType: 'Template',
          referenceType: 'SYSTEM_TEMPLATE',
          severity: 'BLOCK',
          description: `Template hệ thống '${tpl.name}' được bảo vệ, không thể xoá.`,
        });
      }
    }

    // 5. Layout & Rendering Presentation References (In Templates)
    const tplPresentationRefs = await Template.find({
      _id: { $nin: targetIdList },
      $or: [
        { 'presentation.layoutId': { $in: targetIdList } },
        { 'presentation.renderings.renderingId': { $in: targetIdList } },
      ],
    })
      .select('_id name displayName path presentation')
      .lean();

    tplPresentationRefs.forEach((tpl) => {
      const layoutIdStr = tpl.presentation?.layoutId?.toString();
      if (layoutIdStr && targetIdMap.has(layoutIdStr)) {
        const target = targetIdMap.get(layoutIdStr);
        references.push({
          targetId: layoutIdStr,
          targetName: target.displayName || target.name,
          targetPath: target.path,
          sourceId: tpl._id.toString(),
          sourceName: tpl.displayName || tpl.name,
          sourcePath: tpl.path || `/root/templates/${tpl.name}`,
          sourceType: 'Template',
          referenceType: 'LAYOUT',
          severity: 'BLOCK',
          description: `Layout đang được sử dụng trong Standard Presentation của Template '${tpl.displayName || tpl.name}'.`,
        });
      }

      if (Array.isArray(tpl.presentation?.renderings)) {
        tpl.presentation.renderings.forEach((r) => {
          const rIdStr = r.renderingId?.toString();
          if (rIdStr && targetIdMap.has(rIdStr)) {
            const target = targetIdMap.get(rIdStr);
            references.push({
              targetId: rIdStr,
              targetName: target.displayName || target.name,
              targetPath: target.path,
              sourceId: tpl._id.toString(),
              sourceName: tpl.displayName || tpl.name,
              sourcePath: tpl.path || `/root/templates/${tpl.name}`,
              sourceType: 'Template',
              referenceType: 'RENDERING',
              severity: 'BLOCK',
              description: `Rendering đang được sử dụng trong Standard Presentation của Template '${tpl.displayName || tpl.name}' tại placeholder '${r.placeholder || r.placeholderKey}'.`,
            });
          }
        });
      }
    });

    // 6. Layout & Rendering Presentation References (In Master Items outside the branch)
    const itemPresentationRefs = await Item.find({
      _id: { $nin: targetIdList },
      deleted: false,
      $or: [
        { 'presentation.shared.layoutId': { $in: targetIdList } },
        { 'presentation.shared.renderings.renderingId': { $in: targetIdList } },
        { 'presentation.final.layoutId': { $in: targetIdList } },
        { 'presentation.final.renderings.renderingId': { $in: targetIdList } },
      ],
    })
      .select('_id name displayName path presentation')
      .lean();

    itemPresentationRefs.forEach((it) => {
      // Check shared layout
      const sLayoutId = it.presentation?.shared?.layoutId?.toString();
      if (sLayoutId && targetIdMap.has(sLayoutId)) {
        const target = targetIdMap.get(sLayoutId);
        references.push({
          targetId: sLayoutId,
          targetName: target.displayName || target.name,
          targetPath: target.path,
          sourceId: it._id.toString(),
          sourceName: it.displayName || it.name,
          sourcePath: it.path,
          sourceType: 'Item',
          referenceType: 'LAYOUT',
          severity: 'BLOCK',
          description: `Layout đang được cấu hình trong Shared Presentation của item '${it.path}'.`,
        });
      }

      // Check shared renderings
      if (Array.isArray(it.presentation?.shared?.renderings)) {
        it.presentation.shared.renderings.forEach((r) => {
          const rIdStr = r.renderingId?.toString();
          if (rIdStr && targetIdMap.has(rIdStr)) {
            const target = targetIdMap.get(rIdStr);
            references.push({
              targetId: rIdStr,
              targetName: target.displayName || target.name,
              targetPath: target.path,
              sourceId: it._id.toString(),
              sourceName: it.displayName || it.name,
              sourcePath: it.path,
              sourceType: 'Item',
              referenceType: 'RENDERING',
              severity: 'BLOCK',
              description: `Rendering đang được cấu hình trong Shared Presentation của item '${it.path}'.`,
            });
          }
        });
      }

      // Check final layout & renderings
      if (Array.isArray(it.presentation?.final)) {
        it.presentation.final.forEach((f) => {
          const fLayoutId = f.layoutId?.toString();
          if (fLayoutId && targetIdMap.has(fLayoutId)) {
            const target = targetIdMap.get(fLayoutId);
            references.push({
              targetId: fLayoutId,
              targetName: target.displayName || target.name,
              targetPath: target.path,
              sourceId: it._id.toString(),
              sourceName: it.displayName || it.name,
              sourcePath: it.path,
              sourceType: 'Item',
              referenceType: 'LAYOUT',
              severity: 'BLOCK',
              description: `Layout đang được sử dụng trong Final Presentation (${f.language || 'vi'} v${f.version || 1}) của item '${it.path}'.`,
            });
          }

          if (Array.isArray(f.renderings)) {
            f.renderings.forEach((r) => {
              const rIdStr = r.renderingId?.toString();
              if (rIdStr && targetIdMap.has(rIdStr)) {
                const target = targetIdMap.get(rIdStr);
                references.push({
                  targetId: rIdStr,
                  targetName: target.displayName || target.name,
                  targetPath: target.path,
                  sourceId: it._id.toString(),
                  sourceName: it.displayName || it.name,
                  sourcePath: it.path,
                  sourceType: 'Item',
                  referenceType: 'RENDERING',
                  severity: 'BLOCK',
                  description: `Rendering đang được cấu hình trong Final Presentation (${f.language || 'vi'} v${f.version || 1}) của item '${it.path}'.`,
                });
              }
            });
          }
        });
      }
    });

    // 7. Component Template References (Renderings pointing to this template)
    const renderingCompRefs = await Item.find({
      _id: { $nin: targetIdList },
      deleted: false,
      $or: [
        { 'fields.componentTemplate': { $in: targetIdList } },
        { 'sharedFields.componentTemplate': { $in: targetIdList } },
      ],
    })
      .select('_id name displayName path fields sharedFields')
      .lean();

    renderingCompRefs.forEach((r) => {
      const compId = (r.sharedFields?.componentTemplate || r.fields?.componentTemplate)?.toString();
      if (compId && targetIdMap.has(compId)) {
        const target = targetIdMap.get(compId);
        references.push({
          targetId: compId,
          targetName: target.displayName || target.name,
          targetPath: target.path,
          sourceId: r._id.toString(),
          sourceName: r.displayName || r.name,
          sourcePath: r.path,
          sourceType: 'Item',
          referenceType: 'COMPONENT_TEMPLATE',
          severity: 'BLOCK',
          description: `Template được Rendering '${r.name}' sử dụng làm componentTemplate.`,
        });
      }
    });

    // 8. Base Template References & Template Instantiation
    const baseTplRefs = await Template.find({
      _id: { $nin: targetIdList },
      baseTemplates: { $in: targetIdList },
    })
      .select('_id name displayName path')
      .lean();

    baseTplRefs.forEach((tpl) => {
      references.push({
        targetId: itemIdStr,
        targetName: item.displayName || item.name,
        targetPath: item.path,
        sourceId: tpl._id.toString(),
        sourceName: tpl.displayName || tpl.name,
        sourcePath: tpl.path || `/root/templates/${tpl.name}`,
        sourceType: 'Template',
        referenceType: 'BASE_TEMPLATE',
        severity: 'BLOCK',
        description: `Template '${tpl.name}' kế thừa từ template này qua baseTemplates.`,
      });
    });

    const itemInstanceRefs = await Item.find({
      _id: { $nin: targetIdList },
      templateId: { $in: targetIdList },
      deleted: false,
    })
      .select('_id name displayName path')
      .limit(20)
      .lean();

    itemInstanceRefs.forEach((it) => {
      references.push({
        targetId: itemIdStr,
        targetName: item.displayName || item.name,
        targetPath: item.path,
        sourceId: it._id.toString(),
        sourceName: it.displayName || it.name,
        sourcePath: it.path,
        sourceType: 'Item',
        referenceType: 'TEMPLATE_INSTANCE',
        severity: 'BLOCK',
        description: `Item '${it.path}' đang được khởi tạo từ template này.`,
      });
    });

    // 9. Datasource References (In Shared & Final Presentations)
    const datasourceRefs = await Item.find({
      _id: { $nin: targetIdList },
      deleted: false,
      $or: [
        { 'presentation.shared.renderings.datasourceId': { $in: targetIdList } },
        { 'presentation.final.renderings.datasourceId': { $in: targetIdList } },
      ],
    })
      .select('_id name displayName path presentation')
      .lean();

    datasourceRefs.forEach((it) => {
      references.push({
        targetId: itemIdStr,
        targetName: item.displayName || item.name,
        targetPath: item.path,
        sourceId: it._id.toString(),
        sourceName: it.displayName || it.name,
        sourcePath: it.path,
        sourceType: 'Item',
        referenceType: 'DATASOURCE',
        severity: 'WARN',
        description: `Item được gán làm Datasource cho rendering trong trang '${it.path}'.`,
      });
    });

    // 9b. Template Standard Values & Field Default Datasource/Multilist References
    try {
      const idStringsForTpl = targetIdList.map((tId) => tId.toString());
      const allTemplates = await Template.find({ _id: { $nin: targetIdList } })
        .select('_id name displayName path standardValues sections')
        .lean();

      for (const tpl of allTemplates) {
        const rawTplJson = JSON.stringify({
          standardValues: tpl.standardValues || {},
          sections: (tpl.sections || []).map((s) =>
            (s.fields || []).map((f) => ({ defaultValue: f.defaultValue, source: f.source, config: f.config }))
          ),
        });
        const matchedId = idStringsForTpl.find((idStr) => rawTplJson.includes(idStr));
        if (matchedId) {
          const target = targetIdMap.get(matchedId) || item;
          references.push({
            targetId: matchedId,
            targetName: target.displayName || target.name,
            targetPath: target.path,
            sourceId: tpl._id.toString(),
            sourceName: tpl.displayName || tpl.name,
            sourcePath: tpl.path || `/root/templates/${tpl.name}`,
            sourceType: 'Template',
            referenceType: 'DATASOURCE',
            severity: 'BLOCK',
            description: `Thư mục/Item đang được cấu hình làm Datasource mặc định (Standard Values) trong Template '${tpl.displayName || tpl.name}'.`,
          });
        }
      }
    } catch (tplRefErr) {
      logger.debug(`Template datasource reference check fallback: ${tplRefErr.message}`);
    }

    // 10. Media & Rich Text References (Images, data-media-id, data-item-id)
    const publicIds = [];
    allTargets.forEach((t) => {
      const pubId = t.sharedFields?.publicId || t.fields?.publicId;
      if (pubId) publicIds.push(pubId);
    });

    try {
      const idStrings = targetIdList.map((tId) => tId.toString());
      const rawMatches = await Item.collection
        .find(
          {
            _id: { $nin: targetIdList },
            deleted: false,
          },
          { projection: { _id: 1, name: 1, displayName: 1, path: 1, languages: 1, sharedFields: 1 } }
        )
        .limit(100)
        .toArray();

      for (const doc of rawMatches) {
        const rawJson = JSON.stringify(doc);
        const hasRef =
          idStrings.some((idStr) => rawJson.includes(idStr)) ||
          (publicIds.length > 0 && publicIds.some((pId) => rawJson.includes(pId)));

        if (hasRef) {
          references.push({
            targetId: itemIdStr,
            targetName: item.displayName || item.name,
            targetPath: item.path,
            sourceId: doc._id.toString(),
            sourceName: doc.displayName || doc.name,
            sourcePath: doc.path,
            sourceType: 'Item',
            referenceType: 'INTERNAL_LINK',
            severity: 'WARN',
            description: `Trang '${doc.path}' có chứa liên kết nội bộ hoặc hình ảnh trỏ tới item này.`,
          });
          if (references.filter((r) => r.referenceType === 'INTERNAL_LINK').length >= 10) break;
        }
      }
    } catch (rawErr) {
      logger.debug(`Internal link detection fallback: ${rawErr.message}`);
    }

    // 11. Public Web Store Presence (PublishedItem)
    const webItems = await PublishedItem.find({
      _id: { $in: targetIdList },
    })
      .select('_id path')
      .lean();

    if (webItems.length > 0) {
      references.push({
        targetId: itemIdStr,
        targetName: item.displayName || item.name,
        targetPath: item.path,
        sourceId: null,
        sourceName: 'Web Delivery Store',
        sourcePath: item.path,
        sourceType: 'WebItem',
        referenceType: 'WEB_PUBLISHED',
        severity: 'WARN',
        description: `Item (hoặc nhánh con) đang tồn tại trên Web công khai (${webItems.length} trang). Xóa Master sẽ không tự xóa trên Web cho đến lần publish tiếp theo hoặc khi purge.`,
      });
    }

    references.forEach((r) => {
      if (!r.message) r.message = r.description;
    });

    const blockingCount = references.filter((r) => r.severity === 'BLOCK').length;
    const warningCount = references.filter((r) => r.severity === 'WARN').length;

    return {
      canDelete: blockingCount === 0,
      hasWarnings: warningCount > 0,
      blockingCount,
      warningCount,
      references,
    };
  }

  /**
   * Extract ObjectId references and Rich Text data-item-id/data-media-id from arbitrary field values
   */
  extractIdsFromFieldValue(val, depth = 0, outSet = new Set()) {
    if (val === null || val === undefined || depth > 5) return outSet;

    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (/^[a-fA-F0-9]{24}$/.test(trimmed)) {
        outSet.add(trimmed);
      }
      // Match data-item-id="..." or data-media-id="..." in Rich Text HTML
      const attrRegex = /data-(?:item|media)-id=["']([a-fA-F0-9]{24})["']/g;
      let m;
      while ((m = attrRegex.exec(val)) !== null) {
        outSet.add(m[1]);
      }
      return outSet;
    }

    if (Array.isArray(val)) {
      for (const entry of val) {
        this.extractIdsFromFieldValue(entry, depth + 1, outSet);
      }
      return outSet;
    }

    if (typeof val === 'object') {
      if (val._bsontype === 'ObjectId' || val._bsontype === 'ObjectID') {
        outSet.add(val.toString());
        return outSet;
      }
      const entries = val instanceof Map ? Array.from(val.entries()) : Object.entries(val);
      for (const [, v] of entries) {
        this.extractIdsFromFieldValue(v, depth + 1, outSet);
      }
    }

    return outSet;
  }

  /**
   * Collect outgoing link entries [{ targetId, group, fieldLabel }] from an item
   */
  collectOutgoingRawLinks(item, templateDoc = null) {
    const rawLinks = [];
    const seenKeys = new Set();

    const pushLink = (targetId, group, fieldLabel) => {
      if (!targetId) return;
      const idStr = targetId.toString();
      if (!mongoose.Types.ObjectId.isValid(idStr) || idStr === item._id.toString()) return;
      const dedupeKey = `${idStr}:${group}:${fieldLabel}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);
      rawLinks.push({ targetId: idStr, group, fieldLabel });
    };

    // 1. Template reference
    if (item.templateId) {
      const tplId = item.templateId._id ? item.templateId._id : item.templateId;
      pushLink(tplId, 'Template', 'Template');
    }

    // 2. Presentation (shared & final)
    const presLayers = [
      { key: 'shared', label: 'Shared Presentation' },
      { key: 'final', label: 'Final Presentation' },
    ];
    for (const layer of presLayers) {
      const pData = item.presentation && item.presentation[layer.key];
      if (!pData) continue;
      if (pData.layoutId) {
        pushLink(pData.layoutId, 'Presentation', `${layer.label} — Layout`);
      }
      if (Array.isArray(pData.renderings)) {
        for (const r of pData.renderings) {
          if (r.renderingId) {
            pushLink(r.renderingId, 'Presentation', `${layer.label} — Rendering`);
          }
          if (r.datasourceId) {
            pushLink(r.datasourceId, 'Datasource', `${layer.label} — Datasource (${r.placeholderKey || 'default'})`);
          }
        }
      }
    }

    // Build fieldId -> field label map from template if available
    const fieldLabelMap = new Map();
    if (templateDoc && Array.isArray(templateDoc.sections)) {
      for (const sec of templateDoc.sections) {
        for (const f of sec.fields || []) {
          if (f._id) fieldLabelMap.set(f._id.toString(), f.displayName || f.name || f._id.toString());
          if (f.name) fieldLabelMap.set(f.name, f.displayName || f.name);
        }
      }
    }

    // 3. Item fields, sharedFields, and language/version fields
    const scanFieldMap = (fieldContainer, scopePrefix) => {
      if (!fieldContainer) return;
      const entries = fieldContainer instanceof Map
        ? Array.from(fieldContainer.entries())
        : Object.entries(fieldContainer);
      for (const [fKey, fVal] of entries) {
        const ids = this.extractIdsFromFieldValue(fVal);
        const label = fieldLabelMap.get(fKey) || fKey;
        for (const idStr of ids) {
          pushLink(idStr, 'Fields', `${scopePrefix}${label}`);
        }
      }
    };

    scanFieldMap(item.fields, '');
    scanFieldMap(item.sharedFields, 'Shared — ');
    if (Array.isArray(item.languages)) {
      for (const langEntry of item.languages) {
        for (const ver of langEntry.versions || []) {
          scanFieldMap(ver.fields, `[${langEntry.code} v${ver.version}] `);
        }
      }
    }

    return rawLinks;
  }

  /**
   * Find outgoing links for an item, filtered by user's read ACL
   */
  async findOutgoingLinksForUser(user, item, db = 'master') {
    const aclService = require('./aclService');
    const { resolveItemIcon, getIconUrl } = require('../config/icons');
    const Repo = db === 'web' ? PublishedItem : Item;

    let templateDoc = null;
    if (item.templateId) {
      const tplId = item.templateId._id ? item.templateId._id : item.templateId;
      templateDoc = await Template.findById(tplId).select('sections').lean();
    }

    const rawLinks = this.collectOutgoingRawLinks(item, templateDoc);
    if (rawLinks.length === 0) return [];

    const uniqueIds = Array.from(new Set(rawLinks.map((l) => l.targetId))).map(
      (id) => new mongoose.Types.ObjectId(id)
    );

    const targetItems = await Repo.find({
      _id: { $in: uniqueIds },
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id name displayName path icon templateId ancestors')
      .populate('templateId', 'name displayName icon')
      .lean();

    const readableItems = await aclService.filterReadable(user, targetItems);
    const readableMap = new Map(readableItems.map((d) => [d._id.toString(), d]));

    // Also resolve Template items if templateId isn't an Item doc
    const missingTemplateIds = rawLinks
      .filter((l) => l.group === 'Template' && !readableMap.has(l.targetId))
      .map((l) => new mongoose.Types.ObjectId(l.targetId));

    const templateItemMap = new Map();
    if (missingTemplateIds.length > 0) {
      const tpls = await Template.find({ _id: { $in: missingTemplateIds } })
        .select('_id name displayName path icon')
        .lean();
      for (const t of tpls) {
        templateItemMap.set(t._id.toString(), t);
      }
    }

    const results = [];
    for (const link of rawLinks) {
      const doc = readableMap.get(link.targetId) || templateItemMap.get(link.targetId);
      if (!doc) continue; // Hidden if deleted or user lacks read permission
      const iconKey = doc.templateId
        ? resolveItemIcon(doc, doc.templateId)
        : doc.icon || 'template';
      results.push({
        itemId: doc._id.toString(),
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path || '',
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        group: link.group,
        fieldLabel: link.fieldLabel,
      });
    }

    return results;
  }

  /**
   * Find incoming referrers for an item, filtered by user's read ACL
   */
  async findIncomingLinksForUser(user, item, db = 'master') {
    const aclService = require('./aclService');
    const { resolveItemIcon, getIconUrl } = require('../config/icons');
    const Repo = db === 'web' ? PublishedItem : Item;

    // Only check direct references to this specific item (not subtree)
    const itemIdStr = item._id.toString();
    const rawRefs = [];
    const seen = new Set();

    const addRef = (sourceId, group, fieldLabel) => {
      if (!sourceId) return;
      const sId = sourceId.toString();
      if (sId === itemIdStr || !mongoose.Types.ObjectId.isValid(sId)) return;
      const key = `${sId}:${group}:${fieldLabel}`;
      if (seen.has(key)) return;
      seen.add(key);
      rawRefs.push({ sourceId: sId, group, fieldLabel });
    };

    const objId = new mongoose.Types.ObjectId(itemIdStr);

    // 1. Presentation & Datasource references in Items
    const presDocs = await Repo.find({
      _id: { $ne: objId },
      deleted: { $ne: true },
      isDeleted: { $ne: true },
      $or: [
        { 'presentation.shared.layoutId': objId },
        { 'presentation.final.layoutId': objId },
        { 'presentation.shared.renderings.renderingId': objId },
        { 'presentation.final.renderings.renderingId': objId },
        { 'presentation.shared.renderings.datasourceId': objId },
        { 'presentation.final.renderings.datasourceId': objId },
        { templateId: objId },
      ],
    })
      .select('_id templateId presentation')
      .lean();

    for (const d of presDocs) {
      if (d.templateId && d.templateId.toString() === itemIdStr) {
        addRef(d._id, 'Template Usage', 'Template');
      }
      for (const layer of ['shared', 'final']) {
        const p = d.presentation && d.presentation[layer];
        if (!p) continue;
        if (p.layoutId && p.layoutId.toString() === itemIdStr) {
          addRef(d._id, 'Presentation', `${layer === 'shared' ? 'Shared' : 'Final'} Layout`);
        }
        for (const r of p.renderings || []) {
          if (r.renderingId && r.renderingId.toString() === itemIdStr) {
            addRef(d._id, 'Presentation', `${layer === 'shared' ? 'Shared' : 'Final'} Rendering`);
          }
          if (r.datasourceId && r.datasourceId.toString() === itemIdStr) {
            addRef(d._id, 'Datasource', `${layer === 'shared' ? 'Shared' : 'Final'} Datasource`);
          }
        }
      }
    }

    // 2. Field / RichText references (regex scan on serialized fields or targeted query)
    // Scan items that contain the 24-char ObjectId in fields, sharedFields, or languages
    const allItemsWithFields = await Repo.find({
      _id: { $ne: objId },
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id fields sharedFields languages')
      .lean();

    for (const candidate of allItemsWithFields) {
      const checkMap = (fc, label) => {
        if (!fc) return;
        const ids = this.extractIdsFromFieldValue(fc);
        if (ids.has(itemIdStr)) {
          addRef(candidate._id, 'Fields', label);
        }
      };
      checkMap(candidate.fields, 'Item Fields');
      checkMap(candidate.sharedFields, 'Shared Fields');
      for (const langEntry of candidate.languages || []) {
        for (const ver of langEntry.versions || []) {
          checkMap(ver.fields, `Fields [${langEntry.code} v${ver.version}]`);
        }
      }
    }

    if (rawRefs.length === 0) return [];

    const sourceIds = Array.from(new Set(rawRefs.map((r) => r.sourceId))).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const sourceDocs = await Repo.find({
      _id: { $in: sourceIds },
      deleted: { $ne: true },
      isDeleted: { $ne: true },
    })
      .select('_id name displayName path icon templateId ancestors')
      .populate('templateId', 'name displayName icon')
      .lean();

    const readableSources = await aclService.filterReadable(user, sourceDocs);
    const readableMap = new Map(readableSources.map((d) => [d._id.toString(), d]));

    const results = [];
    for (const ref of rawRefs) {
      const doc = readableMap.get(ref.sourceId);
      if (!doc) continue; // Hidden if unreadable
      const iconKey = resolveItemIcon(doc, doc.templateId);
      results.push({
        itemId: doc._id.toString(),
        name: doc.name,
        displayName: doc.displayName || doc.name,
        path: doc.path || '',
        icon: iconKey,
        iconUrl: getIconUrl(iconKey),
        group: ref.group,
        fieldLabel: ref.fieldLabel,
      });
    }

    return results;
  }

  /**
   * Paginated links inspector API (direction: 'in' | 'out')
   */
  async getLinksPaginated(user, item, direction = 'in', { db = 'master', cursor = 0, limit = 50 } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 50);
    const offset = Math.max(parseInt(cursor, 10) || 0, 0);

    const allLinks = direction === 'out'
      ? await this.findOutgoingLinksForUser(user, item, db)
      : await this.findIncomingLinksForUser(user, item, db);

    const sliced = allLinks.slice(offset, offset + safeLimit);
    const hasMore = offset + safeLimit < allLinks.length;
    const nextCursor = hasMore ? offset + safeLimit : null;

    return {
      direction,
      totalCount: allLinks.length,
      hasMore,
      nextCursor,
      items: sliced,
      uncoveredNotes: [
        'Các tham chiếu lồng sâu hơn 5 cấp trong JSON phức tạp hoặc tham chiếu động tính lúc runtime không được liệt kê.',
      ],
    };
  }
}

const referenceService = new ReferenceService();
module.exports = referenceService;
