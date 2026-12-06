'use strict';

const FormSubmission = require('../../models/FormSubmission');
const mailService = require('../../services/mailService');
const siteSettingsService = require('../../services/siteSettingsService');
const branding = require('../../config/branding');
const logger = require('../../utils/logger');

// Simple in-memory rate limit per IP for public contact form (max 10 requests / 10 mins)
const submitRateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const record = submitRateMap.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + windowMs;
  }
  record.count += 1;
  submitRateMap.set(ip, record);
  return record.count > 10;
}

function escapeCsvCell(val) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (s.includes(',') || s.includes('"') || s.includes(';')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

const formInboxController = {
  /**
   * Public Endpoint: POST /api/public/contact
   */
  async submitPublicForm(req, res) {
    try {
      const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
      if (isRateLimited(String(ip))) {
        return res.status(429).json({
          success: false,
          message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.',
        });
      }

      // Honeypot anti-spam trap
      if (req.body._hp_website && String(req.body._hp_website).trim() !== '') {
        return res.json({ success: true, message: 'Cảm ơn bạn đã gửi thông tin liên hệ!' });
      }

      const name = String(req.body.name || '').trim().slice(0, 120);
      const email = String(req.body.email || '').trim().toLowerCase().slice(0, 160);
      const phone = String(req.body.phone || '').trim().slice(0, 40);
      const subject = String(req.body.subject || '').trim().slice(0, 200);
      const message = String(req.body.message || '').trim().slice(0, 4000);
      const formName = String(req.body.formName || 'contact').trim().slice(0, 60);
      const pageUrl = String(req.body.pageUrl || req.headers.referer || '/').trim().slice(0, 300);

      if (!name || !email || !message) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng điền đầy đủ Họ tên, Email và Nội dung liên hệ.',
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Địa chỉ Email không hợp lệ.',
        });
      }

      await FormSubmission.create({
        formName,
        name,
        email,
        phone,
        subject,
        message,
        pageUrl,
        status: 'new',
        ip: String(ip).slice(0, 64),
        userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
      });

      // Notify internal email asynchronously (never blocks public form response)
      const proto = req.protocol || 'http';
      const host = req.get('host') || '';
      const adminFormsUrl = host ? `${proto}://${host}/admin/forms` : '/admin/forms';
      siteSettingsService
        .getSettings()
        .then((s) =>
          mailService.sendLeadNotificationEmail({
            lead: { fullName: name, email, phone, subject, message, sourcePath: pageUrl },
            siteName: s?.siteName || branding.PROJECT_NAME,
            adminUrl: adminFormsUrl,
          })
        )
        .catch(() => {});

      return res.status(201).json({
        success: true,
        message: 'Cảm ơn bạn đã liên hệ! Chúng tôi đã nhận được thông tin và sẽ phản hồi sớm nhất.',
      });
    } catch (err) {
      logger.error(`[FormInboxController] Public submit error: ${err.message}`);
      return res.status(500).json({
        success: false,
        message: 'Có lỗi xảy ra khi gửi thông tin. Vui lòng thử lại sau.',
      });
    }
  },

  /**
   * Admin Page: GET /admin/forms
   */
  async renderInbox(req, res, next) {
    try {
      const statusFilter = ['new', 'read', 'replied', 'archived'].includes(req.query.status)
        ? req.query.status
        : '';
      const search = String(req.query.search || '').trim();

      const filter = {};
      if (statusFilter) filter.status = statusFilter;
      if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ name: regex }, { email: regex }, { phone: regex }, { subject: regex }, { message: regex }];
      }

      const [submissions, countsAgg] = await Promise.all([
        FormSubmission.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
        FormSubmission.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      ]);

      const counts = { all: 0, new: 0, read: 0, replied: 0, archived: 0 };
      for (const row of countsAgg) {
        if (counts[row._id] !== undefined) counts[row._id] = row.count;
        counts.all += row.count;
      }

      return res.render('admin/forms/index', {
        layout: 'layouts/shell',
        title: `Hộp thư Liên hệ (Lead Inbox) — ${branding.PROJECT_NAME}`,
        activeApp: 'forms',
        submissions,
        counts,
        query: { status: statusFilter, search },
        csrfToken: req.session?.csrfToken || res.locals?.csrfToken || '',
      });
    } catch (err) {
      logger.error(`[FormInboxController] Render inbox error: ${err.message}`);
      return next(err);
    }
  },

  async updateStatus(req, res) {
    try {
      const nextStatus = ['new', 'read', 'replied', 'archived'].includes(req.body.status) ? req.body.status : 'read';
      await FormSubmission.findByIdAndUpdate(req.params.id, { $set: { status: nextStatus } });
      return res.redirect('/admin/forms?toast=' + encodeURIComponent('Đã cập nhật trạng thái liên hệ.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/forms?toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },

  async deleteSubmission(req, res) {
    try {
      await FormSubmission.findByIdAndDelete(req.params.id);
      return res.redirect('/admin/forms?toast=' + encodeURIComponent('Đã xóa bản ghi liên hệ.') + '&status=success');
    } catch (err) {
      return res.redirect('/admin/forms?toast=' + encodeURIComponent(err.message) + '&status=error');
    }
  },

  async exportCsv(req, res, next) {
    try {
      const submissions = await FormSubmission.find({}).sort({ createdAt: -1 }).lean();
      const headers = ['Thời gian', 'Form', 'Họ tên', 'Email', 'Số điện thoại', 'Tiêu đề', 'Nội dung', 'Trạng thái', 'Trang gửi'];
      const rows = submissions.map((s) => [
        s.createdAt ? new Date(s.createdAt).toLocaleString('vi-VN') : '',
        s.formName || 'contact',
        s.name || '',
        s.email || '',
        s.phone || '',
        s.subject || '',
        s.message || '',
        s.status || 'new',
        s.pageUrl || '/',
      ].map(escapeCsvCell).join(','));

      const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="treecraft-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
      return res.send(csvContent);
    } catch (err) {
      return next(err);
    }
  },
};

module.exports = formInboxController;
