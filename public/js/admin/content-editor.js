/**
 * Content Editor Client Application
 * Treecraft Hierarchical Tree, Ribbon Controls, Form Validation & Optimistic Locking
 */

import { MediaPicker } from './media-picker.js';
import { initRichTextEditors } from './tinymce-config.js';
import { openSecurityEditorModal, openAccessViewerModal, initSecurityEditorModal } from './security-editor.js';

// Helper to get CSRF Token from meta tag
const getCsrfToken = () => {
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta ? meta.getAttribute('content') : '';
};

// Global State
let treeInstance = null;
let currentItemId = window.__INITIAL_ITEM_ID__ || null;
let currentViewMode = 'content'; // 'content' or 'folder'
let isFormDirty = false;

// Version & Language & Database State (GĐ 4 & GĐ 8.1)
const initialUrlParams = new URLSearchParams(window.location.search);
let currentLang = (initialUrlParams.get('lang') || 'vi').toLowerCase();
let currentVersion = parseInt(initialUrlParams.get('version'), 10) || 1;
let currentDb = (initialUrlParams.get('db') || window.__CURRENT_DB__ || 'master').toLowerCase().trim();
let showPublishBadges = localStorage.getItem('sc_ce_show_publish_badges') === 'true';

// Navigate Tab State (GĐ NAVIGATE / DEC-059)
const NAV_HISTORY_KEY = 'treecraft_ce_nav_history_v1';
const MAX_NAV_HISTORY = 50;
let navHistory = { stack: [], index: -1 };
let navContext = null;
let isInternalHistoryNavigation = false;

document.addEventListener('DOMContentLoaded', () => {
  // Strip any accidental content query params from URL
  if (window.location.search && (window.location.search.includes('fields%5B') || window.location.search.includes('fields['))) {
    const cleanParams = new URLSearchParams(window.location.search);
    for (const key of Array.from(cleanParams.keys())) {
      if (key.startsWith('fields[') || key.startsWith('fields%5B')) {
        cleanParams.delete(key);
      }
    }
    const cleanSearch = cleanParams.toString();
    const cleanUrl = window.location.pathname + (cleanSearch ? '?' + cleanSearch : '');
    window.history.replaceState(null, '', cleanUrl);
  }

  window.__markFormDirty = () => {
    isFormDirty = true;
    updateDirtyState(true);
  };
  window.switchDatabase = switchDatabase;
  window.navigateTo = navigateTo;
  initContentTree();
  initRibbonEvents();
  initWorkspaceEvents();
  initTreeSearch();
  initDirtyTracker();
  initDatabaseSwitcherControls();
  initPublishModalEvents();
  initSecurityEditorModal();
  updateRibbonStateForDb();
  initTreeResizerAndTooltips();
  initNavigateModule();
  attachItemFormEvents();
});

// ==========================================
// Desktop IDE: Tree Resizer & Tooltips
// ==========================================
function initTreeResizerAndTooltips() {
  // Khôi phục độ rộng cây từ localStorage
  const pane = document.getElementById('contentTreePane');
  const savedWidth = localStorage.getItem('treecraftContentTreeWidth');
  if (pane && savedWidth) {
    pane.style.maxWidth = '1000px';
    pane.style.width = savedWidth + 'px';
  }

  // Lắng nghe sự kiện kéo thanh phân cách resizer
  const resizer = document.getElementById('contentTreeResizer');
  if (resizer && pane) {
    let isDragging = false;
    let startX = 0;
    let startWidth = 0;

    resizer.addEventListener('mousedown', function (e) {
      e.preventDefault();
      isDragging = true;
      startX = e.clientX;
      startWidth = pane.offsetWidth;
      resizer.classList.add('is-dragging');
      document.body.classList.add('tree-resizing');

      function onMouseMove(e) {
        if (!isDragging) return;
        const deltaX = e.clientX - startX;
        let newWidth = startWidth + deltaX;
        if (newWidth < 220) newWidth = 220;
        const maxWidth = Math.min(950, window.innerWidth - 300);
        if (newWidth > maxWidth) newWidth = maxWidth;

        pane.style.maxWidth = '1000px';
        pane.style.width = newWidth + 'px';
      }

      function onMouseUp() {
        if (!isDragging) return;
        isDragging = false;
        resizer.classList.remove('is-dragging');
        document.body.classList.remove('tree-resizing');
        localStorage.setItem('treecraftContentTreeWidth', pane.offsetWidth);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      }

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  // Dynamic Tooltip cho các tiêu đề item bị cắt gọn (...)
  const treeContainer = document.getElementById('fancytreeContainer');
  if (treeContainer) {
    treeContainer.addEventListener('mouseover', function (e) {
      const titleSpan = e.target.closest('.fancytree-title');
      if (titleSpan && !titleSpan.getAttribute('title')) {
        titleSpan.setAttribute('title', titleSpan.textContent.trim());
      }
    });
  }
}

// ==========================================
// 1. Content Tree Initialization (Fancytree)
// ==========================================
function initContentTree() {
  if (typeof window.jQuery === 'undefined' || !window.jQuery.fn.fancytree) {
    console.error('Fancytree or jQuery is not loaded.');
    return;
  }

  const $ = window.jQuery;

  $('#contentTree').fancytree({
    extensions: ['filter', 'dnd5'],
    autoScroll: true,
    quicksearch: true,
    clickFolderMode: 3, // Click on folder activates and expands/collapses
    icon: (event, data) => {
      const node = data.node;
      const rawIcon = (node.data && node.data.iconUrl) || node.icon || '';
      const isFolderIcon = /\/icons\/folder(-open)?\.svg$/i.test(rawIcon);
      const isFolder = node.folder || (node.data && node.data.isFolder) || isFolderIcon;
      if (isFolder) {
        const isRoot = !node.parent || node.parent.isRootNode();
        const iconCls = node.expanded ? 'ti ti-folder-open' : 'ti ti-folder';
        if (isRoot) {
          return `${iconCls} tc-tree-folder-root`;
        }
        const idx = typeof node.getIndex === 'function' ? node.getIndex() : 0;
        return `${iconCls} tc-tree-folder-${Math.abs(idx) % 5}`;
      }
      if (node.data && node.data.iconUrl) {
        return node.data.iconUrl;
      }
      if (node.icon) {
        return node.icon;
      }
      return '/img/icons/page.svg';
    },
    filter: {
      autoApply: true,
      autoExpand: true,
      counter: true,
      fuzzy: false,
      hideExpandedCounter: true,
      hideExpanders: false,
      highlight: true,
      leavesOnly: false,
      nodata: true,
      mode: 'dimm',
    },
    dnd5: {
      autoExpandMS: 400,
      preventRecursion: true,
      preventVoidMoves: true,
      dragStart: (node) => {
        // Disallow dragging in Web Read-Only mode or root node
        if (currentDb === 'web') return false;
        return node.parent && node.parent.key !== 'root_node';
      },
      dragEnter: (node, data) => {
        if (currentDb === 'web') return false;
        // Only allow dropping on valid nodes
        return true;
      },
      dragDrop: async (node, data) => {
        if (currentDb === 'web') return;
        const sourceNode = data.otherNode;
        const targetParent = node;

        if (!sourceNode || !targetParent) return;

        try {
          const res = await fetch(`/api/items/${sourceNode.key}/move`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({ targetParentId: targetParent.key }),
          });

          const result = await res.json();
          if (!res.ok || !result.success) {
            showToast(result.message || 'Failed to move item.', 'danger');
            return;
          }

          sourceNode.moveTo(targetParent, 'child');
          targetParent.setExpanded(true);
          showToast(result.message || 'Item moved successfully.', 'success');
        } catch (err) {
          showToast(`Network error: ${err.message}`, 'danger');
        }
      },
    },
    source: {
      url: `/api/items/root/children?db=${encodeURIComponent(currentDb)}`,
      cache: false,
    },
    lazyLoad: (event, data) => {
      const node = data.node;
      data.result = {
        url: `/api/items/${node.key}/children?db=${encodeURIComponent(currentDb)}`,
        cache: false,
      };
    },
    loadChildren: () => {
      if (showPublishBadges && currentDb === 'master') {
        updatePublishBadgesForLoadedNodes();
      }
    },
    init: (event, data) => {
      treeInstance = $.ui.fancytree.getTree('#contentTree');
      updateTreeStatus(`Tree loaded (${currentDb})`);

      // Expand root and activate initial item
      const rootNode = treeInstance.getRootNode().getFirstChild();
      if (rootNode) {
        rootNode.setExpanded(true).done(() => {
          if (currentItemId) {
            navigateToItem(currentItemId, false);
          } else {
            rootNode.setActive(true);
          }
          if (showPublishBadges && currentDb === 'master') {
            updatePublishBadgesForLoadedNodes();
          }
        });
      }
    },
    activate: async (event, data) => {
      const node = data.node;
      if (!node) return;

      if (isFormDirty) {
        // Show confirmation before discarding
        const ok = await window.tcConfirm({
          title: 'Có thay đổi chưa lưu',
          message: 'Bạn có thay đổi chưa lưu. Hủy bỏ thay đổi và chuyển sang mục đã chọn?',
          variant: 'warning',
          confirmText: 'Hủy thay đổi & Chuyển',
          cancelText: 'Ở lại',
        });
        if (!ok) {
          // Revert selection
          if (currentItemId && treeInstance) {
            const prevNode = treeInstance.getNodeByKey(currentItemId);
            if (prevNode) prevNode.setActive(true, { noEvents: true });
          }
          return;
        }
        isFormDirty = false;
        updateDirtyState(false);
      }

      currentItemId = node.key;
      updateRibbonContext(node);
      updateWorkspaceBreadcrumbs(node);

      // Auto-expand node on click if it has children and is collapsed
      if (node.isLazy() && !node.isExpanded()) {
        node.setExpanded(true);
      }

      loadItemWorkspace(node.key, currentViewMode);
      const urlParams = new URLSearchParams();
      urlParams.set('lang', currentLang);
      urlParams.set('version', currentVersion);
      if (currentDb === 'web') urlParams.set('db', 'web');
      window.history.pushState(null, '', `/admin/content-editor/${node.key}?${urlParams.toString()}`);
    },
    renderNode: (event, data) => {
      const node = data.node;
      if (!node || !node.span || !node.data) return;
      const color = node.data.iconColor;
      if (color && !node.folder && !node.data.isFolder && /^#[0-9a-fA-F]{6}$/.test(color)) {
        const iconEl = node.span.querySelector('.fancytree-custom-icon');
        if (iconEl) {
          iconEl.style.color = color;
        }
      }
    },
  });
}

function updateWorkspaceBreadcrumbs(node) {
  const breadcrumbEl = document.getElementById('workspaceBreadcrumb');
  if (!breadcrumbEl || !node) return;
  const trail = node.getParentList ? node.getParentList(false, true) : [];
  if (!trail || trail.length === 0) {
    breadcrumbEl.innerHTML = `<li class="breadcrumb-item active fw-bold text-slate-900 dark:text-white" aria-current="page">${node.title || node.key}</li>`;
    return;
  }
  const html = trail
    .map((item, idx) => {
      const isLast = idx === trail.length - 1;
      if (isLast) {
        return `<li class="breadcrumb-item active fw-bold text-slate-900 dark:text-white" aria-current="page">${item.title}</li>`;
      }
      return `<li class="breadcrumb-item"><a href="#" class="breadcrumb-jump-link text-slate-500 hover:text-sc-red dark:text-slate-400 dark:hover:text-sc-red text-decoration-none transition-colors duration-150" data-item-id="${item.key}">${item.title}</a></li>`;
    })
    .join('');
  breadcrumbEl.innerHTML = html;
}

/**
 * Navigate to an item in the tree and workspace, expanding lazy parent branches if needed
 * @param {string} targetId Item ID or Template ID
 * @param {boolean} triggerEvents Whether to trigger activate events (set false on initial SSR load)
 */
async function navigateToItem(targetId, triggerEvents = true) {
  if (!targetId) return;

  // 1. If treeInstance is not ready, fall back to direct workspace loading
  if (!treeInstance) {
    if (triggerEvents) {
      loadItemWorkspace(targetId, currentViewMode);
    }
    return;
  }

  // 2. Check if the node is already loaded in the tree
  const existingNode = treeInstance.getNodeByKey(targetId);
  if (existingNode) {
    if (triggerEvents) {
      existingNode.setActive(true);
    } else {
      existingNode.setActive(true, { noEvents: true });
    }
    existingNode.makeVisible();
    return;
  }

  // 3. Node is not yet loaded in tree (lazy unloaded). Fetch ancestor key path from backend
  try {
    const res = await fetch(`/api/items/resolve-path?id=${encodeURIComponent(targetId)}&db=${encodeURIComponent(currentDb)}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      if (triggerEvents) {
        loadItemWorkspace(targetId, currentViewMode);
      }
      return;
    }

    const item = data.data || data;
    const ancestors = Array.isArray(item.ancestors) ? item.ancestors : [];
    const trail = [...ancestors, item._id || item.id || targetId].map((x) =>
      (x && x._id ? x._id : x).toString()
    );
    const keyPath = '/' + trail.join('/');

    if (typeof treeInstance.loadKeyPath === 'function') {
      treeInstance.loadKeyPath(keyPath, (node, status) => {
        if (status === 'ok' && node) {
          if (triggerEvents) {
            node.setActive(true);
          } else {
            node.setActive(true, { noEvents: true });
          }
          node.makeVisible();
        } else if (status === 'error') {
          console.warn('Failed to load key path in tree:', keyPath);
          if (triggerEvents) {
            loadItemWorkspace(targetId, currentViewMode);
          }
        }
      });
    } else {
      if (triggerEvents) {
        loadItemWorkspace(targetId, currentViewMode);
      }
    }
  } catch (err) {
    console.error('Error navigating to item in tree:', err);
    if (triggerEvents) {
      loadItemWorkspace(targetId, currentViewMode);
    }
  }
}

function activateNodeById(id) {
  return navigateToItem(id, true);
}

function updateTreeStatus(text) {
  const statusEl = document.getElementById('treeStatusText');
  if (statusEl) statusEl.textContent = text;
}

// ==========================================
// 2. Workspace Content Loading
// ==========================================
async function loadItemWorkspace(itemId, mode = 'content', lang = null, version = null) {
  const workspace = document.getElementById('editorWorkspace');
  if (!workspace || !itemId) return;

  if (lang) currentLang = lang.toLowerCase();
  if (version) currentVersion = parseInt(version, 10);

  workspace.innerHTML = `
    <div class="d-flex justify-content-center align-items-center py-5">
      <div class="spinner-border text-primary" role="status"></div>
      <span class="ms-2 text-muted">Loading ${mode === 'folder' ? 'child items' : 'item form'}...</span>
    </div>
  `;

  try {
    const dbParam = currentDb === 'web' ? '&db=web' : '';
    const query = `?lang=${encodeURIComponent(currentLang)}&version=${encodeURIComponent(currentVersion)}${dbParam}`;
    const endpoint = mode === 'folder'
      ? `/admin/content-editor/item/${itemId}/folder-view${query}`
      : `/admin/content-editor/item/${itemId}/form${query}`;

    const res = await fetch(endpoint, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });

    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}`);
    }

    const html = await res.text();
    workspace.innerHTML = html;

    // Read active values from form dataset if rendered
    const renderedForm = document.getElementById('itemEditForm');
    if (renderedForm) {
      currentLang = (renderedForm.getAttribute('data-lang') || currentLang).toLowerCase();
      currentVersion = parseInt(renderedForm.getAttribute('data-version'), 10) || currentVersion;
    }

    currentItemId = itemId;

    // Reflect in URL without polluting browser history (DEC-059)
    const urlParams = new URLSearchParams();
    urlParams.set('lang', currentLang);
    urlParams.set('version', currentVersion);
    if (currentDb === 'web') urlParams.set('db', 'web');
    window.history.replaceState(null, '', `/admin/content-editor/${itemId}?${urlParams.toString()}`);

    // Reset dirty state
    isFormDirty = false;
    updateDirtyState(false);
    updateRibbonStateForDb();

    // Update Navigate tab history, recent items, and context
    onWorkspaceItemLoaded(itemId);

    // Re-attach form events
    attachItemFormEvents();
    attachFolderViewEvents();

    if (typeof window.applyQuickInfoState === 'function') {
      window.applyQuickInfoState();
    }

    if (document.getElementById('templateEditorWrapper')) {
      if (typeof window.initTemplateWorkspace === 'function') {
        window.initTemplateWorkspace();
      }
    }
  } catch (err) {
    workspace.innerHTML = `
      <div class="alert alert-danger m-3">
        <h4 class="alert-title">Failed to load item</h4>
        <div class="text-secondary">${err.message}</div>
      </div>
    `;
  }
}

// ==========================================
// 3. Ribbon Toolbar Controls & Actions
// ==========================================
function initRibbonEvents() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    handleRibbonAction(action, btn);
  });

  initRibbonSubmenuExpansion();
}

/**
 * Inline Submenu Expansion on Studio Command Bar (Drill-down + X close + Esc)
 */
