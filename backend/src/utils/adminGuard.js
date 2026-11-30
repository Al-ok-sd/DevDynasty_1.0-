import crypto from 'crypto';
import SystemLock from '../models/SystemLock.js';
import ApiError from './ApiError.js';

const LEASE_MS = 15 * 1000; // a crashed server cannot hold the lock longer than this
const ATTEMPTS = 10;
const WAIT_MS = 150;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isDuplicateKeyError = (error) => error?.code === 11000 || error?.cause?.code === 11000;

/**
 * Runs `work` while holding a global "administrator changes" lock.
 *
 * "At least one active administrator must remain" is a rule about SEVERAL documents, so two admins
 * acting at the same moment (for example deactivating each other) could otherwise both pass the check
 * and leave zero admins. Serialising these changes closes that gap, with or without transactions.
 */
export const withNamedGuard = async (lockName, work) => {
  const owner = crypto.randomUUID();
  let acquired = false;

  for (let attempt = 0; attempt < ATTEMPTS && !acquired; attempt += 1) {
    const now = new Date();
    try {
      const lock = await SystemLock.findOneAndUpdate(
        { name: lockName, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
        { $set: { lockedUntil: new Date(now.getTime() + LEASE_MS), owner } },
        { upsert: true, new: true }
      );
      acquired = lock?.owner === owner;
    } catch (error) {
      // The lock document exists and is held by someone else, so the upsert collided on its unique name.
      if (!isDuplicateKeyError(error)) throw error;
    }
    if (!acquired) await sleep(WAIT_MS);
  }

  if (!acquired) {
    const isAdminGuard = lockName === 'admin-guard';
    throw new ApiError(
      409,
      isAdminGuard ? 'Another administrator change is in progress. Please try again.' : 'Another change is in progress. Please try again.',
      null,
      isAdminGuard ? 'ADMIN_GUARD_BUSY' : 'SYSTEM_GUARD_BUSY'
    );
  }

  try {
    return await work();
  } finally {
    await SystemLock.updateOne({ name: lockName, owner }, { $set: { lockedUntil: null, owner: null } });
  }
};

export const withAdminGuard = (work) => withNamedGuard('admin-guard', work);
