#!/usr/bin/env node
'use strict';

/**
 * Treecraft CMS — 1-Step Component Scaffolder CLI
 * Usage:
 *   npm run add:component -- PricingTable
 *   npm run add:component -- PricingTable --fields "Heading:text,Subtitle:multiline,Banner:image,CtaLink:link"
 *   npm run add:component -- EmptyBlock --empty
 *   npm run add:component -- HeroV2 --section "Hero Config" --no-sync --force
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const env = require('../config/env');
const sitePaths = require('../config/sitePaths');
const branding = require('../config/branding');
const { suggestTemplateIcon } = require('../config/templateIcons');
const Template = require('../models/Template');
const Item = require('../models/Item');
const yamlSectionService = require('../services/yamlSectionService');

const FIELD_TYPE_SHORTHAND = {
  text: { type: 'Single-Line Text', helper: 'GetString' },
  singleline: { type: 'Single-Line Text', helper: 'GetString' },
  multiline: { type: 'Multi-Line Text', helper: 'GetString' },
  textarea: { type: 'Multi-Line Text', helper: 'GetString' },
  richtext: { type: 'Rich Text', helper: 'GetRichText' },
  html: { type: 'Rich Text', helper: 'GetRichText' },
  image: { type: 'Image', helper: 'GetImage' },
  link: { type: 'External Link', helper: 'GetLink' },
  url: { type: 'External Link', helper: 'GetLink' },
  checkbox: { type: 'Checkbox', helper: 'GetBool' },
  bool: { type: 'Checkbox', helper: 'GetBool' },
  number: { type: 'Number', helper: 'GetNumber' },
  repeater: { type: 'Repeater', helper: 'GetList' },
  list: { type: 'Repeater', helper: 'GetList' },
};

function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        result[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('-')) {
          result[key] = next;
          i++;
        } else {
          result[key] = true;
        }
      }
    } else {
      result._.push(token);
    }
  }
  return result;
}

function toPascalCase(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function toDisplayName(pascalName) {
  return pascalName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
}

function buildFieldsList(args) {
  if (args.empty) return [];

  if (typeof args.fields === 'string' && args.fields.trim()) {
    const entries = args.fields.split(',').map((s) => s.trim()).filter(Boolean);
    return entries.map((entry, idx) => {
      const [rawFieldName, rawShortType = 'text'] = entry.split(':').map((s) => s.trim());
      const fieldName = toPascalCase(rawFieldName) || `Field${idx + 1}`;
      const shortKey = rawShortType.toLowerCase();
      const mapped = FIELD_TYPE_SHORTHAND[shortKey] || FIELD_TYPE_SHORTHAND.text;
      return {
        name: fieldName,
        title: toDisplayName(fieldName),
        type: mapped.type,
        helper: mapped.helper,
        required: false,
        defaultValue: '',
        sortOrder: (idx + 1) * 10,
      };
    });
  }

  // Default practical starter fields inside "Config" section
  return [
    {
      name: 'Heading',
      title: 'Tiêu đề khối',
      type: 'Single-Line Text',
      helper: 'GetString',
      required: false,
      defaultValue: '',
      sortOrder: 10,
    },
    {
      name: 'Description',
      title: 'Nội dung mô tả',
      type: 'Rich Text',
      helper: 'GetRichText',
      required: false,
      defaultValue: '',
      sortOrder: 20,
    },
    {
      name: 'CtaLink',
      title: 'Nút liên kết (CTA)',
      type: 'External Link',
      helper: 'GetLink',
      required: false,
      defaultValue: '',
      sortOrder: 30,
    },
  ];
}

function generateComponentEjs(componentName, displayName, fields) {
  const varLines = [];
  const renderBlocks = [];

  for (const f of fields) {
    const varName = f.name.charAt(0).toLowerCase() + f.name.slice(1);
    if (f.helper === 'GetImage') {
      varLines.push(`  const ${varName} = GetImage('${f.name}');`);
      renderBlocks.push(`    <% if (${varName} && ${varName}.url) { %>
      <div class="mt-6">
        <img src="<%= ${varName}.url %>" alt="<%= ${varName}.alt || '${displayName}' %>" class="w-full max-w-3xl rounded-2xl object-cover shadow-sm" loading="lazy">
      </div>
    <% } %>`);
    } else if (f.helper === 'GetLink') {
      varLines.push(`  const ${varName} = GetLink('${f.name}');`);
      renderBlocks.push(`    <% if (${varName} && ${varName}.url) { %>
      <div class="mt-6">
        <a href="<%= ${varName}.url %>" target="<%= ${varName}.target || '_self' %>" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition">
          <span><%= ${varName}.text || 'Tìm hiểu thêm' %></span>
        </a>
      </div>
    <% } %>`);
    } else if (f.helper === 'GetRichText') {
      varLines.push(`  const ${varName} = GetRichText('${f.name}', '');`);
      renderBlocks.push(`    <% if (${varName}) { %>
      <div class="prose prose-slate max-w-none mt-3 text-slate-600"><%- ${varName} %></div>
    <% } %>`);
    } else if (f.helper === 'GetList') {
      varLines.push(`  const ${varName} = GetList('${f.name}');`);
      renderBlocks.push(`    <% if (${varName}.length > 0) { %>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
        <% ${varName}.forEach(entry => { %>
          <div class="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div class="font-semibold text-slate-900"><%= entry.Title || entry.Name || entry.Heading || 'Mục' %></div>
            <% if (entry.Description || entry.Content) { %>
              <p class="text-sm text-slate-600 mt-1.5 mb-0"><%= entry.Description || entry.Content %></p>
            <% } %>
          </div>
        <% }) %>
      </div>
    <% } %>`);
    } else if (f.helper === 'GetBool') {
      varLines.push(`  const ${varName} = GetBool('${f.name}', false);`);
    } else if (f.helper === 'GetNumber') {
      varLines.push(`  const ${varName} = GetNumber('${f.name}', 0);`);
      renderBlocks.push(`    <div class="mt-3 text-2xl font-bold text-slate-900"><%= ${varName} %></div>`);
    } else {
      const isHeading = /heading|title/i.test(f.name);
      varLines.push(`  const ${varName} = GetString('${f.name}', '${isHeading ? displayName : ''}');`);
      if (isHeading) {
        renderBlocks.push(`    <% if (${varName}) { %>
      <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"><%= ${varName} %></h2>
    <% } %>`);
      } else {
        renderBlocks.push(`    <% if (${varName}) { %>
      <p class="mt-3 text-base text-slate-600"><%= ${varName} %></p>
    <% } %>`);
      }
    }
  }

  const headerBlock = varLines.length > 0 ? `<%\n${varLines.join('\n')}\n%>\n` : '';
  const bodyContent =
    renderBlocks.length > 0
      ? renderBlocks.join('\n')
      : `    <h2 class="text-2xl font-bold text-slate-900">${displayName}</h2>\n    <p class="mt-2 text-sm text-slate-500">Chỉnh sửa file components/${componentName}.ejs để tùy biến giao diện.</p>`;

  return `${headerBlock}<section class="py-14 bg-white border-b border-slate-100" data-component="${componentName}">
  <div class="container mx-auto px-4 sm:px-6 lg:px-8">
${bodyContent}
  </div>
</section>
`;
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const rawName = args._[0] || args.name;

  if (!rawName || args.help || args.h) {
    console.log(`
Treecraft CMS — 1-Step Component Scaffolder

Usage:
  npm run add:component -- <ComponentName> [options]

Options:
  --fields "<Name:type,...>"  Custom fields (text, multiline, richtext, image, link, checkbox, number, repeater)
  --section "<SectionName>"   Section name (default: "Config")
  --empty                     Create empty Config section with 0 fields
  --no-sync                   Skip automatic YAML reserialization
  --force                     Overwrite existing EJS view file if present

Examples:
  npm run add:component -- PricingTable
  npm run add:component -- TeamGrid --fields "Heading:text,Members:repeater,CtaLink:link"
  npm run add:component -- CustomBanner --empty
`);
    process.exit(rawName ? 0 : 1);
  }

  const componentName = toPascalCase(rawName);
  if (!componentName) {
    console.error('[add:component] Tên component không hợp lệ.');
    process.exit(1);
  }

  const displayName = toDisplayName(componentName);
  const sectionName = typeof args.section === 'string' && args.section.trim() ? args.section.trim() : 'Config';
  const fields = buildFieldsList(args);
  const suggested = suggestTemplateIcon(`${displayName} ${componentName}`);
  const icon = (suggested && suggested.icon) || 'ti ti-components';
  const iconColor = (suggested && suggested.color) || '#6366f1';

  const dbOpts = env.MONGO_DB_NAME ? { dbName: env.MONGO_DB_NAME } : {};
  await mongoose.connect(env.MONGO_URI, dbOpts);

  try {
    // 1. Resolve required system templates & parent folders
    const [templateDefTpl, renderingDefTpl, componentsBranch, renderingsBranch] = await Promise.all([
      Template.findOne({ name: 'Template' }).lean(),
      Template.findOne({ name: 'Rendering' }).lean(),
      Item.findOne({ path: branding.PATHS.FEATURE_COMPONENTS, deleted: { $ne: true } }).lean(),
      Item.findOne({ path: branding.PATHS.RENDERINGS, deleted: { $ne: true } }).lean(),
    ]);

    if (!templateDefTpl || !renderingDefTpl || !componentsBranch || !renderingsBranch) {
      throw new Error('Không tìm thấy cấu trúc hệ thống (/root/templates/Feature/Components hoặc /root/layout/Renderings). Hãy chạy init/seed trước.');
    }

    const tplPath = `${branding.PATHS.FEATURE_COMPONENTS}/${componentName}`;
    const rendPath = `${branding.PATHS.RENDERINGS}/${componentName}`;
    const viewPath = `components/${componentName}.ejs`;

    // 2. Upsert Component Template + corresponding Tree Item
    let tplDoc = await Template.findOne({ $or: [{ name: componentName }, { path: tplPath }] });
    const sectionFields = fields.map((f) => ({
      name: f.name,
      title: f.title,
      type: f.type,
      required: f.required,
      defaultValue: f.defaultValue,
      sortOrder: f.sortOrder,
    }));

    if (tplDoc) {
      console.log(`[add:component] Component Template "${componentName}" đã tồn tại (${tplDoc._id}) — giữ nguyên schema.`);
    } else {
      tplDoc = await Template.create({
        name: componentName,
        displayName,
        icon,
        iconColor,
        description: `Component Template cho ${displayName}`,
        path: tplPath,
        isSystem: false,
        sections: [
          {
            name: sectionName,
            sortOrder: 100,
            fields: sectionFields,
          },
        ],
      });
      console.log(`[add:component] ✔ Created Component Template: ${tplPath} (${icon} ${iconColor}, section="${sectionName}", ${sectionFields.length} fields)`);
    }

    let tplItem = await Item.findOne({ _id: tplDoc._id });
    if (!tplItem) {
      tplItem = await Item.create({
        _id: tplDoc._id,
        name: componentName,
        displayName,
        path: tplPath,
        templateId: templateDefTpl._id,
        parentId: componentsBranch._id,
        ancestors: [...(componentsBranch.ancestors || []), componentsBranch._id],
        sortOrder: 200,
        icon,
        fields: {},
        sharedFields: {},
      });
    }

    // 3. Upsert Rendering Item under /root/layout/Renderings/<Name>
    let rendItem = await Item.findOne({ path: rendPath, deleted: { $ne: true } });
    if (rendItem) {
      console.log(`[add:component] Rendering "${rendPath}" đã tồn tại (${rendItem._id}) — giữ nguyên.`);
    } else {
      rendItem = await Item.create({
        name: componentName,
        displayName,
        path: rendPath,
        templateId: renderingDefTpl._id,
        parentId: renderingsBranch._id,
        ancestors: [...(renderingsBranch.ancestors || []), renderingsBranch._id],
        sortOrder: 200,
        icon: 'rendering',
        fields: {
          viewPath,
          componentTemplateId: tplDoc._id.toString(),
          description: `Component ${displayName}`,
        },
        sharedFields: {
          viewPath,
          componentTemplateId: tplDoc._id.toString(),
          description: `Component ${displayName}`,
        },
      });
      console.log(`[add:component] ✔ Created Rendering Item: ${rendPath} -> viewPath="${viewPath}"`);
    }

    // 4. Generate EJS View file in active VIEWS_DIR/components/
    const componentsDir = path.join(sitePaths.VIEWS_DIR, 'components');
    fs.mkdirSync(componentsDir, { recursive: true });
    const absEjsPath = path.join(componentsDir, `${componentName}.ejs`);
    if (fs.existsSync(absEjsPath) && !args.force) {
      console.log(`[add:component] File EJS đã tồn tại (bỏ qua, dùng --force để ghi đè): ${absEjsPath}`);
    } else {
      const ejsSource = generateComponentEjs(componentName, displayName, fields);
      fs.writeFileSync(absEjsPath, ejsSource, 'utf8');
      console.log(`[add:component] ✔ Generated EJS View: ${absEjsPath}`);
    }

    // 5. Auto-export YAML (template & rendering) unless --no-sync
    if (!args['no-sync']) {
      try {
        await yamlSectionService.reserializeSection('template', { pruneOrphans: false });
        await yamlSectionService.reserializeSection('rendering', { pruneOrphans: false });
        console.log('[add:component] ✔ Exported YAML for sections "template" & "rendering".');
      } catch (syncErr) {
        console.warn(`[add:component] YAML export notice: ${syncErr.message}`);
      }
    }

    console.log(`
🎉 Component "${componentName}" đã sẵn sàng!
  - Template : ${tplPath} (Section: "${sectionName}")
  - Rendering: ${rendPath}
  - EJS View : ${absEjsPath}
  - Tiếp theo: Mở Content Editor -> Chọn trang -> Presentation -> Add Rendering "${displayName}" -> Save & Publish.
`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error(`[add:component] Error: ${err.message}`);
  process.exit(1);
});
