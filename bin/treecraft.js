#!/usr/bin/env node
'use strict';

/**
 * Treecraft CMS - Unified CLI Entry Point (DEC-056 / Phase S)
 * Designed for 100% native Node.js execution with zero top-level external dependencies.
 * Powers the single-step "submodule -> init -> dev" workflow.
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');
const crypto = require('crypto');
const readline = require('readline');

// Core Directory is the directory containing bin/
const CORE_DIR = path.resolve(__dirname, '..');

// Helper for colored console output without dependencies
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
};

function logInfo(msg) {
  console.log(`${colors.cyan}[treecraft]${colors.reset} ${msg}`);
}
function logSuccess(msg) {
  console.log(`${colors.green}✔ ${msg}${colors.reset}`);
}
function logWarn(msg) {
  console.log(`${colors.yellow}⚠ ${msg}${colors.reset}`);
}
function logError(msg) {
  console.error(`${colors.red}✖ ${msg}${colors.reset}`);
}

function parseCliArgs(args) {
  const parsed = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const eqIdx = a.indexOf('=');
      if (eqIdx !== -1) {
        const key = a.slice(2, eqIdx);
        parsed[key] = a.slice(eqIdx + 1);
      } else {
        const key = a.slice(2);
        if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
          parsed[key] = args[i + 1];
          i++;
        } else {
          parsed[key] = true;
        }
      }
    } else if (a.startsWith('-')) {
      const key = a.slice(1);
      parsed[key] = true;
    } else {
      parsed._.push(a);
    }
  }
  return parsed;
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

function slugify(text) {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
}

function slugifyForDb(text) {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/__+/g, '_')
    .replace(/^_+|_+$/g, '') || 'site';
}

function askQuestion(rl, query, defaultValue) {
  return new Promise((resolve) => {
    const promptText = defaultValue ? `${query} [${defaultValue}]: ` : `${query}: `;
    rl.question(promptText, (answer) => {
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

/**
 * Command: init
 * One-step initialization for fresh projects
 */
