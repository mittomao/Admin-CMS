(function () {
  var root = document.getElementById('fgAccordionRoot');
  if (!root) return;

  // 1. Toggle individual accordion
  root.addEventListener('click', function (e) {
    var trigger = e.target.closest('.fg-acc-trigger');
    if (trigger) {
      var panelId = trigger.getAttribute('aria-controls');
      var panel = document.getElementById(panelId);
      var chevron = trigger.querySelector('.fg-acc-chevron');
      if (panel) {
        var isHidden = panel.classList.toggle('hidden');
        trigger.setAttribute('aria-expanded', String(!isHidden));
        if (chevron) chevron.classList.toggle('rotate-180', !isHidden);
      }
      return;
    }

    // 2. Copy EJS snippet 1-click
    var copyBtn = e.target.closest('.fg-copy-btn');
    if (copyBtn) {
      var box = copyBtn.closest('.rounded-xl');
      var codeEl = box ? box.querySelector('.fg-code-source') : null;
      if (codeEl && navigator.clipboard) {
        navigator.clipboard.writeText(codeEl.textContent || '').then(function () {
          var old = copyBtn.textContent;
          copyBtn.textContent = 'Đã copy!';
          setTimeout(function () {
            copyBtn.textContent = old;
          }, 1500);
        });
      }
    }
  });

  // 3. Expand All / Collapse All
  function setAllPanels(expand) {
    root.querySelectorAll('.fg-field-card:not(.hidden)').forEach(function (card) {
      var trigger = card.querySelector('.fg-acc-trigger');
      var panel = card.querySelector('.fg-acc-panel');
      var chevron = card.querySelector('.fg-acc-chevron');
      if (panel) panel.classList.toggle('hidden', !expand);
      if (trigger) trigger.setAttribute('aria-expanded', String(expand));
      if (chevron) chevron.classList.toggle('rotate-180', expand);
    });
  }

  var expandBtn = document.getElementById('fgExpandAllBtn');
  var collapseBtn = document.getElementById('fgCollapseAllBtn');
  if (expandBtn) expandBtn.addEventListener('click', function () { setAllPanels(true); });
  if (collapseBtn) collapseBtn.addEventListener('click', function () { setAllPanels(false); });

  // 4. Realtime Search + Category Filter
  var activeCat = 'ALL';
  var searchInput = document.getElementById('fgSearchInput');
  var resultCount = document.getElementById('fgResultCount');
  var pills = document.querySelectorAll('.fg-cat-pill');

  function applyFilter() {
    var q = (searchInput ? searchInput.value : '').trim().toLowerCase();
    var visibleTotal = 0;

    root.querySelectorAll('.fg-category-section').forEach(function (sec) {
      var secCat = sec.getAttribute('data-category');
      var visibleInSec = 0;
      sec.querySelectorAll('.fg-field-card').forEach(function (card) {
        var blob = card.getAttribute('data-search') || '';
        var matchCat = activeCat === 'ALL' || secCat === activeCat;
        var matchSearch = !q || blob.indexOf(q) !== -1;
        var show = matchCat && matchSearch;
        card.classList.toggle('hidden', !show);
        if (show) {
          visibleInSec += 1;
          visibleTotal += 1;
        }
      });
      sec.classList.toggle('hidden', visibleInSec === 0);
    });

    if (resultCount) resultCount.textContent = visibleTotal + ' fields';
  }

  if (searchInput) searchInput.addEventListener('input', applyFilter);
  pills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      activeCat = pill.getAttribute('data-cat') || 'ALL';
      pills.forEach(function (p) {
        var isAct = p === pill;
        p.className = isAct
          ? 'fg-cat-pill px-3 py-1 rounded-full text-xs font-semibold bg-slate-900 text-white transition cursor-pointer'
          : 'fg-cat-pill px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer';
      });
      applyFilter();
    });
  });
})();
