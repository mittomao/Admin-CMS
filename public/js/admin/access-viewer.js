document.addEventListener('DOMContentLoaded', () => {
  const selectType = document.getElementById('selectPrincipalType');
  const groupUsers = document.getElementById('groupUsers');
  const groupRoles = document.getElementById('groupRoles');
  const selectPrincipalId = document.getElementById('selectPrincipalId');
  const inputTarget = document.getElementById('inputTargetItem');
  const btnInspect = document.getElementById('btnInspectAccess');
  const resultsBody = document.getElementById('accessResultsBody');
  const subtitle = document.getElementById('resultContextSubtitle');

  // Toggle between User and Role dropdowns
  selectType.addEventListener('change', () => {
    const isUser = selectType.value === 'user';
    if (isUser) {
      groupUsers.classList.remove('d-none');
      groupRoles.classList.add('d-none');
      if (groupUsers.options.length > 0) selectPrincipalId.value = groupUsers.options[0].value;
    } else {
      groupUsers.classList.add('d-none');
      groupRoles.classList.remove('d-none');
      if (groupRoles.options.length > 0) selectPrincipalId.value = groupRoles.options[0].value;
    }
  });

  // Quick path buttons
  document.querySelectorAll('.quick-path-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      inputTarget.value = btn.getAttribute('data-path');
      btnInspect.click();
    });
  });

  // Run inspection
  btnInspect.addEventListener('click', async () => {
    const principalType = selectType.value;
    const principalId = selectPrincipalId.value;
    const target = inputTarget.value.trim();

    if (!target) {
      window.showAdminToast('Vui lòng nhập đường dẫn hoặc ID của Item!', 'warning');
      return;
    }

    resultsBody.innerHTML = `
      <tr>
        <td colspan="4" class="text-center py-4 text-slate-400">
          <div class="spinner-border spinner-border-sm text-primary mb-2"></div>
          <div>Đang nạp và phân giải quyền theo cấu trúc cây...</div>
        </td>
      </tr>
    `;

    try {
      // 1. Resolve Item ID if path was given
      let itemId = target;
      if (target.startsWith('/')) {
        const itemRes = await fetch(`/api/items/resolve-path?path=${encodeURIComponent(target)}`);
        const itemJson = await itemRes.json();
        const resolvedId = itemJson._id || (itemJson.data && itemJson.data._id);
        if (!resolvedId) {
          throw new Error(itemJson.message || `Không tìm thấy Item tại đường dẫn "${target}"`);
        }
        itemId = resolvedId;
      }

      // 2. Fetch Access Explanation
      const res = await fetch(`/api/security/items/${itemId}/access-explain?principalType=${principalType}&principalId=${principalId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Lỗi tra cứu quyền');

      const data = json.data;
      subtitle.textContent = `Item: ${target} (ID: ${itemId}) | Đối tượng: ${selectPrincipalId.options[selectPrincipalId.selectedIndex].text}`;

      const rightsKeys = ['read', 'write', 'create', 'rename', 'delete', 'publish', 'administer'];
      let html = '';

      rightsKeys.forEach(r => {
        const itemRule = data[r] || { isAllowed: false, access: 'deny', origin: 'default', reason: 'Không có quy tắc áp dụng (Mặc định Deny).' };
        const isAllowed = itemRule.isAllowed;

        const badgeClass = isAllowed
          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          : 'bg-red-50 text-red-700 border border-red-200';
        const badgeIcon = isAllowed ? 'ti-check' : 'ti-x';
        const badgeText = isAllowed ? 'CHO PHÉP (Allow)' : 'TỪ CHỐI (Deny)';

        let originBadge = '';
        if (itemRule.origin === 'administrator') {
          originBadge = '<span class="badge bg-purple-50 text-purple-700 border border-purple-200 text-[10px]">Administrator Bypass</span>';
        } else if (itemRule.origin === 'explicit') {
          originBadge = '<span class="badge bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">Trực tiếp (This Item)</span>';
        } else if (itemRule.origin === 'inherited') {
          originBadge = `<span class="badge bg-amber-50 text-amber-700 border border-amber-200 text-[10px]">Kế thừa (Level ${itemRule.level || 1})</span>`;
        } else {
          originBadge = '<span class="badge bg-slate-100 text-slate-600 text-[10px]">Mặc định hệ thống</span>';
        }

        html += `
          <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
            <td class="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
              <i class="ti ti-shield me-1 text-slate-400"></i>
              ${r}
            </td>
            <td class="text-center">
              <span class="badge ${badgeClass} text-[11px] py-1 px-2.5 font-bold d-inline-flex align-items-center gap-1">
                <i class="ti ${badgeIcon}"></i>
                <span>${badgeText}</span>
              </span>
            </td>
            <td class="text-center">${originBadge}</td>
            <td class="text-slate-600 dark:text-slate-300">
              <div class="d-flex align-items-start gap-1.5">
                <i class="ti ti-info-circle text-slate-400 mt-0.5"></i>
                <span>${itemRule.reason || '-'}</span>
              </div>
            </td>
          </tr>
        `;
      });

      resultsBody.innerHTML = html;
    } catch (err) {
      resultsBody.innerHTML = `
        <tr>
          <td colspan="4" class="text-center py-4 text-red-500">
            <i class="ti ti-alert-triangle fs-1 d-block mb-1"></i>
            ${err.message}
          </td>
        </tr>
      `;
    }
  });

  // Auto-run first inspection on load
  btnInspect.click();
});
