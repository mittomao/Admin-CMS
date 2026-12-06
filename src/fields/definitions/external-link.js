function isSafeUrl(rawUrl) {
  if (!rawUrl) return true;
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return true;
  // Block dangerous schemes (javascript:, data:, vbscript:, etc.)
  const lower = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return false;
  }
  return /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(trimmed);
}

function sanitizeSafeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  return isSafeUrl(trimmed) ? trimmed : '';
}

module.exports = {
  type: 'External Link',
  displayName: 'External Link (Liên Kết Ngoài)',
  category: 'Relationship',
  icon: 'ti ti-link',
  viewSlug: 'external-link',
  defaultConfig: {
    allowTargetBlank: true,
    allowNofollow: true,
  },
  isSafeUrl,
  validate(val, def = {}) {
    const isRequired = def.required || def.validation?.required;
    const rawUrl = typeof val === 'object' && val !== null ? val.url : val;
    const urlStr = rawUrl !== null && rawUrl !== undefined ? String(rawUrl).trim() : '';
    if (isRequired && !urlStr) {
      return `${def.title || def.name} là trường bắt buộc.`;
    }
    if (urlStr && !isSafeUrl(urlStr)) {
      return `${def.title || def.name} chứa đường dẫn không hợp lệ hoặc không an toàn (chỉ cho phép http/https, /, #, mailto:, tel:).`;
    }
    return null;
  },
  sanitize(val) {
    if (!val) return { url: '', text: '', target: '_self', nofollow: false };
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (typeof parsed === 'object' && parsed !== null) {
          return {
            url: sanitizeSafeUrl(parsed.url),
            text: String(parsed.text || '').trim(),
            target: parsed.target === '_blank' ? '_blank' : '_self',
            nofollow: Boolean(parsed.nofollow),
          };
        }
      } catch {
        // Plain URL string fallback
        return {
          url: sanitizeSafeUrl(val),
          text: '',
          target: '_self',
          nofollow: false,
        };
      }
    }
    if (typeof val === 'object' && val !== null) {
      return {
        url: sanitizeSafeUrl(val.url),
        text: String(val.text || '').trim(),
        target: val.target === '_blank' ? '_blank' : '_self',
        nofollow: Boolean(val.nofollow),
      };
    }
    return { url: '', text: '', target: '_self', nofollow: false };
  },
};
