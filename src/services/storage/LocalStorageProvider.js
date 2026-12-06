'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const logger = require('../../utils/logger');
const env = require('../../config/env');
const sitePaths = require('../../config/sitePaths');
const { parseImageDimensions } = require('./imageDimensions');

/**
 * Local Disk / Docker Volume Storage Provider (0 external dependencies)
 * Stores media files outside Core submodule (via sitePaths.getMediaDir())
 * and serves them safely through Express at /media/*
 */
class LocalStorageProvider {
  constructor(config = {}) {
    this.providerName = 'local';
    this.rootDir = path.resolve(config.rootDir || env.MEDIA_LOCAL_DIR || sitePaths.getMediaDir());
    this.publicPrefix = (config.publicPrefix || env.MEDIA_PUBLIC_PREFIX || '/media').replace(/\/+$/, '');
    this.folder = config.folder || 'media';

    if (!fs.existsSync(this.rootDir)) {
      fs.mkdirSync(this.rootDir, { recursive: true });
    }
    logger.info(`[LocalStorageProvider] Initialized at: ${this.rootDir} (URL prefix: ${this.publicPrefix})`);
  }

  sanitizeSegment(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  }

  sanitizeRelPath(relPath) {
    if (!relPath || typeof relPath !== 'string') return '';
    const cleaned = relPath
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .map((seg) => this.sanitizeSegment(seg))
      .filter(Boolean)
      .join('/');
    return cleaned;
  }

  resolveSafeAbsolutePath(relKey) {
    const cleanKey = String(relKey || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    if (!cleanKey || cleanKey.includes('..') || cleanKey.includes('\0')) {
      throw new Error('Invalid media storage path.');
    }
    const absPath = path.resolve(this.rootDir, cleanKey);
    if (!sitePaths.isPathInside(this.rootDir, absPath)) {
      throw new Error('Access denied: path traversal detected.');
    }
    return absPath;
  }

  buildPublicUrl(relKey) {
    const encoded = String(relKey || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `${this.publicPrefix}/${encoded}`;
  }

  inferExtension(originalName = '', mimeType = '') {
    const ext = path.extname(originalName).replace(/^\./, '').toLowerCase();
    if (ext && /^[a-z0-9]{1,8}$/.test(ext)) return ext;
    const mimeMap = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/svg+xml': 'svg',
      'image/avif': 'avif',
      'application/pdf': 'pdf',
    };
    return mimeMap[mimeType] || 'bin';
  }

  async saveFile({ buffer, originalName, mimeType = '', folder = null, publicId = null }) {
    if (!Buffer.isBuffer(buffer)) {
      throw new Error('File buffer is required.');
    }

    const ext = this.inferExtension(originalName, mimeType);
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    let relKey = '';
    if (publicId) {
      const cleanPid = this.sanitizeRelPath(publicId);
      relKey = path.extname(cleanPid) ? cleanPid : `${cleanPid}.${ext}`;
    } else {
      const baseName = this.sanitizeSegment(path.basename(originalName || 'file', path.extname(originalName || ''))) || 'asset';
      const suffix = crypto.randomBytes(4).toString('hex');
      const fileName = `${baseName}-${suffix}.${ext}`;
      const cleanFolder = this.sanitizeRelPath(folder || '');
      relKey = cleanFolder ? `${cleanFolder}/${fileName}` : fileName;
    }

    const absPath = this.resolveSafeAbsolutePath(relKey);
    await fsp.mkdir(path.dirname(absPath), { recursive: true });
    await fsp.writeFile(absPath, buffer);

    const dimensions = mimeType.startsWith('image/') && !mimeType.includes('svg')
      ? parseImageDimensions(buffer)
      : { width: null, height: null };

    const publicUrl = this.buildPublicUrl(relKey);

    return {
      publicId: relKey,
      storagePath: publicUrl,
      secureUrl: publicUrl,
      thumbnailUrl: publicUrl,
      mimeType: mimeType || (ext === 'pdf' ? 'application/pdf' : `image/${ext}`),
      fileSize: buffer.length,
      extension: ext,
      format: ext,
      dimensions,
      checksum,
      provider: 'local',
      resourceType: ext === 'pdf' ? 'raw' : 'image',
    };
  }

  async replaceFile({ buffer, publicId, originalName = '', mimeType = '' }) {
    if (!Buffer.isBuffer(buffer) || !publicId) {
      throw new Error('Buffer and publicId are required to replace file.');
    }

    const absPath = this.resolveSafeAbsolutePath(publicId);
    await fsp.mkdir(path.dirname(absPath), { recursive: true });
    await fsp.writeFile(absPath, buffer);

    const ext = this.inferExtension(originalName || publicId, mimeType);
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    const dimensions = mimeType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)
      ? parseImageDimensions(buffer)
      : { width: null, height: null };

    const publicUrl = this.buildPublicUrl(publicId);
    return {
      publicId,
      storagePath: publicUrl,
      secureUrl: publicUrl,
      thumbnailUrl: publicUrl,
      fileSize: buffer.length,
      extension: ext,
      format: ext,
      dimensions,
      checksum,
      provider: 'local',
    };
  }