function initRibbonSubmenuExpansion() {
  const bar = document.getElementById('tcStudioCommandBar');
  const labelEl = document.getElementById('tcRibbonSubmenuLabel');
  const closeBtn = document.getElementById('btnCloseRibbonSubmenu');
  if (!bar) return;

  let closeTimer = null;

  const openSubmenu = (key, title) => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
      bar.classList.remove('is-submenu-closing');
    }

    const panels = bar.querySelectorAll('[data-submenu-panel]');
    let activePanel = null;
    panels.forEach((p) => {
      const match = p.getAttribute('data-submenu-panel') === key;
      p.classList.toggle('is-active', match);
      if (match) activePanel = p;
    });
    if (!activePanel) return;

    // Assign stagger index for cascading entrance animation
    const btns = activePanel.querySelectorAll('.tc-cmd-btn');
    btns.forEach((b, idx) => {
      b.style.setProperty('--tc-btn-idx', String(Math.min(idx, 10)));
    });

    if (labelEl) {
      labelEl.textContent = title || key;
    }
    bar.querySelectorAll('[data-submenu-trigger]').forEach((t) => {
      t.setAttribute('aria-expanded', t.getAttribute('data-submenu-trigger') === key ? 'true' : 'false');
    });
    bar.classList.add('is-submenu-active');
  };

  const closeSubmenu = () => {
    if (!bar.classList.contains('is-submenu-active') || bar.classList.contains('is-submenu-closing')) {
      return;
    }
    bar.classList.add('is-submenu-closing');
    closeTimer = setTimeout(() => {
      bar.classList.remove('is-submenu-active', 'is-submenu-closing');
      bar.querySelectorAll('[data-submenu-panel]').forEach((p) => p.classList.remove('is-active'));
      bar.querySelectorAll('[data-submenu-trigger]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
      closeTimer = null;
    }, 150);
  };

  bar.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-submenu-trigger]');
    if (!trigger) return;
    e.preventDefault();
    const key = trigger.getAttribute('data-submenu-trigger');
    const title = trigger.getAttribute('data-submenu-title') || trigger.textContent.trim();
    openSubmenu(key, title);
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      closeSubmenu();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bar.classList.contains('is-submenu-active')) {
      const hasOpenModal = document.querySelector('.modal.show');
      if (!hasOpenModal) {
        closeSubmenu();
      }
    }
  });
}

async function handleRibbonAction(action, triggerBtn = null) {
  const fallbackId = (triggerBtn && triggerBtn.getAttribute('data-item-id'))
    || document.getElementById('formItemId')?.value
    || document.getElementById('itemEditForm')?.getAttribute('data-item-id')
    || window.__INITIAL_ITEM_ID__;

  if (!currentItemId && fallbackId) {
    currentItemId = fallbackId;
  }

  if (!currentItemId) {
    showToast('Please select an item first.', 'warning');
    return;
  }

  const activeNode = treeInstance ? treeInstance.getActiveNode() : null;

  switch (action) {
    case 'save':
      submitItemForm();
      break;

    case 'refresh':
      loadItemWorkspace(currentItemId, currentViewMode);
      showToast('Item reloaded.', 'info');
      break;

    case 'live-preview':
      openLivePreviewModal();
      break;

    case 'insert-modal':
      openInsertModal();
      break;

    case 'duplicate':
      handleDuplicateItem();
      break;

    case 'copy-modal':
    case 'move-modal':
      openMoveModal();
      break;

    case 'rename-modal':
      openRenameModal();
      break;

    case 'delete-modal':
      openDeleteModal();
      break;

    case 'sort-up':
      handleSortItem('up');
      break;

    case 'sort-down':
      handleSortItem('down');
      break;

    case 'sort-first':
      handleSortItem('first');
      break;

    case 'sort-last':
      handleSortItem('last');
      break;

    // GĐ NAVIGATE: Core Navigation Actions (Lô 1)
    case 'nav-back':
      handleNavBack();
      break;

    case 'nav-forward':
      handleNavForward();
      break;

    case 'nav-up':
      if (navContext && navContext.canNavigateUp && navContext.parentId) {
        navigateTo(navContext.parentId, { source: 'nav-up' });
      }
      break;

    case 'nav-home':
      if (navContext && navContext.homeItemId) {
        if (navContext.isHomeFallback) {
          showToast('Đã chuyển về gốc nội dung (Start item không khả dụng).', 'info');
        }
        navigateTo(navContext.homeItemId, { source: 'nav-home' });
      }
      break;

    case 'nav-search':
      openAdvancedSearchModal();
      break;

    // GĐ 4: Version & Language Ribbon Actions
    case 'add-version':
      openAddVersionModal();
      break;

    case 'version-history-modal':
      openVersionHistoryModal();
      break;

    case 'compare-versions-modal':
      openCompareVersionsModal();
      break;

    case 'restore-version-modal':
      openVersionHistoryModal();
      break;

    case 'delete-version-modal':
      openDeleteVersionModal();
      break;

    case 'add-language-modal':
      openAddLanguageModal();
      break;

    // GĐ 6: Presentation Ribbon Actions
    case 'presentation:details':
      if (window.PresentationDetails) {
        window.PresentationDetails.open(currentItemId, { lang: currentLang, version: currentVersion });
      }
      break;

    case 'presentation:reset':
      window.tcConfirm({
        title: 'Khôi phục Presentation',
        message: 'Bạn có chắc chắn muốn khôi phục Presentation về cấu hình mặc định của Template?',
        variant: 'warning',
        confirmText: 'Khôi phục',
      }).then((ok) => {
        if (!ok) return;
        const metaCsrf = document.querySelector('meta[name="csrf-token"]');
        fetch(`/api/items/${currentItemId}/presentation/reset`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': metaCsrf ? metaCsrf.getAttribute('content') : '',
          },
          body: JSON.stringify({ scope: 'all', lang: currentLang, version: currentVersion }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data.success) {
              showToast('Đã khôi phục Presentation về mặc định!');
            } else {
              showToast(data.message || 'Lỗi khôi phục.', 'error');
            }
          })
          .catch((err) => showToast(err.message, 'error'));
      });
      break;

    case 'presentation:preview-json':
      if (window.PresentationDetails) {
        window.PresentationDetails.openPreviewJson(currentItemId, { lang: currentLang, version: currentVersion });
      }
      break;

    // GĐ 8: Workflow Ribbon Actions
    case 'workflow:execute-command':
      openWorkflowExecuteModal(triggerBtn?.getAttribute('data-item-id'));
      break;

    case 'workflow:view-history':
      openCeWorkflowHistoryModal();
      break;

    case 'workflow:open-workbox':
      window.open('/admin/workbox', '_blank');
      break;

    // GĐ 8: Publishing Ribbon Actions
    case 'publish:open-dialog':
      openPublishDialogModal();
      break;

    case 'publish:unpublish-item':
      openCeUnpublishModal();
      break;

    case 'publish:open-manager':
      window.open('/admin/publish-manager', '_blank');
      break;

    // GĐ 8.1: Database Switcher & View Ribbon Actions
    case 'switch-db-master':
      switchDatabase('master');
      break;

    case 'switch-db-web':
      switchDatabase('web');
      break;

    case 'toggle-publish-badges':
      togglePublishBadges();
      break;

    // GĐ 7: Security Ribbon Actions
    case 'security:editor':
    case 'security:assign':
    case 'security:reset': {
      const activeNode = treeInstance ? treeInstance.getActiveNode() : null;
      const path = activeNode?.data?.path || currentItemId;
      openSecurityEditorModal(currentItemId, path);
      break;
    }

    case 'security:access-viewer': {
      const activeNode = treeInstance ? treeInstance.getActiveNode() : null;
      const path = activeNode?.data?.path || currentItemId;
      openAccessViewerModal(currentItemId, path);
      break;
    }

    case 'security:open-users':
      window.open('/admin/security/users', '_blank');
      break;

    case 'security:open-roles':
      window.open('/admin/security/roles', '_blank');
      break;
  }
}

const PROTECTED_SYSTEM_PATHS = [
  '/root',
  '/root/content',
  '/root/media library',
  '/root/system',
  '/root/templates',
  '/root/layout',
  '/root/layout/layouts',
  '/root/layout/renderings',
  '/root/layout/devices',
  '/root/layout/placeholder settings',
  '/root',
  '/root/content',
  '/root/media library',
  '/root/system',
  '/root/templates',
  '/root/layout',
  '/root/layout/layouts',
  '/root/layout/renderings',
  '/root/layout/devices',
  '/root/layout/placeholder settings',
];

function updateRibbonContext(node) {
  const nodePath = (node.data && node.data.path ? node.data.path.toLowerCase().trim() : '');
  const isProtected = !node.parent || node.parent.key === 'root_node' || PROTECTED_SYSTEM_PATHS.includes(nodePath);

  const btnDelete = document.getElementById('btn-delete');
  const btnRename = document.getElementById('btn-rename');
  const btnMoveTo = document.getElementById('btn-move-to');

  if (btnDelete) btnDelete.disabled = isProtected;
  if (btnRename) btnRename.disabled = isProtected;
  if (btnMoveTo) btnMoveTo.disabled = isProtected;

  if (currentDb === 'web') {
    updateRibbonStateForDb();
  }
}

function updateRibbonStateForDb() {
  if (currentDb === 'web') {
    const writeActionIds = [
      'btn-save', 'btn-nav-save', 'btn-insert-template', 'btn-duplicate', 'btn-copy-to',
      'btn-move-to', 'btn-delete', 'btn-rename', 'btn-sort-subitems',
      'btn-workflow-execute', 'btn-publish-item', 'btn-unpublish-item',
      'btn-add-version', 'btn-add-language', 'btn-delete-version',
      'btn-presentation-reset', 'quickSaveBtn', 'btnFooterSave', 'btnDiscardChanges'
    ];
    writeActionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = true;
    });
  }
}

async function switchDatabase(targetDb) {
  const cleanTarget = (targetDb || 'master').toLowerCase().trim();
  if (cleanTarget === currentDb) return;

  if (isFormDirty) {
    const ok = await window.tcConfirm({
      title: 'Có thay đổi chưa lưu',
      message: `Bạn có thay đổi chưa lưu trên form. Hủy bỏ thay đổi và chuyển sang database ${cleanTarget}?`,
      variant: 'warning',
      confirmText: 'Chuyển database',
      cancelText: 'Ở lại',
    });
    if (!ok) {
      return;
    }
  }

  const searchParams = new URLSearchParams(window.location.search);
  if (cleanTarget === 'web') {
    searchParams.set('db', 'web');
  } else {
    searchParams.delete('db');
  }

  const itemId = currentItemId || '';
  window.location.href = `/admin/content-editor/${itemId}?${searchParams.toString()}`;
}

function initDatabaseSwitcherControls() {
  const linkMaster = document.getElementById('switchDbMasterLink');
  if (linkMaster) {
    linkMaster.addEventListener('click', (e) => {
      e.preventDefault();
      switchDatabase('master');
    });
  }

  const linkWeb = document.getElementById('switchDbWebLink');
  if (linkWeb) {
    linkWeb.addEventListener('click', (e) => {
      e.preventDefault();
      switchDatabase('web');
    });
  }
}

async function updatePublishBadgesForLoadedNodes() {
  if (!showPublishBadges || currentDb !== 'master' || !treeInstance) {
    if (window.jQuery) {
      window.jQuery('.sc-tree-publish-badge').remove();
    }
    return;
  }

  const nodes = [];
  treeInstance.visit((node) => {
    if (node.key && node.key !== 'root_node') {
      nodes.push(node);
    }
  });

  if (nodes.length === 0) return;
  const ids = nodes.map((n) => n.key);

  try {
    const res = await fetch(`/api/items/publish-status-batch?ids=${ids.join(',')}&lang=${encodeURIComponent(currentLang)}`);
    const json = await res.json();
    if (!json.success || !json.data) return;

    nodes.forEach((node) => {
      const status = json.data[node.key] || 'UNPUBLISHED';
      const $span = window.jQuery(node.span);
      $span.find('.sc-tree-publish-badge').remove();

      let badgeHtml = '';
      if (status === 'PUBLISHED') {
        badgeHtml = '<span class="sc-tree-publish-badge ms-1.5 px-1 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300" title="Đã xuất bản (Live)">Live</span>';
      } else if (status === 'CHANGED') {
        badgeHtml = '<span class="sc-tree-publish-badge ms-1.5 px-1 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300" title="Có thay đổi chưa xuất bản">Changed</span>';
      } else {
        badgeHtml = '<span class="sc-tree-publish-badge ms-1.5 px-1 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400" title="Chưa xuất bản">Draft</span>';
      }
      $span.find('.fancytree-title').after(badgeHtml);
    });
  } catch (err) {
    console.error('Error fetching publish badges:', err);
  }
}

function togglePublishBadges() {
  showPublishBadges = !showPublishBadges;
  localStorage.setItem('sc_ce_show_publish_badges', showPublishBadges ? 'true' : 'false');
  showToast(showPublishBadges ? 'Đã bật huy hiệu Publish trên cây' : 'Đã tắt huy hiệu Publish trên cây');
  updatePublishBadgesForLoadedNodes();
}

// ==========================================
// 4. Form Submission & Optimistic Locking
// ==========================================
function attachItemFormEvents() {
  const form = document.getElementById('itemEditForm');
  if (!form) return;

  if (typeof window.initDatasourceFields === 'function') window.initDatasourceFields(form);
  if (typeof window.initMultilistFields === 'function') window.initMultilistFields(form);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitItemForm();
  });

  const quickSaveBtn = document.getElementById('quickSaveBtn');
  if (quickSaveBtn) {
    quickSaveBtn.addEventListener('click', (e) => {
      e.preventDefault();
      submitItemForm();
    });
  }

  const btnFooterSave = document.getElementById('btnFooterSave');
  if (btnFooterSave) {
    btnFooterSave.addEventListener('click', (e) => {
      e.preventDefault();
      submitItemForm();
    });
  }

  const btnDiscard = document.getElementById('btnDiscardChanges');
  if (btnDiscard) {
    btnDiscard.addEventListener('click', () => {
      loadItemWorkspace(currentItemId, currentViewMode);
    });
  }

  // Remove Orphan Item from Web Button (GĐ 8.1)
  const btnRemoveOrphan = form.querySelector('#btnRemoveOrphanFromWeb');
  if (btnRemoveOrphan) {
    btnRemoveOrphan.addEventListener('click', async (e) => {
      e.preventDefault();
      const itemId = btnRemoveOrphan.getAttribute('data-item-id') || currentItemId;
      const itemName = btnRemoveOrphan.getAttribute('data-item-name') || itemId;
      if (!(await window.tcConfirm({
        title: 'Gỡ bỏ mục mồ côi',
        message: `Bạn có chắc muốn gỡ bỏ mục mồ côi "${itemName}" khỏi Web Store?`,
        variant: 'danger',
        confirmText: 'Gỡ bỏ',
      }))) {
        return;
      }

      btnRemoveOrphan.disabled = true;
      btnRemoveOrphan.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Đang gỡ bỏ...';

      try {
        const res = await fetch(`/api/items/${itemId}/unpublish`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({ includeSubitems: true }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Lỗi khi gỡ bỏ mục mồ côi.');
        }

        showToast(`Đã gỡ bỏ mục mồ côi "${itemName}" khỏi Web Store thành công!`, 'success');
        setTimeout(() => {
          window.location.href = '/admin/content-editor?db=master';
        }, 1000);
      } catch (err) {
        showToast(err.message, 'danger');
        btnRemoveOrphan.disabled = false;
        btnRemoveOrphan.innerHTML = '<i class="ti ti-trash"></i> <span>Gỡ khỏi Web</span>';
      }
    });
  }

  // Quick switch to folder view when on an empty folder item
  const btnSwitchToFolder = document.getElementById('btnSwitchToFolderView');
  if (btnSwitchToFolder) {
    btnSwitchToFolder.addEventListener('click', () => {
      const btnFolder = document.getElementById('btnModeFolder');
      const btnContent = document.getElementById('btnModeContent');
      if (btnFolder) btnFolder.classList.add('active');
      if (btnContent) btnContent.classList.remove('active');
      currentViewMode = 'folder';
      loadItemWorkspace(currentItemId, 'folder');
    });
  }

  // Keyboard shortcut Ctrl+S
  form.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      submitItemForm();
    }
  });

  // Track inputs for dirty state
  const inputs = form.querySelectorAll('.item-field-input');
  inputs.forEach((input) => {
    input.addEventListener('input', () => {
      isFormDirty = true;
      updateDirtyState(true);
    });
    input.addEventListener('change', () => {
      isFormDirty = true;
      updateDirtyState(true);
    });
  });

  // Reset field to Standard Value
  const resetBtns = form.querySelectorAll('.btn-reset-std-val');
  resetBtns.forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const fieldId = btn.getAttribute('data-field-id');
      const fieldName = btn.getAttribute('data-field-name') || 'Field';

      if (!(await window.tcConfirm({
        title: 'Khôi phục giá trị mặc định',
        message: `Khôi phục trường "${fieldName}" về giá trị tiêu chuẩn (Standard Value) của Template?`,
        variant: 'warning',
        confirmText: 'Khôi phục',
      }))) {
        return;
      }

      btn.disabled = true;
      try {
        const res = await fetch(`/api/items/${currentItemId}/reset-standard-value`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({ fieldId }),
        });

        const result = await res.json();
        if (!res.ok) {
          throw new Error(result.message || 'Failed to reset field');
        }

        showToast('Field has been reset to its template standard value.', 'success');
        await loadItemWorkspace(currentItemId, currentViewMode);
      } catch (err) {
        showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  });

  // Language Switcher items (GĐ 4)
  const langItems = form.querySelectorAll('.lang-switcher-item');
  langItems.forEach((itemLink) => {
    itemLink.addEventListener('click', (e) => {
      e.preventDefault();
      const targetLang = itemLink.getAttribute('data-lang-code');
      if (targetLang === currentLang) return;

      const doSwitch = () => {
        loadItemWorkspace(currentItemId, currentViewMode, targetLang, 1);
      };

      if (isFormDirty) {
        showDirtyConfirmModal(doSwitch);
      } else {
        doSwitch();
      }
    });
  });

  // Version Switcher items (GĐ 4)
  const versionItems = form.querySelectorAll('.version-switcher-item');
  versionItems.forEach((verLink) => {
    verLink.addEventListener('click', (e) => {
      e.preventDefault();
      const targetVer = parseInt(verLink.getAttribute('data-version'), 10);
      if (targetVer === currentVersion) return;

      const doSwitch = () => {
        loadItemWorkspace(currentItemId, currentViewMode, currentLang, targetVer);
      };

      if (isFormDirty) {
        showDirtyConfirmModal(doSwitch);
      } else {
        doSwitch();
      }
    });
  });

  // Header quick buttons
  const btnHeaderAddVersion = form.querySelector('#btnHeaderAddVersion');
  if (btnHeaderAddVersion) {
    btnHeaderAddVersion.addEventListener('click', (e) => {
      e.preventDefault();
      openAddVersionModal();
    });
  }

  const btnHeaderAddLanguage = form.querySelector('#btnHeaderAddLanguage');
  if (btnHeaderAddLanguage) {
    btnHeaderAddLanguage.addEventListener('click', (e) => {
      e.preventDefault();
      openAddLanguageModal();
    });
  }

  const btnHeaderViewHistory = form.querySelector('#btnHeaderViewHistory');
  if (btnHeaderViewHistory) {
    btnHeaderViewHistory.addEventListener('click', (e) => {
      e.preventDefault();
      openVersionHistoryModal();
    });
  }



  // Media Library Integration: Image Field Browse & Clear
  form.querySelectorAll('.field-container').forEach((container) => {
    const browseBtn = container.querySelector('.js-image-browse-btn');
    const clearBtn = container.querySelector('.js-image-clear-btn');
    const input = container.querySelector('.js-image-field-input');
    const previewBox = container.querySelector('.js-image-preview-box');
    const previewImg = container.querySelector('.js-image-preview-img');

    if (browseBtn && input) {
      browseBtn.addEventListener('click', (e) => {
        e.preventDefault();
        MediaPicker.open({
          type: 'image',
          onSelect: (assets) => {
            if (!assets || assets.length === 0) return;
            const asset = assets[0];
            const directUrl = asset.secure_url || asset.url || `/media/file/${asset._id}`;
            const thumbUrl = asset.thumbnailUrl || directUrl;
            input.value = directUrl;
            if (previewBox && previewImg) {
              previewImg.src = thumbUrl;
              previewBox.classList.remove('d-none');
            }
            isFormDirty = true;
            updateDirtyState(true);
          }
        });
      });
    }

    if (clearBtn && input) {
      clearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        input.value = '';
        if (previewBox) {
          previewBox.classList.add('d-none');
        }
        isFormDirty = true;
        updateDirtyState(true);
      });
    }

    if (input && previewBox && previewImg) {
      input.addEventListener('input', () => {
        const val = input.value.trim();
        if (val) {
          previewImg.onerror = () => {
            previewBox.classList.add('d-none');
          };
          previewImg.src = val.startsWith('http') || val.startsWith('/') ? val : `/media/file/${val}?thumb=1`;
          previewBox.classList.remove('d-none');
        } else {
          previewBox.classList.add('d-none');
        }
      });
    }
  });

  // Rich Text Editor TinyMCE 6 Integration
  initRichTextEditors(form, { csrfToken: getCsrfToken() });

  // Universal Custom Fields Integration (Repeater & Conditional Visibility)
  if (window.TreecraftRepeater && window.TreecraftRepeater.initAll) {
    window.TreecraftRepeater.initAll();
  }
  if (window.TreecraftVisibility && window.TreecraftVisibility.evaluateAll) {
    window.TreecraftVisibility.evaluateAll(form);
  }

  // Upload / Replace Media Asset directly from Item Form
  const replaceBtn = form.querySelector('#btnReplaceMediaAsset');
  const fileInput = form.querySelector('#mediaAssetFileInput');
  const dropzone = form.querySelector('.js-media-upload-dropzone');

  if (fileInput) {
    if (replaceBtn) {
      replaceBtn.addEventListener('click', (e) => {
        e.preventDefault();
        fileInput.click();
      });
    }

    if (dropzone) {
      dropzone.addEventListener('click', () => {
        fileInput.click();
      });
      dropzone.addEventListener('dragover', (e) => {
        if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add('border-primary');
        }
      });
      dropzone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('border-primary');
      });
      dropzone.addEventListener('drop', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('border-primary');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          await uploadMediaAssetForItem(e.dataTransfer.files[0]);
        }
      });
    }

    fileInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files.length > 0) {
        const file = e.target.files[0];
        e.target.value = '';
        await uploadMediaAssetForItem(file);
      }
    });
  }
}

