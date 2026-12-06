function __getPageCsrf() {
  const m = document.querySelector('meta[name="csrf-token"]');
  return m ? m.getAttribute('content') || '' : '';
}

function __readPageJson(id, fallback) {
  const el = document.getElementById(id);
  if (!el) return fallback;
  try {
    return JSON.parse(el.textContent || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

async function triggerQuickPublish(mode) {
  const confirmFn =
    typeof window.tcConfirm === 'function'
      ? () =>
          window.tcConfirm({
            title: 'Xác nhận xuất bản',
            message: `Bạn có chắc chắn muốn bắt đầu ${mode} Publish không?`,
            variant: 'info',
            confirmText: 'Bắt đầu Publish',
          })
      : () =>
          window.showAdminConfirm(`Bạn có chắc chắn muốn bắt đầu ${mode} Publish không?`, {
            title: 'Xác nhận xuất bản',
            confirmText: 'Bắt đầu Publish',
          });

  if (!(await confirmFn())) return;

  try {
    const resp = await fetch('/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': __getPageCsrf(),
      },
      body: JSON.stringify({
        mode,
        includeSubitems: true,
        includeRelated: true,
        languages: __readPageJson('publishManagerData', { languages: [] }).languages,
      }),
    });

    const res = await resp.json();
    if (!resp.ok || !res.success) {
      throw new Error(res.message || 'Lỗi khi bắt đầu xuất bản');
    }

    if (typeof window.tcNotify === 'function') {
      window.tcNotify('Đã thêm tác vụ xuất bản vào hàng đợi.', 'success');
    } else if (typeof window.showAdminToast === 'function') {
      window.showAdminToast('Đã thêm tác vụ xuất bản vào hàng đợi.', 'success');
    }
    setTimeout(() => window.location.reload(), 600);
  } catch (err) {
    if (typeof window.tcNotify === 'function') {
      window.tcNotify(err.message, 'danger');
    } else if (typeof window.showAdminToast === 'function') {
      window.showAdminToast(err.message, 'error');
    }
  }
}

async function triggerCleanupWeb() {
  const ok =
    typeof window.tcConfirm === 'function'
      ? await window.tcConfirm({
          title: 'Dọn dẹp Web Store',
          message: 'Bạn có chắc chắn muốn dọn dẹp các bản ghi mồ côi trên Web Store không?',
          variant: 'warning',
          confirmText: 'Đồng ý dọn dẹp',
        })
      : await window.showAdminConfirm('Bạn có chắc chắn muốn dọn dẹp các bản ghi mồ côi trên Web Store không?', {
          title: 'Dọn dẹp Web Store',
          confirmText: 'Đồng ý dọn dẹp',
        });

  if (!ok) return;

  try {
    const resp = await fetch('/api/publish/cleanup', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': __getPageCsrf(),
      },
    });
    const res = await resp.json();
    if (!resp.ok || res.success === false) {
      throw new Error(res.message || 'Lỗi khi dọn dẹp Web Store');
    }
    const msg = `Dọn dẹp hoàn tất. Đã gỡ bỏ ${res.removedCount || 0} mục.`;
    if (typeof window.tcNotify === 'function') window.tcNotify(msg, 'success');
    else if (typeof window.showAdminToast === 'function') window.showAdminToast(msg, 'success');
    setTimeout(() => window.location.reload(), 600);
  } catch (err) {
    if (typeof window.tcNotify === 'function') window.tcNotify(err.message, 'danger');
    else if (typeof window.showAdminToast === 'function') window.showAdminToast(err.message, 'error');
  }
}

async function cancelPublishJob(jobId) {
  if (!jobId) return;
  try {
    const resp = await fetch(`/api/publish/jobs/${jobId}/cancel`, {
      method: 'POST',
      headers: { 'X-CSRF-Token': __getPageCsrf() },
    });
    const res = await resp.json();
    const msg = res.message || 'Đã hủy tác vụ xuất bản.';
    if (typeof window.tcNotify === 'function') window.tcNotify(msg, 'info');
    else if (typeof window.showAdminToast === 'function') window.showAdminToast(msg, 'info');
    setTimeout(() => window.location.reload(), 600);
  } catch (err) {
    if (typeof window.tcNotify === 'function') window.tcNotify(err.message, 'danger');
    else if (typeof window.showAdminToast === 'function') window.showAdminToast(err.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.js-quick-publish').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-publish-mode') || 'Smart';
      triggerQuickPublish(mode);
    });
  });

  document.getElementById('btnCleanupWeb')?.addEventListener('click', () => {
    triggerCleanupWeb();
  });

  document.getElementById('btnRefreshPublishQueue')?.addEventListener('click', () => {
    window.location.reload();
  });

  document.querySelectorAll('.js-cancel-publish-job').forEach((btn) => {
    btn.addEventListener('click', () => {
      cancelPublishJob(btn.getAttribute('data-job-id'));
    });
  });
});
