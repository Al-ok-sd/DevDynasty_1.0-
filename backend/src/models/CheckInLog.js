import mongoose from 'mongoose';

export const CHECKIN_RESULTS = Object.freeze(['granted', 'denied']);

// Append-only record of EVERY room-QR check-in attempt (successful or not).
// The room token is never stored here; tokenFingerprint is a short hash prefix used to correlate attempts.
const checkInLogSchema = new mongoose.Schema(
  {
    result: { type: String, enum: CHECKIN_RESULTS, required: true },
    reason: { type: String, required: true, maxlength: 60 }, // internal reason code, e.g. TOKEN_ALREADY_USED

    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', default: null },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // booking owner
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // the logged-in user who attempted the check-in

    tokenFingerprint: { type: String, maxlength: 16, default: null },
    ipAddress: { type: String, maxlength: 64, default: null },
    userAgent: { type: String, maxlength: 500, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

checkInLogSchema.index({ createdAt: -1 });
checkInLogSchema.index({ result: 1, createdAt: -1 });
checkInLogSchema.index({ bookingId: 1, createdAt: -1 });
checkInLogSchema.index({ roomId: 1, createdAt: -1 });
checkInLogSchema.index({ ownerId: 1, createdAt: -1 });
checkInLogSchema.index({ verifiedBy: 1, createdAt: -1 });

const CheckInLog = mongoose.model('CheckInLog', checkInLogSchema);

export default CheckInLog;
