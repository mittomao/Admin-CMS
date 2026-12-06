'use strict';

/**
 * Strict CMS Helper Compliance Checker (Exit code 1 on violations)
 * Enforces that all Site EJS components/partials use canonical cmsUtils.js helpers
 * instead of raw `fields.xxx` access, and never omit `await` on async helpers.
 *
 * Usage:
 *   npm run check:cms-helpers
 *   node core/src/scripts/check-cms-helpers.js [customViewsDir]
 */

const fs = require('fs');
const path = require('path');
const sitePaths = require('../config/sitePaths');

function collectEjsFiles(dir) {
  const results = [];
  if (!dir || !fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectEjsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ejs')) {
      results.push(full);
    }
  }
  return results;
}

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const violations = [];

  // Rule 1: Direct raw access to `fields.xxx` or `fields[...]` inside EJS expressions
  const rawFieldsRegex = /\bfields\s*(?:\.[A-Za-z_$][\w$]*|\[)/;

  // Rule 2: Missing `await` before async helpers: GetRichText(, GetMultipleList(, GetMultilist(, richText(
  const asyncHelperRegex = /\b(GetRichText|GetMultipleList|GetMultilist|GetMutipleList|richText)\s*\(/g;

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    if (line.includes('cms-helper-ignore')) return;

    // Only inspect lines containing EJS tags or inside scriptlets (skip plain HTML docs/code blocks if escaped)
    const hasEjs = line.includes('<%');
    const trimmed = line.trim();
    if (!hasEjs && (trimmed.startsWith('<!--') || trimmed.startsWith('//'))) return;

    // Check Rule 1: direct `fields.xxx` / `fields[...]`
    if (rawFieldsRegex.test(line)) {
      violations.push({
        file: filePath,
        line: lineNum,
        rule: 'NO_RAW_FIELDS_ACCESS',
        message: 'Không truy cập trực tiếp `fields.xxx` — hãy dùng hàm chuẩn trong cmsUtils.js (GetString, GetInt, GetBool, GetImage, GetJson, GetRepeater, await GetRichText, await GetMultipleList).',
        snippet: trimmed.slice(0, 110),
      });
    }

    // Check Rule 2: async helpers missing `await`
    let match;
    asyncHelperRegex.lastIndex = 0;
    while ((match = asyncHelperRegex.exec(line)) !== null) {
      const fnName = match[1];
      const before = line.slice(0, match.index);
      // Skip typeof checks like `typeof GetRichText === 'function'` or HTML prose outside <% %>
      if (/\btypeof\s+$/.test(before)) continue;
      if (!hasEjs && !trimmed.startsWith('const ') && !trimmed.startsWith('let ') && !trimmed.startsWith('resolved')) continue;
      if (!/\bawait\s+$/.test(before)) {
        violations.push({
          file: filePath,
          line: lineNum,
          rule: 'MISSING_AWAIT_ASYNC_HELPER',
          message: `Hàm bất đồng bộ \`${fnName}()\` thiếu \`await\` phía trước (sẽ gây lỗi hiển thị [object Promise]).`,
          snippet: trimmed.slice(0, 110),
        });
      }
    }
  });

  return violations;
}

function main() {
  const customArg = process.argv[2];
  const targetDirs = [];

  if (customArg) {
    targetDirs.push(path.resolve(process.cwd(), customArg));
  } else {
    targetDirs.push(sitePaths.VIEWS_DIR);
    const starterViews = path.join(sitePaths.CORE_DIR, 'starter', 'corporate', 'views');
    if (fs.existsSync(starterViews) && !targetDirs.includes(starterViews)) {
      targetDirs.push(starterViews);
    }
  }

  const allFiles = Array.from(new Set(targetDirs.flatMap((d) => collectEjsFiles(d))));
  const allViolations = [];

  for (const f of allFiles) {
    allViolations.push(...scanFile(f));
  }

  if (allViolations.length > 0) {
    console.error(`\n❌ [check:cms-helpers] Phát hiện ${allViolations.length} vi phạm quy chuẩn cmsUtils.js:\n`);
    for (const v of allViolations) {
      const rel = path.relative(process.cwd(), v.file);
      console.error(`  [${v.rule}] ${rel}:${v.line}`);
      console.error(`    → ${v.message}`);
      console.error(`    Code: ${v.snippet}\n`);
    }
    console.error('Vui lòng chuyển sang sử dụng các hàm trong core/src/utils/cmsUtils.js (xem /admin/guide/fields-setup để copy mẫu chuẩn).\n');
    process.exit(1);
  }

  console.log(`✅ [check:cms-helpers] PASS: Đã kiểm tra ${allFiles.length} file EJS — 100% tuân thủ cmsUtils.js (0 vi phạm).`);
}

if (require.main === module) {
  main();
}

module.exports = { scanFile, collectEjsFiles };
