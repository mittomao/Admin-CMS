'use strict';

const experienceEditorController = {
  async renderIndex(req, res) {
    const itemId = req.query.itemId || req.query.id || '';
    const lang = req.query.lang || 'vi';
    const qs = new URLSearchParams({ openPreview: '1', lang });
    if (itemId) qs.set('itemId', itemId);
    return res.redirect(`/admin/content-editor?${qs.toString()}`);
  },
};

module.exports = experienceEditorController;
