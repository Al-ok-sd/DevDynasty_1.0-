// Central room availability service. The ONE place that decides whether a room is free for a date and time range.
// Pure functions: no React, no storage. Used by the booking UI, booking data operations and academic scheduling.
//
// A room is reserved by (all compared with real minute intervals, start < otherEnd && otherStart < end):
//   - an academic class occurrence (status scheduled / rescheduled, live schedule, effective room/date/time)
//   - a regular booking that is pending or approved
//   - optionally the legacy demo timetable (random background occupancy of the mock data, booking UI only)
// A room is blocked entirely while its status is maintenance or unavailable.
// Cancelled / completed / inactive occurrences never reserve anything, so cancelling or moving a class releases the room.
import { ACTIVE_OCC, DAY_NAMES, atTime, effective, fmt12, maps, scheduleLive, toMin } from './academic.js';
import { HOURS, fromISO } from './time.js';

export const RESERVING_BOOKING = ['pending', 'approved'];
export const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;
export const longDate = (iso) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const fmtMin = (m) => fmt12(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
export const rangeMin = (a, b) => `${fmtMin(a)} to ${fmtMin(b)}`;
export const dayOfWeek = (iso) => DAY_NAMES[fromISO(iso).getDay()];

// ctx = { bookings: Booking[], academic: { semesters, schedules, occurrences } | null }. A bare bookings array is accepted too.
export const asCtx = (c) => (Array.isArray(c) ? { bookings: c, academic: null } : { bookings: c?.bookings ?? [], academic: c?.academic ?? null });

// ---------- legacy demo timetable (kept so the mock rooms still look lived-in) ----------
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const bgCache = new Map();
// Deterministic "background" occupancy (mock timetabled classes / other users). Not a real reservation.
export function backgroundBlocks(room, date) {
  const key = `${room.id}|${date}`;
  if (bgCache.has(key)) return bgCache.get(key);
  const r = rng(hashStr(key));
  const last = HOURS[HOURS.length - 1] + 1;
  const blocks = [];
  let h = HOURS[0];
  while (h < last) {
    if (r() < room.busy) {
      const end = Math.min(h + 1 + Math.floor(r() * 3), last);
      blocks.push({ start: h, end, source: 'bg' });
      h = end + (r() < 0.5 ? 0 : 1);
    } else h++;
  }
  bgCache.set(key, blocks);
  return blocks;
}

// ---------- indexes (cached per immutable store / bookings array, so repeated calls stay cheap) ----------
const academicCache = new WeakMap();
// Live occurrences grouped by 'roomId|date' and by date. Only occurrences that really reserve a room are included.
function academicIndex(store) {
  const hit = academicCache.get(store);
  if (hit) return hit;
  const byRoom = new Map();
  const byDate = new Map();
  const { sch, sem } = maps(store);
  const holidays = new Map(store.semesters.map((s) => [s.id, new Set((s.holidays ?? []).map((h) => h.date))]));
  for (const o of store.occurrences) {
    if (!ACTIVE_OCC.includes(o.status)) continue; // cancelled, completed and inactive classes release the room
    const schedule = sch.get(o.scheduleId);
    if (!scheduleLive(schedule, sem)) continue;
    const e = effective(o);
    const semester = sem.get(o.semesterId ?? schedule.semesterId);
    if (semester) {
      if (e.date < semester.startDate || e.date > semester.endDate) continue; // outside the semester
      if (!o.override?.date && holidays.get(semester.id)?.has(e.date)) continue; // holiday
    }
    const r = {
      kind: 'academic', id: o.id, occurrence: o, scheduleId: o.scheduleId, roomId: e.roomId, date: e.date,
      startMin: toMin(e.startTime), endMin: toMin(e.endTime), startTime: e.startTime, endTime: e.endTime,
      courseCode: o.courseCode, courseName: o.courseName, batch: o.batch, section: o.section,
      teacherId: e.teacherId, teacherName: e.teacherName, status: o.status,
      label: `${o.courseCode}, Batch ${o.batch}-${o.section}`,
    };
    const k = `${r.roomId}|${r.date}`;
    if (!byRoom.has(k)) byRoom.set(k, []);
    byRoom.get(k).push(r);
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  }
  const idx = { byRoom, byDate };
  academicCache.set(store, idx);
  return idx;
}

const bookingCache = new WeakMap();
function bookingIndex(list) {
  const hit = bookingCache.get(list);
  if (hit) return hit;
  const idx = new Map();
  for (const b of list) {
    if (b.kind === 'academic' || !RESERVING_BOOKING.includes(b.status)) continue;
    const k = `${b.roomId}|${b.date}`;
    if (!idx.has(k)) idx.set(k, []);
    idx.get(k).push(b);
  }
  bookingCache.set(list, idx);
  return idx;
}

// Every live academic class on a date, in any room (used for teacher and batch clash checks).
export const academicOn = (ctx, date) => {
  const { academic } = asCtx(ctx);
  return academic ? academicIndex(academic).byDate.get(date) ?? [] : [];
};

// ---------- reservations ----------
// opts: { room, userId, includeDemoTimetable, ignoreBookingId, ignoreOccurrence(occ) }
export function reservationsFor(roomId, date, ctx, opts = {}) {
  const c = asCtx(ctx);
  const key = `${roomId}|${date}`;
  const out = [];
  if (c.academic) {
    for (const r of academicIndex(c.academic).byRoom.get(key) ?? []) {
      if (!opts.ignoreOccurrence?.(r.occurrence)) out.push(r);
    }
  }
  for (const b of bookingIndex(c.bookings).get(key) ?? []) {
    if (opts.ignoreBookingId === b.id) continue;
    out.push({
      kind: 'booking', id: b.id, booking: b, roomId, date, startMin: toMin(b.start), endMin: toMin(b.end),
      status: b.status, mine: !!opts.userId && b.userId === opts.userId, label: b.purpose ?? b.id,
    });
  }
  if (opts.includeDemoTimetable && opts.room) {
    for (const g of backgroundBlocks(opts.room, date)) {
      out.push({ kind: 'demo', id: `demo-${g.start}`, roomId, date, startMin: g.start * 60, endMin: g.end * 60, label: 'Timetabled use' });
    }
  }
  return out.sort((a, b) => a.startMin - b.startMin);
}

// ---------- availability ----------
export function roomStatusIssue(room) {
  if (!room) return { kind: 'missing', reason: 'missing', message: 'Room not found.' };
  if (room.status === 'maintenance') return { kind: 'maintenance', reason: 'maintenance', message: `${room.name} is under maintenance and cannot be reserved.` };
  if (room.status === 'unavailable' || room.status === 'inactive') return { kind: 'unavailable', reason: 'offline', message: `${room.name} is currently unavailable.` };
  return null;
}

export function describeReservation(r) {
  const when = `${longDate(r.date)}, from ${rangeMin(r.startMin, r.endMin)}`;
  if (r.kind === 'academic') return `This room is reserved for ${r.courseCode} (${r.courseName}) on ${when}.`;
  if (r.kind === 'booking') return r.mine ? `You already have booking ${r.id} for this room on ${when}.` : `This room is already booked on ${when}.`;
  return `This room is occupied on ${when}.`;
}
export const SUGGESTION = 'Please choose another time or another room.';

// req: { room, date, startMin, endMin }. Returns { available, reason, message, suggestion, conflict, conflicts }.
// `reason`: 'maintenance' | 'offline' | 'missing' | 'class' | 'booking' | 'busy'.
// opts: { userId, includeDemoTimetable, ignoreBookingId, ignoreOccurrence, checkRoomStatus = true }
export function checkRoomAvailability(req, ctx, opts = {}) {
  const { room, date, startMin, endMin } = req;
  const conflicts = [];
  if (opts.checkRoomStatus !== false) {
    const issue = roomStatusIssue(room);
    if (issue) conflicts.push(issue);
  }
  if (room && !conflicts.some((c) => c.kind === 'missing')) {
    for (const r of reservationsFor(room.id, date, ctx, { ...opts, room })) {
      if (!overlaps(startMin, endMin, r.startMin, r.endMin)) continue;
      conflicts.push({ ...r, reason: r.kind === 'academic' ? 'class' : r.kind === 'booking' ? 'booking' : 'busy', message: describeReservation(r) });
    }
  }
  // academic classes are reported first, then bookings, then the demo timetable
  const rank = { missing: 0, maintenance: 0, unavailable: 0, academic: 1, booking: 2, demo: 3 };
  conflicts.sort((a, b) => rank[a.kind] - rank[b.kind]);
  const first = conflicts[0];
  return {
    available: !first, conflicts, conflict: first ?? null, reason: first?.reason ?? null,
    message: first?.message ?? '', suggestion: first && first.kind !== 'missing' ? SUGGESTION : '',
  };
}

// Upcoming classes that still hold a room (shown to admins before they put a room into maintenance or delete it).
export function upcomingClassCount(roomId, academic, now) {
  if (!academic) return 0;
  let n = 0;
  for (const [k, list] of academicIndex(academic).byRoom) {
    if (!k.startsWith(`${roomId}|`)) continue;
    for (const r of list) if (atTime(r.date, r.startTime) > now) n++;
  }
  return n;
}

// Classes and bookings that hold a room on a day (for read-only displays such as "Scheduled classes today").
export const classesOn = (roomId, date, ctx) => reservationsFor(roomId, date, ctx).filter((r) => r.kind === 'academic');
