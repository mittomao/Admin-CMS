'use strict';

const env = require('../../config/env');
const CloudinaryStorageProvider = require('./CloudinaryStorageProvider');
const LocalStorageProvider = require('./LocalStorageProvider');
const S3StorageProvider = require('./S3StorageProvider');

let currentProvider = null;

function getStorageProviderName() {
  if (currentProvider && currentProvider.providerName) {
    return currentProvider.providerName;
  }
  return env.EFFECTIVE_STORAGE_PROVIDER || 'local';
}

function getStorageProvider() {
  if (!currentProvider) {
    const effective = env.EFFECTIVE_STORAGE_PROVIDER || 'local';
    if (effective === 's3') {
      currentProvider = new S3StorageProvider();
    } else if (effective === 'cloudinary') {
      currentProvider = new CloudinaryStorageProvider();
      currentProvider.providerName = 'cloudinary';
    } else {
      currentProvider = new LocalStorageProvider();
    }
  }
  return currentProvider;
}

// Cho phép inject mock provider trong unit test
function setStorageProvider(provider) {
  currentProvider = provider;
}

module.exports = {
  getStorageProvider,
  getStorageProviderName,
  setStorageProvider,
  CloudinaryStorageProvider,
  LocalStorageProvider,
  S3StorageProvider,
};
