(function () {
  const dataEl = document.getElementById('menuItemsInitialData');
  const container = document.getElementById('menuItemsContainer');
  if (!dataEl || !container) return;

  let menuItems = [];
  try {
    menuItems = JSON.parse(dataEl.textContent || '[]');
    if (!Array.isArray(menuItems)) menuItems = [];
  } catch {
    menuItems = [];
  }

  const emptyEl = document.getElementById('menuItemsEmpty');
  const jsonInput = document.getElementById('menuItemsJsonInput');
  const quickPick = document.getElementById('quickPickPageSelect');
  const addLabel = document.getElementById('addItemLabel');
  const addUrl = document.getElementById('addItemUrl');
  const btnAddRoot = document.getElementById('btnAddRootMenuItem');
  const form = document.getElementById('menuBuilderForm');

  if (quickPick) {
    quickPick.addEventListener('change', function () {
      const opt = quickPick.options[quickPick.selectedIndex];
      if (opt && opt.value) {
        addUrl.value = opt.value;
        addLabel.value = opt.getAttribute('data-label') || opt.value;
      }
    });
  }

  function escapeAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render() {
    jsonInput.value = JSON.stringify(menuItems);
    if (!menuItems || menuItems.length === 0) {
      container.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    container.innerHTML = menuItems
      .map(function (item, idx) {
        const children = Array.isArray(item.children) ? item.children : [];
        const childrenHtml = children
          .map(function (sub, subIdx) {
            return (
              '<div class="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">' +
              '<i class="ti ti-corner-down-right text-slate-400"></i>' +
              '<input type="text" class="form-control form-control-sm rounded-lg flex-1 min-w-[130px]" placeholder="Nhãn mục con" value="' + escapeAttr(sub.label) + '" data-field="label" data-idx="' + idx + '" data-sub="' + subIdx + '">' +
              '<input type="text" class="form-control form-control-sm rounded-lg font-mono flex-1 min-w-[150px]" placeholder="/duong-dan" value="' + escapeAttr(sub.url) + '" data-field="url" data-idx="' + idx + '" data-sub="' + subIdx + '">' +
              '<label class="text-[11px] text-slate-500 inline-flex items-center gap-1 cursor-pointer m-0">' +
              '<input type="checkbox" class="form-check-input m-0" ' + (sub.target === '_blank' ? 'checked' : '') + ' data-field="target" data-idx="' + idx + '" data-sub="' + subIdx + '"> Tab mới' +
              '</label>' +
              '<button type="button" class="btn btn-xs btn-outline-danger" data-action="remove-sub" data-idx="' + idx + '" data-sub="' + subIdx + '" title="Xóa mục con"><i class="ti ti-x"></i></button>' +
              '</div>'
            );
          })
          .join('');

        return (
          '<div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2.5">' +
          '<div class="flex flex-wrap items-center gap-2">' +
          '<span class="badge bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">#' + (idx + 1) + '</span>' +
          '<input type="text" class="form-control form-control-sm rounded-lg flex-1 min-w-[140px] font-semibold" placeholder="Nhãn hiển thị" value="' + escapeAttr(item.label) + '" data-field="label" data-idx="' + idx + '">' +
          '<input type="text" class="form-control form-control-sm rounded-lg font-mono flex-1 min-w-[160px]" placeholder="/duong-dan" value="' + escapeAttr(item.url) + '" data-field="url" data-idx="' + idx + '">' +
          '<label class="text-[11px] text-slate-500 inline-flex items-center gap-1 cursor-pointer m-0">' +
          '<input type="checkbox" class="form-check-input m-0" ' + (item.target === '_blank' ? 'checked' : '') + ' data-field="target" data-idx="' + idx + '"> Tab mới' +
          '</label>' +
          '<div class="btn-group btn-group-sm">' +
          '<button type="button" class="btn btn-xs btn-outline-secondary" data-action="up" data-idx="' + idx + '" ' + (idx === 0 ? 'disabled' : '') + ' title="Lên"><i class="ti ti-arrow-up"></i></button>' +
          '<button type="button" class="btn btn-xs btn-outline-secondary" data-action="down" data-idx="' + idx + '" ' + (idx === menuItems.length - 1 ? 'disabled' : '') + ' title="Xuống"><i class="ti ti-arrow-down"></i></button>' +
          '<button type="button" class="btn btn-xs btn-outline-primary" data-action="add-sub" data-idx="' + idx + '" title="Thêm mục con cấp 2"><i class="ti ti-plus"></i> Con</button>' +
          '<button type="button" class="btn btn-xs btn-outline-danger" data-action="remove" data-idx="' + idx + '" title="Xóa"><i class="ti ti-trash"></i></button>' +
          '</div>' +
          '</div>' +
          (children.length > 0 ? '<div class="ps-5 space-y-2">' + childrenHtml + '</div>' : '') +
          '</div>'
        );
      })
      .join('');
  }

  if (btnAddRoot) {
    btnAddRoot.addEventListener('click', function () {
      const label = (addLabel.value || '').trim();
      const url = (addUrl.value || '').trim() || '/';
      if (!label) {
        if (typeof window.showAdminToast === 'function') {
          window.showAdminToast('Vui lòng nhập nhãn hiển thị cho mục menu.', 'warning');
        }
        addLabel.focus();
        return;
      }
      menuItems.push({
        id: 'm_' + Date.now(),
        label: label,
        url: url,
        target: '_self',
        children: [],
      });
      addLabel.value = '';
      addUrl.value = '';
      if (quickPick) quickPick.value = '';
      render();
    });
  }

  container.addEventListener('input', function (e) {
    const target = e.target;
    const field = target.getAttribute('data-field');
    if (!field) return;
    const idx = parseInt(target.getAttribute('data-idx'), 10);
    const sub = target.getAttribute('data-sub');
    const node = sub !== null ? menuItems[idx]?.children?.[parseInt(sub, 10)] : menuItems[idx];
    if (!node) return;
    if (field === 'target') {
      node.target = target.checked ? '_blank' : '_self';
    } else {
      node[field] = target.value;
    }
    jsonInput.value = JSON.stringify(menuItems);
  });

  container.addEventListener('change', function (e) {
    const target = e.target;
    if (target.getAttribute('data-field') === 'target') {
      const idx = parseInt(target.getAttribute('data-idx'), 10);
      const sub = target.getAttribute('data-sub');
      const node = sub !== null ? menuItems[idx]?.children?.[parseInt(sub, 10)] : menuItems[idx];
      if (node) {
        node.target = target.checked ? '_blank' : '_self';
        jsonInput.value = JSON.stringify(menuItems);
      }
    }
  });

  container.addEventListener('click', function (e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const idx = parseInt(btn.getAttribute('data-idx'), 10);
    const sub = btn.getAttribute('data-sub');

    if (action === 'up' && idx > 0) {
      const tmp = menuItems[idx - 1];
      menuItems[idx - 1] = menuItems[idx];
      menuItems[idx] = tmp;
      render();
    } else if (action === 'down' && idx < menuItems.length - 1) {
      const tmp = menuItems[idx + 1];
      menuItems[idx + 1] = menuItems[idx];
      menuItems[idx] = tmp;
      render();
    } else if (action === 'remove') {
      menuItems.splice(idx, 1);
      render();
    } else if (action === 'add-sub') {
      if (!Array.isArray(menuItems[idx].children)) menuItems[idx].children = [];
      menuItems[idx].children.push({
        id: 'sub_' + Date.now(),
        label: 'Mục con mới',
        url: '/',
        target: '_self',
        children: [],
      });
      render();
    } else if (action === 'remove-sub' && sub !== null) {
      menuItems[idx].children.splice(parseInt(sub, 10), 1);
      render();
    }
  });

  if (form) {
    form.addEventListener('submit', function () {
      jsonInput.value = JSON.stringify(menuItems);
    });
  }

  render();
})();
