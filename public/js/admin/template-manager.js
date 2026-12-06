/**
 * Template Manager Client Controller
 * SortableJS Drag & Drop, Tab Switching, Dynamic Inheritance & Validation
 */

const getCsrfToken = () => {
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta ? meta.getAttribute('content') : '';
};

const getActiveTemplateId = () => {
  const wrapper = document.getElementById('templateEditorWrapper');
  if (wrapper && wrapper.getAttribute('data-template-id')) {
    return wrapper.getAttribute('data-template-id');
  }
  return window.__ACTIVE_TEMPLATE_ID__ || null;
};

let currentTab = 'builder';
let isDirty = false;

function initTemplateWorkspace() {
  currentTab = 'builder';
  initTabSwitching();
  initRibbonEvents();
  initTabEvents('builder');
}

window.initTemplateWorkspace = initTemplateWorkspace;

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('templateWorkspaceTabs')) {
    initTemplateWorkspace();
  }
  initTemplateSearch();
});

// ==========================================
// 1. Tab Switching & Partial Loading
// ==========================================
function initTabSwitching() {
  const tabBtns = document.querySelectorAll('#templateWorkspaceTabs .nav-link');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const tabName = btn.getAttribute('data-tab');
      if (tabName === currentTab) return;

      if (isDirty) {
        if (!(await window.tcConfirm({
          title: 'Có thay đổi chưa lưu',
          message: 'Bạn có thay đổi chưa lưu. Hủy bỏ thay đổi và chuyển tab?',
          variant: 'warning',
          confirmText: 'Hủy thay đổi & Chuyển',
          cancelText: 'Ở lại',
        }))) {
          return;
        }
        setDirty(false);
      }

      tabBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentTab = tabName;

      await loadTabContent(tabName);
    });
  });
}

async function loadTabContent(tabName) {
  const container = document.getElementById('templateTabContent');
  const activeId = getActiveTemplateId();
  if (!container || !activeId) return;

  container.innerHTML = `
    <div class="d-flex justify-content-center align-items-center py-5">
      <div class="spinner-border text-primary" role="status"></div>
      <span class="ms-2 text-muted">Loading tab...</span>
    </div>
  `;

  try {
    const res = await fetch(`/admin/template-manager/${activeId}/${tabName}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const html = await res.text();
    container.innerHTML = html;

    setDirty(false);
    initTabEvents(tabName);
  } catch (err) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">
        <h4 class="alert-title">Failed to load tab</h4>
        <div>${err.message}</div>
      </div>
    `;
  }
}

function initTabEvents(tabName) {
  if (tabName === 'builder') {
    initBuilderEvents();
    initSortables();
  } else if (tabName === 'standard-values') {
    initStandardValuesEvents();
  } else if (tabName === 'insert-options') {
    initInsertOptionsEvents();
  } else if (tabName === 'inheritance') {
    initInheritanceEvents();
  }
}

// ==========================================
// 2. SortableJS Drag & Drop
// ==========================================
function initSortables() {
  if (typeof window.Sortable === 'undefined') return;

  // 1. Reorder Sections
  const secContainer = document.getElementById('builderSectionsContainer');
  if (secContainer) {
    window.Sortable.create(secContainer, {
      handle: '.section-drag-handle',
      animation: 150,
      onEnd: async () => {
        const sectionItems = secContainer.querySelectorAll('.builder-section-item');
        const sectionIds = Array.from(sectionItems).map((el) => el.getAttribute('data-section-id'));

        try {
          const res = await fetch(`/api/templates/${getActiveTemplateId()}/sections/reorder`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({ sectionIds }),
          });
          const result = await res.json();
          if (!res.ok || !result.success) {
            showToast(result.message || 'Failed to reorder sections.', 'danger');
          } else {
            showToast('Sections reordered.', 'success');
          }
        } catch (err) {
          showToast(`Error: ${err.message}`, 'danger');
        }
      },
    });
  }

  // 2. Reorder & Move Fields across Sections
  const fieldLists = document.querySelectorAll('.builder-fields-list');
  fieldLists.forEach((listEl) => {
    window.Sortable.create(listEl, {
      group: 'template-fields',
      handle: '.field-drag-handle',
      animation: 150,
      onEnd: async (evt) => {
        const itemEl = evt.item;
        const fieldId = itemEl.getAttribute('data-field-id');
        const oldSectionId = evt.from.getAttribute('data-section-id');
        const newSectionId = evt.to.getAttribute('data-section-id');

        if (oldSectionId !== newSectionId) {
          // Moved between sections
          try {
            const res = await fetch(
              `/api/templates/${getActiveTemplateId()}/sections/${oldSectionId}/fields/${fieldId}/move`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-CSRF-Token': getCsrfToken(),
                },
                body: JSON.stringify({ targetSectionId: newSectionId }),
              }
            );
            const result = await res.json();
            if (!res.ok || !result.success) {
              showToast(result.message || 'Failed to move field.', 'danger');
              await loadTabContent('builder');
              return;
            }
            showToast('Field moved to section.', 'success');
          } catch (err) {
            showToast(`Error: ${err.message}`, 'danger');
            await loadTabContent('builder');
          }
        }

        // Reorder fields in target section
        const targetFieldItems = evt.to.querySelectorAll('.builder-field-item');
        const fieldIds = Array.from(targetFieldItems).map((el) => el.getAttribute('data-field-id'));

        try {
          await fetch(`/api/templates/${getActiveTemplateId()}/sections/${newSectionId}/fields/reorder`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({ fieldIds }),
          });
        } catch (err) {
          console.error('Field reorder error:', err);
        }
      },
    });
  });
}

