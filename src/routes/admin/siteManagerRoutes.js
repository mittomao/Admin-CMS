'use strict';

const express = require('express');
const { requireAuth, requireRole } = require('../../middlewares/authMiddleware');
const siteManagerController = require('../../controllers/admin/siteManagerController');

const router = express.Router();

router.use(requireAuth, requireRole('Administrator'));

router.get('/', (req, res, next) => siteManagerController.renderPage(req, res, next));

module.exports = router;
