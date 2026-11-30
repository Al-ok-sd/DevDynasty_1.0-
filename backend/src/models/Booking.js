import crypto from 'crypto';
import mongoose from 'mongoose';

export const BOOKING_STATUSES = Object.freeze([
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'completed',
  'no_show',
]);

// Statuses that occupy a room slot. Rejected/cancelled/etc. free the slot.
export const CHECKIN_STATUSES = Object.freeze(['pending', 'checked_in', 'no_show']);

export const ACTIVE_BOOKING_STATUSES = Object.freeze(['pending', 'approved']);

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/; // 24-hour "HH:mm"

const generateBookingId = () =>
  `BK-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();

// Keep only the calendar date (UTC midnight) so day-based queries are exact.
// Clients should send date-only values such as "2026-12-01".
const normalizeDate = (value) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value; // let Mongoose report the cast error
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
};

// One entry per status change: the permanent history of a booking.
const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    note: { type: String, maxlength: 300, default: null },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      immutable: true,
      default: generateBookingId,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },

    // References Room._id (not the human-readable Room.roomId code).
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: [true, 'Room is required'],
    },

    date: {
      type: Date,
      required: [true, 'Booking date is required'],
      set: normalizeDate,
    },

    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [TIME_REGEX, 'Start time must be in HH:mm (24-hour) format'],
    },

    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: [TIME_REGEX, 'End time must be in HH:mm (24-hour) format'],
    },

    purpose: {
      type: String,
      required: [true, 'Purpose is required'],
      trim: true,
      minlength: [3, 'Purpose must be at least 3 characters'],
      maxlength: [500, 'Purpose cannot exceed 500 characters'],
    },

    participants: {
      type: Number,
      required: [true, 'Number of participants is required'],
      min: [1, 'At least 1 participant is required'],
      validate: { validator: Number.isInteger, message: 'Participants must be a whole number' },
    },

    status: {
      type: String,
      enum: { values: BOOKING_STATUSES, message: '{VALUE} is not a valid booking status' },
      default: 'pending',
    },

    // Whether the user confirmed their presence: pending -> checked_in (QR check-in) or no_show (deadline missed).
    checkInStatus: { type: String, enum: CHECKIN_STATUSES, default: 'pending' },
    checkedInAt: { type: Date, default: null },

    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 300, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, maxlength: 300, default: null },

    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

// ---- Validation ----
bookingSchema.pre('validate', function checkTimeOrder() {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'End time must be later than start time');
  }
});

// ---- Indexes ----
// bookingId: unique index is created by `unique: true` above.
bookingSchema.index({ roomId: 1, date: 1, startTime: 1, endTime: 1 }); // conflict checks
bookingSchema.index({ userId: 1, date: -1 }); // "my bookings"
bookingSchema.index({ status: 1, date: 1 }); // admin queues, no-show/completion jobs

// ---- Statics ----
// Finds active bookings that overlap a requested slot (two slots overlap when
// existing.start < requested.end AND existing.end > requested.start).
bookingSchema.statics.findConflicts = function findConflicts(
  roomId,
  date,
  startTime,
  endTime,
  excludeBookingId = null
) {
  const filter = {
    roomId,
    date: normalizeDate(date),
    status: { $in: ACTIVE_BOOKING_STATUSES },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };
  if (excludeBookingId) filter._id = { $ne: excludeBookingId };
  return this.find(filter);
};

const Booking = mongoose.model('Booking', bookingSchema);

export default Booking;