async function uploadMediaAssetForItem(file) {
  if (!file || !currentItemId) return;

  const replaceBtn = document.getElementById('btnReplaceMediaAsset');
  const origBtnHtml = replaceBtn ? replaceBtn.innerHTML : '';
  if (replaceBtn) {
    replaceBtn.disabled = true;
    replaceBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Uploading...';
  }

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch(`/api/media/${currentItemId}/replace`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
        'CSRF-Token': getCsrfToken()
      },
      body: formData
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.message || 'Upload failed');
    }

    showToast('Tải lên tệp thành công!', 'success');

    // Cập nhật tên node trên cây nếu đổi
    const activeNode = treeInstance?.getActiveNode();
    if (activeNode && result.media?.displayName) {
      activeNode.setTitle(result.media.displayName);
    }

    // Tải lại workspace của item để hiển thị preview ảnh mới
    await loadItemWorkspace(currentItemId, currentViewMode);
  } catch (err) {
    console.error('Error uploading media asset:', err);
    showToast(`Lỗi tải lên: ${err.message}`, 'error');
  } finally {
    if (replaceBtn) {
      replaceBtn.disabled = false;
      replaceBtn.innerHTML = origBtnHtml;
    }
  }
}

async function submitItemForm() {
  const form = document.getElementById('itemEditForm');
  if (!form || !currentItemId) return;

  // Đồng bộ nội dung từ các TinyMCE iframes về thẻ textarea
  if (typeof tinymce !== 'undefined') {
    tinymce.triggerSave();
  }

  const fields = {};
  const expectedUpdatedAt = document.getElementById('formExpectedUpdatedAt')?.value;

  // Thu thập dữ liệu theo từng field-outer-wrapper để tránh xung đột trùng tên giữa các Component (như Title, Subtitle)
  const wrappers = form.querySelectorAll('.field-outer-wrapper[data-field-id]');
  if (wrappers.length > 0) {
    wrappers.forEach((wrapper) => {
      const fieldId = wrapper.getAttribute('data-field-id');
      if (!fieldId) return;

      const radioChecked = wrapper.querySelector('input[type="radio"].item-field-input:checked');
      if (radioChecked) {
        fields[fieldId] = radioChecked.value;
        return;
      }
      const radioAny = wrapper.querySelector('input[type="radio"].item-field-input');
      if (radioAny && !radioChecked) {
        return;
      }

      const checkbox = wrapper.querySelector('input[type="checkbox"].item-field-input');
      if (checkbox) {
        fields[fieldId] = checkbox.checked;
        return;
      }

      const input = wrapper.querySelector('.item-field-input');
      if (input) {
        fields[fieldId] = input.value;
      }
    });
  }

  // Bổ sung các input nếu có name="fields[...]" nằm ngoài wrapper
  const formData = new FormData(form);
  for (const [key, val] of formData.entries()) {
    if (key.startsWith('fields[')) {
      const fieldName = key.slice(7, -1);
      if (fields[fieldName] === undefined) {
        fields[fieldName] = val;
      }
    }
  }

  // Handle checkboxes not checked in FormData
  const checkboxes = form.querySelectorAll('input[type="checkbox"].item-field-input');
  checkboxes.forEach((cb) => {
    const wrapper = cb.closest('[data-field-id]');
    const fieldId = wrapper ? wrapper.getAttribute('data-field-id') : null;
    const nameMatch = cb.name.match(/fields\[(.*?)\]/);
    const key = fieldId || (nameMatch ? nameMatch[1] : null);
    if (key && fields[key] === undefined) {
      fields[key] = cb.checked;
    }
  });

  try {
    const res = await fetch(`/api/items/${currentItemId}/fields`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({
        fields,
        expectedUpdatedAt,
        lang: currentLang,
        version: currentVersion,
      }),
    });

    const result = await res.json();

    if (res.status === 409) {
      // 409 Conflict - Optimistic Lock triggered
      showToast(
        'Conflict: Item was modified by another session. Please reload to review changes.',
        'warning'
      );
      return;
    }

    if (!res.ok || !result.success) {
      showToast(result.message || 'Validation error while saving item.', 'danger');
      return;
    }

    // Success: update updatedAt timestamp and clear dirty flag
    if (result.data) {
      const updatedIso = result.data.updatedAt;
      const expectedEl = document.getElementById('formExpectedUpdatedAt');
      if (expectedEl) expectedEl.value = updatedIso;

      const footerUpdated = document.getElementById('footerUpdatedAt');
      if (footerUpdated) footerUpdated.textContent = new Date(updatedIso).toLocaleString();

      // If title field changed, update tree node title
      const newTitle = result.data.displayName || result.data.name;
      const activeNode = treeInstance?.getActiveNode();
      if (activeNode && newTitle) {
        activeNode.setTitle(newTitle);
      }
    }

    isFormDirty = false;
    updateDirtyState(false);
    showToast('Item saved successfully.', 'success');
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'treecraft:item-saved', itemId: currentItemId, lang: currentLang },
        window.location.origin
      );
    }
  } catch (err) {
    showToast(`Network error: ${err.message}`, 'danger');
  }
}

function updateDirtyState(dirty) {
  const indicator = document.getElementById('dirtyIndicator');
  if (indicator) {
    if (dirty) {
      indicator.classList.remove('d-none');
    } else {
      indicator.classList.add('d-none');
    }
  }
  const navSaveBtn = document.getElementById('btn-nav-save');
  if (navSaveBtn) {
    const canSave = currentDb === 'master' && (navContext ? navContext.canSave : true);
    navSaveBtn.disabled = !dirty || !canSave;
  }
}

function initDirtyTracker() {
  window.addEventListener('beforeunload', (e) => {
    if (isFormDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

// ==========================================
// 5. Folder View Child Navigation
// ==========================================
function attachFolderViewEvents() {
  const tiles = document.querySelectorAll('.folder-child-tile');
  tiles.forEach((tile) => {
    tile.addEventListener('click', () => {
      const childId = tile.getAttribute('data-item-id');
      if (childId) {
        activateNodeById(childId);
      }
    });
  });

  const folderInsertBtn = document.getElementById('folderViewInsertBtn');
  if (folderInsertBtn) {
    folderInsertBtn.addEventListener('click', () => openInsertModal());
  }

  const folderUploadBtn = document.getElementById('folderViewUploadBtn');
  const folderFileInput = document.getElementById('folderViewFileInput');
  if (folderUploadBtn && folderFileInput) {
    folderUploadBtn.addEventListener('click', () => folderFileInput.click());
    folderFileInput.addEventListener('change', async (e) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      await uploadMediaToCurrentFolder(files);
      folderFileInput.value = '';
    });
  }

  // Drag & drop files directly onto folder view container
  const folderWorkspace = document.getElementById('itemWorkspace');
  if (folderWorkspace && folderUploadBtn) {
    folderWorkspace.addEventListener('dragover', (e) => {
      if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        folderWorkspace.classList.add('bg-azure-lt');
      }
    });
    folderWorkspace.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      folderWorkspace.classList.remove('bg-azure-lt');
    });
    folderWorkspace.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      folderWorkspace.classList.remove('bg-azure-lt');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        await uploadMediaToCurrentFolder(e.dataTransfer.files);
      }
    });
  }
}

async function uploadMediaToCurrentFolder(files) {
  if (!files || files.length === 0 || !currentItemId) return;

  const formData = new FormData();
  formData.append('folderId', currentItemId);
  for (let i = 0; i < files.length; i++) {
    formData.append('files', files[i]);
  }

  const toastStatus = document.getElementById('treeStatusText');
  if (toastStatus) toastStatus.textContent = `Uploading ${files.length} file(s)...`;

  try {
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': getCsrfToken()
      },
      body: formData
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error?.message || result.message || 'Upload failed');
    }

    if (toastStatus) toastStatus.textContent = 'Upload completed successfully';

    // Reload tree node children and workspace
    const activeNode = treeInstance?.getNodeByKey(currentItemId);
    if (activeNode && typeof activeNode.load === 'function') {
      activeNode.load(true);
    }

    await loadItemWorkspace(currentItemId, currentViewMode);
  } catch (err) {
    console.error('[ContentEditor] Upload error:', err);
    showToast(`Lỗi upload media: ${err.message}`, 'error');
    if (toastStatus) toastStatus.textContent = 'Upload failed';
  }
}

// ==========================================
// 6. View Mode Switcher (Content / Folder)
// ==========================================
function initWorkspaceEvents() {
  const btnContent = document.getElementById('btnModeContent');
  const btnFolder = document.getElementById('btnModeFolder');

  if (btnContent && btnFolder) {
    btnContent.addEventListener('click', () => {
      if (currentViewMode === 'content') return;
      currentViewMode = 'content';
      btnContent.classList.add('active');
      btnFolder.classList.remove('active');
      if (currentItemId) loadItemWorkspace(currentItemId, 'content');
    });

    btnFolder.addEventListener('click', () => {
      if (currentViewMode === 'folder') return;
      currentViewMode = 'folder';
      btnFolder.classList.add('active');
      btnContent.classList.remove('active');
      if (currentItemId) loadItemWorkspace(currentItemId, 'folder');
    });
  }

  // Breadcrumb item jump link
  document.addEventListener('click', (e) => {
    const link = e.target.closest('.breadcrumb-jump-link');
    if (link) {
      e.preventDefault();
      const targetId = link.getAttribute('data-item-id');
      if (targetId) activateNodeById(targetId);
    }
  });

  // Quick Info link navigation (Template link, Created from source item, etc.)
  document.addEventListener('click', (e) => {
    const link = e.target.closest('.sc-quick-info-link[data-template-id], .sc-quick-info-link[data-source-id]');
    if (link) {
      e.preventDefault();
      const targetId = link.getAttribute('data-template-id') || link.getAttribute('data-source-id');
      if (targetId) {
        navigateToItem(targetId, true);
      }
    }
  });

  // Tree Reload & Collapse All
  const btnReload = document.getElementById('btnReloadTree');
  if (btnReload) {
    btnReload.addEventListener('click', () => {
      if (treeInstance) treeInstance.reload();
    });
  }

  const btnCollapseAll = document.getElementById('btnCollapseAllTree');
  if (btnCollapseAll) {
    btnCollapseAll.addEventListener('click', () => {
      if (treeInstance) {
        treeInstance.getRootNode().visit((node) => {
          node.setExpanded(false);
        });
      }
    });
  }
}

