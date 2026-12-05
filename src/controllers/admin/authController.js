const authService = require('../../services/authService');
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

module.exports = {
  getLogin,
  postLogin,
  postLogout,
  getProfile,
  postUpdateProfile,
  postChangePassword,
};