// ==========================================
// 3. Builder Tab Events
// ==========================================
function initBuilderEvents() {
  const addSecBtn = document.getElementById('builderAddSectionBtn');
  if (addSecBtn) {
    addSecBtn.addEventListener('click', () => openSectionModal());
  }

  // Edit Section
  document.querySelectorAll('.btn-edit-section').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      const secName = btn.getAttribute('data-section-name');
      openSectionModal(secId, secName);
    });
  });

  // Delete Section
  document.querySelectorAll('.btn-delete-section').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      const secName = btn.getAttribute('data-section-name');

      if (!(await window.tcConfirm({
        title: 'Xóa Section',
        message: `Xóa section "${secName}" và toàn bộ các trường bên trong?`,
        variant: 'danger',
        confirmText: 'Xóa Section',
      }))) return;

      try {
        const res = await fetch(`/api/templates/${getActiveTemplateId()}/sections/${secId}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': getCsrfToken() },
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          showToast(result.message || 'Failed to delete section.', 'danger');
        } else {
          showToast('Section deleted.', 'success');
          await loadTabContent('builder');
        }
      } catch (err) {
        showToast(`Error: ${err.message}`, 'danger');
      }
    });
  });

  // Add Field to Section
  document.querySelectorAll('.btn-add-field-to-section').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      openFieldModal(secId);
    });
  });

  // Edit Field
  document.querySelectorAll('.btn-edit-field').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      const fieldData = {
        id: btn.getAttribute('data-field-id'),
        name: btn.getAttribute('data-field-name'),
        title: btn.getAttribute('data-field-title'),
        type: btn.getAttribute('data-field-type'),
        required: btn.getAttribute('data-field-required') === 'true',
        defaultValue: btn.getAttribute('data-field-default') || '',
        source: btn.getAttribute('data-field-source') || '',
        shared: btn.getAttribute('data-field-shared') === 'true',
        helpText: btn.getAttribute('data-field-help') || '',
      };
      openFieldModal(secId, fieldData);
    });
  });

  // Delete Field
  document.querySelectorAll('.btn-delete-field').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      const fieldId = btn.getAttribute('data-field-id');
      const fieldName = btn.getAttribute('data-field-name');

      if (!(await window.tcConfirm({
        title: 'Xóa trường dữ liệu',
        message: `Bạn có chắc muốn xóa trường "${fieldName}"?`,
        variant: 'danger',
        confirmText: 'Xóa trường',
      }))) return;

      try {
        const res = await fetch(`/api/templates/${getActiveTemplateId()}/sections/${secId}/fields/${fieldId}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': getCsrfToken() },
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          showToast(result.message || 'Failed to delete field.', 'danger');
        } else {
          showToast('Field deleted.', 'success');
          await loadTabContent('builder');
        }
      } catch (err) {
        showToast(`Error: ${err.message}`, 'danger');
      }
    });
  });

  // Override Field
  document.querySelectorAll('.btn-override-field').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const secId = btn.getAttribute('data-section-id');
      const fieldData = {
        name: btn.getAttribute('data-field-name'),
        title: btn.getAttribute('data-field-title'),
        type: btn.getAttribute('data-field-type'),
      };
      openFieldModal(secId, fieldData);
    });
  });
}

// ==========================================
// 4. Standard Values Events
// ==========================================
function initStandardValuesEvents() {
  const form = document.getElementById('templateStandardValuesForm');
  if (!form) return;

  form.addEventListener('input', () => setDirty(true));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const standardValues = {};

    for (const [key, val] of formData.entries()) {
      if (key.startsWith('fields[')) {
        const fieldKey = key.slice(7, -1);
        standardValues[fieldKey] = val;
      }
    }

    form.querySelectorAll('input[type="checkbox"].item-field-input').forEach((cb) => {
      const match = cb.name.match(/fields\[(.*?)\]/);
      if (match) {
        standardValues[match[1]] = cb.checked;
      }
    });

    try {
      const res = await fetch(`/api/templates/${getActiveTemplateId()}/standard-values`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ standardValues }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Failed to save standard values.', 'danger');
      } else {
        setDirty(false);
        showToast('Standard values saved successfully.', 'success');
      }
    } catch (err) {
      showToast(`Error: ${err.message}`, 'danger');
    }
  });
}

