'use strict';

const express = require('express');
const router = express.Router();
const formInboxController = require('../../controllers/admin/formInboxController');
const { requireAuth } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.use(requireAuth);

router.get('/', (req, res, next) => formInboxController.renderInbox(req, res, next));
router.get('/export.csv', (req, res, next) => formInboxController.exportCsv(req, res, next));
router.post('/:id/status', csrfMiddleware.verifyToken, (req, res) => formInboxController.updateStatus(req, res));
router.post('/:id/delete', csrfMiddleware.verifyToken, (req, res) => formInboxController.deleteSubmission(req, res));

module.exports = router;
