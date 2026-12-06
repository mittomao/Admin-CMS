const express = require('express');
const router = express.Router();
const authController = require('../../controllers/admin/authController');
const { guestOnly, requireAuth } = require('../../middlewares/authMiddleware');
const { loginLimiter } = require('../../middlewares/rateLimiter');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.get('/login', guestOnly, authController.getLogin);
router.post('/login', guestOnly, loginLimiter.middleware(), authController.postLogin);
router.get('/forgot-password', guestOnly, authController.getForgotPassword);
router.post('/forgot-password', guestOnly, loginLimiter.middleware(), authController.postForgotPassword);
router.get('/reset-password/:token', guestOnly, authController.getResetPassword);
router.post('/reset-password/:token', guestOnly, loginLimiter.middleware(), authController.postResetPassword);
router.post('/logout', authController.postLogout);
router.get('/logout', authController.postLogout); // Convenient GET fallback

// Self-service User Profile & Change Password
router.get('/profile', requireAuth, authController.getProfile);
router.post('/profile', requireAuth, csrfMiddleware.verifyToken, authController.postUpdateProfile);
router.post('/profile/password', requireAuth, csrfMiddleware.verifyToken, authController.postChangePassword);

module.exports = router;