// ==========================================
// 5. Insert Options Events
// ==========================================
function initInsertOptionsEvents() {
  const form = document.getElementById('templateInsertOptionsForm');
  const searchInput = document.getElementById('insertOptionsSearch');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      document.querySelectorAll('.insert-option-col').forEach((col) => {
        const name = col.getAttribute('data-tpl-name') || '';
        const display = col.getAttribute('data-tpl-display') || '';
        if (!q || name.includes(q) || display.includes(q)) {
          col.style.display = '';
        } else {
          col.style.display = 'none';
        }
      });
    });
  }

  if (form) {
    form.addEventListener('change', () => setDirty(true));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const checkedBoxes = form.querySelectorAll('input[name="insertOptions[]"]:checked');
      const insertOptions = Array.from(checkedBoxes).map((cb) => cb.value);

      try {
        const res = await fetch(`/api/templates/${getActiveTemplateId()}/insert-options`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({ insertOptions }),
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          showToast(result.message || 'Failed to save insert options.', 'danger');
        } else {
          setDirty(false);
          showToast('Insert options updated.', 'success');
        }
      } catch (err) {
        showToast(`Error: ${err.message}`, 'danger');
      }
    });
  }
}

// ==========================================
// 6. Inheritance Events
// ==========================================
function initInheritanceEvents() {
  const form = document.getElementById('templateInheritanceForm');
  if (!form) return;

  form.addEventListener('change', () => setDirty(true));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const checkedBoxes = form.querySelectorAll('input[name="baseTemplateIds[]"]:checked');
    const baseTemplateIds = Array.from(checkedBoxes).map((cb) => cb.value);

    try {
      const res = await fetch(`/api/templates/${getActiveTemplateId()}/base-templates`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ baseTemplateIds }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Failed to update base templates.', 'danger');
      } else {
        setDirty(false);
        showToast('Base templates updated.', 'success');
        await loadTabContent('inheritance');
      }
    } catch (err) {
      showToast(`Error: ${err.message}`, 'danger');
    }
  });
}

// ==========================================
// 7. Modals (Template, Section, Field, Preview)
// ==========================================
function openSectionModal(sectionId = null, sectionName = '') {
  const modalEl = document.getElementById('sectionModal');
  if (!modalEl || !window.bootstrap) return;

  document.getElementById('sectionModalId').value = sectionId || '';
  document.getElementById('sectionModalName').value = sectionName || '';
  document.getElementById('sectionModalTitle').textContent = sectionId ? 'Edit Section' : 'Add Section';

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();
}

const sectionForm = document.getElementById('sectionForm');
if (sectionForm) {
  sectionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const secId = document.getElementById('sectionModalId').value;
    const name = document.getElementById('sectionModalName').value;

    const url = secId
      ? `/api/templates/${getActiveTemplateId()}/sections/${secId}`
      : `/api/templates/${getActiveTemplateId()}/sections`;
    const method = secId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ name }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể lưu section.', 'danger');
        return;
      }

      window.bootstrap.Modal.getInstance(document.getElementById('sectionModal'))?.hide();
      showToast(result.message, 'success');
      await loadTabContent('builder');
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'danger');
    }
  });
}

