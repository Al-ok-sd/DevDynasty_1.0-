import mongoose from 'mongoose';

export const TOKEN_PURPOSES = Object.freeze(['email_verification', 'password_reset']);

// Stores ONLY hashes of email OTPs and password-reset tokens.
// One active record per (user, purpose); MongoDB deletes expired records automatically.
const verificationTokenSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: TOKEN_PURPOSES, required: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0, min: 0 },
  lastSentAt: { type: Date, default: Date.now },
});

verificationTokenSchema.index({ userId: 1, purpose: 1 }, { unique: true });
verificationTokenSchema.index({ purpose: 1, tokenHash: 1 });
verificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const VerificationToken = mongoose.model('VerificationToken', verificationTokenSchema);

export default VerificationToken;
