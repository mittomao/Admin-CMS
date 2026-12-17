'use strict';

/**
 * Treecraft CMS — Unified Project Initialization Engine (0 external dependencies)
 * Shared by:
 *   1. Web Setup Wizard (default `treecraft init`)
 *   2. Interactive Terminal CLI (`treecraft init --cli`)
 *   3. Non-interactive CI/CD (`treecraft init --yes`)
 */

const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');

function slugifyForDb(text) {
  return (
    (text || '')
      .toString()
      .toLowerCase()
      .trim()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/__+/g, '_')
      .replace(/^_+|_+$/g, '') || 'site'
  );
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Parse host and port from a MongoDB URI (supports mongodb:// and mongodb+srv://)
 */
function parseMongoHostPort(rawUri) {
  const uri = String(rawUri || 'mongodb://127.0.0.1:27017').trim();
  if (/^mongodb\+srv:\/\//i.test(uri)) {
    return { isSrv: true, host: uri.replace(/^mongodb\+srv:\/\/([^@]+@)?([^/?]+).*$/i, '$2'), port: 27017 };
  }
  const stripped = uri.replace(/^mongodb:\/\/([^@]+@)?/i, '');
  const firstHost = stripped.split(/[/?,]/)[0] || '127.0.0.1:27017';
  const [host, portStr] = firstHost.split(':');
  return {
    isSrv: false,
    host: host || '127.0.0.1',
    port: parseInt(portStr, 10) || 27017,
  };
}

/**
 * Test TCP reachability of MongoDB server (0 external dependencies, 3s timeout)
 */
function testMongoConnection(rawUri, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const info = parseMongoHostPort(rawUri);
    if (info.isSrv) {
      return resolve({
        ok: true,
        reachable: true,
        message: `MongoDB Atlas SRV URI hợp lệ (${info.host}). Sẽ kiểm tra xác thực khi seed dữ liệu.`,
      });
    }

    const socket = new net.Socket();
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      finish({
        ok: true,
        reachable: true,
        host: info.host,
        port: info.port,
        message: `Kết nối thành công tới MongoDB tại ${info.host}:${info.port}.`,
      });
    });
    socket.once('timeout', () => {
      finish({
        ok: false,
        reachable: false,
        host: info.host,
        port: info.port,
        message: `Quá thời gian chờ (${timeoutMs}ms) khi kết nối ${info.host}:${info.port}. Hãy kiểm tra MongoDB đã chạy chưa.`,
      });
    });
    socket.once('error', (err) => {
      finish({
        ok: false,
        reachable: false,
        host: info.host,
        port: info.port,
        message: `Không thể kết nối tới ${info.host}:${info.port} (${err.code || err.message}).`,
      });
    });

    try {
      socket.connect(info.port, info.host);
    } catch (err) {
      finish({ ok: false, reachable: false, message: err.message });
    }
  });
}

/**
 * Check if a local TCP port is free to bind
 */
function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const p = parseInt(port, 10);
    if (!p || p < 1024 || p > 65535) {
      return resolve({ available: false, message: 'Cổng phải nằm trong khoảng 1024 - 65535.' });
    }
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => {
      resolve({ available: false, message: `Cổng ${p} đang được sử dụng bởi tiến trình khác.` });
    });
    srv.once('listening', () => {
      srv.close(() => resolve({ available: true, message: `Cổng ${p} đang trống và sẵn sàng.` }));
    });
    srv.listen(p, '127.0.0.1');
  });
}

/**
 * Spawn a child process asynchronously and stream stdout/stderr lines to onLog
 */
function runCommandAsync(command, args, options = {}, onLog = () => {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env || process.env,
      shell: Boolean(options.shell),
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const handleChunk = (level) => (chunk) => {
      const text = chunk.toString('utf8');
      text.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (trimmed) onLog(trimmed, level);
      });
    };

    child.stdout.on('data', handleChunk('info'));
    child.stderr.on('data', handleChunk('warn'));

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(new Error(`Lệnh "${command} ${args.join(' ')}" thoát với mã lỗi ${code}`));
    });
  });
}

/**
 * Build isolated docker-compose.yml content
 */
