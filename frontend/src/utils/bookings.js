import { startsIn } from './format.js';
import { rangeCheckMinutes, conflictMessage } from './availability.js';
import { CHECKIN_GRACE_MIN, DAY_MS, MAX_DAYS, MAX_HOURS, addDays, durationLabel, fmtDate, fromISO, minutesOf, stamp, toISO } from './time.js';

export const startOf = (b) => stamp(b.date, b.start);
export const endOf = (b) => stamp(b.date, b.end);

export const NOSHOW_NOTE = `Auto-cancelled: no check-in within ${CHECKIN_GRACE_MIN} minutes of the start time.`;
export const graceEnd = (b) => new Date(startOf(b).getTime() + CHECKIN_GRACE_MIN * 60000);
export const checkInOpens = (b) => new Date(startOf(b).getTime() - CHECKIN_GRACE_MIN * 60000);

// An approved booking nobody checked in to by start + grace is a no-show and gets released.
export const isNoShow = (b, now = new Date()) => b.status === 'approved' && !b.checkedInAt && now >= graceEnd(b);

// Derived status: no-shows and unapproved requests whose start+grace has passed are 'cancelled';
// checked-in approved bookings become 'completed' once they end.
export function effectiveStatus(b, now = new Date()) {
  if (b.status === 'no_show') return 'cancelled';
  if (isNoShow(b, now)) return 'cancelled';
  if (b.status === 'approved' && endOf(b) <= now) return 'completed';
  if (b.status === 'pending' && now >= graceEnd(b)) return 'cancelled';
  return b.status;
}

export const canCancel = (b, now = new Date()) =>
  (b.status === 'pending' || b.status === 'approved') && startOf(b) > now;

