function __getPageCsrf() { const m = document.querySelector('meta[name="csrf-token"]'); return m ? (m.getAttribute('content') || '') : ''; }
document.addEventListener('DOMContentLoaded', () => {
  const csrfToken = __getPageCsrf();
  let activeItemId = null;

  // Restore flow
  const restoreModalEl = document.getElementById('modal-restore');
  const restoreModal = restoreModalEl ? new bootstrap.Modal(restoreModalEl) : null;
  const restoreParentInfo = document.getElementById('restore-parent-info');
  const restoreParentSelector = document.getElementById('restore-parent-selector-container');
  const restoreTargetParentInput = document.getElementById('restore-target-parent-id');

  document.querySelectorAll('.btn-restore').forEach(btn => {
    btn.addEventListener('click', async () => {
      activeItemId = btn.dataset.id;
      document.getElementById('restore-item-name').textContent = btn.dataset.name;
      restoreParentInfo.textContent = 'Đang kiểm tra vị trí cha ban đầu...';
      restoreParentSelector.style.display = 'none';
      restoreTargetParentInput.value = '';
      restoreModal.show();

      try {
        const res = await fetch(`/api/recycle-bin/${activeItemId}`);
        const data = await res.json();
        if (data.success) {
          const { parentStatus } = data.data;
          if (parentStatus.originalParentExists && !parentStatus.isOriginalParentDeleted) {
            restoreParentInfo.innerHTML = `<span class="text-success"><i class="ti ti-check"></i> Node cha gốc hợp lệ:</span> <strong>${parentStatus.originalParentName}</strong> (ID: <code>${parentStatus.originalParentId}</code>)`;
          } else {
            restoreParentInfo.innerHTML = `<span class="text-warning"><i class="ti ti-alert-triangle"></i> Node cha gốc không còn tồn tại hoặc đang trong Thùng rác.</span> Vui lòng nhập ID cha đích bên dưới.`;
            restoreParentSelector.style.display = 'block';
          }
        }
      } catch (err) {
        restoreParentInfo.textContent = 'Không thể kiểm tra node cha gốc.';
      }
    });
  });

  document.getElementById('btn-confirm-restore')?.addEventListener('click', async () => {
    if (!activeItemId) return;
    const targetParentId = restoreTargetParentInput.value.trim() || undefined;
    const renameIfDuplicate = document.getElementById('restore-rename-duplicate').checked;

    try {
      const res = await fetch(`/api/recycle-bin/restore/${activeItemId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
          'CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ targetParentId, renameIfDuplicate }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        restoreModal.hide();
        window.location.reload();
      } else {
        window.showAdminToast(data?.message || `Lỗi khi khôi phục item (Mã: ${res.status}).`, 'error');
      }
    } catch (err) {
      console.error(err);
      window.showAdminToast('Lỗi kết nối máy chủ khi khôi phục: ' + (err.message || err), 'error');
    }
  });

  // Purge flow
  const purgeModalEl = document.getElementById('modal-purge');
  const purgeModal = purgeModalEl ? new bootstrap.Modal(purgeModalEl) : null;
  const purgeRefsContainer = document.getElementById('purge-references-container');

  document.querySelectorAll('.btn-purge').forEach(btn => {
    btn.addEventListener('click', async () => {
      activeItemId = btn.dataset.id;
      document.getElementById('purge-item-name').textContent = btn.dataset.name;
      purgeRefsContainer.innerHTML = 'Đang kiểm tra toàn vẹn tham chiếu...';
      purgeModal.show();

      try {
        const res = await fetch(`/api/recycle-bin/${activeItemId}`, {
          headers: { 'Accept': 'application/json' },
        });
        const data = await res.json().catch(() => null);
        if (data && data.success && data.data.references) {
          const refs = data.data.references;
          if (refs.blockingCount > 0) {
            purgeRefsContainer.innerHTML = `<div class="alert alert-danger p-2 mb-0"><strong>Chặn xóa:</strong> Có ${refs.blockingCount} thành phần đang phụ thuộc vào item này.</div>`;
          } else {
            purgeRefsContainer.innerHTML = `<div class="text-success"><i class="ti ti-check"></i> Không có ràng buộc phụ thuộc chặn xoá.</div>`;
          }
        }
      } catch (err) {
        purgeRefsContainer.innerHTML = '';
      }
    });
  });

  document.getElementById('btn-confirm-purge')?.addEventListener('click', async () => {
    if (!activeItemId) return;

    try {
      const res = await fetch(`/api/recycle-bin/purge/${activeItemId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
          'CSRF-Token': csrfToken,
        },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        purgeModal.hide();
        window.location.reload();
      } else {
        window.showAdminToast(data?.message || `Lỗi khi xóa vĩnh viễn item (Mã: ${res.status}).`, 'error');
      }
    } catch (err) {
      console.error(err);
      window.showAdminToast('Lỗi kết nối máy chủ khi xóa vĩnh viễn: ' + (err.message || err), 'error');
    }
  });

  // Purge All
  document.getElementById('btn-purge-all')?.addEventListener('click', async () => {
    if (!(await window.showAdminConfirm('Bạn có chắc chắn muốn DỌN SẠCH toàn bộ Thùng rác? Toàn bộ các mục trong thùng rác sẽ bị xóa vĩnh viễn không thể khôi phục.', { title: 'Dọn sạch Thùng rác', confirmText: 'Xóa vĩnh viễn tất cả' }))) {
      return;
    }
    try {
      const res = await fetch('/api/recycle-bin/purge-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-Token': csrfToken,
          'CSRF-Token': csrfToken,
        },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        window.location.reload();
      } else {
        window.showAdminToast(data?.message || `Lỗi khi dọn sạch Thùng rác (Mã: ${res.status}).`, 'error');
      }
    } catch (err) {
      console.error(err);
      window.showAdminToast('Lỗi kết nối khi dọn sạch Thùng rác: ' + (err.message || err), 'error');
    }
  });
});