async function runInit(cliArgs) {
  console.log(`\n${colors.bold}${colors.cyan}===================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.green}   Treecraft CMS — Project Initializer (Phase S)    ${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}===================================================${colors.reset}\n`);

  const projectRoot = process.cwd();
  const folderName = path.basename(projectRoot);
  const defaultProjectName = (folderName === 'core' || folderName === 'Admin CMS') ? 'Corporate Site' : folderName;

  const isNonInteractive = cliArgs.yes || cliArgs.y || false;

  let projectName = cliArgs.name || null;
  let projectSlug = cliArgs.slug || null;
  let port = cliArgs.port ? parseInt(cliArgs.port, 10) : null;
  let mongoUri = cliArgs['mongo-uri'] || null;

  if (!isNonInteractive) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    try {
      if (!projectName) {
        projectName = await askQuestion(rl, `${colors.cyan}?${colors.reset} Project Name`, defaultProjectName);
      }

      const suggestedSlug = slugifyForDb(projectName);
      if (!projectSlug) {
        projectSlug = await askQuestion(rl, `${colors.cyan}?${colors.reset} Project Slug (used for DB & domain)`, suggestedSlug);
      }
      projectSlug = slugifyForDb(projectSlug);

      if (!port) {
        const portStr = await askQuestion(rl, `${colors.cyan}?${colors.reset} Server Port`, '4000');
        port = parseInt(portStr, 10) || 4000;
      }

      if (!mongoUri) {
        mongoUri = await askQuestion(rl, `${colors.cyan}?${colors.reset} MongoDB URI`, 'mongodb://127.0.0.1:27017');
      }
    } finally {
      rl.close();
    }
  } else {
    if (!projectName) projectName = defaultProjectName;
    if (!projectSlug) projectSlug = slugifyForDb(projectName);
    if (!port) port = 4000;
    if (!mongoUri) mongoUri = 'mongodb://127.0.0.1:27017';
  }

  projectSlug = slugifyForDb(projectSlug);
  const dbPrefix = cliArgs['db-prefix'] || 'treecraft_';
  const dbName = cliArgs['db-name'] || `${dbPrefix}${projectSlug}`;
  const fullMongoUri = `${mongoUri.replace(/\/+$/, '')}/${dbName}`;
  const adminUser = cliArgs['admin-user'] || 'admin';
  const adminPass = cliArgs['admin-pass'] || (isNonInteractive ? 'Admin@123456' : null);

  logInfo(`Initializing new project in: ${colors.bold}${projectRoot}${colors.reset}`);
  logInfo(`Project Name: ${colors.bold}${projectName}${colors.reset} (slug: ${projectSlug})`);
  logInfo(`Database: ${colors.bold}${dbName}${colors.reset}`);

  // 1. Check and install core dependencies if missing
  const coreNodeModules = path.join(CORE_DIR, 'node_modules');
  if (!fs.existsSync(coreNodeModules)) {
    logInfo('Installing Core dependencies (this happens only once)...');
    try {
      execSync('npm install --prefix core', { cwd: projectRoot, stdio: 'inherit' });
      logSuccess('Core dependencies installed successfully.');
    } catch (e) {
      logWarn('Fallback: running npm install inside core directory...');
      execSync('npm install', { cwd: CORE_DIR, stdio: 'inherit' });
    }
  }

  // 2. Generate project root package.json if not present
  const withDocker = Boolean(cliArgs['with-docker']);
  const dockerSlug = projectSlug.replace(/_/g, '-');
  const projectPkgPath = path.join(projectRoot, 'package.json');
  if (!fs.existsSync(projectPkgPath)) {
    logInfo('Generating root package.json with Treecraft CLI wrappers...');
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
    logSuccess('Created package.json');
  }

  // 2b. Optional isolated docker-compose.yml when --with-docker flag is passed
  if (withDocker) {
    const composePath = path.join(projectRoot, 'docker-compose.yml');
    if (!fs.existsSync(composePath)) {
      const composeContent = `services:
  mongo:
    image: mongo:8.0
    container_name: treecraft-${dockerSlug}-mongo
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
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
      fs.writeFileSync(composePath, composeContent, 'utf8');
      logSuccess('Created isolated docker-compose.yml (MongoDB + MinIO)');
    }
  }

  // 3. Generate .gitignore if not present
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
    logSuccess('Created .gitignore');
  }

  // 4. Create site directory structure
  const siteDir = path.join(projectRoot, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'views'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'public'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'serialization'), { recursive: true });
  fs.mkdirSync(path.join(siteDir, 'backups'), { recursive: true });

  // 5. Create site/site.config.js
  const siteConfigPath = path.join(siteDir, 'site.config.js');
  if (!fs.existsSync(siteConfigPath)) {
    const configContent = `module.exports = {
  name: '${projectName || 'Corporate Site'}',
  slug: '${projectSlug}',
  title: '${projectName || 'Corporate Site'}',
  description: 'Built with Treecraft CMS',
  domain: '${projectSlug}.local',
  port: ${port},
  dbPrefix: '${dbPrefix}',
  dbName: '${dbName}',
  admin: {
    path: '/admin',
  },
};
`;
    fs.writeFileSync(siteConfigPath, configContent, 'utf8');
    logSuccess('Created site/site.config.js');
  }

  // 6. Create site/.env.development and site/.env.example
  const sessionSecret = crypto.randomBytes(32).toString('hex');
  const envDevPath = path.join(siteDir, '.env.development');
  if (!fs.existsSync(envDevPath)) {
    const envDevContent = [
      'APP_ENV=development',
      'NODE_ENV=development',
      `PORT=${port}`,
      `MONGO_URI=${fullMongoUri}`,
      `MONGO_DB_NAME=${dbName}`,
      `SESSION_SECRET=${sessionSecret}`,
      '',
      '# Media Storage: auto | local | s3 | cloudinary',
      'STORAGE_PROVIDER=local',
      '# Docker MinIO / Cloudflare R2 / AWS S3 (uncomment to use S3/MinIO)',
      '# S3_ENDPOINT=http://127.0.0.1:9000',
      '# S3_REGION=us-east-1',
      '# S3_BUCKET=treecraft-media',
      '# S3_ACCESS_KEY=treecraft',
      '# S3_SECRET_KEY=treecraft123',
      '# S3_FORCE_PATH_STYLE=true',
      '',
      '# Optional Transactional Email (Forgot Password & Lead Notifications)',
      '# RESEND_API_KEY=',
      '# BREVO_API_KEY=',
      '# MAIL_FROM=no-reply@example.com',
      '',
    ].join('\n');
    fs.writeFileSync(envDevPath, envDevContent, 'utf8');
    logSuccess('Created site/.env.development');
  }

  const envExamplePath = path.join(siteDir, '.env.example');
  if (!fs.existsSync(envExamplePath)) {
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
      '# Docker MinIO / Cloudflare R2 / AWS S3',
      '# S3_ENDPOINT=http://127.0.0.1:9000',
      '# S3_REGION=us-east-1',
      '# S3_BUCKET=treecraft-media',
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
    logSuccess('Created site/.env.example');
  }

  // 7. Copy Starter assets, views, and serialization
  const starterCorporate = path.join(CORE_DIR, 'starter', 'corporate');
  if (fs.existsSync(starterCorporate)) {
    logInfo('Copying Corporate starter views and public assets...');
    copyDirRecursive(path.join(starterCorporate, 'views'), path.join(siteDir, 'views'));
    copyDirRecursive(path.join(starterCorporate, 'public'), path.join(siteDir, 'public'));
    copyDirRecursive(path.join(starterCorporate, 'serialization'), path.join(siteDir, 'serialization'));
    logSuccess('Starter files copied successfully.');
  }

  // 8. Seed Database (System Seed + Serialization Sync)
  let seedAndSyncOk = true;
  logInfo(`Connecting to database [${fullMongoUri}] to seed initial data...`);
  try {
    const seedScript = path.join(CORE_DIR, 'src', 'scripts', 'seed-initial-data.js');
    execSync(`node "${seedScript}"`, {
      cwd: projectRoot,
      env: {
        ...process.env,
        APP_ENV: 'development',
        NODE_ENV: 'development',
        MONGO_URI: fullMongoUri,
        MONGO_DB_NAME: dbName,
        TREECRAFT_SITE_DIR: siteDir,
        SEED_SYSTEM_ONLY: 'true',
        ...(adminUser ? { SEED_ADMIN_USERNAME: adminUser } : {}),
        ...(adminPass ? { SEED_ADMIN_PASSWORD: adminPass } : {}),
      },
      stdio: 'inherit',
    });
    logSuccess('System seed and initial data completed.');

    // Sync Starter YAML into items_master
    logInfo('Syncing starter templates, layout, and content from YAML...');
    const syncScript = path.join(CORE_DIR, 'src', 'scripts', 'sync-starter-serialization.js');
    if (fs.existsSync(syncScript)) {
      execSync(`node "${syncScript}"`, {
        cwd: projectRoot,
        env: {
          ...process.env,
          APP_ENV: 'development',
          NODE_ENV: 'development',
          MONGO_URI: fullMongoUri,
          MONGO_DB_NAME: dbName,
          TREECRAFT_SITE_DIR: siteDir,
          SEED_SYSTEM_ONLY: 'true',
        },
        stdio: 'inherit',
      });
      logSuccess('Starter YAML synchronization completed.');
    }
  } catch (err) {
    seedAndSyncOk = false;
    logError(`Database seed/sync failed: ${err.message}`);
    logWarn('Please ensure MongoDB is running, then run: npm run sync:import');
  }

  if (seedAndSyncOk) {
    console.log(`\n${colors.bold}${colors.green}===================================================${colors.reset}`);
    console.log(`${colors.bold}${colors.green}  🎉 Treecraft project initialized successfully!   ${colors.reset}`);
    console.log(`${colors.bold}${colors.green}===================================================${colors.reset}\n`);
  } else {
    console.log(`\n${colors.bold}${colors.yellow}===================================================${colors.reset}`);
    console.log(`${colors.bold}${colors.yellow}  ⚠ Project files created, but DB seed incomplete  ${colors.reset}`);
    console.log(`${colors.bold}${colors.yellow}===================================================${colors.reset}\n`);
  }
  console.log(`Admin Portal:  ${colors.cyan}http://localhost:${port}/admin${colors.reset}`);
  console.log(`Public Site:   ${colors.cyan}http://localhost:${port}/${colors.reset}`);
  console.log(`Admin User:    ${colors.bold}${adminUser}${colors.reset}`);
  console.log(`Admin Pass:    ${colors.bold}${adminPass || 'admin123'}${colors.reset}\n`);
  console.log(`${colors.yellow}To start your development server:${colors.reset}`);
  console.log(`  ${colors.bold}npm run dev${colors.reset}\n`);
}

/**
 * Command: dev
 */
function runDev(cliArgs) {
  const siteDir = cliArgs.site ? path.resolve(process.cwd(), cliArgs.site) : null;
  const envVars = {
    ...process.env,
    NODE_ENV: 'development',
    APP_ENV: 'development',
  };
  if (siteDir) envVars.TREECRAFT_SITE_DIR = siteDir;

  const serverScript = path.join(CORE_DIR, 'src', 'server.js');
  logInfo(`Starting Treecraft development server...`);
  spawn('node', [serverScript], {
    cwd: process.cwd(),
    env: envVars,
    stdio: 'inherit',
  });
}

/**
 * Command: start
 */
function runStart(cliArgs) {
  const siteDir = cliArgs.site ? path.resolve(process.cwd(), cliArgs.site) : null;
  const envVars = {
    ...process.env,
    NODE_ENV: 'production',
    APP_ENV: 'production',
  };
  if (siteDir) envVars.TREECRAFT_SITE_DIR = siteDir;

  const serverScript = path.join(CORE_DIR, 'src', 'server.js');
  logInfo(`Starting Treecraft production server...`);
  spawn('node', [serverScript], {
    cwd: process.cwd(),
    env: envVars,
    stdio: 'inherit',
  });
}

// Main CLI router
async function main() {
  const args = process.argv.slice(2);
  const parsed = parseCliArgs(args);
  const command = parsed._[0] || 'help';

  switch (command) {
    case 'init':
      await runInit(parsed);
      break;

    case 'dev':
      runDev(parsed);
      break;

    case 'start':
      runStart(parsed);
      break;

    case 'add:component': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'add-component-cli.js');
      const childArgs = args.slice(1);
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'sync:export': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'serialize-section-cli.js');
      const extraArgs = args.slice(1);
      const childArgs = extraArgs.length > 0 ? ['reserialize', ...extraArgs] : ['reserialize', 'all'];
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'sync:import': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'serialize-section-cli.js');
      const extraArgs = args.slice(1);
      const childArgs = extraArgs.length > 0 ? ['sync', ...extraArgs] : ['sync', 'all'];
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'backup': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'backup-cli.js');
      const subArgs = args.slice(1);
      const childArgs = subArgs.length > 0 && !subArgs[0].startsWith('-') ? subArgs : ['create', ...subArgs];
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'restore': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'backup-cli.js');
      const childArgs = ['restore', ...args.slice(1)];
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'tree:snapshot': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'tree-snapshot.js');
      const childArgs = args.slice(1);
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'tree:compare': {
      const script = path.join(CORE_DIR, 'src', 'scripts', 'tree-compare.js');
      const childArgs = args.slice(1);
      spawn('node', [script, ...childArgs], { cwd: process.cwd(), stdio: 'inherit' });
      break;
    }

    case 'help':
    default:
      console.log(`
${colors.bold}${colors.cyan}Treecraft CMS CLI${colors.reset}

Usage:
  node core/bin/treecraft.js <command> [options]

Commands:
  ${colors.green}init${colors.reset}             Initialize a new site in the current directory
  ${colors.green}dev${colors.reset}              Start development server
  ${colors.green}start${colors.reset}            Start production server
  ${colors.green}add:component${colors.reset}    Scaffold Component Template + Rendering + EJS view in 1 step
  ${colors.green}sync:export${colors.reset}      Reserialize DB sections to YAML files
  ${colors.green}sync:import${colors.reset}      Sync YAML sections into MongoDB
  ${colors.green}backup${colors.reset}           Create or manage database backups
  ${colors.green}restore${colors.reset}          Restore database from a backup
  ${colors.green}tree:snapshot${colors.reset}    Export content tree snapshot manifest
  ${colors.green}tree:compare${colors.reset}     Compare two content trees for 100% parity
  ${colors.green}help${colors.reset}             Show this help message

Options for init:
  --name <name>         Project name (e.g. "Corporate Portal")
  --slug <slug>         Project slug (e.g. "corporate")
  --mongo-uri <uri>     MongoDB URI base (default: mongodb://127.0.0.1:27017)
  --port <port>         Server port (default: 4000)
  --with-docker         Generate isolated docker-compose.yml (MongoDB + MinIO)
  --yes, -y             Run non-interactively with defaults
`);
      break;
  }
}

main().catch((err) => {
  logError(`Fatal CLI error: ${err.message}`);
  process.exit(1);
});