  async renameAsset(oldPublicId, newPublicId) {
    if (!oldPublicId || !newPublicId) return null;
    const oldExt = path.extname(oldPublicId);
    const targetKey = path.extname(newPublicId) ? newPublicId : `${newPublicId}${oldExt}`;
    const oldAbs = this.resolveSafeAbsolutePath(oldPublicId);
    const newAbs = this.resolveSafeAbsolutePath(targetKey);

    if (fs.existsSync(oldAbs)) {
      await fsp.mkdir(path.dirname(newAbs), { recursive: true });
      await fsp.rename(oldAbs, newAbs);
    }

    const publicUrl = this.buildPublicUrl(targetKey);
    return {
      publicId: targetKey,
      secureUrl: publicUrl,
      storagePath: publicUrl,
      thumbnailUrl: publicUrl,
    };
  }

  async moveAsset(oldPublicId, newPublicId) {
    return this.renameAsset(oldPublicId, newPublicId);
  }

  async deleteFile(_storagePath, _thumbnailPath = null, publicId = null) {
    const key = publicId || (typeof _storagePath === 'string' && _storagePath.startsWith(`${this.publicPrefix}/`)
      ? decodeURIComponent(_storagePath.slice(this.publicPrefix.length + 1))
      : null);
    if (!key) return { result: 'not_found' };

    try {
      const absPath = this.resolveSafeAbsolutePath(key);
      if (fs.existsSync(absPath)) {
        await fsp.unlink(absPath);
        return { result: 'ok' };
      }
    } catch (err) {
      logger.warn(`[LocalStorageProvider] deleteFile skipped (${key}): ${err.message}`);
    }
    return { result: 'not_found' };
  }

  async deleteResources(publicIds = []) {
    const results = {};
    for (const id of publicIds || []) {
      results[id] = await this.deleteFile(null, null, id);
    }
    return { deleted: results };
  }

  async generateThumbnail(publicId) {
    if (!publicId) return '';
    return this.buildPublicUrl(publicId);
  }

  async getImageMetadata(publicId) {
    try {
      const absPath = this.resolveSafeAbsolutePath(publicId);
      const buf = await fsp.readFile(absPath);
      const dims = parseImageDimensions(buf);
      const ext = path.extname(absPath).replace(/^\./, '').toLowerCase();
      return { width: dims.width, height: dims.height, format: ext, bytes: buf.length };
    } catch {
      return null;
    }
  }

  async getStat(storagePath) {
    try {
      const key = typeof storagePath === 'string' && storagePath.startsWith(`${this.publicPrefix}/`)
        ? decodeURIComponent(storagePath.slice(this.publicPrefix.length + 1))
        : storagePath;
      const absPath = this.resolveSafeAbsolutePath(key);
      return await fsp.stat(absPath);
    } catch {
      return null;
    }
  }

  async createFolder(folderPath) {
    const clean = this.sanitizeRelPath(folderPath);
    if (!clean) return { path: '' };
    const absPath = this.resolveSafeAbsolutePath(clean);
    await fsp.mkdir(absPath, { recursive: true });
    return { path: clean };
  }

  async deleteFolder(folderPath) {
    const clean = this.sanitizeRelPath(folderPath);
    if (!clean) return { deleted: false };
    try {
      const absPath = this.resolveSafeAbsolutePath(clean);
      if (fs.existsSync(absPath)) {
        await fsp.rmdir(absPath);
        return { deleted: true };
      }
    } catch (err) {
      logger.warn(`[LocalStorageProvider] deleteFolder skipped (${clean}): ${err.message}`);
    }
    return { deleted: false };
  }

  async getAllFolders() {
    const folders = [];
    const walk = async (dir, relBase = '') => {
      let entries = [];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of entries) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
        folders.push({ name: ent.name, path: rel });
        await walk(path.join(dir, ent.name), rel);
      }
    };
    await walk(this.rootDir);
    return folders;
  }
}

module.exports = LocalStorageProvider;
