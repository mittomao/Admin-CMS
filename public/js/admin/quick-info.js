(function () {
  var storageKey = 'sc_quickinfo_collapsed';
  var inspectorStorageKey = 'tc_inspector_collapsed';

  function applyQuickInfoState() {
    var toggle = document.getElementById('scQuickInfoToggle');
    var body = document.getElementById('scQuickInfoBody');
    if (toggle && body) {
      try {
        var isCollapsed = localStorage.getItem(storageKey) === 'true';
        body.classList.toggle('d-none', isCollapsed);
        toggle.classList.toggle('collapsed', isCollapsed);
      } catch {
        // Ignore localStorage errors
      }
    }

    var inspector = document.getElementById('tcInspectorPane');
    var toggleBtn = document.getElementById('btnToggleInspector');
    if (inspector) {
      try {
        var hideInspector = localStorage.getItem(inspectorStorageKey) === 'true';
        inspector.classList.toggle('is-collapsed', hideInspector);
        if (toggleBtn) toggleBtn.classList.toggle('is-active', !hideInspector);
      } catch {
        // Ignore localStorage errors
      }
    }

    buildSectionOutline();
  }

  function buildSectionOutline() {
    var wrap = document.getElementById('tcInspectorOutlineWrap');
    var list = document.getElementById('tcInspectorOutline');
    if (!wrap || !list) return;

    var mainScroll = document.querySelector('.tc-editor-main-scroll');
    if (!mainScroll) {
      wrap.classList.add('d-none');
      return;
    }

    var sections = mainScroll.querySelectorAll('.accordion-item');
    if (!sections || sections.length === 0) {
      wrap.classList.add('d-none');
      return;
    }

    var itemsHtml = [];
    sections.forEach(function (sec, idx) {
      var btn = sec.querySelector('.accordion-button');
      if (!btn) return;
      var labelEl = btn.querySelector('.fw-bold, .font-semibold, span');
      var title = (labelEl ? labelEl.textContent : btn.textContent || '').trim().replace(/\s+/g, ' ');
      if (!title) title = 'Section ' + (idx + 1);
      var secId = sec.id || 'tc-sec-anchor-' + idx;
      if (!sec.id) sec.id = secId;

      itemsHtml.push(
        '<button type="button" class="tc-outline-item js-jump-section" data-target-section="' +
          secId.replace(/"/g, '&quot;') +
          '" title="' +
          title.replace(/"/g, '&quot;') +
          '">' +
          '<span class="tc-outline-dot"></span>' +
          '<span class="tc-outline-text">' +
          title.replace(/</g, '&lt;').replace(/>/g, '&gt;') +
          '</span>' +
          '</button>'
      );
    });

    if (itemsHtml.length === 0) {
      wrap.classList.add('d-none');
      return;
    }

    list.innerHTML = itemsHtml.join('');
    wrap.classList.remove('d-none');
  }

  function setInspectorCollapsed(collapsed) {
    var inspector = document.getElementById('tcInspectorPane');
    var toggleBtn = document.getElementById('btnToggleInspector');
    if (!inspector) return;
    inspector.classList.toggle('is-collapsed', collapsed);
    if (toggleBtn) toggleBtn.classList.toggle('is-active', !collapsed);
    try {
      localStorage.setItem(inspectorStorageKey, collapsed ? 'true' : 'false');
    } catch {
      // Ignore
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
          // Ignore
        }
        return;
      }

      if (e.target.closest('#btnToggleInspector')) {
        var insp = document.getElementById('tcInspectorPane');
        if (insp) setInspectorCollapsed(!insp.classList.contains('is-collapsed'));
        return;
      }

      if (e.target.closest('#btnCloseInspector')) {
        setInspectorCollapsed(true);
        return;
      }

      var copyBtn = e.target.closest('.js-qi-copy');
      if (copyBtn) {
        var txt = copyBtn.getAttribute('data-copy-text') || '';
        if (txt && navigator.clipboard) {
          navigator.clipboard.writeText(txt).then(function () {
            if (typeof window.showAdminToast === 'function') {
              window.showAdminToast('Đã sao chép vào clipboard.', 'success');
            }
          }).catch(function () {});
        }
        return;
      }

      var jumpBtn = e.target.closest('.js-jump-section');
      if (jumpBtn) {
        var secId = jumpBtn.getAttribute('data-target-section');
        var secEl = secId ? document.getElementById(secId) : null;
        if (secEl) {
          var collapseEl = secEl.querySelector('.accordion-collapse');
          if (collapseEl && !collapseEl.classList.contains('show') && window.bootstrap) {
            window.bootstrap.Collapse.getOrCreateInstance(collapseEl).show();
          }
          secEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyQuickInfoState);
  }
  window.applyQuickInfoState = applyQuickInfoState;
})();
