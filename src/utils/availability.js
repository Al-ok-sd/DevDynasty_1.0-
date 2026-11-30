// Booking-UI view of room availability. Thin layer over the central service in roomAvailability.js, so the Room Explorer,
// room details, calendars, dashboards, analytics and booking validation all share one calculation.
// `ctx` is the availability context from useBookings(): { bookings, academic }. A bare bookings array also works.
import { HOURS, hourLabel, minuteLabel, stamp, stampH } from './time.js';
import { checkRoomAvailability, reservationsFor, SUGGESTION } from './roomAvailability.js';

export { backgroundBlocks } from './roomAvailability.js';

// state: 'free' | 'busy' | 'mine' | 'past' | 'closed'
// kind (when not free): 'academic' | 'booking' | 'demo'; `reservation` holds the details of what occupies the slot.
export function daySlots(room, date, ctx, userId, now) {
  // maintenance / unavailable rooms cannot be booked at all
  if (room.status && room.status !== 'available') return HOURS.map((hour) => ({ hour, state: 'closed' }));
  const list = reservationsFor(room.id, date, ctx, { room, userId, includeDemoTimetable: true });
  return HOURS.map((hour) => {
    if (stampH(date, hour) <= now) return { hour, state: 'past' };
    const from = hour * 60;
    const hits = list.filter((r) => r.startMin < from + 60 && from < r.endMin); // real minute overlap with the hour cell
    // classes first, then real bookings (so "mine" shows correctly), then the demo timetable
    const hit = hits.find((r) => r.kind === 'academic') ?? hits.find((r) => r.kind === 'booking') ?? hits[0];
    if (!hit) return { hour, state: 'free' };
    return {
      hour, state: hit.kind === 'booking' && hit.mine ? 'mine' : 'busy', kind: hit.kind, label: hit.label,
      reservation: hit, booking: hit.booking,
    };
  });
}

export const freeHours = (room, date, ctx, userId, now) =>
  daySlots(room, date, ctx, userId, now).filter((s) => s.state === 'free').map((s) => s.hour);

// Minute-precision range check used by booking forms. reason: 'maintenance' | 'offline' | 'closed' | 'past' | 'class' | 'busy'
export function rangeCheckMinutes(room, date, s, e, ctx, userId, now) {
  if (room.status === 'maintenance') return { free: false, reason: 'maintenance' };
  if (room.status === 'unavailable') return { free: false, reason: 'offline' };
  const open = HOURS[0] * 60;
  const close = (HOURS[HOURS.length - 1] + 1) * 60;
  if (s < open || e > close) return { free: false, conflictHour: Math.floor(s / 60), reason: 'closed' };
  if (stamp(date, minuteLabel(s)) <= now) return { free: false, conflictHour: Math.floor(s / 60), reason: 'past' };
  const res = checkRoomAvailability({ room, date, startMin: s, endMin: e }, ctx, { userId, includeDemoTimetable: true, checkRoomStatus: false });
  if (res.available) return { free: true };
  const c = res.conflict;
  return {
    free: false, reason: res.reason === 'class' ? 'class' : 'busy', conflict: c, message: res.message, suggestion: res.suggestion,
    conflictHour: Math.max(Math.floor(s / 60), Math.floor(c.startMin / 60)), label: c.label,
  };
}

export function rangeCheck(room, date, startHour, endHour, ctx, userId, now) {
  return rangeCheckMinutes(room, date, startHour * 60, endHour * 60, ctx, userId, now);
}

export const conflictMessage = (r) =>
  r.reason === 'class'
    ? `${r.message} ${r.suggestion || SUGGESTION}`
    : r.reason === 'maintenance'
    ? 'This room is under maintenance and cannot be booked.'
    : r.reason === 'offline'
    ? 'This room is currently unavailable for booking.'
    : r.reason === 'closed'
    ? 'Outside operating hours (08:00-20:00).'
    : r.reason === 'past'
    ? 'This time has already started or passed.'
    : `Conflict: overlaps an existing booking at ${hourLabel(r.conflictHour)}.`;
