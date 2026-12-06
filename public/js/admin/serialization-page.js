function __getPageCsrf() { const m = document.querySelector('meta[name="csrf-token"]'); return m ? (m.getAttribute('content') || '') : ''; }
(function() {
  const CSRF_TOKEN = __getPageCsrf();

  // Helper function to render rich Toast notifications
  function showToast(type, title, message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const icons = {
      success: 'ti ti-circle-check text-success',
      danger: 'ti ti-alert-circle text-danger',
      warning: 'ti ti-alert-triangle text-warning',
      info: 'ti ti-info-circle text-primary',
    };

    const borders = {
      success: 'border-emerald-200 bg-white dark:bg-slate-900',
      danger: 'border-red-200 bg-white dark:bg-slate-900',
      warning: 'border-amber-200 bg-white dark:bg-slate-900',
      info: 'border-blue-200 bg-white dark:bg-slate-900',
    };

    const iconClass = icons[type] || icons.info;
    const borderClass = borders[type] || borders.info;
    const toastId = 'toast-' + Date.now();

    const toastHtml = `
      <div id="${toastId}" class="toast show shadow-lg rounded-xl border ${borderClass} mb-2.5 overflow-hidden" role="alert" aria-live="assertive" aria-atomic="true">
        <div class="toast-header bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 py-2 px-3">
          <i class="${iconClass} fs-3 me-2"></i>
          <strong class="me-auto text-xs font-bold text-slate-800 dark:text-slate-100">${title}</strong>
          <small class="text-slate-400 text-[10px]">Vừa xong</small>
          <button type="button" class="btn-close ms-2" data-bs-dismiss="toast" aria-label="Close"></button>
        </div>
        <div class="toast-body text-xs text-slate-600 dark:text-slate-300 py-2.5 px-3">
          ${message}
        </div>
      </div>
    `;

    container.insertAdjacentHTML('beforeend', toastHtml);

    const toastElement = document.getElementById(toastId);
    if (toastElement) {
      setTimeout(function() {
        toastElement.classList.remove('show');
        setTimeout(function() { toastElement.remove(); }, 300);
      }, 7000);

      const closeBtn = toastElement.querySelector('.btn-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function() {
          toastElement.remove();
        });
      }
    }
  }

  // =========================================================================
  // TAB 1: EXPORT LOGIC
  // =========================================================================
  const cbContent = document.getElementById('cbContent');
  const cbTemplates = document.getElementById('cbTemplates');
  const cbLayouts = document.getElementById('cbLayouts');
  const cbRenderings = document.getElementById('cbRenderings');
  const cbPlaceholders = document.getElementById('cbPlaceholders');
  const contentRootPathInput = document.getElementById('contentRootPath');
  const btnExecuteExport = document.getElementById('btnExecuteExport');

  // Presets
  document.getElementById('presetSelectAll')?.addEventListener('click', function() {
    cbContent.checked = true;
    cbTemplates.checked = true;
    cbLayouts.checked = true;
    cbRenderings.checked = true;
    cbPlaceholders.checked = true;
  });

  document.getElementById('presetPresentationOnly')?.addEventListener('click', function() {
    cbContent.checked = false;
    cbTemplates.checked = true;
    cbLayouts.checked = true;
    cbRenderings.checked = true;
    cbPlaceholders.checked = true;
  });

  document.getElementById('presetContentOnly')?.addEventListener('click', function() {
    cbContent.checked = true;
    cbTemplates.checked = false;
    cbLayouts.checked = false;
    cbRenderings.checked = false;
    cbPlaceholders.checked = false;
  });

  // Execute Export
  btnExecuteExport?.addEventListener('click', async function() {
    const includeContent = cbContent.checked;
    const includeTemplates = cbTemplates.checked;
    const includeLayouts = cbLayouts.checked;
    const includeRenderings = cbRenderings.checked;
    const includePlaceholders = cbPlaceholders.checked;
    const contentRootPath = contentRootPathInput?.value.trim() || '/root/content';

    if (!includeContent && !includeTemplates && !includeLayouts && !includeRenderings && !includePlaceholders) {
      showToast('danger', 'Lỗi khi xuất gói dữ liệu', 'Vui lòng chọn ít nhất một phân vùng (Content, Templates, Layouts, Renderings hoặc Placeholders) để đóng gói.');
      return;
    }

    const originalBtnHtml = btnExecuteExport.innerHTML;
    btnExecuteExport.disabled = true;
    btnExecuteExport.innerHTML = '<i class="ti ti-loader animate-spin me-1"></i> Đang đóng gói dữ liệu...';

    try {
      const response = await fetch('/api/serialization/export-package', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CSRF-Token': CSRF_TOKEN,
          'X-CSRF-Token': CSRF_TOKEN,
        },
        body: JSON.stringify({
          includeContent,
          includeTemplates,
          includeLayouts,
          includeRenderings,
          includePlaceholders,
          contentRootPath,
          format: 'json',
          _csrf: CSRF_TOKEN,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Không thể tạo gói xuất dữ liệu.');
      }

      // Download JSON file directly via client blob
      const pkg = data.packageData;
      const jsonStr = JSON.stringify(pkg, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `treecraft-package-${timestamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // Toast notification with detailed counts
      const stats = data.stats || {};
      const detailMsg = `Đã đóng gói thành công <strong>${stats.totalItems} items</strong> (${stats.templatesCount} Templates, ${stats.layoutsCount} Layouts, ${stats.renderingsCount} Renderings, ${stats.placeholdersCount} Placeholders, ${stats.contentCount} Content). Tệp tin đang được tải về máy.`;
      showToast('success', 'Xuất gói dữ liệu thành công!', detailMsg);
    } catch (err) {
      showToast('danger', 'Lỗi xuất dữ liệu', err.message || 'Có lỗi xảy ra khi tạo gói JSON.');
    } finally {
      btnExecuteExport.disabled = false;
      btnExecuteExport.innerHTML = originalBtnHtml;
    }
  });

  // =========================================================================
  // TAB 2: IMPORT LOGIC
  // =========================================================================
  const dropzoneArea = document.getElementById('dropzoneArea');
  const importFileInput = document.getElementById('importFileInput');
  const inspectorBox = document.getElementById('inspectorBox');
  const inspectFileName = document.getElementById('inspectFileName');
  const inspectFileMeta = document.getElementById('inspectFileMeta');
  const inspectTotalBadge = document.getElementById('inspectTotalBadge');
  const statTemplates = document.getElementById('statTemplates');
  const statLayouts = document.getElementById('statLayouts');
  const statRenderings = document.getElementById('statRenderings');
  const statPlaceholders = document.getElementById('statPlaceholders');
  const statContent = document.getElementById('statContent');
  const statTotal = document.getElementById('statTotal');
  const btnExecuteImport = document.getElementById('btnExecuteImport');
  const btnCancelFile = document.getElementById('btnCancelFile');

  let currentParsedPackage = null;

  // Dropzone drag/drop events
  dropzoneArea?.addEventListener('click', function() {
    importFileInput.click();
  });

  dropzoneArea?.addEventListener('dragover', function(e) {
    e.preventDefault();
    dropzoneArea.classList.add('border-primary', 'bg-blue-50/20');
  });

  dropzoneArea?.addEventListener('dragleave', function() {
    dropzoneArea.classList.remove('border-primary', 'bg-blue-50/20');
  });

  dropzoneArea?.addEventListener('drop', function(e) {
    e.preventDefault();
    dropzoneArea.classList.remove('border-primary', 'bg-blue-50/20');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  importFileInput?.addEventListener('change', function() {
    if (importFileInput.files && importFileInput.files[0]) {
      handleFileSelected(importFileInput.files[0]);
    }
  });

  btnCancelFile?.addEventListener('click', function() {
    currentParsedPackage = null;
    importFileInput.value = '';
    inspectorBox.classList.add('d-none');
    dropzoneArea.classList.remove('d-none');
  });

  function handleFileSelected(file) {
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      showToast('danger', 'Tệp tin không đúng định dạng', 'Vui lòng chọn một tệp có phần mở rộng .json');
      return;
    }

    const reader = new FileReader();
    reader.onload = async function(evt) {
      try {
        const jsonContent = JSON.parse(evt.target.result);
        currentParsedPackage = jsonContent;

        // Inspect file through API
        const inspectRes = await fetch('/api/serialization/inspect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CSRF-Token': CSRF_TOKEN,
            'X-CSRF-Token': CSRF_TOKEN,
          },
          body: JSON.stringify({
            packageData: jsonContent,
            _csrf: CSRF_TOKEN,
          }),
        });

        const data = await inspectRes.json();
        if (!inspectRes.ok || !data.success) {
          throw new Error(data.message || 'Tệp JSON không hợp lệ theo chuẩn Treecraft Serialization.');
        }

        const insp = data.inspection;
        const stats = insp.stats || {};

        inspectFileName.textContent = file.name;
        inspectFileMeta.textContent = `Phiên bản: ${insp.version} • Tạo bởi: ${insp.exportedBy} • Xuất: ${insp.exportedAt ? new Date(insp.exportedAt).toLocaleString('vi-VN') : 'Không rõ'}`;
        inspectTotalBadge.textContent = `${stats.totalItems} Items`;

        statTemplates.textContent = stats.templatesCount || 0;
        statLayouts.textContent = stats.layoutsCount || 0;
        statRenderings.textContent = stats.renderingsCount || 0;
        statPlaceholders.textContent = stats.placeholdersCount || 0;
        statContent.textContent = stats.contentCount || 0;
        statTotal.textContent = stats.totalItems || 0;

        dropzoneArea.classList.add('d-none');
        inspectorBox.classList.remove('d-none');

        showToast('info', 'Kiểm tra tệp thành công!', `Gói dữ liệu hợp lệ: Phát hiện <strong>${stats.totalItems} items</strong> sẵn sàng nạp.`);
      } catch (err) {
        showToast('danger', 'Lỗi kiểm tra tệp tin', err.message || 'Không thể đọc nội dung tệp JSON.');
      }
    };
    reader.readAsText(file);
  }

  // Execute Import
  btnExecuteImport?.addEventListener('click', async function() {
    if (!currentParsedPackage) {
      showToast('danger', 'Chưa có tệp dữ liệu', 'Vui lòng chọn tệp JSON trước khi thực thi nạp.');
      return;
    }

    const conflictModeRadio = document.querySelector('input[name="conflictMode"]:checked');
    const conflictMode = conflictModeRadio ? conflictModeRadio.value : 'OVERWRITE';

    const originalBtnHtml = btnExecuteImport.innerHTML;
    btnExecuteImport.disabled = true;
    btnExecuteImport.innerHTML = '<i class="ti ti-loader animate-spin me-1"></i> Đang nạp dữ liệu tuần tự 4 bước...';

    try {
      const response = await fetch('/api/serialization/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CSRF-Token': CSRF_TOKEN,
          'X-CSRF-Token': CSRF_TOKEN,
        },
        body: JSON.stringify({
          packageData: currentParsedPackage,
          conflictMode,
          _csrf: CSRF_TOKEN,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Lỗi khi nhập gói dữ liệu.');
      }

      const stats = data.stats || {};
      const successMsg = `Nhập dữ liệu thành công! Tạo mới: <strong>${stats.totalCreated}</strong>, Cập nhật: <strong>${stats.totalUpdated}</strong>, Bỏ qua: <strong>${stats.totalSkipped}</strong>.`;
      showToast('success', 'Nhập dữ liệu hoàn tất!', successMsg);

      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        showToast('warning', 'Cảnh báo phụ thuộc', data.warnings.join('<br/>'));
      }
    } catch (err) {
      showToast('danger', 'Lỗi nhập dữ liệu', err.message || 'Có lỗi xảy ra trong quá trình nạp.');
    } finally {
      btnExecuteImport.disabled = false;
      btnExecuteImport.innerHTML = originalBtnHtml;
    }
  });
})();
