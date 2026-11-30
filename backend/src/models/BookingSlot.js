import mongoose from 'mongoose';

/**
 * One document = one claimed time slot of one room on one date.
 *
 * The UNIQUE index on (roomId, date, slot) is what makes double booking impossible:
 * two overlapping bookings would need to claim the same slot, and the database refuses
 * the second insert no matter how many requests arrive at the same instant.
 *
 * `slot` is the slot's start as minutes since midnight (e.g. 09:30 -> 570).
 * Slots are only held by pending and approved bookings; every other status releases them.
 */
const bookingSlotSchema = new mongoose.Schema({
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  date: { type: Date, required: true },
  slot: { type: Number, required: true, min: 0, max: 1439 },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
  createdAt: { type: Date, default: Date.now },
});

bookingSlotSchema.index({ roomId: 1, date: 1, slot: 1 }, { unique: true });
bookingSlotSchema.index({ bookingId: 1 });
// Housekeeping: claims for dates that are long past are no longer needed.
bookingSlotSchema.index({ date: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

const BookingSlot = mongoose.model('BookingSlot', bookingSlotSchema);

export default BookingSlot;
