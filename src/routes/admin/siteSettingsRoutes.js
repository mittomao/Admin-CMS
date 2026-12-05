'use strict';

const express = require('express');
const router = express.Router();
const siteSettingsController = require('../../controllers/admin/siteSettingsController');
const { requireAuth } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.use(requireAuth);

router.get('/', (req, res, next) => siteSettingsController.renderIndex(req, res, next));
router.post('/', csrfMiddleware.verifyToken, (req, res) => siteSettingsController.saveSettings(req, res));
router.post('/redirects', csrfMiddleware.verifyToken, (req, res) => siteSettingsController.createRedirect(req, res));
router.post('/redirects/:id/toggle', csrfMiddleware.verifyToken, (req, res) => siteSettingsController.toggleRedirect(req, res));
router.post('/redirects/:id/delete', csrfMiddleware.verifyToken, (req, res) => siteSettingsController.deleteRedirect(req, res));

module.exports = router;
