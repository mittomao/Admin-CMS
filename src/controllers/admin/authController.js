const crypto = require('crypto');
const authService = require('../../services/authService');
const mailService = require('../../services/mailService');
const User = require('../../models/User');
const env = require('../../config/env');
const logger = require('../../utils/logger');
const branding = require('../../config/branding');

const getLogin = (req, res) => {
  res.render('admin/auth/login', {
    layout: 'layouts/auth',
    title: `${branding.PROJECT_NAME} Login`,
    returnUrl: req.query.returnUrl || '/admin/launchpad',
    error: null,
    username: '',
  });
};

const eventBus = require('../../utils/eventBus');

const postLogin = async (req, res) => {
  const { username, password, returnUrl } = req.body;
  const redirectTarget = returnUrl && returnUrl.startsWith('/admin') ? returnUrl : '/admin/launchpad';

  try {
    const { user } = await authService.login(username, password);

    // Defense against Session Fixation (GĐ 12 / SEC-02)
    req.session.regenerate((regenErr) => {
      if (regenErr) {
        logger.error(`Session regenerate error: ${regenErr.message}`);
        return res.render('admin/auth/login', {
          layout: 'layouts/auth',
          title: `${branding.PROJECT_NAME} Login`,
          returnUrl: redirectTarget,
          error: 'An error occurred during session creation. Please try again.',
          username: username || '',
        });
      }

      req.session.user = user;
      req.session.save((err) => {
        if (err) {
          logger.error(`Session save error: ${err.message}`);
          return res.render('admin/auth/login', {
            layout: 'layouts/auth',
            title: `${branding.PROJECT_NAME} Login`,
            returnUrl: redirectTarget,
            error: 'An error occurred during session creation. Please try again.',
            username: username || '',
          });
        }

        if (req.loginRateLimiter) {
          req.loginRateLimiter.reset();
        }

        eventBus.emit('auth.login', { user, req });
        logger.info(`User [${user.username}] logged in successfully.`);
        return res.redirect(redirectTarget);
      });
    });
  } catch (error) {
    if (req.loginRateLimiter) {
      req.loginRateLimiter.recordFailure();
    }

    eventBus.emit('auth.failed', { username, req, error: error.message });
    logger.warn(`Failed login attempt for [${username}]: ${error.message}`);
    return res.render('admin/auth/login', {
      layout: 'layouts/auth',
      title: `${branding.PROJECT_NAME} Login`,
      returnUrl: redirectTarget,
      error: error.message,
      username: username || '',
    });
  }
};

const postLogout = (req, res) => {
  const user = req.session && req.session.user ? req.session.user : null;
  const username = user ? user.username : 'Unknown';

  if (req.session) {
    eventBus.emit('auth.logout', { user, req });
    req.session.destroy((err) => {
      if (err) {
        logger.error(`Error destroying session for ${username}: ${err.message}`);
      }
      res.clearCookie(env.SESSION_NAME);
      logger.info(`User [${username}] logged out.`);
      return res.redirect('/admin/login');
    });
  } else {
    return res.redirect('/admin/login');
  }
};

const getProfile = async (req, res, next) => {
  try {
    const userId = req.user?._id || req.user?.id || req.session?.user?._id || req.session?.user?.id;
    const profile = await User.findById(userId).populate('roles', 'name description').lean();
    if (!profile) {
      return res.redirect('/admin/login');
    }

    return res.render('admin/profile/index', {
      layout: 'layouts/shell',
      title: `Hồ sơ cá nhân — ${branding.PROJECT_NAME}`,
      activeApp: 'profile',
      profile,
      error: req.query.error || null,
      csrfToken: req.session?.csrfToken || res.locals?.csrfToken || '',
    });
  } catch (err) {
    logger.error(`[AuthController] Error loading profile: ${err.message}`);
    return next(err);
  }
};

const postUpdateProfile = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id || req.session?.user?._id || req.session?.user?.id;
    const fullName = String(req.body.fullName || '').trim();
    const displayName = String(req.body.displayName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!fullName || !email) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Họ tên và Email không được để trống.') + '&status=error');
    }

    const existingEmail = await User.findOne({ email, _id: { $ne: userId } }).lean();
    if (existingEmail) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Email này đã được sử dụng bởi tài khoản khác.') + '&status=error');
    }

    const userDoc = await User.findById(userId);
    if (!userDoc) return res.redirect('/admin/login');

    userDoc.fullName = fullName;
    userDoc.displayName = displayName || fullName;
    userDoc.email = email;
    await userDoc.save();

    if (req.session && req.session.user) {
      req.session.user.fullName = userDoc.fullName;
      req.session.user.displayName = userDoc.displayName;
      req.session.user.email = userDoc.email;
    }

    return res.redirect('/admin/profile?toast=' + encodeURIComponent('Đã cập nhật hồ sơ cá nhân thành công.') + '&status=success');
  } catch (err) {
    logger.error(`[AuthController] Error updating profile: ${err.message}`);
    return res.redirect('/admin/profile?toast=' + encodeURIComponent(err.message || 'Lỗi khi cập nhật hồ sơ.') + '&status=error');
  }
};

