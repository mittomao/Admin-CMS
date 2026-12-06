'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../../middlewares/authMiddleware');
const branding = require('../../config/branding');

router.use(requireAuth);

router.get('/', (req, res) => {
  res.render('admin/guide/index', {
    layout: 'layouts/shell',
    title: `Hướng dẫn Làm quen — ${branding.PROJECT_NAME}`,
    activeApp: 'guide',
    user: req.user,
  });
});

module.exports = router;
