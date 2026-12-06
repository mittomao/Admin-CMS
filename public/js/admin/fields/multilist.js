/**
 * Multilist Field Client Handler
 * Dual-list picker backed by companion Datasource field + /api/items/multilist-options
 */
(function () {
  function getCsrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseIds(rawVal) {
    if (!rawVal) return [];
    if (Array.isArray(rawVal)) return rawVal.map((s) => String(s).trim()).filter(Boolean);
    const trimmed = String(rawVal).trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map((s) => String(s).trim()).filter(Boolean) : [];
      } catch {
        return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
      }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  }

  function initMultilistContainer(container) {
    if (!container || container._multilistInit) return;
    container._multilistInit = true;

    const form = container.closest('form') || document;
    const valueInput = container.querySelector('.multilist-value-input');
    const allListEl = container.querySelector('.multilist-all-list');
    const selectedListEl = container.querySelector('.multilist-selected-list');
    const allCountEl = container.querySelector('.multilist-all-count');
    const selectedCountEl = container.querySelector('.multilist-selected-count');
    const searchInput = container.querySelector('.multilist-search-input');
    const warningBanner = container.querySelector('.multilist-warning-banner');
    const warningText = container.querySelector('.multilist-warning-text');

    const addBtn = container.querySelector('.btn-multilist-add');
    const removeBtn = container.querySelector('.btn-multilist-remove');
    const upBtn = container.querySelector('.btn-multilist-up');
    const downBtn = container.querySelector('.btn-multilist-down');

    const datasourceId = (container.getAttribute('data-datasource-id') || '').trim();
    const dsLabelEl = container.querySelector('.multilist-ds-label');
    const templateFilter = container.getAttribute('data-template') || '';
    const maxAttr = container.getAttribute('data-max');
    const maxItems = maxAttr ? parseInt(maxAttr, 10) : null;
    const allowDuplicates = container.getAttribute('data-allow-duplicates') === 'true';
    const includeSubfolders = container.getAttribute('data-include-subfolders') !== 'false';
    const displayField = container.getAttribute('data-display-field') || '';
    const readOnly = container.getAttribute('data-readonly') === 'true';

    let selectedIds = parseIds(valueInput ? valueInput.value : '[]');
    let candidateItems = [];
    let resolvedSelectedMap = new Map();
    let activeAllId = null;
    let activeSelectedIdx = -1;
    let currentDatasourceValid = false;
    let currentDatasourceReason = '';

    function getDatasourceId() {
      return datasourceId;
    }

    function syncInputAndCount() {
      if (valueInput) {
        valueInput.value = JSON.stringify(selectedIds);
        valueInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (selectedCountEl) {
        selectedCountEl.textContent = `Đã chọn: ${selectedIds.length}${maxItems ? `/${maxItems}` : ''}`;
      }
    }

    function renderAllList() {
      if (!allListEl) return;

      if (!datasourceId) {
        allListEl.innerHTML = '<div class="text-center py-4 px-2 text-amber-600"><i class="ti ti-alert-circle me-1"></i>Template chưa cấu hình thư mục Datasource</div>';
        if (allCountEl) allCountEl.textContent = '0';
        return;
      }

      if (!currentDatasourceValid) {
        allListEl.innerHTML = `<div class="text-center py-4 px-2 text-slate-400"><i class="ti ti-folder-off d-block fs-2 mb-1"></i>${escapeHtml(currentDatasourceReason || 'Chưa chọn datasource')}</div>`;
        if (allCountEl) allCountEl.textContent = '0';
        return;
      }

      const available = allowDuplicates
        ? candidateItems
        : candidateItems.filter((it) => !selectedIds.includes(it._id));

      if (allCountEl) allCountEl.textContent = String(available.length);

      if (available.length === 0) {
        allListEl.innerHTML = '<div class="text-center py-4 text-slate-400">Không còn mục khả dụng</div>';
        return;
      }

      allListEl.innerHTML = available
        .map((it) => {
          const isActive = activeAllId === it._id;
          const label = it.displayValue || it.displayName || it.name;
          return `
            <div class="multilist-all-item d-flex align-items-center justify-content-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer border ${isActive ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 text-blue-700' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}" data-id="${escapeHtml(it._id)}">
              <div class="min-w-0 flex-fill">
                <div class="fw-medium text-truncate">${escapeHtml(label)}</div>
                <div class="text-[10px] text-slate-400 font-mono text-truncate">${escapeHtml(it.name)}</div>
              </div>
              ${!readOnly ? '<i class="ti ti-plus text-slate-400 flex-shrink-0"></i>' : ''}
            </div>
          `;
        })
        .join('');

      allListEl.querySelectorAll('.multilist-all-item').forEach((el) => {
        el.addEventListener('click', () => {
          activeAllId = el.getAttribute('data-id');
          renderAllList();
        });
        el.addEventListener('dblclick', () => {
          if (readOnly) return;
          addItemById(el.getAttribute('data-id'));
        });
      });
    }

    function renderSelectedList() {
      if (!selectedListEl) return;

      if (selectedIds.length === 0) {
        selectedListEl.innerHTML = '<div class="text-center py-4 text-slate-400">Chưa có mục nào được chọn</div>';
        if (warningBanner) warningBanner.classList.add('d-none');
        return;
      }

      let outCount = 0;
      let missingCount = 0;

      selectedListEl.innerHTML = selectedIds
        .map((id, idx) => {
          const meta = resolvedSelectedMap.get(id) || {
            _id: id,
            name: id,
            displayName: `ID: ${id}`,
            outOfDatasource: false,
            missing: false,
          };
          if (meta.missing) missingCount += 1;
          else if (meta.outOfDatasource) outCount += 1;

          const isActive = activeSelectedIdx === idx;
          const label = meta.displayValue || meta.displayName || meta.name;
          let badge = '';
          if (meta.missing) {
            badge = '<span class="badge bg-red-50 text-red-700 border border-red-200 text-[9px]">Không tồn tại</span>';
          } else if (meta.outOfDatasource) {
            badge = '<span class="badge bg-amber-50 text-amber-700 border border-amber-200 text-[9px]">Ngoài datasource</span>';
          }

          return `
            <div class="multilist-selected-item d-flex align-items-center justify-content-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer border ${isActive ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 text-blue-700' : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}" data-idx="${idx}" data-id="${escapeHtml(id)}">
              <div class="min-w-0 flex-fill">
                <div class="d-flex align-items-center gap-1.5">
                  <span class="text-[10px] text-slate-400 font-mono">#${idx + 1}</span>
                  <span class="fw-medium text-truncate">${escapeHtml(label)}</span>
                  ${badge}
                </div>
                <div class="text-[10px] text-slate-400 font-mono text-truncate">${escapeHtml(meta.path || meta.name)}</div>
              </div>
              ${!readOnly ? '<button type="button" class="btn btn-ghost-danger btn-icon btn-sm p-0.5 btn-quick-remove" title="Bỏ chọn"><i class="ti ti-x text-xs"></i></button>' : ''}
            </div>
          `;
        })
        .join('');

      if (warningBanner && warningText) {
        if (outCount > 0 || missingCount > 0) {
          const msgs = [];
          if (outCount > 0) msgs.push(`${outCount} mục nằm ngoài thư mục datasource hiện tại (sẽ bị ẩn khi hiển thị)`);
          if (missingCount > 0) msgs.push(`${missingCount} mục không tồn tại hoặc đã bị xoá`);
          warningText.textContent = msgs.join(' · ');
          warningBanner.classList.remove('d-none');
          warningBanner.classList.add('d-flex');
        } else {
          warningBanner.classList.add('d-none');
          warningBanner.classList.remove('d-flex');
        }
      }

      selectedListEl.querySelectorAll('.multilist-selected-item').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('.btn-quick-remove')) {
            e.stopPropagation();
            if (readOnly) return;
            const idx = parseInt(el.getAttribute('data-idx'), 10);
            removeAtIndex(idx);
            return;
          }
          activeSelectedIdx = parseInt(el.getAttribute('data-idx'), 10);
          renderSelectedList();
        });
        el.addEventListener('dblclick', () => {
          if (readOnly) return;
          const idx = parseInt(el.getAttribute('data-idx'), 10);
          removeAtIndex(idx);
        });
      });
    }

    function addItemById(id) {
      if (!id) return;
      if (maxItems && selectedIds.length >= maxItems) {
        window.tcNotify(`Tối đa chỉ được chọn ${maxItems} mục.`, 'warning');
        return;
      }
      if (!allowDuplicates && selectedIds.includes(id)) return;
      const cand = candidateItems.find((c) => c._id === id);
      if (cand) {
        resolvedSelectedMap.set(id, { ...cand, outOfDatasource: false, missing: false });
      }
      selectedIds.push(id);
      activeAllId = null;
      syncInputAndCount();
      renderAllList();
      renderSelectedList();
    }

    function removeAtIndex(idx) {
      if (idx < 0 || idx >= selectedIds.length) return;
      selectedIds.splice(idx, 1);
      activeSelectedIdx = -1;
      syncInputAndCount();
      renderAllList();
      renderSelectedList();
    }

    async function loadData(searchQuery = '') {
      const dsId = getDatasourceId();
      try {
        const params = new URLSearchParams({
          datasourceId: dsId,
          template: templateFilter,
          includeSubfolders: includeSubfolders ? 'true' : 'false',
          displayField,
          q: searchQuery,
          limit: '200',
        });

        const [optRes, selRes] = await Promise.all([
          fetch(`/api/items/multilist-options?${params.toString()}`),
          fetch('/api/items/resolve-multilist-items', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({
              ids: selectedIds,
              datasourceId: dsId,
              template: templateFilter,
              includeSubfolders,
              displayField,
            }),
          }),
        ]);

        const optJson = await optRes.json();
        currentDatasourceValid = Boolean(optJson.validDatasource);
        currentDatasourceReason = optJson.reason || '';
        candidateItems = Array.isArray(optJson.items) ? optJson.items : [];
        if (dsLabelEl) {
          dsLabelEl.textContent = optJson.datasourceItem
            ? (optJson.datasourceItem.path || optJson.datasourceItem.displayName)
            : (optJson.reason || 'Chưa cấu hình datasource');
        }

        const selJson = await selRes.json();
        if (Array.isArray(selJson.items)) {
          resolvedSelectedMap = new Map(selJson.items.map((it) => [it._id, it]));
        }
      } catch (err) {
        currentDatasourceValid = false;
        currentDatasourceReason = `Lỗi tải dữ liệu: ${err.message}`;
        candidateItems = [];
      }

      renderAllList();
      renderSelectedList();
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (activeAllId) addItemById(activeAllId);
      });
    }
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        if (activeSelectedIdx >= 0) removeAtIndex(activeSelectedIdx);
      });
    }
    if (upBtn) {
      upBtn.addEventListener('click', () => {
        if (activeSelectedIdx <= 0) return;
        const tmp = selectedIds[activeSelectedIdx - 1];
        selectedIds[activeSelectedIdx - 1] = selectedIds[activeSelectedIdx];
        selectedIds[activeSelectedIdx] = tmp;
        activeSelectedIdx -= 1;
        syncInputAndCount();
        renderSelectedList();
      });
    }
    if (downBtn) {
      downBtn.addEventListener('click', () => {
        if (activeSelectedIdx < 0 || activeSelectedIdx >= selectedIds.length - 1) return;
        const tmp = selectedIds[activeSelectedIdx + 1];
        selectedIds[activeSelectedIdx + 1] = selectedIds[activeSelectedIdx];
        selectedIds[activeSelectedIdx] = tmp;
        activeSelectedIdx += 1;
        syncInputAndCount();
        renderSelectedList();
      });
    }
    if (searchInput) {
      let timer = null;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          loadData(e.target.value.trim());
        }, 250);
      });
    }

    document.addEventListener('treecraft:datasource-changed', (e) => {
      if (e.detail && e.detail.fieldName === datasourceFieldName) {
        loadData(searchInput ? searchInput.value.trim() : '');
      }
    });

    loadData('');
  }

  function initMultilistFields(root = document) {
    root.querySelectorAll('.multilist-field-container').forEach(initMultilistContainer);
  }

  window.initMultilistFields = initMultilistFields;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initMultilistFields(document));
  } else {
    initMultilistFields(document);
  }
})();
