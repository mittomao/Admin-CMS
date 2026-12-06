document.addEventListener('DOMContentLoaded', () => {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

  // 1. Create Role
  const modalCreateRole = new bootstrap.Modal(document.getElementById('modalCreateRole'));
  document.getElementById('btnOpenCreateRoleModal')?.addEventListener('click', () => {
    document.getElementById('formCreateRole').reset();
    modalCreateRole.show();
  });

  document.getElementById('formCreateRole')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
      name: formData.get('name'),
      domain: formData.get('domain'),
      description: formData.get('description'),
      memberOf: formData.getAll('memberOf'),
    };

    try {
      const res = await fetch('/api/security/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi tạo vai trò');
      modalCreateRole.hide();
      window.location.reload();
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  });

  // 2. Edit Role
  const modalEditRole = new bootstrap.Modal(document.getElementById('modalEditRole'));
  document.querySelectorAll('.btn-edit-role').forEach(btn => {
    btn.addEventListener('click', () => {
      const role = JSON.parse(btn.getAttribute('data-role'));
      document.getElementById('editRoleId').value = role._id;
      document.getElementById('editRoleExpectedUpdatedAt').value = role.updatedAt || '';
      document.getElementById('editRoleName').value = role.name;
      document.getElementById('editRoleDomain').value = role.domain || 'treecraft';
      document.getElementById('editRoleDescription').value = role.description || '';

      const isSystem = Boolean(role.isSystem);
      const nameInput = document.getElementById('editRoleName');
      const notice = document.getElementById('systemRoleNotice');
      if (isSystem) {
        nameInput.setAttribute('readonly', 'true');
        nameInput.classList.add('bg-slate-50', 'text-slate-500');
        notice.classList.remove('d-none');
      } else {
        nameInput.removeAttribute('readonly');
        nameInput.classList.remove('bg-slate-50', 'text-slate-500');
        notice.classList.add('d-none');
      }

      // Reset checkboxes and hide current role row to prevent self-selection
      document.querySelectorAll('.edit-memberof-checkbox').forEach(chk => { chk.checked = false; });
      document.querySelectorAll('.edit-memberof-item').forEach(item => { item.classList.remove('d-none'); });

      const selfRow = document.getElementById(`memberof-row-${role._id}`);
      if (selfRow) selfRow.classList.add('d-none');

      if (Array.isArray(role.memberOf)) {
        role.memberOf.forEach(p => {
          const pId = p._id || p;
          const chk = document.getElementById(`role-parent-chk-${pId}`);
          if (chk) chk.checked = true;
        });
      }

      modalEditRole.show();
    });
  });

  document.getElementById('formEditRole')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editRoleId').value;
    const formData = new FormData(e.target);
    const data = {
      name: formData.get('name'),
      domain: formData.get('domain'),
      description: formData.get('description'),
      expectedUpdatedAt: document.getElementById('editRoleExpectedUpdatedAt').value,
      memberOf: formData.getAll('memberOf'),
    };

    try {
      const res = await fetch(`/api/security/roles/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi cập nhật vai trò');
      modalEditRole.hide();
      window.location.reload();
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  });

  // 3. Delete Role
  document.querySelectorAll('.btn-delete-role').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const name = btn.getAttribute('data-name');

      if (!(await window.showAdminConfirm(`Bạn có chắc chắn muốn xoá vai trò "${name}"? Các quy tắc phân quyền liên kết với vai trò này sẽ bị gỡ bỏ.`, { title: 'Xoá vai trò', confirmText: 'Xoá vai trò' }))) {
        return;
      }

      try {
        const res = await fetch(`/api/security/roles/${id}`, {
          method: 'DELETE',
          headers: { 'X-CSRF-Token': csrfToken },
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || 'Lỗi xoá vai trò');
        window.location.reload();
      } catch (err) {
        window.showAdminToast(err.message, 'error');
      }
    });
  });
});
