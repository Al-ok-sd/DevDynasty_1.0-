import mongoose from 'mongoose';

// A tiny lease-based lock (see utils/adminGuard.js). One document per lock name.
const systemLockSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  lockedUntil: { type: Date, default: null },
  owner: { type: String, default: null },
});

const SystemLock = mongoose.model('SystemLock', systemLockSchema);

export default SystemLock;
