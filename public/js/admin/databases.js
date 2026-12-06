(function() {
    let currentBranch = 'all';
    let currentType = 'all';
    let currentPage = 1;

    async function loadSummary() {
      try {
        const res = await fetch('/api/databases/summary');
        const json = await res.json();
        if (!json.success || !json.data) return;

        const { branches, totals } = json.data;
        document.getElementById('statMasterTotal').textContent = (totals.master || 0).toLocaleString();
        document.getElementById('statWebTotal').textContent = (totals.web || 0).toLocaleString();
        document.getElementById('statDiffTotal').textContent = Math.abs(totals.diff || 0).toLocaleString();

        const tbody = document.getElementById('branchStatsTableBody');
        tbody.innerHTML = branches.map((b) => `
          <tr>
            <td><strong class="text-slate-800 dark:text-slate-200">${b.name}</strong></td>
            <td class="font-mono text-slate-500 text-[11px]">${b.branch}</td>
            <td class="text-center font-bold text-blue-600 dark:text-blue-400">${b.masterCount.toLocaleString()}</td>
            <td class="text-center font-bold text-emerald-600 dark:text-emerald-400">${b.webCount.toLocaleString()}</td>
            <td class="text-center">
              <span class="badge ${b.diff > 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'} font-bold">
                ${b.diff > 0 ? '+' + b.diff : b.diff}
              </span>
            </td>
            <td class="text-end">
              <button class="btn btn-xs btn-outline-secondary js-filter-branch" data-branch="${b.branch}">
                <i class="ti ti-filter me-1"></i>Xem khác biệt
              </button>
            </td>
          </tr>
        `).join('');

        document.querySelectorAll('.js-filter-branch').forEach((btn) => {
          btn.addEventListener('click', function() {
            currentBranch = this.getAttribute('data-branch');
            document.getElementById('filterBranchSelect').value = currentBranch;
            currentPage = 1;
            loadDiff();
          });
        });
      } catch (err) {
        console.error('Error loading DB summary:', err);
      }
    }

    async function loadDiff() {
      const tbody = document.getElementById('diffTableBody');
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center text-muted py-5">
            <div class="spinner-border spinner-border-sm text-primary me-2"></div>
            <span>Đang tải danh sách khác biệt...</span>
          </td>
        </tr>
      `;

      try {
        const query = new URLSearchParams({
          branch: currentBranch,
          type: currentType,
          page: currentPage,
          limit: 15,
        });

        const res = await fetch('/api/databases/diff?' + query.toString());
        const json = await res.json();
        if (!json.success || !json.data) {
          tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Lỗi tải dữ liệu đối soát.</td></tr>`;
          return;
        }

        const { items, pagination, counts } = json.data;

        document.getElementById('countAllDiff').textContent = counts.totalDiff || 0;
        document.getElementById('countMissing').textContent = counts.missing || 0;
        document.getElementById('countChanged').textContent = counts.changed || 0;
        document.getElementById('countOrphan').textContent = counts.orphan || 0;
        document.getElementById('diffCountBadge').textContent = (pagination.total || 0) + ' items';

        if (items.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6" class="text-center py-5 text-muted">
                <i class="ti ti-circle-check fs-1 text-emerald-500 mb-2 d-block"></i>
                <div class="fw-bold">Hai cơ sở dữ liệu hoàn toàn đồng bộ</div>
                <div class="small text-slate-400">Không tìm thấy item nào khác biệt theo điều kiện lọc hiện tại.</div>
              </td>
            </tr>
          `;
          renderPagination(pagination);
          return;
        }

        tbody.innerHTML = items.map((item) => {
          let badge = '';
          if (item.type === 'missing') {
            badge = '<span class="badge bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 font-bold">Chưa xuất bản (Missing)</span>';
          } else if (item.type === 'changed') {
            badge = '<span class="badge bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 font-bold">Có thay đổi (Changed)</span>';
          } else {
            badge = '<span class="badge bg-red-100 text-red-800 border border-red-300 dark:bg-red-950 dark:text-red-300 font-bold">Mồ côi ở Web (Orphan)</span>';
          }

          const versionStr = (item.type === 'orphan')
            ? `Web: v${item.webVersion || 1}`
            : (item.type === 'changed' ? `Master: v${item.masterVersion} &rarr; Web: v${item.webVersion}` : `Master: v${item.masterVersion}`);

          const updatedStr = (item.type === 'orphan')
            ? `Web: ${item.webUpdatedAt ? new Date(item.webUpdatedAt).toLocaleString('vi-VN') : '-'}`
            : `Master: ${item.masterUpdatedAt ? new Date(item.masterUpdatedAt).toLocaleString('vi-VN') : '-'}`;

          return `
            <tr>
              <td>
                <strong class="text-slate-800 dark:text-slate-200">${item.displayName || item.name}</strong>
                <div class="font-monospace text-slate-400 text-[10px]">${item.name}</div>
              </td>
              <td class="font-mono text-slate-500 text-[11px] max-w-xs text-truncate" title="${item.path}">
                ${item.path}
              </td>
              <td>${badge}</td>
              <td class="font-mono text-slate-600 dark:text-slate-300 text-[11px]">${versionStr}</td>
              <td class="text-slate-500 text-[11px]">${updatedStr}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  ${item.type !== 'orphan' ? `
                    <a href="/admin/content-editor/${item._id}?db=master" target="_blank" class="btn btn-outline-primary btn-xs" title="Mở trên Master DB">
                      <i class="ti ti-database me-1"></i>Master
                    </a>
                  ` : ''}
                  ${item.type !== 'missing' ? `
                    <a href="/admin/content-editor/${item._id}?db=web" target="_blank" class="btn btn-outline-warning btn-xs" title="Mở trên Web DB">
                      <i class="ti ti-world me-1"></i>Web
                    </a>
                  ` : ''}
                  ${item.type === 'orphan' ? `
                    <button type="button" class="btn btn-outline-danger btn-xs btn-remove-orphan" data-item-id="${item._id}" data-item-name="${item.name || item.displayName || item._id}" title="Gỡ bỏ item mồ côi này khỏi Web Store">
                      <i class="ti ti-trash me-1"></i>Gỡ bỏ
                    </button>
                  ` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('');

        renderPagination(pagination);
      } catch (err) {
        console.error('Error loading diff:', err);
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Lỗi mạng khi tải diff: ${err.message}</td></tr>`;
      }
    }

    function renderPagination(pagination) {
      const { total, page, totalPages, limit } = pagination;
      const start = total === 0 ? 0 : (page - 1) * limit + 1;
      const end = Math.min(page * limit, total);
      document.getElementById('paginationInfo').textContent = `Hiển thị ${start} - ${end} trên tổng số ${total} items`;

      const controls = document.getElementById('paginationControls');
      if (totalPages <= 1) {
        controls.innerHTML = '';
        return;
      }

      controls.innerHTML = `
        <button class="btn btn-sm btn-outline-secondary px-2.5 py-1 ${page <= 1 ? 'disabled' : ''}" id="btnPrevPage">
          <i class="ti ti-chevron-left"></i>
        </button>
        <span class="px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Trang ${page} / ${totalPages}</span>
        <button class="btn btn-sm btn-outline-secondary px-2.5 py-1 ${page >= totalPages ? 'disabled' : ''}" id="btnNextPage">
          <i class="ti ti-chevron-right"></i>
        </button>
      `;

      const btnPrev = document.getElementById('btnPrevPage');
      if (btnPrev && page > 1) {
        btnPrev.addEventListener('click', () => {
          currentPage--;
          loadDiff();
        });
      }
      const btnNext = document.getElementById('btnNextPage');
      if (btnNext && page < totalPages) {
        btnNext.addEventListener('click', () => {
          currentPage++;
          loadDiff();
        });
      }
    }

    document.getElementById('filterBranchSelect').addEventListener('change', function() {
      currentBranch = this.value;
      currentPage = 1;
      loadDiff();
    });

    document.querySelectorAll('#diffTypeButtonGroup button').forEach((btn) => {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#diffTypeButtonGroup button').forEach((b) => b.classList.remove('active'));
        this.classList.add('active');
        currentType = this.getAttribute('data-type');
        currentPage = 1;
        loadDiff();
      });
    });

    document.getElementById('btnRefreshDbStats').addEventListener('click', () => {
      loadSummary();
      loadDiff();
    });

    // Cleanup Web DB Button handler
    const btnCleanup = document.getElementById('btnCleanupWeb');
    if (btnCleanup) {
      btnCleanup.addEventListener('click', async () => {
        if (!(await window.showAdminConfirm('Bạn có chắc chắn muốn dọn dẹp Web DB? Các item mồ côi (đã bị xóa trên Master) sẽ bị xóa vĩnh viễn khỏi Web Store.', { title: 'Dọn dẹp Web DB', confirmText: 'Đồng ý dọn dẹp' }))) {
          return;
        }

        const origHtml = btnCleanup.innerHTML;
        btnCleanup.disabled = true;
        btnCleanup.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Đang dọn dẹp...';

        try {
          const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
          const res = await fetch('/api/publish/cleanup', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrf,
            },
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            throw new Error(data.message || 'Lỗi khi dọn dẹp Web DB.');
          }

          window.showAdminToast(`Đã dọn dẹp Web DB thành công! Đã gỡ bỏ ${data.removedCount || 0} mục lỗi thời/mồ côi.`, 'success');
          loadSummary();
          loadDiff();
        } catch (err) {
          window.showAdminToast('Lỗi: ' + err.message, 'error');
        } finally {
          btnCleanup.disabled = false;
          btnCleanup.innerHTML = origHtml;
        }
      });
    }

    // Individual Orphan Quick Remove handler
    const diffTableBody = document.getElementById('diffTableBody');
    if (diffTableBody) {
      diffTableBody.addEventListener('click', async (e) => {
        const btn = e.target.closest('.btn-remove-orphan');
        if (!btn) return;
        const itemId = btn.getAttribute('data-item-id');
        const itemName = btn.getAttribute('data-item-name') || itemId;
        if (!(await window.showAdminConfirm(`Bạn có chắc muốn gỡ bỏ mục mồ côi "${itemName}" khỏi Web DB?`, { title: 'Gỡ mục mồ côi', confirmText: 'Gỡ bỏ' }))) return;

        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>';

        try {
          const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
          const res = await fetch(`/api/items/${itemId}/unpublish`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrf,
            },
            body: JSON.stringify({ includeSubitems: true }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.message || 'Lỗi khi gỡ bỏ.');
          loadSummary();
          loadDiff();
        } catch (err) {
          window.showAdminToast('Lỗi: ' + err.message, 'error');
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      });
    }

    // Initial Load
    loadSummary();
    loadDiff();
  })();
