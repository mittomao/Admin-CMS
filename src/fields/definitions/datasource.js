const mongoose = require('mongoose');

module.exports = {
  type: 'Datasource',
  aliases: ['Content Reference'],
  displayName: 'Datasource / Item Reference (Tham chiếu Item & Thư mục)',
  category: 'Relationship',
  icon: 'ti ti-database-search',
  viewSlug: 'datasource',
  defaultConfig: {
    rootPath: '/root/content',
    templateFilter: 'Folder',
    foldersOnly: true,
  },
  validate(val, def = {}) {
    const isRequired = def.required || def.validation?.required;
    const cleaned = this.sanitize(val);
    if (isRequired && !cleaned) {
      return `${def.title || def.name} là trường bắt buộc.`;
    }
    if (cleaned && !mongoose.Types.ObjectId.isValid(cleaned)) {
      return `${def.title || def.name} phải là một ID item hợp lệ.`;
    }
    return null;
  },
  sanitize(val) {
    if (val === null || val === undefined) return '';
    return String(val).trim();
  },
};