// ==========================================
// 7. Modals: Insert, Rename, Duplicate, Delete, Move, Sort
// ==========================================
async function openInsertModal() {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) {
    showToast('Please select a parent item in the tree first.', 'warning');
    return;
  }

  const modalEl = document.getElementById('insertItemModal');
  if (!modalEl || !window.bootstrap) return;

  // Set parent information in modal
  document.getElementById('modalParentItemId').value = activeNode.key;
  document.getElementById('modalParentItemPath').textContent =
    (activeNode.data && activeNode.data.path) || activeNode.title;

  document.getElementById('modalItemName').value = '';
  document.getElementById('modalItemDisplayName').value = '';
  document.getElementById('modalSelectedTemplateId').value = '';

  const container = document.getElementById('modalInsertOptionsContainer');
  container.innerHTML = `
    <div class="text-center py-3 text-muted">
      <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
      <span class="ms-2">Loading allowed templates...</span>
    </div>
  `;

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();

  // Fetch allowed insert options
  try {
    const res = await fetch(`/admin/content-editor/item/${activeNode.key}/insert-options`);
    const result = await res.json();

    if (!result.success || !result.data || result.data.length === 0) {
      const activePath = (activeNode.data && activeNode.data.path ? activeNode.data.path : '').toLowerCase();
      const isContentBranch = activePath === '/root/content' || activePath.startsWith('/root/content/') ||
                              activePath === '/root/content' || activePath.startsWith('/root/content/');
      const emptyMsg = isContentBranch
        ? 'Chưa có template trong Project/Pages hoặc Common.'
        : 'No templates available.';
      container.innerHTML = `<div class="p-3 text-muted text-center">${emptyMsg}</div>`;
      return;
    }

    container.innerHTML = result.data
      .map(
        (tpl, idx) => `
        <label class="list-group-item list-group-item-action d-flex align-items-center gap-2 cursor-pointer ${idx === 0 ? 'active' : ''}">
          <input type="radio" name="templateRadio" class="form-check-input me-1 template-radio-option" value="${tpl._id}" ${idx === 0 ? 'checked' : ''} />
          <div class="flex-shrink-0 d-flex align-items-center">
            ${window.CMS_ICONS ? window.CMS_ICONS.renderIconHtml(tpl.icon, 26, '', tpl.displayName || tpl.name, tpl.iconColor || '') : `<i class="${tpl.icon || 'ti ti-file-text'} fs-2" style="${tpl.iconColor ? `color:${tpl.iconColor};` : ''}"></i>`}
          </div>
          <div>
            <div class="fw-bold">${tpl.displayName || tpl.name}</div>
            <div class="small opacity-75">${tpl.description || ''}</div>
          </div>
        </label>
      `
      )
      .join('');

    const tplMap = new Map();
    result.data.forEach((t) => tplMap.set(t._id.toString(), t));

    function updateDefaultNameForTemplate(tpl) {
      if (!tpl) return;
      const activePath = (activeNode.data && activeNode.data.path ? activeNode.data.path : '').toLowerCase();
      const isCompBranch = activePath === '/root/templates/feature/components' || activePath.startsWith('/root/templates/feature/components/') ||
                           activePath === '/root/templates/feature/components' || activePath.startsWith('/root/templates/feature/components/');
      const isPageBranch = activePath === '/root/templates/project/pages' || activePath.startsWith('/root/templates/project/pages/') ||
                           activePath === '/root/templates/project/pages' || activePath.startsWith('/root/templates/project/pages/');

      if (tpl.name === 'Standard Template' || tpl.name === 'Sample Component') {
        const base = isCompBranch ? 'New Component' : (isPageBranch ? 'New Page Template' : 'New Template');
        const existingNames = new Set(
          (activeNode.children || []).map((c) => (c.data?.name || c.title || '').trim().toLowerCase())
        );
        let candidate = base;
        let counter = 1;
        while (existingNames.has(candidate.toLowerCase())) {
          candidate = `${base} ${counter}`;
          counter++;
        }
        document.getElementById('modalItemName').value = candidate;
        document.getElementById('modalItemDisplayName').value = candidate;
      } else if (tpl.name === 'Template Folder' || tpl.displayName === 'Folder') {
        const base = 'New Folder';
        const existingNames = new Set(
          (activeNode.children || []).map((c) => (c.data?.name || c.title || '').trim().toLowerCase())
        );
        let candidate = base;
        let counter = 1;
        while (existingNames.has(candidate.toLowerCase())) {
          candidate = `${base} ${counter}`;
          counter++;
        }
        document.getElementById('modalItemName').value = candidate;
        document.getElementById('modalItemDisplayName').value = candidate;
      }
    }

    function syncInsertIconPickerVisibility(tpl) {
      const iconSection = document.getElementById('insertTemplateIconSection');
      const modalDialog = document.getElementById('insertItemModalDialog');
      if (!iconSection) return;

      const isTemplateCreation = Boolean(
        tpl && (tpl.name === 'Standard Template' || tpl.name === 'Sample Component' || tpl.name === 'Template')
      );

      iconSection.classList.toggle('d-none', !isTemplateCreation);
      if (modalDialog) {
        modalDialog.classList.toggle('modal-lg', isTemplateCreation);
      }
      if (isTemplateCreation && window.InsertTemplateIconPicker) {
        window.InsertTemplateIconPicker.resetForNew();
      }
    }

    // Pre-select first
    if (result.data[0]) {
      document.getElementById('modalSelectedTemplateId').value = result.data[0]._id;
      updateDefaultNameForTemplate(result.data[0]);
      syncInsertIconPickerVisibility(result.data[0]);
    } else {
      syncInsertIconPickerVisibility(null);
    }

    // Radio change handlers
    const radios = container.querySelectorAll('.template-radio-option');
    radios.forEach((r) => {
      r.addEventListener('change', () => {
        radios.forEach((rb) => rb.closest('.list-group-item').classList.remove('active'));
        r.closest('.list-group-item').classList.add('active');
        document.getElementById('modalSelectedTemplateId').value = r.value;
        const selectedTpl = tplMap.get(r.value);
        if (selectedTpl) {
          updateDefaultNameForTemplate(selectedTpl);
          syncInsertIconPickerVisibility(selectedTpl);
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="p-3 text-danger">Error loading templates: ${err.message}</div>`;
  }
}

// Handle Insert Form Submission
const insertForm = document.getElementById('insertItemForm');
if (insertForm) {
  insertForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const parentId = document.getElementById('modalParentItemId').value;
    const templateId = document.getElementById('modalSelectedTemplateId').value;
    const name = document.getElementById('modalItemName').value;
    const displayName = document.getElementById('modalItemDisplayName').value;

    if (!templateId) {
      showToast('Vui lòng chọn một Template.', 'warning');
      return;
    }

    const iconSection = document.getElementById('insertTemplateIconSection');
    const isIconVisible = iconSection && !iconSection.classList.contains('d-none');
    const insertPayload = { parentId, templateId, name, displayName };
    if (isIconVisible) {
      insertPayload.icon = document.getElementById('insertModalIcon')?.value || '';
      insertPayload.iconColor = document.getElementById('insertModalIconColor')?.value || '';
    }

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify(insertPayload),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể tạo mục mới.', 'error');
        return;
      }

      // Close modal
      const modalEl = document.getElementById('insertItemModal');
      const modalInstance = window.bootstrap.Modal.getInstance(modalEl);
      if (modalInstance) modalInstance.hide();

      showToast(result.message, 'success');

      // Append node to tree and activate
      const parentNode = treeInstance.getNodeByKey(parentId);
      if (parentNode) {
        parentNode.setExpanded(true).done(() => {
          parentNode.addChildren(result.node);
          const newNode = treeInstance.getNodeByKey(result.node.key);
          if (newNode) newNode.setActive(true);
        });
      }
    } catch (err) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    }
  });
}

function openRenameModal() {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) return;

  const modalEl = document.getElementById('renameItemModal');
  if (!modalEl || !window.bootstrap) return;

  document.getElementById('renameItemId').value = activeNode.key;
  document.getElementById('renameInputName').value = activeNode.data?.name || activeNode.title;
  document.getElementById('renameInputDisplayName').value =
    activeNode.data?.displayName || activeNode.title;

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();
}

const renameForm = document.getElementById('renameItemForm');
if (renameForm) {
  renameForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('renameItemId').value;
    const name = document.getElementById('renameInputName').value;
    const displayName = document.getElementById('renameInputDisplayName').value;

    try {
      const res = await fetch(`/api/items/${id}/rename`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ name, displayName }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể đổi tên mục.', 'error');
        return;
      }

      const modalEl = document.getElementById('renameItemModal');
      const modalInstance = window.bootstrap.Modal.getInstance(modalEl);
      if (modalInstance) modalInstance.hide();

      showToast('Item renamed successfully.', 'success');

      // Update tree node
      const node = treeInstance.getNodeByKey(id);
      if (node && result.data) {
        node.setTitle(result.data.displayName || result.data.name);
        node.data.name = result.data.name;
        node.data.displayName = result.data.displayName;
        node.data.path = result.data.path;
      }

      // Reload form
      loadItemWorkspace(id, currentViewMode);
    } catch (err) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    }
  });
}

async function handleDuplicateItem() {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) return;

  if (!(await window.tcConfirm({
    title: 'Nhân bản mục',
    message: `Nhân bản mục "${activeNode.title}"?`,
    variant: 'info',
    confirmText: 'Nhân bản',
  }))) return;

  try {
    const res = await fetch(`/api/items/${activeNode.key}/duplicate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ withSubitems: true }),
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      showToast(result.message || 'Failed to duplicate item.', 'danger');
      return;
    }

    showToast(result.message, 'success');

    // Reload parent node in tree
    if (activeNode.parent) {
      activeNode.parent.load(true).done(() => {
        activateNodeById(result.node.key);
      });
    }
  } catch (err) {
    showToast(`Network error: ${err.message}`, 'danger');
  }
}

function isNodeDescendant(node, potentialAncestor) {
  let curr = node.parent;
  while (curr) {
    if (curr.key === potentialAncestor.key) return true;
    curr = curr.parent;
  }
  return false;
}

function openMoveModal() {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) return;

  const modalEl = document.getElementById('moveItemModal');
  if (!modalEl || !window.bootstrap) return;

  document.getElementById('moveItemId').value = activeNode.key;
  document.getElementById('moveItemCurrentPath').textContent =
    activeNode.data?.path || activeNode.title;
  document.getElementById('moveTargetParentId').value = '';

  const picker = document.getElementById('movePickerTree');
  if (picker && treeInstance) {
    let optionsHtml = '<div class="list-group list-group-flush">';
    treeInstance.getRootNode().visit((node) => {
      const isSelf = node.key === activeNode.key;
      const isDescendant = isNodeDescendant(node, activeNode);
      if (!isSelf && !isDescendant) {
        optionsHtml += `
          <label class="list-group-item list-group-item-action d-flex align-items-center gap-2 cursor-pointer py-1">
            <input type="radio" name="moveTargetRadio" value="${node.key}" class="form-check-input me-1 move-target-radio" />
            <div class="flex-shrink-0 d-flex align-items-center">
              ${window.CMS_ICONS ? window.CMS_ICONS.renderIconHtml(node.data?.iconKey || node.icon, 20) : `<i class="${node.data?.icon || 'ti ti-folder'} fs-3 text-muted"></i>`}
            </div>
            <div>
              <div class="fw-semibold small">${node.title}</div>
              <div class="font-monospace text-muted" style="font-size: 0.65rem;">${node.data?.path || ''}</div>
            </div>
          </label>
        `;
      }
    });
    optionsHtml += '</div>';
    picker.innerHTML = optionsHtml;

    picker.querySelectorAll('.move-target-radio').forEach((rb) => {
      rb.addEventListener('change', () => {
        picker.querySelectorAll('.list-group-item').forEach((item) => item.classList.remove('active'));
        rb.closest('.list-group-item').classList.add('active');
        document.getElementById('moveTargetParentId').value = rb.value;
      });
    });
  }

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();
}

const moveForm = document.getElementById('moveItemForm');
if (moveForm) {
  moveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('moveItemId').value;
    const targetParentId = document.getElementById('moveTargetParentId').value;

    if (!targetParentId) {
      showToast('Vui lòng chọn mục cha đích.', 'warning');
      return;
    }

    try {
      const res = await fetch(`/api/items/${id}/move`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ targetParentId }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast(result.message || 'Không thể di chuyển mục.', 'error');
        return;
      }

      const modalEl = document.getElementById('moveItemModal');
      const modalInstance = window.bootstrap.Modal.getInstance(modalEl);
      if (modalInstance) modalInstance.hide();

      showToast('Item moved successfully.', 'success');

      // Reload tree
      if (treeInstance) {
        treeInstance.reload().done(() => {
          activateNodeById(id);
        });
      }
    } catch (err) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    }
  });
}

function openDeleteModal() {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) return;

  const modalEl = document.getElementById('deleteItemModal');
  if (!modalEl || !window.bootstrap) return;

  document.getElementById('deleteItemId').value = activeNode.key;
  document.getElementById('deleteModalItemPath').textContent =
    activeNode.data?.path || activeNode.title;

  const modal = new window.bootstrap.Modal(modalEl);
  modal.show();
}

const btnConfirmDelete = document.getElementById('btnConfirmDelete');
if (btnConfirmDelete) {
  btnConfirmDelete.addEventListener('click', async () => {
    const id = document.getElementById('deleteItemId').value;
    if (!id) return;

    try {
      const res = await fetch(`/api/items/${id}`, {
        method: 'DELETE',
        headers: {
          'X-CSRF-Token': getCsrfToken(),
        },
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        if (result.requiresConfirmation) {
          if (await window.tcConfirm({
            title: 'Xác nhận đưa vào Thùng rác',
            message: `${result.message}\n\nBạn có chắc chắn vẫn muốn đưa vào Thùng rác?`,
            variant: 'danger',
            confirmText: 'Vẫn đưa vào Thùng rác',
          })) {
            const retryRes = await fetch(`/api/items/${id}`, {
              method: 'DELETE',
              headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': getCsrfToken(),
              },
              body: JSON.stringify({ confirmWarnings: true }),
            });
            const retryResult = await retryRes.json();
            if (retryRes.ok && retryResult.success) {
              const modalEl = document.getElementById('deleteItemModal');
              const modalInstance = window.bootstrap.Modal.getInstance(modalEl);
              if (modalInstance) modalInstance.hide();
              showToast('Item đã được đưa vào Thùng rác thành công.', 'success');
              const node = treeInstance.getNodeByKey(id);
              if (node) {
                const parent = node.parent;
                node.remove();
                if (parent) parent.setActive(true);
              }
              return;
            }
            showToast(retryResult.message || 'Xoá thất bại.', 'danger');
            return;
          }
          return;
        }
        showToast(result.message || 'Failed to delete item.', 'danger');
        return;
      }

      const modalEl = document.getElementById('deleteItemModal');
      const modalInstance = window.bootstrap.Modal.getInstance(modalEl);
      if (modalInstance) modalInstance.hide();

      showToast('Item deleted successfully.', 'success');

      // Remove from tree and activate parent
      const node = treeInstance.getNodeByKey(id);
      if (node) {
        const parent = node.parent;
        node.remove();
        if (parent) parent.setActive(true);
      }
    } catch (err) {
      showToast(`Network error: ${err.message}`, 'danger');
    }
  });
}

async function handleSortItem(direction) {
  const activeNode = treeInstance?.getActiveNode();
  if (!activeNode) return;

  try {
    const res = await fetch(`/api/items/${activeNode.key}/sort`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ direction }),
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      showToast(result.message || 'Failed to sort item.', 'danger');
      return;
    }

    showToast(result.message, 'success');

    // Reload parent node children to reflect new order
    if (activeNode.parent) {
      const currentKey = activeNode.key;
      activeNode.parent.load(true).done(() => {
        activateNodeById(currentKey);
      });
    }
  } catch (err) {
    showToast(`Network error: ${err.message}`, 'danger');
  }
}

// ==========================================
// 8. Tree Search & Instant Filter
// ==========================================
function initTreeSearch() {
  const searchInput = document.getElementById('treeSearchInput');
  const clearBtn = document.getElementById('clearTreeSearch');
  const resultsDropdown = document.getElementById('treeSearchResults');

  if (!searchInput) return;

  let debounceTimer = null;

  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    if (clearBtn) {
      if (query) clearBtn.classList.remove('d-none');
      else clearBtn.classList.add('d-none');
    }

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      if (!query) {
        if (treeInstance) treeInstance.clearFilter();
        if (resultsDropdown) resultsDropdown.classList.add('d-none');
        return;
      }

      // Filter in loaded tree nodes
      if (treeInstance) {
        treeInstance.filterNodes(query);
      }

      // Search backend API
      try {
        const res = await fetch(`/api/items/search?q=${encodeURIComponent(query)}&db=${encodeURIComponent(currentDb)}`);
        const result = await res.json();

        if (resultsDropdown && result.success && result.data.length > 0) {
          resultsDropdown.innerHTML = result.data
            .map(
              (item) => `
              <a href="#" class="list-group-item list-group-item-action py-1 px-2 search-result-item d-flex align-items-center gap-2" data-item-id="${item._id}">
                <div class="flex-shrink-0 d-flex align-items-center">
                  ${window.CMS_ICONS ? window.CMS_ICONS.renderIconHtml(item.iconKey || item.icon, 18) : ''}
                </div>
                <div class="flex-fill overflow-hidden">
                  <div class="fw-semibold text-truncate small">${item.displayName || item.name}</div>
                  <div class="text-muted font-monospace text-truncate" style="font-size: 0.65rem;">${item.path}</div>
                </div>
              </a>
            `
            )
            .join('');
          resultsDropdown.classList.remove('d-none');

          resultsDropdown.querySelectorAll('.search-result-item').forEach((itemLink) => {
            itemLink.addEventListener('click', (ev) => {
              ev.preventDefault();
              const targetId = itemLink.getAttribute('data-item-id');
              resultsDropdown.classList.add('d-none');
              activateNodeById(targetId);
            });
          });
        }
      } catch (err) {
        console.error('Search error:', err);
      }
    }, 250);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.classList.add('d-none');
      if (treeInstance) treeInstance.clearFilter();
      if (resultsDropdown) resultsDropdown.classList.add('d-none');
    });
  }
}

// ==========================================
// 9. Toast Notification Helper
// ==========================================
function showToast(message, type = 'info') {
  const container = document.getElementById('adminToastContainer');
  if (!container) {
    console.log(`[Toast ${type}]: ${message}`);
    return;
  }

  const toastEl = document.createElement('div');
  toastEl.className = `toast align-items-center text-bg-${type} border-0 show shadow-sm mb-2`;
  toastEl.setAttribute('role', 'alert');
  toastEl.setAttribute('aria-live', 'assertive');
  toastEl.setAttribute('aria-atomic', 'true');
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body small fw-medium">
        ${message}
      </div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
  `;

  container.appendChild(toastEl);
  setTimeout(() => {
    toastEl.classList.remove('show');
    toastEl.addEventListener('transitionend', () => toastEl.remove());
  }, 4000);
}

// ==========================================
// 10. GĐ 4: Version & Language Operations
// ==========================================

/**
 * Show system modal asking user how to handle unsaved changes
 */
function showDirtyConfirmModal(onProceed) {
  const modalEl = document.getElementById('dirtyConfirmModal');
  if (!modalEl || typeof bootstrap === 'undefined') {
    window.tcConfirm({
      title: 'Có thay đổi chưa lưu',
      message: 'Bạn có thay đổi chưa lưu. Tiếp tục chuyển mà không lưu?',
      variant: 'warning',
      confirmText: 'Tiếp tục không lưu',
      cancelText: 'Ở lại',
    }).then((ok) => {
      if (ok) onProceed();
    });
    return;
  }

  const bsModal = new bootstrap.Modal(modalEl);

  const btnDiscard = document.getElementById('btnDirtyDiscard');
  const btnSave = document.getElementById('btnDirtySaveAndContinue');

  const cleanListeners = () => {
    if (btnDiscard) btnDiscard.replaceWith(btnDiscard.cloneNode(true));
    if (btnSave) btnSave.replaceWith(btnSave.cloneNode(true));
  };

  cleanListeners();

  const freshBtnDiscard = document.getElementById('btnDirtyDiscard');
  const freshBtnSave = document.getElementById('btnDirtySaveAndContinue');

  freshBtnDiscard.addEventListener('click', () => {
    bsModal.hide();
    isFormDirty = false;
    updateDirtyState(false);
    onProceed();
  });

  freshBtnSave.addEventListener('click', async () => {
    freshBtnSave.disabled = true;
    try {
      await submitItemForm();
      bsModal.hide();
      onProceed();
    } catch (err) {
      showToast('Lỗi khi lưu: ' + err.message, 'danger');
    } finally {
      freshBtnSave.disabled = false;
    }
  });

  bsModal.show();
}

/**
 * Open Modal to Add a new Version
 */
async function openAddVersionModal() {
  if (!currentItemId) return;
  const modalEl = document.getElementById('addVersionModal');
  if (!modalEl || typeof bootstrap === 'undefined') return;

  const langInput = document.getElementById('addVersionLang');
  if (langInput) langInput.value = currentLang;

  const copySelect = document.getElementById('addVersionCopyFrom');
  if (copySelect) {
    copySelect.innerHTML = '<option value="">Đang tải danh sách version...</option>';
    try {
      const res = await fetch(`/api/items/${currentItemId}/versions?lang=${encodeURIComponent(currentLang)}`);
      const result = await res.json();
      if (result.success && Array.isArray(result.data) && result.data.length > 0) {
        copySelect.innerHTML = `
          <option value="">(Mặc định: Sao chép từ version mới nhất v${result.data[0].version})</option>
          <option value="empty">(Bản trống - Không sao chép trường nào)</option>
          ${result.data.map((v) => `<option value="${v.version}">Version ${v.version} (${v.note || 'Không có ghi chú'})</option>`).join('')}
        `;
      } else {
        copySelect.innerHTML = '<option value="empty">(Tạo phiên bản trống)</option>';
      }
    } catch (err) {
      copySelect.innerHTML = '<option value="">(Mặc định)</option>';
    }
  }

  const form = document.getElementById('addVersionForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSubmitAddVersion');
      if (btn) btn.disabled = true;

      const copyVal = copySelect ? copySelect.value : null;
      const noteVal = document.getElementById('addVersionNote')?.value || '';

      try {
        const res = await fetch(`/api/items/${currentItemId}/versions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({
            lang: currentLang,
            copyFromVersion: copyVal || null,
            note: noteVal,
          }),
        });

        const result = await res.json();
        if (!res.ok || !result.success) {
          throw new Error(result.message || 'Không thể tạo phiên bản mới.');
        }

        const bsModal = bootstrap.Modal.getInstance(modalEl);
        if (bsModal) bsModal.hide();

        showToast(result.message, 'success');
        // Load newly created version
        await loadItemWorkspace(currentItemId, currentViewMode, currentLang, result.data.version);
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        if (btn) btn.disabled = false;
      }
    };
  }

  const bsModal = new bootstrap.Modal(modalEl);
  bsModal.show();
}

