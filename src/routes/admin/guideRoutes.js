'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../../middlewares/authMiddleware');
const branding = require('../../config/branding');
const { buildScriptsGuideData } = require('../../config/npmScriptsCatalog');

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

module.exports = router;
