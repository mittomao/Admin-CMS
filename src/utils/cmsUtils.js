'use strict';

/**
 * Resolve raw field value from various CMS sources:
 * - EJS `field(name)` helper function
 * - Plain fields object or Map
 * - Item document ({ fields, sharedFields, languages })
 * Supports `fieldName` as string or array of fallback field names.
 *
 * @param {Function|Map|object} source
 * @param {string|string[]} fieldName
 * @returns {any}
 */
function getRawValue(source, fieldName) {
  if (!source || !fieldName) return undefined;
  const names = Array.isArray(fieldName) ? fieldName : [fieldName];

  const readSingle = (key) => {
    if (!key) return undefined;
    if (typeof source === 'function') {
      return source(key);
    }
    if (source instanceof Map) {
      return source.get(key);
    }
    if (typeof source === 'object') {
      // If `source` is a context wrapper { field, fields }
      if (typeof source.field === 'function') {
        const v = source.field(key);
        if (v !== undefined && v !== null && v !== '') return v;
      }
      if (source.fields && typeof source.fields === 'object') {
        const fObj = source.fields instanceof Map ? Object.fromEntries(source.fields) : source.fields;
        if (fObj[key] !== undefined) return fObj[key];
      }
      if (source[key] !== undefined) return source[key];
      if (source.sharedFields && typeof source.sharedFields === 'object') {
        const sh = source.sharedFields instanceof Map ? Object.fromEntries(source.sharedFields) : source.sharedFields;
        if (sh[key] !== undefined) return sh[key];
      }
    }
    return undefined;
  };

  for (const name of names) {
    const val = readSingle(name);
    if (val !== undefined && val !== null && val !== '') {
      return val;
    }
  }
  return undefined;
}

/**
 * Safely parse a repeater field value into an array or fallback.
 * @param {any} val
 * @param {any} [fallback=[]]
 * @returns {Array<any>}
 */
function parseRepeater(val, fallback = []) {
  if (Array.isArray(val) && val.length > 0) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
  }
  if (Array.isArray(fallback) && fallback.length > 0) return fallback;
  return [];
}

/**
 * Get string value (Single-Line Text, Multi-Line Text, Rich Text, Slug, Droplist, Color, Icon, etc.)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {string} [fallback='']
 * @returns {string}
 */
function GetString(source, fieldName, fallback = '') {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

/**
 * Get integer value (Number, Currency, Percentage, Range Slider)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {number} [fallback=0]
 * @returns {number}
 */
function GetInt(source, fieldName, fallback = 0) {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseInt(String(val).replace(/,/g, '').trim(), 10);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

/**
 * Get floating-point number value (Number, Rating, Currency, Percentage)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {number} [fallback=0]
 * @returns {number}
 */
function GetFloat(source, fieldName, fallback = 0) {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Alias of GetFloat
 */
const GetNumber = GetFloat;

/**
 * Get boolean value (Checkbox, Toggle Switch)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {boolean} [fallback=false]
 * @returns {boolean}
 */
function GetBool(source, fieldName, fallback = false) {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(s)) return true;
    if (['false', '0', 'no', 'off'].includes(s)) return false;
  }
  return fallback;
}

/**
 * Get Date value (Date, DateTime)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {Date|null} [fallback=null]
 * @returns {Date|null}
 */
function GetDate(source, fieldName, fallback = null) {
  const val = getRawValue(source, fieldName);
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

/**
 * Get Image / File URL (Image, File Attachment)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {string} [fallback='']
 * @returns {string}
 */
function GetImage(source, fieldName, fallback = '') {
  const val = getRawValue(source, fieldName);
  if (!val) return fallback;
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'object') {
    return val.secure_url || val.secureUrl || val.url || fallback;
  }
  return fallback;
}

/**
 * Get Gallery items array (Gallery)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {Array<any>} [fallback=[]]
 * @returns {Array<any>}
 */
function GetGallery(source, fieldName, fallback = []) {
  const val = getRawValue(source, fieldName);
  if (!val) return fallback;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return fallback;
}

/**
 * Get Link URL or link object (External Link, Content Reference)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {string} [fallback='#']
 * @returns {string}
 */
function GetLink(source, fieldName, fallback = '#') {
  const val = getRawValue(source, fieldName);
  if (!val) return fallback;
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return fallback;
    if (s.startsWith('{')) {
      try {
        const parsed = JSON.parse(s);
        if (parsed && typeof parsed === 'object') {
          const parsedUrl = String(parsed.url || parsed.href || '').trim();
          if (parsedUrl) return parsedUrl;
          if (parsed.id) return `/item/${parsed.id}`;
          return fallback;
        }
      } catch {}
    }
    if (/^[0-9a-f]{24}$/i.test(s)) return `/item/${s}`;
    return s;
  }
  if (typeof val === 'object') {
    return val.url || val.href || (val.id ? `/item/${val.id}` : fallback);
  }
  return fallback;
}

