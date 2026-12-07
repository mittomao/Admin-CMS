'use strict';

(function initSiteManager() {
  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') || '' : '';
  }

  function readBootstrap() {
    const el = document.getElementById('siteManagerData');
    if (!el) return { sites: [], contentRoot: '/root/content' };
    try {
      return JSON.parse(el.textContent || '{}');
    } catch {
      return { sites: [], contentRoot: '/root/content' };
    }
  }

  function notify(message, type) {
    if (typeof window.showAdminToast === 'function') {
      window.showAdminToast(message, type || 'info');
    } else if (typeof window.tcToast === 'function') {
      window.tcToast(message, type || 'info');
    } else if (typeof window.tcAlert === 'function') {
      window.tcAlert({ title: 'Multi-Site Manager', message, variant: type || 'info' });
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const bootstrapData = readBootstrap();
  let sites = Array.isArray(bootstrapData.sites) ? bootstrapData.sites : [];
  const contentRoot = bootstrapData.contentRoot || '/root/content';
  let modalInstance = null;

  function getModal() {
    const el = document.getElementById('siteDefinitionModal');
    if (!el || !window.bootstrap) return null;
    if (!modalInstance) {
      modalInstance = new window.bootstrap.Modal(el);
    }
    return modalInstance;
  }

  function openCreateModal() {
    document.getElementById('siteModalTitle').textContent = 'Thêm Website / Domain mới';
    document.getElementById('siteFormId').value = '';
    const keyInput = document.getElementById('siteKeyInput');
    keyInput.value = '';
    keyInput.readOnly = false;
    document.getElementById('siteNameInput').value = '';
    document.getElementById('siteHostnamesInput').value = '';
    document.getElementById('siteRootPathInput').value = `${contentRoot}/`;
    document.getElementById('siteStartItemInput').value = `${contentRoot}/Home`;
    document.getElementById('siteViewsSubdirInput').value = '';
    document.getElementById('siteDefaultLangInput').value = '';
    document.getElementById('siteIsActiveInput').checked = true;
    document.getElementById('siteIsDefaultInput').checked = sites.length === 0;
    document.getElementById('siteRobotsDisallowInput').checked = false;
    document.getElementById('siteScaffoldTreeInput').checked = true;

    ['optSiteName', 'optTagline', 'optLogoUrl', 'optFaviconUrl', 'optContactEmail', 'optHotline', 'optFooterText', 'optMetaDesc', 'optAnalytics'].forEach(
      (id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      }
    );

    const m = getModal();
    if (m) m.show();
  }

  function openEditModal(siteId) {
    const site = sites.find((s) => String(s._id) === String(siteId));
    if (!site) return;

    document.getElementById('siteModalTitle').textContent = `Chỉnh sửa Site: ${site.name}`;
    document.getElementById('siteFormId').value = site._id;
    const keyInput = document.getElementById('siteKeyInput');
    keyInput.value = site.key || '';
    keyInput.readOnly = true;
    document.getElementById('siteNameInput').value = site.name || '';
    document.getElementById('siteHostnamesInput').value = (site.hostnames || []).join('\n');
    document.getElementById('siteRootPathInput').value = site.rootPath || contentRoot;
    document.getElementById('siteStartItemInput').value = site.startItemPath || `${contentRoot}/Home`;
    document.getElementById('siteViewsSubdirInput').value = site.viewsSubdir || '';
    document.getElementById('siteDefaultLangInput').value = site.defaultLanguage || '';
    document.getElementById('siteIsActiveInput').checked = site.isActive !== false;
    document.getElementById('siteIsDefaultInput').checked = Boolean(site.isDefault);
    document.getElementById('siteRobotsDisallowInput').checked = Boolean(site.robotsDisallowAll);
    document.getElementById('siteScaffoldTreeInput').checked = false;

    const st = site.settings || {};
    document.getElementById('optSiteName').value = st.siteName || '';
    document.getElementById('optTagline').value = st.tagline || '';
    document.getElementById('optLogoUrl').value = st.logoUrl || '';
    document.getElementById('optFaviconUrl').value = st.faviconUrl || '';
    document.getElementById('optContactEmail').value = st.contactEmail || '';
    document.getElementById('optHotline').value = st.hotline || '';
    document.getElementById('optFooterText').value = st.footerText || '';
    document.getElementById('optMetaDesc').value = st.defaultMetaDescription || '';
    document.getElementById('optAnalytics').value = st.analyticsCode || '';

    const m = getModal();
    if (m) m.show();
  }

  async function submitSiteForm(e) {
    e.preventDefault();
    const id = document.getElementById('siteFormId').value.trim();
    const payload = {
      key: document.getElementById('siteKeyInput').value.trim(),
      name: document.getElementById('siteNameInput').value.trim(),
      hostnames: document.getElementById('siteHostnamesInput').value,
      rootPath: document.getElementById('siteRootPathInput').value.trim(),
      startItemPath: document.getElementById('siteStartItemInput').value.trim(),
      viewsSubdir: document.getElementById('siteViewsSubdirInput').value.trim(),
      defaultLanguage: document.getElementById('siteDefaultLangInput').value,
      isActive: document.getElementById('siteIsActiveInput').checked,
      isDefault: document.getElementById('siteIsDefaultInput').checked,
      robotsDisallowAll: document.getElementById('siteRobotsDisallowInput').checked,
      scaffoldTree: document.getElementById('siteScaffoldTreeInput').checked,
      settings: {
        siteName: document.getElementById('optSiteName').value.trim(),
        tagline: document.getElementById('optTagline').value.trim(),
        logoUrl: document.getElementById('optLogoUrl').value.trim(),
        faviconUrl: document.getElementById('optFaviconUrl').value.trim(),
        contactEmail: document.getElementById('optContactEmail').value.trim(),
        hotline: document.getElementById('optHotline').value.trim(),
        footerText: document.getElementById('optFooterText').value.trim(),
        defaultMetaDescription: document.getElementById('optMetaDesc').value.trim(),
        analyticsCode: document.getElementById('optAnalytics').value.trim(),
      },
    };

    const btn = document.getElementById('btnSaveSite');
    if (btn) btn.disabled = true;

    try {
      const url = id ? `/api/sites/${encodeURIComponent(id)}` : '/api/sites';
      const method = id ? 'PUT' : 'POST';
      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify(payload),
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) {
        notify(res.message || 'Không thể lưu cấu hình Site.', 'error');
        return;
      }
      notify(res.message || 'Đã lưu cấu hình Site.', 'success');
      window.location.reload();
    } catch {
      notify('Lỗi kết nối khi lưu cấu hình Site.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function deleteSite(id, name) {
    const confirmed =
      typeof window.tcConfirm === 'function'
        ? await window.tcConfirm({
            title: 'Xóa cấu hình Site',
            message: `Bạn có chắc chắn muốn xóa cấu hình định tuyến cho "${name}" không? (Dữ liệu bài viết trong Content Tree sẽ KHÔNG bị xóa.)`,
            variant: 'danger',
            confirmText: 'Xóa cấu hình',
          })
        : true;
    if (!confirmed) return;

    try {
      const resp = await fetch(`/api/sites/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() },
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) {
        notify(res.message || 'Không thể xóa Site.', 'error');
        return;
      }
      notify(res.message || 'Đã xóa Site.', 'success');
      window.location.reload();
    } catch {
      notify('Lỗi kết nối khi xóa Site.', 'error');
    }
  }

  async function testHostname() {
    const input = document.getElementById('testHostnameInput');
    const resultEl = document.getElementById('testHostnameResult');
    if (!input || !resultEl) return;
    const hostname = input.value.trim();
    if (!hostname) {
      notify('Vui lòng nhập hostname cần kiểm tra.', 'warning');
      return;
    }

    try {
      const resp = await fetch(`/api/sites/test-resolve?hostname=${encodeURIComponent(hostname)}`);
      const res = await resp.json();
      if (!resp.ok || !res.success) {
        resultEl.className = 'mt-2 small alert alert-danger py-2 mb-0';
        resultEl.textContent = res.message || 'Lỗi kiểm tra hostname.';
        return;
      }
      const m = res.matched || {};
      resultEl.className = 'mt-2 small alert alert-success py-2 mb-0';
      resultEl.innerHTML = `Hostname <code>${escapeHtml(hostname)}</code> &rarr; khớp Site <strong>${escapeHtml(m.name)}</strong> (<code>${escapeHtml(m.key)}</code>) · Root: <code>${escapeHtml(m.rootPath)}</code> · Start: <code>${escapeHtml(m.startItemPath)}</code>${m.isVirtualDefault ? ' <span class="badge bg-secondary ms-1">Fallback mặc định</span>' : ''}`;
    } catch {
      notify('Không thể kết nối đến API kiểm tra.', 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btnOpenCreateSite')?.addEventListener('click', openCreateModal);
    document.getElementById('siteDefinitionForm')?.addEventListener('submit', submitSiteForm);
    document.getElementById('btnTestHostname')?.addEventListener('click', testHostname);

    document.getElementById('testHostnameInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        testHostname();
      }
    });

    // Auto-fill rootPath & startItemPath from key when creating a new site
    document.getElementById('siteKeyInput')?.addEventListener('input', (e) => {
      if (document.getElementById('siteFormId').value) return;
      const cleanKey = e.target.value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-');
      if (cleanKey) {
        document.getElementById('siteRootPathInput').value = `${contentRoot}/${cleanKey}`;
        document.getElementById('siteStartItemInput').value = `${contentRoot}/${cleanKey}/Home`;
      }
    });

    document.addEventListener('click', (e) => {
      if (e.target.closest('.js-open-create-empty')) {
        openCreateModal();
        return;
      }
      const editBtn = e.target.closest('.js-edit-site');
      if (editBtn) {
        openEditModal(editBtn.dataset.siteId);
        return;
      }
      const delBtn = e.target.closest('.js-delete-site');
      if (delBtn) {
        deleteSite(delBtn.dataset.siteId, delBtn.dataset.siteName || '');
      }
    });
  });
})();
