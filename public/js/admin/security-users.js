document.addEventListener('DOMContentLoaded', () => {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

  // 1. Create User
  const modalCreateUser = new bootstrap.Modal(document.getElementById('modalCreateUser'));
  document.getElementById('btnOpenCreateUserModal')?.addEventListener('click', () => {
    document.getElementById('formCreateUser').reset();
    modalCreateUser.show();
  });

  document.getElementById('formCreateUser')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
      username: formData.get('username'),
      email: formData.get('email'),
      fullName: formData.get('fullName'),
      displayName: formData.get('displayName'),
      password: formData.get('password'),
      domain: formData.get('domain'),
      roleIds: formData.getAll('roleIds'),
    };

    try {
      const res = await fetch('/api/security/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi tạo người dùng');
      modalCreateUser.hide();
      window.location.reload();
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  });

  // 2. Edit User
  const modalEditUser = new bootstrap.Modal(document.getElementById('modalEditUser'));
  document.querySelectorAll('.btn-edit-user').forEach(btn => {
    btn.addEventListener('click', () => {
      const user = JSON.parse(btn.getAttribute('data-user'));
      document.getElementById('editUserId').value = user._id;
      document.getElementById('editExpectedUpdatedAt').value = user.updatedAt || '';
      document.getElementById('editUsername').value = user.username;
      document.getElementById('editEmail').value = user.email;
      document.getElementById('editFullName').value = user.fullName || '';
      document.getElementById('editDisplayName').value = user.displayName || '';
      document.getElementById('editDomain').value = user.domain || 'treecraft';

      // Reset checkboxes
      document.querySelectorAll('.edit-role-checkbox').forEach(chk => { chk.checked = false; });
      if (Array.isArray(user.roles)) {
        user.roles.forEach(r => {
          const rId = r._id || r;
          const chk = document.getElementById(`role-chk-${rId}`);
          if (chk) chk.checked = true;
        });
      }

      modalEditUser.show();
    });
  });

  document.getElementById('formEditUser')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editUserId').value;
    const formData = new FormData(e.target);
    const data = {
      email: formData.get('email'),
      fullName: formData.get('fullName'),
      displayName: formData.get('displayName'),
      domain: formData.get('domain'),
      expectedUpdatedAt: document.getElementById('editExpectedUpdatedAt').value,
      roleIds: formData.getAll('roleIds'),
    };

    try {
      const res = await fetch(`/api/security/users/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi cập nhật người dùng');
      modalEditUser.hide();
      window.location.reload();
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  });

  // 3. Reset Password
  const modalResetPassword = new bootstrap.Modal(document.getElementById('modalResetPassword'));
  document.querySelectorAll('.btn-reset-pwd').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('resetPwdUserId').value = btn.getAttribute('data-id');
      document.getElementById('resetPwdUsername').textContent = btn.getAttribute('data-username');
      document.getElementById('inputNewPassword').value = '';
      modalResetPassword.show();
    });
  });

  document.getElementById('formResetPassword')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('resetPwdUserId').value;
    const newPassword = document.getElementById('inputNewPassword').value;

    try {
      const res = await fetch(`/api/security/users/${id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi đặt lại mật khẩu');
      modalResetPassword.hide();
      window.showAdminToast('Đã đặt lại mật khẩu thành công!', 'success');
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  });

  // 4. Toggle Lock/Unlock
  document.querySelectorAll('.btn-toggle-status').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const username = btn.getAttribute('data-username');
      const isDisabled = btn.getAttribute('data-disabled') === 'true';
      const newDisabledState = !isDisabled;

      const confirmMsg = newDisabledState
        ? `Bạn có chắc chắn muốn KHOÁ tài khoản "${username}"? Phiên đăng nhập đang hoạt động của người dùng sẽ bị huỷ ngay lập tức.`
        : `Mở khoá tài khoản "${username}" để người dùng có thể đăng nhập trở lại?`;

      if (!(await window.showAdminConfirm(confirmMsg, { title: newDisabledState ? 'Khoá tài khoản' : 'Mở khoá tài khoản', confirmText: newDisabledState ? 'Khoá tài khoản' : 'Mở khoá' }))) return;

      try {
        const res = await fetch(`/api/security/users/${id}/toggle-status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
          body: JSON.stringify({ isDisabled: newDisabledState }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || 'Lỗi cập nhật trạng thái');
        window.location.reload();
      } catch (err) {
        window.showAdminToast(err.message, 'error');
      }
    });
  });
});
