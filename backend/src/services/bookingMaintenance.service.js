import env from '../config/env.js';
import { bookingStartsAt, bookingEndsAt, bookingCheckInWindow } from '../config/bookingPolicy.js';
import Booking from '../models/Booking.js';
import BookingSlot from '../models/BookingSlot.js';
import { applyTransition } from './booking.service.js';
import { getLocalToday } from '../utils/dateTime.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

const BATCH_LIMIT = 1000;
const ORPHAN_MIN_AGE_MS = 5 * 60 * 1000;

/**
 * Housekeeping that keeps booking states and reserved slots accurate. Safe to run often, from
 * several servers at once, or by hand: every change is a conditional atomic update, so a booking can
 * never be processed twice and a booking that checked in meanwhile is never marked as no_show.
 *
 *  - approved + never checked in + check-in deadline passed -> no_show (checkInStatus no_show, slots released)
 *  - approved + checked in + ended                          -> completed
 *  - pending  + start time passed                           -> rejected (expired, slots released)
 *  - slot claims whose booking is no longer pending/approved are released
 */
export const runBookingMaintenance = async () => {
  const now = new Date();
  const summary = { completed: 0, noShows: 0, expiredPending: 0, orphanSlotsReleased: 0 };

  const candidates = await Booking.find({
    status: { $in: ['pending', 'approved'] },
    date: { $lte: getLocalToday() },
  })
    .sort({ date: 1 })
    .limit(BATCH_LIMIT)
    .select('bookingId userId status date startTime endTime checkedInAt');

  for (const booking of candidates) {
    const startsAt = bookingStartsAt(booking);
    const endsAt = bookingEndsAt(booking);
    const { closesAt } = bookingCheckInWindow(booking);

    if (booking.status === 'pending' && now >= startsAt) {
      const updated = await applyTransition({
        id: booking._id,
        fromStatuses: ['pending'],
        toStatus: 'rejected',
        note: 'Request expired: not reviewed before the start time',
        extraSet: { rejectedAt: now, rejectionReason: 'Request expired before it was reviewed' },
        releaseSlots: true,
      });
      if (updated) summary.expiredPending += 1;
      continue;
    }

    if (booking.status !== 'approved') continue;

    if (booking.checkedInAt) {
      if (now >= endsAt) {
        const updated = await applyTransition({
          id: booking._id,
          fromStatuses: ['approved'],
          toStatus: 'completed',
          note: 'Completed',
          extraFilter: { checkedInAt: { $ne: null } },
          releaseSlots: true,
        });
        if (updated) summary.completed += 1;
      }
      continue;
    }

    // Check-in deadline passed and nobody checked in -> no_show.
    if (now > closesAt) {
      const updated = await applyTransition({
        id: booking._id,
        fromStatuses: ['approved'],
        toStatus: 'no_show',
        note: `No check-in before the deadline (${env.checkIn.graceMinutes} minutes after the start time)`,
        extraFilter: { checkedInAt: null }, // never mark someone who checked in meanwhile
        extraSet: { checkInStatus: 'no_show' },
        releaseSlots: true,
      });
      if (updated) {
        summary.noShows += 1;
        await logSecurityEvent({
          userId: booking.userId,
          action: 'booking_no_show',
          description: `Booking ${booking.bookingId} marked as no_show: check-in deadline passed without a check-in`,
          status: 'warning',
        });
      }
    }
  }

  summary.orphanSlotsReleased = await releaseOrphanedSlots();
  return summary;
};

// Safety net: frees claims that belong to bookings that are no longer pending/approved
// (for example after a crash between two writes on a server without transactions).
const releaseOrphanedSlots = async () => {
  const cutoff = new Date(Date.now() - ORPHAN_MIN_AGE_MS);
  const claimedIds = await BookingSlot.distinct('bookingId', {
    date: { $gte: getLocalToday() },
    createdAt: { $lt: cutoff },
  });
  if (claimedIds.length === 0) return 0;

  const stillActive = await Booking.distinct('_id', {
    _id: { $in: claimedIds },
    status: { $in: ['pending', 'approved'] },
  });
  const activeSet = new Set(stillActive.map(String));
  const orphans = claimedIds.filter((id) => !activeSet.has(String(id)));
  if (orphans.length === 0) return 0;

  const result = await BookingSlot.deleteMany({ bookingId: { $in: orphans } });
  return result.deletedCount ?? 0;
};

// ---- background scheduler ----
let timer = null;
let running = false;

const safeRun = async () => {
  if (running) return;
  running = true;
  try {
    const summary = await runBookingMaintenance();
    const changed = Object.values(summary).some((count) => count > 0);
    if (changed) console.log('Booking maintenance:', summary);
  } catch (error) {
    console.error('Booking maintenance failed:', error.message);
  } finally {
    running = false;
  }
};

export const startBookingMaintenance = () => {
  const minutes = env.booking.maintenanceIntervalMinutes;
  if (!minutes) {
    console.log('Booking maintenance scheduler disabled (use POST /api/bookings/maintenance/run)');
    return;
  }
  safeRun();
  timer = setInterval(safeRun, minutes * 60 * 1000);
  timer.unref();
};

export const stopBookingMaintenance = () => {
  if (timer) clearInterval(timer);
  timer = null;
};
