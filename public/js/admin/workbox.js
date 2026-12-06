function __readPageJson(id, fallback) { const el = document.getElementById(id); if (!el) return fallback; try { return JSON.parse(el.textContent || 'null') ?? fallback; } catch { return fallback; } }
let currentSingleCmd = null;
  let currentBulkCmd = null;

  const getCsrfToken = () => {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  };

  const getBootstrapModal = (modalEl) => {
    if (!modalEl) return null;
    if (window.bootstrap?.Modal) {
      return window.bootstrap.Modal.getOrCreateInstance(modalEl);
    }
    if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
      return bootstrap.Modal.getOrCreateInstance(modalEl);
    }
    return null;
  };

  function updateBulkSelectionState() {
    const checkboxes = document.querySelectorAll('.item-checkbox:checked');
    const count = checkboxes.length;
    const badge = document.getElementById('selectedCountBadge');
    if (badge) badge.textContent = count;
    const btn = document.getElementById('bulkActionsBtn');
    if (btn) btn.disabled = count === 0;

    const allCheckboxes = document.querySelectorAll('.item-checkbox');
    const headerCheck = document.getElementById('tableHeaderCheck');
    if (headerCheck && allCheckboxes.length > 0) {
      headerCheck.checked = checkboxes.length === allCheckboxes.length;
    }
  }

  function toggleSelectAll(checked) {
    document.querySelectorAll('.item-checkbox').forEach(cb => {
      cb.checked = Boolean(checked);
    });
    const headerCheck = document.getElementById('tableHeaderCheck');
    if (headerCheck) headerCheck.checked = Boolean(checked);
    updateBulkSelectionState();
  }

  function openSingleCommandModal(itemId, lang, version, commandName, displayName, requireComment, itemName) {
    currentSingleCmd = { itemId, lang, version, commandName, requireComment };
    document.getElementById('modalCommandName').textContent = displayName;
    document.getElementById('modalItemName').textContent = itemName;
    document.getElementById('modalCommentInput').value = '';
    document.getElementById('commentErrorMsg').classList.add('d-none');
    
    const star = document.getElementById('commentRequiredStar');
    if (star) {
      if (requireComment) star.classList.remove('d-none');
      else star.classList.add('d-none');
    }

    const modalEl = document.getElementById('workflowCommandModal');
    const modal = getBootstrapModal(modalEl);
    if (modal) modal.show();
  }

  async function submitSingleCommand() {
    if (!currentSingleCmd) return;
    const comment = document.getElementById('modalCommentInput').value.trim();
    if (currentSingleCmd.requireComment && !comment) {
      document.getElementById('commentErrorMsg').classList.remove('d-none');
      return;
    }

    const btn = document.getElementById('confirmCommandBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status"></span> Đang xử lý...';

    try {
      const resp = await fetch(`/api/items/${currentSingleCmd.itemId}/workflow/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken()
        },
        body: JSON.stringify({
          lang: currentSingleCmd.lang,
          version: currentSingleCmd.version,
          command: currentSingleCmd.commandName,
          comment: comment
        })
      });

      const res = await resp.json();
      if (!resp.ok || !res.success) {
        throw new Error(res.message || 'Lỗi khi thực thi lệnh duyệt');
      }

      window.location.reload();
    } catch (err) {
      window.showAdminToast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Xác nhận thực hiện';
    }
  }

  function openBulkCommandModal(commandName, displayName, requireComment) {
    const checked = document.querySelectorAll('.item-checkbox:checked');
    if (checked.length === 0) return;

    currentBulkCmd = { commandName, displayName, requireComment };
    document.getElementById('bulkCommandNameLabel').textContent = displayName;
    document.getElementById('bulkItemsCountLabel').textContent = checked.length;
    document.getElementById('bulkCommentInput').value = '';
    document.getElementById('bulkCommentErrorMsg').classList.add('d-none');

    const star = document.getElementById('bulkCommentRequiredStar');
    if (star) {
      if (requireComment) star.classList.remove('d-none');
      else star.classList.add('d-none');
    }

    const modalEl = document.getElementById('bulkCommandModal');
    const modal = getBootstrapModal(modalEl);
    if (modal) modal.show();
  }

  async function submitBulkCommand() {
    if (!currentBulkCmd) return;
    const comment = document.getElementById('bulkCommentInput').value.trim();
    if (currentBulkCmd.requireComment && !comment) {
      document.getElementById('bulkCommentErrorMsg').classList.remove('d-none');
      return;
    }

    const checked = Array.from(document.querySelectorAll('.item-checkbox:checked')).map(cb => ({
      itemId: cb.getAttribute('data-item-id'),
      lang: cb.getAttribute('data-lang'),
      version: parseInt(cb.getAttribute('data-version'), 10)
    }));

    const btn = document.getElementById('confirmBulkCommandBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status"></span> Đang xử lý hàng loạt...';

    try {
      const resp = await fetch('/api/workbox/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken()
        },
        body: JSON.stringify({
          stateId: __readPageJson('workboxPageData', { selectedStateId: '' }).selectedStateId,
          command: currentBulkCmd.commandName,
          comment: comment,
          items: checked
        })
      });

      const res = await resp.json();
      if (!resp.ok || !res.success) {
        throw new Error(res.message || 'Lỗi khi thực thi lệnh hàng loạt');
      }

      const d = res.data;
      window.showAdminToast(`Đã hoàn tất thao tác hàng loạt:\n- Thành công: ${d.successCount}/${d.total}\n- Lỗi: ${d.failCount}/${d.total}`, 'success');
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      window.showAdminToast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Chạy tác vụ hàng loạt';
    }
  }

  async function openHistoryModal(itemId, lang, version, itemName) {
    document.getElementById('historyItemTitle').textContent = itemName;
    const container = document.getElementById('historyTimelineContainer');
    container.innerHTML = '<div class="text-center py-4 text-xs text-slate-400"><span class="spinner-border spinner-border-sm text-indigo-600 me-1"></span> Đang tải lịch sử...</div>';

    const modalEl = document.getElementById('workflowHistoryModal');
    const modal = getBootstrapModal(modalEl);
    if (modal) modal.show();

    try {
      const resp = await fetch(`/api/items/${itemId}/workflow/history?lang=${lang}&version=${version}`);
      const res = await resp.json();
      if (!res.success || !res.data || res.data.length === 0) {
        container.innerHTML = '<div class="text-center text-xs text-slate-400 py-4">Chưa có lịch sử chuyển bước nào cho phiên bản này.</div>';
        return;
      }

      let html = '<div class="space-y-3">';
      res.data.forEach(h => {
        html += `
          <div class="border-l-2 border-indigo-400 pl-3 py-1 text-xs">
            <div class="flex items-center justify-between text-slate-700 dark:text-slate-200 font-medium">
              <span>Lệnh: <strong class="text-slate-800 dark:text-slate-100">${h.command?.displayName || h.command?.name || h.command || 'Action'}</strong> (${h.fromState?.displayName || h.fromState?.name || 'Start'} &rarr; <span class="text-indigo-600 dark:text-indigo-400 font-bold">${h.toState?.displayName || h.toState?.name || h.toState}</span>)</span>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(h.at).toLocaleString('vi-VN')}</span>
            </div>
            <div class="text-slate-500 mt-0.5">Bởi: <strong>${h.username || 'System'}</strong></div>
            ${h.comment ? `<div class="mt-1 bg-slate-50 dark:bg-slate-800 p-2 rounded text-slate-600 dark:text-slate-300 italic border border-slate-100 dark:border-slate-700">"${h.comment}"</div>` : ''}
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;
    } catch (err) {
      container.innerHTML = `<div class="text-rose-500 text-xs py-2">Lỗi khi tải lịch sử: ${err.message}</div>`;
    }
  }

  // Bind Events on DOMContentLoaded
  document.addEventListener('DOMContentLoaded', () => {
    // 1. Refresh
    const btnRefresh = document.getElementById('btnWorkboxRefresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => {
        btnRefresh.querySelector('i')?.classList.add('animate-spin');
        window.location.reload();
      });
    }

    // 2. Select All / Deselect All
    const btnSelectAll = document.getElementById('selectAllBtn');
    if (btnSelectAll) {
      btnSelectAll.addEventListener('click', () => toggleSelectAll(true));
    }
    const btnDeselectAll = document.getElementById('deselectAllBtn');
    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => toggleSelectAll(false));
    }

    // 3. Table Header Checkbox
    const headerCheck = document.getElementById('tableHeaderCheck');
    if (headerCheck) {
      headerCheck.addEventListener('change', () => toggleSelectAll(headerCheck.checked));
    }

    // 4. Item Checkboxes
    document.addEventListener('change', (e) => {
      if (e.target.classList.contains('item-checkbox')) {
        updateBulkSelectionState();
      }
    });

    // 5. Command Action Trigger Buttons
    document.addEventListener('click', (e) => {
      const btnCmd = e.target.closest('.btn-cmd-trigger');
      if (btnCmd) {
        e.preventDefault();
        const { itemId, lang, version, command, display, requireComment, itemName } = btnCmd.dataset;
        openSingleCommandModal(itemId, lang, parseInt(version, 10), command, display, requireComment === 'true', itemName);
        return;
      }

      const btnHistory = e.target.closest('.btn-history-trigger');
      if (btnHistory) {
        e.preventDefault();
        const { itemId, lang, version, itemName } = btnHistory.dataset;
        openHistoryModal(itemId, lang, parseInt(version, 10), itemName);
        return;
      }

      const btnBulkItem = e.target.closest('.bulk-command-item');
      if (btnBulkItem) {
        e.preventDefault();
        const { command, display, requireComment } = btnBulkItem.dataset;
        openBulkCommandModal(command, display, requireComment === 'true');
        return;
      }
    });

    // 6. Confirm Buttons in Modals
    const confirmBtn = document.getElementById('confirmCommandBtn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', submitSingleCommand);
    }
    const confirmBulkBtn = document.getElementById('confirmBulkCommandBtn');
    if (confirmBulkBtn) {
      confirmBulkBtn.addEventListener('click', submitBulkCommand);
    }
  });

  // Expose global methods for fallbacks
  window.toggleSelectAll = toggleSelectAll;
  window.updateBulkSelectionState = updateBulkSelectionState;
  window.openSingleCommandModal = openSingleCommandModal;
  window.submitSingleCommand = submitSingleCommand;
  window.openBulkCommandModal = openBulkCommandModal;
  window.submitBulkCommand = submitBulkCommand;
  window.openHistoryModal = openHistoryModal;
