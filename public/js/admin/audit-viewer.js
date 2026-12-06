document.addEventListener('DOMContentLoaded', () => {
  const detailModalEl = document.getElementById('modal-log-details');
  const detailModal = detailModalEl ? new bootstrap.Modal(detailModalEl) : null;
  const jsonContent = document.getElementById('log-json-content');

  document.querySelectorAll('.btn-view-log').forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        const raw = btn.getAttribute('data-log');
        const obj = JSON.parse(raw);
        if (jsonContent) jsonContent.textContent = JSON.stringify(obj, null, 2);
        if (detailModal) detailModal.show();
      } catch (err) {
        console.error('Cannot parse log data', err);
      }
    });
  });
});
