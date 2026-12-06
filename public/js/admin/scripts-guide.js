(function () {
  const root = document.getElementById('scriptsGuideRoot');
  if (!root) return;

  const searchInput = document.getElementById('scriptsSearchInput');
  const countBadge = document.getElementById('scriptsVisibleCount');
  const emptyState = document.getElementById('scriptsEmptyState');
  const riskButtons = Array.from(root.querySelectorAll('.js-risk-filter'));
  const catButtons = Array.from(root.querySelectorAll('.js-cat-filter'));
  const sections = Array.from(root.querySelectorAll('.js-script-section'));
  const items = Array.from(root.querySelectorAll('.js-script-item'));

  let activeRisk = 'all';
  let activeCat = 'all';
  const totalCount = items.length;

  function applyFilters() {
    const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
    let visibleTotal = 0;

    sections.forEach((sec) => {
      const secCat = sec.getAttribute('data-cat');
      let visibleInSection = 0;

      sec.querySelectorAll('.js-script-item').forEach((item) => {
        const risk = item.getAttribute('data-risk');
        const blob = item.getAttribute('data-search') || '';
        const matchCat = activeCat === 'all' || secCat === activeCat;
        const matchRisk = activeRisk === 'all' || risk === activeRisk;
        const matchQuery = !q || blob.includes(q);
        const show = matchCat && matchRisk && matchQuery;

        item.classList.toggle('d-none', !show);
        if (show) {
          visibleInSection += 1;
          visibleTotal += 1;
        }
      });

      sec.classList.toggle('d-none', visibleInSection === 0);
    });

    if (countBadge) {
      countBadge.textContent = `${visibleTotal} / ${totalCount} lệnh`;
    }
    if (emptyState) {
      emptyState.classList.toggle('d-none', visibleTotal > 0);
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', applyFilters);
  }

  riskButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRisk = btn.getAttribute('data-risk') || 'all';
      riskButtons.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('btn-primary', isActive);
        b.classList.toggle('btn-outline-secondary', !isActive);
      });
      applyFilters();
    });
  });

  catButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.getAttribute('data-cat') || 'all';
      catButtons.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('btn-dark', isActive);
        b.classList.toggle('btn-outline-secondary', !isActive);
      });
      applyFilters();
    });
  });

  // 1-click Copy Command
  root.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('.js-copy-cmd');
    if (!copyBtn) return;
    const cmd = copyBtn.getAttribute('data-cmd') || '';
    if (!cmd) return;

    const onCopied = () => {
      const prevHtml = copyBtn.innerHTML;
      copyBtn.innerHTML = '<i class="ti ti-check text-emerald-600"></i> Đã copy';
      if (typeof window.showAdminToast === 'function') {
        window.showAdminToast(`Đã copy lệnh: ${cmd.slice(0, 60)}${cmd.length > 60 ? '...' : ''}`, 'success');
      }
      setTimeout(() => {
        copyBtn.innerHTML = prevHtml;
      }, 1500);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cmd).then(onCopied).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = cmd;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onCopied();
      } catch {
        // Ignore clipboard errors
      }
      document.body.removeChild(ta);
    }
  });
})();
