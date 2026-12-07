'use strict';

const vm = require('node:vm');
const mongoose = require('mongoose');
const Item = require('../models/Item');
const Template = require('../models/Template');
const itemService = require('./itemService');
const publishService = require('./publishService');
const logger = require('../utils/logger');

const MAX_TIMEOUT_MS = 30000;
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_WRITES_PER_RUN = 500;
const MAX_LOGS_PER_RUN = 500;
const MAX_QUERY_LIMIT = 500;

const PROTECTED_PREFIXES = ['/root/system', '/root/templates/system'];

const FORBIDDEN_PATTERNS = [
  { regex: /\bprocess\b/, reason: 'Truy cập `process` bị cấm trong Script Sandbox.' },
  { regex: /\brequire\s*\(/, reason: 'Gọi `require()` bị cấm trong Script Sandbox.' },
  { regex: /\bimport\s*\(/, reason: 'Dynamic `import()` bị cấm trong Script Sandbox.' },
  { regex: /\bchild_process\b/, reason: 'Truy cập `child_process` bị cấm trong Script Sandbox.' },
  { regex: /\bglobalThis\b|\bglobal\b/, reason: 'Truy cập `global` / `globalThis` bị cấm trong Script Sandbox.' },
  { regex: /\bconstructor\b/, reason: 'Truy cập `.constructor` bị chặn để bảo vệ Sandbox.' },
  { regex: /\b__proto__\b|\bprototype\b/, reason: 'Thao tác prototype bị chặn để bảo vệ Sandbox.' },
  { regex: /\beval\s*\(/, reason: 'Gọi `eval()` bị cấm trong Script Sandbox.' },
  { regex: /\bFunction\s*\(/, reason: 'Gọi `Function()` bị cấm trong Script Sandbox.' },
];

function formatArg(arg) {
  if (arg === null) return 'null';
  if (arg === undefined) return 'undefined';
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean') return String(arg);
  try {
    return JSON.stringify(arg, null, 2);
  } catch {
    return String(arg);
  }
}

function toPlainMap(val) {
  if (!val) return {};
  if (val instanceof Map) return Object.fromEntries(val);
  if (typeof val === 'object' && !Array.isArray(val)) return { ...val };
  return {};
}

function serializeItemDto(doc, lang = 'vi') {
  if (!doc) return null;
  const tpl = doc.templateId && typeof doc.templateId === 'object' ? doc.templateId : null;
  const langs = Array.isArray(doc.languages) ? doc.languages : [];
  const langObj = langs.find((l) => l.code === lang) || langs[0] || null;
  const latestVer =
    langObj && Array.isArray(langObj.versions) && langObj.versions.length > 0
      ? langObj.versions[langObj.versions.length - 1]
      : null;

  const mergedFields = {
    ...toPlainMap(doc.fields),
    ...(langObj ? toPlainMap(langObj.unversionedFields) : {}),
    ...(latestVer ? toPlainMap(latestVer.fields) : {}),
  };

  // Clone via JSON so no Mongoose / host prototypes leak into vm context
  return JSON.parse(
    JSON.stringify({
      id: String(doc._id),
      name: doc.name || '',
      displayName: doc.displayName || doc.name || '',
      path: doc.path || '',
      parentId: doc.parentId ? String(doc.parentId) : null,
      templateId: tpl ? String(tpl._id) : doc.templateId ? String(doc.templateId) : null,
      templateName: tpl ? tpl.name : '',
      sortOrder: doc.sortOrder || 100,
      sharedFields: toPlainMap(doc.sharedFields),
      fields: mergedFields,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    })
  );
}

function isProtectedPath(itemPath) {
  const p = String(itemPath || '').toLowerCase().trim();
  if (!p || p === '/' || p === '/root') return true;
  return PROTECTED_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

async function resolveItemDoc(pathOrId) {
  if (!pathOrId) return null;
  const raw = String(pathOrId).trim();
  if (mongoose.Types.ObjectId.isValid(raw) && !raw.startsWith('/')) {
    return Item.findOne({ _id: raw, deleted: { $ne: true }, isDeleted: { $ne: true } })
      .populate('templateId', 'name displayName')
      .lean();
  }
  const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Item.findOne({
    path: new RegExp(`^${escaped}$`, 'i'),
    deleted: { $ne: true },
    isDeleted: { $ne: true },
  })
    .populate('templateId', 'name displayName')
    .lean();
}

function validateScriptSource(code) {
  if (!code || typeof code !== 'string' || !code.trim()) {
    throw new Error('Nội dung script không được để trống.');
  }
  if (code.length > 100000) {
    throw new Error('Script vượt quá giới hạn tối đa 100KB.');
  }
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(code)) {
      throw new Error(`[Security Blocked] ${rule.reason}`);
    }
  }
}

async function recordAuditSafe({ user, ip, dryRun, code, stats, errorMessage }) {
  try {
    const AuditLog = require('../models/AuditLog');
    await AuditLog.create({
      action: dryRun ? 'script_ide:dry_run' : 'script_ide:execute',
      userId: user?._id || user?.id || null,
      username: user?.username || 'admin',
      entityType: 'ScriptIDE',
      entityName: dryRun ? 'Dry-Run Script' : 'Execute Script',
      ipAddress: ip || '',
      details: {
        dryRun,
        durationMs: stats.durationMs,
        writeCount: stats.writeCount,
        readCount: stats.readCount,
        status: errorMessage ? 'error' : 'success',
        error: errorMessage || null,
        codePreview: code.slice(0, 2000),
      },
    });
  } catch (auditErr) {
    logger.warn(`[ScriptIDE] AuditLog skipped: ${auditErr.message}`);
  }
}

/**
 * Execute a JavaScript CMS script inside a strict node:vm sandbox
 */
async function executeScript({ code, dryRun = true, user = null, ip = '', timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const startedAt = Date.now();
  const safeTimeout = Math.min(Math.max(parseInt(timeoutMs, 10) || DEFAULT_TIMEOUT_MS, 1000), MAX_TIMEOUT_MS);
  const isDryRun = dryRun !== false;

  const logs = [];
  const tables = [];
  const stats = {
    dryRun: isDryRun,
    readCount: 0,
    writeCount: 0,
    durationMs: 0,
  };

  const pushLog = (level, args) => {
    if (logs.length >= MAX_LOGS_PER_RUN) return;
    logs.push({
      level,
      time: new Date().toISOString(),
      message: args.map(formatArg).join(' '),
    });
  };

  const assertWriteBudget = () => {
    if (stats.writeCount >= MAX_WRITES_PER_RUN) {
      throw new Error(`Vượt quá giới hạn tối đa ${MAX_WRITES_PER_RUN} thao tác ghi trong một lần chạy.`);
    }
  };

  // Validate static security rules first
  validateScriptSource(code);

  const userId = user?._id || user?.id || null;

  // Build Whitelisted CMS SDK
  const cmsSdk = Object.freeze({
    isDryRun,

    log: (...args) => pushLog('info', args),
    info: (...args) => pushLog('info', args),
    warn: (...args) => pushLog('warn', args),
    error: (...args) => pushLog('error', args),

    table: (rows, title = 'Bảng kết quả') => {
      if (!Array.isArray(rows)) {
        pushLog('warn', ['cms.table() yêu cầu đầu vào là một mảng (Array).']);
        return;
      }
      const cleanRows = JSON.parse(JSON.stringify(rows.slice(0, 1000)));
      const columnsSet = new Set();
      for (const r of cleanRows) {
        if (r && typeof r === 'object' && !Array.isArray(r)) {
          Object.keys(r).forEach((k) => columnsSet.add(k));
        }
      }
      tables.push({
        title: String(title || 'Bảng kết quả'),
        columns: Array.from(columnsSet),
        rows: cleanRows,
      });
    },

    getItem: async (pathOrId, options = {}) => {
      stats.readCount += 1;
      const doc = await resolveItemDoc(pathOrId);
      return serializeItemDto(doc, options?.lang || 'vi');
    },

    getChildren: async (pathOrId, options = {}) => {
      stats.readCount += 1;
      const parent = await resolveItemDoc(pathOrId);
      if (!parent) return [];

      const limit = Math.min(Math.max(parseInt(options?.limit, 10) || 200, 1), MAX_QUERY_LIMIT);
      const recursive = Boolean(options?.recursive);
      const lang = options?.lang || 'vi';

      const query = {
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      };

      if (recursive) {
        const escaped = parent.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.path = new RegExp(`^${escaped}/`, 'i');
      } else {
        query.parentId = parent._id;
      }

      if (options?.template) {
        const tpl = await Template.findOne({ name: String(options.template).trim() }).select('_id').lean();
        if (!tpl) return [];
        query.templateId = tpl._id;
      }

      const docs = await Item.find(query)
        .populate('templateId', 'name displayName')
        .sort({ sortOrder: 1, name: 1 })
        .limit(limit)
        .lean();

      return docs.map((d) => serializeItemDto(d, lang));
    },

    findItems: async (filter = {}) => {
      stats.readCount += 1;
      const limit = Math.min(Math.max(parseInt(filter?.limit, 10) || 100, 1), MAX_QUERY_LIMIT);
      const lang = filter?.lang || 'vi';
      const query = {
        deleted: { $ne: true },
        isDeleted: { $ne: true },
      };

      if (filter?.pathPrefix) {
        const escaped = String(filter.pathPrefix).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.path = new RegExp(`^${escaped}($|/)`, 'i');
      }
      if (filter?.template) {
        const tpl = await Template.findOne({ name: String(filter.template).trim() }).select('_id').lean();
        if (!tpl) return [];
        query.templateId = tpl._id;
      }
      if (filter?.search) {
        const q = String(filter.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.$or = [{ name: new RegExp(q, 'i') }, { displayName: new RegExp(q, 'i') }];
      }

      const docs = await Item.find(query)
        .populate('templateId', 'name displayName')
        .sort({ path: 1 })
        .limit(limit)
        .lean();

      return docs.map((d) => serializeItemDto(d, lang));
    },

    getPublishStatus: async (pathOrId, lang = 'vi') => {
      stats.readCount += 1;
      const doc = await resolveItemDoc(pathOrId);
      if (!doc) return 'NOT_FOUND';
      return itemService.getPublishStatus(doc, lang);
    },

    updateField: async (pathOrId, fieldName, value, options = {}) => {
      assertWriteBudget();
      const doc = await resolveItemDoc(pathOrId);
      if (!doc) {
        throw new Error(`Không tìm thấy Item: ${pathOrId}`);
      }
      if (isProtectedPath(doc.path)) {
        throw new Error(`Bị chặn: Không thể chỉnh sửa mục hệ thống "${doc.path}".`);
      }

      const lang = (options?.lang || 'vi').toLowerCase().trim();
      const key = String(fieldName || '').trim();
      if (!key) throw new Error('Tên trường (fieldName) không được trống.');

      stats.writeCount += 1;
      if (isDryRun) {
        pushLog('warn', [`[DRY-RUN] Sẽ cập nhật ${doc.path} [${lang}].${key} = ${formatArg(value)}`]);
        return { dryRun: true, id: String(doc._id), path: doc.path, field: key };
      }

      const itemDoc = await Item.findById(doc._id);
      if (!itemDoc) throw new Error(`Không tìm thấy Item: ${pathOrId}`);

      let langEntry = (itemDoc.languages || []).find((l) => l.code === lang);
      if (!langEntry) {
        itemDoc.languages.push({
          code: lang,
          unversionedFields: {},
          versions: [{ version: 1, fields: {}, createdBy: userId, updatedBy: userId, note: 'Script IDE' }],
        });
        langEntry = itemDoc.languages[itemDoc.languages.length - 1];
      }
      if (!langEntry.versions || langEntry.versions.length === 0) {
        langEntry.versions = [{ version: 1, fields: {}, createdBy: userId, updatedBy: userId, note: 'Script IDE' }];
      }
      const targetVer = langEntry.versions[langEntry.versions.length - 1];
      if (targetVer.fields instanceof Map) {
        targetVer.fields.set(key, value);
      } else {
        targetVer.fields = targetVer.fields || {};
        targetVer.fields[key] = value;
      }
      targetVer.updatedBy = userId;
      itemDoc.markModified('languages');
      itemDoc.updatedBy = userId;
      await itemDoc.save();

      pushLog('info', [`[UPDATED] ${doc.path} [${lang}].${key}`]);
      return { dryRun: false, id: String(doc._id), path: doc.path, field: key };
    },

    createItem: async (parentPathOrId, templateName, payload = {}) => {
      assertWriteBudget();
      const parent = await resolveItemDoc(parentPathOrId);
      if (!parent) throw new Error(`Không tìm thấy mục cha: ${parentPathOrId}`);
      if (isProtectedPath(parent.path)) {
        throw new Error(`Bị chặn: Không thể tạo mục con dưới nhánh hệ thống "${parent.path}".`);
      }

      const tpl = await Template.findOne({ name: String(templateName || '').trim() }).lean();
      if (!tpl) throw new Error(`Không tìm thấy Template: ${templateName}`);

      const name = String(payload?.name || '').trim();
      const displayName = String(payload?.displayName || name).trim();
      if (!name) throw new Error('payload.name là bắt buộc khi gọi cms.createItem().');

      stats.writeCount += 1;
      if (isDryRun) {
        pushLog('warn', [`[DRY-RUN] Sẽ tạo Item "${displayName}" (${tpl.name}) dưới ${parent.path}`]);
        return { dryRun: true, parentPath: parent.path, name, template: tpl.name };
      }

      const created = await itemService.createFromTemplate(parent._id, tpl._id, name, displayName, userId);
      pushLog('info', [`[CREATED] ${created.path} (${tpl.name})`]);
      return serializeItemDto(created);
    },

    publishItem: async (pathOrId, options = {}) => {
      assertWriteBudget();
      const doc = await resolveItemDoc(pathOrId);
      if (!doc) throw new Error(`Không tìm thấy Item để publish: ${pathOrId}`);

      const languages = Array.isArray(options?.languages) ? options.languages : ['vi', 'en'];
      const includeSubitems = Boolean(options?.subitems);

      stats.writeCount += 1;
      if (isDryRun) {
        pushLog('warn', [`[DRY-RUN] Sẽ publish ${doc.path} (subitems=${includeSubitems}, langs=${languages.join(',')})`]);
        return { dryRun: true, path: doc.path };
      }

      const res = await publishService.publishItem(doc._id, {
        mode: 'Smart',
        includeSubitems,
        includeRelated: true,
        languages,
        user: user || { isAdmin: true },
      });
      pushLog('info', [`[PUBLISHED] ${doc.path} (${res.totalItemsPublished || 0} items)`]);
      return JSON.parse(JSON.stringify({ dryRun: false, published: res.totalItemsPublished || 0 }));
    },
  });

  // Create null-prototype sandbox object
  const sandbox = Object.create(null);
  sandbox.cms = cmsSdk;
  sandbox.console = Object.freeze({
    log: cmsSdk.log,
    info: cmsSdk.info,
    warn: cmsSdk.warn,
    error: cmsSdk.error,
    table: cmsSdk.table,
  });

  const context = vm.createContext(sandbox, {
    name: 'TreecraftScriptSandbox',
    codeGeneration: {
      strings: false, // blocks eval() and new Function() inside VM
      wasm: false,
    },
  });

  const wrappedCode = `(async () => {\n"use strict";\n${code}\n})()`;
  let errorMessage = null;

  try {
    const script = new vm.Script(wrappedCode, { filename: 'treecraft-script.js' });
    const executionPromise = script.runInContext(context, {
      timeout: safeTimeout,
      breakOnSigint: true,
    });

    // Enforce async timeout as well
    await Promise.race([
      executionPromise,
      new Promise((_, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Script vượt quá thời gian cho phép (${safeTimeout}ms).`));
        }, safeTimeout);
        timer.unref();
      }),
    ]);
  } catch (err) {
    errorMessage = err && err.message ? err.message : String(err);
    pushLog('error', [errorMessage]);
  } finally {
    stats.durationMs = Date.now() - startedAt;
    await recordAuditSafe({ user, ip, dryRun: isDryRun, code, stats, errorMessage });
  }

  return {
    success: !errorMessage,
    error: errorMessage,
    logs,
    tables,
    stats,
  };
}

module.exports = {
  executeScript,
  validateScriptSource,
};
