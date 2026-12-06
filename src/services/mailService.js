'use strict';

const Setting = require('../models/Setting');
const branding = require('../config/branding');
const logger = require('../utils/logger');

const MAIL_SETTINGS_KEY = 'mail_settings';
const CACHE_TTL_MS = 60 * 1000;

const DEFAULT_MAIL_SETTINGS = {
  provider: process.env.MAIL_PROVIDER || 'disabled', // 'disabled' | 'resend' | 'brevo'
  apiKey: process.env.MAIL_API_KEY || '',
  fromName: process.env.MAIL_FROM_NAME || branding.PROJECT_NAME || 'Treecraft CMS',
  fromEmail: process.env.MAIL_FROM_EMAIL || 'no-reply@example.com',
  notifyEmail: process.env.MAIL_NOTIFY_EMAIL || '',
  notifyOnLead: true,
  notifyOnWorkbox: true,
};

let mailSettingsCache = { data: null, expiresAt: 0 };

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const mailService = {
  async getSettings() {
    if (mailSettingsCache.data && Date.now() < mailSettingsCache.expiresAt) {
      return mailSettingsCache.data;
    }
    try {
      const doc = await Setting.findOne({ key: MAIL_SETTINGS_KEY }).lean();
      const merged = {
        ...DEFAULT_MAIL_SETTINGS,
        ...(doc && doc.value && typeof doc.value === 'object' ? doc.value : {}),
      };
      mailSettingsCache = { data: merged, expiresAt: Date.now() + CACHE_TTL_MS };
      return merged;
    } catch (err) {
      logger.warn(`[MailService] Fallback to default mail settings: ${err.message}`);
      return { ...DEFAULT_MAIL_SETTINGS };
    }
  },

  invalidateCache() {
    mailSettingsCache = { data: null, expiresAt: 0 };
  },

  async updateSettings(payload = {}, username = 'admin') {
    const current = await this.getSettings();
    const provider = ['disabled', 'resend', 'brevo'].includes(String(payload.provider || '').toLowerCase())
      ? String(payload.provider).toLowerCase()
      : 'disabled';

    // Keep existing API key if user left the password input blank
    const submittedKey = String(payload.apiKey || '').trim();
    const apiKey = submittedKey === '__CLEAR__' ? '' : (submittedKey || current.apiKey || '');

    const clean = {
      provider,
      apiKey: apiKey.slice(0, 300),
      fromName: String(payload.fromName || DEFAULT_MAIL_SETTINGS.fromName).trim().slice(0, 120),
      fromEmail: String(payload.fromEmail || DEFAULT_MAIL_SETTINGS.fromEmail).trim().slice(0, 160),
      notifyEmail: String(payload.notifyEmail || '').trim().slice(0, 160),
      notifyOnLead: payload.notifyOnLead === true || payload.notifyOnLead === 'on' || payload.notifyOnLead === 'true',
      notifyOnWorkbox: payload.notifyOnWorkbox === true || payload.notifyOnWorkbox === 'on' || payload.notifyOnWorkbox === 'true',
    };

    await Setting.findOneAndUpdate(
      { key: MAIL_SETTINGS_KEY },
      { $set: { value: clean, updatedBy: username } },
      { upsert: true, new: true }
    );
    this.invalidateCache();
    return clean;
  },

  /**
   * Core zero-dependency email sender via Resend or Brevo HTTP API (Node 20 native fetch)
   */
  async sendMail({ to, subject, html, text = '' }) {
    const recipients = (Array.isArray(to) ? to : [to])
      .map((e) => String(e || '').trim())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

    if (recipients.length === 0) {
      return { sent: false, skipped: true, reason: 'Không có địa chỉ email người nhận hợp lệ.' };
    }

    const cfg = await this.getSettings();

    if (!cfg.provider || cfg.provider === 'disabled') {
      logger.info(`[MailService][DRY-RUN] Email skipped (provider=disabled) -> to=${recipients.join(',')} | subject="${subject}"`);
      return {
        sent: false,
        dryRun: true,
        reason: 'Dịch vụ Email đang ở chế độ Tắt (Disabled). Đã ghi nhận vào log hệ thống.',
      };
    }

    if (!cfg.apiKey) {
      logger.warn(`[MailService] Missing API key for provider=${cfg.provider}`);
      return { sent: false, reason: `Chưa cấu hình API Key cho nhà cung cấp ${cfg.provider.toUpperCase()}.` };
    }

    const fromName = cfg.fromName || branding.PROJECT_NAME || 'Treecraft CMS';
    const fromEmail = cfg.fromEmail || 'no-reply@example.com';

    try {
      if (cfg.provider === 'resend') {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${fromName} <${fromEmail}>`,
            to: recipients,
            subject,
            html,
            text: text || undefined,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data.message || data.error || `Resend HTTP ${resp.status}`);
        }
        logger.info(`[MailService] Sent via Resend (id=${data.id || 'ok'}) to ${recipients.join(',')}`);
        return { sent: true, provider: 'resend', id: data.id || null };
      }

      if (cfg.provider === 'brevo') {
        const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': cfg.apiKey,
            'Content-Type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { name: fromName, email: fromEmail },
            to: recipients.map((email) => ({ email })),
            subject,
            htmlContent: html,
            textContent: text || undefined,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data.message || `Brevo HTTP ${resp.status}`);
        }
        logger.info(`[MailService] Sent via Brevo (messageId=${data.messageId || 'ok'}) to ${recipients.join(',')}`);
        return { sent: true, provider: 'brevo', id: data.messageId || null };
      }

      return { sent: false, reason: `Nhà cung cấp không được hỗ trợ: ${cfg.provider}` };
    } catch (err) {
      logger.error(`[MailService] Failed to send email via ${cfg.provider}: ${err.message}`);
      return { sent: false, reason: err.message };
    }
  },

  async sendTestEmail(toEmail) {
    const projectName = branding.PROJECT_NAME || 'Treecraft CMS';
    return this.sendMail({
      to: toEmail,
      subject: `[${projectName}] Email kiểm tra kết nối thành công`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
          <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">Kết nối Email thành công!</h2>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
            Đây là email kiểm tra từ hệ thống <strong>${escapeHtml(projectName)}</strong>.
            Cấu hình gửi mail miễn phí của bạn đã hoạt động ổn định cho các tính năng Quên mật khẩu, Thông báo Lead Form và Workbox duyệt bài.
          </p>
          <p style="margin:16px 0 0;font-size:12px;color:#64748b;">Thời gian gửi: ${new Date().toLocaleString('vi-VN')}</p>
        </div>
      `,
    });
  },

  async sendPasswordResetEmail({ to, username, resetUrl }) {
    const projectName = branding.PROJECT_NAME || 'Treecraft CMS';
    return this.sendMail({
      to,
      subject: `[${projectName}] Yêu cầu đặt lại mật khẩu`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
          <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">Đặt lại mật khẩu quản trị</h2>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
            Xin chào <strong>${escapeHtml(username)}</strong>, chúng tôi vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn trên <strong>${escapeHtml(projectName)}</strong>.
          </p>
          <p style="margin:20px 0;">
            <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:10px 20px;background:#e11d48;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
              Đặt lại mật khẩu ngay
            </a>
          </p>
          <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Liên kết có hiệu lực trong 30 phút. Nếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email này.</p>
          <p style="margin:0;font-size:11px;color:#94a3b8;word-break:break-all;">Hoặc mở đường dẫn: ${escapeHtml(resetUrl)}</p>
        </div>
      `,
    });
  },

  async sendLeadNotificationEmail({ lead, siteName = '', adminUrl = '/admin/forms' }) {
    const cfg = await this.getSettings();
    if (!cfg.notifyOnLead) return { sent: false, skipped: true };

    const targetEmail = cfg.notifyEmail;
    if (!targetEmail) return { sent: false, skipped: true };

    const brand = siteName || branding.PROJECT_NAME || 'Treecraft CMS';
    return this.sendMail({
      to: targetEmail,
      subject: `[${brand}] Khách hàng liên hệ mới: ${lead.fullName || 'Khách'}`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
          <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">Có yêu cầu liên hệ mới từ Website</h2>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
            <tr><td style="padding:6px 0;color:#64748b;width:130px;">Họ và tên:</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(lead.fullName)}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Email:</td><td style="padding:6px 0;">${escapeHtml(lead.email)}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Số điện thoại:</td><td style="padding:6px 0;">${escapeHtml(lead.phone || '-')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Chủ đề:</td><td style="padding:6px 0;">${escapeHtml(lead.subject || 'Liên hệ chung')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Trang gửi:</td><td style="padding:6px 0;">${escapeHtml(lead.sourcePath || '/')}</td></tr>
          </table>
          <div style="padding:12px;background:#f8fafc;border-radius:8px;font-size:13px;line-height:1.6;white-space:pre-line;">${escapeHtml(lead.message)}</div>
          <p style="margin:18px 0 0;">
            <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:8px 16px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
              Mở Hộp thư Lead (Form Inbox)
            </a>
          </p>
        </div>
      `,
    });
  },

  async sendWorkboxNotificationEmail({ to, itemName, itemPath, command, actor, comment = '', adminUrl = '/admin/workbox' }) {
    const cfg = await this.getSettings();
    if (!cfg.notifyOnWorkbox) return { sent: false, skipped: true };

    const target = to || cfg.notifyEmail;
    if (!target || (Array.isArray(target) && target.length === 0)) return { sent: false, skipped: true };

    const projectName = branding.PROJECT_NAME || 'Treecraft CMS';
    return this.sendMail({
      to: target,
      subject: `[${projectName} Workbox] ${actor} đã thực hiện "${command}" trên "${itemName}"`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
          <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">Cập nhật Quy trình Duyệt bài (Workbox)</h2>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
            <strong>${escapeHtml(actor)}</strong> vừa thực hiện lệnh <strong>${escapeHtml(command)}</strong> cho nội dung
            <strong>${escapeHtml(itemName)}</strong> (<code style="font-size:12px;">${escapeHtml(itemPath || '')}</code>).
          </p>
          ${comment ? `<div style="padding:10px 12px;background:#f8fafc;border-left:3px solid #6366f1;font-size:13px;margin-bottom:14px;">Ghi chú: ${escapeHtml(comment)}</div>` : ''}
          <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:8px 16px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
            Xem trong Workbox
          </a>
        </div>
      `,
    });
  },
};

module.exports = mailService;
