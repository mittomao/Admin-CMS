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

  // 4. Global Quick Search (Ctrl + K / Cmd + K + Live Search Dropdown)
  const searchInput = document.getElementById('globalSearchInput');
  const searchDropdown = document.getElementById('globalSearchDropdown');
  const searchWrapper = document.getElementById('globalSearchWrapper');

  const ADMIN_SHORTCUTS = [
    { name: 'Launchpad', desc: 'Bảng điều khiển tổng quan', url: '/admin/launchpad', icon: 'ti-layout-grid' },
    { name: 'Content Editor', desc: 'Biên tập cây nội dung', url: '/admin/content-editor', icon: 'ti-article' },
    { name: 'Live Preview (Responsive)', desc: 'Xem trước trang Desktop / Tablet / Mobile trong Content Editor', url: '/admin/content-editor?openPreview=1', icon: 'ti-device-desktop' },
    { name: 'Template Manager', desc: 'Thiết kế Template & 33 Custom Fields', url: '/admin/template-manager', icon: 'ti-template' },
    { name: 'Media Library', desc: 'Thư viện hình ảnh Cloudinary', url: '/admin/media-library', icon: 'ti-photo' },
    { name: 'Workbox', desc: 'Phê duyệt nội dung Workflow', url: '/admin/workbox', icon: 'ti-checkbox' },
    { name: 'Publish Manager', desc: 'Xuất bản Master → Web', url: '/admin/publish-manager', icon: 'ti-rocket' },
    { name: 'Site Settings & SEO', desc: 'Logo, GA4, Email, Redirect 301 & 404 Monitor', url: '/admin/site-settings', icon: 'ti-world-cog' },
    { name: 'Menu Builder', desc: 'Quản lý Menu đa cấp (Header & Footer)', url: '/admin/menus', icon: 'ti-menu-deep' },
    { name: 'Hộp thư Liên hệ (Forms)', desc: 'Lead Inbox & Xuất CSV', url: '/admin/forms', icon: 'ti-mail-opened' },
    { name: 'Hướng dẫn làm quen', desc: 'Lộ trình 5 phút sử dụng CMS', url: '/admin/guide', icon: 'ti-help-circle' },
    { name: 'Sổ tay NPM Scripts', desc: 'Tra cứu chức năng toàn bộ lệnh CLI trong package.json', url: '/admin/guide/scripts', icon: 'ti-terminal-2' },
    { name: 'Tài liệu 33 Fields (Dev)', desc: 'Hướng dẫn thiết lập & Code EJS cmsUtils.js', url: '/admin/guide/fields-setup', icon: 'ti-book-2' },
    { name: 'Recycle Bin (Thùng rác)', desc: 'Khôi phục mục đã xóa', url: '/admin/recycle-bin', icon: 'ti-trash' },
    { name: 'Backup & Restore', desc: 'Sao lưu mã hóa AES-256', url: '/admin/backups', icon: 'ti-database-export' },
    { name: 'Users & Security', desc: 'Quản lý tài khoản & phân quyền', url: '/admin/security/users', icon: 'ti-users' },
    { name: 'Hồ sơ & Đổi mật khẩu', desc: 'Cập nhật tài khoản cá nhân', url: '/admin/profile', icon: 'ti-user-cog' },
    { name: 'Control Panel', desc: 'System Health & Render Cache', url: '/admin/control-panel', icon: 'ti-activity-heartbeat' },
  ];

  let searchTimer = null;
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function renderGlobalSearchResults(q, itemResults = []) {
    if (!searchDropdown) return;
    const lowerQ = q.toLowerCase();
    const matchedApps = ADMIN_SHORTCUTS.filter((a) => !lowerQ || (a.name + ' ' + a.desc).toLowerCase().includes(lowerQ)).slice(0, 5);

    let html = '';
    if (matchedApps.length > 0) {
      html += '<div class="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Ứng dụng &amp; Lối tắt</div>';
      html += matchedApps.map((a) => `
        <a href="${escHtml(a.url)}" class="dropdown-item d-flex align-items-center gap-2 rounded-2 py-1.5 px-2 text-xs js-gs-link">
          <i class="ti ${escHtml(a.icon)} text-slate-500"></i>
          <div class="min-w-0 flex-1">
            <div class="font-semibold text-slate-800 dark:text-slate-100 text-truncate">${escHtml(a.name)}</div>
            <div class="text-[10px] text-slate-400 text-truncate">${escHtml(a.desc)}</div>
          </div>
        </a>
      `).join('');
    }

    if (q.length >= 2) {
      html += '<div class="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-top border-slate-100 dark:border-slate-800 mt-1">Nội dung trên Cây</div>';
      if (itemResults.length > 0) {
        html += itemResults.slice(0, 6).map((it) => {
          const id = it._id || it.id || '';
          const name = it.displayName || it.name || 'Item';
          const path = it.path || '';
          return `
            <a href="/admin/content-editor?itemId=${encodeURIComponent(id)}" class="dropdown-item d-flex align-items-center gap-2 rounded-2 py-1.5 px-2 text-xs js-gs-link">
              <i class="ti ti-file-text text-blue-500"></i>
              <div class="min-w-0 flex-1">
                <div class="font-semibold text-slate-800 dark:text-slate-100 text-truncate">${escHtml(name)}</div>
                <div class="text-[10px] text-slate-400 font-mono text-truncate">${escHtml(path)}</div>
              </div>
            </a>
          `;
        }).join('');
      } else {
        html += '<div class="px-2 py-2 text-xs text-slate-400 text-center">Không tìm thấy trang nội dung phù hợp.</div>';
      }
    }

    searchDropdown.innerHTML = html || '<div class="p-3 text-xs text-slate-400 text-center">Nhập từ khóa để tìm kiếm...</div>';
    searchDropdown.classList.add('show');
  }

  if (searchInput && searchDropdown) {
    searchInput.addEventListener('focus', () => {
      renderGlobalSearchResults(searchInput.value.trim(), []);
    });

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim();
      renderGlobalSearchResults(q, []);
      clearTimeout(searchTimer);
      if (q.length >= 2) {
        searchTimer = setTimeout(async () => {
          try {
            const resp = await fetch(`/api/items/search?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
            const json = resp.ok ? await resp.json() : null;
            const list = Array.isArray(json?.data) ? json.data : (Array.isArray(json?.items) ? json.items : (Array.isArray(json) ? json : []));
            renderGlobalSearchResults(q, list);
          } catch {}
        }, 250);
      }
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        searchDropdown.classList.remove('show');
        searchInput.blur();
      } else if (e.key === 'Enter') {
        const firstLink = searchDropdown.querySelector('.js-gs-link');
        if (firstLink) {
          e.preventDefault();
          window.location.href = firstLink.getAttribute('href');
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (searchWrapper && !searchWrapper.contains(e.target)) {
        searchDropdown.classList.remove('show');
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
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

