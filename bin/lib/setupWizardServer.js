'use strict';

/**
 * Treecraft Web Setup Wizard Server (0 external dependencies, native node:http)
 * - Strictly bound to 127.0.0.1 (local loopback only)
 * - Protected by a 32-byte cryptographically random One-Time Setup Token
 * - Streams real-time installation progress via NDJSON
 * - Supports seamless handoff to Treecraft dev server via POST /api/launch
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');
const {
  slugifyForDb,
  testMongoConnection,
  checkPortAvailable,
  executeProjectInit,
} = require('./initEngine');
const { renderSetupWizardHtml } = require('./setupWizardHtml');

function findFreePort(startPort = 4173, maxTries = 25) {
  return new Promise((resolve, reject) => {
    let candidate = startPort;
    const tryNext = () => {
      if (candidate >= startPort + maxTries) {
        return reject(new Error(`Không tìm được cổng trống từ ${startPort} đến ${startPort + maxTries - 1}`));
      }
      const srv = net.createServer();
      srv.unref();
      srv.once('error', () => {
        candidate += 1;
        tryNext();
      });
      srv.once('listening', () => {
        const port = srv.address().port;
        srv.close(() => resolve(port));
      });
      srv.listen(candidate, '127.0.0.1');
    };
    tryNext();
  });
}

function openBrowser(url) {
  try {
    let cmd;
    let args;
    if (process.platform === 'darwin') {
      cmd = 'open';
      args = [url];
    } else if (process.platform === 'win32') {
      cmd = 'cmd';
      args = ['/c', 'start', '', url];
    } else {
      cmd = 'xdg-open';
      args = [url];
    }
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        return reject(new Error('Request payload quá lớn.'));
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Dữ liệu JSON không hợp lệ.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/**
 * Create Setup Wizard HTTP Server (testable programmatically without auto-opening browser)
 */
async function createSetupWizardServer(options = {}) {
  const projectRoot = options.projectRoot || process.cwd();
  const coreDir = options.coreDir || path.resolve(__dirname, '../..');
  const cliArgs = options.cliArgs || {};
  const preferredPort = parseInt(options.wizardPort || cliArgs['wizard-port'], 10) || 4173;
  const token = crypto.randomBytes(32).toString('hex');

  const folderName = path.basename(projectRoot);
  const defaultProjectName =
    cliArgs.name ||
    (folderName === 'core' || folderName === 'Admin-CMS' || folderName === 'Admin CMS'
      ? 'Corporate Site'
      : folderName);
  const defaultSlug = slugifyForDb(cliArgs.slug || defaultProjectName);
  const defaultPort = parseInt(cliArgs.port, 10) || 4000;
  const defaultMongoUri = cliArgs['mongo-uri'] || 'mongodb://127.0.0.1:27017';
  const alreadyInitialized = fs.existsSync(path.join(projectRoot, 'site', 'site.config.js'));

  let isInstalling = false;
  let lastInstallResult = null;

  const isValidToken = (candidate) => {
    if (!candidate || typeof candidate !== 'string') return false;
    const a = Buffer.from(candidate);
    const b = Buffer.from(token);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;

    // 1. GET / -> Render Web Setup Wizard HTML (requires ?token=...)
    if (req.method === 'GET' && pathname === '/') {
      const qToken = parsedUrl.searchParams.get('token') || '';
      if (!isValidToken(qToken)) {
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(
          '<!DOCTYPE html><html><body style="font-family:system-ui;padding:40px;color:#0f172a;"><h2>403 — Token cài đặt không hợp lệ</h2><p>Vui lòng mở đúng đường dẫn kèm <code>?token=...</code> được in trên terminal.</p></body></html>'
        );
      }

      const html = renderSetupWizardHtml({
        token,
        projectRoot,
        defaultProjectName,
        defaultSlug,
        defaultPort,
        defaultMongoUri,
        alreadyInitialized,
      });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
      });
      return res.end(html);
    }

    // All /api/* endpoints require valid X-Setup-Token header
    if (pathname.startsWith('/api/')) {
      const headerToken = req.headers['x-setup-token'] || '';
      if (!isValidToken(headerToken)) {
        return sendJson(res, 403, { success: false, message: 'Forbidden: X-Setup-Token không hợp lệ.' });
      }
    }

    // 2. POST /api/test-db -> Check MongoDB TCP reachability & target server port
    if (req.method === 'POST' && pathname === '/api/test-db') {
      try {
        const body = await readJsonBody(req);
        const [mongo, portCheck] = await Promise.all([
          testMongoConnection(body.mongoUri || defaultMongoUri),
          checkPortAvailable(body.port || defaultPort),
        ]);
        return sendJson(res, 200, { success: true, mongo, port: portCheck });
      } catch (err) {
        return sendJson(res, 400, { success: false, message: err.message });
      }
    }

    // 3. POST /api/install -> Stream NDJSON installation progress
    if (req.method === 'POST' && pathname === '/api/install') {
      if (isInstalling) {
        return sendJson(res, 409, { success: false, message: 'Tiến trình khởi tạo đang chạy, vui lòng đợi.' });
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, 400, { success: false, message: err.message });
      }

      isInstalling = true;
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      const writeEvent = (evt) => {
        try {
          res.write(JSON.stringify(evt) + '\n');
        } catch {
          // Client disconnected
        }
      };

      try {
        const result = await executeProjectInit(
          {
            projectRoot,
            coreDir,
            projectName: body.projectName,
            projectSlug: body.projectSlug,
            port: body.port,
            dbName: body.dbName,
            mongoUri: body.mongoUri,
            withDocker: Boolean(body.withDocker),
            overwriteExisting: Boolean(body.overwriteExisting),
            storageProvider: body.storageProvider || 'local',
            storageConfig: body.storageConfig || {},
            adminUser: body.adminUser || 'admin',
            adminPass: body.adminPass || 'admin123',
            skipSeed: Boolean(options.skipSeed || body.skipSeed),
          },
          {
            onStep: (stepEvt) => writeEvent({ type: 'step', ...stepEvt }),
            onLog: (message, level = 'info') => writeEvent({ type: 'log', message, level }),
          }
        );

        lastInstallResult = result;
        writeEvent({ type: 'done', result });
      } catch (err) {
        writeEvent({ type: 'error', message: err.message || 'Lỗi khởi tạo không xác định.' });
      } finally {
        isInstalling = false;
        res.end();
      }
      return;
    }

    // 4. POST /api/launch -> Gracefully stop wizard & hand off to Treecraft dev server
    if (req.method === 'POST' && pathname === '/api/launch') {
      sendJson(res, 200, {
        success: true,
        message: 'Đang khởi động Treecraft development server...',
        adminUrl: lastInstallResult?.adminUrl || `http://localhost:${defaultPort}/admin`,
      });

      if (typeof options.onLaunchDev === 'function') {
        setTimeout(() => {
          server.close(() => {
            options.onLaunchDev(lastInstallResult);
          });
        }, 150);
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });

  const port = await findFreePort(preferredPort);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  const wizardUrl = `http://127.0.0.1:${port}/?token=${token}`;
  return { server, port, token, wizardUrl };
}

