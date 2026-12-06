'use strict';

const express = require('express');
const router = express.Router();
const experienceEditorController = require('../../controllers/admin/experienceEditorController');
const { requireAuth } = require('../../middlewares/authMiddleware');

router.use(requireAuth);
router.get('/', (req, res, next) => experienceEditorController.renderIndex(req, res, next));

module.exports = router;
