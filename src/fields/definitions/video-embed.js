const ALLOWED_VIDEO_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

function isSafeVideoUrl(rawUrl) {
  if (!rawUrl) return true;
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_VIDEO_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function toEmbedUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || !isSafeVideoUrl(trimmed)) return '';
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : '';
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      if (u.pathname.startsWith('/embed/')) return trimmed;
      const id = u.searchParams.get('v');
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : '';
    }
    if (host.includes('vimeo.com')) {
      if (host === 'player.vimeo.com') return trimmed;
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : '';
    }
  } catch {
    return '';
  }
  return '';
}

module.exports = {
  type: 'Video Embed',
  displayName: 'Video Embed (Nhúng Video)',
  category: 'Media',
  icon: 'ti ti-video',
  viewSlug: 'video-embed',
  defaultConfig: {
    placeholder: 'https://www.youtube.com/watch?v=... hoặc Vimeo URL',
  },
  isSafeVideoUrl,
  toEmbedUrl,
  validate(val, def = {}) {
    const isRequired = def.required || def.validation?.required;
    const trimmed = val !== null && val !== undefined ? String(val).trim() : '';
    if (isRequired && !trimmed) {
      return `${def.title || def.name} là trường bắt buộc.`;
    }
    if (trimmed && !isSafeVideoUrl(trimmed)) {
      return `${def.title || def.name} chỉ hỗ trợ đường dẫn video hợp lệ từ YouTube hoặc Vimeo.`;
    }
    return null;
  },
  sanitize(val) {
    if (!val) return '';
    const trimmed = String(val).trim();
    return isSafeVideoUrl(trimmed) ? trimmed : '';
  },
};