function openFieldModal(sectionId, fieldData = null) {
  const modalEl = document.getElementById('fieldModal');
  if (!modalEl || !window.bootstrap) return;

  document.getElementById('fieldModalSectionId').value = sectionId;
  document.getElementById('fieldModalId').value = (fieldData && fieldData.id) || '';
  document.getElementById('fieldModalName').value = (fieldData && fieldData.name) || '';
  document.getElementById('fieldModalTitle').value = (fieldData && fieldData.title) || '';
  document.getElementById('fieldModalType').value = (fieldData && fieldData.type) || 'Single-Line Text';
  const colSpanInput = document.getElementById('fieldModalColSpan');
  if (colSpanInput) {
    colSpanInput.value = (fieldData && fieldData.layout && fieldData.layout.colSpan) || '12';
  }
  document.getElementById('fieldModalRequired').checked = Boolean(fieldData && fieldData.required);
  document.getElementById('fieldModalSource').value = (fieldData && fieldData.source) || '';
  document.getElementById('fieldModalShared').checked = Boolean(fieldData && fieldData.shared);
  const unversionedInput = document.getElementById('fieldModalUnversioned');
  if (unversionedInput) {
    unversionedInput.checked = Boolean(fieldData && fieldData.unversioned);
  }
  document.getElementById('fieldModalHelpText').value = (fieldData && fieldData.helpText) || '';

  // Repeater config
  const subFieldsInput = document.getElementById('fieldModalSubFields');
  if (subFieldsInput) {
    const subs = (fieldData && fieldData.config && fieldData.config.subFields) || [];
    subFieldsInput.value = subs.length > 0 ? JSON.stringify(subs, null, 2) : '';
  }
  const minItemsInput = document.getElementById('fieldModalMinItems');
  if (minItemsInput) {
    minItemsInput.value = (fieldData && fieldData.config && fieldData.config.minItems) || '';
  }
  const maxItemsInput = document.getElementById('fieldModalMaxItems');
  if (maxItemsInput) {
    maxItemsInput.value = (fieldData && fieldData.config && fieldData.config.maxItems) || '';
  }

  // Multilist & Datasource population
  const mlSrcMap = {};
  if (fieldData && fieldData.source) {
    String(fieldData.source).split(';').map((s) => s.trim()).filter(Boolean).forEach((part) => {
      const idx = part.indexOf('=');
      if (idx !== -1) mlSrcMap[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    });
  }
  const mlDsId = mlSrcMap.datasource || fieldData?.config?.datasourceId || '';
  const mlTemplateEl = document.getElementById('fieldModalMlTemplate');
  const mlMinEl = document.getElementById('fieldModalMlMin');
  const mlMaxEl = document.getElementById('fieldModalMlMax');
  const mlIncSubEl = document.getElementById('fieldModalMlIncludeSubfolders');
  const mlDupEl = document.getElementById('fieldModalMlAllowDuplicates');
  if (typeof setModalMlDatasource === 'function') setModalMlDatasource(mlDsId);
  if (mlTemplateEl) mlTemplateEl.value = mlSrcMap.template || fieldData?.config?.template || '';
  if (mlMinEl) mlMinEl.value = mlSrcMap.min || (fieldData?.config?.min ?? '');
  if (mlMaxEl) mlMaxEl.value = mlSrcMap.max || (fieldData?.config?.max ?? '');
  if (mlIncSubEl) mlIncSubEl.checked = mlSrcMap.includeSubfolders !== 'false' && fieldData?.config?.includeSubfolders !== false;
  if (mlDupEl) mlDupEl.checked = mlSrcMap.allowDuplicates === 'true' || Boolean(fieldData?.config?.allowDuplicates);
  if (typeof updateMultilistSourcePreview === 'function') updateMultilistSourcePreview();

  const dsRootEl = document.getElementById('fieldModalDsRootPath');
  const dsTplEl = document.getElementById('fieldModalDsTemplateFilter');
  if (dsRootEl) dsRootEl.value = fieldData?.config?.rootPath || '/root/content';
  if (dsTplEl) dsTplEl.value = fieldData?.config?.templateFilter || 'Folder';

  // Conditional visibility
  const dependsInput = document.getElementById('fieldModalDependsOn');
  const operatorSelect = document.getElementById('fieldModalOperator');
  const valInput = document.getElementById('fieldModalConditionVal');
  const visibilityPanel = document.getElementById('visibilityPanel');

  if (dependsInput) {
    dependsInput.value = (fieldData && fieldData.visibility && fieldData.visibility.dependsOn) || '';
  }
  if (operatorSelect) {
    operatorSelect.value = (fieldData && fieldData.visibility && fieldData.visibility.operator) || 'equals';
  }
  if (valInput) {
    valInput.value = (fieldData && fieldData.visibility && fieldData.visibility.value !== undefined && fieldData.visibility.value !== null) ? fieldData.visibility.value : '';
  }
  if (visibilityPanel) {
    if (fieldData && fieldData.visibility && fieldData.visibility.dependsOn) {
      visibilityPanel.classList.remove('d-none');
    } else {
      visibilityPanel.classList.add('d-none');
    }
  }

  // Permissions (ACL)
  const writeRolesInput = document.getElementById('fieldModalWriteRoles');
  const hiddenRolesInput = document.getElementById('fieldModalHiddenRoles');
  const permissionsPanel = document.getElementById('permissionsPanel');
  const writeRoles = (fieldData && fieldData.permissions && Array.isArray(fieldData.permissions.writeRoles)) ? fieldData.permissions.writeRoles : [];
  const hiddenRoles = (fieldData && fieldData.permissions && Array.isArray(fieldData.permissions.hiddenRoles)) ? fieldData.permissions.hiddenRoles : [];
  if (writeRolesInput) writeRolesInput.value = writeRoles.join(', ');
  if (hiddenRolesInput) hiddenRolesInput.value = hiddenRoles.join(', ');
  if (permissionsPanel) {
    if (writeRoles.length > 0 || hiddenRoles.length > 0) {
      permissionsPanel.classList.remove('d-none');
    } else {
      permissionsPanel.classList.add('d-none');
    }
  }

  toggleSourceField();

  const headingEl = document.getElementById('fieldModalHeading');
  if (headingEl) {
    headingEl.textContent = fieldData && fieldData.id ? 'Edit Field' : 'Add Field';
  }

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();
}

async function setModalMlDatasource(id) {
  const input = document.getElementById('fieldModalMlDatasourceId');
  const labelEl = document.getElementById('fieldModalMlDsLabel');
  const pathEl = document.getElementById('fieldModalMlDsPath');
  const badgeEl = document.getElementById('fieldModalMlDsBadge');
  const clearBtn = document.getElementById('btnClearMlDatasource');
  const cleaned = (id || '').trim();
  if (input) input.value = cleaned;
  if (clearBtn) clearBtn.classList.toggle('d-none', !cleaned);
  if (typeof updateMultilistSourcePreview === 'function') updateMultilistSourcePreview();

  if (!cleaned) {
    if (labelEl) labelEl.textContent = 'Chưa chọn thư mục datasource';
    if (pathEl) pathEl.textContent = 'Chọn thư mục trong cây Content (ví dụ /root/content/settings/...)';
    if (badgeEl) badgeEl.innerHTML = '';
    return;
  }

  try {
    const res = await fetch('/api/items/resolve-multilist-items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
      },
      body: JSON.stringify({ ids: [], datasourceId: cleaned }),
    });
    const data = await res.json();
    if (data.validDatasource && data.datasourceItem) {
      if (labelEl) labelEl.textContent = data.datasourceItem.displayName || data.datasourceItem.name;
      if (pathEl) pathEl.textContent = data.datasourceItem.path;
      if (badgeEl) badgeEl.innerHTML = '<span class="badge bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]"><i class="ti ti-check me-0.5"></i>Hợp lệ</span>';
    } else {
      if (labelEl) labelEl.textContent = data.datasourceItem ? (data.datasourceItem.displayName || data.datasourceItem.name) : `ID: ${cleaned}`;
      if (pathEl) pathEl.textContent = data.reason || 'Datasource không hợp lệ';
      if (badgeEl) badgeEl.innerHTML = `<span class="badge bg-amber-50 text-amber-700 border border-amber-200 text-[10px]">${data.reason || 'Không hợp lệ'}</span>`;
    }
  } catch {
    if (labelEl) labelEl.textContent = `ID: ${cleaned}`;
    if (pathEl) pathEl.textContent = 'Không thể xác minh datasource';
  }
}

