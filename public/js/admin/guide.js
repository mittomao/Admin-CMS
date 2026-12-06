(function () {
  const STORAGE_KEY = 'tc_onboarding_checklist_v1';
  const checkboxes = Array.from(document.querySelectorAll('.js-guide-step-check'));
  const progressText = document.getElementById('guideProgressText');
  const progressBar = document.getElementById('guideProgressBar');
  const resetBtn = document.getElementById('guideResetChecklistBtn');

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function renderProgress() {
    const state = loadState();
    let done = 0;
    checkboxes.forEach((cb) => {
      const id = cb.getAttribute('data-step-id');
      const checked = Boolean(state[id]);
      cb.checked = checked;
      if (checked) done += 1;
      const titleEl = cb.closest('label')?.querySelector('.js-step-title');
      if (titleEl) {
        titleEl.classList.toggle('line-through', checked);
        titleEl.classList.toggle('text-slate-400', checked);
      }
    });
    const total = checkboxes.length || 1;
    const pct = Math.round((done / total) * 100);
    if (progressText) progressText.textContent = `${done}/${total} hoàn thành (${pct}%)`;
    if (progressBar) progressBar.style.width = `${pct}%`;
  }

  checkboxes.forEach((cb) => {
    cb.addEventListener('change', () => {
      const state = loadState();
      state[cb.getAttribute('data-step-id')] = cb.checked;
      saveState(state);
      renderProgress();
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      saveState({});
      renderProgress();
    });
  }

  renderProgress();

  // Realtime keyword filter across checklist, concepts, role cards, glossary and FAQs
  const searchInput = document.getElementById('guideSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().toLowerCase();
      document.querySelectorAll('.guide-searchable').forEach((el) => {
        const blob = el.getAttribute('data-search') || el.textContent.toLowerCase();
        el.classList.toggle('d-none', Boolean(q) && !blob.includes(q));
      });
    });
  }
})();
