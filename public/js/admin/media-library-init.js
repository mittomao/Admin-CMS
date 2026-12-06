import { MediaBrowser } from '/js/admin/media-browser.js';

document.addEventListener('DOMContentLoaded', () => {
  const rootEl = document.getElementById('mediaPageBrowser');
  if (!rootEl) return;
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const csrfToken = rootEl.getAttribute('data-csrf') || (csrfMeta ? csrfMeta.getAttribute('content') : '') || '';
  window._pageMediaBrowser = new MediaBrowser(rootEl, { csrfToken });
  window._pageMediaBrowser.init();
});
