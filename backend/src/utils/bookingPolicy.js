// Pure booking-time rules (no database, no env). Settings are passed in so this is easy to test.
import { toMinutes } from './timeSlots.js';

/** The real moment a booking time happens, given the campus UTC offset. */
export const instantFor = (date, minutes, offsetMinutes) =>
  new Date(date.getTime() + (minutes - offsetMinutes) * 60 * 1000);

/** Today's campus calendar date as UTC midnight (comparable with Booking.date). */
export const localToday = (now, offsetMinutes) => {
  const local = new Date(now.getTime() + offsetMinutes * 60 * 1000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
};

/** Start minutes of every slot a booking occupies, e.g. 09:00-10:30 -> [540, 570, 600]. */
export const listSlotStarts = (startTime, endTime, slotMinutes) => {
  const slots = [];
  for (let minute = toMinutes(startTime); minute < toMinutes(endTime); minute += slotMinutes) {
    slots.push(minute);
  }
  return slots;
};

/**
 * Returns null when the requested window is acceptable, otherwise { code, message }.
 * settings: { slotMinutes, maxDurationMinutes, maxAdvanceDays, openMinutes, closeMinutes, offsetMinutes }
 */
export const evaluateBookingWindow = ({ date, startTime, endTime }, settings, now = new Date()) => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);

  if (end <= start) {
    return { code: 'INVALID_TIME_RANGE', message: 'End time must be later than start time' };
  }
  if (start % settings.slotMinutes !== 0 || end % settings.slotMinutes !== 0) {
    return {
      code: 'INVALID_SLOT_ALIGNMENT',
      message: `Times must align to ${settings.slotMinutes}-minute slots (for example 09:00 or 09:${String(settings.slotMinutes).padStart(2, '0')})`,
    };
  }
  if (end - start > settings.maxDurationMinutes) {
    return {
      code: 'DURATION_EXCEEDED',
      message: `A booking cannot be longer than ${settings.maxDurationMinutes} minutes`,
    };
  }
  if (start < settings.openMinutes || end > settings.closeMinutes) {
    return { code: 'OUTSIDE_OPERATING_HOURS', message: 'The requested time is outside operating hours' };
  }
  if (instantFor(date, start, settings.offsetMinutes) <= now) {
    return { code: 'BOOKING_IN_PAST', message: 'Booking start time must be in the future' };
  }
  const lastAllowed = localToday(now, settings.offsetMinutes).getTime() + settings.maxAdvanceDays * 86400000;
  if (date.getTime() > lastAllowed) {
    return {
      code: 'TOO_FAR_AHEAD',
      message: `Bookings can be made at most ${settings.maxAdvanceDays} days in advance`,
    };
  }
  return null;
};
