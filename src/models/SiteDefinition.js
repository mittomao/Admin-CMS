'use strict';

const mongoose = require('mongoose');

const SiteSettingsOverrideSchema = new mongoose.Schema(
  {
    siteName: { type: String, trim: true, default: '', maxlength: 120 },
    tagline: { type: String, trim: true, default: '', maxlength: 300 },
    logoUrl: { type: String, trim: true, default: '', maxlength: 500 },
    faviconUrl: { type: String, trim: true, default: '', maxlength: 500 },
    contactEmail: { type: String, trim: true, default: '', maxlength: 160 },
    hotline: { type: String, trim: true, default: '', maxlength: 60 },
    address: { type: String, trim: true, default: '', maxlength: 300 },
    footerText: { type: String, trim: true, default: '', maxlength: 500 },
    defaultMetaDescription: { type: String, trim: true, default: '', maxlength: 320 },
    defaultOgImage: { type: String, trim: true, default: '', maxlength: 500 },
    analyticsCode: { type: String, trim: true, default: '', maxlength: 100 },
  },
  { _id: false }
);

const SiteDefinitionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9][a-z0-9_-]{0,48}$/, 'Site key chỉ gồm chữ thường, số, dấu gạch ngang hoặc gạch dưới'],
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    hostnames: {
      type: [String],
      default: [],
      index: true,
    },
    rootPath: {
      type: String,
      required: true,
      trim: true,
      default: '/root/content',
    },
    startItemPath: {
      type: String,
      required: true,
      trim: true,
      default: '/root/content/Home',
    },
    viewsSubdir: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    defaultLanguage: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: 16,
    },
    isDefault: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    robotsDisallowAll: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    settings: {
      type: SiteSettingsOverrideSchema,
      default: () => ({}),
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'site_definitions',
  }
);

module.exports = mongoose.models.SiteDefinition || mongoose.model('SiteDefinition', SiteDefinitionSchema);
