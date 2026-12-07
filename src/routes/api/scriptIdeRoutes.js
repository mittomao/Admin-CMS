'use strict';

const express = require('express');
const router = express.Router();
const scriptIdeController = require('../../controllers/admin/scriptIdeController');
const { requireAuth, requireRole } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.use(requireAuth, requireRole('Administrator'));

router.get('/scripts', (req, res) => scriptIdeController.apiListScripts(req, res));
router.post('/execute', csrfMiddleware.verifyToken, (req, res) => scriptIdeController.apiExecute(req, res));
router.post('/scripts', csrfMiddleware.verifyToken, (req, res) => scriptIdeController.apiSaveScript(req, res));
router.delete('/scripts/:id', csrfMiddleware.verifyToken, (req, res) => scriptIdeController.apiDeleteScript(req, res));

module.exports = router;
