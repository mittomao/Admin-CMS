function __getPageCsrf() { const m = document.querySelector('meta[name="csrf-token"]'); return m ? (m.getAttribute('content') || '') : ''; }
function __readPageJson(id, fallback) { const el = document.getElementById(id); if (!el) return fallback; try { return JSON.parse(el.textContent || 'null') ?? fallback; } catch { return fallback; } }
document.addEventListener('DOMContentLoaded', () => {
  const csrfToken = __getPageCsrf();
  let expectedUpdatedAt = __readPageJson('basicAuthPageData', { updatedAt: '' }).updatedAt;
  let isDirty = false;

  const markDirty = () => {
    isDirty = true;
    const saveBtn = document.getElementById('btn-save-config');
    if (saveBtn) {
      saveBtn.classList.remove('btn-primary');
      saveBtn.classList.add('btn-success');
    }
  };

  document.getElementById('switch-enabled')?.addEventListener('change', markDirty);
  document.getElementById('input-realm')?.addEventListener('input', markDirty);
  document.getElementById('textarea-exclude-paths')?.addEventListener('input', markDirty);
  document.getElementById('textarea-ip-allowlist')?.addEventListener('input', markDirty);

  // Modals
  const addModalEl = document.getElementById('modal-add-user');
  const addModal = addModalEl ? new bootstrap.Modal(addModalEl) : null;

  const pwdModalEl = document.getElementById('modal-change-pwd');
  const pwdModal = pwdModalEl ? new bootstrap.Modal(pwdModalEl) : null;

  const confirmModalEl = document.getElementById('modal-confirm');
  const confirmModal = confirmModalEl ? new bootstrap.Modal(confirmModalEl) : null;

  let confirmCallback = null;
  const showConfirm = ({ title, message, iconClass, btnClass, btnText, onConfirm }) => {
    document.getElementById('confirm-title').textContent = title || 'Xác nhận';
    document.getElementById('confirm-message').textContent = message || 'Bạn có chắc chắn?';
    const iconEl = document.getElementById('confirm-icon');
    iconEl.className = `ti ${iconClass || 'ti-alert-triangle'} fs-1 d-block mb-3 ${btnClass?.includes('danger') ? 'text-danger' : 'text-warning'}`;
    const actionBtn = document.getElementById('btn-modal-confirm-action');
    actionBtn.className = `btn ${btnClass || 'btn-primary'}`;
    actionBtn.textContent = btnText || 'Xác nhận';
    confirmCallback = onConfirm;
    confirmModal?.show();
  };

  document.getElementById('btn-modal-confirm-action')?.addEventListener('click', async () => {
    confirmModal?.hide();
    if (confirmCallback) {
      await confirmCallback();
      confirmCallback = null;
    }
  });

  // Open Add User Modal
  document.getElementById('btn-open-add-user')?.addEventListener('click', () => {
    document.getElementById('form-add-user').reset();
    addModal?.show();
  });

  // Submit Add User
  document.getElementById('form-add-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('add-user-username').value.trim();
    const password = document.getElementById('add-user-password').value;
    const confirmPassword = document.getElementById('add-user-confirm-password').value;
    const disabled = document.getElementById('add-user-disabled').checked;

    if (password !== confirmPassword) {
      window.showAdminToast('Mật khẩu và xác nhận mật khẩu không khớp.', 'warning');
      return;
    }

    try {
      const res = await fetch('/api/basic-auth/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ username, password, disabled }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        addModal?.hide();
        window.location.reload();
      } else {
        window.showAdminToast(data?.message || 'Lỗi khi tạo tài khoản.', 'error');
      }
    } catch (err) {
      window.showAdminToast('Lỗi kết nối máy chủ khi tạo tài khoản: ' + err.message, 'error');
    }
  });

  // Delegate user actions in table
  document.getElementById('users-table-body')?.addEventListener('click', (e) => {
    const btnPwd = e.target.closest('.btn-action-pwd');
    if (btnPwd) {
      const username = btnPwd.dataset.username;
      document.getElementById('change-pwd-username').value = username;
      document.getElementById('change-pwd-username-display').textContent = username;
      document.getElementById('form-change-pwd').reset();
      pwdModal?.show();
      return;
    }

    const btnToggle = e.target.closest('.btn-action-toggle');
    if (btnToggle) {
      const username = btnToggle.dataset.username;
      const isCurrentlyDisabled = btnToggle.dataset.disabled === 'true';
      const willBeDisabled = !isCurrentlyDisabled;
      const actionText = willBeDisabled ? 'Khóa' : 'Mở khóa';

      showConfirm({
        title: `${actionText} tài khoản`,
        message: `Bạn có chắc chắn muốn ${actionText.toLowerCase()} tài khoản '${username}'?`,
        iconClass: willBeDisabled ? 'ti-lock text-warning' : 'ti-lock-open text-success',
        btnClass: willBeDisabled ? 'btn-warning' : 'btn-success',
        btnText: `${actionText} tài khoản`,
        onConfirm: async () => {
          try {
            const res = await fetch(`/api/basic-auth/users/${encodeURIComponent(username)}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-Token': csrfToken,
              },
              body: JSON.stringify({ disabled: willBeDisabled }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
              window.location.reload();
            } else {
              window.showAdminToast(data?.message || `Lỗi khi ${actionText.toLowerCase()} tài khoản.`, 'error');
            }
          } catch (err) {
            window.showAdminToast(`Lỗi kết nối khi ${actionText.toLowerCase()} tài khoản: ` + err.message, 'error');
          }
        },
      });
      return;
    }

    const btnDelete = e.target.closest('.btn-action-delete');
    if (btnDelete) {
      const username = btnDelete.dataset.username;
      showConfirm({
        title: 'Xóa tài khoản',
        message: `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản '${username}'? Thao tác này không thể hoàn tác.`,
        iconClass: 'ti-trash text-danger',
        btnClass: 'btn-danger',
        btnText: 'Xóa Vĩnh Viễn',
        onConfirm: async () => {
          try {
            const res = await fetch(`/api/basic-auth/users/${encodeURIComponent(username)}`, {
              method: 'DELETE',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-Token': csrfToken,
              },
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
              window.location.reload();
            } else {
              window.showAdminToast(data?.message || 'Lỗi khi xóa tài khoản.', 'error');
            }
          } catch (err) {
            window.showAdminToast('Lỗi kết nối khi xóa tài khoản: ' + err.message, 'error');
          }
        },
      });
    }
  });

  // Submit Change Password
  document.getElementById('form-change-pwd')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('change-pwd-username').value;
    const password = document.getElementById('change-pwd-password').value;
    const confirmPassword = document.getElementById('change-pwd-confirm-password').value;

    if (password !== confirmPassword) {
      window.showAdminToast('Mật khẩu mới và xác nhận mật khẩu không khớp.', 'warning');
      return;
    }

    try {
      const res = await fetch(`/api/basic-auth/users/${encodeURIComponent(username)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        pwdModal?.hide();
        window.showAdminToast('Đã đổi mật khẩu thành công.', 'success');
      } else {
        window.showAdminToast(data?.message || 'Lỗi khi đổi mật khẩu.', 'error');
      }
    } catch (err) {
      window.showAdminToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
    }
  });

  // Save Config
  document.getElementById('btn-save-config')?.addEventListener('click', async () => {
    const enabled = document.getElementById('switch-enabled').checked;
    const realm = document.getElementById('input-realm').value.trim();
    const excludePaths = document.getElementById('textarea-exclude-paths').value
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const ipAllowlist = document.getElementById('textarea-ip-allowlist').value
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api/basic-auth', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({
          enabled,
          realm,
          excludePaths,
          ipAllowlist,
          expectedUpdatedAt,
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        isDirty = false;
        window.showAdminToast('Đã lưu cấu hình Basic Authentication thành công.', 'success');
        setTimeout(() => window.location.reload(), 600);
      } else if (res.status === 409) {
        window.showAdminToast(data?.message || 'Xung đột phiên bản: Cấu hình đã bị sửa đổi bởi người khác. Trang sẽ tự tải lại.', 'warning');
        setTimeout(() => window.location.reload(), 1200);
      } else {
        window.showAdminToast(data?.message || 'Lỗi khi lưu cấu hình.', 'error');
      }
    } catch (err) {
      window.showAdminToast('Lỗi kết nối máy chủ khi lưu cấu hình: ' + err.message, 'error');
    }
  });

  // Warn if leaving with unsaved changes
  window.addEventListener('beforeunload', (e) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
});
