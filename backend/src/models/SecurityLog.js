import mongoose from 'mongoose';

export const SECURITY_ACTIONS = Object.freeze([
  'login_success',
  'login_failed',
  'logout',
  'user_registered',
  'email_verified',
  'email_verification_failed',
  'otp_resent',
  'password_reset_requested',
  'password_reset_completed',
  'password_change_failed',
  'password_changed',
  'profile_updated',
  'room_created',
  'room_updated',
  'room_deactivated',
  'room_deleted',
  'room_maintenance_started',
  'room_maintenance_ended',
  'user_status_changed',
  'user_role_changed',
  'booking_created',
  'booking_approved',
  'booking_rejected',
  'booking_cancelled',
  'booking_no_show',
  'qr_scanned',
  'room_identified',
  'qr_invalid',
  'booking_verification_failed',
  'checkin_success',
  'checkin_duplicate',
  'room_qr_generated',
  'room_qr_regenerated',
  'room_qr_status_changed',
  // legacy (per-booking QR passes, removed): kept so old log entries stay valid
  'qr_generated',
  'qr_verified',
  'qr_verification_failed',
  'unauthorized_access',
]);

// Used by the admin security monitor to group related actions.
export const SECURITY_ACTION_GROUPS = Object.freeze({
  login_success: ['login_success'],
  login_failed: ['login_failed'],
  booking: ['booking_created', 'booking_approved', 'booking_rejected', 'booking_cancelled', 'booking_no_show'],
  qr: [
    'qr_scanned', 'room_identified', 'qr_invalid', 'booking_verification_failed', 'checkin_success', 'checkin_duplicate',
    'room_qr_generated', 'room_qr_regenerated', 'room_qr_status_changed',
    'qr_generated', 'qr_verified', 'qr_verification_failed',
  ],
  unauthorized: ['unauthorized_access'],
  account: [
    'user_registered', 'email_verified', 'email_verification_failed', 'otp_resent',
    'password_reset_requested', 'password_reset_completed', 'password_change_failed',
    'password_changed', 'profile_updated', 'logout',
  ],
  admin: [
    'room_created', 'room_updated', 'room_deactivated', 'room_deleted',
    'room_maintenance_started', 'room_maintenance_ended', 'user_status_changed', 'user_role_changed',
  ],
});

export const SECURITY_LOG_STATUSES = Object.freeze(['success', 'failure', 'warning']);

const securityLogSchema = new mongoose.Schema(
  {
    // Optional: failed logins and anonymous requests have no known user.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    action: {
      type: String,
      required: [true, 'Action is required'],
      enum: { values: SECURITY_ACTIONS, message: '{VALUE} is not a valid security action' },
    },

    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },

    ipAddress: { type: String, trim: true, maxlength: 64, default: null },

    userAgent: { type: String, trim: true, maxlength: 500, default: null },

    status: {
      type: String,
      enum: { values: SECURITY_LOG_STATUSES, message: '{VALUE} is not a valid log status' },
      default: 'success',
    },
  },
  // Logs are append-only, so there is no updatedAt.
  { timestamps: { createdAt: true, updatedAt: false } }
);

// ---- Indexes ----
securityLogSchema.index({ userId: 1, createdAt: -1 });
securityLogSchema.index({ action: 1, createdAt: -1 });
securityLogSchema.index({ status: 1, createdAt: -1 });
securityLogSchema.index({ ipAddress: 1, createdAt: -1 }); // spot repeated failed logins per IP
// Optional retention (auto-delete after 1 year) - enable if you need it:
// securityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

const SecurityLog = mongoose.model('SecurityLog', securityLogSchema);

export default SecurityLog;