document.getElementById('btnPickMlDatasource')?.addEventListener('click', () => {
  if (!window.ItemPicker || typeof window.ItemPicker.open !== 'function') {
    showToast('ItemPicker chưa sẵn sàng.', 'warning');
    return;
  }
  const currentId = document.getElementById('fieldModalMlDatasourceId')?.value.trim() || '';
  window.ItemPicker.open({
    title: 'Chọn thư mục Datasource cho Multilist',
    rootPath: '/root/content',
    foldersOnly: true,
    allowedTemplate: 'Folder',
    selectedId: currentId,
    onSelect: (picked) => {
      setModalMlDatasource(picked ? picked._id || picked.id : '');
    },
  });
});

document.getElementById('btnClearMlDatasource')?.addEventListener('click', () => {
  setModalMlDatasource('');
});

function buildMultilistSourceString() {
  const dsId = document.getElementById('fieldModalMlDatasourceId')?.value.trim() || '';
  const tpl = document.getElementById('fieldModalMlTemplate')?.value.trim() || '';
  const minVal = document.getElementById('fieldModalMlMin')?.value.trim() || '';
  const maxVal = document.getElementById('fieldModalMlMax')?.value.trim() || '';
  const incSub = document.getElementById('fieldModalMlIncludeSubfolders')?.checked !== false;
  const allowDup = Boolean(document.getElementById('fieldModalMlAllowDuplicates')?.checked);

  if (!dsId) return '';
  const parts = [`datasource=${dsId}`];
  if (tpl) parts.push(`template=${tpl}`);
  if (minVal !== '') parts.push(`min=${minVal}`);
  if (maxVal !== '') parts.push(`max=${maxVal}`);
  parts.push(`allowDuplicates=${allowDup}`);
  parts.push(`includeSubfolders=${incSub}`);
  return parts.join(';');
}

function updateMultilistSourcePreview() {
  const previewEl = document.getElementById('fieldModalMlSourcePreview');
  if (!previewEl) return;
  const built = buildMultilistSourceString();
  previewEl.textContent = built || 'Chưa chọn Datasource';
}

