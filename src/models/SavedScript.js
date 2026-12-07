'use strict';

const mongoose = require('mongoose');

const savedScriptSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      default: 'Tùy chỉnh',
      trim: true,
      maxlength: 60,
    },
    code: {
      type: String,
      required: true,
      maxlength: 100000,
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
    collection: 'saved_scripts',
  }
);

savedScriptSchema.index({ name: 1 }, { unique: true });

module.exports = mongoose.model('SavedScript', savedScriptSchema);
