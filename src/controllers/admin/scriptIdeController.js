'use strict';

const env = require('../../config/env');
const SavedScript = require('../../models/SavedScript');
const { SCRIPT_SAMPLES, SDK_SNIPPETS } = require('../../config/scriptSamples');
const scriptRunnerService = require('../../services/scriptRunnerService');

function ensureEnabled(res) {
  if (!env.SCRIPT_IDE_ENABLED) {
    res.status(403).json({
      success: false,
      message: 'Treecraft Script IDE đang bị tắt trên môi trường này (đặt SCRIPT_IDE_ENABLED=true để bật).',
    });
    return false;
  }
  return true;
}

const scriptIdeController = {
  async renderIde(req, res, next) {
    try {
      const savedScripts = await SavedScript.find({})
        .sort({ updatedAt: -1 })
        .select('name description category code updatedAt')
        .lean();

      res.render('admin/script-ide/index', {
        title: 'Script IDE - Treecraft CMS',
        currentPath: '/admin/script-ide',
        activeApp: 'script-ide',
        layout: 'layouts/shell',
        ideEnabled: env.SCRIPT_IDE_ENABLED,
        samples: SCRIPT_SAMPLES,
        snippets: SDK_SNIPPETS,
        savedScripts,
      });
    } catch (err) {
      next(err);
    }
  },

  async apiExecute(req, res) {
    if (!ensureEnabled(res)) return;
    try {
      const { code, dryRun = true, timeoutMs } = req.body || {};
      const result = await scriptRunnerService.executeScript({
        code,
        dryRun: dryRun !== false,
        user: req.user || req.session?.user || null,
        ip: req.ip || '',
        timeoutMs,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err.message || 'Lỗi thực thi script.',
        logs: [{ level: 'error', time: new Date().toISOString(), message: err.message }],
        tables: [],
        stats: { dryRun: true, readCount: 0, writeCount: 0, durationMs: 0 },
      });
    }
  },

  async apiListScripts(req, res) {
    try {
      const scripts = await SavedScript.find({})
        .sort({ updatedAt: -1 })
        .select('name description category code updatedAt')
        .lean();
      res.json({ success: true, data: scripts });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async apiSaveScript(req, res) {
    if (!ensureEnabled(res)) return;
    try {
      const { id, name, description = '', category = 'Tùy chỉnh', code } = req.body || {};
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập tên script.' });
      }
      scriptRunnerService.validateScriptSource(code);

      const userId = req.user?._id || req.session?.user?.id || null;
      let doc;
      if (id) {
        doc = await SavedScript.findByIdAndUpdate(
          id,
          {
            $set: {
              name: cleanName,
              description: String(description || '').trim(),
              category: String(category || 'Tùy chỉnh').trim(),
              code,
              updatedBy: userId,
            },
          },
          { new: true, runValidators: true }
        ).lean();
        if (!doc) {
          return res.status(404).json({ success: false, message: 'Không tìm thấy script để cập nhật.' });
        }
      } else {
        doc = await SavedScript.findOneAndUpdate(
          { name: cleanName },
          {
            $set: {
              name: cleanName,
              description: String(description || '').trim(),
              category: String(category || 'Tùy chỉnh').trim(),
              code,
              updatedBy: userId,
            },
            $setOnInsert: { createdBy: userId },
          },
          { upsert: true, new: true, runValidators: true }
        ).lean();
      }

      res.json({ success: true, message: `Đã lưu script "${doc.name}".`, data: doc });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },

  async apiDeleteScript(req, res) {
    if (!ensureEnabled(res)) return;
    try {
      const { id } = req.params;
      const deleted = await SavedScript.findByIdAndDelete(id).lean();
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy script.' });
      }
      res.json({ success: true, message: `Đã xóa script "${deleted.name}".` });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  },
};

module.exports = scriptIdeController;