function toggleSourceField() {
  const typeSelect = document.getElementById('fieldModalType');
  const sourceContainer = document.getElementById('fieldSourceContainer');
  const repeaterContainer = document.getElementById('fieldRepeaterContainer');
  const multilistContainer = document.getElementById('fieldMultilistContainer');
  const datasourceContainer = document.getElementById('fieldDatasourceContainer');

  if (typeSelect) {
    if (sourceContainer) {
      const optionSourceTypes = ['Droplist', 'Radio Group', 'Checkbox List'];
      sourceContainer.style.display = optionSourceTypes.includes(typeSelect.value) ? 'block' : 'none';
    }
    if (repeaterContainer) {
      repeaterContainer.style.display = typeSelect.value === 'Repeater' ? 'block' : 'none';
    }
    if (multilistContainer) {
      multilistContainer.style.display = typeSelect.value === 'Multilist' ? 'block' : 'none';
      if (typeSelect.value === 'Multilist') updateMultilistSourcePreview();
    }
    if (datasourceContainer) {
      datasourceContainer.style.display = typeSelect.value === 'Datasource' ? 'block' : 'none';
      if (typeSelect.value === 'Datasource' && !document.getElementById('fieldModalId')?.value) {
        const sharedChk = document.getElementById('fieldModalShared');
        if (sharedChk) sharedChk.checked = true;
      }
    }

    // Highlight active quick-pick pill
    document.querySelectorAll('.js-quick-field-type').forEach((btn) => {
      const isMatch = btn.getAttribute('data-field-type') === typeSelect.value;
      btn.classList.toggle('btn-primary', isMatch);
      btn.classList.toggle('btn-outline-secondary', !isMatch);
    });
  }
}

document.getElementById('fieldModalType')?.addEventListener('change', toggleSourceField);

// Quick-pick Core Fields buttons
document.querySelectorAll('.js-quick-field-type').forEach((btn) => {
  btn.addEventListener('click', () => {
    const typeSelect = document.getElementById('fieldModalType');
    if (!typeSelect) return;
    typeSelect.value = btn.getAttribute('data-field-type') || 'Single-Line Text';
    toggleSourceField();
  });
});

// Multilist live preview listeners
['fieldModalMlTemplate', 'fieldModalMlMin', 'fieldModalMlMax', 'fieldModalMlIncludeSubfolders', 'fieldModalMlAllowDuplicates'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', updateMultilistSourcePreview);
    el.addEventListener('change', updateMultilistSourcePreview);
  }
});

// Repeater quick presets
const REPEATER_PRESETS = {
  basic: [
    { name: 'title', title: 'Tiêu đề', type: 'Single-Line Text', required: true },
    { name: 'detail', title: 'Mô tả chi tiết', type: 'Multi-Line Text' },
  ],
  faq: [
    { name: 'question', title: 'Câu hỏi', type: 'Single-Line Text', required: true },
    { name: 'answer', title: 'Câu trả lời', type: 'Multi-Line Text', required: true },
  ],
  card: [
    { name: 'image', title: 'Hình ảnh', type: 'Image' },
    { name: 'title', title: 'Tiêu đề', type: 'Single-Line Text', required: true },
    { name: 'link', title: 'Liên kết', type: 'External Link' },
  ],
};
document.querySelectorAll('.js-repeater-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    const presetKey = btn.getAttribute('data-preset');
    const subInput = document.getElementById('fieldModalSubFields');
    if (subInput && REPEATER_PRESETS[presetKey]) {
      subInput.value = JSON.stringify(REPEATER_PRESETS[presetKey], null, 2);
      if (window.showAdminToast) window.showAdminToast('Đã điền sẵn mẫu Subfields JSON.', 'info');
    }
  });
});