/**
 * Open Modal to Add a new Language translation
 */
async function openAddLanguageModal(preselectedLang = null) {
  if (!currentItemId) return;
  const modalEl = document.getElementById('addLanguageModal');
  if (!modalEl || typeof bootstrap === 'undefined') return;

  const langSelect = document.getElementById('addLanguageSelect');
  if (langSelect) {
    langSelect.innerHTML = '<option value="">Đang tải danh sách ngôn ngữ...</option>';
    try {
      const [allLangsRes, itemLangsRes] = await Promise.all([
        fetch('/api/languages'),
        fetch(`/api/items/${currentItemId}/languages`),
      ]);

      const allLangs = (await allLangsRes.json()).data || [];
      const itemLangs = (await itemLangsRes.json()).data || [];
      const itemLangSet = new Set(itemLangs.filter((l) => l.hasContent).map((l) => l.code.toLowerCase()));

      const available = allLangs.filter((l) => !itemLangSet.has(l.code.toLowerCase()));

      if (available.length === 0) {
        langSelect.innerHTML = '<option value="">Item đã có đầy đủ tất cả các ngôn ngữ!</option>';
      } else {
        langSelect.innerHTML = available
          .map((l) => `<option value="${l.code}" ${preselectedLang && preselectedLang.toLowerCase() === l.code ? 'selected' : ''}>${l.name} (${l.code})</option>`)
          .join('');
      }

      // Populate copyFrom options
      const copySelect = document.getElementById('addLanguageCopyFrom');
      if (copySelect) {
        const sourceOptions = itemLangs.filter((l) => l.hasContent);
        copySelect.innerHTML = `
          <option value="">(Không sao chép - Tạo bản dịch trống)</option>
          ${sourceOptions.map((l) => `<option value="${l.code}" ${l.code === currentLang ? 'selected' : ''}>${l.name} (${l.code})</option>`).join('')}
        `;
      }
    } catch (err) {
      langSelect.innerHTML = '<option value="vi">Vietnamese (vi)</option>';
    }
  }

  const form = document.getElementById('addLanguageForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSubmitAddLanguage');
      if (btn) btn.disabled = true;

      const chosenLang = langSelect ? langSelect.value : '';
      const copyFromLang = document.getElementById('addLanguageCopyFrom')?.value || null;
      const note = document.getElementById('addLanguageNote')?.value || '';

      if (!chosenLang) {
        showToast('Vui lòng chọn một ngôn ngữ.', 'warning');
        if (btn) btn.disabled = false;
        return;
      }

      try {
        const res = await fetch(`/api/items/${currentItemId}/languages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({
            lang: chosenLang,
            copyFromLang,
            note,
          }),
        });

        const result = await res.json();
        if (!res.ok || !result.success) {
          throw new Error(result.message || 'Không thể thêm ngôn ngữ mới.');
        }

        const bsModal = bootstrap.Modal.getInstance(modalEl);
        if (bsModal) bsModal.hide();

        showToast(result.message, 'success');
        // Switch to the newly added language
        await loadItemWorkspace(currentItemId, currentViewMode, chosenLang, 1);
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        if (btn) btn.disabled = false;
      }
    };
  }

  const bsModal = new bootstrap.Modal(modalEl);
  bsModal.show();
}

/**
 * Open Modal to View Version History
 */
async function openVersionHistoryModal() {
  if (!currentItemId) return;

  try {
    const res = await fetch(`/admin/content-editor/item/${currentItemId}/versions?lang=${encodeURIComponent(currentLang)}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) throw new Error('Không thể tải lịch sử phiên bản.');

    const html = await res.text();
    const dynamicContainer = document.getElementById('dynamicModalsContainer');
    if (dynamicContainer) dynamicContainer.innerHTML = html;

    const modalEl = document.getElementById('versionHistoryModal');
    if (!modalEl || typeof bootstrap === 'undefined') return;

    const bsModal = new bootstrap.Modal(modalEl);

    // Attach actions inside history table
    modalEl.querySelectorAll('.btn-action-view-version').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ver = parseInt(btn.getAttribute('data-version'), 10);
        bsModal.hide();
        loadItemWorkspace(currentItemId, currentViewMode, currentLang, ver);
      });
    });

    modalEl.querySelectorAll('.btn-action-restore-version').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ver = parseInt(btn.getAttribute('data-version'), 10);
        if (!(await window.tcConfirm({
          title: `Khôi phục Version ${ver}`,
          message: `Khôi phục nội dung từ Version ${ver}? Thao tác này sẽ tạo một Version mới chứa nội dung của Version ${ver}.`,
          variant: 'warning',
          confirmText: 'Khôi phục',
        }))) {
          return;
        }

        try {
          const restoreRes = await fetch(`/api/items/${currentItemId}/versions/${currentLang}/${ver}/restore`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
          });
          const result = await restoreRes.json();
          if (!restoreRes.ok || !result.success) throw new Error(result.message || 'Lỗi khi khôi phục.');

          bsModal.hide();
          showToast(result.message, 'success');
          await loadItemWorkspace(currentItemId, currentViewMode, currentLang, result.data.version);
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });

    modalEl.querySelectorAll('.btn-action-delete-version').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ver = parseInt(btn.getAttribute('data-version'), 10);
        openDeleteVersionModal(ver);
        bsModal.hide();
      });
    });

    const btnAddFromHist = document.getElementById('btnModalAddVersionFromHistory');
    if (btnAddFromHist) {
      btnAddFromHist.addEventListener('click', () => {
        bsModal.hide();
        openAddVersionModal();
      });
    }

    const btnCompareFromHist = document.getElementById('btnModalCompareFromHistory');
    if (btnCompareFromHist) {
      btnCompareFromHist.addEventListener('click', () => {
        bsModal.hide();
        openCompareVersionsModal();
      });
    }

    bsModal.show();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

/**
 * Open Modal to Compare two Versions
 */
async function openCompareVersionsModal(v1 = null, v2 = null) {
  if (!currentItemId) return;

  try {
    let url = `/admin/content-editor/item/${currentItemId}/compare?lang=${encodeURIComponent(currentLang)}`;
    if (v1 && v2) url += `&v1=${v1}&v2=${v2}`;

    const res = await fetch(url, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) throw new Error('Không thể tải màn hình so sánh.');

    const html = await res.text();
    const dynamicContainer = document.getElementById('dynamicModalsContainer');
    if (dynamicContainer) dynamicContainer.innerHTML = html;

    const modalEl = document.getElementById('compareVersionsModal');
    if (!modalEl || typeof bootstrap === 'undefined') return;

    const bsModal = new bootstrap.Modal(modalEl);

    const btnRefresh = document.getElementById('btnRefreshCompare');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => {
        const selV1 = document.getElementById('compareSelectV1')?.value;
        const selV2 = document.getElementById('compareSelectV2')?.value;
        bsModal.hide();
        openCompareVersionsModal(selV1, selV2);
      });
    }

    bsModal.show();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

/**
 * Open Modal to Delete a Version
 */
function openDeleteVersionModal(targetVersion = null) {
  if (!currentItemId) return;
  const verToDelete = targetVersion || currentVersion;

  const modalEl = document.getElementById('deleteVersionModal');
  if (!modalEl || typeof bootstrap === 'undefined') return;

  const titleEl = document.getElementById('deleteVersionTitle');
  if (titleEl) titleEl.textContent = `Version ${verToDelete}`;

  const langEl = document.getElementById('deleteVersionLang');
  if (langEl) langEl.textContent = currentLang.toUpperCase();

  const btnConfirm = document.getElementById('btnConfirmDeleteVersion');
  if (btnConfirm) {
    btnConfirm.onclick = async () => {
      btnConfirm.disabled = true;
      try {
        const res = await fetch(`/api/items/${currentItemId}/versions/${currentLang}/${verToDelete}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
        });

        const result = await res.json();
        if (!res.ok || !result.success) {
          throw new Error(result.message || 'Không thể xóa phiên bản.');
        }

        const bsModal = bootstrap.Modal.getInstance(modalEl);
        if (bsModal) bsModal.hide();

        showToast(result.message, 'success');
        // Switch to fallback version
        await loadItemWorkspace(currentItemId, currentViewMode, currentLang, result.data.fallbackVersion);
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        btnConfirm.disabled = false;
      }
    };
  }

  const bsModal = new bootstrap.Modal(modalEl);
  bsModal.show();
}

// ==========================================
// 8. Workflow & Publishing Modals (GĐ 8)
// ==========================================
async function openWorkflowExecuteModal(explicitItemId = null) {
  const targetItemId = explicitItemId
    || currentItemId
    || document.getElementById('formItemId')?.value
    || document.getElementById('itemEditForm')?.getAttribute('data-item-id')
    || window.__INITIAL_ITEM_ID__;

  if (!targetItemId) {
    showToast('Vui lòng chọn một item trước khi thao tác workflow.', 'warning');
    return;
  }
  currentItemId = targetItemId;

  const modalEl = document.getElementById('ceWorkflowExecuteModal');
  if (!modalEl) {
    console.error('Modal #ceWorkflowExecuteModal not found in DOM');
    showToast('Không tìm thấy cửa sổ modal quy trình duyệt (#ceWorkflowExecuteModal).', 'danger');
    return;
  }

  const headerDisplayName = document.getElementById('headerDisplayName');
  const itemNameEl = document.getElementById('ceWfItemName');
  if (itemNameEl) itemNameEl.textContent = headerDisplayName ? headerDisplayName.textContent.trim() : currentItemId;

  const stateEl = document.getElementById('ceWfCurrentState');
  const container = document.getElementById('ceWfCommandsContainer');
  const noCmdMsg = document.getElementById('ceWfNoCommandsMsg');
  const commentInput = document.getElementById('ceWfCommentInput');
  const commentError = document.getElementById('ceWfCommentError');

  if (commentInput) commentInput.value = '';
  if (commentError) commentError.classList.add('d-none');
  if (container) container.innerHTML = '<div class="text-xs text-slate-400 py-2"><span class="spinner-border spinner-border-sm me-1"></span> Đang tải lệnh duyệt...</div>';

  const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalEl)
    || (typeof bootstrap !== 'undefined' && bootstrap.Modal ? bootstrap.Modal.getOrCreateInstance(modalEl) : null)
    || (window.bootstrap ? new window.bootstrap.Modal(modalEl) : null);

  if (!modal) {
    console.error('Bootstrap Modal instance could not be created');
    showToast('Không thể mở cửa sổ modal phê duyệt.', 'danger');
    return;
  }

  modal.show();

  try {
    const resp = await fetch(`/api/items/${currentItemId}/workflow?lang=${currentLang}&version=${currentVersion}`);
    const res = await resp.json();

    if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải thông tin quy trình duyệt.');

    const { stateInfo, commands } = res.data;
    if (stateEl) {
      stateEl.textContent = stateInfo?.state?.displayName || stateInfo?.state?.name || 'Không dùng Workflow';
    }

    if (!commands || commands.length === 0) {
      if (container) container.innerHTML = '';
      if (noCmdMsg) noCmdMsg.classList.remove('d-none');
      const submitBtn = document.getElementById('btnCeWfSubmit');
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    if (noCmdMsg) noCmdMsg.classList.add('d-none');
    const submitBtn = document.getElementById('btnCeWfSubmit');
    if (submitBtn) submitBtn.disabled = false;

    let html = '';
    commands.forEach((cmd, idx) => {
      html += `
        <label class="flex items-center gap-2.5 p-2 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
          <input type="radio" name="ceWfCommandRadio" value="${cmd.name}" data-require-comment="${Boolean(cmd.requireComment)}" ${idx === 0 ? 'checked' : ''} class="form-check-input mt-0" />
          <i class="${cmd.icon || 'ti ti-player-play'} text-indigo-600"></i>
          <span class="font-medium text-slate-800">${cmd.displayName || cmd.name}</span>
          ${cmd.requireComment ? '<span class="text-rose-500 font-bold" title="Bắt buộc nhập nhận xét">*</span>' : ''}
        </label>
      `;
    });
    if (container) container.innerHTML = html;

    const radios = container.querySelectorAll('input[name="ceWfCommandRadio"]');
    const updateStar = () => {
      const selected = container.querySelector('input[name="ceWfCommandRadio"]:checked');
      const req = selected && selected.getAttribute('data-require-comment') === 'true';
      const star = document.getElementById('ceWfCommentStar');
      if (star) {
        if (req) star.classList.remove('d-none');
        else star.classList.add('d-none');
      }
    };
    radios.forEach((r) => r.addEventListener('change', updateStar));
    updateStar();
  } catch (err) {
    if (container) container.innerHTML = `<div class="text-rose-500 text-xs py-2">${err.message}</div>`;
  }
}

async function submitCeWorkflowCommand() {
  const container = document.getElementById('ceWfCommandsContainer');
  const selected = container ? container.querySelector('input[name="ceWfCommandRadio"]:checked') : null;
  if (!selected) {
    showToast('Vui lòng chọn một lệnh duyệt.', 'warning');
    return;
  }

  const command = selected.value;
  const requireComment = selected.getAttribute('data-require-comment') === 'true';
  const comment = (document.getElementById('ceWfCommentInput')?.value || '').trim();
  const commentError = document.getElementById('ceWfCommentError');

  if (requireComment && !comment) {
    if (commentError) commentError.classList.remove('d-none');
    return;
  }
  if (commentError) commentError.classList.add('d-none');

  const btn = document.getElementById('btnCeWfSubmit');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Đang xử lý...';
  }

  try {
    const expectedUpdatedAt = document.getElementById('formExpectedUpdatedAt')?.value || null;
    const resp = await fetch(`/api/items/${currentItemId}/workflow/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({
        lang: currentLang,
        version: currentVersion,
        command,
        comment,
        expectedUpdatedAt,
      }),
    });

    const res = await resp.json();
    if (!resp.ok || !res.success) {
      throw new Error(res.message || 'Lỗi khi thực thi lệnh workflow.');
    }

    const modalEl = document.getElementById('ceWorkflowExecuteModal');
    const modal = window.bootstrap?.Modal?.getInstance(modalEl)
      || window.bootstrap?.Modal?.getOrCreateInstance(modalEl)
      || (typeof bootstrap !== 'undefined' ? bootstrap.Modal.getInstance(modalEl) : null);
    if (modal) modal.hide();

    showToast(`Đã chuyển trạng thái sang "${res.data.toStateDisplayName || res.data.toState}" thành công!`, 'success');
    await loadItemWorkspace(currentItemId, currentViewMode, currentLang, currentVersion);
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Thực thi lệnh';
    }
  }
}

async function openCeWorkflowHistoryModal() {
  if (!currentItemId) {
    showToast('Vui lòng chọn một item để xem lịch sử workflow.', 'warning');
    return;
  }

  window.open('/admin/workbox', '_blank');
}

function initPublishModalEvents() {
  const btnExecutePublish = document.getElementById('btnExecutePublish');
  if (btnExecutePublish) {
    btnExecutePublish.addEventListener('click', (e) => {
      e.preventDefault();
      executePublishModalAction();
    });
  }

  const btnPreflight = document.getElementById('btnPreflightCheck');
  if (btnPreflight) {
    btnPreflight.addEventListener('click', (e) => {
      e.preventDefault();
      runPreflightCheck();
    });
  }

  const checkSubitems = document.getElementById('pubCheckSubitems');
  if (checkSubitems) {
    checkSubitems.addEventListener('change', () => {
      runPreflightCheck();
    });
  }

  const btnConfirmUnpub = document.getElementById('btnConfirmUnpublish');
  if (btnConfirmUnpub) {
    btnConfirmUnpub.addEventListener('click', (e) => {
      e.preventDefault();
      submitUnpublishAction();
    });
  }

  const btnWfSubmit = document.getElementById('btnCeWfSubmit');
  if (btnWfSubmit) {
    btnWfSubmit.addEventListener('click', (e) => {
      e.preventDefault();
      submitCeWorkflowCommand();
    });
  }
}

async function openPublishDialogModal() {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) {
    showToast('Vui lòng chọn một item trước khi xuất bản.', 'warning');
    return;
  }
  currentItemId = targetItemId;

  const modalEl = document.getElementById('publishDialogModal');
  if (!modalEl) return;

  // Reset in-modal alerts
  const errorAlert = document.getElementById('pubModalErrorAlert');
  if (errorAlert) errorAlert.classList.add('d-none');
  const progressAlert = document.getElementById('pubModalProgressAlert');
  if (progressAlert) progressAlert.classList.add('d-none');

  const headerDisplayName = document.getElementById('headerDisplayName');
  const itemNameEl = document.getElementById('pubDialogItemName');
  if (itemNameEl) itemNameEl.textContent = `Item: ${headerDisplayName ? headerDisplayName.textContent.trim() : targetItemId}`;

  const itemPathEl = document.getElementById('pubDialogItemPath');
  const technicalName = document.getElementById('headerTechnicalName');
  if (itemPathEl) itemPathEl.textContent = technicalName ? technicalName.textContent.trim() : '';

  const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalEl) || (window.bootstrap ? new window.bootstrap.Modal(modalEl) : null);
  if (modal) {
    modal.show();
  }

  runPreflightCheck();
  loadPublishSchedule(targetItemId);
}