export const STATUS_META = {
  pending: { label: 'Pending Approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

// Admin rules: decide pending requests that have not ended; cancel live bookings that have not ended.
export const adminCanDecide = (b, now = new Date()) => b.status === 'pending' && now < graceEnd(b);
export const adminCanCancel = (b, now = new Date()) => (b.status === 'pending' || b.status === 'approved') && endOf(b) > now;

export const CATEGORIES = [
  { key: 'upcoming', label: 'Upcoming', test: (s) => s === 'pending' || s === 'approved' },
  { key: 'pending', label: 'Pending Approval', test: (s) => s === 'pending' },
  { key: 'approved', label: 'Approved', test: (s) => s === 'approved' },
  { key: 'completed', label: 'Completed', test: (s) => s === 'completed' },
  { key: 'cancelled', label: 'Cancelled', test: (s) => s === 'cancelled' },
  { key: 'rejected', label: 'Rejected', test: (s) => s === 'rejected' },
];

export const nextId = (bookings) =>
  `BK-${1 + bookings.reduce((m, b) => Math.max(m, parseInt(b.id.slice(3), 10) || 0), 1000)}`;

export function validateBookingForm(f, room, { bookings, userId, now }) {
  const e = {};
  const today = toISO(now);
  if (!f.date) e.date = 'Select a booking date.';
  else if (f.date < today) e.date = 'Date cannot be in the past.';
  else if (f.date > toISO(addDays(now, MAX_DAYS))) e.date = `Bookings open up to ${MAX_DAYS} days ahead.`;

  if (f.start === '') e.start = 'Select a start time.';
  if (f.end === '') e.end = 'Select an end time.';
  const s = f.start === '' ? NaN : minutesOf(f.start);
  const en = f.end === '' ? NaN : minutesOf(f.end);
  if (!e.start && !e.end) {
    if (en <= s) e.end = 'End time must be after start time.';
    else if (en - s > MAX_HOURS * 60) e.end = `Maximum ${durationLabel(MAX_HOURS * 60)} per booking.`;
  }
  if (!e.date && !e.start && !e.end) {
    const r = rangeCheckMinutes(room, f.date, s, en, bookings, userId, now);
    if (!r.free) e.range = conflictMessage(r);
  }

  const purpose = f.purpose.trim();
  if (purpose.length < 5) e.purpose = 'Describe the purpose (min 5 characters).';
  else if (purpose.length > 120) e.purpose = 'Keep it under 120 characters.';

  const n = Number(f.participants);
  if (!Number.isInteger(n) || n < 1) e.participants = 'Enter at least 1 participant.';
  else if (n > room.capacity) e.participants = `Maximum capacity is ${room.capacity}.`;
  return e;
}

export function timeAgo(iso, now = new Date()) {
  const m = Math.round((now - new Date(iso)) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 14) return `${d} days ago`;
  return `${Math.round(d / 7)} weeks ago`;
}

export function buildStats(list, now) {
  const eff = list.map((b) => effectiveStatus(b, now));
  const count = (...s) => eff.filter((x) => s.includes(x)).length;
  const total = list.length;
  const upcoming = count('pending', 'approved');
  const completed = count('completed');
  const cancelled = count('cancelled');
  const month = toISO(now).slice(0, 7);
  const thisMonth = list.filter((b) => b.date.startsWith(month)).length;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  const next = list
    .filter((_, i) => eff[i] === 'pending' || eff[i] === 'approved')
    .sort((a, b) => startOf(a) - startOf(b))[0];

  return [
    { id: 'total', label: 'TOTAL BOOKINGS', value: total, note: `${thisMonth} this month`, fill: total ? 100 : 0, tone: 'crimson' },
    {
      id: 'upcoming', label: 'UPCOMING RESERVATIONS', value: upcoming, tone: 'ember', fill: pct(upcoming),
      note: next ? `Next starts in ${startsIn(startOf(next)).toLowerCase()}` : 'Nothing scheduled',
    },
    { id: 'completed', label: 'COMPLETED BOOKINGS', value: completed, note: `${pct(completed)}% completion rate`, fill: pct(completed), tone: 'ok' },
    { id: 'cancelled', label: 'CANCELLED BOOKINGS', value: cancelled, note: `${pct(cancelled)}% cancellation rate`, fill: pct(cancelled), tone: 'warn' },
  ];
}

export function weeklySeries(list, now) {
  const today = fromISO(toISO(now));
  const weeks = Array.from({ length: 8 }, (_, k) => ({
    label: addDays(today, -((7 - k) * 7 + 6)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    bookings: 0,
    hours: 0,
  }));
  list.forEach((b) => {
    const s = effectiveStatus(b, now);
    if (s !== 'approved' && s !== 'completed') return;
    const daysAgo = Math.round((today - fromISO(b.date)) / DAY_MS);
    if (daysAgo < 0) return;
    const k = 7 - Math.floor(daysAgo / 7);
    if (k < 0) return;
    weeks[k].bookings += 1;
    weeks[k].hours += (minutesOf(b.end) - minutesOf(b.start)) / 60;
  });
  return weeks;
}

export function recentRooms(list, now, getRoom, limit = 4) {
  const map = new Map();
  list.forEach((b) => {
    const s = effectiveStatus(b, now);
    if (s === 'cancelled' || s === 'rejected') return;
    const cur = map.get(b.roomId) ?? { roomId: b.roomId, times: 0, last: b.date };
    cur.times += 1;
    if (b.date > cur.last) cur.last = b.date;
    map.set(b.roomId, cur);
  });
  return [...map.values()]
    .sort((a, b) => (a.last < b.last ? 1 : -1))
    .slice(0, limit)
    .map((r) => ({ ...r, room: getRoom(r.roomId) }))
    .filter((r) => r.room);
}

export function activityFeed(list, now, getRoom, limit = 5) {
  return [...list]
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, limit)
    .map((b) => {
      const room = getRoom(b.roomId)?.name ?? b.roomId;
      const s = effectiveStatus(b, now);
      const when = `${fmtDate(b.date)}, ${b.start}-${b.end}`;
      const map = {
        approved: ['booked', `Booked ${room}`],
        pending: ['pending', `Requested ${room}`],
        completed: ['completed', 'Booking completed'],
        cancelled: ['cancelled', 'Booking cancelled'],
        rejected: ['rejected', 'Request rejected'],
      };
      const [type, title] = s === 'approved' && b.checkedInAt ? ['checkin', `Checked in: ${room}`] : map[s];
      return { id: b.id, type, title, detail: type === 'completed' || type === 'cancelled' || type === 'rejected' ? `${room}, ${when}` : when, time: timeAgo(b.updatedAt, now) };
    });
}
