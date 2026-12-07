'use strict';

const mongoose = require('mongoose');

const redirectRuleSchema = new mongoose.Schema(
  {
    sourcePath: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    siteKey: {
      type: String,
      trim: true,
      lowercase: true,
      default: '*',
      index: true,
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    statusCode: {
      type: Number,
      enum: [301, 302],
      default: 301,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    hitCount: {
      type: Number,
      default: 0,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: String,
      default: 'admin',
    },
  },
  {
    timestamps: true,
    collection: 'redirect_rules',
  }
);

module.exports = mongoose.model('RedirectRule', redirectRuleSchema);