function toDatetimeLocalValue(isoVal) {
  if (!isoVal) return '';
  const d = new Date(isoVal);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function loadPublishSchedule(itemId) {
  const fromInput = document.getElementById('pubScheduleValidFrom');
  const toInput = document.getElementById('pubScheduleValidTo');
  const metaEl = document.getElementById('pubScheduleMeta');
  if (!fromInput || !toInput) return;

  fromInput.value = '';
  toInput.value = '';
  const lang = currentLang || 'vi';
  const version = currentVersion || 1;
  if (metaEl) metaEl.textContent = `${lang.toUpperCase()} · v${version}`;

  try {
    const resp = await fetch(`/api/items/${encodeURIComponent(itemId)}/schedule?lang=${encodeURIComponent(lang)}&version=${encodeURIComponent(version)}`);
    const res = await resp.json();
    if (res.success && res.data) {
      fromInput.value = toDatetimeLocalValue(res.data.validFrom);
      toInput.value = toDatetimeLocalValue(res.data.validTo);
    }
  } catch (err) {
    console.warn('Could not load publish schedule:', err);
  }
}

async function savePublishSchedule(clearMode = false) {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) return;

  const fromInput = document.getElementById('pubScheduleValidFrom');
  const toInput = document.getElementById('pubScheduleValidTo');
  const saveBtn = document.getElementById('btnSavePublishSchedule');

  const validFromRaw = clearMode ? '' : (fromInput?.value || '').trim();
  const validToRaw = clearMode ? '' : (toInput?.value || '').trim();

  const validFrom = validFromRaw ? new Date(validFromRaw).toISOString() : null;
  const validTo = validToRaw ? new Date(validToRaw).toISOString() : null;

  if (validFrom && validTo && new Date(validTo) <= new Date(validFrom)) {
    showToast('Thời điểm gỡ bài (Valid To) phải sau thời điểm xuất bản (Valid From).', 'warning');
    return;
  }

  if (saveBtn) saveBtn.disabled = true;
  try {
    const resp = await fetch(`/api/items/${encodeURIComponent(targetItemId)}/schedule`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({
        lang: currentLang || 'vi',
        version: currentVersion || 1,
        validFrom,
        validTo,
      }),
    });
    const res = await resp.json();
    if (!resp.ok || !res.success) {
      throw new Error(res.message || 'Không thể lưu lịch hẹn xuất bản.');
    }
    if (clearMode) {
      if (fromInput) fromInput.value = '';
      if (toInput) toInput.value = '';
      showToast('Đã xóa lịch hẹn xuất bản cho phiên bản hiện tại.', 'success');
    } else {
      showToast('Đã lưu lịch hẹn xuất bản tự động!', 'success');
    }
  } catch (err) {
    showToast(err.message || 'Lỗi khi lưu lịch hẹn.', 'danger');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function runPreflightCheck() {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) return;

  const warningContainer = document.getElementById('pubPreflightWarningContainer');
  const warningList = document.getElementById('pubWarningList');
  const warningTitle = document.getElementById('pubWarningTitle');
  const subitems = document.getElementById('pubCheckSubitems')?.checked || false;

  try {
    const resp = await fetch(`/api/publish/preflight?rootItemId=${targetItemId}&includeSubitems=${subitems}&lang=${currentLang}`);
    const res = await resp.json();

    if (res.success && res.data && res.data.warningsCount > 0) {
      const allBypass = res.data.warnings.every((w) => w.adminBypass);
      if (warningContainer) {
        warningContainer.classList.remove('d-none');
        const alertBox = warningContainer.querySelector('.alert');
        if (alertBox) {
          if (allBypass) {
            alertBox.className = 'alert alert-info text-xs mb-0 d-flex gap-2.5 align-items-start';
          } else {
            alertBox.className = 'alert alert-warning text-xs mb-0 d-flex gap-2.5 align-items-start';
          }
        }
      }
      if (warningTitle) {
        warningTitle.textContent = allBypass
          ? `Lưu ý xuất bản đặc quyền Administrator (${res.data.warningsCount} mục)`
          : `Phát hiện ${res.data.warningsCount} cảnh báo cần lưu ý`;
      }
      if (warningList) {
        warningList.innerHTML = res.data.warnings
          .map((w) => {
            const badge = w.adminBypass
              ? '<span class="badge bg-purple-100 text-purple-700 me-1 font-mono">Admin Bypass</span> '
              : '';
            return `<li>${badge}<strong>${w.type}:</strong> ${w.message}</li>`;
          })
          .join('');
      }
    } else {
      if (warningContainer) warningContainer.classList.add('d-none');
    }
  } catch (err) {
    console.error('Preflight check error:', err);
  }
}

async function executePublishModalAction() {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  const errorAlert = document.getElementById('pubModalErrorAlert');
  const errorMsg = document.getElementById('pubModalErrorMessage');
  const progressAlert = document.getElementById('pubModalProgressAlert');
  const progressMsg = document.getElementById('pubModalProgressMessage');

  const showError = (msg) => {
    if (errorAlert && errorMsg) {
      errorMsg.textContent = msg;
      errorAlert.classList.remove('d-none');
    }
    if (progressAlert) progressAlert.classList.add('d-none');
    showToast(msg, 'danger');
  };

  const clearAlerts = () => {
    if (errorAlert) errorAlert.classList.add('d-none');
    if (progressAlert) progressAlert.classList.add('d-none');
  };

  clearAlerts();

  if (!targetItemId) {
    showError('Không xác định được ID item cần xuất bản. Vui lòng chọn lại item trong cây.');
    return;
  }

  const mode = document.querySelector('input[name="publishModeRadio"]:checked')?.value || 'Item';
  const includeSubitems = document.getElementById('pubCheckSubitems')?.checked || false;
  const includeRelated = document.getElementById('pubCheckRelated')?.checked || false;

  const languages = [];
  document.querySelectorAll('.pub-lang-check:checked').forEach((cb) => {
    languages.push(cb.value);
  });
  if (languages.length === 0) languages.push(currentLang || 'vi');

  const btn = document.getElementById('btnExecutePublish');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Đang xuất bản...';
  }

  if (progressAlert && progressMsg) {
    progressMsg.textContent = `Đang khởi tạo tác vụ ${mode} Publish sang Web...`;
    progressAlert.classList.remove('d-none');
  }

  try {
    // Tự động lưu form nếu người dùng có thay đổi chưa lưu trước khi Publish
    if (isFormDirty) {
      if (progressMsg) {
        progressMsg.textContent = 'Đang tự động lưu các thay đổi mới nhất vào Master...';
      }
      await submitItemForm();
    }

    const csrfToken = getCsrfToken();
    const resp = await fetch('/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        mode,
        rootItemId: targetItemId,
        includeSubitems,
        includeRelated,
        languages,
      }),
    });

    const res = await resp.json();
    if (!resp.ok || !res.success) {
      throw new Error(res.message || 'Lỗi khi xuất bản sang Web.');
    }

    const modalEl = document.getElementById('publishDialogModal');
    if (modalEl) {
      const modalInstance = window.bootstrap?.Modal?.getInstance(modalEl) || window.bootstrap?.Modal?.getOrCreateInstance(modalEl);
      if (modalInstance) modalInstance.hide();
    }

    showToast(`Đã đưa tác vụ ${mode} Publish vào hàng đợi xử lý!`, 'success');
    // Chờ 450ms để worker xuất bản hoàn tất cập nhật vào Web DB
    await new Promise((r) => setTimeout(r, 450));
    await loadItemWorkspace(targetItemId, currentViewMode, currentLang, currentVersion);
  } catch (err) {
    showError(err.message || 'Đã xảy ra lỗi khi thực hiện xuất bản.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-cloud-upload"></i> Bắt đầu Xuất bản';
    }
    if (progressAlert) progressAlert.classList.add('d-none');
  }
}

function openCeUnpublishModal() {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) {
    showToast('Vui lòng chọn một item trước khi gỡ bỏ.', 'warning');
    return;
  }
  currentItemId = targetItemId;

  const modalEl = document.getElementById('unpublishModal');
  if (!modalEl) return;

  const headerDisplayName = document.getElementById('headerDisplayName');
  const itemNameEl = document.getElementById('unpubItemName');
  if (itemNameEl) itemNameEl.textContent = headerDisplayName ? headerDisplayName.textContent.trim() : targetItemId;

  const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalEl) || (window.bootstrap ? new window.bootstrap.Modal(modalEl) : null);
  if (modal) {
    modal.show();
  }
}

