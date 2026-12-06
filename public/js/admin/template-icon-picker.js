/**
 * Treecraft Template Icon Picker & Auto-Suggest Engine
 * Reusable picker factory supporting both:
 *  - #templateMetaModal (window.TemplateIconPicker)
 *  - #insertItemModal when creating a new Template under /root/templates (window.InsertTemplateIconPicker)
 */
(function (root) {
  'use strict';

  const DEFAULT_ICON = 'ti ti-file-text';
  const DEFAULT_COLOR = '#3b82f6';

  let catalogCache = null;
  let catalogPromise = null;

  function normalizeText(input) {
    if (!input || typeof input !== 'string') return '';
    return input
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function mapLegacyToTabler(iconKey) {
    if (!iconKey || typeof iconKey !== 'string') return DEFAULT_ICON;
    const s = iconKey.trim();
    if (/^ti ti-[a-z0-9-]+$/.test(s)) return s;
    const map = {
      template: 'ti ti-template',
      page: 'ti ti-file-text',
      folder: 'ti ti-folder',
      'folder-open': 'ti ti-folder',
      layout: 'ti ti-layout',
      placeholder: 'ti ti-layout-grid-add',
      rendering: 'ti ti-components',
      media: 'ti ti-photo',
      'content-root': 'ti ti-home',
    };
    return map[s] || DEFAULT_ICON;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return `rgba(59, 130, 246, ${alpha})`;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  async function loadCatalog() {
    if (catalogCache) return catalogCache;
    if (!catalogPromise) {
      catalogPromise = fetch('/api/templates/icon-catalog', {
        headers: { Accept: 'application/json' },
      })
        .then((res) => res.json())
        .then((json) => {
          if (json && json.success && json.data) {
            catalogCache = json.data;
            return catalogCache;
          }
          throw new Error('Invalid icon catalog response');
        })
        .catch((err) => {
          catalogPromise = null;
          console.error('[TemplateIconPicker] Failed to load catalog:', err);
          return { categories: [], colorPresets: [], icons: [] };
        });
    }
    return catalogPromise;
  }

  function findIconEntry(iconClass) {
    if (!catalogCache || !Array.isArray(catalogCache.icons)) return null;
    return catalogCache.icons.find((item) => item.icon === iconClass) || null;
  }

  function suggestFromName(rawText) {
    if (!catalogCache || !Array.isArray(catalogCache.icons)) return null;
    const normalized = normalizeText(rawText);
    if (!normalized || normalized.length < 2) return null;

    const tokens = normalized.split(' ').filter(Boolean);
    let best = null;
    let bestScore = 0;

    for (const entry of catalogCache.icons) {
      let entryScore = 0;
      const keywords = Array.isArray(entry.keywords) ? entry.keywords : [];
      for (const rawKw of keywords) {
        const kw = normalizeText(rawKw);
        if (!kw) continue;

        let score = 0;
        if (normalized === kw) {
          score = 100 + kw.length;
        } else if (tokens.includes(kw)) {
          score = 70 + kw.length;
        } else if (kw.includes(' ') && normalized.includes(kw)) {
          score = 80 + kw.length;
        } else if (kw.length >= 3 && normalized.includes(kw)) {
          score = 40 + kw.length;
        } else if (tokens.some((t) => t.length >= 3 && kw.startsWith(t))) {
          score = 25;
        }

        if (score > entryScore) entryScore = score;
      }

      if (entryScore > bestScore) {
        bestScore = entryScore;
        best = entry;
      }
    }

    return bestScore >= 25 ? best : null;
  }

  function createPicker(ids) {
    let initialized = false;
    const state = {
      selectedIcon: DEFAULT_ICON,
      selectedColor: DEFAULT_COLOR,
      activeCategory: 'all',
      searchQuery: '',
      userManuallyPicked: false,
      isAutoSuggested: false,
    };

    const el = (id) => (id ? document.getElementById(id) : null);

    function syncPreviewAndInputs() {
      const iconInput = el(ids.iconInput);
      const colorInput = el(ids.colorInput);
      const previewBox = el(ids.previewBox);
      const previewLabel = el(ids.previewLabel);
      const previewCode = el(ids.previewCode);
      const autoBadge = el(ids.autoBadge);

      if (iconInput) iconInput.value = state.selectedIcon;
      if (colorInput) colorInput.value = state.selectedColor;

      const entry = findIconEntry(state.selectedIcon);
      if (previewBox) {
        previewBox.style.color = state.selectedColor;
        previewBox.style.backgroundColor = hexToRgba(state.selectedColor, 0.12);
        previewBox.style.borderColor = hexToRgba(state.selectedColor, 0.3);
        previewBox.innerHTML = `<i class="${state.selectedIcon}"></i>`;
      }
      if (previewLabel) {
        previewLabel.textContent = entry ? entry.label : state.selectedIcon.replace(/^ti ti-/, '');
      }
      if (previewCode) {
        previewCode.textContent = `${state.selectedIcon} · ${state.selectedColor}`;
      }
      if (autoBadge) {
        autoBadge.classList.toggle('d-none', !state.isAutoSuggested);
      }

      const grid = el(ids.grid);
      if (grid) {
        grid.querySelectorAll('.tc-icon-tile').forEach((tile) => {
          const isSelected = tile.dataset.icon === state.selectedIcon;
          tile.classList.toggle('active', isSelected);
          tile.setAttribute('aria-selected', isSelected ? 'true' : 'false');
          const iconEl = tile.querySelector('i');
          if (iconEl) {
            iconEl.style.color = isSelected ? state.selectedColor : tile.dataset.defaultColor || '';
          }
        });
      }

      const swatches = el(ids.colors);
      if (swatches) {
        swatches.querySelectorAll('.tc-color-swatch').forEach((btn) => {
          const isSelected = btn.dataset.color.toLowerCase() === state.selectedColor.toLowerCase();
          btn.classList.toggle('active', isSelected);
          btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        });
      }
    }

    function renderColors() {
      const container = el(ids.colors);
      if (!container || !catalogCache) return;

      container.innerHTML = '';
      for (const preset of catalogCache.colorPresets || []) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tc-color-swatch';
        btn.dataset.color = preset.hex;
        btn.title = preset.label;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-label', preset.label);
        btn.style.backgroundColor = preset.hex;
        btn.addEventListener('click', () => {
          state.selectedColor = preset.hex;
          state.userManuallyPicked = true;
          state.isAutoSuggested = false;
          syncPreviewAndInputs();
        });
        container.appendChild(btn);
      }
    }

    function renderCategories() {
      const container = el(ids.categories);
      if (!container || !catalogCache) return;

      const allCats = [
        { id: 'all', label: 'Tất cả', icon: 'ti ti-apps' },
        ...(catalogCache.categories || []),
      ];

      container.innerHTML = '';
      for (const cat of allCats) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tc-icon-cat-pill${state.activeCategory === cat.id ? ' active' : ''}`;
        btn.dataset.category = cat.id;
        btn.innerHTML = `<i class="${cat.icon}"></i><span>${cat.label}</span>`;
        btn.addEventListener('click', () => {
          state.activeCategory = cat.id;
          container.querySelectorAll('.tc-icon-cat-pill').forEach((p) => {
            p.classList.toggle('active', p.dataset.category === cat.id);
          });
          renderGrid();
        });
        container.appendChild(btn);
      }
    }

    function renderGrid() {
      const grid = el(ids.grid);
      if (!grid || !catalogCache) return;

      const q = normalizeText(state.searchQuery);
      const icons = (catalogCache.icons || []).filter((item) => {
        if (state.activeCategory !== 'all' && item.category !== state.activeCategory) {
          return false;
        }
        if (!q) return true;
        const haystack = normalizeText(`${item.label} ${item.icon} ${(item.keywords || []).join(' ')}`);
        return haystack.includes(q);
      });

      if (icons.length === 0) {
        grid.innerHTML = '<div class="tc-icon-picker-empty"><i class="ti ti-mood-empty me-1"></i>Không tìm thấy icon phù hợp. Thử từ khóa khác nhé.</div>';
        return;
      }

      const frag = document.createDocumentFragment();
      for (const item of icons) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tc-icon-tile';
        btn.dataset.icon = item.icon;
        btn.dataset.defaultColor = item.color;
        btn.title = `${item.label} (${item.icon})`;
        btn.setAttribute('role', 'option');

        const isSelected = item.icon === state.selectedIcon;
        if (isSelected) {
          btn.classList.add('active');
          btn.setAttribute('aria-selected', 'true');
        } else {
          btn.setAttribute('aria-selected', 'false');
        }

        const displayColor = isSelected ? state.selectedColor : item.color;
        btn.innerHTML = `<i class="${item.icon}" style="color:${displayColor};"></i>`;
        btn.addEventListener('mouseenter', () => {
          const previewLabel = el(ids.previewLabel);
          const previewCode = el(ids.previewCode);
          if (previewLabel) previewLabel.textContent = item.label;
          if (previewCode) previewCode.textContent = item.icon;
        });
        btn.addEventListener('mouseleave', () => {
          syncPreviewAndInputs();
        });
        btn.addEventListener('click', () => {
          state.selectedIcon = item.icon;
          state.selectedColor = item.color || state.selectedColor;
          state.userManuallyPicked = true;
          state.isAutoSuggested = false;
          syncPreviewAndInputs();
        });
        frag.appendChild(btn);
      }

      grid.innerHTML = '';
      grid.appendChild(frag);
    }

    function handleNameAutoSuggest() {
      const rootEl = el(ids.root);
      if (!rootEl || rootEl.classList.contains('d-none')) return;
      if (state.userManuallyPicked) return;
      const nameVal = el(ids.nameInput)?.value || '';
      const displayVal = el(ids.displayInput)?.value || '';
      const combined = `${displayVal} ${nameVal}`.trim();
      const match = suggestFromName(combined);
      if (match) {
        state.selectedIcon = match.icon;
        state.selectedColor = match.color;
        state.isAutoSuggested = true;
        syncPreviewAndInputs();
      }
    }

    function bindEventsOnce() {
      if (initialized) return;
      initialized = true;

      const searchInput = el(ids.search);
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          state.searchQuery = e.target.value || '';
          renderGrid();
        });
      }

      const nameInput = el(ids.nameInput);
      const displayInput = el(ids.displayInput);
      if (nameInput) nameInput.addEventListener('input', handleNameAutoSuggest);
      if (displayInput) displayInput.addEventListener('input', handleNameAutoSuggest);

      const autoBtn = el(ids.autoBtn);
      if (autoBtn) {
        autoBtn.addEventListener('click', () => {
          const nameVal = el(ids.nameInput)?.value || '';
          const displayVal = el(ids.displayInput)?.value || '';
          const combined = `${displayVal} ${nameVal}`.trim();
          const match = suggestFromName(combined);
          if (match) {
            state.selectedIcon = match.icon;
            state.selectedColor = match.color;
            state.userManuallyPicked = false;
            state.isAutoSuggested = true;
            syncPreviewAndInputs();
            if (typeof window.tcNotify === 'function') {
              window.tcNotify(`Đã gợi ý icon "${match.label}" theo tên Template.`, 'info');
            }
          } else if (typeof window.tcNotify === 'function') {
            window.tcNotify('Hãy nhập tên Template cụ thể hơn (vd: Product, Blog, Doctor, Menu...) để gợi ý.', 'warning');
          }
        });
      }
    }

    async function init() {
      if (!el(ids.root)) return;
      bindEventsOnce();
      await loadCatalog();
      renderColors();
      renderCategories();
      renderGrid();
      syncPreviewAndInputs();
    }

    async function setSelection(icon, color, opts = {}) {
      await init();
      const mapped = mapLegacyToTabler(icon);
      const entry = findIconEntry(mapped);
      state.selectedIcon = mapped;
      state.selectedColor =
        color && /^#[0-9a-fA-F]{6}$/.test(color)
          ? color
          : (entry && entry.color) || DEFAULT_COLOR;
      state.userManuallyPicked = Boolean(opts.markManual);
      state.isAutoSuggested = Boolean(opts.isAuto);
      state.searchQuery = '';
      state.activeCategory = 'all';

      const searchInput = el(ids.search);
      if (searchInput) searchInput.value = '';
      renderCategories();
      renderGrid();
      syncPreviewAndInputs();
    }

    async function resetForNew() {
      await setSelection(DEFAULT_ICON, DEFAULT_COLOR, { markManual: false, isAuto: false });
    }

    return {
      init,
      setSelection,
      resetForNew,
      suggestFromName,
      loadCatalog,
    };
  }

  root.TemplateIconPicker = createPicker({
    root: 'templateIconPicker',
    iconInput: 'metaTemplateIcon',
    colorInput: 'metaTemplateIconColor',
    previewBox: 'tcIconPickerPreviewBox',
    previewLabel: 'tcIconPickerPreviewLabel',
    previewCode: 'tcIconPickerPreviewCode',
    autoBadge: 'tcIconPickerAutoBadge',
    colors: 'tcIconPickerColors',
    search: 'tcIconPickerSearch',
    categories: 'tcIconPickerCategories',
    grid: 'tcIconPickerGrid',
    autoBtn: 'btnAutoSuggestIcon',
    nameInput: 'metaTemplateName',
    displayInput: 'metaTemplateDisplayName',
  });

  root.InsertTemplateIconPicker = createPicker({
    root: 'insertTemplateIconSection',
    iconInput: 'insertModalIcon',
    colorInput: 'insertModalIconColor',
    previewBox: 'insertIconPreviewBox',
    previewLabel: 'insertIconPreviewLabel',
    previewCode: 'insertIconPreviewCode',
    autoBadge: 'insertIconAutoBadge',
    colors: 'insertIconColors',
    search: 'insertIconSearch',
    categories: 'insertIconCategories',
    grid: 'insertIconGrid',
    autoBtn: 'btnInsertAutoSuggestIcon',
    nameInput: 'modalItemName',
    displayInput: 'modalItemDisplayName',
  });
})(typeof window !== 'undefined' ? window : this);
