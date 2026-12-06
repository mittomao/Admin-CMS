'use strict';

const path = require('path');
const crypto = require('crypto');
const logger = require('../../utils/logger');
const env = require('../../config/env');
const { parseImageDimensions } = require('./imageDimensions');

/**
 * Zero-dependency S3-Compatible Storage Provider (AWS Signature V4 via node:crypto + Node 20+ fetch)
 * Works seamlessly with:
 *  - MinIO in Docker (docker-compose.yml -> http://127.0.0.1:9000)
 *  - Cloudflare R2
 *  - AWS S3
 *  - DigitalOcean Spaces
 *
 * Serves URLs cleanly via Express proxy at /media/* (Approach A) so database URLs
 * never hardcode localhost:9000 and remain portable across Dev / Staging / Production.
 */
class S3StorageProvider {
  constructor(config = {}) {
    this.providerName = 's3';
    this.endpoint = (config.endpoint || env.S3_ENDPOINT || '').replace(/\/+$/, '');
    this.region = config.region || env.S3_REGION || 'us-east-1';
    this.bucket = config.bucket || env.S3_BUCKET || 'treecraft-media';
    this.accessKey = config.accessKey || env.S3_ACCESS_KEY || '';
    this.secretKey = config.secretKey || env.S3_SECRET_KEY || '';
    this.forcePathStyle = config.forcePathStyle !== undefined ? config.forcePathStyle : env.S3_FORCE_PATH_STYLE;
    this.publicPrefix = (config.publicPrefix || env.MEDIA_PUBLIC_PREFIX || '/media').replace(/\/+$/, '');
    this.folder = config.folder || '';

    logger.info(`[S3StorageProvider] Initialized for endpoint: ${this.endpoint}, bucket: ${this.bucket} (URL prefix: ${this.publicPrefix})`);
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

  sanitizeKey(relPath) {
    return String(relPath || '')
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .map((seg) => this.sanitizeSegment(seg))
      .filter(Boolean)
      .join('/');
  }

  encodeKeyPath(key) {
    return String(key || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
  }

  buildPublicUrl(objectKey) {
    return `${this.publicPrefix}/${this.encodeKeyPath(objectKey)}`;
  }

  buildRequestUrl(objectKey = '', query = '') {
    const encodedKey = objectKey ? `/${this.encodeKeyPath(objectKey)}` : '';
    const qs = query ? `?${query}` : '';
    if (this.forcePathStyle) {
      return `${this.endpoint}/${encodeURIComponent(this.bucket)}${encodedKey}${qs}`;
    }
    const u = new URL(this.endpoint);
    return `${u.protocol}//${this.bucket}.${u.host}${encodedKey}${qs}`;
  }

  sha256Hex(data) {
    return crypto.createHash('sha256').update(data || '').digest('hex');
  }

  hmacSha256(key, data) {
    return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
  }

  /**
   * Sign an S3 HTTP request using AWS Signature Version 4
   */
  signRequest({ method, url, headers = {}, payload = '' }) {
    const parsed = new URL(url);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = this.sha256Hex(payload);

    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      if (v !== undefined && v !== null) {
        normalizedHeaders[k.toLowerCase()] = String(v).trim();
      }
    }
    normalizedHeaders.host = parsed.host;
    normalizedHeaders['x-amz-date'] = amzDate;
    normalizedHeaders['x-amz-content-sha256'] = payloadHash;

    const sortedKeys = Object.keys(normalizedHeaders).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${normalizedHeaders[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');

    // Canonical query string (sorted by parameter name)
    const queryPairs = [];
    parsed.searchParams.forEach((val, key) => {
      queryPairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(val)}`);
    });
    queryPairs.sort();
    const canonicalQuery = queryPairs.join('&');

    const canonicalRequest = [
      method.toUpperCase(),
      parsed.pathname || '/',
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = this.hmacSha256(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = this.hmacSha256(kDate, this.region);
    const kService = this.hmacSha256(kRegion, 's3');
    const kSigning = this.hmacSha256(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

    const authHeader = `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return {
      ...normalizedHeaders,
      authorization: authHeader,
    };
  }

  async s3Fetch({ method, objectKey = '', query = '', headers = {}, body = undefined }) {
    const url = this.buildRequestUrl(objectKey, query);
    const payloadForSig = body instanceof Uint8Array || Buffer.isBuffer(body) || typeof body === 'string' ? body : '';
    const signedHeaders = this.signRequest({
      method,
      url,
      headers,
      payload: payloadForSig,
    });
    // Node fetch sets Host automatically from URL
    delete signedHeaders.host;

    return fetch(url, {
      method,
      headers: signedHeaders,
      body: method === 'GET' || method === 'HEAD' || method === 'DELETE' ? undefined : body,
    });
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
    const contentType = mimeType || (ext === 'pdf' ? 'application/pdf' : `image/${ext}`);
    const checksum = this.sha256Hex(buffer);

    let objectKey = '';
    if (publicId) {
      const cleanPid = this.sanitizeKey(publicId);
      objectKey = path.extname(cleanPid) ? cleanPid : `${cleanPid}.${ext}`;
    } else {
      const baseName = this.sanitizeSegment(path.basename(originalName || 'file', path.extname(originalName || ''))) || 'asset';
      const suffix = crypto.randomBytes(4).toString('hex');
      const fileName = `${baseName}-${suffix}.${ext}`;
      const cleanFolder = this.sanitizeKey(folder || '');
      objectKey = cleanFolder ? `${cleanFolder}/${fileName}` : fileName;
    }

    const res = await this.s3Fetch({
      method: 'PUT',
      objectKey,
      headers: {
        'content-type': contentType,
        'cache-control': 'public, max-age=31536000, immutable',
      },
      body: buffer,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`[S3StorageProvider] Upload failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const dimensions = contentType.startsWith('image/') && !contentType.includes('svg')
      ? parseImageDimensions(buffer)
      : { width: null, height: null };

    const publicUrl = this.buildPublicUrl(objectKey);

    return {
      publicId: objectKey,
      storagePath: publicUrl,
      secureUrl: publicUrl,
      thumbnailUrl: publicUrl,
      mimeType: contentType,
      fileSize: buffer.length,
      extension: ext,
      format: ext,
      dimensions,
      checksum,
      provider: 's3',
      resourceType: ext === 'pdf' ? 'raw' : 'image',
    };
  }

  async replaceFile({ buffer, publicId, originalName = '', mimeType = '' }) {
    if (!Buffer.isBuffer(buffer) || !publicId) {
      throw new Error('Buffer and publicId are required to replace file.');
    }
    return this.saveFile({ buffer, originalName: originalName || publicId, mimeType, publicId });
  }

  async renameAsset(oldPublicId, newPublicId) {
    if (!oldPublicId || !newPublicId) return null;
    const oldExt = path.extname(oldPublicId);
    const targetKey = path.extname(newPublicId) ? newPublicId : `${newPublicId}${oldExt}`;

    const copySource = `/${encodeURIComponent(this.bucket)}/${this.encodeKeyPath(oldPublicId)}`;
    const copyRes = await this.s3Fetch({
      method: 'PUT',
      objectKey: targetKey,
      headers: {
        'x-amz-copy-source': copySource,
      },
      body: '',
    });

    if (!copyRes.ok) {
      const errText = await copyRes.text().catch(() => copyRes.statusText);
      throw new Error(`[S3StorageProvider] Rename/copy failed (${copyRes.status}): ${errText.slice(0, 200)}`);
    }

    if (oldPublicId !== targetKey) {
      await this.deleteFile(null, null, oldPublicId);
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
      const res = await this.s3Fetch({ method: 'DELETE', objectKey: key });
      if (res.ok || res.status === 204 || res.status === 404) {
        return { result: 'ok' };
      }
    } catch (err) {
      logger.warn(`[S3StorageProvider] deleteFile skipped (${key}): ${err.message}`);
    }
    return { result: 'not_found' };
  }

  async deleteResources(publicIds = []) {
    const deleted = {};
    for (const id of publicIds || []) {
      deleted[id] = await this.deleteFile(null, null, id);
    }
    return { deleted };
  }

  async generateThumbnail(publicId) {
    if (!publicId) return '';
    return this.buildPublicUrl(publicId);
  }

  async getImageMetadata(publicId) {
    try {
      const res = await this.s3Fetch({ method: 'HEAD', objectKey: publicId });
      if (!res.ok) return null;
      const bytes = parseInt(res.headers.get('content-length') || '0', 10);
      const ext = path.extname(publicId).replace(/^\./, '').toLowerCase();
      return { width: null, height: null, format: ext, bytes };
    } catch {
      return null;
    }
  }

  async getStat(storagePath) {
    const key = typeof storagePath === 'string' && storagePath.startsWith(`${this.publicPrefix}/`)
      ? decodeURIComponent(storagePath.slice(this.publicPrefix.length + 1))
      : storagePath;
    return this.getImageMetadata(key);
  }

  /**
   * Fetch raw object response for Express /media/* proxy streaming
   */
  async getObjectResponse(objectKey, ifNoneMatch = '') {
    const headers = {};
    if (ifNoneMatch) headers['if-none-match'] = ifNoneMatch;
    return this.s3Fetch({
      method: 'GET',
      objectKey,
      headers,
    });
  }

  async createFolder(folderPath) {
    // S3/MinIO uses virtual folder prefixes; MongoDB Item tree tracks folders
    return { path: this.sanitizeKey(folderPath) };
  }

  async deleteFolder(folderPath) {
    return { deleted: true, path: this.sanitizeKey(folderPath) };
  }

  async getAllFolders() {
    return [];
  }
}

module.exports = S3StorageProvider;
