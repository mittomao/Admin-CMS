'use strict';

const express = require('express');
const router = express.Router();
const menuController = require('../../controllers/admin/menuController');
const { requireAuth } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.use(requireAuth);

router.get('/', (req, res, next) => menuController.renderIndex(req, res, next));
router.post('/', csrfMiddleware.verifyToken, (req, res) => menuController.createMenu(req, res));
router.post('/:slug/save', csrfMiddleware.verifyToken, (req, res) => menuController.saveMenu(req, res));
router.post('/:slug/delete', csrfMiddleware.verifyToken, (req, res) => menuController.deleteMenu(req, res));

module.exports = router;
