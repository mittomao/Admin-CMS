'use strict';

/**
 * Treecraft Web Setup Wizard — Self-contained HTML/CSS/JS (0 external dependencies, works 100% offline)
 * Styled in Treecraft Forest Emerald Studio aesthetic.
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSetupWizardHtml(ctx) {
  const initialJson = JSON.stringify({
    token: ctx.token,
    projectRoot: ctx.projectRoot,
    defaultProjectName: ctx.defaultProjectName,
    defaultSlug: ctx.defaultSlug,
    defaultPort: ctx.defaultPort || 4000,
    defaultMongoUri: ctx.defaultMongoUri || 'mongodb://127.0.0.1:27017',
    alreadyInitialized: Boolean(ctx.alreadyInitialized),
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Treecraft CMS — Trình Khởi Tạo Dự Án</title>
  <style>
    :root {
      --tc-brand: #059669;
      --tc-brand-hover: #047857;
      --tc-brand-light: #ecfdf5;
      --tc-brand-border: #a7f3d0;
      --tc-bg: #f4f7f5;
      --tc-surface: #ffffff;
      --tc-border: #e2e8f0;
      --tc-text: #0f172a;
      --tc-muted: #64748b;
      --tc-danger: #dc2626;
      --tc-warn: #d97706;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: radial-gradient(circle at top left, rgba(16, 185, 129, 0.12), transparent 45%), var(--tc-bg);
      color: var(--tc-text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px 16px;
    }
    .wizard-shell {
      width: 100%;
      max-width: 780px;
      background: var(--tc-surface);
      border: 1px solid var(--tc-border);
      border-radius: 18px;
      box-shadow: 0 18px 48px rgba(15, 23, 42, 0.08);
      overflow: hidden;
    }
    .wizard-hero {
      background: linear-gradient(135deg, #064e3b 0%, #0f172a 100%);
      color: #ffffff;
      padding: 24px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-badge {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #10b981 0%, #047857 100%);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(5, 150, 105, 0.35);
      flex-shrink: 0;
    }
    .brand-badge svg { width: 26px; height: 26px; }
    .hero-title { margin: 0; font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
    .hero-sub { margin: 3px 0 0; font-size: 0.82rem; color: #a7f3d0; }
    .path-pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.72rem;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.16);
      padding: 5px 10px;
      border-radius: 999px;
      color: #e2e8f0;
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Stepper */
    .stepper {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-bottom: 1px solid var(--tc-border);
      background: #f8faf9;
    }
    .step-tab {
      padding: 13px 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--tc-muted);
      border-bottom: 2px solid transparent;
      user-select: none;
    }
    .step-num {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.72rem;
      font-weight: 700;
      flex-shrink: 0;
    }
    .step-tab.active {
      color: var(--tc-brand);
      border-bottom-color: var(--tc-brand);
      background: #ffffff;
    }
    .step-tab.active .step-num {
      background: var(--tc-brand);
      color: #ffffff;
    }
    .step-tab.done {
      color: #047857;
    }
    .step-tab.done .step-num {
      background: #d1fae5;
      color: #047857;
    }

    .wizard-body { padding: 26px 28px; }
    .step-pane { display: none; }
    .step-pane.active { display: block; animation: fadeIn 0.18s ease; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }

    .pane-title { margin: 0 0 4px; font-size: 1.05rem; font-weight: 700; }
    .pane-desc { margin: 0 0 18px; font-size: 0.84rem; color: var(--tc-muted); }

    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    @media (max-width: 640px) {
      .grid-2 { grid-template-columns: 1fr; }
      .step-label { display: none; }
    }

    .field { margin-bottom: 14px; }
    .field label {
      display: block;
      font-size: 0.78rem;
      font-weight: 600;
      margin-bottom: 5px;
      color: #1e293b;
    }
    .req { color: var(--tc-danger); }
    .input, select {
      width: 100%;
      height: 38px;
      padding: 0 11px;
      border-radius: 9px;
      border: 1px solid #cbd5e1;
      font-size: 0.86rem;
      color: var(--tc-text);
      background: #ffffff;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .input.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82rem; }
    .input:focus, select:focus {
      border-color: var(--tc-brand);
      box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.16);
    }
    .hint { font-size: 0.74rem; color: var(--tc-muted); margin-top: 4px; }

    .alert {
      padding: 11px 14px;
      border-radius: 10px;
      font-size: 0.82rem;
      margin-bottom: 16px;
      border: 1px solid transparent;
      line-height: 1.45;
    }
    .alert-warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    .alert-ok { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    .alert-err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }

    .switch-card {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--tc-border);
      background: #f8faf9;
      cursor: pointer;
      margin-bottom: 12px;
    }
    .switch-card input { margin-top: 3px; accent-color: var(--tc-brand); width: 16px; height: 16px; }
    .switch-title { font-size: 0.84rem; font-weight: 600; }
    .switch-sub { font-size: 0.75rem; color: var(--tc-muted); margin-top: 2px; }

    .radio-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    @media (max-width: 640px) { .radio-grid { grid-template-columns: 1fr; } }
    .radio-card {
      border: 1.5px solid var(--tc-border);
      border-radius: 10px;
      padding: 11px 12px;
      cursor: pointer;
      background: #ffffff;
      transition: all 0.14s;
    }
    .radio-card.selected {
      border-color: var(--tc-brand);
      background: var(--tc-brand-light);
    }
    .radio-card input { display: none; }
    .radio-card-title { font-size: 0.82rem; font-weight: 700; color: var(--tc-text); }
    .radio-card-sub { font-size: 0.72rem; color: var(--tc-muted); margin-top: 2px; }

    .sub-box {
      padding: 14px;
      border-radius: 10px;
      border: 1px dashed #cbd5e1;
      background: #f8fafc;
      margin-bottom: 14px;
    }
    .hidden { display: none !important; }

    .inline-row { display: flex; gap: 8px; align-items: center; }
    .inline-row .input { flex: 1; }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 38px;
      padding: 0 16px;
      border-radius: 9px;
      font-size: 0.84rem;
      font-weight: 600;
      border: 1px solid transparent;
      cursor: pointer;
      transition: all 0.14s;
      text-decoration: none;
    }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary { background: var(--tc-brand); color: #ffffff; }
    .btn-primary:hover:not(:disabled) { background: var(--tc-brand-hover); }
    .btn-outline { background: #ffffff; border-color: #cbd5e1; color: #334155; }
    .btn-outline:hover:not(:disabled) { background: #f1f5f9; border-color: #94a3b8; }
    .btn-sm { height: 34px; padding: 0 12px; font-size: 0.78rem; }

    .strength-bar {
      height: 5px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
      margin-top: 6px;
    }
    .strength-fill { height: 100%; width: 0%; transition: width 0.2s, background 0.2s; }

    /* Step 4: Progress & Console */
    .progress-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 14px;
    }
    .progress-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 12px;
      border-radius: 9px;
      border: 1px solid var(--tc-border);
      background: #f8fafc;
      font-size: 0.82rem;
    }
    .progress-item.running { border-color: #6ee7b7; background: #ecfdf5; }
    .progress-item.done { border-color: #a7f3d0; background: #f0fdf4; }
    .progress-item.warn { border-color: #fde68a; background: #fffbeb; }
    .progress-item.error { border-color: #fecaca; background: #fef2f2; }
    .badge {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #475569;
    }
    .running .badge { background: #059669; color: #ffffff; }
    .done .badge { background: #d1fae5; color: #065f46; }
    .warn .badge { background: #fef3c7; color: #92400e; }
    .error .badge { background: #fee2e2; color: #991b1b; }

    .log-box {
      background: #0f172a;
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.74rem;
      line-height: 1.5;
      padding: 12px 14px;
      border-radius: 10px;
      height: 170px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .log-success { color: #6ee7b7; }
    .log-warn { color: #fcd34d; }
    .log-error { color: #fca5a5; }

    .summary-card {
      margin-top: 16px;
      padding: 16px;
      border-radius: 12px;
      border: 1px solid var(--tc-brand-border);
      background: var(--tc-brand-light);
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin: 12px 0 14px;
    }
    .summary-cell {
      background: #ffffff;
      border: 1px solid #d1fae5;
      border-radius: 8px;
      padding: 8px 10px;
    }
    .summary-label { font-size: 0.68rem; text-transform: uppercase; color: var(--tc-muted); font-weight: 700; }
    .summary-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82rem; font-weight: 600; margin-top: 2px; word-break: break-all; }

    .wizard-footer {
      padding: 14px 28px;
      border-top: 1px solid var(--tc-border);
      background: #f8faf9;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
  </style>
</head>
<body>
  <div class="wizard-shell">
    <header class="wizard-hero">
      <div class="brand-row">
        <div class="brand-badge" aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 9v6M16 15v9M7 24v-5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="16" cy="6" r="3.4" fill="#ffffff"/>
            <circle cx="7" cy="26" r="2.9" fill="#ffffff"/>
            <circle cx="16" cy="26" r="2.9" fill="#ffffff"/>
            <circle cx="25" cy="26" r="2.9" fill="#fde047"/>
          </svg>
        </div>
        <div>
          <h1 class="hero-title">Treecraft CMS Setup Wizard</h1>
          <p class="hero-sub">Khởi tạo dự án trực quan trong 1 phút — Forest Emerald Studio</p>
        </div>
      </div>
      <div class="path-pill" title="${escapeHtml(ctx.projectRoot)}">${escapeHtml(ctx.projectRoot)}</div>
    </header>

    <nav class="stepper" aria-label="Các bước cài đặt">
      <div class="step-tab active" data-step="1"><span class="step-num">1</span><span class="step-label">Website</span></div>
      <div class="step-tab" data-step="2"><span class="step-num">2</span><span class="step-label">Database &amp; Media</span></div>
      <div class="step-tab" data-step="3"><span class="step-num">3</span><span class="step-label">Quản trị viên</span></div>
      <div class="step-tab" data-step="4"><span class="step-num">4</span><span class="step-label">Khởi tạo</span></div>
    </nav>

    <main class="wizard-body">
      <!-- STEP 1: SITE INFO -->
      <section class="step-pane active" id="pane-1">
        <h2 class="pane-title">1. Thông tin Website</h2>
        <p class="pane-desc">Đặt tên dự án, mã định danh (slug) và cổng chạy cho website mới của bạn.</p>

        <div id="alreadyInitAlert" class="alert alert-warn hidden">
          <strong>Dự án này đã có cấu hình sẵn (<code>site/site.config.js</code>).</strong>
          Mặc định trình cài đặt sẽ giữ nguyên các file <code>.env</code> và <code>site.config.js</code> cũ (chỉ bổ sung phần còn thiếu).
          <label style="display:flex;align-items:center;gap:6px;margin-top:8px;cursor:pointer;font-weight:600;">
            <input type="checkbox" id="chkOverwrite" style="accent-color:#d97706;">
            Cho phép ghi đè lại cấu hình cũ
          </label>
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="inpProjectName">Tên dự án <span class="req">*</span></label>
            <input type="text" id="inpProjectName" class="input" placeholder="VD: Công ty ABC">
          </div>
          <div class="field">
            <label for="inpProjectSlug">Project Slug (DB &amp; Domain) <span class="req">*</span></label>
            <input type="text" id="inpProjectSlug" class="input mono" placeholder="cong_ty_abc">
            <div class="hint">Tự dùng làm tên database <code>treecraft_&lt;slug&gt;</code>.</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="inpPort">Cổng máy chủ (Port) <span class="req">*</span></label>
            <input type="number" id="inpPort" class="input mono" min="1024" max="65535" value="4000">
            <div class="hint">URL chạy local: <code id="previewPortUrl">http://localhost:4000</code></div>
          </div>
          <div class="field">
            <label for="inpDbName">Tên Database MongoDB</label>
            <input type="text" id="inpDbName" class="input mono" placeholder="treecraft_site">
            <div class="hint">Có thể tùy chỉnh hoặc giữ mặc định theo slug.</div>
          </div>
        </div>

        <label class="switch-card">
          <input type="checkbox" id="chkWithDocker">
          <div>
            <div class="switch-title">Tạo kèm <code>docker-compose.yml</code> độc lập (MongoDB 8.0 + MinIO)</div>
            <div class="switch-sub">Hữu ích nếu bạn muốn mỗi dự án site có container MongoDB &amp; MinIO riêng biệt (tương đương cờ <code>--with-docker</code>).</div>
          </div>
        </label>
      </section>

      <!-- STEP 2: DATABASE & MEDIA STORAGE -->
      <section class="step-pane" id="pane-2">
        <h2 class="pane-title">2. Kết nối Cơ sở dữ liệu &amp; Lưu trữ Media</h2>
        <p class="pane-desc">Kiểm tra kết nối MongoDB trước khi cài và chọn nơi lưu hình ảnh/tệp tải lên.</p>

        <div class="field">
          <label for="inpMongoUri">MongoDB URI <span class="req">*</span></label>
          <div class="inline-row">
            <input type="text" id="inpMongoUri" class="input mono" value="mongodb://127.0.0.1:27017">
            <button type="button" class="btn btn-outline btn-sm" id="btnTestDb">Kiểm tra kết nối</button>
          </div>
          <div class="hint">Hỗ trợ MongoDB local (<code>mongodb://127.0.0.1:27017</code>) hoặc MongoDB Atlas (<code>mongodb+srv://...</code>).</div>
        </div>

        <div id="dbTestFeedback" class="alert hidden"></div>

        <div class="field">
          <label>Kho lưu trữ Media (Media Storage Provider)</label>
          <div class="radio-grid" id="storageRadioGrid">
            <label class="radio-card selected" data-provider="local">
              <input type="radio" name="storageProvider" value="local" checked>
              <div class="radio-card-title">Local Disk</div>
              <div class="radio-card-sub">Lưu trực tiếp tại <code>site/uploads</code> (0 cấu hình)</div>
            </label>
            <label class="radio-card" data-provider="s3">
              <input type="radio" name="storageProvider" value="s3">
              <div class="radio-card-title">MinIO / S3 / R2</div>
              <div class="radio-card-sub">Tương thích Docker MinIO, Cloudflare R2, AWS S3</div>
            </label>
            <label class="radio-card" data-provider="cloudinary">
              <input type="radio" name="storageProvider" value="cloudinary">
              <div class="radio-card-title">Cloudinary</div>
              <div class="radio-card-sub">CDN ảnh đám mây có tối ưu tự động</div>
            </label>
          </div>
        </div>

        <div id="s3ConfigBox" class="sub-box hidden">
          <div class="grid-2">
            <div class="field">
              <label for="inpS3Endpoint">S3 / MinIO Endpoint</label>
              <input type="text" id="inpS3Endpoint" class="input mono" value="http://127.0.0.1:9000">
            </div>
            <div class="field">
              <label for="inpS3Bucket">Bucket Name</label>
              <input type="text" id="inpS3Bucket" class="input mono" placeholder="treecraft-media">
            </div>
            <div class="field">
              <label for="inpS3AccessKey">Access Key</label>
              <input type="text" id="inpS3AccessKey" class="input mono" value="treecraft">
            </div>
            <div class="field">
              <label for="inpS3SecretKey">Secret Key</label>
              <input type="password" id="inpS3SecretKey" class="input mono" value="treecraft123">
            </div>
          </div>
        </div>

        <div id="cloudinaryConfigBox" class="sub-box hidden">
          <div class="grid-2">
            <div class="field">
              <label for="inpCloudName">Cloud Name</label>
              <input type="text" id="inpCloudName" class="input mono">
            </div>
            <div class="field">
              <label for="inpCloudKey">API Key</label>
              <input type="text" id="inpCloudKey" class="input mono">
            </div>
          </div>
          <div class="field" style="margin-bottom:0;">
            <label for="inpCloudSecret">API Secret</label>
            <input type="password" id="inpCloudSecret" class="input mono">
          </div>
        </div>
      </section>

      <!-- STEP 3: ADMIN ACCOUNT -->
      <section class="step-pane" id="pane-3">
        <h2 class="pane-title">3. Tài khoản Quản trị viên (Administrator)</h2>
        <p class="pane-desc">Tài khoản này sẽ có toàn quyền quản trị Treecraft Studio tại <code>/admin</code>.</p>

        <div class="field">
          <label for="inpAdminUser">Tên đăng nhập (Username) <span class="req">*</span></label>
          <input type="text" id="inpAdminUser" class="input mono" value="admin">
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="inpAdminPass">Mật khẩu <span class="req">*</span></label>
            <div class="inline-row">
              <input type="password" id="inpAdminPass" class="input mono" placeholder="Ít nhất 6 ký tự">
              <button type="button" class="btn btn-outline btn-sm" id="btnGenPass" title="Tạo mật khẩu mạnh ngẫu nhiên">Tạo ngẫu nhiên</button>
            </div>
            <div class="strength-bar"><div class="strength-fill" id="passStrengthFill"></div></div>
            <div class="hint" id="passStrengthText">Nên dùng chữ hoa, chữ thường và số.</div>
          </div>
          <div class="field">
            <label for="inpAdminPassConfirm">Xác nhận mật khẩu <span class="req">*</span></label>
            <input type="password" id="inpAdminPassConfirm" class="input mono" placeholder="Nhập lại mật khẩu">
            <div class="hint">
              <label style="cursor:pointer;"><input type="checkbox" id="chkShowPass" style="accent-color:#059669;"> Hiện mật khẩu</label>
            </div>
          </div>
        </div>

        <div id="step3Error" class="alert alert-err hidden"></div>
      </section>

      <!-- STEP 4: INSTALL PROGRESS & RESULT -->
      <section class="step-pane" id="pane-4">
        <h2 class="pane-title" id="installHeading">4. Đang khởi tạo dự án Treecraft...</h2>
        <p class="pane-desc" id="installSub">Vui lòng không đóng cửa sổ trình duyệt cho đến khi tiến trình hoàn tất.</p>

        <div class="progress-list" id="progressList">
          <div class="progress-item" data-step-id="deps"><span>1. Kiểm tra &amp; cài đặt Core dependencies</span><span class="badge">Chờ</span></div>
          <div class="progress-item" data-step-id="root-files"><span>2. Khởi tạo package.json, .gitignore &amp; Docker</span><span class="badge">Chờ</span></div>
          <div class="progress-item" data-step-id="site-config"><span>3. Sinh cấu hình site.config.js &amp; biến môi trường .env</span><span class="badge">Chờ</span></div>
          <div class="progress-item" data-step-id="starter"><span>4. Sao chép giao diện Starter &amp; YAML Serialization</span><span class="badge">Chờ</span></div>
          <div class="progress-item" data-step-id="seed"><span>5. Khởi tạo dữ liệu hệ thống &amp; tài khoản Admin</span><span class="badge">Chờ</span></div>
          <div class="progress-item" data-step-id="sync"><span>6. Đồng bộ Template, Layout &amp; Content từ YAML</span><span class="badge">Chờ</span></div>
        </div>

        <div class="log-box" id="installLogBox"></div>

        <div id="installSummaryCard" class="summary-card hidden">
          <strong style="font-size:0.95rem;color:#065f46;" id="summaryHeadline">Khởi tạo dự án thành công!</strong>
          <div class="summary-grid">
            <div class="summary-cell"><div class="summary-label">Admin Portal</div><div class="summary-val" id="sumAdminUrl"></div></div>
            <div class="summary-cell"><div class="summary-label">Public Website</div><div class="summary-val" id="sumPublicUrl"></div></div>
            <div class="summary-cell"><div class="summary-label">Tài khoản Admin</div><div class="summary-val" id="sumAdminUser"></div></div>
            <div class="summary-cell"><div class="summary-label">Mật khẩu Admin</div><div class="summary-val" id="sumAdminPass"></div></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btnLaunchDev">Khởi động Treecraft &amp; Mở Admin</button>
            <button type="button" class="btn btn-outline" id="btnCopyCreds">Sao chép thông tin đăng nhập</button>
          </div>
          <div id="launchStatusMsg" class="hint" style="margin-top:8px;color:#065f46;font-weight:600;"></div>
        </div>
      </section>
    </main>

    <footer class="wizard-footer" id="wizardFooter">
      <button type="button" class="btn btn-outline hidden" id="btnPrev">← Quay lại</button>
      <div style="margin-left:auto;display:flex;gap:10px;">
        <button type="button" class="btn btn-primary" id="btnNext">Tiếp tục →</button>
      </div>
    </footer>
  </div>

  <script id="wizardBootstrap" type="application/json">${initialJson}</script>
  <script>
    (function () {
      const ctx = JSON.parse(document.getElementById('wizardBootstrap').textContent || '{}');
      let currentStep = 1;
      let isInstalling = false;
      let lastResult = null;
      let userEditedSlug = false;
      let userEditedDb = false;

      const $ = (id) => document.getElementById(id);

      function slugifyDb(val) {
        return String(val || '')
          .toLowerCase()
          .trim()
          .replace(/[\\s-]+/g, '_')
          .replace(/[^a-z0-9_]/g, '')
          .replace(/__+/g, '_')
          .replace(/^_+|_+$/g, '') || 'site';
      }

      // Initialize defaults
      $('inpProjectName').value = ctx.defaultProjectName || 'Corporate Site';
      $('inpProjectSlug').value = ctx.defaultSlug || slugifyDb($('inpProjectName').value);
      $('inpPort').value = ctx.defaultPort || 4000;
      $('inpDbName').value = 'treecraft_' + $('inpProjectSlug').value;
      $('inpMongoUri').value = ctx.defaultMongoUri || 'mongodb://127.0.0.1:27017';
      $('inpS3Bucket').value = $('inpProjectSlug').value.replace(/_/g, '-') + '-media';
      $('previewPortUrl').textContent = 'http://localhost:' + $('inpPort').value;
      if (ctx.alreadyInitialized) {
        $('alreadyInitAlert').classList.remove('hidden');
      }

      $('inpProjectName').addEventListener('input', () => {
        if (!userEditedSlug) {
          const s = slugifyDb($('inpProjectName').value);
          $('inpProjectSlug').value = s;
          if (!userEditedDb) $('inpDbName').value = 'treecraft_' + s;
          $('inpS3Bucket').value = s.replace(/_/g, '-') + '-media';
        }
      });
      $('inpProjectSlug').addEventListener('input', () => {
        userEditedSlug = true;
        const s = slugifyDb($('inpProjectSlug').value);
        if (!userEditedDb) $('inpDbName').value = 'treecraft_' + s;
      });
      $('inpDbName').addEventListener('input', () => { userEditedDb = true; });
      $('inpPort').addEventListener('input', () => {
        $('previewPortUrl').textContent = 'http://localhost:' + ($('inpPort').value || '4000');
      });

      // Storage provider selector
      document.querySelectorAll('.radio-card').forEach((card) => {
        card.addEventListener('click', () => {
          document.querySelectorAll('.radio-card').forEach((c) => c.classList.remove('selected'));
          card.classList.add('selected');
          const radio = card.querySelector('input[type="radio"]');
          if (radio) radio.checked = true;
          const val = card.dataset.provider;
          $('s3ConfigBox').classList.toggle('hidden', val !== 's3');
          $('cloudinaryConfigBox').classList.toggle('hidden', val !== 'cloudinary');
        });
      });

      // Password helpers
      function updatePassStrength() {
        const p = $('inpAdminPass').value || '';
        let score = 0;
        if (p.length >= 6) score += 25;
        if (p.length >= 10) score += 25;
        if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score += 25;
        if (/[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p)) score += 25;
        const fill = $('passStrengthFill');
        fill.style.width = score + '%';
        fill.style.background = score < 50 ? '#ef4444' : score < 75 ? '#f59e0b' : '#059669';
        $('passStrengthText').textContent =
          !p ? 'Nên dùng chữ hoa, chữ thường và số.' : score < 50 ? 'Mật khẩu còn yếu' : score < 75 ? 'Mật khẩu trung bình' : 'Mật khẩu mạnh';
      }
      $('inpAdminPass').addEventListener('input', updatePassStrength);
      $('chkShowPass').addEventListener('change', (e) => {
        const t = e.target.checked ? 'text' : 'password';
        $('inpAdminPass').type = t;
        $('inpAdminPassConfirm').type = t;
      });
      $('btnGenPass').addEventListener('click', () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
        let out = '';
        for (let i = 0; i < 14; i++) out += chars[Math.floor(Math.random() * chars.length)];
        $('inpAdminPass').value = out;
        $('inpAdminPassConfirm').value = out;
        $('chkShowPass').checked = true;
        $('inpAdminPass').type = 'text';
        $('inpAdminPassConfirm').type = 'text';
        updatePassStrength();
      });

      // Test DB & Port
      $('btnTestDb').addEventListener('click', async () => {
        const btn = $('btnTestDb');
        const box = $('dbTestFeedback');
        btn.disabled = true;
        btn.textContent = 'Đang kiểm tra...';
        try {
          const resp = await fetch('/api/test-db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Setup-Token': ctx.token },
            body: JSON.stringify({ mongoUri: $('inpMongoUri').value.trim(), port: Number($('inpPort').value) || 4000 }),
          });
          const data = await resp.json();
          box.classList.remove('hidden', 'alert-ok', 'alert-err', 'alert-warn');
          box.classList.add(data.mongo && data.mongo.ok ? 'alert-ok' : 'alert-err');
          const portNote = data.port ? '<br>' + data.port.message : '';
          box.innerHTML = '<strong>' + (data.mongo?.ok ? '✔ ' : '✖ ') + (data.mongo?.message || 'Lỗi kiểm tra') + '</strong>' + portNote;
        } catch (err) {
          box.classList.remove('hidden', 'alert-ok');
          box.classList.add('alert-err');
          box.textContent = 'Không thể gọi API kiểm tra: ' + err.message;
        } finally {
          btn.disabled = false;
          btn.textContent = 'Kiểm tra kết nối';
        }
      });

      function goToStep(step) {
        currentStep = step;
        document.querySelectorAll('.step-pane').forEach((p, idx) => {
          p.classList.toggle('active', idx + 1 === step);
        });
        document.querySelectorAll('.step-tab').forEach((t, idx) => {
          const n = idx + 1;
          t.classList.toggle('active', n === step);
          t.classList.toggle('done', n < step);
        });
        $('btnPrev').classList.toggle('hidden', step === 1 || step === 4);
        $('wizardFooter').classList.toggle('hidden', step === 4);
        $('btnNext').textContent = step === 3 ? 'Bắt đầu khởi tạo dự án' : 'Tiếp tục →';
      }

      function validateCurrentStep() {
        if (currentStep === 1) {
          if (!$('inpProjectName').value.trim()) {
            $('inpProjectName').focus();
            return false;
          }
          const port = Number($('inpPort').value);
          if (!port || port < 1024 || port > 65535) {
            $('inpPort').focus();
            return false;
          }
        }
        if (currentStep === 2) {
          if (!$('inpMongoUri').value.trim()) {
            $('inpMongoUri').focus();
            return false;
          }
        }
        if (currentStep === 3) {
          const errBox = $('step3Error');
          errBox.classList.add('hidden');
          const user = $('inpAdminUser').value.trim();
          const pass = $('inpAdminPass').value;
          const confirm = $('inpAdminPassConfirm').value;
          if (!user) {
            errBox.textContent = 'Vui lòng nhập tên đăng nhập Admin.';
            errBox.classList.remove('hidden');
            return false;
          }
          if (!pass || pass.length < 6) {
            errBox.textContent = 'Mật khẩu Admin phải có ít nhất 6 ký tự.';
            errBox.classList.remove('hidden');
            return false;
          }
          if (pass !== confirm) {
            errBox.textContent = 'Mật khẩu xác nhận không khớp.';
            errBox.classList.remove('hidden');
            return false;
          }
        }
        return true;
      }

      function appendLog(line, level) {
        const box = $('installLogBox');
        const div = document.createElement('div');
        if (level === 'success') div.className = 'log-success';
        else if (level === 'warn') div.className = 'log-warn';
        else if (level === 'error') div.className = 'log-error';
        div.textContent = line;
        box.appendChild(div);
        box.scrollTop = box.scrollHeight;
      }

      function updateStepBadge(stepId, status) {
        const el = document.querySelector('.progress-item[data-step-id="' + stepId + '"]');
        if (!el) return;
        el.classList.remove('running', 'done', 'warn', 'error');
        if (status) el.classList.add(status);
        const badge = el.querySelector('.badge');
        const map = { running: 'Đang chạy...', done: 'Xong ✔', warn: 'Cảnh báo', error: 'Lỗi', skipped: 'Bỏ qua' };
        if (badge) badge.textContent = map[status] || status;
      }

      async function startInstall() {
        if (isInstalling) return;
        isInstalling = true;
        goToStep(4);
        $('installLogBox').innerHTML = '';

        const providerRadio = document.querySelector('input[name="storageProvider"]:checked');
        const storageProvider = providerRadio ? providerRadio.value : 'local';

        const payload = {
          projectName: $('inpProjectName').value.trim(),
          projectSlug: slugifyDb($('inpProjectSlug').value),
          port: Number($('inpPort').value) || 4000,
          dbName: $('inpDbName').value.trim(),
          mongoUri: $('inpMongoUri').value.trim(),
          withDocker: $('chkWithDocker').checked,
          overwriteExisting: $('chkOverwrite') ? $('chkOverwrite').checked : false,
          storageProvider,
          storageConfig: {
            s3Endpoint: $('inpS3Endpoint').value.trim(),
            s3Bucket: $('inpS3Bucket').value.trim(),
            s3AccessKey: $('inpS3AccessKey').value.trim(),
            s3SecretKey: $('inpS3SecretKey').value.trim(),
            cloudinaryCloudName: $('inpCloudName').value.trim(),
            cloudinaryApiKey: $('inpCloudKey').value.trim(),
            cloudinaryApiSecret: $('inpCloudSecret').value.trim(),
          },
          adminUser: $('inpAdminUser').value.trim() || 'admin',
          adminPass: $('inpAdminPass').value,
        };

        try {
          const resp = await fetch('/api/install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Setup-Token': ctx.token },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) {
            const errData = await resp.json().catch(() => ({ message: 'HTTP ' + resp.status }));
            throw new Error(errData.message || 'Khởi tạo thất bại.');
          }

          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split('\\n');
            buf = lines.pop() || '';
            for (const raw of lines) {
              if (!raw.trim()) continue;
              let evt;
              try { evt = JSON.parse(raw); } catch { continue; }
              if (evt.type === 'step') updateStepBadge(evt.id, evt.status);
              else if (evt.type === 'log') appendLog(evt.message, evt.level);
              else if (evt.type === 'done') {
                lastResult = evt.result;
                $('installHeading').textContent = evt.result.seedAndSyncOk
                  ? '🎉 Khởi tạo Treecraft CMS thành công!'
                  : '⚠ Đã tạo xong file dự án (Chưa seed được MongoDB)';
                $('installSub').textContent = evt.result.seedAndSyncOk
                  ? 'Mọi cấu hình, giao diện starter và tài khoản quản trị đã sẵn sàng.'
                  : 'Hãy bật MongoDB rồi chạy lệnh npm run sync:import để đồng bộ dữ liệu mẫu.';
                $('summaryHeadline').textContent = evt.result.seedAndSyncOk
                  ? 'Dự án đã sẵn sàng khởi chạy!'
                  : 'File dự án đã sẵn sàng (cần bật MongoDB để seed).';
                $('sumAdminUrl').textContent = evt.result.adminUrl;
                $('sumPublicUrl').textContent = evt.result.publicUrl;
                $('sumAdminUser').textContent = evt.result.adminUser;
                $('sumAdminPass').textContent = evt.result.adminPass;
                $('installSummaryCard').classList.remove('hidden');
              } else if (evt.type === 'error') {
                appendLog('✖ Lỗi: ' + evt.message, 'error');
                $('installHeading').textContent = '✖ Khởi tạo gặp sự cố';
                $('wizardFooter').classList.remove('hidden');
                $('btnPrev').classList.remove('hidden');
                $('btnNext').textContent = 'Thử lại';
              }
            }
          }
        } catch (err) {
          appendLog('✖ ' + err.message, 'error');
          $('installHeading').textContent = '✖ Khởi tạo gặp sự cố';
          $('wizardFooter').classList.remove('hidden');
          $('btnPrev').classList.remove('hidden');
          $('btnNext').textContent = 'Thử lại';
        } finally {
          isInstalling = false;
        }
      }

      $('btnPrev').addEventListener('click', () => {
        if (currentStep > 1) goToStep(currentStep - 1);
      });
      $('btnNext').addEventListener('click', () => {
        if (!validateCurrentStep()) return;
        if (currentStep < 3) goToStep(currentStep + 1);
        else startInstall();
      });

      $('btnCopyCreds').addEventListener('click', async () => {
        if (!lastResult) return;
        const text = 'Admin URL: ' + lastResult.adminUrl + '\\nPublic URL: ' + lastResult.publicUrl + '\\nUsername: ' + lastResult.adminUser + '\\nPassword: ' + lastResult.adminPass;
        try {
          await navigator.clipboard.writeText(text);
          $('launchStatusMsg').textContent = '✔ Đã sao chép thông tin đăng nhập vào clipboard.';
        } catch {
          $('launchStatusMsg').textContent = 'Hãy bôi đen và copy thông tin phía trên.';
        }
      });

      $('btnLaunchDev').addEventListener('click', async () => {
        if (!lastResult) return;
        const btn = $('btnLaunchDev');
        btn.disabled = true;
        btn.textContent = 'Đang khởi động Treecraft Server...';
        $('launchStatusMsg').textContent = 'Đang tắt Setup Wizard và bật server tại ' + lastResult.adminUrl + '...';

        try {
          await fetch('/api/launch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Setup-Token': ctx.token },
            body: JSON.stringify({ port: lastResult.port }),
          });
        } catch {
          // Setup server may close immediately while launching dev server
        }

        const targetUrl = lastResult.adminUrl;
        let attempts = 0;
        const poll = setInterval(async () => {
          attempts++;
          try {
            await fetch(targetUrl, { mode: 'no-cors' });
            clearInterval(poll);
            window.location.href = targetUrl;
          } catch {
            if (attempts >= 20) {
              clearInterval(poll);
              window.location.href = targetUrl;
            }
          }
        }, 700);
      });
    })();
  </script>
</body>
</html>`;
}

module.exports = { renderSetupWizardHtml };