const postChangePassword = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id || req.session?.user?._id || req.session?.user?.id;
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (!currentPassword || !newPassword) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.') + '&status=error');
    }
    if (newPassword.length < 8) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Mật khẩu mới phải có ít nhất 8 ký tự.') + '&status=error');
    }
    if (newPassword !== confirmPassword) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Xác nhận mật khẩu mới không khớp.') + '&status=error');
    }

    const userDoc = await User.findById(userId);
    if (!userDoc) return res.redirect('/admin/login');

    const isMatch = await userDoc.comparePassword(currentPassword);
    if (!isMatch) {
      return res.redirect('/admin/profile?toast=' + encodeURIComponent('Mật khẩu hiện tại không chính xác.') + '&status=error');
    }

    userDoc.passwordHash = await User.hashPassword(newPassword);
    await userDoc.save();

    eventBus.emit('auth.password_changed', { user: req.user, req });
    logger.info(`User [${userDoc.username}] changed their password.`);

    return res.redirect('/admin/profile?toast=' + encodeURIComponent('Đã đổi mật khẩu thành công.') + '&status=success');
  } catch (err) {
    logger.error(`[AuthController] Error changing password: ${err.message}`);
    return res.redirect('/admin/profile?toast=' + encodeURIComponent(err.message || 'Lỗi khi đổi mật khẩu.') + '&status=error');
  }
};

const getForgotPassword = (req, res) => {
  return res.render('admin/auth/forgot-password', {
    layout: 'layouts/auth',
    title: `Quên mật khẩu — ${branding.PROJECT_NAME}`,
    error: null,
    success: null,
  });
};

const postForgotPassword = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const genericSuccess = 'Nếu địa chỉ email tồn tại trên hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu (có hiệu lực 30 phút). Vui lòng kiểm tra hộp thư của bạn.';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.render('admin/auth/forgot-password', {
      layout: 'layouts/auth',
      title: `Quên mật khẩu — ${branding.PROJECT_NAME}`,
      error: 'Vui lòng nhập địa chỉ email hợp lệ.',
      success: null,
    });
  }

  try {
    const userDoc = await User.findOne({ email, isActive: true, isDisabled: { $ne: true } });
    if (userDoc) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      userDoc.resetPasswordToken = tokenHash;
      userDoc.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await userDoc.save();

      const proto = req.protocol || 'http';
      const host = req.get('host') || `localhost:${env.PORT || 4000}`;
      const resetUrl = `${proto}://${host}/admin/reset-password/${rawToken}`;

      const mailRes = await mailService.sendPasswordResetEmail({
        to: userDoc.email,
        username: userDoc.displayName || userDoc.username,
        resetUrl,
      });

      if (env.isDev && mailRes && mailRes.dryRun) {
        logger.info(`[AuthController][DEV] Password Reset URL for ${userDoc.email}: ${resetUrl}`);
      }
    }

    return res.render('admin/auth/forgot-password', {
      layout: 'layouts/auth',
      title: `Quên mật khẩu — ${branding.PROJECT_NAME}`,
      error: null,
      success: genericSuccess,
    });
  } catch (err) {
    logger.error(`[AuthController] Forgot password error: ${err.message}`);
    return res.render('admin/auth/forgot-password', {
      layout: 'layouts/auth',
      title: `Quên mật khẩu — ${branding.PROJECT_NAME}`,
      error: 'Có lỗi xảy ra khi xử lý yêu cầu. Vui lòng thử lại sau.',
      success: null,
    });
  }
};

const getResetPassword = async (req, res) => {
  const rawToken = String(req.params.token || '').trim();
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const userDoc = await User.findOne({
    resetPasswordToken: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).lean();

  return res.render('admin/auth/reset-password', {
    layout: 'layouts/auth',
    title: `Đặt lại mật khẩu — ${branding.PROJECT_NAME}`,
    token: rawToken,
    invalidToken: !userDoc,
    error: null,
  });
};

const postResetPassword = async (req, res) => {
  const rawToken = String(req.params.token || '').trim();
  const newPassword = String(req.body.newPassword || '');
  const confirmPassword = String(req.body.confirmPassword || '');

  if (newPassword.length < 6) {
    return res.render('admin/auth/reset-password', {
      layout: 'layouts/auth',
      title: `Đặt lại mật khẩu — ${branding.PROJECT_NAME}`,
      token: rawToken,
      invalidToken: false,
      error: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
    });
  }
  if (newPassword !== confirmPassword) {
    return res.render('admin/auth/reset-password', {
      layout: 'layouts/auth',
      title: `Đặt lại mật khẩu — ${branding.PROJECT_NAME}`,
      token: rawToken,
      invalidToken: false,
      error: 'Xác nhận mật khẩu mới không khớp.',
    });
  }

  try {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const userDoc = await User.findOne({
      resetPasswordToken: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    });

    if (!userDoc) {
      return res.render('admin/auth/reset-password', {
        layout: 'layouts/auth',
        title: `Đặt lại mật khẩu — ${branding.PROJECT_NAME}`,
        token: rawToken,
        invalidToken: true,
        error: null,
      });
    }

    userDoc.passwordHash = await User.hashPassword(newPassword);
    userDoc.resetPasswordToken = null;
    userDoc.resetPasswordExpiresAt = null;
    await userDoc.save();

    logger.info(`User [${userDoc.username}] reset password via email token.`);
    return res.redirect('/admin/login');
  } catch (err) {
    logger.error(`[AuthController] Reset password error: ${err.message}`);
    return res.render('admin/auth/reset-password', {
      layout: 'layouts/auth',
      title: `Đặt lại mật khẩu — ${branding.PROJECT_NAME}`,
      token: rawToken,
      invalidToken: false,
      error: 'Không thể đặt lại mật khẩu. Vui lòng thử lại.',
    });
  }
};

module.exports = {
  getLogin,
  postLogin,
  postLogout,
  getProfile,
  postUpdateProfile,
  postChangePassword,
  getForgotPassword,
  postForgotPassword,
  getResetPassword,
  postResetPassword,
};