const fieldForm = document.getElementById('fieldForm');
if (fieldForm) {
  fieldForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const secId = document.getElementById('fieldModalSectionId').value;
    const fieldId = document.getElementById('fieldModalId').value;

    const payload = {
      name: document.getElementById('fieldModalName').value,
      title: document.getElementById('fieldModalTitle').value,
      type: document.getElementById('fieldModalType').value,
      required: document.getElementById('fieldModalRequired').checked,
      source: document.getElementById('fieldModalSource').value,
      shared: document.getElementById('fieldModalShared').checked,
      unversioned: document.getElementById('fieldModalUnversioned')?.checked || false,
      helpText: document.getElementById('fieldModalHelpText').value,
      layout: {
        colSpan: Number(document.getElementById('fieldModalColSpan')?.value || 12),
      },
    };

    // Multilist config & source string builder
    if (payload.type === 'Multilist') {
      const dsId = document.getElementById('fieldModalMlDatasourceId')?.value.trim() || '';
      const tpl = document.getElementById('fieldModalMlTemplate')?.value.trim() || '';
      const minRaw = document.getElementById('fieldModalMlMin')?.value.trim() || '';
      const maxRaw = document.getElementById('fieldModalMlMax')?.value.trim() || '';
      const incSub = document.getElementById('fieldModalMlIncludeSubfolders')?.checked !== false;
      const allowDup = Boolean(document.getElementById('fieldModalMlAllowDuplicates')?.checked);

      if (!dsId) {
        if (window.showAdminToast) window.showAdminToast('Vui lòng bấm "Chọn thư mục" để chọn thư mục Datasource cho trường Multilist.', 'warning');
        return;
      }

      payload.source = buildMultilistSourceString();
      payload.config = {
        datasourceId: dsId,
        template: tpl,
        min: minRaw !== '' ? Number(minRaw) : null,
        max: maxRaw !== '' ? Number(maxRaw) : null,
        allowDuplicates: allowDup,
        includeSubfolders: incSub,
      };
    }

    // Datasource config
    if (payload.type === 'Datasource') {
      payload.config = {
        rootPath: document.getElementById('fieldModalDsRootPath')?.value.trim() || '/root/content',
        templateFilter: document.getElementById('fieldModalDsTemplateFilter')?.value.trim() || 'Folder',
        foldersOnly: true,
      };
    }

    // Repeater config
    if (payload.type === 'Repeater') {
      let subFields = [];
      try {
        const rawSubs = document.getElementById('fieldModalSubFields')?.value.trim();
        if (rawSubs) subFields = JSON.parse(rawSubs);
      } catch {
        if (window.showAdminToast) window.showAdminToast('Cấu trúc subFields JSON không hợp lệ. Vui lòng kiểm tra lại định dạng JSON.', 'error');
        return;
      }
      payload.config = {
        subFields,
        minItems: Number(document.getElementById('fieldModalMinItems')?.value) || 0,
        maxItems: Number(document.getElementById('fieldModalMaxItems')?.value) || null,
      };
    }

    // Conditional visibility
    const dependsOn = document.getElementById('fieldModalDependsOn')?.value.trim();
    if (dependsOn) {
      let condVal = document.getElementById('fieldModalConditionVal')?.value.trim();
      if (condVal === 'true') condVal = true;
      else if (condVal === 'false') condVal = false;
      payload.visibility = {
        dependsOn,
        operator: document.getElementById('fieldModalOperator')?.value || 'equals',
        value: condVal,
      };
    } else {
      payload.visibility = { dependsOn: '', operator: '', value: null };
    }

    // Permissions (ACL)
    const rawWriteRoles = document.getElementById('fieldModalWriteRoles')?.value || '';
    const rawHiddenRoles = document.getElementById('fieldModalHiddenRoles')?.value || '';
    const writeRoles = rawWriteRoles.split(',').map((r) => r.trim()).filter(Boolean);
    const hiddenRoles = rawHiddenRoles.split(',').map((r) => r.trim()).filter(Boolean);
    payload.permissions = { writeRoles, hiddenRoles };

    const url = fieldId
      ? `/api/templates/${getActiveTemplateId()}/sections/${secId}/fields/${fieldId}`
      : `/api/templates/${getActiveTemplateId()}/sections/${secId}/fields`;
    const method = fieldId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể lưu trường dữ liệu.', 'danger');
        return;
      }

      window.bootstrap.Modal.getInstance(document.getElementById('fieldModal'))?.hide();
      showToast(result.message, 'success');
      await loadTabContent('builder');
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'danger');
    }
  });
}

async function openTemplateMetaModal(isEdit = false) {
  const modalEl = document.getElementById('templateMetaModal');
  if (!modalEl || !window.bootstrap) return;

  const form = document.getElementById('templateMetaForm');
  form.reset();

  const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);

  if (isEdit) {
    const activeId = getActiveTemplateId() || '';
    document.getElementById('templateMetaModalTitle').textContent = 'Edit Template Details';
    document.getElementById('metaTemplateId').value = activeId;
    document.getElementById('metaTemplateName').value = document.querySelector('h2.fw-bold, h3.fw-bold')?.textContent?.trim() || '';

    modal.show();

    if (activeId) {
      try {
        const res = await fetch(`/api/templates/${activeId}`);
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          const tpl = json.data;
          document.getElementById('metaTemplateName').value = tpl.name || '';
          document.getElementById('metaTemplateDisplayName').value = tpl.displayName || '';
          document.getElementById('metaTemplateDescription').value = tpl.description || '';
          if (window.TemplateIconPicker) {
            await window.TemplateIconPicker.setSelection(tpl.icon, tpl.iconColor, { markManual: true });
          }
        }
      } catch (err) {
        console.error('[TemplateManager] Failed to load template metadata:', err);
      }
    }
  } else {
    document.getElementById('templateMetaModalTitle').textContent = 'New Template';
    document.getElementById('metaTemplateId').value = '';
    modal.show();
    if (window.TemplateIconPicker) {
      await window.TemplateIconPicker.resetForNew();
    }
  }
}

const templateMetaForm = document.getElementById('templateMetaForm');
if (templateMetaForm) {
  templateMetaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('metaTemplateId').value;
    const payload = {
      name: document.getElementById('metaTemplateName').value,
      displayName: document.getElementById('metaTemplateDisplayName').value,
      icon: document.getElementById('metaTemplateIcon').value,
      iconColor: document.getElementById('metaTemplateIconColor')?.value || '',
      description: document.getElementById('metaTemplateDescription').value,
    };

    const url = id ? `/api/templates/${id}` : '/api/templates';
    const method = id ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể lưu thông tin Template.', 'danger');
        return;
      }

      window.bootstrap.Modal.getInstance(document.getElementById('templateMetaModal'))?.hide();
      window.location.href = `/admin/content-editor/${result.data._id}`;
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'danger');
    }
  });
}

