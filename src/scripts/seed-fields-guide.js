'use strict';

const mongoose = require('mongoose');
const env = require('../config/env');
const dbGuard = require('../config/dbGuard');
const { connectDB } = require('../config/db');
const branding = require('../config/branding');
const Template = require('../models/Template');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');
const { CATEGORY_META, FIELDS_GUIDE_CATALOG } = require('../config/fieldsGuideCatalog');

function buildMasterLanguages(fieldsObj) {
  const entries = Object.entries(fieldsObj || {});
  return [
    {
      code: 'vi',
      versions: [{ version: 1, fields: new Map(entries) }],
    },
    {
      code: 'en',
      versions: [{ version: 1, fields: new Map(entries) }],
    },
  ];
}

async function publishItemDoc(itemId) {
  const rawItem = await Item.findById(itemId).lean();
  if (!rawItem) return;

  const pubLanguages = (rawItem.languages || []).map((l) => {
    const latestVer = Array.isArray(l.versions) && l.versions.length > 0
      ? l.versions[l.versions.length - 1]
      : null;
    const rawFields = (latestVer && latestVer.fields) ? latestVer.fields : (l.fields || {});
    return {
      code: l.code,
      publishedVersion: (latestVer && latestVer.version) || l.version || 1,
      fields: rawFields instanceof Map ? Object.fromEntries(rawFields) : rawFields,
      unversionedFields: l.unversionedFields instanceof Map ? Object.fromEntries(l.unversionedFields) : (l.unversionedFields || {}),
      finalLayout: l.finalLayout || {},
    };
  });

  if (!pubLanguages.length) {
    pubLanguages.push({
      code: 'vi',
      publishedVersion: 1,
      fields: {},
      unversionedFields: {},
      finalLayout: {},
    });
  }

  await PublishedItem.findOneAndUpdate(
    { _id: rawItem._id },
    {
      _id: rawItem._id,
      name: rawItem.name,
      displayName: rawItem.displayName || rawItem.name,
      parentId: rawItem.parentId || null,
      ancestors: rawItem.ancestors || [],
      templateId: rawItem.templateId || null,
      path: rawItem.path,
      sortOrder: rawItem.sortOrder || 100,
      isSystem: Boolean(rawItem.isSystem),
      isDeleted: false,
      fields: rawItem.fields instanceof Map ? Object.fromEntries(rawItem.fields) : (rawItem.fields || {}),
      sharedFields: rawItem.sharedFields instanceof Map ? Object.fromEntries(rawItem.sharedFields) : (rawItem.sharedFields || {}),
      presentation: rawItem.presentation || {},
      languages: pubLanguages,
      publishedAt: new Date(),
      publishedBy: null,
    },
    { upsert: true, new: true }
  );
}

