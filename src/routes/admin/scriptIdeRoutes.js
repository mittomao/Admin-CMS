'use strict';

const express = require('express');
const router = express.Router();
const scriptIdeController = require('../../controllers/admin/scriptIdeController');
const { requireAuth, requireRole } = require('../../middlewares/authMiddleware');

router.use(requireAuth, requireRole('Administrator'));
router.get('/', (req, res, next) => scriptIdeController.renderIde(req, res, next));

module.exports = router;