function buildDockerComposeContent(dockerSlug) {
  return `services:
  mongo:
    image: mongo:8.0
    container_name: treecraft-${dockerSlug}-mongo
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all", "--wiredTigerCacheSizeGB", "\${MONGO_CACHE_SIZE_GB:-0.5}"]
    ports:
      - "127.0.0.1:\${MONGO_PORT:-27017}:27017"
    volumes:
      - treecraft-${dockerSlug}-mongo-data:/data/db
    healthcheck:
      test: ["CMD-SHELL", "mongosh --port 27017 --eval \\"db.adminCommand('ping')\\" || exit 1"]
      interval: 3s
      timeout: 5s
      retries: 10
      start_period: 5s
    restart: unless-stopped

  mongo-init:
    image: mongo:8.0
    container_name: treecraft-${dockerSlug}-mongo-init
    depends_on:
      mongo:
        condition: service_healthy
    command: >
      mongosh --host mongo:27017 --eval '
        try {
          if (rs.status().ok === 1) console.log("[Treecraft Docker] rs0 already active.");
        } catch {
          rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] });
        }
      '
    restart: "no"

  minio:
    image: minio/minio:latest
    container_name: treecraft-${dockerSlug}-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: \${S3_ACCESS_KEY:-treecraft}
      MINIO_ROOT_PASSWORD: \${S3_SECRET_KEY:-treecraft123}
    ports:
      - "127.0.0.1:\${MINIO_API_PORT:-9000}:9000"
      - "127.0.0.1:\${MINIO_CONSOLE_PORT:-9001}:9001"
    volumes:
      - treecraft-${dockerSlug}-minio-data:/data
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://127.0.0.1:9000/minio/health/live || exit 1"]
      interval: 5s
      timeout: 5s
      retries: 10
      start_period: 5s
    restart: unless-stopped

  minio-init:
    image: minio/mc:latest
    container_name: treecraft-${dockerSlug}-minio-init
    depends_on:
      minio:
        condition: service_healthy
    environment:
      MINIO_ROOT_USER: \${S3_ACCESS_KEY:-treecraft}
      MINIO_ROOT_PASSWORD: \${S3_SECRET_KEY:-treecraft123}
      S3_BUCKET: \${S3_BUCKET:-${dockerSlug}-media}
    entrypoint: >
      /bin/sh -c "
      mc alias set local http://minio:9000 \\"\$MINIO_ROOT_USER\\" \\"\$MINIO_ROOT_PASSWORD\\" &&
      mc mb --ignore-existing \\"local/\$S3_BUCKET\\" &&
      mc anonymous set download \\"local/\$S3_BUCKET\\" &&
      echo \\"[Treecraft Docker] MinIO bucket \$S3_BUCKET is ready.\\"
      "
    restart: "no"

volumes:
  treecraft-${dockerSlug}-mongo-data:
    name: treecraft-${dockerSlug}-mongo-data
  treecraft-${dockerSlug}-minio-data:
    name: treecraft-${dockerSlug}-minio-data
`;
}

/**
 * Execute full Treecraft project initialization
 */
