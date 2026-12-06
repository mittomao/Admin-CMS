(function () {
  function readJson(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || 'null');
    } catch {
      return null;
    }
  }

  var ceCfg = readJson('contentEditorConfig');
  if (ceCfg) {
    window.__INITIAL_ITEM_ID__ = ceCfg.initialItemId || '';
    window.__CURRENT_DB__ = ceCfg.currentDb || 'master';
    window.__CAN_READ_WEB__ = Boolean(ceCfg.canReadWeb);
  }

  var tplCfg = readJson('activeTemplateConfig');
  if (tplCfg) {
    window.__ACTIVE_TEMPLATE_ID__ = tplCfg.id || '';
    window.__ACTIVE_TEMPLATE_UPDATED_AT__ = tplCfg.updatedAt || '';
  }
})();