/**
 * Interactive CLI entry point: start wizard, open browser, and hand off to dev server when launched
 */
async function startSetupWizard({ projectRoot, coreDir, cliArgs = {} }) {
  const handleLaunchDev = (result) => {
    const serverScript = path.join(coreDir, 'src', 'server.js');
    const siteDir = result?.siteDir || path.join(projectRoot, 'site');
    console.log('\n\x1b[32m✔ Setup Wizard đã đóng. Đang khởi động Treecraft Development Server...\x1b[0m\n');
    const child = spawn('node', [serverScript], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        APP_ENV: 'development',
        TREECRAFT_SITE_DIR: siteDir,
      },
      stdio: 'inherit',
    });
    child.on('exit', (code) => process.exit(code || 0));
  };

  const { server, wizardUrl } = await createSetupWizardServer({
    projectRoot,
    coreDir,
    cliArgs,
    onLaunchDev: handleLaunchDev,
  });

  console.log('\n\x1b[1m\x1b[36m===================================================\x1b[0m');
  console.log('\x1b[1m\x1b[32m   Treecraft CMS — Web Setup Wizard (Forest UI)    \x1b[0m');
  console.log('\x1b[1m\x1b[36m===================================================\x1b[0m\n');
  console.log('Trình khởi tạo trực quan đang chạy tại:');
  console.log(`  \x1b[1m\x1b[36m${wizardUrl}\x1b[0m\n`);
  console.log('\x1b[33mMẹo:\x1b[0m Nếu bạn đang dùng SSH/headless, nhấn Ctrl+C và chạy lại với cờ \x1b[1m--cli\x1b[0m hoặc \x1b[1m--yes\x1b[0m.\n');

  if (!cliArgs['no-open']) {
    const opened = openBrowser(wizardUrl);
    if (!opened) {
      console.log('Không thể tự mở trình duyệt — hãy copy đường dẫn phía trên dán vào trình duyệt.');
    }
  }

  process.on('SIGINT', () => {
    console.log('\nĐã dừng Treecraft Setup Wizard.');
    server.close(() => process.exit(0));
  });
}

module.exports = {
  createSetupWizardServer,
  startSetupWizard,
};