async function seedFieldsGuide() {
  console.log('=== SEED TRANG HƯỚNG DẪN 33 CUSTOM FIELDS (/root/content/Fields Guide) ===');

  dbGuard.assertSafeFor('destructive', {
    uri: env.MONGO_URI,
    appEnv: env.APP_ENV,
    scriptName: 'seed-fields-guide',
  });

  await connectDB();

  // 1. Ensure Root & /root/content exist
  let rootNode = await Item.findOne({ path: branding.PATHS.ROOT });
  if (!rootNode) {
    rootNode = await Item.create({
      name: branding.ROOT_NAME,
      displayName: branding.ROOT_NAME,
      path: branding.PATHS.ROOT,
      sortOrder: 0,
      isSystem: true,
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  }

  let contentRoot = await Item.findOne({ path: branding.PATHS.CONTENT });
  if (!contentRoot) {
    contentRoot = await Item.create({
      name: 'content',
      displayName: 'Content',
      parentId: rootNode._id,
      ancestors: [rootNode._id],
      path: branding.PATHS.CONTENT,
      sortOrder: 100,
      isSystem: true,
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  }

  // 2. Ensure HomeLayout & FieldGuideShowcase Rendering exist
  let homeLayout = await Item.findOne({ path: `${branding.PATHS.LAYOUTS}/HomeLayout` });
  if (!homeLayout) {
    homeLayout = await Item.create({
      name: 'HomeLayout',
      displayName: 'Home Layout',
      path: `${branding.PATHS.LAYOUTS}/HomeLayout`,
      fields: new Map([['viewPath', 'layouts/HomeLayout.ejs']]),
      sharedFields: new Map([['viewPath', 'layouts/HomeLayout.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  }

  const renderingTemplate =
    (await Template.findOne({ name: { $in: ['Rendering', 'View Rendering', 'EJS Rendering'] } })) ||
    (await Template.findOne({ path: /Rendering/i })) ||
    (await Template.findOne({ name: 'Folder' })) ||
    (await Template.findOne({}));

  const renderingsParent = await Item.findOne({ path: branding.PATHS.RENDERINGS });
  let showcaseRendering = await Item.findOne({ path: `${branding.PATHS.RENDERINGS}/FieldGuideShowcase` });
  if (!showcaseRendering) {
    showcaseRendering = await Item.create({
      name: 'FieldGuideShowcase',
      displayName: 'Field Guide Showcase (33 Fields)',
      parentId: renderingsParent ? renderingsParent._id : null,
      ancestors: renderingsParent ? [...(renderingsParent.ancestors || []), renderingsParent._id] : [],
      templateId: renderingTemplate ? renderingTemplate._id : null,
      path: `${branding.PATHS.RENDERINGS}/FieldGuideShowcase`,
      fields: new Map([['viewPath', 'components/FieldGuideShowcase.ejs']]),
      sharedFields: new Map([['viewPath', 'components/FieldGuideShowcase.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  } else {
    showcaseRendering.sharedFields.set('viewPath', 'components/FieldGuideShowcase.ejs');
    showcaseRendering.fields.set('viewPath', 'components/FieldGuideShowcase.ejs');
    await showcaseRendering.save();
  }

  // 3. Ensure Folder Template & Guide Sample Card Template
  const folderTemplate = (await Template.findOne({ name: 'Folder' })) || renderingTemplate;

  let sampleCardTemplate = await Template.findOne({ name: 'Guide Sample Card' });
  const sampleCardSections = [
    {
      name: 'Card Content',
      sortOrder: 10,
      fields: [
        { name: 'CardTitle', title: 'Tiêu đề thẻ', type: 'Single-Line Text', required: true, sortOrder: 10 },
        { name: 'CardSummary', title: 'Mô tả ngắn', type: 'Multi-Line Text', sortOrder: 20 },
      ],
    },
  ];
  if (!sampleCardTemplate) {
    sampleCardTemplate = await Template.create({
      name: 'Guide Sample Card',
      displayName: 'Guide Sample Card (Data Item)',
      path: `${branding.PATHS.TEMPLATES}/Project/Data/Guide Sample Card`,
      icon: 'ti ti-cards',
      sections: sampleCardSections,
    });
  } else {
    sampleCardTemplate.sections = sampleCardSections;
    await sampleCardTemplate.save();
  }

  // 4. Create/Update Field Guide Page Template with 7 Sections covering all 33 fields
  const pageSections = [
    {
      name: 'SEO & General',
      sortOrder: 5,
      fields: [
        { name: 'PageTitle', title: 'Tiêu đề trang (SEO)', type: 'Single-Line Text', sortOrder: 10 },
        { name: 'MetaDescription', title: 'Mô tả SEO (Meta Description)', type: 'Multi-Line Text', sortOrder: 20 },
      ],
    },
  ];

  CATEGORY_META.forEach((cat, idx) => {
    const catFields = FIELDS_GUIDE_CATALOG.filter((f) => f.category === cat.key);
    pageSections.push({
      name: `${idx + 1}. ${cat.label}`,
      sortOrder: (idx + 1) * 10,
      fields: catFields.map((f, fIdx) => {
        const fieldDef = {
          name: f.fieldName,
          title: `${f.type}`,
          type: f.type,
          source: f.sourceExample && !f.sourceExample.startsWith('subFields:') ? f.sourceExample : '',
          sortOrder: (fIdx + 1) * 10,
        };
        if (f.type === 'Repeater') {
          fieldDef.config = {
            subFields: [
              { name: 'title', title: 'Tiêu đề mục', type: 'Single-Line Text' },
              { name: 'detail', title: 'Nội dung chi tiết', type: 'Multi-Line Text' },
            ],
          };
        } else if (f.type === 'Field Group') {
          fieldDef.config = {
            subFields: [
              { name: 'heading', title: 'Tiêu đề khối', type: 'Single-Line Text' },
              { name: 'buttonText', title: 'Nhãn nút bấm', type: 'Single-Line Text' },
            ],
          };
        }
        return fieldDef;
      }),
    });
  });

  let guidePageTemplate = await Template.findOne({ name: 'Field Guide Page' });
  if (!guidePageTemplate) {
    guidePageTemplate = await Template.create({
      name: 'Field Guide Page',
      displayName: 'Field Guide Page (33 Custom Fields)',
      path: `${branding.PATHS.TEMPLATES}/Project/Pages/Field Guide Page`,
      icon: 'ti ti-book-2',
      sections: pageSections,
    });
  } else {
    guidePageTemplate.sections = pageSections;
    guidePageTemplate.path = `${branding.PATHS.TEMPLATES}/Project/Pages/Field Guide Page`;
    await guidePageTemplate.save();
  }

  // 5. Create/Update Page Item at /root/content/Fields Guide
  const guidePath = `${branding.PATHS.CONTENT}/Fields Guide`;
  let guideItem = await Item.findOne({ path: guidePath });
  if (!guideItem) {
    guideItem = await Item.create({
      name: 'Fields Guide',
      displayName: 'Hướng dẫn Custom Fields',
      parentId: contentRoot._id,
      ancestors: [...(contentRoot.ancestors || []), contentRoot._id],
      templateId: guidePageTemplate._id,
      path: guidePath,
      sortOrder: 900,
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  }

  // 6. Create/Update Sample Datasource Folder & 3 Sample Card Items underneath /root/content/Fields Guide
  const sampleFolderPath = `${guidePath}/sample-items`;
  let sampleFolder = await Item.findOne({ path: sampleFolderPath });
  if (!sampleFolder) {
    sampleFolder = await Item.create({
      name: 'sample-items',
      displayName: 'Sample Items (Datasource Demo)',
      parentId: guideItem._id,
      ancestors: [...(guideItem.ancestors || []), guideItem._id],
      templateId: folderTemplate ? folderTemplate._id : null,
      path: sampleFolderPath,
      sortOrder: 10,
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  }

  const sampleCardsSpec = [
    {
      name: 'card-ssr-speed',
      displayName: 'SSR Tốc Độ Cao',
      fields: {
        CardTitle: 'EJS Server-Side Rendering',
        CardSummary: 'Kết xuất HTML tức thì phía server với In-Memory Render Cache (< 50ms).',
      },
    },
    {
      name: 'card-master-web',
      displayName: 'Tách Biệt Master & Web',
      fields: {
        CardTitle: 'Kiến trúc Master / Web Store',
        CardSummary: 'Biên tập nháp & duyệt Workflow trên Master mà không ảnh hưởng Website đang chạy.',
      },
    },
    {
      name: 'card-field-system',
      displayName: '33 Custom Fields',
      fields: {
        CardTitle: 'Hệ thống 33 Custom Fields',
        CardSummary: 'Từ Text, Media, Gallery đến Repeater, Datasource và Multilist chuẩn doanh nghiệp.',
      },
    },
  ];

  const sampleCardIds = [];
  for (let i = 0; i < sampleCardsSpec.length; i++) {
    const spec = sampleCardsSpec[i];
    const cardPath = `${sampleFolderPath}/${spec.name}`;
    let cardDoc = await Item.findOne({ path: cardPath });
    if (!cardDoc) {
      cardDoc = await Item.create({
        name: spec.name,
        displayName: spec.displayName,
        parentId: sampleFolder._id,
        ancestors: [...(sampleFolder.ancestors || []), sampleFolder._id],
        templateId: sampleCardTemplate._id,
        path: cardPath,
        sortOrder: (i + 1) * 10,
        languages: buildMasterLanguages(spec.fields),
      });
    } else {
      cardDoc.templateId = sampleCardTemplate._id;
      cardDoc.languages = buildMasterLanguages(spec.fields);
      await cardDoc.save();
    }
    sampleCardIds.push(cardDoc._id.toString());
  }

  // 7. Populate rich sample values for ALL 33 fields on /root/content/Fields Guide
  const demoFields = {
    PageTitle: 'Hướng dẫn Custom Fields — Treecraft CMS',
    MetaDescription: 'Tài liệu tương tác & demo trực quan cách setup Template và lấy giá trị EJS cho 33 Custom Fields của Treecraft CMS.',
    demoSingleLine: 'Chào mừng đến với Treecraft CMS Field Guide',
    demoMultiLine: 'Đây là đoạn văn bản nhiều dòng mẫu.\nDeveloper có thể mở /root/content/Fields Guide trong Content Editor để thử sửa trực tiếp.',
    demoRichText: '<p>Nội dung <strong>Rich Text</strong> hỗ trợ <em>in nghiêng</em>, danh sách và liên kết sạch qua <code>sanitize-html</code>:</p><ul><li>Tự động phân giải đường dẫn ảnh Media Library</li><li>An toàn tuyệt đối trước tấn công XSS</li></ul>',
    demoMarkdown: '# Treecraft Markdown\n\n- Hỗ trợ cú pháp **Markdown** chuẩn\n- Phù hợp cho tài liệu kỹ thuật & changelog',
    demoSlug: 'huong-dan-custom-fields-treecraft',
    demoNumber: 2026,
    demoCurrency: 15900000,
    demoPercentage: 85,
    demoRangeSlider: 70,
    demoDate: '2026-12-06',
    demoTime: '09:30',
    demoDateTime: '2026-12-06T09:30',
    demoDateRange: { start: '2026-12-01', end: '2026-12-31' },
    demoCheckbox: true,
    demoToggle: true,
    demoDroplist: 'center',
    demoRadioGroup: 'Brand Red',
    demoCheckboxList: ['SEO Friendly', 'SSR Fast', 'Multi-Language'],
    demoTagInput: ['treecraft', 'ejs-ssr', 'custom-fields', 'nodejs'],
    demoImage: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80',
    demoGallery: [
      'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=600&q=80',
    ],
    demoFileAttachment: '/sitemap.xml',
    demoVideoEmbed: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    demoDatasource: sampleFolder._id.toString(),
    demoMultilist: sampleCardIds,
    demoExternalLink: {
      url: 'https://github.com',
      text: 'Xem tài liệu tham khảo',
      target: '_blank',
      nofollow: true,
    },
    demoColorPicker: '#e03131',
    demoIconPicker: 'ti ti-trees',
    demoRepeater: [
      { title: 'Bước 1: Tạo Template', detail: 'Vào Template Manager → chọn Field Type trong 7 nhóm chuẩn hóa.' },
      { title: 'Bước 2: Nhập liệu trên Content Editor', detail: 'Tạo trang nội dung từ Template vừa định nghĩa và nhập dữ liệu.' },
      { title: 'Bước 3: Kết xuất bằng EJS', detail: 'Copy đoạn code EJS ở khung bên phải và dán vào file component của dự án.' },
    ],
    demoFieldGroup: {
      heading: 'Sẵn sàng xây dựng website EJS?',
      buttonText: 'Khám phá ngay',
    },
    demoGeoLocation: {
      lat: 21.028511,
      lng: 105.804817,
      address: 'Hà Nội, Việt Nam',
    },
    demoKeyValueMap: {
      'Runtime': 'Node.js v20+ LTS',
      'Template Engine': 'EJS SSR (100%)',
      'Database': 'MongoDB Replica Set',
    },
    demoJsonData: {
      version: '1.1.0',
      totalFields: 33,
      categories: 7,
      ssr: true,
    },
  };

  guideItem.templateId = guidePageTemplate._id;
  guideItem.displayName = 'Hướng dẫn Custom Fields';
  guideItem.presentation = {
    shared: {
      layoutId: homeLayout._id,
      renderings: [
        {
          uid: new mongoose.Types.ObjectId().toString(),
          renderingId: showcaseRendering._id,
          placeholderKey: 'maincontent',
          sortOrder: 100,
        },
      ],
    },
  };
  guideItem.languages = buildMasterLanguages(demoFields);
  await guideItem.save();

  // 8. Publish all related items to Web Store (PublishedItem)
  await publishItemDoc(homeLayout._id);
  await publishItemDoc(showcaseRendering._id);
  await publishItemDoc(guideItem._id);
  await publishItemDoc(sampleFolder._id);
  for (const cid of sampleCardIds) {
    await publishItemDoc(cid);
  }

  console.log('=== HOÀN TẤT SEED TRANG /root/content/Fields Guide ===');
  console.log('  - Đường dẫn Content Tree: /root/content/Fields Guide');
  console.log('  - URL truy cập trực tiếp: /fields-guide');
  console.log('  - Tổng số field demo:     33/33 fields (7 categories)');

  await mongoose.disconnect();
}

if (require.main === module) {
  seedFieldsGuide().catch((err) => {
    console.error('[seed-fields-guide] Lỗi:', err);
    process.exit(1);
  });
}

module.exports = { seedFieldsGuide };
