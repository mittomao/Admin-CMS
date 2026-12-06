/**
 * Datasource Field Client Handler
 * Resolves ObjectId to readable CMS path and integrates with window.ItemPicker
 */
(function () {
  function getCsrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  }

  async function resolveDatasourceMeta(container, id) {
    const labelEl = container.querySelector('.datasource-display-label');
    const pathEl = container.querySelector('.datasource-display-path');
    const badgeEl = container.querySelector('.datasource-status-badge');
    const clearBtn = container.querySelector('.btn-clear-datasource');

    if (clearBtn) {
      clearBtn.classList.toggle('d-none', !id);
    }

    if (!id) {
      if (labelEl) labelEl.textContent = 'Chưa chọn thư mục datasource';
      if (pathEl) pathEl.textContent = 'Chọn một thư mục nguồn dữ liệu trong cây Content';
      if (badgeEl) badgeEl.innerHTML = '';
      return;
    }

    try {
      const res = await fetch('/api/items/resolve-multilist-items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ ids: [], datasourceId: id }),
      });
      const data = await res.json();
      if (data.validDatasource && data.datasourceItem) {
        if (labelEl) labelEl.textContent = data.datasourceItem.displayName || data.datasourceItem.name;
        if (pathEl) pathEl.textContent = data.datasourceItem.path;
        if (badgeEl) {
          badgeEl.innerHTML = '<span class="badge bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]"><i class="ti ti-check me-0.5"></i>Hợp lệ</span>';
        }
      } else {
        if (labelEl) labelEl.textContent = data.datasourceItem ? (data.datasourceItem.displayName || data.datasourceItem.name) : `ID: ${id}`;
        if (pathEl) pathEl.textContent = data.reason || 'Datasource không hợp lệ';
        if (badgeEl) {
          badgeEl.innerHTML = `<span class="badge bg-amber-50 text-amber-700 border border-amber-200 text-[10px]"><i class="ti ti-alert-triangle me-0.5"></i>${data.reason || 'Không hợp lệ'}</span>`;
        }
      }
    } catch {
      if (labelEl) labelEl.textContent = `ID: ${id}`;
      if (pathEl) pathEl.textContent = 'Không thể xác minh datasource';
    }
  }

  function initDatasourceContainer(container) {
    if (!container || container._datasourceInit) return;
    container._datasourceInit = true;

    const input = container.querySelector('.datasource-value-input');
    const pickBtn = container.querySelector('.btn-pick-datasource');
    const clearBtn = container.querySelector('.btn-clear-datasource');
    const fieldName = container.getAttribute('data-field-name');
    const rootPath = container.getAttribute('data-root-path') || '/root/content';
    const templateFilter = container.getAttribute('data-template-filter') || 'Folder';
    const foldersOnly = container.getAttribute('data-folders-only') !== 'false';

    if (input && input.value) {
      resolveDatasourceMeta(container, input.value.trim());
    }

    const updateValue = (newId) => {
      if (!input) return;
      const cleaned = (newId || '').trim();
      input.value = cleaned;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      resolveDatasourceMeta(container, cleaned);
      document.dispatchEvent(
        new CustomEvent('treecraft:datasource-changed', {
          detail: { fieldName, datasourceId: cleaned },
        })
      );
    };

    if (pickBtn) {
      pickBtn.addEventListener('click', () => {
        if (!window.ItemPicker || typeof window.ItemPicker.open !== 'function') {
          window.tcNotify('ItemPicker chưa sẵn sàng.', 'warning');
          return;
        }
        window.ItemPicker.open({
          title: `Chọn thư mục Datasource (${fieldName})`,
          rootPath,
          foldersOnly,
          allowedTemplate: templateFilter === '*' ? '' : templateFilter,
          selectedId: input ? input.value.trim() : '',
          onSelect: (picked) => {
            updateValue(picked ? picked._id || picked.id : '');
          },
        });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        updateValue('');
      });
    }
  }

  function initDatasourceFields(root = document) {
    root.querySelectorAll('.datasource-field-container').forEach(initDatasourceContainer);
  }

  window.initDatasourceFields = initDatasourceFields;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initDatasourceFields(document));
  } else {
    initDatasourceFields(document);
  }
})();
