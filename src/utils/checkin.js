// Room check-in rules (MOCK). Each room has one fixed QR code on its door that opens /checkin/<roomId>.
// The user then confirms with their booking ID. This is a demonstration, not real access control.
import { CHECKIN_GRACE_MIN, pad } from './time.js';
import { checkInOpens, effectiveStatus, graceEnd, startOf } from './bookings.js';

export const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const roomQrUrl = (roomId) => `${typeof window !== 'undefined' ? window.location.origin : ''}/checkin/${roomId}`;

// Accepts a full URL or just a path containing /checkin/<ROOM-ID>.
export function parseRoomQr(text) {
  const m = /\/checkin\/([A-Za-z0-9-]+)/.exec(String(text));
  return m ? m[1].toUpperCase() : null;
}

const deny = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

export function evaluateCheckIn({ roomId, bookingId, userId, bookings, now, getRoom }) {
  const id = bookingId.trim().toUpperCase();
  // Academic classes are official timetable entries: they never use QR check-in and are never released for a missing check-in.
  if (id.startsWith('OCC-')) return deny('academic', 'Academic classes do not use QR check-in. They stay reserved until an administrator or the teacher cancels them.');
  const b = bookings.find((x) => x.id.toUpperCase() === id);
  if (!b) return deny('not_found', 'No booking found with that ID. Check your confirmation and try again.');
  if (b.userId !== userId) return deny('not_yours', 'This booking ID is not linked to your account.');
  if (b.roomId !== roomId) return deny('wrong_room', `This booking is for ${getRoom(b.roomId)?.name ?? b.roomId}, not this room.`, { booking: b });

  if (b.status === 'pending') return deny('pending', 'Your booking is still awaiting approval, so you cannot check in yet.', { booking: b });
  if (b.status === 'rejected') return deny('rejected', 'This booking request was rejected.', { booking: b });
  if (b.status === 'cancelled') return deny('cancelled', b.note || 'This booking was cancelled.', { booking: b });
  if (b.checkedInAt) return { ok: true, already: true, booking: b };

  const opens = checkInOpens(b);
  const closes = graceEnd(b);
  if (now >= closes || effectiveStatus(b, now) === 'cancelled') {
    return deny('late', `Too late. Check-in closed at ${hhmm(closes)} (${CHECKIN_GRACE_MIN} minutes after the start time) and the booking is cancelled automatically.`, { booking: b, noShow: true });
  }
  if (now < opens) {
    return deny('early', `Too early. Check-in opens at ${hhmm(opens)}, ${CHECKIN_GRACE_MIN} minutes before your booking starts.`, { booking: b, opens });
  }
  return { ok: true, booking: b };
}

// One-line check-in state for a booking (used in lists).
export function checkInState(b, now) {
  if (b.status === 'pending') return { label: 'Awaiting approval', tone: 'warning', open: false };
  if (b.checkedInAt) return { label: `Checked in ${hhmm(new Date(b.checkedInAt))}`, tone: 'success', open: false };
  const opens = checkInOpens(b);
  const closes = graceEnd(b);
  if (now < opens) return { label: `Check-in opens ${hhmm(opens)}`, tone: 'neutral', open: false };
  if (now < closes) return { label: `Check-in OPEN until ${hhmm(closes)}`, tone: 'success', open: true };
  return { label: 'Check-in closed', tone: 'danger', open: false };
}

export { startOf };
