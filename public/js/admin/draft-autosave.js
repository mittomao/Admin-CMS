/**
 * Content Editor Local Draft Auto-Save
 * Prevents accidental data loss if browser tab closes or network drops.
 */
export function initDraftAutosave() {
  const STORAGE_PREFIX = 'tc_draft_';
  let saveTimer = null;

  function getDraftKey(form) {
    const itemId = form.getAttribute('data-item-id') || form.querySelector('input[name="itemId"]')?.value;
    const lang = form.getAttribute('data-lang') || form.querySelector('input[name="lang"]')?.value || 'vi';
    const version = form.getAttribute('data-version') || form.querySelector('input[name="version"]')?.value || '1';
    if (!itemId) return null;
    return `${STORAGE_PREFIX}${itemId}_${lang}_${version}`;
  }

  function serializeFormFields(form) {
    const data = {};
    const els = form.querySelectorAll('input[name], textarea[name], select[name]');
    els.forEach((el) => {
      if (!el.name || el.type === 'hidden' || el.type === 'file' || el.name === '_csrf') return;
      if (el.type === 'checkbox') {
        data[el.name] = el.checked;
      } else if (el.type === 'radio') {
        if (el.checked) data[el.name] = el.value;
      } else {
        data[el.name] = el.value;
      }
    });
    return data;
  }

  function restoreFormFields(form, savedData) {
    let restoredCount = 0;
    Object.entries(savedData).forEach(([name, value]) => {
      const el = form.querySelector(`[name="${CSS.escape(name)}"]`);
      if (!el) return;
      if (el.type === 'checkbox') {
        el.checked = Boolean(value);
      } else if (el.type === 'radio') {
        const target = form.querySelector(`[name="${CSS.escape(name)}"][value="${CSS.escape(String(value))}"]`);
        if (target) target.checked = true;
      } else {
        el.value = value;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      restoredCount += 1;
    });
    return restoredCount;
  }

  function attachToForm(form) {
    if (!form || form.dataset.autosaveAttached === 'true') return;
    const key = getDraftKey(form);
    if (!key) return;
    form.dataset.autosaveAttached = 'true';

    // Check existing draft
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.fields && Date.now() - (parsed.savedAt || 0) < 7 * 24 * 60 * 60 * 1000) {
          const existingBanner = form.querySelector('.tc-draft-banner');
          if (!existingBanner) {
            const timeStr = new Date(parsed.savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            const banner = document.createElement('div');
            banner.className = 'tc-draft-banner alert alert-warning d-flex align-items-center justify-content-between gap-2 py-2 px-3 mb-3 rounded-lg text-xs';
            banner.innerHTML = `
              <div class="d-flex align-items-center gap-2">
                <i class="ti ti-history text-amber-600 fs-4"></i>
                <span>Tìm thấy bản nháp tự động lưu lúc <strong>${timeStr}</strong> trên trình duyệt này.</span>
              </div>
              <div class="d-flex align-items-center gap-1.5">
                <button type="button" class="btn btn-sm btn-warning py-0.5 px-2 text-[11px] font-semibold js-restore-draft">Khôi phục</button>
                <button type="button" class="btn btn-sm btn-outline-secondary py-0.5 px-2 text-[11px] js-discard-draft">Bỏ qua</button>
              </div>
            `;
            banner.querySelector('.js-restore-draft')?.addEventListener('click', () => {
              restoreFormFields(form, parsed.fields);
              banner.remove();
              if (window.showAdminToast) window.showAdminToast('Đã khôi phục bản nháp cục bộ.', 'info');
            });
            banner.querySelector('.js-discard-draft')?.addEventListener('click', () => {
              localStorage.removeItem(key);
              banner.remove();
            });
            form.prepend(banner);
          }
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Debounced auto-save on input/change
    const scheduleSave = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          const fields = serializeFormFields(form);
          localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), fields }));
        } catch {
          // Ignore quota exceeded
        }
      }, 1500);
    };

    form.addEventListener('input', scheduleSave);
    form.addEventListener('change', scheduleSave);
    form.addEventListener('submit', () => {
      clearTimeout(saveTimer);
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    });
  }

  // Initial check + observe dynamic AJAX reloads of #itemEditForm in Content Editor
  const initialForm = document.getElementById('itemEditForm');
  if (initialForm) attachToForm(initialForm);

  const workspace = document.getElementById('workspaceContent') || document.querySelector('.content-workspace-pane');
  if (workspace && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(() => {
      const form = document.getElementById('itemEditForm');
      if (form) attachToForm(form);
    });
    observer.observe(workspace, { childList: true, subtree: true });
  }
}
