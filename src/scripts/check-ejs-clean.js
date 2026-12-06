'use strict';

/**
 * Guardrail: Check that EJS files contain NO <style> blocks and NO inline executable <script> blocks.
 * Allowed:
 *  - <script src="..."></script>
 *  - <script type="application/json">...</script>
 *  - <script type="application/ld+json">...</script>
 */
const fs = require('fs');
const path = require('path');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.ejs')) out.push(full);
  }
  return out;
}

const targetDirs = process.argv.slice(2);
const roots = targetDirs.length > 0 ? targetDirs : ['src/views', 'starter/corporate/views'];
const files = roots.flatMap((r) => walk(r));

const violations = [];

for (const file of files) {
  const txt = fs.readFileSync(file, 'utf8');

  const styleMatches = txt.match(/<style[\s>][\s\S]*?<\/style>/gi) || [];
  if (styleMatches.length > 0) {
    violations.push({ file, kind: '<style>', count: styleMatches.length });
  }

  const scriptRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  let inlineCount = 0;
  while ((m = scriptRe.exec(txt)) !== null) {
    const attrs = m[1] || '';
    const body = (m[2] || '').trim();
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (/type\s*=\s*["']application\/(ld\+)?json["']/i.test(attrs)) continue;
    if (!body) continue;
    inlineCount += 1;
  }
  if (inlineCount > 0) {
    violations.push({ file, kind: 'inline <script>', count: inlineCount });
  }
}

if (violations.length === 0) {
  console.log(`✅ [check:ejs-clean] PASS: Đã kiểm tra ${files.length} file EJS — 0 thẻ <style>, 0 inline <script>.`);
  process.exit(0);
}

console.log(`⚠️ [check:ejs-clean] Phát hiện ${violations.length} vi phạm trong ${files.length} file EJS:`);
for (const v of violations) {
  console.log(`  - ${v.kind} (${v.count}x): ${v.file}`);
}
process.exit(1);
