/**
 * MediaBrowser - Lớp điều khiển giao diện Media Library (Dual-mode: Page & Modal)
 * Kế thừa toàn bộ hành vi và UX từ tài liệu tham chiếu /docs/modules/media-editor/
 */

import { compressImageClient } from '../utils/image-compressor.js';

export class MediaBrowser {
  constructor(rootEl, options = {}) {
    this.rootEl = typeof rootEl === 'string' ? document.getElementById(rootEl) : rootEl;
    if (!this.rootEl) return;

    this.isPicker = this.rootEl.dataset.isPicker === 'true';
    this.csrfToken =
      options.csrfToken ||
      this.rootEl?.dataset?.csrfToken ||
      document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ||
      '';

    this.currentFolder = null;
    this.currentFolderId = null;
    this.folderTree = [];
    this.folderMap = new Map();
    this.expandedFolderIds = new Set();
    this.assets = [];
    this.selectedAssets = new Map();
    this.activeAsset = null;
    this.isBulkMode = false;
    this.viewMode = this.isPicker ? 'grid' : (localStorage.getItem('tc_media_view_mode') || 'list');
    this.format = 'all';
    this.sort = 'created_at_desc';
    this.searchQuery = '';
    this.page = 1;
    this.limit = 40;
    this.totalCount = 0;
    this.isLoading = false;
    this.activeAltLang = 'en';
    this.cacheBustTimestamps = {};

    // Callbacks khi chạy ở chế độ Picker
    this.onSelect = options.onSelect || null;
    this.onAssetActive = options.onAssetActive || null;

    // Cache các phần tử DOM
    this.dom = {
      breadcrumbs: this.rootEl.querySelector('.js-media-breadcrumbs'),
      uploadTrigger: this.rootEl.querySelector('.js-upload-trigger'),
      fileInput: this.rootEl.querySelector('.js-file-input'),
      newFolderBtn: this.rootEl.querySelector('.js-new-folder-btn'),
      newFolderBtns: Array.from(this.rootEl.querySelectorAll('.js-new-folder-btn')),
      deleteFolderBtn: this.rootEl.querySelector('.js-delete-folder-btn'),
      viewModeBtns: Array.from(this.rootEl.querySelectorAll('.js-view-mode-btn')),
      toggleInspectorBtn: this.rootEl.querySelector('.js-toggle-inspector-btn'),
      inspectorCloseBtn: this.rootEl.querySelector('.js-inspector-close-btn'),
      quickFilterBtns: Array.from(this.rootEl.querySelectorAll('.js-quick-filter')),
      storageBar: this.rootEl.querySelector('.js-storage-bar'),
      storageLegend: this.rootEl.querySelector('.js-storage-legend'),
      storageTotalBadge: this.rootEl.querySelector('.js-storage-total-badge'),
      folderCardsSection: this.rootEl.querySelector('.js-folder-cards-section'),
      folderCardsGrid: this.rootEl.querySelector('.js-folder-cards-grid'),
      searchKbd: this.rootEl.querySelector('.media-search-kbd'),
      toggleBulkBtn: this.rootEl.querySelector('.js-toggle-bulk-mode'),
      refreshBtn: this.rootEl.querySelector('.js-refresh-btn'),
      syncCloudinaryBtn: this.rootEl.querySelector('.js-sync-cloudinary-btn'),
      syncDirectionSelect: this.rootEl.querySelector('.js-sync-direction-select'),
      formatFilter: this.rootEl.querySelector('.js-format-filter'),
      sortFilter: this.rootEl.querySelector('.js-sort-filter'),
      searchInput: this.rootEl.querySelector('.js-search-input'),
      searchClear: this.rootEl.querySelector('.js-search-clear'),
      progressContainer: this.rootEl.querySelector('.js-progress-container'),
      progressBar: this.rootEl.querySelector('.js-progress-bar'),
      progressLabel: this.rootEl.querySelector('.js-progress-label'),
      progressPercent: this.rootEl.querySelector('.js-progress-percent'),
      bulkBar: this.rootEl.querySelector('.js-bulk-bar'),
      bulkCount: this.rootEl.querySelector('.js-bulk-count'),
      bulkInsertBtn: this.rootEl.querySelector('.js-bulk-insert-btn'),
      bulkDeleteBtn: this.rootEl.querySelector('.js-bulk-delete-btn'),
      bulkClearBtn: this.rootEl.querySelector('.js-bulk-clear-btn'),
      folderTreeContainer: this.rootEl.querySelector('.js-folder-tree-container'),
      dropzoneContainer: this.rootEl.querySelector('.js-dropzone-container'),
      dropzoneOverlay: this.rootEl.querySelector('.js-dropzone-overlay'),
      grid: this.rootEl.querySelector('.js-media-grid'),
      emptyState: this.rootEl.querySelector('.js-empty-state'),
      emptyUploadBtn: this.rootEl.querySelector('.js-empty-upload-btn'),
      gridFooter: this.rootEl.querySelector('.js-grid-footer'),
      footerCount: this.rootEl.querySelector('.js-footer-count'),
      loadMoreBtn: this.rootEl.querySelector('.js-load-more-btn'),
      inspectorPanel: this.rootEl.querySelector('.js-inspector-panel'),
      inspectorEmpty: this.rootEl.querySelector('.js-inspector-empty'),
      inspectorContent: this.rootEl.querySelector('.js-inspector-content'),
      inspectorPreview: this.rootEl.querySelector('.js-inspector-preview'),
      inspectorFileIcon: this.rootEl.querySelector('.js-inspector-file-icon'),
      inspectorName: this.rootEl.querySelector('.js-inspector-name'),
      inspectorFormat: this.rootEl.querySelector('.js-inspector-format'),
      inspectorSize: this.rootEl.querySelector('.js-inspector-size'),
      inspectorDimensions: this.rootEl.querySelector('.js-inspector-dimensions'),
      inspectorDate: this.rootEl.querySelector('.js-inspector-date'),
      inspectorAlt: this.rootEl.querySelector('.js-inspector-alt'),
      inspectorAltLang: this.rootEl.querySelector('.js-inspector-alt-lang'),
      altLangBadge: this.rootEl.querySelector('.js-alt-lang-badge'),
      saveAltBtn: this.rootEl.querySelector('.js-inspector-save-alt'),
      usageContainer: this.rootEl.querySelector('.js-inspector-usage'),
      inspectorInsertBtn: this.rootEl.querySelector('.js-inspector-insert-btn'),
      inspectorRenameBtn: this.rootEl.querySelector('.js-inspector-rename-btn'),
      inspectorReplaceBtn: this.rootEl.querySelector('.js-inspector-replace-btn'),
      replaceFileInput: this.rootEl.querySelector('.js-replace-file-input'),
      inspectorViewBtn: this.rootEl.querySelector('.js-inspector-view-btn'),
      inspectorCopyBtn: this.rootEl.querySelector('.js-inspector-copy-btn'),
      inspectorDeleteBtn: this.rootEl.querySelector('.js-inspector-delete-btn')
    };
  }

  getCsrfToken() {
    return (
      this.csrfToken ||
      this.rootEl?.dataset?.csrfToken ||
      document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ||
      window._csrfToken ||
      ''
    );
  }