// ==========================================
// 8. Ribbon Actions
// ==========================================
function initRibbonEvents() {
  document.getElementById('btnNewTemplate')?.addEventListener('click', () => openTemplateMetaModal(false));

  if (!window.__tcTemplateMetaDelegated) {
    window.__tcTemplateMetaDelegated = true;
    document.addEventListener('click', (e) => {
      if (e.target.closest('#btnEditTemplateMeta, .js-open-template-meta-modal')) {
        e.preventDefault();
        openTemplateMetaModal(true);
      }
    });
  }

  document.getElementById('btnAddSection')?.addEventListener('click', () => openSectionModal());
  document.getElementById('btnAddField')?.addEventListener('click', () => {
    const firstSec = document.querySelector('.builder-section-item');
    if (firstSec) {
      openFieldModal(firstSec.getAttribute('data-section-id'));
    } else {
      openSectionModal();
    }
  });

  document.getElementById('btnDuplicateTemplate')?.addEventListener('click', async () => {
    const activeId = getActiveTemplateId();
    if (!activeId) return;
    if (!(await window.tcConfirm({
      title: 'Nhân bản Template',
      message: 'Nhân bản Template hiện tại cùng toàn bộ các section và trường dữ liệu?',
      variant: 'info',
      confirmText: 'Nhân bản',
    }))) return;

    try {
      const res = await fetch(`/api/templates/${activeId}/duplicate`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() },
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Failed to duplicate template.', 'danger');
      } else {
        window.location.href = `/admin/content-editor/${result.data._id}`;
      }
    } catch (err) {
      showToast(`Error: ${err.message}`, 'danger');
    }
  });

  document.getElementById('btnDeleteTemplate')?.addEventListener('click', async () => {
    const activeId = getActiveTemplateId();
    if (!activeId) return;
    if (!(await window.tcConfirm({
      title: 'Xóa Template',
      message: 'Bạn có chắc chắn muốn xóa Template này? Hành động này không thể hoàn tác.',
      variant: 'danger',
      confirmText: 'Xóa Template',
    }))) return;

    try {
      const res = await fetch(`/api/templates/${activeId}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() },
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể xóa Template.', 'danger');
      } else {
        window.location.href = '/admin/content-editor?path=/root/templates';
      }
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'danger');
    }
  });

  document.getElementById('btnPreviewForm')?.addEventListener('click', async () => {
    const activeId = getActiveTemplateId();
    if (!activeId) return;
    const modalEl = document.getElementById('previewModal');
    const content = document.getElementById('previewModalContent');
    if (!modalEl || !content || !window.bootstrap) return;

    content.innerHTML = `
      <div class="p-5 text-center text-muted">
        <div class="spinner-border text-primary" role="status"></div>
        <div class="mt-2">Rendering form preview...</div>
      </div>
    `;

    const modal = new window.bootstrap.Modal(modalEl);
    modal.show();

    try {
      const res = await fetch(`/admin/template-manager/${activeId}/preview`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      content.innerHTML = html;
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger m-3">${err.message}</div>`;
    }
  });

  document.getElementById('btnSaveTemplate')?.addEventListener('click', () => {
    // If on standard values or insert options or inheritance, trigger form submit
    if (currentTab === 'standard-values') {
      document.getElementById('templateStandardValuesForm')?.requestSubmit();
    } else if (currentTab === 'insert-options') {
      document.getElementById('templateInsertOptionsForm')?.requestSubmit();
    } else if (currentTab === 'inheritance') {
      document.getElementById('templateInheritanceForm')?.requestSubmit();
    } else {
      showToast('Schema changes in Builder are saved automatically.', 'info');
    }
  });

  // Shortcut Ctrl+S
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      document.getElementById('btnSaveTemplate')?.click();
    }
  });
}

function initTemplateSearch() {
  const searchInput = document.getElementById('templateSearchInput');
  if (!searchInput) return;

  searchInput.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    document.querySelectorAll('.template-nav-item').forEach((item) => {
      const name = item.getAttribute('data-template-name') || '';
      const display = item.getAttribute('data-template-display') || '';
      if (!q || name.includes(q) || display.includes(q)) {
        item.style.display = '';
      } else {
        item.style.display = 'none';
      }
    });
  });
}

function setDirty(dirty) {
  isDirty = dirty;
  const indicator = document.getElementById('tplDirtyIndicator');
  if (indicator) {
    if (dirty) indicator.classList.remove('d-none');
    else indicator.classList.add('d-none');
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('adminToastContainer');
  if (!container) return;

  const toastEl = document.createElement('div');
  toastEl.className = `toast align-items-center text-bg-${type} border-0 show shadow-sm mb-2`;
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body small fw-medium">${message}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(toastEl);
  setTimeout(() => {
    toastEl.classList.remove('show');
    toastEl.addEventListener('transitionend', () => toastEl.remove());
  }, 4000);
}

