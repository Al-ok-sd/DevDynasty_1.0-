import mongoose from 'mongoose';

let transactionsSupported = null;

// MongoDB transactions need a replica set or a sharded cluster (Atlas always qualifies).
// A standalone local mongod does not support them.
export const supportsTransactions = async () => {
  if (transactionsSupported !== null) return transactionsSupported;

  const admin = mongoose.connection.db.admin();
  let info;
  try {
    info = await admin.command({ hello: 1 });
  } catch {
    info = await admin.command({ isMaster: 1 }); // MongoDB older than 4.4.2
  }
  transactionsSupported = Boolean(info.setName || info.msg === 'isdbgrid');
  return transactionsSupported;
};

// Mongoose options for an optional session.
export const withSession = (session) => (session ? { session } : {});

/**
 * Runs work(session) inside a transaction when the server supports it (automatically retried on
 * transient errors), otherwise runs work(null). Callers must handle cleanup themselves when
 * session is null, because nothing is rolled back automatically in that mode.
 */
export const runInTransaction = async (work) => {
  if (!(await supportsTransactions())) return work(null);

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};
