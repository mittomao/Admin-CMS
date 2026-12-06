'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../../middlewares/authMiddleware');
const branding = require('../../config/branding');
const { buildScriptsGuideData } = require('../../config/npmScriptsCatalog');
const { FIELDS_GUIDE_CATALOG, CATEGORY_META } = require('../../config/fieldsGuideCatalog');

router.use(requireAuth);

router.get('/', (req, res) => {
  res.render('admin/guide/index', {
    layout: 'layouts/shell',
    title: `Hướng dẫn Làm quen — ${branding.PROJECT_NAME}`,
    activeApp: 'guide',
    user: req.user,
  });
});

router.get('/scripts', (req, res) => {
  const guideData = buildScriptsGuideData();
  res.render('admin/guide/scripts', {
    layout: 'layouts/shell',
    title: `Sổ tay CLI & NPM Scripts — ${branding.PROJECT_NAME}`,
    activeApp: 'guide',
    user: req.user,
    guideData,
  });
});

router.get('/fields-setup', (req, res) => {
  const groupedCategories = CATEGORY_META.map((cat) => ({
    ...cat,
    fields: FIELDS_GUIDE_CATALOG.filter((f) => f.category === cat.key),
  })).filter((c) => c.fields.length > 0);

  res.render('admin/guide/fields-setup', {
    layout: 'layouts/shell',
    title: `Hướng dẫn Thiết lập 33 Custom Fields — ${branding.PROJECT_NAME}`,
    activeApp: 'guide',
    user: req.user,
    totalFields: FIELDS_GUIDE_CATALOG.length,
    categories: groupedCategories,
  });
});

module.exports = router;