  async parseJsonResponse(res) {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = await res.text();
      let msg = `Server error (${res.status})`;
      if (text.includes('<title>')) {
        const m = text.match(/<title>(.*?)<\/title>/i);
        if (m && m[1]) msg = m[1].trim();
      }
      throw new Error(msg);
    }
    return await res.json();
  }

  /**
   * Khởi tạo và gắn các sự kiện
   */
  init() {
    this.bindEvents();
    this.updateViewModeButtons();
    if (!this.isPicker) {
      this.loadStorageStats();
    }
    this.loadFolders().then(() => {
      this.renderFolderCards();
      this.loadAssets();
    });
  }

  bindEvents() {
    // 1. Upload trigger & file input
    if (this.dom.uploadTrigger && this.dom.fileInput) {
      this.dom.uploadTrigger.addEventListener('click', () => this.dom.fileInput.click());
      this.dom.fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
          this.handleUpload(e.target.files);
          e.target.value = ''; // Reset input
        }
      });
    }

    if (this.dom.emptyUploadBtn && this.dom.fileInput) {
      this.dom.emptyUploadBtn.addEventListener('click', () => this.dom.fileInput.click());
    }

    // 2. Drag & Drop events
    if (this.dom.dropzoneContainer) {
      let dragCounter = 0;
      this.dom.dropzoneContainer.addEventListener('dragenter', (e) => {
        e.preventDefault();
        dragCounter++;
        if (this.dom.dropzoneOverlay) this.dom.dropzoneOverlay.classList.remove('d-none');
      });

      this.dom.dropzoneContainer.addEventListener('dragleave', (e) => {
        e.preventDefault();
        dragCounter--;
        if (dragCounter <= 0) {
          dragCounter = 0;
          if (this.dom.dropzoneOverlay) this.dom.dropzoneOverlay.classList.add('d-none');
        }
      });

      this.dom.dropzoneContainer.addEventListener('dragover', (e) => e.preventDefault());

      this.dom.dropzoneContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        dragCounter = 0;
        if (this.dom.dropzoneOverlay) this.dom.dropzoneOverlay.classList.add('d-none');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          this.handleUpload(e.dataTransfer.files);
        }
      });
    }

    // 3. New folder & Delete folder buttons
    if (this.dom.newFolderBtns && this.dom.newFolderBtns.length > 0) {
      this.dom.newFolderBtns.forEach((btn) => {
        btn.addEventListener('click', () => this.promptCreateFolder());
      });
    } else if (this.dom.newFolderBtn) {
      this.dom.newFolderBtn.addEventListener('click', () => this.promptCreateFolder());
    }

    if (this.dom.deleteFolderBtn) {
      this.dom.deleteFolderBtn.addEventListener('click', () => this.promptDeleteFolder());
    }

    // 3b. View Mode Switcher (List / Grid) & Collapsible Inspector
    if (this.dom.viewModeBtns && this.dom.viewModeBtns.length > 0) {
      this.dom.viewModeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-view') === 'grid' ? 'grid' : 'list';
          this.viewMode = mode;
          if (!this.isPicker) {
            try {
              localStorage.setItem('tc_media_view_mode', mode);
            } catch {}
          }
          this.updateViewModeButtons();
          this.renderGrid(false);
        });
      });
    }

    if (this.dom.toggleInspectorBtn && this.dom.inspectorPanel) {
      this.dom.toggleInspectorBtn.addEventListener('click', () => {
        this.dom.inspectorPanel.classList.toggle('d-none');
      });
    }

    if (this.dom.inspectorCloseBtn && this.dom.inspectorPanel) {
      this.dom.inspectorCloseBtn.addEventListener('click', () => {
        this.dom.inspectorPanel.classList.add('d-none');
      });
    }

    // 3c. Sidebar Quick Filters
    if (this.dom.quickFilterBtns && this.dom.quickFilterBtns.length > 0) {
      this.dom.quickFilterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const fmt = btn.getAttribute('data-format') || 'all';
          this.dom.quickFilterBtns.forEach((b) => b.classList.toggle('active', b === btn));
          this.format = fmt === 'images' ? 'all' : fmt;
          this.quickFilterMode = fmt;
          if (this.dom.formatFilter) {
            this.dom.formatFilter.value = fmt === 'pdf' ? 'pdf' : 'all';
          }
          this.page = 1;
          this.loadAssets();
        });
      });
    }

    // 3d. Keyboard shortcut "/" to focus media search
    if (!this.isPicker && this.dom.searchInput) {
      document.addEventListener('keydown', (e) => {
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const tag = (document.activeElement?.tagName || '').toLowerCase();
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;
          e.preventDefault();
          this.dom.searchInput.focus();
        }
      });
    }

    // 4. Filters & Sort
    if (this.dom.formatFilter) {
      this.dom.formatFilter.addEventListener('change', (e) => {
        this.format = e.target.value;
        this.page = 1;
        this.loadAssets();
      });
    }

    if (this.dom.sortFilter) {
      this.dom.sortFilter.addEventListener('change', (e) => {
        this.sort = e.target.value;
        this.page = 1;
        this.loadAssets();
      });
    }

    // 5. Search with Debounce (300ms)
    if (this.dom.searchInput) {
      let debounceTimer = null;
      this.dom.searchInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (this.dom.searchClear) {
          if (val) this.dom.searchClear.classList.remove('d-none');
          else this.dom.searchClear.classList.add('d-none');
        }

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          this.searchQuery = val;
          this.page = 1;
          this.loadAssets();
        }, 300);
      });
    }

    if (this.dom.searchClear) {
      this.dom.searchClear.addEventListener('click', () => {
        this.dom.searchInput.value = '';
        this.dom.searchClear.classList.add('d-none');
        this.searchQuery = '';
        this.page = 1;
        this.loadAssets();
      });
    }

    // 6. Bulk mode & Selection
    if (this.dom.toggleBulkBtn) {
      this.dom.toggleBulkBtn.addEventListener('click', () => this.toggleBulkMode());
    }

    if (this.dom.bulkClearBtn) {
      this.dom.bulkClearBtn.addEventListener('click', () => this.clearSelection());
    }

    if (this.dom.bulkDeleteBtn) {
      this.dom.bulkDeleteBtn.addEventListener('click', () => this.handleBulkDelete());
    }

    if (this.dom.bulkInsertBtn) {
      this.dom.bulkInsertBtn.addEventListener('click', () => this.handleBulkInsert());
    }

    // 7. Refresh button
    if (this.dom.refreshBtn) {
      this.dom.refreshBtn.addEventListener('click', () => {
        this.loadFolders();
        this.loadAssets();
      });
    }

    // 7.1 Sync Cloudinary (Pull / Push / Both)
    if (this.dom.syncCloudinaryBtn) {
      this.dom.syncCloudinaryBtn.addEventListener('click', async () => {
        const direction = this.dom.syncDirectionSelect?.value || 'both';
        let confirmMsg = 'Bạn có muốn đồng bộ 2 chiều giữa Cloudinary và CMS không?';
        if (direction === 'pull') {
          confirmMsg = 'Bạn có muốn kéo toàn bộ tài nguyên từ Cloudinary về CMS không?';
        } else if (direction === 'push') {
          confirmMsg = 'Bạn có muốn đẩy từ CMS lên Cloudinary (đảm bảo thư mục và dọn dẹp các ảnh đã xóa trên CMS) không?';
        }

        if (!(await window.tcConfirm({
          title: 'Đồng bộ Cloudinary',
          message: confirmMsg,
          variant: 'info',
          confirmText: 'Đồng bộ ngay',
        }))) return;
        this.dom.syncCloudinaryBtn.disabled = true;
        this.dom.syncCloudinaryBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Syncing...';
        try {
          const res = await fetch('/api/media/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'X-CSRF-Token': this.getCsrfToken(),
              'CSRF-Token': this.getCsrfToken()
            },
            body: JSON.stringify({ direction })
          });
          const data = await this.parseJsonResponse(res);
          if (data.success) {
            if (direction === 'both') {
              const pull = data.report?.pull || {};
              const push = data.report?.push || {};
              this.showToast(`Đồng bộ 2 chiều thành công! Tạo mới: ${pull.created || 0}, Cập nhật: ${pull.updated || 0}, Dọn dẹp Cloudinary: ${push.purged || 0}`);
            } else if (direction === 'pull') {
              this.showToast(`Đồng bộ Pull thành công! Tạo mới: ${data.report?.created || 0}, Cập nhật: ${data.report?.updated || 0}`);
            } else if (direction === 'push') {
              this.showToast(`Đồng bộ Push thành công! Đã dọn dẹp trên Cloudinary: ${data.report?.purged || 0}, Thư mục tạo: ${data.report?.foldersCreated || 0}`);
            }
            await this.loadFolders();
            await this.loadAssets();
          } else {
            window.tcNotify(data.message || 'Lỗi khi đồng bộ từ Cloudinary.', 'danger');
          }
        } catch (err) {
          window.tcNotify(`Đồng bộ thất bại: ${err.message}`, 'danger');
        } finally {
          this.dom.syncCloudinaryBtn.disabled = false;
          this.dom.syncCloudinaryBtn.innerHTML = '<i class="ti ti-refresh me-1"></i> Sync';
        }
      });
    }

    // 8. Load More button
    if (this.dom.loadMoreBtn) {
      this.dom.loadMoreBtn.addEventListener('click', () => {
        this.page++;
        this.loadAssets(true);
      });
    }

    // 9. Inspector controls
    if (this.dom.inspectorCopyBtn) {
      this.dom.inspectorCopyBtn.addEventListener('click', () => {
        if (!this.activeAsset) return;
        const url = this.activeAsset.secure_url || this.activeAsset.url || `${window.location.origin}/media/file/${this.activeAsset._id}`;
        navigator.clipboard.writeText(url).then(() => {
          this.showToast('Copied file URL to clipboard!');
        });
      });
    }

    if (this.dom.inspectorDeleteBtn) {
      this.dom.inspectorDeleteBtn.addEventListener('click', async () => {
        if (!this.activeAsset) return;
        const ok = await window.tcConfirm({
          title: 'Xóa tệp Media',
          message: `Bạn có chắc chắn muốn xóa "${this.activeAsset.displayName}"?`,
          variant: 'danger',
          confirmText: 'Xóa tệp',
        });
        if (ok) {
          this.deleteSingleAsset(this.activeAsset._id);
        }
      });
    }

    if (this.dom.inspectorRenameBtn) {
      this.dom.inspectorRenameBtn.addEventListener('click', async () => {
        if (!this.activeAsset) return;
        const currentName = this.activeAsset.displayName || this.activeAsset.name;
        const newName = await window.tcPrompt({
          title: 'Đổi tên tệp Media',
          message: 'Nhập tên hiển thị mới cho tệp:',
          defaultValue: currentName,
          placeholder: 'Tên hiển thị...',
          confirmText: 'Lưu tên mới',
        });
        if (!newName || !newName.trim() || newName.trim() === currentName) return;

        try {
          const res = await fetch(`/api/media/${this.activeAsset._id}/rename`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'X-CSRF-Token': this.getCsrfToken(),
              'CSRF-Token': this.getCsrfToken()
            },
            body: JSON.stringify({ displayName: newName.trim() })
          });
          const data = await this.parseJsonResponse(res);
          if (data.success) {
            this.showToast('Asset renamed successfully.');
            this.activeAsset.displayName = data.media?.displayName || newName.trim();
            this.renderInspector(this.activeAsset);
            this.loadAssets();
          } else {
            window.tcNotify(data.message || 'Không thể đổi tên tệp.', 'danger');
          }
        } catch (err) {
          console.error('Error renaming asset:', err);
        }
      });
    }

    if (this.dom.inspectorReplaceBtn && this.dom.replaceFileInput) {
      this.dom.inspectorReplaceBtn.addEventListener('click', () => {
        if (!this.activeAsset) return;
        this.dom.replaceFileInput.click();
      });

      this.dom.replaceFileInput.addEventListener('change', async (e) => {
        if (!e.target.files || e.target.files.length === 0 || !this.activeAsset) return;
        const file = e.target.files[0];
        e.target.value = '';

        if (!(await window.tcConfirm({
          title: 'Thay thế tệp Media',
          message: `Thay thế "${this.activeAsset.displayName}" bằng tệp mới "${file.name}"?`,
          variant: 'warning',
          confirmText: 'Thay thế tệp',
        }))) {
          return;
        }

        try {
          this.showProgress(30, 'Uploading replacement file...');
          const formData = new FormData();
          formData.append('file', file);

          const res = await fetch(`/api/media/${this.activeAsset._id}/replace`, {
            method: 'POST',
            headers: {
              'Accept': 'application/json',
              'X-CSRF-Token': this.getCsrfToken(),
              'CSRF-Token': this.getCsrfToken()
            },
            body: formData
          });

          this.hideProgress();
          const data = await this.parseJsonResponse(res);
          if (data.success) {
            this.showToast('File replaced successfully.');
            const assetId = this.activeAsset._id;
            this.cacheBustTimestamps[assetId] = Date.now();
            this.activeAsset = data.media;

            // Cập nhật ngay lập tức card ảnh trên DOM nếu đang hiển thị
            const activeCardImg = this.dom.grid.querySelector(`.media-card[data-id="${assetId}"] .card-thumb-img`);
            if (activeCardImg) {
              const cbTime = this.cacheBustTimestamps[assetId];
              const newThumb = data.media.thumbnailUrl || data.media.secure_url;
              activeCardImg.src = `${newThumb}${newThumb.includes('?') ? '&' : '?'}_t=${cbTime}`;
            }

            this.renderInspector(this.activeAsset);
            await this.loadAssets();
          } else {
            window.tcNotify(data.message || 'Không thể thay thế tệp.', 'danger');
          }
        } catch (err) {
          this.hideProgress();
          console.error('Error replacing file:', err);
          window.tcNotify('Lỗi khi thay thế tệp.', 'danger');
        }
      });
    }

    if (this.dom.inspectorInsertBtn) {
      this.dom.inspectorInsertBtn.addEventListener('click', () => {
        if (this.activeAsset) {
          this.insertSingleAsset(this.activeAsset);
        }
      });
    }

    if (this.dom.inspectorAltLang) {
      this.dom.inspectorAltLang.addEventListener('change', (e) => {
        this.activeAltLang = e.target.value;
        if (this.dom.altLangBadge) this.dom.altLangBadge.textContent = this.activeAltLang;
        this.updateInspectorAltInput();
      });
    }

    if (this.dom.saveAltBtn) {
      this.dom.saveAltBtn.addEventListener('click', () => this.saveAltText());
    }
  }

  /**
   * Tải danh sách cây thư mục (hỗ trợ phân cấp đệ quy)
   */
  async loadFolders() {
    try {
      const res = await fetch('/api/media/folders?recursive=true');
      const data = await res.json();
      if (data.success) {
        this.folderTree = data.folders || [];
        this.buildFolderMap();
        this.renderFolderTree();
      }
    } catch (err) {
      console.error('Error loading folders:', err);
    }
  }

  buildFolderMap() {
    this.folderMap = new Map();
    let rootNode = null;

    for (const f of this.folderTree) {
      this.folderMap.set(f._id, { ...f, children: [] });
      if (!f.parentId || f.path === '/root/media library' || f.path === '/root/media library') {
        rootNode = this.folderMap.get(f._id);
      }
    }

    for (const f of this.folderTree) {
      if (f.parentId && this.folderMap.has(f.parentId)) {
        this.folderMap.get(f.parentId).children.push(this.folderMap.get(f._id));
      }
    }

    // Luôn mở rộng root node theo mặc định
    if (rootNode) {
      this.expandedFolderIds.add(rootNode._id);
    }
  }

  renderFolderTree() {
    if (!this.dom.folderTreeContainer) return;

    let rootNode = null;
    for (const [, node] of this.folderMap) {
      if (!node.parentId || node.path === '/root/media library' || node.path === '/root/media library') {
        rootNode = node;
        break;
      }
    }

    let html = '';
    if (rootNode) {
      html = this.renderFolderNode(rootNode, 0);
    } else {
      html = `
        <div class="tree-item ${!this.currentFolderId ? 'active' : ''}" data-folder-id="">
          <i class="ti ti-folder text-primary"></i>
          <span class="tree-name">Media Library</span>
          <span class="badge bg-secondary-lt tree-root-badge">Root</span>
        </div>
      `;
    }

    this.dom.folderTreeContainer.innerHTML = html;

    // Gắn sự kiện click mở/thu gọn chevron
    this.dom.folderTreeContainer.querySelectorAll('.js-tree-toggle').forEach((toggle) => {
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const nodeId = toggle.dataset.nodeId;
        if (this.expandedFolderIds.has(nodeId)) {
          this.expandedFolderIds.delete(nodeId);
        } else {
          this.expandedFolderIds.add(nodeId);
        }
        this.renderFolderTree();
      });
    });

    // Gắn sự kiện click chọn node thư mục & kéo thả tệp tin vào thư mục con
    this.dom.folderTreeContainer.querySelectorAll('.tree-item').forEach((item) => {
      item.addEventListener('click', () => {
        const folderId = item.dataset.folderId || null;
        this.selectFolder(folderId);
      });

      // Kéo thả trực tiếp vào node thư mục
      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        item.classList.add('drag-over');
      });

      item.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        item.classList.remove('drag-over');
      });

      item.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        item.classList.remove('drag-over');
        const folderId = item.dataset.folderId || null;
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          this.selectFolder(folderId);
          this.handleUpload(e.dataTransfer.files, folderId);
        }
      });
    });
  }

  renderFolderNode(node, depth = 0, siblingIndex = 0) {
    const isRoot = !node.parentId || String(node.path || '').toLowerCase() === '/root/media library';
    const folderId = isRoot ? '' : node._id;
    const isActive = (this.currentFolderId || '') === folderId;
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = this.expandedFolderIds.has(node._id);

    const folderColors = ['#14b8a6', '#6366f1', '#ec4899', '#3b82f6', '#f59e0b'];
    const color = folderColors[siblingIndex % folderColors.length];
    const label = node.displayName || node.name || 'Thư mục';

    let html = '';
    if (isRoot) {
      html += `
        <div class="tree-item media-tree-root ${isActive ? 'active' : ''}" data-folder-id="${folderId}">
          <span class="flex items-center gap-2.5 min-w-0">
            <i class="ti ti-cloud text-base text-slate-600 dark:text-slate-300"></i>
            <span class="tree-name truncate font-semibold" title="${label}">${label}</span>
          </span>
          ${
            hasChildren
              ? `<span class="tree-expander js-tree-toggle text-slate-400" data-node-id="${node._id}" title="${isExpanded ? 'Thu gọn' : 'Mở rộng'}">
                   <i class="ti ti-chevron-${isExpanded ? 'up' : 'down'} text-xs"></i>
                 </span>`
              : ''
          }
        </div>
      `;
    } else {
      html += `
        <div class="media-tree-branch">
          <div class="tree-item media-tree-child ${isActive ? 'active' : ''}" data-folder-id="${folderId}">
            <i class="ti ti-folder text-base flex-shrink-0" style="color:${color};"></i>
            <span class="tree-name truncate" title="${label}">${label}</span>
            ${
              hasChildren
                ? `<span class="tree-expander js-tree-toggle ms-auto text-slate-400" data-node-id="${node._id}" title="${isExpanded ? 'Thu gọn' : 'Mở rộng'}">
                     <i class="ti ti-chevron-${isExpanded ? 'up' : 'down'} text-xs"></i>
                   </span>`
                : ''
            }
          </div>
      `;
    }

    if (hasChildren && isExpanded) {
      html += `<div class="media-tree-children">`;
      node.children.forEach((child, idx) => {
        html += this.renderFolderNode(child, depth + 1, idx);
      });
      html += `</div>`;
    }

    if (!isRoot) {
      html += `</div>`;
    }

    return html;
  }

  selectFolder(folderId) {
    this.currentFolderId = folderId || null;
    this.currentFolder = (folderId && this.folderMap) ? this.folderMap.get(folderId) : null;
    this.page = 1;
    this.clearSelection();

    // Hiện/ẩn nút Delete Folder (chỉ hiện khi đang ở thư mục con)
    if (this.dom.deleteFolderBtn) {
      if (this.currentFolderId) {
        this.dom.deleteFolderBtn.classList.remove('d-none');
      } else {
        this.dom.deleteFolderBtn.classList.add('d-none');
      }
    }

    // Đảm bảo tổ tiên của folder được mở rộng trong cây
    if (this.currentFolder && this.currentFolder.ancestors) {
      for (const ancId of this.currentFolder.ancestors) {
        this.expandedFolderIds.add(ancId.toString());
      }
    }

    this.renderFolderTree();
    this.renderFolderCards();
    this.loadAssets();
  }

  updateViewModeButtons() {
    if (!this.dom.viewModeBtns) return;
    this.dom.viewModeBtns.forEach((btn) => {
      const isAct = btn.getAttribute('data-view') === this.viewMode;
      btn.classList.toggle('btn-dark', isAct);
      btn.classList.toggle('btn-outline-secondary', !isAct);
    });
  }

  async loadStorageStats() {
    if (!this.dom.storageBar || !this.dom.storageLegend) return;
    try {
      const res = await fetch('/api/media/stats');
      const json = await this.parseJsonResponse(res);
      if (!json.success || !json.data) return;
      const { provider, totalFiles, totalFolders, totalBytes, breakdown } = json.data;

      // Sync Sidebar Storage Provider widget & page subtitle
      const syncBox = this.rootEl.querySelector('.js-cloudinary-sync-box');
      const providerBadge = this.rootEl.querySelector('.js-storage-provider-badge');
      const providerTitle = this.rootEl.querySelector('.js-storage-provider-title');
      const providerDesc = this.rootEl.querySelector('.js-storage-provider-desc');
      const subtitleEl = this.rootEl.querySelector('.js-media-subtitle');

      if (provider && provider !== 'cloudinary') {
        if (syncBox) syncBox.classList.add('d-none');
        if (providerBadge) providerBadge.classList.remove('d-none');
        if (provider === 's3') {
          if (providerTitle) providerTitle.innerHTML = '<i class="ti ti-database-share text-indigo-500"></i> MinIO / S3 Storage';
          if (providerDesc) providerDesc.innerHTML = 'Object Storage (Docker / S3) · URL <code class="text-[10px]">/media/*</code>';
          if (subtitleEl) subtitleEl.textContent = 'Quản lý hình ảnh, tài liệu và thư mục tập trung trên Docker MinIO / S3 Storage.';
        } else {
          if (providerTitle) providerTitle.innerHTML = '<i class="ti ti-server text-emerald-500"></i> Local Storage';
          if (providerDesc) providerDesc.innerHTML = 'Lưu trữ trực tiếp trên máy chủ · URL <code class="text-[10px]">/media/*</code>';
          if (subtitleEl) subtitleEl.textContent = 'Quản lý hình ảnh, tài liệu và thư mục tập trung trên Local Storage.';
        }
      } else {
        if (syncBox) syncBox.classList.remove('d-none');
        if (providerBadge) providerBadge.classList.add('d-none');
      }

      if (this.dom.storageTotalBadge) {
        this.dom.storageTotalBadge.innerHTML = `<i class="ti ti-database me-1"></i> ${totalFiles} tệp · ${totalFolders} thư mục · ${this.formatBytes(totalBytes)}`;
      }

      this.dom.storageLegend.innerHTML = (breakdown || [])
        .map(
          (b) => `
          <div class="flex items-start gap-2">
            <span class="media-legend-dot mt-1 flex-shrink-0" style="background:${b.color};"></span>
            <div class="min-w-0">
              <div class="font-semibold text-slate-700 dark:text-slate-200 truncate">${b.label}</div>
              <div class="text-[11px] text-slate-400 font-mono">${this.formatBytes(b.bytes)} · ${b.count} tệp (${b.percent}%)</div>
            </div>
          </div>`
        )
        .join('');

      const nonZero = (breakdown || []).filter((b) => b.percent > 0 || b.count > 0);
      if (nonZero.length === 0) {
        this.dom.storageBar.innerHTML = '<div style="width:100%;background:#e2e8f0;"></div>';
      } else {
        this.dom.storageBar.innerHTML = nonZero
          .map((b) => {
            const w = Math.max(b.percent, b.count > 0 ? 4 : 0);
            return `<div title="${b.label}: ${this.formatBytes(b.bytes)} (${b.count} tệp)" style="width:${w}%;background:${b.color};"></div>`;
          })
          .join('');
      }
    } catch {
      // Non-blocking stats widget
    }
  }

  renderFolderCards() {
    if (this.isPicker || !this.dom.folderCardsSection || !this.dom.folderCardsGrid) return;

    let childFolders = [];
    if (this.currentFolderId && this.folderMap && this.folderMap.has(this.currentFolderId)) {
      const currNode = this.folderMap.get(this.currentFolderId);
      childFolders = Array.isArray(currNode.children) ? currNode.children : [];
    } else if (this.folderMap && this.folderMap.size > 0) {
      let rootNode = null;
      for (const [, node] of this.folderMap) {
        if (!node.parentId || String(node.path || '').toLowerCase() === '/root/media library') {
          rootNode = node;
          break;
        }
      }
      childFolders = rootNode && Array.isArray(rootNode.children) ? rootNode.children : [];
    }

    if (!childFolders || childFolders.length === 0) {
      this.dom.folderCardsSection.classList.add('d-none');
      this.dom.folderCardsGrid.innerHTML = '';
      return;
    }

    this.dom.folderCardsSection.classList.remove('d-none');
    this.dom.folderCardsGrid.innerHTML = childFolders
      .map((f) => {
        const subCount = Array.isArray(f.children) ? f.children.length : 0;
        const name = f.displayName || f.name || 'Thư mục';
        return `
          <button type="button" class="media-folder-card js-folder-card-btn text-left" data-folder-id="${f._id}">
            <div class="media-folder-visual">
              <div class="media-folder-icon-3d">
                <i class="ti ti-folder-filled"></i>
              </div>
            </div>
            <div class="mt-3">
              <div class="text-xs font-bold text-slate-900 dark:text-white truncate" title="${name}">${name}</div>
              <div class="text-[11px] text-slate-400 mt-0.5">Thư mục${subCount > 0 ? ` · ${subCount} thư mục con` : ''}</div>
            </div>
          </button>`;
      })
      .join('');

    this.dom.folderCardsGrid.querySelectorAll('.js-folder-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.getAttribute('data-folder-id');
        if (fid) this.selectFolder(fid);
      });
    });
  }

  updateBreadcrumbs(crumbs = null) {
    if (!this.dom.breadcrumbs) return;

    if (!crumbs || crumbs.length === 0) {
      if (this.currentFolder && this.folderMap && this.folderMap.has(this.currentFolderId)) {
        const chain = [];
        let curr = this.folderMap.get(this.currentFolderId);
        while (curr) {
          chain.unshift(curr);
          curr = curr.parentId ? this.folderMap.get(curr.parentId) : null;
        }
        crumbs = chain;
      }
    }

    if (!crumbs || crumbs.length === 0) {
      this.dom.breadcrumbs.innerHTML = `
        <span class="breadcrumb-item active"><i class="ti ti-folder text-primary me-1"></i> Media Library</span>
      `;
      return;
    }

    // Filter out /root if included by API before /root/media library
    const filteredCrumbs = crumbs.filter((c) => {
      const p = (c.path || '').toLowerCase().trim();
      return p !== '/root' && p !== '/';
    });

    const displayCrumbs = filteredCrumbs.length > 0 ? filteredCrumbs : crumbs;

    let html = '';
    displayCrumbs.forEach((crumb, index) => {
      const isLast = index === displayCrumbs.length - 1;
      const p = (crumb.path || '').toLowerCase().trim();
      const isRoot = p === '/root/media library' || (index === 0 && !crumb._id);
      const cId = isRoot ? '' : (crumb._id || '');
      const label = isRoot ? 'Media Library' : (crumb.displayName || crumb.name || 'Thư mục');

      if (index > 0) {
        html += '<span class="breadcrumb-separator text-slate-300 dark:text-slate-600 mx-1.5">/</span>';
      }

      if (isLast) {
        html += `<span class="breadcrumb-item active fw-semibold text-slate-900 dark:text-white">${label}</span>`;
      } else {
        html += `<span class="breadcrumb-item js-crumb cursor-pointer text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition" data-folder-id="${cId}">${label}</span>`;
      }
    });

    this.dom.breadcrumbs.innerHTML = html;

    this.dom.breadcrumbs.querySelectorAll('.js-crumb').forEach((crumb) => {
      crumb.addEventListener('click', () => this.selectFolder(crumb.dataset.folderId || null));
    });
  }

  /**
   * Tải danh sách assets
   */
  async loadAssets(append = false) {
    if (this.isLoading) return;
    this.isLoading = true;

    try {
      const params = new URLSearchParams({
        page: this.page,
        limit: this.limit,
        format: this.format,
        sort: this.sort
      });

      if (this.currentFolderId) params.append('folderId', this.currentFolderId);
      if (this.searchQuery) params.append('q', this.searchQuery);

      const res = await fetch(`/api/media/assets?${params.toString()}`);
      const data = await res.json();

      if (data.success) {
        this.totalCount = data.pagination?.totalCount || 0;
        if (append) {
          this.assets.push(...(data.assets || []));
        } else {
          this.assets = data.assets || [];
        }
        if (data.breadcrumbs) {
          this.updateBreadcrumbs(data.breadcrumbs);
        } else {
          this.updateBreadcrumbs();
        }
        this.renderGrid(append);
      }
    } catch (err) {
      console.error('Error loading assets:', err);
    } finally {
      this.isLoading = false;
    }
  }

  renderGrid(append = false) {
    if (!this.dom.grid) return;

    let visibleAssets = this.assets;
    if (this.quickFilterMode === 'images') {
      visibleAssets = this.assets.filter(
        (a) =>
          a.fileDetails?.mimeType?.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(a.displayName || a.name || '')
      );
    }

    if (visibleAssets.length === 0) {
      this.dom.grid.innerHTML = '';
      this.dom.grid.className = 'media-assets-container js-media-grid flex-1';
      if (this.dom.emptyState) this.dom.emptyState.classList.remove('d-none');
      if (this.dom.gridFooter) this.dom.gridFooter.classList.add('d-none');
      this.clearInspector();
      return;
    }

    if (this.dom.emptyState) this.dom.emptyState.classList.add('d-none');
    if (this.dom.gridFooter) this.dom.gridFooter.classList.remove('d-none');

    if (this.viewMode === 'list') {
      this.dom.grid.className = 'media-assets-container js-media-grid media-list-wrapper flex-1';
      this.dom.grid.innerHTML = this.renderListTableHtml(visibleAssets);
    } else {
      this.dom.grid.className = 'media-assets-container js-media-grid media-grid-modern flex-1';
      this.dom.grid.innerHTML = visibleAssets.map((a) => this.renderCardHtml(a)).join('');
    }

    if (this.dom.footerCount) {
      this.dom.footerCount.textContent = `Hiển thị ${visibleAssets.length} / ${this.totalCount} tệp`;
    }

    if (this.dom.loadMoreBtn) {
      if (this.assets.length < this.totalCount) {
        this.dom.loadMoreBtn.classList.remove('d-none');
      } else {
        this.dom.loadMoreBtn.classList.add('d-none');
      }
    }

    this.bindCardEvents();

    // Only auto-select first asset in Modal Picker mode (keep Standalone List View wide until user clicks)
    if (this.isPicker && !append && visibleAssets.length > 0 && !this.activeAsset) {
      this.selectAsset(visibleAssets[0]);
    }
  }

  renderListTableHtml(assets) {
    const rows = assets
      .map((asset) => {
        const isSelected = this.selectedAssets.has(asset._id);
        const isActive = this.activeAsset && this.activeAsset._id === asset._id;
        const isImg =
          asset.fileDetails?.mimeType?.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(asset.displayName || asset.name || '');
        let directUrl = asset.secure_url || asset.url || `/media/file/${asset._id}`;
        let thumbUrl = asset.thumbnailUrl || directUrl;
        const cb = this.cacheBustTimestamps[asset._id] || (asset.updatedAt ? new Date(asset.updatedAt).getTime() : null);
        if (cb) {
          thumbUrl = `${thumbUrl}${thumbUrl.includes('?') ? '&' : '?'}_t=${cb}`;
          directUrl = `${directUrl}${directUrl.includes('?') ? '&' : '?'}_t=${cb}`;
        }
        const ext = (asset.fileDetails?.extension || asset.format || 'FILE').toUpperCase();
        const sizeStr = this.formatBytes(asset.fileDetails?.fileSize || asset.bytes || 0);
        const dims = asset.fileDetails?.width && asset.fileDetails?.height ? `${asset.fileDetails.width}×${asset.fileDetails.height}` : '';
        const dateStr = asset.createdAt ? new Date(asset.createdAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
        const title = asset.displayName || asset.name || 'Untitled';

        return `
          <tr class="js-media-item media-list-row ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}" data-id="${asset._id}">
            <td class="ps-4" style="width: 38px;">
              <input type="checkbox" class="form-check-input js-card-checkbox m-0" ${isSelected ? 'checked' : ''} />
            </td>
            <td>
              <div class="flex items-center gap-3 min-w-0">
                <div class="media-list-thumb flex-shrink-0">
                  ${
                    isImg
                      ? `<img src="${thumbUrl}" alt="${title}" loading="lazy" class="w-full h-full object-cover" />`
                      : `<i class="ti ti-file-description text-lg text-indigo-500"></i>`
                  }
                </div>
                <div class="min-w-0">
                  <div class="font-semibold text-slate-900 dark:text-white truncate max-w-xs sm:max-w-md" title="${title}">${title}</div>
                  ${dims ? `<div class="text-[11px] font-mono text-slate-400">${dims} px</div>` : ''}
                </div>
              </div>
            </td>
            <td class="text-slate-500 dark:text-slate-400 whitespace-nowrap">${dateStr}</td>
            <td><span class="badge bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]">${ext}</span></td>
            <td class="font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">${sizeStr}</td>
            <td class="text-end pe-4 whitespace-nowrap">
              <button type="button" class="btn btn-xs btn-ghost-secondary js-row-copy-url rounded-lg" data-url="${directUrl}" title="Copy URL">
                <i class="ti ti-copy"></i>
              </button>
              <a href="${directUrl}" target="_blank" rel="noopener" class="btn btn-xs btn-ghost-secondary rounded-lg" title="Mở tệp gốc" onclick="event.stopPropagation()">
                <i class="ti ti-external-link"></i>
              </a>
            </td>
          </tr>`;
      })
      .join('');

    return `
      <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        <div class="table-responsive">
          <table class="table table-vcenter table-hover media-list-table text-xs mb-0">
            <thead>
              <tr>
                <th class="ps-4" style="width: 38px;"></th>
                <th>Tên tệp</th>
                <th>Ngày tải lên</th>
                <th>Định dạng</th>
                <th>Dung lượng</th>
                <th class="text-end pe-4">Thao tác</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }

  renderCardHtml(asset) {
    const isSelected = this.selectedAssets.has(asset._id);
    const isActive = this.activeAsset && this.activeAsset._id === asset._id;
    const isImg =
      asset.fileDetails?.mimeType?.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(asset.displayName || asset.name || '');
    let directUrl = asset.secure_url || asset.url || `/media/file/${asset._id}`;
    let thumbUrl = asset.thumbnailUrl || directUrl;

    const cb = this.cacheBustTimestamps[asset._id] || (asset.updatedAt ? new Date(asset.updatedAt).getTime() : null);
    if (cb) {
      thumbUrl = `${thumbUrl}${thumbUrl.includes('?') ? '&' : '?'}_t=${cb}`;
      directUrl = `${directUrl}${directUrl.includes('?') ? '&' : '?'}_t=${cb}`;
    }

    const ext = (asset.fileDetails?.extension || asset.format || '').toUpperCase();
    const sizeStr = this.formatBytes(asset.fileDetails?.fileSize || asset.bytes || 0);
    const title = asset.displayName || asset.name || 'Untitled';

    return `
      <div class="js-media-item media-grid-card ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}" data-id="${asset._id}">
        <div class="media-grid-thumb">
          ${
            isImg
              ? `<img src="${thumbUrl}" alt="${title}" class="w-full h-full object-cover" loading="lazy" />`
              : `<div class="text-4xl text-slate-400"><i class="ti ti-file-description"></i></div>`
          }
          <span class="media-grid-badge">${ext}</span>
          <div class="media-grid-check ${this.isBulkMode ? '' : 'd-none'}">
            <input type="checkbox" class="form-check-input js-card-checkbox m-0" ${isSelected ? 'checked' : ''} />
          </div>
        </div>
        <div class="p-2.5">
          <div class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" title="${title}">${title}</div>
          <div class="text-[11px] text-slate-400 font-mono mt-0.5">${sizeStr}</div>
        </div>
      </div>
    `;
  }

  bindCardEvents() {
    this.dom.grid.querySelectorAll('.js-media-item').forEach((card) => {
      const id = card.dataset.id;
      const asset = this.assets.find((a) => a._id === id);
      if (!asset) return;

      // Click: Chọn xem chi tiết (Single Click)
      card.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('.js-row-copy-url');
        if (copyBtn) {
          e.stopPropagation();
          const url = copyBtn.getAttribute('data-url') || '';
          if (url && navigator.clipboard) {
            navigator.clipboard.writeText(url).then(() => {
              if (typeof window.showAdminToast === 'function') {
                window.showAdminToast('Đã copy đường dẫn tệp!', 'success');
              }
            });
          }
          return;
        }
        if (e.target.classList.contains('js-card-checkbox')) {
          this.toggleAssetSelection(asset, e.target.checked);
          return;
        }

        if (this.isBulkMode) {
          const checkbox = card.querySelector('.js-card-checkbox');
          if (checkbox) {
            checkbox.checked = !checkbox.checked;
            this.toggleAssetSelection(asset, checkbox.checked);
          }
        }

        this.selectAsset(asset);
      });

      // Double Click: Chèn ảnh nếu ở chế độ Picker, hoặc mở xem file gốc nếu standalone
      card.addEventListener('dblclick', () => {
        if (this.isPicker) {
          this.insertSingleAsset(asset);
        } else {
          const viewUrl = asset.secure_url || asset.url || `/media/file/${asset._id}`;
          window.open(viewUrl, '_blank');
        }
      });
    });
  }

  selectAsset(asset) {
    this.activeAsset = asset;

    // Auto-open collapsible inspector when user clicks an asset
    if (this.dom.inspectorPanel && this.dom.inspectorPanel.classList.contains('d-none')) {
      this.dom.inspectorPanel.classList.remove('d-none');
    }

    // Highlight card or row
    this.dom.grid.querySelectorAll('.js-media-item').forEach((c) => {
      if (c.dataset.id === asset._id) c.classList.add('active');
      else c.classList.remove('active');
    });

    this.renderInspector(asset);

    if (typeof this.onAssetActive === 'function') {
      this.onAssetActive(asset);
    }
  }

  renderInspector(asset) {
    if (!this.dom.inspectorContent) return;

    if (this.dom.inspectorEmpty) this.dom.inspectorEmpty.classList.add('d-none');
    this.dom.inspectorContent.classList.remove('d-none');

    const isImg =
      asset.fileDetails?.mimeType?.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(asset.displayName || asset.name);
    let fileUrl = asset.secure_url || asset.url || `/media/file/${asset._id}`;
    let thumbUrl = asset.thumbnailUrl || fileUrl;

    const cb = this.cacheBustTimestamps[asset._id] || (asset.updatedAt ? new Date(asset.updatedAt).getTime() : null);
    if (cb) {
      if (fileUrl) fileUrl = `${fileUrl}${fileUrl.includes('?') ? '&' : '?'}_t=${cb}`;
      if (thumbUrl) thumbUrl = `${thumbUrl}${thumbUrl.includes('?') ? '&' : '?'}_t=${cb}`;
    }

    if (isImg) {
      if (this.dom.inspectorPreview) {
        this.dom.inspectorPreview.dataset.triedFallback = '';
        this.dom.inspectorPreview.onerror = () => {
          if (thumbUrl && this.dom.inspectorPreview.src !== thumbUrl && !this.dom.inspectorPreview.dataset.triedFallback) {
            this.dom.inspectorPreview.dataset.triedFallback = '1';
            this.dom.inspectorPreview.src = thumbUrl;
          } else {
            this.dom.inspectorPreview.classList.add('d-none');
            if (this.dom.inspectorFileIcon) {
              this.dom.inspectorFileIcon.innerHTML = '🖼️';
              this.dom.inspectorFileIcon.classList.remove('d-none');
            }
          }
        };
        const initialSrc = fileUrl || thumbUrl;
        if (initialSrc) {
          this.dom.inspectorPreview.src = initialSrc;
          this.dom.inspectorPreview.classList.remove('d-none');
          if (this.dom.inspectorFileIcon) this.dom.inspectorFileIcon.classList.add('d-none');
        } else {
          this.dom.inspectorPreview.classList.add('d-none');
          if (this.dom.inspectorFileIcon) {
            this.dom.inspectorFileIcon.innerHTML = '🖼️';
            this.dom.inspectorFileIcon.classList.remove('d-none');
          }
        }
      }
    } else {
      if (this.dom.inspectorPreview) this.dom.inspectorPreview.classList.add('d-none');
      if (this.dom.inspectorFileIcon) {
        this.dom.inspectorFileIcon.innerHTML = '📄';
        this.dom.inspectorFileIcon.classList.remove('d-none');
      }
    }

    if (this.dom.inspectorName) this.dom.inspectorName.value = asset.displayName || asset.name;
    if (this.dom.inspectorFormat)
      this.dom.inspectorFormat.textContent = (asset.fileDetails?.extension || asset.format || '').toUpperCase();
    if (this.dom.inspectorSize)
      this.dom.inspectorSize.textContent = this.formatBytes(asset.fileDetails?.fileSize || asset.bytes || 0);

    const dims = asset.fileDetails?.dimensions || { width: asset.width, height: asset.height };
    if (this.dom.inspectorDimensions) {
      this.dom.inspectorDimensions.textContent =
        dims && dims.width && dims.height ? `${dims.width} x ${dims.height} px` : 'N/A';
    }

    if (this.dom.inspectorDate) {
      this.dom.inspectorDate.textContent = new Date(asset.createdAt).toLocaleDateString('vi-VN');
    }

    if (this.dom.inspectorViewBtn) {
      this.dom.inspectorViewBtn.href = fileUrl;
    }

    this.updateInspectorAltInput();
    this.loadUsage(asset._id);
  }

  updateInspectorAltInput() {
    if (!this.dom.inspectorAlt || !this.activeAsset) return;
    const altMap = this.activeAsset.altText || {};
    const val = typeof altMap.get === 'function' ? altMap.get(this.activeAltLang) : altMap[this.activeAltLang];
    this.dom.inspectorAlt.value = val || '';
  }

  async saveAltText() {
    if (!this.activeAsset) return;
    const val = this.dom.inspectorAlt ? this.dom.inspectorAlt.value.trim() : '';

    try {
      const res = await fetch(`/api/media/${this.activeAsset._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': this.getCsrfToken(),
          'CSRF-Token': this.getCsrfToken()
        },
        body: JSON.stringify({
          altText: {
            [this.activeAltLang]: val
          }
        })
      });

      const data = await this.parseJsonResponse(res);
      if (data.success) {
        this.activeAsset.altText = data.media.altText;
        this.showToast(`Saved Alt text for [${this.activeAltLang.toUpperCase()}]`);
      }
    } catch (err) {
      console.error('Error saving alt text:', err);
    }
  }

  async loadUsage(mediaId) {
    if (!this.dom.usageContainer) return;
    this.dom.usageContainer.innerHTML = '<span class="text-muted small">Checking usage...</span>';

    try {
      const res = await fetch(`/api/media/${mediaId}/usage`);
      const data = await res.json();
      if (data.success && data.usage && data.usage.length > 0) {
        let html = '<ul class="usage-list-ul">';
        for (const item of data.usage) {
          html += `<li><a href="/admin/content-editor?item=${item._id}" target="_blank">📄 ${item.displayName || item.name}</a></li>`;
        }
        html += '</ul>';
        this.dom.usageContainer.innerHTML = html;
      } else {
        this.dom.usageContainer.innerHTML = '<span class="text-muted small">Not used in any items yet</span>';
      }
    } catch {
      this.dom.usageContainer.innerHTML = '<span class="text-muted small">Failed to load usage</span>';
    }
  }

  clearInspector() {
    this.activeAsset = null;
    if (this.dom.inspectorEmpty) this.dom.inspectorEmpty.classList.remove('d-none');
    if (this.dom.inspectorContent) this.dom.inspectorContent.classList.add('d-none');

    if (typeof this.onAssetActive === 'function') {
      this.onAssetActive(null);
    }
  }

  /**
   * Xử lý tải lên nhiều tệp tin (Multi-upload kèm XHR Progress)
   */
  async handleUpload(fileList, targetFolderId = null) {
    if (!fileList || fileList.length === 0) return;

    this.showProgress(0, `Compressing ${fileList.length} file(s)...`);

    const compressedFiles = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const blob = await compressImageClient(file, 1600, 1600, 0.85);
      compressedFiles.push({ blob, originalName: file.name });
    }

    const activeFolderId = targetFolderId || this.currentFolderId;
    const formData = new FormData();
    if (activeFolderId) {
      formData.append('folderId', activeFolderId);
    }

    for (const item of compressedFiles) {
      formData.append('files', item.blob, item.originalName);
    }

    // Gửi XHR để theo dõi tiến độ
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('X-CSRF-Token', this.getCsrfToken());
    xhr.setRequestHeader('CSRF-Token', this.getCsrfToken());
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const percent = Math.round((e.loaded / e.total) * 100);
        this.showProgress(percent, `Uploading ${fileList.length} item(s) (${percent}%)...`);
      }
    };

    xhr.onload = () => {
      this.hideProgress();
      if (xhr.status >= 200 && xhr.status < 300) {
        this.showToast(`Uploaded ${fileList.length} file(s) successfully!`);
        this.page = 1;
        this.activeAsset = null;
        this.loadAssets();
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          window.tcNotify(`Tải lên thất bại: ${err.message || xhr.statusText}`, 'danger');
        } catch {
          window.tcNotify(`Tải lên thất bại (mã lỗi ${xhr.status})`, 'danger');
        }
      }
    };

    xhr.onerror = () => {
      this.hideProgress();
      window.tcNotify('Lỗi kết nối mạng trong quá trình tải lên.', 'danger');
    };

    xhr.send(formData);
  }

  showProgress(percent, label) {
    if (!this.dom.progressContainer) return;
    this.dom.progressContainer.classList.remove('d-none');
    if (this.dom.progressBar) this.dom.progressBar.style.width = `${percent}%`;
    if (this.dom.progressPercent) this.dom.progressPercent.textContent = `${percent}%`;
    if (this.dom.progressLabel) this.dom.progressLabel.textContent = label;
  }

  hideProgress() {
    if (this.dom.progressContainer) this.dom.progressContainer.classList.add('d-none');
  }

  /**
   * Chế độ Chọn nhiều (Bulk Selection Mode)
   */
  toggleBulkMode() {
    this.isBulkMode = !this.isBulkMode;
    if (this.dom.toggleBulkBtn) {
      if (this.isBulkMode) this.dom.toggleBulkBtn.classList.add('active');
      else this.dom.toggleBulkBtn.classList.remove('active');
    }

    this.dom.grid.querySelectorAll('.card-checkbox-box').forEach((box) => {
      if (this.isBulkMode) box.classList.remove('d-none');
      else box.classList.add('d-none');
    });

    if (!this.isBulkMode) {
      this.clearSelection();
    }
  }

  toggleAssetSelection(asset, isChecked) {
    if (isChecked) {
      this.selectedAssets.set(asset._id, asset);
    } else {
      this.selectedAssets.delete(asset._id);
    }
    this.updateBulkBar();
  }

  clearSelection() {
    this.selectedAssets.clear();
    this.dom.grid.querySelectorAll('.js-card-checkbox').forEach((cb) => (cb.checked = false));
    this.dom.grid.querySelectorAll('.media-card').forEach((c) => c.classList.remove('selected'));
    this.updateBulkBar();
  }

  updateBulkBar() {
    if (!this.dom.bulkBar) return;
    const count = this.selectedAssets.size;

    if (count > 0) {
      this.dom.bulkBar.classList.remove('d-none');
      if (this.dom.bulkCount) this.dom.bulkCount.textContent = `${count} item(s) selected`;
    } else {
      this.dom.bulkBar.classList.add('d-none');
    }
  }

  async handleBulkDelete() {
    const ids = Array.from(this.selectedAssets.keys());
    if (ids.length === 0) return;

    if (!(await window.tcConfirm({
      title: 'Xóa nhiều tệp Media',
      message: `Bạn có chắc chắn muốn xóa ${ids.length} tệp đã chọn?`,
      variant: 'danger',
      confirmText: `Xóa ${ids.length} tệp`,
    }))) {
      return;
    }

    try {
      const res = await fetch('/api/media/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': this.getCsrfToken(),
          'CSRF-Token': this.getCsrfToken()
        },
        body: JSON.stringify({ mediaIds: ids })
      });

      const data = await this.parseJsonResponse(res);
      if (data.success) {
        this.showToast(`Deleted ${data.deleted} items successfully.`);
        this.clearSelection();
        this.page = 1;
        this.loadAssets();
      }
    } catch (err) {
      console.error('Error in bulk delete:', err);
    }
  }

  handleBulkInsert() {
    const assets = Array.from(this.selectedAssets.values());
    if (assets.length === 0) return;

    if (typeof this.onSelect === 'function') {
      this.onSelect(assets);
    }
  }

  insertSingleAsset(asset) {
    if (typeof this.onSelect === 'function') {
      this.onSelect([asset]);
    }
  }

  async deleteSingleAsset(assetId) {
    try {
      const res = await fetch(`/api/media/${assetId}`, {
        method: 'DELETE',
        headers: {
          'Accept': 'application/json',
          'X-CSRF-Token': this.getCsrfToken(),
          'CSRF-Token': this.getCsrfToken()
        }
      });
      const data = await this.parseJsonResponse(res);
      if (data.success) {
        this.showToast('Item deleted.');
        this.clearInspector();
        this.page = 1;
        this.loadAssets();
      }
    } catch (err) {
      console.error('Error deleting item:', err);
    }
  }

  async promptCreateFolder() {
    const folderName = await window.tcPrompt({
      title: 'Tạo thư mục mới',
      message: 'Nhập tên thư mục Media mới:',
      placeholder: 'Ví dụ: Banners, Products...',
      confirmText: 'Tạo thư mục',
    });
    if (!folderName || !folderName.trim()) return;

    try {
      const res = await fetch('/api/media/folders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': this.getCsrfToken(),
          'CSRF-Token': this.getCsrfToken()
        },
        body: JSON.stringify({
          name: folderName.trim(),
          parentId: this.currentFolderId
        })
      });

      const data = await this.parseJsonResponse(res);
      if (data.success) {
        this.showToast(`Folder "${folderName}" created.`);
        if (this.currentFolderId) {
          this.expandedFolderIds.add(this.currentFolderId);
        }
        await this.loadFolders();
        this.selectFolder(data.folder._id);
      } else {
        window.tcNotify(data.message || 'Không thể tạo thư mục.', 'danger');
      }
    } catch (err) {
      console.error('Error creating folder:', err);
    }
  }

  async promptDeleteFolder() {
    if (!this.currentFolderId) return;

    const folderName = this.currentFolder?.displayName || this.currentFolder?.name || 'this folder';
    if (!(await window.tcConfirm({
      title: 'Xóa thư mục Media',
      message: `Bạn có chắc chắn muốn xóa thư mục "${folderName}"? Thư mục phải hoàn toàn trống.`,
      variant: 'danger',
      confirmText: 'Xóa thư mục',
    }))) {
      return;
    }

    try {
      const res = await fetch(`/api/media/folders/${this.currentFolderId}`, {
        method: 'DELETE',
        headers: {
          'Accept': 'application/json',
          'X-CSRF-Token': this.getCsrfToken(),
          'CSRF-Token': this.getCsrfToken()
        }
      });

      const data = await this.parseJsonResponse(res);
      if (data.success) {
        this.showToast(`Folder "${folderName}" deleted.`);
        const parentId = this.currentFolder?.parentId || null;
        await this.loadFolders();
        this.selectFolder(parentId);
      } else {
        window.tcNotify(data.message || 'Không thể xóa thư mục.', 'danger');
      }
    } catch (err) {
      console.error('Error deleting folder:', err);
      window.tcNotify('Đã xảy ra lỗi khi xóa thư mục.', 'danger');
    }
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  showToast(message) {
    // Tận dụng notification system của admin nếu có
    const toast = document.createElement('div');
    toast.className = 'media-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  }
}

