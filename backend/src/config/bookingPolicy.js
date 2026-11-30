import env from './env.js';
import { toMinutes } from '../utils/timeSlots.js';
import { evaluateBookingWindow, instantFor } from '../utils/bookingPolicy.js';
import { computeCheckInWindow } from '../utils/checkInPolicy.js';

export const policySettings = () => ({
  slotMinutes: env.booking.slotMinutes,
  maxDurationMinutes: env.booking.maxDurationMinutes,
  maxAdvanceDays: env.booking.maxAdvanceDays,
  openMinutes: toMinutes(env.booking.openTime),
  closeMinutes: toMinutes(env.booking.closeTime),
  offsetMinutes: env.localUtcOffsetMinutes,
});

export const checkBookingWindow = (input, now = new Date()) =>
  evaluateBookingWindow(input, policySettings(), now);

// Real start / end moments of a stored booking.
export const bookingStartsAt = (booking) =>
  instantFor(new Date(booking.date), toMinutes(booking.startTime), env.localUtcOffsetMinutes);
export const bookingEndsAt = (booking) =>
  instantFor(new Date(booking.date), toMinutes(booking.endTime), env.localUtcOffsetMinutes);

// { opensAt, closesAt } for a stored booking, from the configured early / grace minutes.
export const bookingCheckInWindow = (booking) =>
  computeCheckInWindow({
    startsAt: bookingStartsAt(booking),
    endsAt: bookingEndsAt(booking),
    earlyMinutes: env.checkIn.earlyMinutes,
    graceMinutes: env.checkIn.graceMinutes,
  });
