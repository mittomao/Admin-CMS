'use strict';

(function initTreecraftScriptIde() {
  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') || '' : '';
  }

  function readBootstrapData() {
    const el = document.getElementById('scriptIdeData');
    if (!el) return { samples: [], savedScripts: [], snippets: [], ideEnabled: true };
    try {
      return JSON.parse(el.textContent || '{}');
    } catch {
      return { samples: [], savedScripts: [], snippets: [], ideEnabled: true };
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function notify(message, type) {
    if (typeof window.showAdminToast === 'function') {
      window.showAdminToast(message, type || 'info');
    } else if (typeof window.tcToast === 'function') {
      window.tcToast(message, type || 'info');
    } else if (typeof window.tcAlert === 'function') {
      window.tcAlert({ title: 'Script IDE', message, variant: type || 'info' });
    }
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(String(text ?? ''));
      notify(label || 'Đã sao chép vào clipboard.', 'success');
    } catch {
      notify('Không thể sao chép tự động trên trình duyệt này.', 'warning');
    }
  }

  function isDarkTheme() {
    return document.documentElement.getAttribute('data-bs-theme') === 'dark';
  }

  const state = {
    data: readBootstrapData(),
    editor: null,
    currentScriptId: null,
    currentScriptName: 'Untitled Script',
    activeTab: 'console',
    isOutputExpanded: false,
    lastLogs: [],
    lastError: '',
    consoleLevelFilter: 'all',
    consoleSearch: '',
    lastTables: [],
    activeTableIndex: 0,
    tableSearch: '',
    tableSortCol: null,
    tableSortDir: 'asc',
    isRunning: false,
  };

  function getEditorCode() {
    if (state.editor) return state.editor.getValue();
    const ta = document.getElementById('scriptCodeEditor');
    return ta ? ta.value : '';
  }

  function setEditorCode(code) {
    if (state.editor) {
      state.editor.setValue(String(code || ''));
      state.editor.focus();
    } else {
      const ta = document.getElementById('scriptCodeEditor');
      if (ta) ta.value = String(code || '');
    }
  }

  function insertAtCursor(snippet) {
    if (state.editor) {
      const doc = state.editor.getDoc();
      const cursor = doc.getCursor();
      doc.replaceRange(snippet + '\n', cursor);
      state.editor.focus();
      return;
    }
    const ta = document.getElementById('scriptCodeEditor');
    if (!ta) return;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    ta.value = ta.value.slice(0, start) + snippet + '\n' + ta.value.slice(end);
    ta.selectionStart = ta.selectionEnd = start + snippet.length + 1;
    ta.focus();
  }

  function updateCurrentScriptLabel(name, id) {
    state.currentScriptId = id || null;
    state.currentScriptName = name || 'Untitled Script';
    const el = document.getElementById('ideCurrentScriptName');
    if (el) {
      el.textContent = state.currentScriptName;
      el.title = state.currentScriptName;
    }
  }

  function initCodeEditor() {
    const textarea = document.getElementById('scriptCodeEditor');
    if (!textarea) return;

    const initialCode =
      state.data.samples && state.data.samples.length > 0
        ? state.data.samples[0].code
        : '// Viết script async/await với cms.* SDK\ncms.log("Xin chào Treecraft Script IDE!");\n';

    textarea.value = initialCode;
    if (state.data.samples && state.data.samples.length > 0) {
      updateCurrentScriptLabel(state.data.samples[0].name, null);
    }

    if (typeof window.CodeMirror === 'function') {
      state.editor = window.CodeMirror.fromTextArea(textarea, {
        mode: { name: 'javascript', json: false },
        theme: isDarkTheme() ? 'dracula' : 'default',
        lineNumbers: true,
        indentUnit: 2,
        tabSize: 2,
        indentWithTabs: false,
        lineWrapping: false,
        extraKeys: {
          'Ctrl-Enter': () => runCurrentScript(),
          'Cmd-Enter': () => runCurrentScript(),
          'Ctrl-S': () => saveCurrentScript(),
          'Cmd-S': () => saveCurrentScript(),
          Tab: (cm) => {
            if (cm.somethingSelected()) {
              cm.indentSelection('add');
            } else {
              cm.replaceSelection('  ', 'end');
            }
          },
        },
      });

      const syncTheme = () => {
        if (state.editor) {
          state.editor.setOption('theme', isDarkTheme() ? 'dracula' : 'default');
        }
      };

      window.addEventListener('themeChanged', syncTheme);
      const observer = new MutationObserver(syncTheme);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-bs-theme'],
      });
    } else {
      textarea.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          runCurrentScript();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          const s = textarea.selectionStart;
          const end = textarea.selectionEnd;
          textarea.value = textarea.value.slice(0, s) + '  ' + textarea.value.slice(end);
          textarea.selectionStart = textarea.selectionEnd = s + 2;
        }
      });
    }
  }

  function updateOutputActionButtons() {
    const copyBtn = document.getElementById('btnCopyOutput');
    const exportBtn = document.getElementById('btnExportCsv');
    const hasLogs = state.lastLogs.length > 0 || Boolean(state.lastError);
    const hasTables = state.lastTables.length > 0;

    if (copyBtn) {
      const showCopy = state.activeTab === 'table' ? hasTables : hasLogs;
      copyBtn.classList.toggle('d-none', !showCopy);
    }
    if (exportBtn) {
      exportBtn.classList.toggle('d-none', !hasTables);
    }
  }

  function switchOutputTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tc-ide-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    const consolePanel = document.getElementById('panelConsole');
    const tablePanel = document.getElementById('panelTable');
    if (consolePanel) consolePanel.classList.toggle('active', tabName === 'console');
    if (tablePanel) tablePanel.classList.toggle('active', tabName === 'table');
    updateOutputActionButtons();
  }

  function renderStats(result) {
    const el = document.getElementById('ideRunStats');
    if (!el) return;
    const stats = result.stats || {};
    const statusPill = result.success
      ? '<span class="tc-ide-pill tc-ide-pill-success"><i class="ti ti-check"></i>OK</span>'
      : '<span class="tc-ide-pill tc-ide-pill-danger"><i class="ti ti-x"></i>Error</span>';
    const modePill = stats.dryRun
      ? '<span class="tc-ide-pill tc-ide-pill-warning"><i class="ti ti-shield-half-filled"></i>Dry-Run</span>'
      : '<span class="tc-ide-pill tc-ide-pill-info"><i class="ti ti-bolt"></i>Executed</span>';

    el.innerHTML = [
      statusPill,
      modePill,
      `<span class="tc-ide-stat-item" title="Thời gian thực thi"><i class="ti ti-clock"></i>${Number(stats.durationMs || 0)}ms</span>`,
      `<span class="tc-ide-stat-item" title="Số lệnh đọc DB"><i class="ti ti-eye"></i>${Number(stats.readCount || 0)} đọc</span>`,
      `<span class="tc-ide-stat-item" title="Số lệnh ghi DB"><i class="ti ti-pencil"></i>${Number(stats.writeCount || 0)} ghi</span>`,
    ].join('');
  }

  function renderConsole() {
    const panel = document.getElementById('panelConsole');
    const badge = document.getElementById('consoleCountBadge');
    const allLogs = [...state.lastLogs];
    if (state.lastError && !allLogs.some((l) => l.level === 'error' && l.message === state.lastError)) {
      allLogs.push({ level: 'error', time: '', message: state.lastError });
    }

    if (badge) badge.textContent = String(allLogs.length);
    if (!panel) return;

    if (allLogs.length === 0) {
      panel.innerHTML = '<div class="tc-ide-console-empty">Script chạy thành công và không có log nào được in ra.</div>';
      updateOutputActionButtons();
      return;
    }

    const counts = { all: allLogs.length, info: 0, dryrun: 0, warn: 0, error: 0 };
    allLogs.forEach((l) => {
      const lv = l.level || 'info';
      if (counts[lv] !== undefined) counts[lv] += 1;
    });

    const keyword = state.consoleSearch.trim().toLowerCase();
    const filtered = allLogs.filter((entry) => {
      const lv = entry.level || 'info';
      if (state.consoleLevelFilter !== 'all' && lv !== state.consoleLevelFilter) return false;
      if (keyword && !String(entry.message || '').toLowerCase().includes(keyword)) return false;
      return true;
    });

    const filterPills = [
      { key: 'all', label: 'Tất cả' },
      { key: 'info', label: 'Info' },
      { key: 'dryrun', label: 'Dry-Run' },
      { key: 'warn', label: 'Warn' },
      { key: 'error', label: 'Error' },
    ]
      .filter((f) => f.key === 'all' || counts[f.key] > 0)
      .map(
        (f) =>
          `<button type="button" class="tc-ide-filter-pill ${state.consoleLevelFilter === f.key ? 'active' : ''} js-console-level" data-level="${f.key}">${f.label} <span>${counts[f.key]}</span></button>`
      )
      .join('');

    const toolbarHtml = `
      <div class="tc-ide-subtoolbar">
        <div class="tc-ide-filter-group">${filterPills}</div>
        <div class="tc-ide-search-box">
          <i class="ti ti-search"></i>
          <input type="text" id="consoleSearchInput" placeholder="Lọc log..." value="${escapeHtml(state.consoleSearch)}">
        </div>
      </div>
    `;

    if (filtered.length === 0) {
      panel.innerHTML = `${toolbarHtml}<div class="tc-ide-console-empty">Không có dòng log nào khớp bộ lọc.</div>`;
      bindConsoleFilterEvents();
      updateOutputActionButtons();
      return;
    }

    const lines = filtered.map((entry, idx) => {
      const level = entry.level || 'info';
      const timeStr = entry.time ? new Date(entry.time).toLocaleTimeString('vi-VN', { hour12: false }) : '--:--:--';
      return `
        <div class="tc-ide-log-line tc-ide-log-${escapeHtml(level)}">
          <span class="tc-ide-log-idx">${idx + 1}</span>
          <span class="tc-ide-log-time">${escapeHtml(timeStr)}</span>
          <span class="tc-ide-log-level">${escapeHtml(level.toUpperCase())}</span>
          <span class="tc-ide-log-msg">${escapeHtml(entry.message)}</span>
        </div>
      `;
    });

    panel.innerHTML = `${toolbarHtml}<div class="tc-ide-console-lines">${lines.join('')}</div>`;
    bindConsoleFilterEvents();
    updateOutputActionButtons();
  }

  function bindConsoleFilterEvents() {
    const input = document.getElementById('consoleSearchInput');
    if (input) {
      input.addEventListener('input', (e) => {
        state.consoleSearch = e.target.value;
        renderConsole();
        const nextInput = document.getElementById('consoleSearchInput');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      });
    }
  }

  function renderSmartCell(rawVal, colName) {
    if (rawVal === null || rawVal === undefined || rawVal === '') {
      return '<span class="tc-ide-cell-empty">—</span>';
    }
    if (typeof rawVal === 'boolean') {
      return rawVal
        ? '<span class="tc-ide-pill tc-ide-pill-success">true</span>'
        : '<span class="tc-ide-pill tc-ide-pill-muted">false</span>';
    }
    if (typeof rawVal === 'number') {
      return `<span class="tc-ide-cell-num">${escapeHtml(String(rawVal))}</span>`;
    }

    const text = typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal);
    const trimmed = text.trim();
    const colLower = String(colName || '').toLowerCase();

    // 1. URLs (http/https or /media/...)
    if (/^https?:\/\//i.test(trimmed) || /^\/media\//i.test(trimmed)) {
      const shortLabel = trimmed.length > 46 ? trimmed.slice(0, 32) + '…' + trimmed.slice(-12) : trimmed;
      return `
        <div class="tc-ide-cell-flex">
          <a href="${escapeHtml(trimmed)}" target="_blank" rel="noopener noreferrer" class="tc-ide-cell-link" title="${escapeHtml(trimmed)}">
            <i class="ti ti-external-link"></i>
            <span>${escapeHtml(shortLabel)}</span>
          </a>
          <button type="button" class="tc-ide-cell-copy js-copy-cell" data-copy="${escapeHtml(trimmed)}" title="Sao chép URL">
            <i class="ti ti-copy"></i>
          </button>
        </div>
      `;
    }

    // 2. CMS Tree Path (/root/...)
    if (/^\/root(\/|$)/i.test(trimmed)) {
      const editorHref = `/admin/content-editor?path=${encodeURIComponent(trimmed)}`;
      return `
        <div class="tc-ide-cell-flex">
          <span class="tc-ide-cell-path" title="${escapeHtml(trimmed)}">${escapeHtml(trimmed)}</span>
          <a href="${escapeHtml(editorHref)}" target="_blank" rel="noopener noreferrer" class="tc-ide-cell-copy" title="Mở trong Content Editor">
            <i class="ti ti-folder-open"></i>
          </a>
          <button type="button" class="tc-ide-cell-copy js-copy-cell" data-copy="${escapeHtml(trimmed)}" title="Sao chép đường dẫn">
            <i class="ti ti-copy"></i>
          </button>
        </div>
      `;
    }

    // 3. Short extension / type / status badges
    if (
      trimmed.length <= 16 &&
      (colLower.includes('ext') ||
        colLower.includes('type') ||
        colLower.includes('loại') ||
        colLower.includes('status') ||
        colLower.includes('trạng thái') ||
        /^(jpg|jpeg|png|webp|gif|svg|pdf|mp4|avif)$/i.test(trimmed))
    ) {
      return `<span class="tc-ide-cell-tag">${escapeHtml(trimmed)}</span>`;
    }

    // 4. Long text with clean truncation + copy button
    if (trimmed.length > 42) {
      return `
        <div class="tc-ide-cell-flex">
          <span class="tc-ide-cell-truncate" title="${escapeHtml(trimmed)}">${escapeHtml(trimmed)}</span>
          <button type="button" class="tc-ide-cell-copy js-copy-cell" data-copy="${escapeHtml(trimmed)}" title="Sao chép">
            <i class="ti ti-copy"></i>
          </button>
        </div>
      `;
    }

    return `<span class="tc-ide-cell-text" title="${escapeHtml(trimmed)}">${escapeHtml(trimmed)}</span>`;
  }

  function getFilteredSortedRows(activeTable) {
    const cols = activeTable.columns || [];
    let rows = Array.isArray(activeTable.rows) ? [...activeTable.rows] : [];

    const kw = state.tableSearch.trim().toLowerCase();
    if (kw) {
      rows = rows.filter((r) =>
        cols.some((c) => {
          const val = r && r[c] !== undefined && r[c] !== null ? r[c] : '';
          const s = typeof val === 'object' ? JSON.stringify(val) : String(val);
          return s.toLowerCase().includes(kw);
        })
      );
    }

    if (state.tableSortCol && cols.includes(state.tableSortCol)) {
      const col = state.tableSortCol;
      const dir = state.tableSortDir === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        const va = a?.[col] ?? '';
        const vb = b?.[col] ?? '';
        if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
        return String(va).localeCompare(String(vb), 'vi', { numeric: true, sensitivity: 'base' }) * dir;
      });
    }

    return rows;
  }

  function renderTables() {
    const panel = document.getElementById('panelTable');
    const badge = document.getElementById('tableCountBadge');
    if (badge) badge.textContent = String(state.lastTables.length);
    updateOutputActionButtons();
    if (!panel) return;

    if (state.lastTables.length === 0) {
      panel.innerHTML = '<div class="tc-ide-console-empty">Không có bảng dữ liệu nào được xuất từ lần chạy này.</div>';
      return;
    }

    const switcherHtml =
      state.lastTables.length > 1
        ? `<div class="tc-ide-table-switcher">
            ${state.lastTables
              .map(
                (t, idx) =>
                  `<button type="button" class="btn btn-sm ${idx === state.activeTableIndex ? 'btn-primary' : 'btn-white border'} js-select-table" data-table-index="${idx}">${escapeHtml(t.title)} (${t.rows.length})</button>`
              )
              .join('')}
          </div>`
        : '';

    const active = state.lastTables[state.activeTableIndex] || state.lastTables[0];
    const cols = active.columns || [];
    const totalRows = (active.rows || []).length;
    const rows = getFilteredSortedRows(active);

    const toolbarHtml = `
      ${switcherHtml}
      <div class="tc-ide-subtoolbar">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <strong class="tc-ide-table-heading">${escapeHtml(active.title)}</strong>
          <span class="tc-ide-pill tc-ide-pill-muted">${
            state.tableSearch.trim() ? `${rows.length} / ${totalRows} dòng` : `${totalRows} dòng`
          }</span>
        </div>
        <div class="tc-ide-search-box">
          <i class="ti ti-search"></i>
          <input type="text" id="tableSearchInput" placeholder="Tìm trong bảng..." value="${escapeHtml(state.tableSearch)}">
        </div>
      </div>
    `;

    if (totalRows === 0) {
      panel.innerHTML = `${toolbarHtml}<div class="tc-ide-console-empty">Bảng "${escapeHtml(active.title)}" không có dòng dữ liệu nào.</div>`;
      return;
    }

    if (rows.length === 0) {
      panel.innerHTML = `${toolbarHtml}<div class="tc-ide-console-empty">Không có dòng nào khớp từ khóa "${escapeHtml(state.tableSearch)}".</div>`;
      bindTableSearchEvent();
      return;
    }

    const thead = `
      <tr>
        <th class="tc-ide-col-idx">#</th>
        ${cols
          .map((c) => {
            const isSorted = state.tableSortCol === c;
            const icon = isSorted
              ? state.tableSortDir === 'asc'
                ? 'ti-sort-ascending'
                : 'ti-sort-descending'
              : 'ti-arrows-sort';
            return `<th class="tc-ide-sortable-th ${isSorted ? 'is-sorted' : ''} js-sort-col" data-col="${escapeHtml(c)}" title="Bấm để sắp xếp theo ${escapeHtml(c)}">
              <span class="tc-ide-th-inner">
                <span>${escapeHtml(c)}</span>
                <i class="ti ${icon}"></i>
              </span>
            </th>`;
          })
          .join('')}
      </tr>
    `;

    const tbody = rows
      .map(
        (r, rowIdx) => `
          <tr>
            <td class="tc-ide-col-idx">${rowIdx + 1}</td>
            ${cols.map((c) => `<td>${renderSmartCell(r ? r[c] : '', c)}</td>`).join('')}
          </tr>
        `
      )
      .join('');

    panel.innerHTML = `
      ${toolbarHtml}
      <div class="tc-ide-table-wrap">
        <table class="tc-ide-table">
          <thead>${thead}</thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>
    `;
    bindTableSearchEvent();
  }

  function bindTableSearchEvent() {
    const input = document.getElementById('tableSearchInput');
    if (input) {
      input.addEventListener('input', (e) => {
        state.tableSearch = e.target.value;
        renderTables();
        const nextInput = document.getElementById('tableSearchInput');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      });
    }
  }

  function exportActiveTableToCsv() {
    if (!state.lastTables.length) return;
    const table = state.lastTables[state.activeTableIndex] || state.lastTables[0];
    const cols = table.columns || [];
    const rows = getFilteredSortedRows(table);
    if (!cols.length || !rows.length) return;

    const csvEscape = (val) => {
      const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const lines = [
      cols.map(csvEscape).join(','),
      ...rows.map((r) => cols.map((c) => csvEscape(r ? r[c] : '')).join(',')),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = String(table.title || 'report')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `treecraft-${safeName || 'report'}-${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function copyCurrentOutput() {
    if (state.activeTab === 'table' && state.lastTables.length > 0) {
      const table = state.lastTables[state.activeTableIndex] || state.lastTables[0];
      const rows = getFilteredSortedRows(table);
      copyText(JSON.stringify(rows, null, 2), `Đã sao chép JSON bảng "${table.title}" (${rows.length} dòng).`);
      return;
    }
    const text = state.lastLogs
      .map((l) => `[${(l.level || 'info').toUpperCase()}] ${l.message}`)
      .join('\n');
    if (text) copyText(text, 'Đã sao chép toàn bộ Console logs.');
  }

  function clearOutput() {
    state.lastLogs = [];
    state.lastError = '';
    state.lastTables = [];
    state.activeTableIndex = 0;
    state.consoleLevelFilter = 'all';
    state.consoleSearch = '';
    state.tableSearch = '';
    state.tableSortCol = null;
    const statsEl = document.getElementById('ideRunStats');
    if (statsEl) statsEl.innerHTML = '<span class="text-muted">Đã xóa kết quả</span>';
    const cBadge = document.getElementById('consoleCountBadge');
    const tBadge = document.getElementById('tableCountBadge');
    if (cBadge) cBadge.textContent = '0';
    if (tBadge) tBadge.textContent = '0';
    const panelConsole = document.getElementById('panelConsole');
    const panelTable = document.getElementById('panelTable');
    if (panelConsole) {
      panelConsole.innerHTML =
        '<div class="tc-ide-console-empty">Console đã được làm sạch. Nhấn <strong>Ctrl+Enter</strong> để chạy lại.</div>';
    }
    if (panelTable) {
      panelTable.innerHTML =
        '<div class="tc-ide-console-empty">Gọi <code>cms.table(rows, \'Tiêu đề\')</code> trong script để xuất báo cáo dạng bảng.</div>';
    }
    updateOutputActionButtons();
  }

  function toggleExpandOutput() {
    state.isOutputExpanded = !state.isOutputExpanded;
    const shell = document.querySelector('.tc-ide-shell');
    const btn = document.getElementById('btnExpandOutput');
    if (shell) shell.classList.toggle('tc-ide-output-expanded', state.isOutputExpanded);
    if (btn) {
      btn.innerHTML = state.isOutputExpanded
        ? '<i class="ti ti-arrows-minimize"></i>'
        : '<i class="ti ti-arrows-maximize"></i>';
      btn.title = state.isOutputExpanded ? 'Thu gọn vùng kết quả' : 'Mở rộng vùng kết quả';
    }
  }

  async function runCurrentScript() {
    if (state.isRunning || !state.data.ideEnabled) return;
    const code = getEditorCode();
    if (!code.trim()) {
      notify('Vui lòng nhập nội dung script trước khi chạy.', 'warning');
      return;
    }

    const dryRunEl = document.getElementById('chkDryRun');
    const dryRun = dryRunEl ? dryRunEl.checked : true;

    if (!dryRun) {
      const confirmed =
        typeof window.tcConfirm === 'function'
          ? await window.tcConfirm({
              title: 'Chạy Script ở chế độ GHI THẬT?',
              message:
                'Chế độ Dry-Run đang TẮT. Mọi lệnh cms.updateItem / cms.createItem / cms.publishTree trong script sẽ thay đổi trực tiếp cơ sở dữ liệu.',
              variant: 'danger',
              confirmText: 'Xác nhận chạy thật',
            })
          : true;
      if (!confirmed) return;
    }

    const btnRun = document.getElementById('btnRunScript');
    state.isRunning = true;
    if (btnRun) {
      btnRun.disabled = true;
      btnRun.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Đang chạy...';
    }

    try {
      const resp = await fetch('/api/script-ide/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ code, dryRun }),
      });

      const res = await resp.json();
      state.lastLogs = Array.isArray(res.logs) ? res.logs : [];
      state.lastError = res.error || (!res.success ? res.message || '' : '');
      state.consoleLevelFilter = 'all';
      state.consoleSearch = '';
      state.lastTables = Array.isArray(res.tables) ? res.tables : [];
      state.activeTableIndex = 0;
      state.tableSearch = '';
      state.tableSortCol = null;

      renderStats(res);
      renderConsole();
      renderTables();

      if (state.lastTables.length > 0 && res.success) {
        switchOutputTab('table');
      } else {
        switchOutputTab('console');
      }

      if (!res.success) {
        notify(res.error || res.message || 'Script kết thúc với lỗi.', 'error');
      }
    } catch (err) {
      state.lastLogs = [];
      state.lastError = err.message || 'Không thể kết nối đến máy chủ.';
      renderConsole();
      switchOutputTab('console');
      notify('Lỗi kết nối khi thực thi script.', 'error');
    } finally {
      state.isRunning = false;
      if (btnRun) {
        btnRun.disabled = !state.data.ideEnabled;
        btnRun.innerHTML = '<i class="ti ti-player-play"></i><span>Chạy Script</span><kbd class="tc-ide-kbd">Ctrl+Enter</kbd>';
      }
    }
  }

  function renderSavedScriptsList() {
    const container = document.getElementById('savedScriptsList');
    const countEl = document.getElementById('savedScriptsCount');
    const list = state.data.savedScripts || [];
    if (countEl) countEl.textContent = String(list.length);
    if (!container) return;

    if (list.length === 0) {
      container.innerHTML = '<div class="tc-ide-empty-hint">Chưa có script nào được lưu.</div>';
      return;
    }

    container.innerHTML = list
      .map(
        (sc) => `
          <div class="tc-ide-saved-row" data-saved-id="${escapeHtml(sc._id)}">
            <button type="button" class="tc-ide-list-item js-load-saved" data-saved-id="${escapeHtml(sc._id)}" title="${escapeHtml(sc.description || sc.name)}">
              <div class="tc-ide-list-item-name">${escapeHtml(sc.name)}</div>
              <div class="tc-ide-list-item-meta">
                <span class="tc-ide-cat-tag">${escapeHtml(sc.category || 'Tùy chỉnh')}</span>
              </div>
            </button>
            <button type="button" class="tc-ide-delete-btn js-delete-saved" data-saved-id="${escapeHtml(sc._id)}" data-saved-name="${escapeHtml(sc.name)}" title="Xóa script">
              <i class="ti ti-trash"></i>
            </button>
          </div>
        `
      )
      .join('');
  }

  async function saveCurrentScript() {
    if (!state.data.ideEnabled) return;
    const code = getEditorCode();
    if (!code.trim()) {
      notify('Script đang trống, không thể lưu.', 'warning');
      return;
    }

    let name = state.currentScriptId ? state.currentScriptName : '';
    if (typeof window.tcPrompt === 'function') {
      const entered = await window.tcPrompt({
        title: 'Lưu Script vào hệ thống',
        message: 'Nhập tên gợi nhớ cho script này:',
        defaultValue: name || 'My Script',
        placeholder: 'Ví dụ: Quét bài viết thiếu SEO',
        confirmText: 'Lưu Script',
      });
      if (!entered || !entered.trim()) return;
      name = entered.trim();
    } else {
      return;
    }

    try {
      const resp = await fetch('/api/script-ide/scripts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({
          id: state.currentScriptId,
          name,
          code,
        }),
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) {
        notify(res.message || 'Không thể lưu script.', 'error');
        return;
      }

      const saved = res.data;
      const existingIdx = state.data.savedScripts.findIndex((s) => String(s._id) === String(saved._id));
      if (existingIdx >= 0) {
        state.data.savedScripts[existingIdx] = saved;
      } else {
        state.data.savedScripts.unshift(saved);
      }
      renderSavedScriptsList();
      updateCurrentScriptLabel(saved.name, saved._id);
      notify(res.message || 'Đã lưu script.', 'success');
    } catch {
      notify('Lỗi mạng khi lưu script.', 'error');
    }
  }

  async function deleteSavedScript(id, name) {
    const confirmed =
      typeof window.tcConfirm === 'function'
        ? await window.tcConfirm({
            title: 'Xóa Script đã lưu',
            message: `Bạn có chắc chắn muốn xóa script "${name}" không?`,
            variant: 'danger',
            confirmText: 'Xóa',
          })
        : true;
    if (!confirmed) return;

    try {
      const resp = await fetch(`/api/script-ide/scripts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() },
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) {
        notify(res.message || 'Không thể xóa script.', 'error');
        return;
      }
      state.data.savedScripts = state.data.savedScripts.filter((s) => String(s._id) !== String(id));
      if (String(state.currentScriptId) === String(id)) {
        updateCurrentScriptLabel('Untitled Script', null);
      }
      renderSavedScriptsList();
      notify(res.message || 'Đã xóa script.', 'success');
    } catch {
      notify('Lỗi mạng khi xóa script.', 'error');
    }
  }

  function bindEvents() {
    document.getElementById('btnRunScript')?.addEventListener('click', runCurrentScript);
    document.getElementById('btnSaveScript')?.addEventListener('click', saveCurrentScript);
    document.getElementById('btnExportCsv')?.addEventListener('click', exportActiveTableToCsv);
    document.getElementById('btnCopyOutput')?.addEventListener('click', copyCurrentOutput);
    document.getElementById('btnClearOutput')?.addEventListener('click', clearOutput);
    document.getElementById('btnExpandOutput')?.addEventListener('click', toggleExpandOutput);

    document.getElementById('btnClearScript')?.addEventListener('click', () => {
      setEditorCode('// Script mới\nconst items = await cms.findItems({ pathPrefix: "/root/content", limit: 10 });\ncms.log(`Tìm thấy ${items.length} items`);\n');
      updateCurrentScriptLabel('Untitled Script', null);
    });

    document.querySelectorAll('.tc-ide-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchOutputTab(btn.dataset.tab));
    });

    document.addEventListener('click', (e) => {
      const sampleBtn = e.target.closest('.js-load-sample');
      if (sampleBtn) {
        const sample = (state.data.samples || []).find((s) => s.id === sampleBtn.dataset.sampleId);
        if (sample) {
          setEditorCode(sample.code);
          updateCurrentScriptLabel(sample.name, null);
        }
        return;
      }

      const savedBtn = e.target.closest('.js-load-saved');
      if (savedBtn) {
        const sc = (state.data.savedScripts || []).find((s) => String(s._id) === String(savedBtn.dataset.savedId));
        if (sc) {
          setEditorCode(sc.code);
          updateCurrentScriptLabel(sc.name, sc._id);
        }
        return;
      }

      const delBtn = e.target.closest('.js-delete-saved');
      if (delBtn) {
        deleteSavedScript(delBtn.dataset.savedId, delBtn.dataset.savedName || '');
        return;
      }

      const snippetBtn = e.target.closest('.js-insert-snippet');
      if (snippetBtn) {
        const idx = Number(snippetBtn.dataset.snippetIndex);
        const sn = (state.data.snippets || [])[idx];
        if (sn && sn.code) insertAtCursor(sn.code);
        return;
      }

      const tableBtn = e.target.closest('.js-select-table');
      if (tableBtn) {
        state.activeTableIndex = Number(tableBtn.dataset.tableIndex) || 0;
        state.tableSearch = '';
        state.tableSortCol = null;
        renderTables();
        return;
      }

      const levelBtn = e.target.closest('.js-console-level');
      if (levelBtn) {
        state.consoleLevelFilter = levelBtn.dataset.level || 'all';
        renderConsole();
        return;
      }

      const sortTh = e.target.closest('.js-sort-col');
      if (sortTh) {
        const col = sortTh.dataset.col;
        if (state.tableSortCol === col) {
          state.tableSortDir = state.tableSortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.tableSortCol = col;
          state.tableSortDir = 'asc';
        }
        renderTables();
        return;
      }

      const copyCellBtn = e.target.closest('.js-copy-cell');
      if (copyCellBtn) {
        copyText(copyCellBtn.dataset.copy || '', 'Đã sao chép giá trị ô.');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initCodeEditor();
    bindEvents();
  });
})();
