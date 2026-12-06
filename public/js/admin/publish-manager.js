function __getPageCsrf() { const m = document.querySelector('meta[name="csrf-token"]'); return m ? (m.getAttribute('content') || '') : ''; }
function __readPageJson(id, fallback) { const el = document.getElementById(id); if (!el) return fallback; try { return JSON.parse(el.textContent || 'null') ?? fallback; } catch { return fallback; } }
async function triggerQuickPublish(mode) {
    if (!(await window.showAdminConfirm(`Bạn có chắc chắn muốn bắt đầu ${mode} Publish không?`, { title: 'Xác nhận xuất bản', confirmText: 'Bắt đầu Publish' }))) return;

    try {
      const resp = await fetch('/api/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': __getPageCsrf()
        },
        body: JSON.stringify({
          mode,
          includeSubitems: true,
          includeRelated: true,
          languages: __readPageJson('publishManagerData', { languages: [] }).languages
        })
      });

      const res = await resp.json();
      if (!resp.ok || !res.success) {
        throw new Error(res.message || 'Lỗi khi bắt đầu xuất bản');
      }

      window.showAdminToast('Đã thêm tác vụ xuất bản vào hàng đợi.', 'success');
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  }

  async function triggerCleanupWeb() {
    if (!(await window.showAdminConfirm('Bạn có chắc chắn muốn dọn dẹp các bản ghi mồ côi trên Web Store không?', { title: 'Dọn dẹp Web Store', confirmText: 'Đồng ý dọn dẹp' }))) return;

    try {
      const resp = await fetch('/api/publish/cleanup', {
        method: 'POST',
        headers: {
          'X-CSRF-Token': __getPageCsrf()
        }
      });
      const res = await resp.json();
      window.showAdminToast(`Dọn dẹp hoàn tất. Đã gỡ bỏ ${res.removedCount || 0} mục.`, 'success');
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  }

  async function cancelPublishJob(jobId) {
    try {
      const resp = await fetch(`/api/publish/jobs/${jobId}/cancel`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': __getPageCsrf() }
      });
      const res = await resp.json();
      window.showAdminToast(res.message || 'Đã hủy tác vụ xuất bản.', 'info');
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      window.showAdminToast(err.message, 'error');
    }
  }
