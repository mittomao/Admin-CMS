'use strict';

const mongoose = require('mongoose');

const notFoundLogSchema = new mongoose.Schema(
  {
    path: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 500,
    },
    siteKey: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'default',
      index: true,
    },
    hitCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    lastReferrer: {
      type: String,
      default: '',
      maxlength: 500,
    },
    lastUserAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
  },
  { timestamps: true }
);

notFoundLogSchema.index({ hitCount: -1, lastSeenAt: -1 });

module.exports = mongoose.model('NotFoundLog', notFoundLogSchema);
