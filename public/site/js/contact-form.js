(function () {
  var form = document.getElementById('tcContactForm');
  var alertBox = document.getElementById('tcContactAlert');
  var submitBtn = document.getElementById('tcContactSubmit');
  if (!form) return;

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang gửi...';
    }
    if (alertBox) alertBox.className = 'hidden';

    try {
      var fd = new FormData(form);
      var payload = Object.fromEntries(fd.entries());
      payload.pageUrl = window.location.pathname;

      var res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      var data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gửi thông tin thất bại.');
      }

      form.reset();
      if (alertBox) {
        alertBox.className = 'mb-5 p-3.5 rounded-xl text-sm font-medium bg-emerald-50 text-emerald-800 border border-emerald-200';
        alertBox.textContent = data.message;
      }
    } catch (err) {
      if (alertBox) {
        alertBox.className = 'mb-5 p-3.5 rounded-xl text-sm font-medium bg-red-50 text-red-800 border border-red-200';
        alertBox.textContent = err.message;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Gửi liên hệ';
      }
    }
  });
})();
