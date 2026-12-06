(function () {
  const root = document.getElementById('fieldsSetupGuideRoot');
  if (!root) return;

  const searchInput = document.getElementById('fgAdminSearchInput');
  const countBadge = document.getElementById('fgAdminResultCount');
  const emptyState = document.getElementById('fgAdminEmptyState');
  const expandBtn = document.getElementById('fgAdminExpandAll');
  const collapseBtn = document.getElementById('fgAdminCollapseAll');
  const catPills = Array.from(root.querySelectorAll('.js-fg-cat-pill'));
  const sections = Array.from(root.querySelectorAll('.js-fg-section'));
  const cards = Array.from(root.querySelectorAll('.js-fg-card'));

  let activeCat = 'all';
  const totalCount = cards.length;

  function applyFilters() {
    const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
    let visibleTotal = 0;

    sections.forEach((sec) => {
      const secCat = sec.getAttribute('data-cat');
      let visibleInSec = 0;
      sec.querySelectorAll('.js-fg-card').forEach((card) => {
        const blob = card.getAttribute('data-search') || '';
        const matchCat = activeCat === 'all' || secCat === activeCat;
        const matchQuery = !q || blob.includes(q);
        const show = matchCat && matchQuery;
        card.classList.toggle('d-none', !show);
        if (show) {
          visibleInSec += 1;
          visibleTotal += 1;
        }
      });
      sec.classList.toggle('d-none', visibleInSec === 0);
    });

    if (countBadge) countBadge.textContent = `${visibleTotal} / ${totalCount} fields`;
    if (emptyState) emptyState.classList.toggle('d-none', visibleTotal > 0);
  }

  function setAllPanels(expand) {
    cards.forEach((card) => {
      if (card.classList.contains('d-none')) return;
      const trigger = card.querySelector('.js-fg-trigger');
      const panel = card.querySelector('.js-fg-panel');
      const chevron = card.querySelector('.js-fg-chevron');
      if (panel) panel.classList.toggle('d-none', !expand);
      if (trigger) trigger.setAttribute('aria-expanded', String(expand));
      if (chevron) chevron.classList.toggle('rotate-180', expand);
    });
  }

  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (expandBtn) expandBtn.addEventListener('click', () => setAllPanels(true));
  if (collapseBtn) collapseBtn.addEventListener('click', () => setAllPanels(false));

  catPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      activeCat = pill.getAttribute('data-cat') || 'all';
      catPills.forEach((p) => {
        const isAct = p === pill;
        p.classList.toggle('btn-dark', isAct);
        p.classList.toggle('btn-outline-secondary', !isAct);
      });
      applyFilters();
    });
  });

  root.addEventListener('click', (e) => {
    const trigger = e.target.closest('.js-fg-trigger');
    if (trigger) {
      const panelId = trigger.getAttribute('aria-controls');
      const panel = document.getElementById(panelId);
      const chevron = trigger.querySelector('.js-fg-chevron');
      if (panel) {
        const isHidden = panel.classList.toggle('d-none');
        trigger.setAttribute('aria-expanded', String(!isHidden));
        if (chevron) chevron.classList.toggle('rotate-180', !isHidden);
      }
      return;
    }

    const copyBtn = e.target.closest('.js-fg-copy-btn');
    if (copyBtn) {
      const box = copyBtn.closest('.rounded-xl');
      const codeEl = box ? box.querySelector('.js-fg-code-source') : null;
      const code = codeEl ? codeEl.textContent || '' : '';
      if (!code) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => {
          const prev = copyBtn.innerHTML;
          copyBtn.innerHTML = '<i class="ti ti-check me-1"></i> Đã copy!';
          if (typeof window.showAdminToast === 'function') {
            window.showAdminToast('Đã copy đoạn code EJS vào clipboard.', 'success');
          }
          setTimeout(() => {
            copyBtn.innerHTML = prev;
          }, 1500);
        });
      }
    }
  });
})();
