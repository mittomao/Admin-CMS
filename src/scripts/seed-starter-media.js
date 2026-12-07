'use strict';

/**
 * Treecraft CMS - Starter Media Seeder (Clean Media Library)
 * Ensures only the clean root /root/media library node exists for new sites
 * without seeding core Cloudinary test folders or test images.
 */

const Item = require('../models/Item');
const branding = require('../config/branding');
const { ensureMediaTemplates, MEDIA_TEMPLATES } = require('../services/mediaTemplateService');

async function seedStarterMedia() {
  const rootMedia = await Item.findOne({ path: branding.PATHS.MEDIA, deleted: false }).lean();
  if (rootMedia) {
    console.log('[seed-starter-media] Clean Media Library root verified (0 sample assets seeded).');
    return { created: 0, skipped: 1 };
  }

  const rootNode = await Item.findOne({ path: branding.PATHS.ROOT, deleted: false }).lean();
  const templates = await ensureMediaTemplates();
  const folderTpl = templates[MEDIA_TEMPLATES.MEDIA_FOLDER];

  await Item.create({
    name: 'media library',
    displayName: 'Media Library',
    path: branding.PATHS.MEDIA,
    parentId: rootNode ? rootNode._id : null,
    ancestors: rootNode ? [rootNode._id] : [],
    templateId: folderTpl._id,
    sortOrder: 200,
    fields: {},
    sharedFields: {},
  });

  console.log('[seed-starter-media] Created clean Media Library root node.');
  return { created: 1, skipped: 0 };
}

module.exports = { seedStarterMedia };
