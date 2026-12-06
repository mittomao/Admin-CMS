const mongoose = require('mongoose');

/**
 * Parse Multilist `source` configuration string.
 * Format: datasource=<fieldName>;template=<TemplateName>[;max=N;min=N;allowDuplicates=false;includeSubfolders=true;displayField=<Field>]
 * @param {string} sourceStr
 * @returns {object}
 */
function parseMultilistSource(sourceStr = '') {
  const result = {
    datasource: '',
    template: '',
    max: null,
    min: null,
    allowDuplicates: false,
    includeSubfolders: true,
    displayField: '',
  };

  if (!sourceStr || typeof sourceStr !== 'string') return result;

  const parts = sourceStr.split(';').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();

    switch (key) {
      case 'datasource':
        result.datasource = val;
        break;
      case 'template':
        result.template = val;
        break;
      case 'max': {
        const n = parseInt(val, 10);
        if (!Number.isNaN(n) && n >= 0) result.max = n;
        break;
      }
      case 'min': {
        const n = parseInt(val, 10);
        if (!Number.isNaN(n) && n >= 0) result.min = n;
        break;
      }
      case 'allowDuplicates':
        result.allowDuplicates = val === 'true' || val === '1';
        break;
      case 'includeSubfolders':
        result.includeSubfolders = val !== 'false' && val !== '0';
        break;
      case 'displayField':
        result.displayField = val;
        break;
      default:
        break;
    }
  }

  return result;
}

/**
 * Parse raw multilist value into an array of string IDs.
 * @param {*} val
 * @param {boolean} allowDuplicates
 * @returns {string[]}
 */
function parseMultilistValue(val, allowDuplicates = false) {
  let rawList = [];
  if (Array.isArray(val)) {
    rawList = val;
  } else if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) rawList = parsed;
      } catch {
        rawList = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } else {
      rawList = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  const cleaned = rawList
    .map((item) => {
      if (item && typeof item === 'object') return String(item._id || item.id || '').trim();
      return String(item || '').trim();
    })
    .filter(Boolean);

  if (allowDuplicates) return cleaned;
  return Array.from(new Set(cleaned));
}

module.exports = {
  type: 'Multilist',
  aliases: ['Multi Item List'],
  displayName: 'Multilist (Chọn nhiều Item từ Datasource)',
  category: 'Relationship',
  icon: 'ti ti-list-check',
  viewSlug: 'multilist',
  parseSource: parseMultilistSource,
  parseValue: parseMultilistValue,
  defaultConfig: {
    datasourceField: '',
    template: '',
    minItems: null,
    maxItems: null,
    allowDuplicates: false,
    includeSubfolders: true,
    displayField: '',
  },
  validate(val, def = {}) {
    const srcCfg = parseMultilistSource(def.source || '');
    const allowDuplicates = def.config?.allowDuplicates ?? srcCfg.allowDuplicates;
    const ids = parseMultilistValue(val, allowDuplicates);

    const isRequired = def.required || def.validation?.required;
    if (isRequired && ids.length === 0) {
      return `${def.title || def.name} yêu cầu chọn ít nhất 1 mục.`;
    }

    const min = srcCfg.min ?? def.config?.minItems ?? def.validation?.min;
    if (min !== null && min !== undefined && Number(min) > 0 && ids.length < Number(min)) {
      return `${def.title || def.name} phải có ít nhất ${min} mục.`;
    }

    const max = srcCfg.max ?? def.config?.maxItems ?? def.validation?.max;
    if (max !== null && max !== undefined && Number(max) > 0 && ids.length > Number(max)) {
      return `${def.title || def.name} không được vượt quá ${max} mục.`;
    }

    for (const id of ids) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return `${def.title || def.name} chứa ID không hợp lệ: ${id}`;
      }
    }

    return null;
  },
  sanitize(val, def = {}) {
    const srcCfg = parseMultilistSource(def.source || '');
    const allowDuplicates = def.config?.allowDuplicates ?? srcCfg.allowDuplicates;
    return parseMultilistValue(val, allowDuplicates);
  },
};
