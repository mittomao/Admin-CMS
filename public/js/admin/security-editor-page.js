document.addEventListener('DOMContentLoaded', () => {
  let currentItemId = null;
  let currentMatrixData = null;

  const getCsrfToken = () =>
    document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ||
    '';

  const inputTarget = document.getElementById('inputTargetItem');
  const btnLoad = document.getElementById('btnLoadItemAcl');
  const labelPath = document.getElementById('labelItemPath');
  const labelId = document.getElementById('labelItemId');
  const tbody = document.getElementById('secMatrixBody');
  const btnReset = document.getElementById('btnResetToInherited');
  const btnRefresh = document.getElementById('btnRefreshMatrix');
  const btnToggleAdd = document.getElementById('btnToggleAddPrincipal');
  const addToolbar = document.getElementById('addPrincipalToolbar');
  const selectType = document.getElementById('newPrincipalType');
  const selectId = document.getElementById('newPrincipalId');
  const groupRoles = document.getElementById('newGroupRoles');
  const groupUsers = document.getElementById('newGroupUsers');
  const btnConfirmAdd = document.getElementById('btnConfirmAddPrincipal');
  const btnCancelAdd = document.getElementById('btnCancelAddPrincipal');

  // Quick path pills
  document.querySelectorAll('.quick-path-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      inputTarget.value = btn.getAttribute('data-path');
      loadMatrix();
    });
  });

  // Toggle Principal Type in Add bar
  selectType.addEventListener('change', () => {
    if (selectType.value === 'user') {
      groupUsers.classList.remove('d-none');
      groupRoles.classList.add('d-none');
      if (groupUsers.options.length > 0) selectId.value = groupUsers.options[0].value;
    } else {
      groupRoles.classList.remove('d-none');
      groupUsers.classList.add('d-none');
      if (groupRoles.options.length > 0) selectId.value = groupRoles.options[0].value;
    }
  });

  btnToggleAdd.addEventListener('click', () => {
    addToolbar.classList.toggle('d-none');
  });

  btnCancelAdd.addEventListener('click', () => {
    addToolbar.classList.add('d-none');
  });

  // Load Matrix function
  async function loadMatrix() {
    const rawTarget = inputTarget.value.trim();
    if (!rawTarget) return;

    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="text-center py-5 text-slate-400">
          <div class="spinner-border spinner-border-sm text-primary mb-2"></div>
          <div>Đang nạp dữ liệu phân quyền...</div>
        </td>
      </tr>
    `;

    try {
      let resolvedId = rawTarget;
      // If it looks like a path, resolve it first
      if (rawTarget.startsWith('/')) {
        const pathRes = await fetch(`/api/items/resolve-path?path=${encodeURIComponent(rawTarget)}`);
        const pathJson = await pathRes.json();
        if (pathJson.success && pathJson.data && pathJson.data._id) {
          resolvedId = pathJson.data._id;
        } else if (pathJson._id) {
          resolvedId = pathJson._id;
        } else {
          // Fallback search
          const searchRes = await fetch(`/api/items/search?q=${encodeURIComponent(rawTarget)}`);
          const searchJson = await searchRes.json();
          const found = (searchJson.data || []).find((it) => it.path.toLowerCase() === rawTarget.toLowerCase());
          if (found) resolvedId = found._id;
          else throw new Error(`Không tìm thấy Item với đường dẫn [${rawTarget}]`);
        }
      }

      currentItemId = resolvedId;
      const res = await fetch(`/api/security/items/${resolvedId}/acl`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi khi tải bảng phân quyền');

      currentMatrixData = json.data;
      labelPath.textContent = currentMatrixData.path || rawTarget;
      labelId.textContent = `{${currentMatrixData.itemId}}`;

      renderTable(currentMatrixData);
    } catch (err) {
      tbody.innerHTML = `
        <tr>
          <td colspan="11" class="text-center py-4 text-rose-500">
            <i class="ti ti-alert-triangle fs-2 d-block mb-1"></i>
            ${err.message}
          </td>
        </tr>
      `;
      labelPath.textContent = 'Lỗi tải mục';
      labelId.textContent = '';
    }
  }

  // Render Table Rows
  function renderTable(data) {
    const rights = data.rightsList || ['read', 'write', 'create', 'rename', 'delete', 'publish', 'administer'];
    const matrix = data.matrix || [];

    if (matrix.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="11" class="text-center py-5 text-slate-400">
            <i class="ti ti-shield-off fs-1 d-block mb-2 text-slate-300"></i>
            Chưa có quy tắc phân quyền nào trên mục này hoặc từ mục cha.
            <div class="mt-2">
              <button type="button" class="btn btn-sm btn-outline-primary text-xs" onclick="document.getElementById('btnToggleAddPrincipal').click()">
                <i class="ti ti-plus"></i> Thêm User hoặc Role đầu tiên
              </button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    let html = '';
    matrix.forEach((row, pIdx) => {
      const p = row.principal;
      const isUser = p.type === 'user';
      const typeBadge = isUser
        ? '<span class="badge bg-purple-50 text-purple-700 border border-purple-200 text-[10px] py-0 px-1.5">User</span>'
        : '<span class="badge bg-blue-50 text-blue-700 border border-blue-200 text-[10px] py-0 px-1.5">Role</span>';

      const icon = isUser ? 'ti ti-user' : 'ti ti-shield';
      const firstDirectRule = Object.values(row.rights || {}).find((r) => r && r.isDirect && r.inheritance && r.inheritance !== 'inherited');
      const scopeVal = (firstDirectRule && firstDirectRule.inheritance) || row.scope || 'both';

      html += `
        <tr data-pidx="${pIdx}" data-ptype="${p.type}" data-pid="${p.id}" class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
          <td class="ps-4">
            <div class="d-flex align-items-center gap-2">
              <span class="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                <i class="${icon}"></i>
              </span>
              <div>
                <div class="font-bold text-slate-800 dark:text-slate-100">${p.name}</div>
                <div class="text-[10px] text-slate-400">${p.domain || 'treecraft'}</div>
              </div>
            </div>
          </td>
          <td class="text-center">${typeBadge}</td>
          <td>
            <select class="form-select form-select-sm text-xs py-1 pe-4 scope-selector" style="min-width: 175px;" data-pidx="${pIdx}">
              <option value="both" ${scopeVal === 'both' ? 'selected' : ''}>Mục này &amp; Nhánh con</option>
              <option value="thisItem" ${scopeVal === 'thisItem' ? 'selected' : ''}>Chỉ mục này</option>
              <option value="descendants" ${scopeVal === 'descendants' ? 'selected' : ''}>Chỉ nhánh con</option>
            </select>
          </td>
      `;

      rights.forEach((r) => {
        const rule = row.rights[r] || {};
        const accessState = rule.state || rule.access || 'inherit';
        const isDirect = Boolean(rule.isDirect || rule.isExplicit);

        let iconHtml = '<i class="ti ti-minus"></i>';
        let cellStyle = 'background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.28); color: #94a3b8;';
        let titleTip = 'Kế thừa (chưa đặt quy tắc trực tiếp)';

        if (accessState === 'allow') {
          if (isDirect) {
            iconHtml = '<i class="ti ti-check" style="font-size: 16px; font-weight: 700;"></i>';
            cellStyle = 'background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(16, 185, 129, 0.55); color: #10b981;';
            titleTip = 'Cho phép trực tiếp (Explicit Allow)';
          } else {
            iconHtml = '<i class="ti ti-check" style="font-size: 15px; opacity: 0.75;"></i>';
            cellStyle = 'background: rgba(16, 185, 129, 0.08); border: 1px dashed rgba(16, 185, 129, 0.35); color: #34d399;';
            titleTip = 'Cho phép kế thừa từ cha (Inherited Allow)';
          }
        } else if (accessState === 'deny') {
          if (isDirect) {
            iconHtml = '<i class="ti ti-ban" style="font-size: 16px;"></i>';
            cellStyle = 'background: rgba(244, 63, 94, 0.2); border: 1px solid rgba(244, 63, 94, 0.55); color: #f43f5e;';
            titleTip = 'Từ chối trực tiếp (Explicit Deny)';
          } else {
            iconHtml = '<i class="ti ti-ban" style="font-size: 15px; opacity: 0.75;"></i>';
            cellStyle = 'background: rgba(244, 63, 94, 0.08); border: 1px dashed rgba(244, 63, 94, 0.35); color: #fb7185;';
            titleTip = 'Từ chối kế thừa từ cha (Inherited Deny)';
          }
        }

        html += `
          <td class="text-center p-1">
            <button type="button"
                 class="matrix-cell d-inline-flex align-items-center justify-content-center cursor-pointer select-none transition"
                 style="width: 34px; height: 34px; border-radius: 8px; ${cellStyle}"
                 data-pidx="${pIdx}"
                 data-right="${r}"
                 title="${titleTip} — Bấm để đổi">
              ${iconHtml}
            </button>
          </td>
        `;
      });

      const hasDirect = Object.values(row.rights || {}).some((rule) => rule && (rule.isDirect || rule.isExplicit));
      html += `
          <td class="text-center pe-4">
            ${hasDirect ? `
              <button type="button" class="btn btn-xs btn-outline-danger py-0.5 px-1.5 text-[10px] btn-delete-row" data-pidx="${pIdx}" title="Xoá tất cả quyền trực tiếp của đối tượng này trên mục">
                <i class="ti ti-trash"></i>
              </button>
            ` : '<span class="text-slate-300 text-[10px]">—</span>'}
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
    bindMatrixEvents();
  }

  // Bind Cell Clicks & Scope Changes
  function bindMatrixEvents() {
    // 1. Cell toggle: inherit -> allow -> deny -> inherit
    tbody.querySelectorAll('.matrix-cell').forEach((cell) => {
      cell.addEventListener('click', async () => {
        const pIdx = parseInt(cell.getAttribute('data-pidx'), 10);
        const right = cell.getAttribute('data-right');
        const row = currentMatrixData.matrix[pIdx];
        if (!row) return;

        const currentRule = row.rights[right] || {};
        const currentState = currentRule.state || currentRule.access || 'inherit';
        const isDirect = Boolean(currentRule.isDirect || currentRule.isExplicit);
        let nextAccess = 'allow';
        if (isDirect && currentState === 'allow') nextAccess = 'deny';
        else if (isDirect && currentState === 'deny') nextAccess = 'inherit';

        const scopeSelect = tbody.querySelector(`.scope-selector[data-pidx="${pIdx}"]`);
        const inheritance = scopeSelect ? scopeSelect.value : 'both';

        cell.disabled = true;
        cell.style.opacity = '0.5';
        await saveEntry(row.principal, right, nextAccess, inheritance);
      });
    });

    // 2. Scope change
    tbody.querySelectorAll('.scope-selector').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const pIdx = parseInt(sel.getAttribute('data-pidx'), 10);
        const row = currentMatrixData.matrix[pIdx];
        if (!row) return;

        // Apply updated scope to any existing explicit rules
        for (const [r, rule] of Object.entries(row.rights || {})) {
          if (rule && (rule.isDirect || rule.isExplicit)) {
            await saveEntry(row.principal, r, rule.state || rule.access, sel.value, false);
          }
        }
        await loadMatrix();
      });
    });

    // 3. Delete row explicit entries
    tbody.querySelectorAll('.btn-delete-row').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pIdx = parseInt(btn.getAttribute('data-pidx'), 10);
        const row = currentMatrixData.matrix[pIdx];
        if (!row || !(await window.showAdminConfirm(`Xoá toàn bộ quy tắc phân quyền trực tiếp của [${row.principal.name}] trên mục này?`, { title: 'Xoá phân quyền', confirmText: 'Xoá quyền' }))) return;

        for (const [r, rule] of Object.entries(row.rights || {})) {
          if (rule && (rule.isDirect || rule.isExplicit) && rule.entryId) {
            await fetch(`/api/security/entries/${rule.entryId}`, {
              method: 'DELETE',
              headers: {
                'X-CSRF-Token': getCsrfToken(),
              },
            });
          }
        }
        await loadMatrix();
      });
    });
  }

  // Save single entry
  async function saveEntry(principal, right, access, inheritance, reload = true) {
    if (!currentItemId) return;
    try {
      const res = await fetch(`/api/security/items/${currentItemId}/acl`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({
          principalType: principal.type,
          principalId: principal.id,
          right,
          access,
          inheritance,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Không thể lưu quyền');

      if (reload) await loadMatrix();
    } catch (err) {
      window.showAdminToast(`Lỗi: ${err.message}`, 'error');
    }
  }

  // Add Principal Confirm
  btnConfirmAdd.addEventListener('click', async () => {
    const pType = selectType.value;
    const pId = selectId.value;
    if (!pId) return;

    // Check if principal already exists in current matrix
    const exists = (currentMatrixData?.matrix || []).some((r) => r.principal.type === pType && r.principal.id === pId);
    if (exists) {
      window.showAdminToast('Đối tượng này đã có trong danh sách phân quyền.', 'warning');
      addToolbar.classList.add('d-none');
      return;
    }

    // Default grant read: allow
    await saveEntry({ type: pType, id: pId }, 'read', 'allow', 'both');
    addToolbar.classList.add('d-none');
  });

  // Reset to Inherited
  btnReset.addEventListener('click', async () => {
    if (!currentItemId) return;
    if (!(await window.showAdminConfirm('Bạn có chắc chắn muốn xoá toàn bộ quyền đặt trực tiếp trên mục này để trở về trạng thái kế thừa từ thư mục cha?', { title: 'Khôi phục kế thừa', confirmText: 'Khôi phục' }))) return;

    try {
      const res = await fetch(`/api/security/items/${currentItemId}/acl/reset`, {
        method: 'POST',
        headers: {
          'X-CSRF-Token': getCsrfToken(),
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi khôi phục kế thừa');
      await loadMatrix();
    } catch (err) {
      window.showAdminToast(`Lỗi: ${err.message}`, 'error');
    }
  });

  btnRefresh.addEventListener('click', loadMatrix);
  btnLoad.addEventListener('click', loadMatrix);
  inputTarget.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadMatrix();
  });

  // Initial load
  loadMatrix();
});
