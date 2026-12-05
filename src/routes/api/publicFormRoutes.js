'use strict';

const express = require('express');
const router = express.Router();
const formInboxController = require('../../controllers/admin/formInboxController');

router.post('/contact', (req, res) => formInboxController.submitPublicForm(req, res));

module.exports = router;
