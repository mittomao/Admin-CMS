(function () {
  var storageKey = 'sc_quickinfo_collapsed';

  function applyQuickInfoState() {
    var toggle = document.getElementById('scQuickInfoToggle');
    var body = document.getElementById('scQuickInfoBody');
    if (!toggle || !body) return;
    try {
      var isCollapsed = localStorage.getItem(storageKey) === 'true';
      body.classList.toggle('d-none', isCollapsed);
      toggle.classList.toggle('collapsed', isCollapsed);
    } catch {
      // Ignore localStorage access errors
    }
  }

  if (!window.__scQuickInfoBound) {
    window.__scQuickInfoBound = true;

    document.addEventListener('click', function (e) {
      var toggle = e.target.closest('#scQuickInfoToggle');
      if (toggle) {
        var body = document.getElementById('scQuickInfoBody');
        if (!body) return;
        var willCollapse = !body.classList.contains('d-none');
        body.classList.toggle('d-none', willCollapse);
        toggle.classList.toggle('collapsed', willCollapse);
        try {
          localStorage.setItem(storageKey, willCollapse ? 'true' : 'false');
        } catch {
          // Ignore localStorage access errors
        }
        return;
      }

      var link = e.target.closest('.sc-quick-info-link[data-template-id], .sc-quick-info-link[data-source-id]');
      if (link) {
        var targetId = link.getAttribute('data-template-id') || link.getAttribute('data-source-id');
        if (targetId && typeof window.activateTreeNodeById === 'function') {
          e.preventDefault();
          window.activateTreeNodeById(targetId);
        } else if (targetId && typeof window.navigateToItem === 'function') {
          e.preventDefault();
          window.navigateToItem(targetId, true);
        }
      }
    });
  }

  applyQuickInfoState();
  window.applyQuickInfoState = applyQuickInfoState;
})();