async function submitUnpublishAction() {
  const targetItemId = currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) {
    showToast('Không xác định được item cần gỡ bỏ.', 'warning');
    return;
  }

  const includeSubitems = document.getElementById('unpubIncludeSubitems')?.checked || false;
  const btn = document.getElementById('btnConfirmUnpublish');

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Đang gỡ bỏ...';
  }

  try {
    const resp = await fetch(`/api/items/${targetItemId}/unpublish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ includeSubitems }),
    });

    const res = await resp.json();
    if (!resp.ok || !res.success) {
      throw new Error(res.message || 'Lỗi khi gỡ bỏ khỏi Web.');
    }

    const modalEl = document.getElementById('unpublishModal');
    if (modalEl) {
      const modalInstance = window.bootstrap?.Modal?.getInstance(modalEl) || window.bootstrap?.Modal?.getOrCreateInstance(modalEl);
      if (modalInstance) modalInstance.hide();
    }

    showToast(`Đã gỡ bỏ ${res.data?.unpublishedCount || 1} mục khỏi trang web công khai!`, 'success');
    await loadItemWorkspace(targetItemId, currentViewMode, currentLang, currentVersion);
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-cloud-off"></i> Xác nhận Gỡ bỏ';
    }
  }
}

window.openWorkflowExecuteModal = openWorkflowExecuteModal;
window.submitCeWorkflowCommand = submitCeWorkflowCommand;
window.openCeWorkflowHistoryModal = openCeWorkflowHistoryModal;
window.openPublishDialogModal = openPublishDialogModal;
window.runPreflightCheck = runPreflightCheck;
window.executePublishModalAction = executePublishModalAction;
window.savePublishSchedule = savePublishSchedule;

// Live Responsive Preview Modal (Desktop / Tablet / Mobile)
let livePreviewState = {
  itemId: null,
  lang: 'vi',
  publicUrl: '/',
  mode: 'master',
  initialized: false,
};

function buildLivePreviewUrl(bustCache = false, forIframe = false) {
  const { itemId, lang, publicUrl, mode } = livePreviewState;
  const ts = bustCache ? `&_t=${Date.now()}` : '';
  if (mode === 'web') {
    const cleanUrl = publicUrl && publicUrl.startsWith('/') ? publicUrl : '/';
    const langPrefix = lang && lang !== 'vi' ? `/${encodeURIComponent(lang)}` : '';
    const base = cleanUrl === '/' ? (langPrefix || '/') : `${langPrefix}${cleanUrl}`;
    return bustCache ? `${base}${base.includes('?') ? '&' : '?'}_t=${Date.now()}` : base;
  }
  const embedParam = forIframe ? '&embed=1' : '';
  return `/admin/preview?id=${encodeURIComponent(itemId || '')}&lang=${encodeURIComponent(lang || 'vi')}${embedParam}${ts}`;
}

function refreshLivePreviewModalFrame() {
  const iframe = document.getElementById('livePreviewModalIframe');
  const urlLabel = document.getElementById('livePreviewUrlLabel');
  const storeBadge = document.getElementById('livePreviewStoreBadge');
  const extLink = document.getElementById('btnLivePreviewExternal');
  const liveUrl = buildLivePreviewUrl(true, true);
  const externalUrl = buildLivePreviewUrl(false, false);
  const itemPath = document.getElementById('headerItemPath')?.textContent?.trim() || livePreviewState.publicUrl || '/';
  const langUpper = String(livePreviewState.lang || 'vi').toUpperCase();

  if (iframe) iframe.src = liveUrl;
  if (urlLabel) urlLabel.textContent = `${itemPath} [${langUpper}]`;
  if (storeBadge) storeBadge.textContent = livePreviewState.mode === 'web' ? 'Web Store' : 'Master Store';
  if (extLink) extLink.href = externalUrl;
}

function initLivePreviewModalEvents() {
  if (livePreviewState.initialized) return;
  const modalEl = document.getElementById('livePreviewModal');
  if (!modalEl) return;
  livePreviewState.initialized = true;

  modalEl.querySelectorAll('[data-lp-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      livePreviewState.mode = btn.getAttribute('data-lp-mode') || 'master';
      modalEl.querySelectorAll('[data-lp-mode]').forEach((b) => {
        const active = b.getAttribute('data-lp-mode') === livePreviewState.mode;
        b.classList.toggle('lp-mode-active', active);
      });
      refreshLivePreviewModalFrame();
    });
  });

  modalEl.querySelectorAll('[data-lp-viewport]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const vp = btn.getAttribute('data-lp-viewport') || 'desktop';
      modalEl.querySelectorAll('[data-lp-viewport]').forEach((b) => {
        const active = b.getAttribute('data-lp-viewport') === vp;
        b.classList.toggle('lp-vp-active', active);
      });
      const frame = document.getElementById('livePreviewViewportFrame');
      if (!frame) return;
      if (vp === 'mobile') {
        frame.style.width = '390px';
      } else if (vp === 'tablet') {
        frame.style.width = '768px';
      } else {
        frame.style.width = '100%';
      }
    });
  });

  const refreshBtn = document.getElementById('btnLivePreviewRefresh');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => refreshLivePreviewModalFrame());
  }

  modalEl.addEventListener('hidden.bs.modal', () => {
    const iframe = document.getElementById('livePreviewModalIframe');
    if (iframe) iframe.src = 'about:blank';
  });
}

async function openLivePreviewModal(itemIdArg, langArg, publicUrlArg) {
  const targetItemId = itemIdArg || currentItemId || document.getElementById('formItemId')?.value || window.__INITIAL_ITEM_ID__;
  if (!targetItemId) {
    showToast('Vui lòng chọn một trang để xem trước.', 'warning');
    return;
  }

  // Auto-save unsaved changes before previewing so Master Preview shows latest edits
  if (isFormDirty) {
    await submitItemForm();
  }

  initLivePreviewModalEvents();

  const headerDisplayName = document.getElementById('headerDisplayName')?.textContent?.trim() || 'Xem trước trang';
  const titleEl = document.getElementById('livePreviewModalLabel');
  if (titleEl) titleEl.textContent = `Xem trước: ${headerDisplayName}`;

  let resolvedPublicUrl = publicUrlArg || '/';
  if (!publicUrlArg) {
    const publicSiteBtn = document.querySelector('#workspaceContainer a[title*="Public Site"]');
    if (publicSiteBtn) resolvedPublicUrl = publicSiteBtn.getAttribute('href') || '/';
  }

  livePreviewState.itemId = targetItemId;
  livePreviewState.lang = langArg || currentLang || 'vi';
  livePreviewState.publicUrl = resolvedPublicUrl;

  const modalEl = document.getElementById('livePreviewModal');
  if (!modalEl) return;
  const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalEl) || (window.bootstrap ? new window.bootstrap.Modal(modalEl) : null);
  if (modal) modal.show();

  refreshLivePreviewModalFrame();
}

window.openLivePreviewModal = openLivePreviewModal;

// CSP-safe delegated handlers for Item Header buttons (Preview, Workflow Execute, Copy URL)
document.addEventListener('click', (e) => {
  const previewBtn = e.target.closest('.js-open-live-preview');
  if (previewBtn) {
    e.preventDefault();
    openLivePreviewModal(
      previewBtn.dataset.itemId || '',
      previewBtn.dataset.lang || '',
      previewBtn.dataset.publicUrl || ''
    );
    return;
  }

  const wfBtn = e.target.closest('.js-open-workflow-execute');
  if (wfBtn) {
    e.preventDefault();
    const id = wfBtn.dataset.itemId || currentItemId;
    if (typeof window.openWorkflowExecuteModal === 'function') {
      window.openWorkflowExecuteModal(id);
    } else {
      document.getElementById('btn-workflow-execute')?.click();
    }
    return;
  }

  const copyBtn = e.target.closest('.js-copy-media-url');
  if (copyBtn) {
    e.preventDefault();
    const url = copyBtn.dataset.copyUrl || '';
    if (url && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        if (typeof window.tcNotify === 'function') {
          window.tcNotify('Đã sao chép URL!', 'success');
        }
      });
    }
  }
});

// Auto-open Live Preview Modal when navigated with ?openPreview=1
try {
  const params = new URLSearchParams(window.location.search);
  if (params.get('openPreview') === '1') {
    setTimeout(() => openLivePreviewModal(), 350);
  }
} catch {
  // Ignore URL parsing issues
}
window.openCeUnpublishModal = openCeUnpublishModal;
window.submitUnpublishAction = submitUnpublishAction;
window.activateNodeById = activateNodeById;
window.activateTreeNodeById = activateNodeById;
window.navigateToItem = navigateToItem;

// ==========================================
// GĐ NAVIGATE (Lô 1): Unified Navigation, History Stack & Context
// ==========================================
function loadNavHistory() {
  try {
    const raw = window.sessionStorage.getItem(NAV_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.stack)) {
        navHistory = {
          stack: parsed.stack.slice(-MAX_NAV_HISTORY),
          index: typeof parsed.index === 'number' ? parsed.index : parsed.stack.length - 1,
        };
        if (navHistory.index >= navHistory.stack.length) {
          navHistory.index = navHistory.stack.length - 1;
        }
      }
    }
  } catch (_err) {
    navHistory = { stack: [], index: -1 };
  }
}

function saveNavHistory() {
  try {
    window.sessionStorage.setItem(NAV_HISTORY_KEY, JSON.stringify(navHistory));
  } catch (_err) {
    // Ignore storage quota / private mode errors
  }
}

function pushNavHistory(itemId, db = currentDb) {
  if (!itemId) return;
  const cleanDb = (db || 'master').toLowerCase().trim();
  const cur = navHistory.stack[navHistory.index];
  if (cur && cur.itemId === itemId && cur.db === cleanDb) {
    return;
  }

  if (navHistory.index < navHistory.stack.length - 1) {
    navHistory.stack = navHistory.stack.slice(0, navHistory.index + 1);
  }

  navHistory.stack.push({ itemId, db: cleanDb });
  if (navHistory.stack.length > MAX_NAV_HISTORY) {
    navHistory.stack.shift();
  }
  navHistory.index = navHistory.stack.length - 1;
  saveNavHistory();
  updateBackForwardButtons();
}

function updateBackForwardButtons() {
  const backBtn = document.getElementById('btn-nav-back');
  const forwardBtn = document.getElementById('btn-nav-forward');
  if (backBtn) {
    backBtn.disabled = navHistory.index <= 0;
  }
  if (forwardBtn) {
    forwardBtn.disabled = navHistory.index < 0 || navHistory.index >= navHistory.stack.length - 1;
  }
}

function initNavigateModule() {
  loadNavHistory();
  const initialId = currentItemId || window.__INITIAL_ITEM_ID__;
  if (initialId) {
    if (navHistory.stack.length === 0) {
      pushNavHistory(initialId, currentDb);
    } else {
      updateBackForwardButtons();
    }
    refreshNavigateContext(initialId);
    recordRecentItem(initialId);
  } else {
    updateBackForwardButtons();
  }
  initNavigateDropdowns();
  initNavigateModals();
}

function onWorkspaceItemLoaded(itemId) {
  if (!itemId) return;
  if (!isInternalHistoryNavigation) {
    pushNavHistory(itemId, currentDb);
  }
  updateBackForwardButtons();
  refreshNavigateContext(itemId);
  recordRecentItem(itemId);
}

async function refreshNavigateContext(itemId) {
  if (!itemId) return;
  try {
    const url = `/api/navigate/context?itemId=${encodeURIComponent(itemId)}&db=${encodeURIComponent(currentDb)}&lang=${encodeURIComponent(currentLang)}`;
    const res = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    const json = await res.json();
    if (!res.ok || !json.success || !json.data) return;

    navContext = json.data;

    // Update Save button
    const navSaveBtn = document.getElementById('btn-nav-save');
    if (navSaveBtn) {
      navSaveBtn.disabled = !isFormDirty || !navContext.canSave;
    }

    // Update Up button
    const upBtn = document.getElementById('btn-nav-up');
    if (upBtn) {
      upBtn.disabled = !navContext.canNavigateUp;
    }

    // Update Subitems button & badge
    const subitemsBtn = document.getElementById('btn-nav-subitems');
    const subitemsBadge = document.getElementById('badge-nav-subitems');
    if (subitemsBtn) {
      subitemsBtn.disabled = (navContext.subitemsCount || 0) === 0;
    }
    if (subitemsBadge) {
      const count = navContext.subitemsCount || 0;
      subitemsBadge.textContent = count > 99 ? '99+' : String(count);
      subitemsBadge.classList.toggle('d-none', count === 0);
    }

    // Update Home button
    const homeBtn = document.getElementById('btn-nav-home');
    if (homeBtn) {
      homeBtn.disabled = !navContext.homeItemId;
    }

    // Update Links badge
    const linksBadge = document.getElementById('badge-nav-links');
    if (linksBadge) {
      const totalLinks = (navContext.referrersCount || 0) + (navContext.linksCount || 0);
      linksBadge.textContent = totalLinks > 99 ? '99+' : String(totalLinks);
      linksBadge.classList.toggle('d-none', totalLinks === 0);
    }
  } catch (_err) {
    // Silent fallback
  }
}

async function recordRecentItem(itemId) {
  if (!itemId) return;
  try {
    await fetch('/api/me/recent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ itemId, db: currentDb }),
    });
  } catch (_err) {
    // Non-blocking recent recording
  }
}

/**
 * Unified Navigation Function across Content Editor (DEC-059)
 */
async function navigateTo(itemId, options = {}) {
  if (!itemId) return;
  const {
    db = currentDb,
    lang = currentLang,
    version = currentVersion,
    skipHistory = false,
    skipDirtyCheck = false,
  } = options;

  if (!skipDirtyCheck && isFormDirty) {
    showDirtyConfirmModal(() => {
      navigateTo(itemId, { ...options, skipDirtyCheck: true });
    });
    return;
  }

  if (db && db !== currentDb) {
    currentDb = db;
  }
  if (lang) currentLang = lang.toLowerCase();
  if (version) currentVersion = parseInt(version, 10) || 1;

  if (skipHistory) {
    isInternalHistoryNavigation = true;
  }
  try {
    await navigateToItem(itemId, true);
  } finally {
    isInternalHistoryNavigation = false;
  }
}

async function verifyItemAccessible(itemId, db) {
  try {
    const res = await fetch(
      `/api/items/resolve-path?id=${encodeURIComponent(itemId)}&db=${encodeURIComponent(db || currentDb)}`,
      { headers: { 'X-Requested-With': 'XMLHttpRequest' } }
    );
    return res.ok;
  } catch (_err) {
    return false;
  }
}

async function handleNavBack() {
  while (navHistory.index > 0) {
    const nextIdx = navHistory.index - 1;
    const entry = navHistory.stack[nextIdx];
    const ok = await verifyItemAccessible(entry.itemId, entry.db);
    if (ok) {
      navHistory.index = nextIdx;
      saveNavHistory();
      updateBackForwardButtons();
      await navigateTo(entry.itemId, { db: entry.db, skipHistory: true });
      return;
    }
    // Remove deleted / unauthorized history item and notify briefly
    navHistory.stack.splice(nextIdx, 1);
    navHistory.index = nextIdx;
    saveNavHistory();
    showToast('Một mục trong lịch sử đã bị xóa hoặc không còn quyền truy cập.', 'warning');
  }
  updateBackForwardButtons();
}

async function handleNavForward() {
  while (navHistory.index < navHistory.stack.length - 1) {
    const nextIdx = navHistory.index + 1;
    const entry = navHistory.stack[nextIdx];
    const ok = await verifyItemAccessible(entry.itemId, entry.db);
    if (ok) {
      navHistory.index = nextIdx;
      saveNavHistory();
      updateBackForwardButtons();
      await navigateTo(entry.itemId, { db: entry.db, skipHistory: true });
      return;
    }
    // Remove deleted / unauthorized history item and notify briefly
    navHistory.stack.splice(nextIdx, 1);
    saveNavHistory();
    showToast('Một mục trong lịch sử đã bị xóa hoặc không còn quyền truy cập.', 'warning');
  }
  updateBackForwardButtons();
}

// ==========================================
// GĐ NAVIGATE (Lô 2 & Lô 3): Dropdowns & Modals
// ==========================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function closeDropdownForButton(btnId) {
  const btn = document.getElementById(btnId);
  if (btn && window.bootstrap && window.bootstrap.Dropdown) {
    const inst = window.bootstrap.Dropdown.getInstance(btn);
    if (inst) inst.hide();
  }
}

function initNavigateDropdowns() {
  const openBtn = document.getElementById('btn-nav-open');
  if (openBtn) {
    openBtn.addEventListener('show.bs.dropdown', () => {
      loadOpenDropdownMenu();
    });
  }

  const subitemsBtn = document.getElementById('btn-nav-subitems');
  if (subitemsBtn) {
    subitemsBtn.addEventListener('show.bs.dropdown', () => {
      loadSubitemsDropdownMenu();
    });
  }

  const favoritesBtn = document.getElementById('btn-nav-favorites');
  if (favoritesBtn) {
    favoritesBtn.addEventListener('show.bs.dropdown', () => {
      loadFavoritesDropdownMenu();
    });
  }

  const linksBtn = document.getElementById('btn-nav-links');
  if (linksBtn) {
    linksBtn.addEventListener('show.bs.dropdown', () => {
      loadLinksDropdownMenu();
    });
  }
}

// 1. Open Dropdown (ItemPicker + Path/ID Input + Recent Items)
async function loadOpenDropdownMenu() {
  const menu = document.getElementById('dropdown-nav-open');
  if (!menu) return;

  menu.innerHTML = `
    <div class="p-1.5 space-y-2">
      <button type="button" class="dropdown-item rounded d-flex align-items-center gap-2 py-1.5 px-2 fw-semibold" id="btnNavOpenPicker">
        <i class="ti ti-folders text-primary"></i>
        <span>Mở item... (ItemPicker)</span>
      </button>
      <div class="border-top border-slate-100 dark:border-slate-800 pt-1.5 px-1">
        <label class="form-label text-[11px] fw-bold text-muted mb-1" for="navOpenPathInput">Mở theo đường dẫn hoặc ID</label>
        <div class="input-group input-group-sm">
          <input type="text" class="form-control form-control-sm" id="navOpenPathInput" placeholder="/root/... hoặc ObjectId" />
          <button type="button" class="btn btn-outline-primary" id="btnNavOpenGo">Đi</button>
        </div>
        <div id="navOpenPathError" class="text-danger text-[11px] mt-1 d-none"></div>
      </div>
      <div class="border-top border-slate-100 dark:border-slate-800 pt-1.5">
        <div class="px-2 pb-1 text-[10px] fw-bold text-uppercase text-muted">Mở gần đây</div>
        <div id="navOpenRecentList" class="max-h-[220px] overflow-y-auto">
          <div class="px-2 py-2 text-muted text-center">Đang tải...</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btnNavOpenPicker')?.addEventListener('click', () => {
    closeDropdownForButton('btn-nav-open');
    if (window.ItemPicker && typeof window.ItemPicker.open === 'function') {
      window.ItemPicker.open({
        title: 'Chọn Item để mở',
        onSelect: (selected) => {
          if (selected && (selected._id || selected.id)) {
            navigateTo(selected._id || selected.id, { source: 'open-picker' });
          }
        },
      });
    } else {
      showToast('ItemPicker chưa sẵn sàng.', 'warning');
    }
  });

  const handlePathGo = async () => {
    const input = document.getElementById('navOpenPathInput');
    const errEl = document.getElementById('navOpenPathError');
    const rawVal = input ? input.value.trim() : '';
    if (!rawVal) return;

    if (errEl) {
      errEl.classList.add('d-none');
      errEl.textContent = '';
    }

    const isObjectId = /^[a-fA-F0-9]{24}$/.test(rawVal);
    const param = isObjectId ? `id=${encodeURIComponent(rawVal)}` : `path=${encodeURIComponent(rawVal)}`;
    try {
      const res = await fetch(`/api/items/resolve-path?${param}&db=${encodeURIComponent(currentDb)}`, {
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        if (errEl) {
          errEl.textContent = json.message || 'Không tìm thấy item hoặc bạn không có quyền đọc.';
          errEl.classList.remove('d-none');
        }
        return;
      }
      const targetId = json.data._id || json.data.id;
      closeDropdownForButton('btn-nav-open');
      navigateTo(targetId, { source: 'open-path' });
    } catch (err) {
      if (errEl) {
        errEl.textContent = 'Lỗi kết nối khi tìm item.';
        errEl.classList.remove('d-none');
      }
    }
  };

  document.getElementById('btnNavOpenGo')?.addEventListener('click', handlePathGo);
  document.getElementById('navOpenPathInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handlePathGo();
    }
  });

  try {
    const res = await fetch(`/api/me/recent?db=${encodeURIComponent(currentDb)}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const json = await res.json();
    const listEl = document.getElementById('navOpenRecentList');
    if (!listEl) return;

    const items = json.success && Array.isArray(json.data) ? json.data : [];
    if (items.length === 0) {
      listEl.innerHTML = '<div class="px-2 py-2 text-muted text-center">Chưa có item mở gần đây</div>';
      return;
    }

    listEl.innerHTML = items
      .map(
        (it) => `
      <button type="button" class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1 px-2 nav-recent-jump" data-item-id="${escapeHtml(it._id)}">
        <span class="d-flex align-items-center gap-1.5 text-truncate">
          <img src="${escapeHtml(it.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
          <span class="text-truncate fw-medium">${escapeHtml(it.displayName)}</span>
        </span>
        <span class="text-muted text-[10px] text-truncate max-w-[110px]">${escapeHtml(it.path)}</span>
      </button>
    `
      )
      .join('');

    listEl.querySelectorAll('.nav-recent-jump').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-item-id');
        closeDropdownForButton('btn-nav-open');
        navigateTo(targetId, { source: 'open-recent' });
      });
    });
  } catch (err) {
    const listEl = document.getElementById('navOpenRecentList');
    if (listEl) listEl.innerHTML = '<div class="px-2 py-2 text-danger text-center">Không tải được danh sách.</div>';
  }
}

// 2. Subitems Dropdown
async function loadSubitemsDropdownMenu() {
  const menu = document.getElementById('dropdown-nav-subitems');
  if (!menu) return;
  if (!currentItemId) {
    menu.innerHTML = '<div class="px-2 py-2 text-muted text-center">Chưa chọn item.</div>';
    return;
  }

  menu.innerHTML = '<div class="px-2 py-2 text-muted text-center">Đang tải...</div>';
  try {
    const res = await fetch(
      `/api/items/${encodeURIComponent(currentItemId)}/subitems?db=${encodeURIComponent(currentDb)}&limit=50`,
      { headers: { 'X-Requested-With': 'XMLHttpRequest' } }
    );
    const json = await res.json();
    if (!res.ok || !json.success || !json.data) {
      menu.innerHTML = '<div class="px-2 py-2 text-danger text-center">Không thể tải mục con.</div>';
      return;
    }

    const { items, hasMore, totalCount } = json.data;
    if (!items || items.length === 0) {
      menu.innerHTML = '<div class="px-2 py-2 text-muted text-center">Không có mục con</div>';
      return;
    }

    let html = `<div class="max-h-[280px] overflow-y-auto space-y-0.5">`;
    html += items
      .map(
        (it) => `
      <button type="button" class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1 px-2 nav-subitem-jump" data-item-id="${escapeHtml(it._id)}">
        <span class="d-flex align-items-center gap-1.5 text-truncate">
          <img src="${escapeHtml(it.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
          <span class="text-truncate">${escapeHtml(it.displayName)}</span>
        </span>
        ${it.childCount > 0 ? `<span class="badge bg-secondary-lt text-secondary text-[10px]">${it.childCount}</span>` : ''}
      </button>
    `
      )
      .join('');
    html += '</div>';

    if (hasMore) {
      html += `
        <div class="border-top border-slate-100 dark:border-slate-800 mt-1 pt-1">
          <button type="button" class="dropdown-item text-center text-primary fw-semibold py-1" id="btnSubitemsExpandTree">
            Xem thêm trong cây (${totalCount} mục)...
          </button>
        </div>
      `;
    }

    menu.innerHTML = html;

    menu.querySelectorAll('.nav-subitem-jump').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-item-id');
        closeDropdownForButton('btn-nav-subitems');
        navigateTo(id, { source: 'subitems' });
      });
    });

    document.getElementById('btnSubitemsExpandTree')?.addEventListener('click', () => {
      closeDropdownForButton('btn-nav-subitems');
      const activeNode = treeInstance ? treeInstance.getNodeByKey(currentItemId) : null;
      if (activeNode) {
        activeNode.setExpanded(true);
        activeNode.makeVisible();
      }
    });
  } catch (err) {
    menu.innerHTML = '<div class="px-2 py-2 text-danger text-center">Lỗi kết nối.</div>';
  }
}

// 3. Favorites Dropdown & Manager Modal
async function loadFavoritesDropdownMenu() {
  const menu = document.getElementById('dropdown-nav-favorites');
  if (!menu) return;
  menu.innerHTML = '<div class="px-2 py-2 text-muted text-center">Đang tải...</div>';

  const isFav = !!(navContext && navContext.isFavorite);
  try {
    const res = await fetch(`/api/me/favorites?db=${encodeURIComponent(currentDb)}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const json = await res.json();
    const favs = json.success && Array.isArray(json.data) ? json.data : [];

    let html = `
      <div class="p-1 space-y-1">
        <button type="button" class="dropdown-item rounded d-flex align-items-center gap-2 py-1.5 px-2 fw-semibold" id="btnToggleCurrentFavorite">
          <i class="ti ${isFav ? 'ti-star-off text-danger' : 'ti-star-filled text-warning'}"></i>
          <span>${isFav ? 'Bỏ khỏi yêu thích' : 'Thêm item này vào yêu thích'}</span>
        </button>
        <div class="border-top border-slate-100 dark:border-slate-800 pt-1">
          <div class="px-2 pb-1 text-[10px] fw-bold text-uppercase text-muted">Danh sách yêu thích (${favs.length}/50)</div>
          <div class="max-h-[220px] overflow-y-auto space-y-0.5">
    `;

    if (favs.length === 0) {
      html += '<div class="px-2 py-2 text-muted text-center">Chưa có mục yêu thích nào</div>';
    } else {
      html += favs
        .map((f) => {
          if (!f.available) {
            return `
              <div class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1 px-2 text-muted">
                <span class="fst-italic text-truncate">(Không khả dụng)</span>
                <button type="button" class="btn btn-sm btn-ghost-danger p-0 px-1 nav-fav-quick-remove" data-item-id="${escapeHtml(f.itemId)}" title="Gỡ bỏ">×</button>
              </div>
            `;
          }
          return `
            <button type="button" class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1 px-2 nav-fav-jump" data-item-id="${escapeHtml(f.itemId)}">
              <span class="d-flex align-items-center gap-1.5 text-truncate">
                <img src="${escapeHtml(f.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
                <span class="text-truncate fw-medium">${escapeHtml(f.displayName)}</span>
              </span>
              <span class="text-muted text-[10px] text-truncate max-w-[100px]">${escapeHtml(f.path)}</span>
            </button>
          `;
        })
        .join('');
    }

    html += `
          </div>
        </div>
        <div class="border-top border-slate-100 dark:border-slate-800 pt-1">
          <button type="button" class="dropdown-item rounded d-flex align-items-center gap-2 py-1 px-2 fw-semibold text-primary" id="btnOpenFavoritesManager">
            <i class="ti ti-adjustments"></i>
            <span>Quản lý yêu thích...</span>
          </button>
        </div>
      </div>
    `;

    menu.innerHTML = html;

    document.getElementById('btnToggleCurrentFavorite')?.addEventListener('click', async () => {
      if (!currentItemId) return;
      try {
        if (isFav) {
          await fetch(`/api/me/favorites/${encodeURIComponent(currentItemId)}`, {
            method: 'DELETE',
            headers: { 'X-CSRF-Token': getCsrfToken() },
          });
          showToast('Đã bỏ khỏi danh sách yêu thích.', 'info');
        } else {
          const addRes = await fetch('/api/me/favorites', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({ itemId: currentItemId, db: currentDb }),
          });
          const addJson = await addRes.json();
          if (!addRes.ok) {
            showToast(addJson.message || 'Không thể thêm vào yêu thích.', 'warning');
            return;
          }
          showToast('Đã thêm vào danh sách yêu thích.', 'success');
        }
        await refreshNavigateContext(currentItemId);
        loadFavoritesDropdownMenu();
      } catch (err) {
        showToast('Lỗi cập nhật yêu thích.', 'danger');
      }
    });

    menu.querySelectorAll('.nav-fav-jump').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-item-id');
        closeDropdownForButton('btn-nav-favorites');
        navigateTo(id, { source: 'favorites' });
      });
    });

    menu.querySelectorAll('.nav-fav-quick-remove').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-item-id');
        await fetch(`/api/me/favorites/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': getCsrfToken() },
        });
        await refreshNavigateContext(currentItemId);
        loadFavoritesDropdownMenu();
      });
    });

    document.getElementById('btnOpenFavoritesManager')?.addEventListener('click', () => {
      closeDropdownForButton('btn-nav-favorites');
      openFavoritesManagerModal();
    });
  } catch (err) {
    menu.innerHTML = '<div class="px-2 py-2 text-danger text-center">Lỗi tải danh sách yêu thích.</div>';
  }
}

async function openFavoritesManagerModal() {
  const modalEl = document.getElementById('favoritesManagerModal');
  if (!modalEl || !window.bootstrap) return;
  const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
  await renderFavoritesManagerList();
}

async function renderFavoritesManagerList() {
  const listEl = document.getElementById('favoritesManagerList');
  if (!listEl) return;
  listEl.innerHTML = '<div class="p-3 text-center text-muted text-xs">Đang tải...</div>';

  try {
    const res = await fetch(`/api/me/favorites?db=${encodeURIComponent(currentDb)}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const json = await res.json();
    const favs = json.success && Array.isArray(json.data) ? json.data : [];

    if (favs.length === 0) {
      listEl.innerHTML = '<div class="p-4 text-center text-muted text-xs">Danh sách yêu thích đang trống.</div>';
      return;
    }

    listEl.innerHTML = favs
      .map(
        (f, idx) => `
      <div class="list-group-item d-flex align-items-center justify-content-between gap-2 py-2 px-3">
        <div class="d-flex align-items-center gap-2 text-truncate">
          <img src="${escapeHtml(f.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
          <div class="text-truncate">
            <div class="fw-semibold text-xs ${f.available ? '' : 'fst-italic text-muted'}">${escapeHtml(f.displayName)}</div>
            ${f.available ? `<div class="text-muted text-[10px] text-truncate">${escapeHtml(f.path)}</div>` : ''}
          </div>
        </div>
        <div class="d-flex align-items-center gap-1 flex-shrink-0">
          <button type="button" class="btn btn-sm btn-ghost-secondary p-1 btn-fav-move" data-idx="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Lên">
            <i class="ti ti-arrow-up"></i>
          </button>
          <button type="button" class="btn btn-sm btn-ghost-secondary p-1 btn-fav-move" data-idx="${idx}" data-dir="1" ${idx === favs.length - 1 ? 'disabled' : ''} title="Xuống">
            <i class="ti ti-arrow-down"></i>
          </button>
          <button type="button" class="btn btn-sm btn-ghost-danger p-1 btn-fav-del" data-item-id="${escapeHtml(f.itemId)}" title="Xoá">
            <i class="ti ti-trash"></i>
          </button>
        </div>
      </div>
    `
      )
      .join('');

    listEl.querySelectorAll('.btn-fav-move').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.getAttribute('data-idx'), 10);
        const dir = parseInt(btn.getAttribute('data-dir'), 10);
        const ids = favs.map((x) => x.itemId);
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= ids.length) return;
        [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];

        await fetch('/api/me/favorites/order', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({ orderedItemIds: ids }),
        });
        renderFavoritesManagerList();
      });
    });

    listEl.querySelectorAll('.btn-fav-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-item-id');
        await fetch(`/api/me/favorites/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': getCsrfToken() },
        });
        refreshNavigateContext(currentItemId);
        renderFavoritesManagerList();
      });
    });
  } catch (err) {
    listEl.innerHTML = '<div class="p-3 text-center text-danger text-xs">Lỗi tải danh sách.</div>';
  }
}

// 4. Links Dropdown & Inspector Modal
function loadLinksDropdownMenu() {
  const menu = document.getElementById('dropdown-nav-links');
  if (!menu) return;

  const refCount = navContext ? navContext.referrersCount || 0 : 0;
  const outCount = navContext ? navContext.linksCount || 0 : 0;

  menu.innerHTML = `
    <div class="p-1 space-y-1">
      <button type="button" class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1.5 px-2" id="btnNavLinksIn">
        <span class="d-flex align-items-center gap-2">
          <i class="ti ti-arrow-bar-to-down text-primary"></i>
          <span>Tham chiếu đến (Referrers)</span>
        </span>
        <span class="badge bg-primary-lt text-primary">${refCount}</span>
      </button>
      <button type="button" class="dropdown-item rounded d-flex align-items-center justify-content-between gap-2 py-1.5 px-2" id="btnNavLinksOut">
        <span class="d-flex align-items-center gap-2">
          <i class="ti ti-arrow-bar-up text-success"></i>
          <span>Liên kết đi (Links)</span>
        </span>
        <span class="badge bg-success-lt text-success">${outCount}</span>
      </button>
    </div>
  `;

  document.getElementById('btnNavLinksIn')?.addEventListener('click', () => {
    closeDropdownForButton('btn-nav-links');
    openLinksInspectorModal('in');
  });

  document.getElementById('btnNavLinksOut')?.addEventListener('click', () => {
    closeDropdownForButton('btn-nav-links');
    openLinksInspectorModal('out');
  });
}

let linksInspectorState = { direction: 'in', cursor: 0, items: [] };

async function openLinksInspectorModal(direction = 'in') {
  const modalEl = document.getElementById('linksInspectorModal');
  if (!modalEl || !window.bootstrap || !currentItemId) return;

  const inCountEl = document.getElementById('linksModalInCount');
  const outCountEl = document.getElementById('linksModalOutCount');
  if (inCountEl) inCountEl.textContent = String(navContext?.referrersCount || 0);
  if (outCountEl) outCountEl.textContent = String(navContext?.linksCount || 0);

  const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
  await switchLinksDirection(direction);
}

async function switchLinksDirection(direction = 'in', append = false) {
  const tabIn = document.getElementById('linksTabIn');
  const tabOut = document.getElementById('linksTabOut');
  if (tabIn && tabOut) {
    tabIn.classList.toggle('active', direction === 'in');
    tabOut.classList.toggle('active', direction === 'out');
  }

  const contentEl = document.getElementById('linksInspectorContent');
  const moreWrap = document.getElementById('linksInspectorMoreWrap');
  const notesEl = document.getElementById('linksInspectorNotes');

  if (!append) {
    linksInspectorState = { direction, cursor: 0, items: [] };
    if (contentEl) contentEl.innerHTML = '<div class="p-4 text-center text-muted text-xs">Đang tải dữ liệu liên kết...</div>';
  }

  try {
    const res = await fetch(
      `/api/items/${encodeURIComponent(currentItemId)}/links?direction=${encodeURIComponent(direction)}&db=${encodeURIComponent(currentDb)}&cursor=${linksInspectorState.cursor}&limit=50`,
      { headers: { 'X-Requested-With': 'XMLHttpRequest' } }
    );
    const json = await res.json();
    if (!res.ok || !json.success || !json.data) {
      if (contentEl) contentEl.innerHTML = '<div class="alert alert-danger text-xs">Không thể tải liên kết.</div>';
      return;
    }

    const { items, hasMore, nextCursor, uncoveredNotes } = json.data;
    linksInspectorState.items = append ? [...linksInspectorState.items, ...items] : items;
    linksInspectorState.cursor = nextCursor || 0;

    if (linksInspectorState.items.length === 0) {
      if (contentEl) {
        contentEl.innerHTML = `<div class="p-4 text-center text-muted text-xs">${
          direction === 'in' ? 'Chưa có item nào tham chiếu đến mục này.' : 'Mục này chưa có liên kết đi nào.'
        }</div>`;
      }
    } else {
      // Group by group name
      const grouped = new Map();
      for (const it of linksInspectorState.items) {
        const g = it.group || 'Other';
        if (!grouped.has(g)) grouped.set(g, []);
        grouped.get(g).push(it);
      }

      let html = '';
      for (const [groupName, groupItems] of grouped.entries()) {
        html += `
          <div class="card border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div class="card-header bg-slate-50 dark:bg-slate-900 py-1.5 px-3 text-xs fw-bold">
              ${escapeHtml(groupName)} (${groupItems.length})
            </div>
            <div class="list-group list-group-flush">
              ${groupItems
                .map(
                  (it) => `
                <button type="button" class="list-group-item list-group-item-action d-flex align-items-center justify-content-between gap-2 py-1.5 px-3 text-xs link-inspector-jump" data-item-id="${escapeHtml(it.itemId)}">
                  <span class="d-flex align-items-center gap-2 text-truncate">
                    <img src="${escapeHtml(it.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
                    <span class="fw-semibold text-truncate">${escapeHtml(it.displayName)}</span>
                    <span class="text-muted text-[11px] text-truncate">${escapeHtml(it.path)}</span>
                  </span>
                  <span class="badge bg-secondary-lt text-secondary flex-shrink-0">${escapeHtml(it.fieldLabel)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `;
      }
      if (contentEl) contentEl.innerHTML = html;

      contentEl?.querySelectorAll('.link-inspector-jump').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-item-id');
          const modalEl = document.getElementById('linksInspectorModal');
          window.bootstrap?.Modal?.getInstance(modalEl)?.hide();
          navigateTo(id, { source: 'links-inspector' });
        });
      });
    }

    if (moreWrap) moreWrap.classList.toggle('d-none', !hasMore);
    if (notesEl && Array.isArray(uncoveredNotes) && uncoveredNotes.length > 0) {
      notesEl.textContent = `Ghi chú phạm vi: ${uncoveredNotes.join(' ')}`;
      notesEl.classList.remove('d-none');
    }
  } catch (err) {
    if (contentEl) contentEl.innerHTML = '<div class="alert alert-danger text-xs">Lỗi kết nối khi tải liên kết.</div>';
  }
}

