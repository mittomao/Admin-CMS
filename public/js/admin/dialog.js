/**
 * Treecraft Custom Dialog Engine (SweetAlert2-inspired, 0 external dependencies)
 * Exposes:
 *   - window.tcConfirm(optionsOrMessage) -> Promise<boolean>
 *   - window.tcPrompt(options)           -> Promise<string | null>
 *   - window.tcAlert(optionsOrMessage)   -> Promise<void>
 *   - window.tcNotify(message, type)     -> Toast notification (uses showAdminToast if available)
 */
(function () {
  if (window.__tcDialogInitialized) return;
  window.__tcDialogInitialized = true;

  const VARIANT_META = {
    danger: {
      icon: 'ti-alert-triangle',
      defaultTitle: 'Xác nhận thao tác nguy hiểm',
      defaultConfirm: 'Đồng ý xóa',
      btnClass: 'tc-btn-danger',
    },
    warning: {
      icon: 'ti-alert-circle',
      defaultTitle: 'Xác nhận thao tác',
      defaultConfirm: 'Tiếp tục',
      btnClass: 'tc-btn-warning',
    },
    info: {
      icon: 'ti-info-circle',
      defaultTitle: 'Thông báo',
      defaultConfirm: 'Đồng ý',
      btnClass: 'tc-btn-primary',
    },
    success: {
      icon: 'ti-circle-check',
      defaultTitle: 'Thành công',
      defaultConfirm: 'Đóng',
      btnClass: 'tc-btn-success',
    },
  };

  function inferVariant(message) {
    const s = String(message || '').toLowerCase();
    if (/xóa|xoá|delete|gỡ bỏ|khôi phục đè|cảnh báo|không thể hoàn tác|remove|purge/.test(s)) {
      return 'danger';
    }
    if (/chưa lưu|unsaved|discard|reset|khôi phục|replace|thay thế|override/.test(s)) {
      return 'warning';
    }
    return 'info';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openDialog({
    mode = 'confirm', // 'confirm' | 'prompt' | 'alert'
    title = '',
    message = '',
    variant = 'info',
    confirmText = '',
    cancelText = 'Hủy',
    defaultValue = '',
    placeholder = '',
  }) {
    const meta = VARIANT_META[variant] || VARIANT_META.info;
    const finalTitle = title || meta.defaultTitle;
    const finalConfirm = confirmText || (mode === 'alert' ? 'Đã hiểu' : meta.defaultConfirm);
    const formattedMsg = escapeHtml(message).replace(/\n/g, '<br>');

    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'tc-dialog-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');

      backdrop.innerHTML = `
        <div class="tc-dialog-card tc-variant-${variant}">
          <div class="tc-dialog-icon-wrap">
            <div class="tc-dialog-icon">
              <i class="ti ${meta.icon}"></i>
            </div>
          </div>
          <h3 class="tc-dialog-title">${escapeHtml(finalTitle)}</h3>
          ${formattedMsg ? `<div class="tc-dialog-message">${formattedMsg}</div>` : ''}
          ${
            mode === 'prompt'
              ? `<div class="tc-dialog-input-wrap">
                   <input type="text" class="form-control tc-dialog-input" value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" />
                 </div>`
              : ''
          }
          <div class="tc-dialog-actions">
            ${
              mode !== 'alert'
                ? `<button type="button" class="tc-btn tc-btn-cancel js-tc-cancel">${escapeHtml(cancelText)}</button>`
                : ''
            }
            <button type="button" class="tc-btn ${meta.btnClass} js-tc-confirm">${escapeHtml(finalConfirm)}</button>
          </div>
        </div>
      `;

      document.body.appendChild(backdrop);
      requestAnimationFrame(() => backdrop.classList.add('tc-open'));

      const inputEl = backdrop.querySelector('.tc-dialog-input');
      const confirmBtn = backdrop.querySelector('.js-tc-confirm');
      const cancelBtn = backdrop.querySelector('.js-tc-cancel');

      let settled = false;
      function close(result) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown, true);
        backdrop.classList.remove('tc-open');
        setTimeout(() => backdrop.remove(), 160);
        resolve(result);
      }

      function handleConfirm() {
        if (mode === 'prompt') {
          close(inputEl ? inputEl.value : '');
        } else if (mode === 'alert') {
          close(undefined);
        } else {
          close(true);
        }
      }

      function handleCancel() {
        if (mode === 'prompt') close(null);
        else if (mode === 'alert') close(undefined);
        else close(false);
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          handleCancel();
        } else if (e.key === 'Enter') {
          const active = document.activeElement;
          if (active && active === cancelBtn) return;
          e.preventDefault();
          e.stopPropagation();
          handleConfirm();
        }
      }

      document.addEventListener('keydown', onKeyDown, true);

      if (confirmBtn) confirmBtn.addEventListener('click', handleConfirm);
      if (cancelBtn) cancelBtn.addEventListener('click', handleCancel);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) handleCancel();
      });

      setTimeout(() => {
        if (inputEl) {
          inputEl.focus();
          inputEl.select();
        } else if (confirmBtn) {
          confirmBtn.focus();
        }
      }, 30);
    });
  }

  window.tcConfirm = function (optionsOrMessage) {
    if (typeof optionsOrMessage === 'string') {
      const variant = inferVariant(optionsOrMessage);
      return openDialog({
        mode: 'confirm',
        message: optionsOrMessage,
        variant,
        confirmText: variant === 'danger' ? 'Đồng ý' : 'Tiếp tục',
      });
    }
    const opts = optionsOrMessage || {};
    const variant = opts.variant || inferVariant(opts.message || opts.title || '');
    return openDialog({ mode: 'confirm', ...opts, variant });
  };

  window.tcPrompt = function (optionsOrMessage, defaultValue = '') {
    if (typeof optionsOrMessage === 'string') {
      return openDialog({
        mode: 'prompt',
        title: optionsOrMessage,
        message: '',
        variant: 'info',
        defaultValue,
        confirmText: 'Xác nhận',
      });
    }
    return openDialog({
      mode: 'prompt',
      variant: 'info',
      confirmText: 'Xác nhận',
      ...(optionsOrMessage || {}),
    });
  };

  window.tcAlert = function (optionsOrMessage, variantOverride) {
    if (typeof optionsOrMessage === 'string') {
      const variant = variantOverride || inferVariant(optionsOrMessage);
      return openDialog({
        mode: 'alert',
        message: optionsOrMessage,
        variant,
        confirmText: 'Đã hiểu',
      });
    }
    const opts = optionsOrMessage || {};
    return openDialog({
      mode: 'alert',
      confirmText: 'Đã hiểu',
      ...opts,
      variant: opts.variant || inferVariant(opts.message || opts.title || ''),
    });
  };

  window.tcNotify = function (message, type = 'info') {
    if (typeof window.showAdminToast === 'function') {
      window.showAdminToast(message, type);
    } else {
      window.tcAlert(message, type === 'danger' || type === 'error' ? 'danger' : type);
    }
  };

  // Upgrade showAdminConfirm to use the modern SweetAlert2-style engine
  window.showAdminConfirm = function ({
    title = 'Bạn có chắc chắn?',
    message = 'Thao tác này không thể hoàn tác.',
    confirmText = 'Đồng ý',
    cancelText = 'Hủy',
    variant = 'danger',
  } = {}) {
    return window.tcConfirm({ title, message, confirmText, cancelText, variant });
  };
})();
