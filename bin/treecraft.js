#!/usr/bin/env node
'use strict';

/**
 * Treecraft CMS - Unified CLI Entry Point (DEC-056 / Phase S)
 * Designed for 100% native Node.js execution with zero top-level external dependencies.
 * Powers the single-step "submodule -> init -> dev" workflow.
 */

const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');
const { slugifyForDb, executeProjectInit } = require('./lib/initEngine');
const { startSetupWizard } = require('./lib/setupWizardServer');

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
 * Default: Opens Treecraft Web Setup Wizard in browser (WordPress-style)
 * --cli:   Interactive terminal prompts (for SSH / headless servers)
 * --yes:   Non-interactive mode for CI/CD & automated tests
 */
async function runInit(cliArgs) {
  const projectRoot = process.cwd();
  const isNonInteractive = Boolean(cliArgs.yes || cliArgs.y);
  const useTerminalCli = Boolean(cliArgs.cli);

  if (!isNonInteractive && !useTerminalCli) {
    await startSetupWizard({
      projectRoot,
      coreDir: CORE_DIR,
      cliArgs,
    });
    return;
  }

  console.log(`\n${colors.bold}${colors.cyan}===================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.green}   Treecraft CMS — Project Initializer (CLI)        ${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}===================================================${colors.reset}\n`);

  const folderName = path.basename(projectRoot);
  const defaultProjectName =
    folderName === 'core' || folderName === 'Admin-CMS' || folderName === 'Admin CMS'
      ? 'Corporate Site'
      : folderName;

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

  const result = await executeProjectInit(
    {
      projectRoot,
      coreDir: CORE_DIR,
      projectName,
      projectSlug,
      port,
      mongoUri,
      dbPrefix: cliArgs['db-prefix'] || 'treecraft_',
      dbName: cliArgs['db-name'] || null,
      adminUser: cliArgs['admin-user'] || 'admin',
      adminPass: cliArgs['admin-pass'] || (isNonInteractive ? 'Admin@123456' : null),
      withDocker: Boolean(cliArgs['with-docker']),
      overwriteExisting: Boolean(cliArgs.force),
    },
    {
      onStep: ({ label, status }) => {
        if (status === 'running') logInfo(`${label}...`);
      },
      onLog: (msg, level) => {
        if (level === 'success') logSuccess(msg);
        else if (level === 'warn') logWarn(msg);
        else if (level === 'error') logError(msg);
        else logInfo(msg);
      },
    }
  );

  if (result.seedAndSyncOk) {
    console.log(`\n${colors.bold}${colors.green}===================================================${colors.reset}`);
    console.log(`${colors.bold}${colors.green}  🎉 Treecraft project initialized successfully!   ${colors.reset}`);
    console.log(`${colors.bold}${colors.green}===================================================${colors.reset}\n`);
  } else {
    console.log(`\n${colors.bold}${colors.yellow}===================================================${colors.reset}`);
    console.log(`${colors.bold}${colors.yellow}  ⚠ Project files created, but DB seed incomplete  ${colors.reset}`);
    console.log(`${colors.bold}${colors.yellow}===================================================${colors.reset}\n`);
  }
  console.log(`Admin Portal:  ${colors.cyan}${result.adminUrl}${colors.reset}`);
  console.log(`Public Site:   ${colors.cyan}${result.publicUrl}${colors.reset}`);
  console.log(`Admin User:    ${colors.bold}${result.adminUser}${colors.reset}`);
  console.log(`Admin Pass:    ${colors.bold}${result.adminPass}${colors.reset}\n`);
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
  (default)             Open Treecraft Web Setup Wizard in browser
  --cli                 Use interactive terminal prompts instead of Web UI
  --wizard-port <port>  Port for the Setup Wizard UI (default: 4173)
  --no-open             Do not auto-open browser for Setup Wizard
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
