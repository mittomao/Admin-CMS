const mongoose = require('mongoose');
const env = require('../config/env');
const dbGuard = require('../config/dbGuard');
const { connectDB } = require('../config/db');
const branding = require('../config/branding');
const Template = require('../models/Template');
const Item = require('../models/Item');
const PublishedItem = require('../models/PublishedItem');

async function seedSampleSite() {
  console.log('=== KHỞI TẠO DỮ LIỆU MẪU SAMPLE WEBSITE (GĐ 10) ===');

  dbGuard.assertSafeFor('destructive', {
    uri: env.MONGO_URI,
    appEnv: env.APP_ENV,
    scriptName: 'seed-sample-site',
  });

  await connectDB();

  // 1. Ensure Root Nodes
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

  // 2. Ensure Layout & Renderings exist
  let homeLayout = await Item.findOne({ path: { $in: [`${branding.PATHS.LAYOUTS}/HomeLayout`] } });
  if (!homeLayout) {
    console.log('[Seed Sample] Chưa tìm thấy HomeLayout, vui lòng chạy npm run seed:presentation trước!');
    // Look up or create minimal layout item
    homeLayout = await Item.create({
      name: 'HomeLayout',
      displayName: 'Home Layout',
      path: `${branding.PATHS.LAYOUTS}/HomeLayout`,
      fields: new Map([['viewPath', 'layouts/HomeLayout.ejs']]),
      sharedFields: new Map([['viewPath', 'layouts/HomeLayout.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  } else {
    // Ensure viewPath is clean
    homeLayout.sharedFields.set('viewPath', 'layouts/HomeLayout.ejs');
    await homeLayout.save();
  }

  let heroBannerRendering = await Item.findOne({ path: { $in: [`${branding.PATHS.RENDERINGS}/HeroBanner`] } });
  if (!heroBannerRendering) {
    heroBannerRendering = await Item.create({
      name: 'HeroBanner',
      displayName: 'Hero Banner',
      path: `${branding.PATHS.RENDERINGS}/HeroBanner`,
      fields: new Map([['viewPath', 'components/HeroBanner.ejs']]),
      sharedFields: new Map([['viewPath', 'components/HeroBanner.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  } else {
    heroBannerRendering.sharedFields.set('viewPath', 'components/HeroBanner.ejs');
    await heroBannerRendering.save();
  }

  let introRendering = await Item.findOne({ path: { $in: [`${branding.PATHS.RENDERINGS}/Introduction`] } });
  if (!introRendering) {
    introRendering = await Item.create({
      name: 'Introduction',
      displayName: 'Introduction',
      path: `${branding.PATHS.RENDERINGS}/Introduction`,
      fields: new Map([['viewPath', 'components/Introduction.ejs']]),
      sharedFields: new Map([['viewPath', 'components/Introduction.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  } else {
    introRendering.sharedFields.set('viewPath', 'components/Introduction.ejs');
    await introRendering.save();
  }

  let imageTextRendering = await Item.findOne({ path: { $in: [`${branding.PATHS.RENDERINGS}/ImageText`] } });
  if (!imageTextRendering) {
    imageTextRendering = await Item.create({
      name: 'ImageText',
      displayName: 'Image Text',
      path: `${branding.PATHS.RENDERINGS}/ImageText`,
      fields: new Map([['viewPath', 'components/ImageText.ejs']]),
      sharedFields: new Map([['viewPath', 'components/ImageText.ejs']]),
      languages: [{ code: 'vi', version: 1, fields: new Map() }],
    });
  } else {
    imageTextRendering.sharedFields.set('viewPath', 'components/ImageText.ejs');
    await imageTextRendering.save();
  }

  // 3. Ensure Templates exist
  let homePageTemplate = await Template.findOne({ name: 'Home Page' });
  if (!homePageTemplate) {
    homePageTemplate = await Template.create({
      name: 'Home Page',
      displayName: 'Home Page Template',
      path: `${branding.PATHS.TEMPLATES}/Project/Pages/Home`,
      icon: 'ti ti-home',
      sections: [
        {
          name: 'Hero Section',
          sortOrder: 100,
          fields: [
            { name: 'PageTitle', title: 'Page Title', type: 'Single-Line Text', sortOrder: 10 },
            { name: 'HeroTitle', title: 'Hero Title', type: 'Single-Line Text', sortOrder: 20 },
            { name: 'HeroDescription', title: 'Hero Description', type: 'Rich Text', sortOrder: 30 },
            { name: 'BackgroundImage', title: 'Background Image', type: 'Image', sortOrder: 40 },
          ],
        },
        {
          name: 'Introduction Section',
          sortOrder: 200,
          fields: [
            { name: 'IntroHeading', title: 'Introduction Heading', type: 'Single-Line Text', sortOrder: 10 },
            { name: 'IntroBody', title: 'Introduction Body', type: 'Rich Text', sortOrder: 20 },
          ],
        },
        {
          name: 'SEO Metadata',
          sortOrder: 300,
          fields: [
            { name: 'MetaDescription', title: 'Meta Description', type: 'Multi-Line Text', sortOrder: 10 },
          ],
        },
      ],
      presentation: {
        layoutId: homeLayout._id,
        renderings: [
          {
            uid: new mongoose.Types.ObjectId().toString(),
            renderingId: heroBannerRendering._id,
            placeholderKey: 'maincontent',
            sortOrder: 100,
          },
          {
            uid: new mongoose.Types.ObjectId().toString(),
            renderingId: introRendering._id,
            placeholderKey: 'maincontent',
            sortOrder: 200,
          },
        ],
      },
    });
  }

  let standardPageTemplate = await Template.findOne({ name: 'Standard Page' });
  if (!standardPageTemplate) {
    standardPageTemplate = await Template.create({
      name: 'Standard Page',
      displayName: 'Standard Page Template',
      path: `${branding.PATHS.TEMPLATES}/Project/Pages/Standard Page`,
      icon: 'ti ti-file-text',
      sections: [
        {
          name: 'Page Content',
          sortOrder: 100,
          fields: [
            { name: 'PageTitle', title: 'Page Title', type: 'Single-Line Text', sortOrder: 10 },
            { name: 'Title', title: 'Content Title', type: 'Single-Line Text', sortOrder: 20 },
            { name: 'IntroHeading', title: 'Intro Heading', type: 'Single-Line Text', sortOrder: 30 },
            { name: 'IntroBody', title: 'Intro Body', type: 'Rich Text', sortOrder: 40 },
            { name: 'Body', title: 'Body Text', type: 'Rich Text', sortOrder: 50 },
            { name: 'Image', title: 'Featured Image', type: 'Image', sortOrder: 60 },
          ],
        },
        {
          name: 'SEO Metadata',
          sortOrder: 200,
          fields: [
            { name: 'MetaDescription', title: 'Meta Description', type: 'Multi-Line Text', sortOrder: 10 },
          ],
        },
      ],
      presentation: {
        layoutId: homeLayout._id,
        renderings: [
          {
            uid: new mongoose.Types.ObjectId().toString(),
            renderingId: introRendering._id,
            placeholderKey: 'maincontent',
            sortOrder: 100,
          },
          {
            uid: new mongoose.Types.ObjectId().toString(),
            renderingId: imageTextRendering._id,
            placeholderKey: 'maincontent',
            sortOrder: 200,
            parameters: { Alignment: 'right' },
          },
        ],
      },
    });
  }

  // 4. Create or Update Home Item
  let homeItem = await Item.findOne({ path: branding.PATHS.HOME });
  const homeFieldsVi = new Map([
    ['PageTitle', 'Treecraft CMS — Nền tảng Quản trị Nội dung Phân cấp & EJS SSR'],
    ['HeroTitle', 'Quản trị Nội dung Phân cấp. Kết xuất SSR Siêu tốc.'],
    ['HeroDescription', '<p><strong>Treecraft CMS</strong> là nền tảng quản trị nội dung doanh nghiệp xây dựng trên Node.js, MongoDB và EJS SSR — tách biệt an toàn kho soạn thảo <strong>Master</strong> và kho phân phối công khai <strong>Web</strong>, sẵn sàng bàn giao cho website đa ngành.</p>'],
    ['IntroHeading', 'Kiến trúc Tinh gọn cho Đội ngũ Nội dung & Lập trình viên'],
    ['IntroBody', '<p>Từ biên tập bài viết đa ngôn ngữ, kéo thả bố cục trang (Presentation), duyệt bài Workbox cho đến SEO Redirect 301, 404 Monitor, Menu Builder và hộp thư Lead — mọi công cụ cốt lõi đều được tích hợp sẵn trong một lõi duy nhất, dễ mở rộng bằng Git Submodule.</p>'],
    ['MetaDescription', 'Treecraft CMS — Nền tảng quản trị nội dung phân cấp (Master/Web) kết xuất 100% Server-Side Rendering bằng Node.js, MongoDB và EJS.'],
  ]);

  const homeFieldsEn = new Map([
    ['PageTitle', 'Treecraft CMS — Hierarchical Content Management & EJS SSR'],
    ['HeroTitle', 'Hierarchical Content Management. Blazing-Fast SSR.'],
    ['HeroDescription', '<p><strong>Treecraft CMS</strong> is an enterprise content platform built on Node.js, MongoDB, and EJS SSR — decoupling <strong>Master</strong> authoring from <strong>Web</strong> delivery, ready for multi-industry websites.</p>'],
    ['IntroHeading', 'Clean Architecture for Editors and Developers'],
    ['IntroBody', '<p>From multilingual tree authoring, drag-and-drop Presentation layout, and Workbox approvals to SEO Redirects, 404 Monitor, Menu Builder, and Lead Inbox — every essential capability is built into one clean Core CMS extensible via Git Submodule.</p>'],
    ['MetaDescription', 'Treecraft CMS — Hierarchical Master/Web Content Management System with 100% EJS Server-Side Rendering.'],
  ]);

  const homePresentation = {
    layoutId: homeLayout._id,
    renderings: [
      {
        uid: new mongoose.Types.ObjectId().toString(),
        renderingId: heroBannerRendering._id,
        placeholderKey: 'maincontent',
        sortOrder: 100,
      },
      {
        uid: new mongoose.Types.ObjectId().toString(),
        renderingId: introRendering._id,
        placeholderKey: 'maincontent',
        sortOrder: 200,
      },
    ],
  };

  if (!homeItem) {
    homeItem = await Item.create({
      name: 'Home',
      displayName: 'Trang Chủ',
      templateId: homePageTemplate._id,
      parentId: contentRoot._id,
      ancestors: [rootNode._id, contentRoot._id],
      path: branding.PATHS.HOME,
      sortOrder: 100,
      presentation: {
        shared: homePresentation,
      },
      languages: [
        { code: 'vi', version: 1, fields: homeFieldsVi },
        { code: 'en', version: 1, fields: homeFieldsEn },
      ],
    });
    console.log(`[Seed Sample] Đã tạo item ${branding.PATHS.HOME}`);
  } else {
    homeItem.presentation = { shared: homePresentation };
    homeItem.templateId = homePageTemplate._id;
    homeItem.languages = [
      { code: 'vi', version: 1, fields: homeFieldsVi },
      { code: 'en', version: 1, fields: homeFieldsEn },
    ];
    await homeItem.save();
    console.log(`[Seed Sample] Đã cập nhật item ${homeItem.path}`);
  }

  // 5. Direct Publish to Web Store (PublishedItem)
  console.log('[Seed Sample] Đang xuất bản (Publish) toàn bộ Layouts, Renderings và Pages sang Web Store...');

  const itemsToPublish = [
    rootNode,
    contentRoot,
    homeLayout,
    heroBannerRendering,
    introRendering,
    imageTextRendering,
    homeItem,
  ];

  for (const it of itemsToPublish) {
    const rawItem = await Item.findById(it._id).lean();
    if (!rawItem) continue;

    const pubLanguages = (rawItem.languages || []).map((l) => ({
      code: l.code,
      publishedVersion: l.version || 1,
      fields: l.fields instanceof Map ? Object.fromEntries(l.fields) : (l.fields || {}),
      unversionedFields: l.unversionedFields instanceof Map ? Object.fromEntries(l.unversionedFields) : (l.unversionedFields || {}),
      finalLayout: l.finalLayout || {},
    }));

    // If item has no languages yet (e.g. system folder), give default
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
        publishedBy: 'system\\admin',
      },
      { upsert: true, new: true }
    );
  }

  for (const it of itemsToPublish) {
    const rawItem = await Item.findById(it._id).lean();
    if (!rawItem) continue;

    const pubLanguages = (rawItem.languages || []).map((l) => ({
      code: l.code,
      publishedVersion: l.version || 1,
      fields: l.fields instanceof Map ? Object.fromEntries(l.fields) : (l.fields || {}),
      unversionedFields: l.unversionedFields instanceof Map ? Object.fromEntries(l.unversionedFields) : (l.unversionedFields || {}),
      finalLayout: l.finalLayout || {},
    }));

    // If item has no languages yet (e.g. system folder), give default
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
        publishedBy: 'system\\admin',
      },
      { upsert: true, new: true }
    );
  }

  console.log('=== SEED SAMPLE SITE THÀNH CÔNG ===');
  console.log('Các URL bạn có thể truy cập ngay bây giờ:');
  console.log('  - Trang chủ tiếng Việt:    http://localhost:4000/');
  console.log('  - Trang chủ tiếng Anh:     http://localhost:4000/en/');
  console.log('  - Technical SEO robots:    http://localhost:4000/robots.txt');
  console.log('  - Technical SEO sitemap:   http://localhost:4000/sitemap.xml');
  console.log('====================================');

  if (require.main === module) {
    process.exit(0);
  }
}

if (require.main === module) {
  seedSampleSite().catch((err) => {
    console.error('Seed Sample Site failed:', err);
    process.exit(1);
  });
}

module.exports = seedSampleSite;
