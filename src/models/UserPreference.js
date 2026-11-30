const mongoose = require('mongoose');

const favoriteEntrySchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const recentItemEntrySchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const userPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    favorites: {
      type: [favoriteEntrySchema],
      default: [],
    },
    recentItems: {
      type: [recentItemEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'user_preferences',
  }
);

const UserPreference = mongoose.model('UserPreference', userPreferenceSchema);

module.exports = UserPreference;
