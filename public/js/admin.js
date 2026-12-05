/**
 * Admin CMS Frontend Entrypoint
 */
import { initThemeEngine } from './admin/theme-engine.js';
import { initFormValidator } from './admin/form-validator.js';
import { initDraftAutosave } from './admin/draft-autosave.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize Theme Engine (Dark/Light)
  initThemeEngine();

  // 2. Initialize Form Validator & Toast Manager
  initFormValidator();

  // 2.5. Initialize Content Editor Local Draft Autosave
  initDraftAutosave();

  // 3. Initialize Bootstrap Tooltips & Popovers if available
  if (window.bootstrap) {
    const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
    tooltipTriggerList.forEach((el) => new window.bootstrap.Tooltip(el));

    const popoverTriggerList = document.querySelectorAll('[data-bs-toggle="popover"]');
    popoverTriggerList.forEach((el) => new window.bootstrap.Popover(el));
  }

  // 4. Global Keyboard Shortcut: Ctrl + K / Cmd + K to focus Global Search
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      const searchInput = document.getElementById('globalSearchInput');
      if (searchInput) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    }
  });

  // 5. Live Notification Bell Loader
  const notifList = document.getElementById('adminNotifList');
  const notifDot = document.getElementById('adminNotifDot');
  const notifCountBadge = document.getElementById('adminNotifCountBadge');
  if (notifList) {
    fetch('/api/workbox/notifications', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!res || !res.success) return;
        const items = Array.isArray(res.notifications) ? res.notifications : [];
        if (notifCountBadge) notifCountBadge.textContent = String(items.length);
        if (items.length === 0) {
          if (notifDot) notifDot.classList.add('d-none');
          return;
        }
        if (notifDot) notifDot.classList.remove('d-none');
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        notifList.className = 'divide-y divide-slate-100 dark:divide-slate-800 text-start';
        notifList.innerHTML = items.map((n) => `
          <a href="${esc(n.url)}" class="d-flex align-items-start gap-2.5 py-2 px-1 text-decoration-none rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition">
            <i class="ti ${esc(n.icon || 'ti-bell')} mt-0.5 text-${n.type === 'danger' ? 'danger' : 'warning'}"></i>
            <div class="flex-1 min-w-0">
              <div class="text-xs font-semibold text-slate-800 dark:text-slate-100">${esc(n.title)}</div>
              <div class="text-[11px] text-slate-500 truncate">${esc(n.subtitle)}</div>
            </div>
          </a>
        `).join('');
      })
      .catch(() => {});
  }
});