async function executeProjectInit(rawConfig, callbacks = {}) {
  const onStep = typeof callbacks.onStep === 'function' ? callbacks.onStep : () => {};
  const onLog = typeof callbacks.onLog === 'function' ? callbacks.onLog : () => {};

  const projectRoot = rawConfig.projectRoot || process.cwd();
  const coreDir = rawConfig.coreDir || path.resolve(__dirname, '../..');
  const folderName = path.basename(projectRoot);
  const defaultProjectName = folderName === 'core' || folderName === 'Admin-CMS' || folderName === 'Admin CMS' ? 'Corporate Site' : folderName;

  const projectName = String(rawConfig.projectName || defaultProjectName).trim() || defaultProjectName;
  const projectSlug = slugifyForDb(rawConfig.projectSlug || projectName);
  const dockerSlug = projectSlug.replace(/_/g, '-');
  const port = parseInt(rawConfig.port, 10) || 4000;
  const mongoBaseUri = String(rawConfig.mongoUri || 'mongodb://127.0.0.1:27017').trim().replace(/\/+$/, '');
  const dbPrefix = String(rawConfig.dbPrefix || 'treecraft_').trim();
  const dbName = String(rawConfig.dbName || `${dbPrefix}${projectSlug}`).trim();
  const fullMongoUri = mongoBaseUri.includes(`/${dbName}`) ? mongoBaseUri : `${mongoBaseUri}/${dbName}`;

  const adminUser = String(rawConfig.adminUser || 'admin').trim() || 'admin';
  const adminPass = rawConfig.adminPass ? String(rawConfig.adminPass) : null;
  const withDocker = Boolean(rawConfig.withDocker);
  const overwriteExisting = Boolean(rawConfig.overwriteExisting);
  const skipSeed = Boolean(rawConfig.skipSeed);

  const storageProvider = ['local', 's3', 'cloudinary', 'auto'].includes(rawConfig.storageProvider)
    ? rawConfig.storageProvider
    : 'local';
  const storageConfig = rawConfig.storageConfig && typeof rawConfig.storageConfig === 'object' ? rawConfig.storageConfig : {};

  const siteDir = path.join(projectRoot, 'site');

  // STEP 1: Install Core dependencies if missing
  onStep({ id: 'deps', label: 'Kiểm tra & cài đặt Core dependencies', status: 'running' });
  const coreNodeModules = path.join(coreDir, 'node_modules');
  if (!fs.existsSync(coreNodeModules)) {
    onLog('Chưa tìm thấy core/node_modules — đang chạy npm install (chỉ thực hiện 1 lần)...', 'info');
    try {
      await runCommandAsync('npm', ['install'], { cwd: coreDir, shell: process.platform === 'win32' }, onLog);
      onLog('Cài đặt Core dependencies thành công.', 'success');
    } catch (err) {
      onStep({ id: 'deps', label: 'Kiểm tra & cài đặt Core dependencies', status: 'error' });
      throw err;
    }
  } else {
    onLog('Core dependencies đã sẵn sàng.', 'success');
  }
  onStep({ id: 'deps', label: 'Kiểm tra & cài đặt Core dependencies', status: 'done' });

  // STEP 2: Root package.json, .gitignore, optional docker-compose.yml
  onStep({ id: 'root-files', label: 'Khởi tạo package.json, .gitignore & Docker', status: 'running' });
  const projectPkgPath = path.join(projectRoot, 'package.json');
  if (!fs.existsSync(projectPkgPath) || overwriteExisting) {
    const pkg = {
      name: dockerSlug,
      version: '1.0.0',
      private: true,
      description: `${projectName} built with Treecraft CMS`,
      scripts: {
        dev: 'node core/bin/treecraft.js dev',
        start: 'node core/bin/treecraft.js start',
        'add:component': 'node core/bin/treecraft.js add:component',
        'sync:export': 'node core/bin/treecraft.js sync:export',
        'sync:import': 'node core/bin/treecraft.js sync:import',
        backup: 'node core/bin/treecraft.js backup',
        restore: 'node core/bin/treecraft.js restore',
        'tree:compare': 'node core/bin/treecraft.js tree:compare',
        ...(withDocker
          ? {
              'docker:up': 'docker compose up -d',
              'docker:down': 'docker compose down',
            }
          : {}),
      },
    };
    fs.writeFileSync(projectPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    onLog('Đã tạo package.json', 'success');
  } else {
    onLog('Giữ nguyên package.json hiện có.', 'info');
  }

  if (withDocker) {
    const composePath = path.join(projectRoot, 'docker-compose.yml');
    if (!fs.existsSync(composePath) || overwriteExisting) {
      fs.writeFileSync(composePath, buildDockerComposeContent(dockerSlug), 'utf8');
      onLog('Đã tạo docker-compose.yml độc lập (MongoDB 8.0 rs0 + MinIO).', 'success');
    }
  }

  const gitignorePath = path.join(projectRoot, '.gitignore');
  if (!fs.existsSync(gitignorePath)) {
    const gitignoreContent = [
      'node_modules/',
      'site/.env*',
      '!site/.env.example',
      'site/uploads/',
      'site/backups/',
      'site/logs/',
      '.DS_Store',
      'Thumbs.db',
      '',
    ].join('\n');
    fs.writeFileSync(gitignorePath, gitignoreContent, 'utf8');
    onLog('Đã tạo .gitignore', 'success');
  }
  onStep({ id: 'root-files', label: 'Khởi tạo package.json, .gitignore & Docker', status: 'done' });

  // STEP 3: Create site/ structure, site.config.js, .env.development & .env.example
  onStep({ id: 'site-config', label: 'Sinh cấu hình site.config.js & biến môi trường .env', status: 'running' });
  fs.mkdirSync(siteDir, { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'views'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'public'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'serialization'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'backups'), { recursive: true });

  const safeProjectName = projectName.replace(/'/g, "\\'");
  const siteConfigPath = path.join(siteDir, 'site.config.js');
  if (!fs.existsSync(siteConfigPath) || overwriteExisting) {
    const configContent = `module.exports = {
  name: '${safeProjectName}',
  slug: '${projectSlug}',
  title: '${safeProjectName}',
  description: 'Built with Treecraft CMS',
  domain: '${dockerSlug}.localhost',
  port: ${port},
  dbPrefix: '${dbPrefix}',
  dbName: '${dbName}',
  admin: {
    path: '/admin',
  },
};
`;
    fs.writeFileSync(siteConfigPath, configContent, 'utf8');
    onLog('Đã tạo site/site.config.js', 'success');
  } else {
    onLog('Giữ nguyên site/site.config.js hiện có (bỏ qua ghi đè).', 'warn');
  }

  const sessionSecret = crypto.randomBytes(32).toString('hex');
  const envDevPath = path.join(siteDir, '.env.development');
  if (!fs.existsSync(envDevPath) || overwriteExisting) {
    const s3Lines =
      storageProvider === 's3'
        ? [
            `S3_ENDPOINT=${storageConfig.s3Endpoint || 'http://127.0.0.1:9000'}`,
            `S3_REGION=${storageConfig.s3Region || 'us-east-1'}`,
            `S3_BUCKET=${storageConfig.s3Bucket || `${dockerSlug}-media`}`,
            `S3_ACCESS_KEY=${storageConfig.s3AccessKey || 'treecraft'}`,
            `S3_SECRET_KEY=${storageConfig.s3SecretKey || 'treecraft123'}`,
            'S3_FORCE_PATH_STYLE=true',
          ]
        : [
            '# S3_ENDPOINT=http://127.0.0.1:9000',
            '# S3_REGION=us-east-1',
            `# S3_BUCKET=${dockerSlug}-media`,
            '# S3_ACCESS_KEY=treecraft',
            '# S3_SECRET_KEY=treecraft123',
            '# S3_FORCE_PATH_STYLE=true',
          ];

    const cloudLines =
      storageProvider === 'cloudinary'
        ? [
            `CLOUDINARY_CLOUD_NAME=${storageConfig.cloudinaryCloudName || ''}`,
            `CLOUDINARY_API_KEY=${storageConfig.cloudinaryApiKey || ''}`,
            `CLOUDINARY_API_SECRET=${storageConfig.cloudinaryApiSecret || ''}`,
          ]
        : [
            '# CLOUDINARY_CLOUD_NAME=',
            '# CLOUDINARY_API_KEY=',
            '# CLOUDINARY_API_SECRET=',
          ];

    const envDevContent = [
      'APP_ENV=development',
      'NODE_ENV=development',
      `PORT=${port}`,
      `MONGO_URI=${fullMongoUri}`,
      `MONGO_DB_NAME=${dbName}`,
      `SESSION_SECRET=${sessionSecret}`,
      '',
      '# Media Storage: auto | local | s3 | cloudinary',
      `STORAGE_PROVIDER=${storageProvider}`,
      ...s3Lines,
      '',
      '# Cloudinary Cloud (optional)',
      ...cloudLines,
      '',
      '# Optional Transactional Email (Forgot Password & Lead Notifications)',
      '# RESEND_API_KEY=',
      '# BREVO_API_KEY=',
      '# MAIL_FROM=no-reply@example.com',
      '',
    ].join('\n');
    fs.writeFileSync(envDevPath, envDevContent, 'utf8');
    onLog(`Đã tạo site/.env.development (STORAGE_PROVIDER=${storageProvider})`, 'success');
  } else {
    onLog('Giữ nguyên site/.env.development hiện có (bỏ qua ghi đè).', 'warn');
  }

  const envExamplePath = path.join(siteDir, '.env.example');
  if (!fs.existsSync(envExamplePath) || overwriteExisting) {
    const envExampleContent = [
      'APP_ENV=development',
      'NODE_ENV=development',
      `PORT=${port}`,
      `MONGO_URI=mongodb://127.0.0.1:27017/${dbName}`,
      `MONGO_DB_NAME=${dbName}`,
      'SESSION_SECRET=change_me_in_production',
      '',
      '# Media Storage: auto | local | s3 | cloudinary',
      'STORAGE_PROVIDER=auto',
      '# S3_ENDPOINT=http://127.0.0.1:9000',
      '# S3_REGION=us-east-1',
      `# S3_BUCKET=${dockerSlug}-media`,
      '# S3_ACCESS_KEY=treecraft',
      '# S3_SECRET_KEY=treecraft123',
      '# S3_FORCE_PATH_STYLE=true',
      '',
      '# Cloudinary Cloud (optional)',
      '# CLOUDINARY_CLOUD_NAME=',
      '# CLOUDINARY_API_KEY=',
      '# CLOUDINARY_API_SECRET=',
      '',
      '# Transactional Email (optional)',
      '# RESEND_API_KEY=',
      '# BREVO_API_KEY=',
      '# MAIL_FROM=no-reply@example.com',
      '',
    ].join('\n');
    fs.writeFileSync(envExamplePath, envExampleContent, 'utf8');
    onLog('Đã tạo site/.env.example', 'success');
  }
  onStep({ id: 'site-config', label: 'Sinh cấu hình site.config.js & biến môi trường .env', status: 'done' });

  // STEP 4: Copy Starter Corporate files
  onStep({ id: 'starter', label: 'Sao chép giao diện Starter & YAML Serialization', status: 'running' });
  const starterCorporate = path.join(coreDir, 'starter', 'corporate');
  if (fs.existsSync(starterCorporate)) {
    copyDirRecursive(path.join(starterCorporate, 'views'), path.join(siteDir, 'views'));
    copyDirRecursive(path.join(starterCorporate, 'public'), path.join(siteDir, 'public'));
    copyDirRecursive(path.join(starterCorporate, 'serialization'), path.join(siteDir, 'serialization'));
    onLog('Đã sao chép Starter Corporate views, public assets và serialization YAML.', 'success');
  } else {
    onLog('Không tìm thấy thư mục starter/corporate — bỏ qua bước copy mẫu.', 'warn');
  }
  onStep({ id: 'starter', label: 'Sao chép giao diện Starter & YAML Serialization', status: 'done' });

  // STEP 5 & 6: Seed Database & Sync Starter YAML
  let seedAndSyncOk = true;
  let seedWarning = '';

  if (skipSeed) {
    onStep({ id: 'seed', label: 'Khởi tạo dữ liệu hệ thống & tài khoản Admin', status: 'skipped' });
    onStep({ id: 'sync', label: 'Đồng bộ Template, Layout & Content từ YAML', status: 'skipped' });
  } else {
    onStep({ id: 'seed', label: 'Khởi tạo dữ liệu hệ thống & tài khoản Admin', status: 'running' });
    const seedEnv = {
      ...process.env,
      APP_ENV: 'development',
      NODE_ENV: 'development',
      MONGO_URI: fullMongoUri,
      MONGO_DB_NAME: dbName,
      TREECRAFT_SITE_DIR: siteDir,
      SEED_SYSTEM_ONLY: 'true',
      ...(adminUser ? { SEED_ADMIN_USERNAME: adminUser } : {}),
      ...(adminPass ? { SEED_ADMIN_PASSWORD: adminPass } : {}),
    };

    try {
      const seedScript = path.join(coreDir, 'src', 'scripts', 'seed-initial-data.js');
      onLog(`Đang kết nối MongoDB [${fullMongoUri}] để khởi tạo hệ thống...`, 'info');
      await runCommandAsync('node', [seedScript], { cwd: projectRoot, env: seedEnv }, onLog);
      onStep({ id: 'seed', label: 'Khởi tạo dữ liệu hệ thống & tài khoản Admin', status: 'done' });

      onStep({ id: 'sync', label: 'Đồng bộ Template, Layout & Content từ YAML', status: 'running' });
      const syncScript = path.join(coreDir, 'src', 'scripts', 'sync-starter-serialization.js');
      if (fs.existsSync(syncScript)) {
        await runCommandAsync('node', [syncScript], { cwd: projectRoot, env: seedEnv }, onLog);
        onLog('Đồng bộ Starter YAML hoàn tất.', 'success');
      }
      onStep({ id: 'sync', label: 'Đồng bộ Template, Layout & Content từ YAML', status: 'done' });
    } catch (err) {
      seedAndSyncOk = false;
      seedWarning = err.message || 'Không thể kết nối MongoDB để seed dữ liệu.';
      onLog(`Cảnh báo Seed/Sync DB chưa hoàn tất: ${seedWarning}`, 'error');
      onLog('Các file dự án đã được tạo đủ. Hãy bật MongoDB rồi chạy: npm run sync:import', 'warn');
      onStep({ id: 'seed', label: 'Khởi tạo dữ liệu hệ thống & tài khoản Admin', status: 'warn' });
      onStep({ id: 'sync', label: 'Đồng bộ Template, Layout & Content từ YAML', status: 'warn' });
    }
  }

  return {
    success: true,
    seedAndSyncOk,
    seedWarning,
    projectName,
    projectSlug,
    dbName,
    port,
    adminUser,
    adminPass: adminPass || 'admin123',
    adminUrl: `http://localhost:${port}/admin`,
    publicUrl: `http://localhost:${port}/`,
    siteDir,
  };
}

module.exports = {
  slugifyForDb,
  copyDirRecursive,
  testMongoConnection,
  checkPortAvailable,
  executeProjectInit,
};
