'use strict';

const mongoose = require('mongoose');
const logger = require('./logger');

/**
 * Execute an async callback inside a MongoDB Multi-Document ACID Transaction.
 * Automatically falls back to non-transactional execution when connected to a
 * standalone MongoDB instance (e.g. mongodb-memory-server or non-replSet local dev).
 *
 * @template T
 * @param {(session: import('mongoose').ClientSession | null) => Promise<T>} workFn
 * @returns {Promise<T>}
 */
async function runInTransaction(workFn) {
  if (mongoose.connection.readyState !== 1) {
    return workFn(null);
  }

  let session = null;
  try {
    session = await mongoose.startSession();
  } catch (err) {
    logger.debug(`[dbTransaction] Could not start session, running without TX: ${err.message}`);
    return workFn(null);
  }

  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (err) {
    const msg = String(err?.message || '');
    const isUnsupportedStandalone =
      err?.code === 20 ||
      err?.codeName === 'IllegalOperation' ||
      /Transaction numbers are only allowed on a replica set/i.test(msg) ||
      /sessions are not supported/i.test(msg);

    if (isUnsupportedStandalone) {
      logger.debug('[dbTransaction] Standalone MongoDB detected — falling back to non-transactional execution.');
      return workFn(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}

module.exports = { runInTransaction };