/**
 * Get array of strings (Checkbox List, Tag Input, Multi-Item List)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {string[]} [fallback=[]]
 * @returns {string[]}
 */
function GetList(source, fieldName, fallback = []) {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  if (Array.isArray(val)) return val.map((x) => String(x));
  if (typeof val === 'string') {
    const t = val.trim();
    if (!t) return fallback;
    if (t.startsWith('[')) {
      try {
        const parsed = JSON.parse(t);
        if (Array.isArray(parsed)) return parsed.map((x) => String(x));
      } catch {}
    }
    return t.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return fallback;
}

/**
 * Safely parse JSON field (JSON Data, Key-Value Map, Geo Location, Date Range)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {any} [fallback=null]
 * @returns {any}
 */
function GetJson(source, fieldName, fallback = null) {
  const val = getRawValue(source, fieldName);
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/**
 * Get Repeater items array (Repeater)
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {Array<any>} [fallback=[]]
 * @returns {Array<any>}
 */
function GetRepeater(source, fieldName, fallback = []) {
  const val = getRawValue(source, fieldName);
  return parseRepeater(val, fallback);
}

/**
 * Get Multilist resolved items or ID list (Multilist).
 * - If `source` is an EJS `items(fieldName, opts)` helper or `{ items: fn }`, awaits resolved DTOs.
 * - Otherwise extracts and returns the array of selected item IDs (or maps via `opts.refMap` if provided).
 *
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {object} [opts={}]
 * @returns {Promise<Array<any>>}
 */
async function GetMultipleList(source, fieldName, opts = {}) {
  const names = Array.isArray(fieldName) ? fieldName : [fieldName];
  const itemsFn = typeof source === 'function'
    ? source
    : (source && typeof source.items === 'function' ? source.items : null);

  if (itemsFn && opts.rawIdsOnly !== true) {
    for (const name of names) {
      const resolved = await itemsFn(name, opts);
      if (Array.isArray(resolved) && resolved.length > 0) {
        return resolved;
      }
    }
    return [];
  }

  const ids = GetList(source, names, []).filter((id) => /^[0-9a-f]{24}$/i.test(id));
  if (opts.refMap instanceof Map) {
    return ids.map((id) => opts.refMap.get(id)).filter(Boolean);
  }
  return ids;
}

const GetMultilist = GetMultipleList;
const GetMutipleList = GetMultipleList;

/**
 * Get Rich Text HTML resolved safely (async — must use `await GetRichText('Body')`).
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {Function|null} richTextResolver
 * @param {string} [fallback='']
 * @returns {Promise<string>}
 */
async function GetRichText(source, fieldName, richTextResolver = null, fallback = '') {
  const raw = GetString(source, fieldName, fallback);
  if (!raw) return '';
  if (typeof richTextResolver === 'function') {
    return richTextResolver(raw);
  }
  return raw;
}

/**
 * Get safe Video Embed iframe URL (YouTube/Vimeo).
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {Function|null} embedResolver
 * @param {string} [fallback='']
 * @returns {string}
 */
function GetVideoEmbed(source, fieldName, embedResolver = null, fallback = '') {
  const raw = GetString(source, fieldName, fallback);
  if (!raw) return '';
  if (typeof embedResolver === 'function') {
    return embedResolver(raw);
  }
  try {
    const videoDef = require('../fields/definitions/video-embed');
    return videoDef.toEmbedUrl(raw);
  } catch {
    return '';
  }
}

/**
 * Get normalized External Link object ({ url, text, target, nofollow, rel, hasUrl }).
 * @param {any} source
 * @param {string|string[]} fieldName
 * @param {object} [fallback={}]
 * @returns {{ url: string, text: string, target: string, nofollow: boolean, rel: string, hasUrl: boolean }}
 */
function GetExternalLink(source, fieldName, fallback = {}) {
  const obj = GetJson(source, fieldName, null);
  const rawUrl = (obj && typeof obj === 'object' && obj.url)
    ? String(obj.url).trim()
    : GetLink(source, fieldName, fallback.url || '');
  const safeUrl = /^(javascript|data|vbscript):/i.test(rawUrl) ? '' : rawUrl;
  const cleanUrl = safeUrl === '#' ? '' : safeUrl;
  const target = (obj && obj.target === '_blank') ? '_blank' : (fallback.target || '_self');
  const nofollow = Boolean(obj ? obj.nofollow : fallback.nofollow);
  const text = (obj && obj.text) ? String(obj.text) : (fallback.text || cleanUrl);
  const relParts = [];
  if (target === '_blank') relParts.push('noopener', 'noreferrer');
  if (nofollow) relParts.push('nofollow');
  return {
    url: cleanUrl || '#',
    text,
    target,
    nofollow,
    rel: relParts.join(' '),
    hasUrl: Boolean(cleanUrl),
  };
}

/**
 * Create a bound helper object for EJS views or services:
 *   const cms = createCmsHelpers({ field, fields, items, richText, videoEmbedUrl });
 *   GetString('Title');
 *   await GetRichText('Body');
 *   await GetMultipleList('ReviewsList');
 *   cms.GetString(card, 'CardTitle'); // For child items inside loops
 *
 * @param {{ field?: Function, fields?: object|Map, items?: Function, richText?: Function, videoEmbedUrl?: Function }} ctx
 */
function createCmsHelpers(ctx = {}) {
  const source = ctx.field || ctx.fields || ctx;
  const mlSource = ctx.items || ctx;
  const rtFn = typeof ctx.richText === 'function' ? ctx.richText : null;
  const veFn = typeof ctx.videoEmbedUrl === 'function' ? ctx.videoEmbedUrl : null;

  return {
    GetString: (name, fallback = '') => GetString(source, name, fallback),
    GetRichText: (name, fallback = '') => GetRichText(source, name, rtFn, fallback),
    GetInt: (name, fallback = 0) => GetInt(source, name, fallback),
    GetFloat: (name, fallback = 0) => GetFloat(source, name, fallback),
    GetNumber: (name, fallback = 0) => GetNumber(source, name, fallback),
    GetBool: (name, fallback = false) => GetBool(source, name, fallback),
    GetDate: (name, fallback = null) => GetDate(source, name, fallback),
    GetImage: (name, fallback = '') => GetImage(source, name, fallback),
    GetGallery: (name, fallback = []) => GetGallery(source, name, fallback),
    GetVideoEmbed: (name, fallback = '') => GetVideoEmbed(source, name, veFn, fallback),
    GetLink: (name, fallback = '#') => GetLink(source, name, fallback),
    GetExternalLink: (name, fallback = {}) => GetExternalLink(source, name, fallback),
    GetList: (name, fallback = []) => GetList(source, name, fallback),
    GetJson: (name, fallback = null) => GetJson(source, name, fallback),
    GetRepeater: (name, fallback = []) => GetRepeater(source, name, fallback),
    GetMultipleList: (name, opts = {}) => GetMultipleList(mlSource, name, opts),
    GetMultilist: (name, opts = {}) => GetMultipleList(mlSource, name, opts),
    GetMutipleList: (name, opts = {}) => GetMultipleList(mlSource, name, opts),
    // Unbound namespace for reading fields on child items (Multilist/Repeater rows)
    cms: {
      GetString,
      GetRichText: (itemObj, name, fallback = '') => GetRichText(itemObj, name, rtFn, fallback),
      GetInt,
      GetFloat,
      GetNumber,
      GetBool,
      GetDate,
      GetImage,
      GetGallery,
      GetVideoEmbed: (itemObj, name, fallback = '') => GetVideoEmbed(itemObj, name, veFn, fallback),
      GetLink,
      GetExternalLink,
      GetList,
      GetJson,
      GetRepeater,
      GetMultipleList,
    },
  };
}

module.exports = {
  getRawValue,
  parseRepeater,
  GetString,
  GetRichText,
  GetInt,
  GetFloat,
  GetNumber,
  GetBool,
  GetDate,
  GetImage,
  GetGallery,
  GetVideoEmbed,
  GetLink,
  GetExternalLink,
  GetList,
  GetJson,
  GetRepeater,
  GetMultipleList,
  GetMultilist,
  GetMutipleList,
  createCmsHelpers,
};
