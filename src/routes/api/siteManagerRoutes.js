'use strict';

const express = require('express');
const { requireAuth, requireRole } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');
const siteManagerController = require('../../controllers/admin/siteManagerController');

const router = express.Router();

router.use(requireAuth, requireRole('Administrator'));

router.get('/', (req, res) => siteManagerController.apiList(req, res));
router.get('/test-resolve', (req, res) => siteManagerController.apiTestResolve(req, res));
router.post('/', csrfMiddleware.verifyToken, (req, res) => siteManagerController.apiCreate(req, res));
router.put('/:id', csrfMiddleware.verifyToken, (req, res) => siteManagerController.apiUpdate(req, res));
router.delete('/:id', csrfMiddleware.verifyToken, (req, res) => siteManagerController.apiDelete(req, res));

module.exports = router;