// 5. Advanced Structured Search Modal
let advSearchPage = 1;
let advSearchMetaLoaded = false;

async function openAdvancedSearchModal() {
  const modalEl = document.getElementById('advancedSearchModal');
  if (!modalEl || !window.bootstrap) return;
  const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();

  if (!advSearchMetaLoaded) {
    advSearchMetaLoaded = true;
    try {
      const res = await fetch('/api/navigate/search-meta', { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const tplSel = document.getElementById('advSearchTemplate');
        const langSel = document.getElementById('advSearchLang');
        const wfSel = document.getElementById('advSearchWorkflow');
        const userSel = document.getElementById('advSearchUpdatedBy');

        if (tplSel) {
          json.data.templates.forEach((t) => {
            tplSel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(t._id)}">${escapeHtml(t.name)}</option>`);
          });
        }
        if (langSel) {
          json.data.languages.forEach((l) => {
            langSel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(l.code)}">${escapeHtml(l.name)} (${escapeHtml(l.code)})</option>`);
          });
        }
        if (wfSel) {
          json.data.workflowStates.forEach((w) => {
            const val = typeof w === 'object' ? w._id : w;
            const label = typeof w === 'object' ? w.name : w;
            wfSel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(val)}">${escapeHtml(label)}</option>`);
          });
        }
        if (userSel) {
          json.data.users.forEach((u) => {
            userSel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(u._id)}">${escapeHtml(u.name)}</option>`);
          });
        }
      }
    } catch (err) {
      // Ignore metadata error
    }
  }
}

async function runAdvancedSearch(page = 1) {
  advSearchPage = page;
  const tbody = document.getElementById('advSearchResultsBody');
  const statusEl = document.getElementById('advSearchStatus');
  const pagWrap = document.getElementById('advSearchPagination');
  const pageInfoEl = document.getElementById('advSearchPageInfo');
  const btnPrev = document.getElementById('btnAdvSearchPrev');
  const btnNext = document.getElementById('btnAdvSearchNext');

  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Đang tìm kiếm...</td></tr>';
  }

  const params = new URLSearchParams();
  params.set('db', currentDb);
  params.set('page', String(page));
  params.set('limit', '20');

  const q = document.getElementById('advSearchQuery')?.value.trim();
  const templateId = document.getElementById('advSearchTemplate')?.value;
  const locationId = document.getElementById('advSearchLocationId')?.value;
  const lang = document.getElementById('advSearchLang')?.value;
  const workflowState = document.getElementById('advSearchWorkflow')?.value;
  const publishStatus = document.getElementById('advSearchPublish')?.value;
  const updatedBy = document.getElementById('advSearchUpdatedBy')?.value;
  const updatedFrom = document.getElementById('advSearchFrom')?.value;
  const updatedTo = document.getElementById('advSearchTo')?.value;

  if (q) params.set('q', q);
  if (templateId) params.set('templateId', templateId);
  if (locationId) params.set('locationId', locationId);
  if (lang) params.set('lang', lang);
  if (workflowState) params.set('workflowState', workflowState);
  if (publishStatus && publishStatus !== 'all') params.set('publishStatus', publishStatus);
  if (updatedBy) params.set('updatedBy', updatedBy);
  if (updatedFrom) params.set('updatedFrom', updatedFrom);
  if (updatedTo) params.set('updatedTo', updatedTo);

  try {
    const res = await fetch(`/api/search?${params.toString()}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const json = await res.json();
    if (!res.ok || !json.success || !json.data) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-4">Tìm kiếm thất bại.</td></tr>';
      return;
    }

    const { items, pagination } = json.data;
    if (statusEl) {
      statusEl.textContent = `Tìm thấy ${pagination.totalCount} kết quả (chế độ ${currentDb.toUpperCase()}).`;
    }

    if (!items || items.length === 0) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Không tìm thấy item nào khớp điều kiện.</td></tr>';
      if (pagWrap) pagWrap.classList.add('d-none');
      return;
    }

    if (tbody) {
      tbody.innerHTML = items
        .map(
          (it) => `
        <tr class="cursor-pointer adv-search-row" data-item-id="${escapeHtml(it._id)}">
          <td>
            <div class="d-flex align-items-center gap-1.5">
              <img src="${escapeHtml(it.iconUrl || '/img/icons/page.svg')}" alt="" class="sc-icon-img w-4 h-4" />
              <span class="fw-semibold">${escapeHtml(it.displayName)}</span>
            </div>
          </td>
          <td class="text-muted">${escapeHtml(it.path)}</td>
          <td><span class="badge bg-secondary-lt text-secondary">${escapeHtml(it.templateName)}</span></td>
          <td>${escapeHtml((it.languages || []).join(', ') || '—')}</td>
          <td class="text-muted">${it.updatedAt ? new Date(it.updatedAt).toLocaleDateString() : '—'}</td>
        </tr>
      `
        )
        .join('');

      tbody.querySelectorAll('.adv-search-row').forEach((row) => {
        row.addEventListener('click', () => {
          const id = row.getAttribute('data-item-id');
          const modalEl = document.getElementById('advancedSearchModal');
          window.bootstrap?.Modal?.getInstance(modalEl)?.hide();
          navigateTo(id, { source: 'advanced-search' });
        });
      });
    }

    if (pagWrap) pagWrap.classList.toggle('d-none', pagination.totalPages <= 1);
    if (pageInfoEl) pageInfoEl.textContent = `Trang ${pagination.page} / ${pagination.totalPages}`;
    if (btnPrev) btnPrev.disabled = !pagination.hasPrev;
    if (btnNext) btnNext.disabled = !pagination.hasNext;
  } catch (err) {
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-4">Lỗi kết nối tìm kiếm.</td></tr>';
  }
}

function initNavigateModals() {
  document.querySelectorAll('[data-links-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchLinksDirection(btn.getAttribute('data-links-dir'));
    });
  });

  document.getElementById('btnLinksLoadMore')?.addEventListener('click', () => {
    switchLinksDirection(linksInspectorState.direction, true);
  });

  document.getElementById('advancedSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runAdvancedSearch(1);
  });

  document.getElementById('btnAdvSearchReset')?.addEventListener('click', () => {
    document.getElementById('advancedSearchForm')?.reset();
    const locIdEl = document.getElementById('advSearchLocationId');
    if (locIdEl) locIdEl.value = '';
    runAdvancedSearch(1);
  });

  document.getElementById('btnAdvSearchPickLocation')?.addEventListener('click', () => {
    if (window.ItemPicker && typeof window.ItemPicker.open === 'function') {
      window.ItemPicker.open({
        title: 'Chọn nhánh giới hạn tìm kiếm',
        onSelect: (sel) => {
          if (sel) {
            document.getElementById('advSearchLocationId').value = sel._id || sel.id;
            document.getElementById('advSearchLocationDisplay').value = sel.path || sel.displayName || sel.name;
          }
        },
      });
    }
  });

  document.getElementById('btnAdvSearchClearLocation')?.addEventListener('click', () => {
    document.getElementById('advSearchLocationId').value = '';
    document.getElementById('advSearchLocationDisplay').value = '';
  });

  document.getElementById('btnAdvSearchPrev')?.addEventListener('click', () => {
    if (advSearchPage > 1) runAdvancedSearch(advSearchPage - 1);
  });

  document.getElementById('btnAdvSearchNext')?.addEventListener('click', () => {
    runAdvancedSearch(advSearchPage + 1);
  });
}

