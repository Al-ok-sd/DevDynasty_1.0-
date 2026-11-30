// Academic scheduling: pure helpers (dates, occurrences, conflict detection). No React, no storage.
import { addDays, fmtDate, fromISO, pad, toISO } from './time.js';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = DAY_NAMES.map((d) => d.slice(0, 3));
export const ACTIVE_OCC = ['scheduled', 'rescheduled']; // statuses that still occupy a room
export const CANCEL_REASONS = ['Illness', 'Family emergency', 'Official duty or conference', 'Exam or another class', 'Other'];

export const OCC_STATUS = {
  scheduled: { label: 'Scheduled', tone: 'success' },
  rescheduled: { label: 'Rescheduled', tone: 'warning' },
  completed: { label: 'Completed', tone: 'neutral' },
  cancelled_by_teacher: { label: 'Cancelled by Teacher', tone: 'danger' },
  cancelled_by_admin: { label: 'Cancelled by Admin', tone: 'danger' },
  inactive: { label: 'Schedule inactive', tone: 'neutral' },
};
export const SCHEDULE_STATUS = {
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Inactive', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};
export const SEMESTER_STATUS = {
  active: { label: 'Active', tone: 'success' },
  upcoming: { label: 'Upcoming', tone: 'warning' },
  completed: { label: 'Completed', tone: 'neutral' },
  inactive: { label: 'Inactive', tone: 'danger' },
};

// ---------- time & date ----------
export const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? '');
export const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && toISO(fromISO(d)) === d;
export const toMin = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const fmt12 = (t) => {
  if (!isTime(t)) return '-';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
};
export const range12 = (a, b) => `${fmt12(a)} - ${fmt12(b)}`;
export const timeOverlap = (a1, a2, b1, b2) => toMin(a1) < toMin(b2) && toMin(b1) < toMin(a2);
export const atTime = (date, time) => {
  const d = fromISO(date);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};
export const dayName = (iso) => DAY_NAMES[fromISO(iso).getDay()];
export const fmtDay = (iso) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// ---------- occurrences ----------
// An occurrence stores its original values plus an optional `override` (room, teacher, date/time) for one-off changes.
export function effective(occ) {
  const o = occ.override ?? {};
  return {
    date: o.date ?? occ.date,
    startTime: o.startTime ?? occ.startTime,
    endTime: o.endTime ?? occ.endTime,
    roomId: o.roomId ?? occ.roomId,
    teacherId: o.teacherId ?? occ.teacherId,
    teacherName: o.teacherName ?? occ.teacherName,
    teacherStaffId: o.teacherStaffId ?? occ.teacherStaffId,
  };
}
export const occStart = (occ) => { const e = effective(occ); return atTime(e.date, e.startTime); };
export const occEnd = (occ) => { const e = effective(occ); return atTime(e.date, e.endTime); };

export const scheduleLive = (schedule, semMap) => !!schedule && schedule.status === 'active' && semMap.get(schedule.semesterId)?.status !== 'inactive';
export const maps = (store) => ({
  sch: new Map(store.schedules.map((s) => [s.id, s])),
  sem: new Map(store.semesters.map((s) => [s.id, s])),
});

// Status to display: derives "completed" / "inactive" without rewriting stored history.
export function occStatus(occ, now, schMap, semMap) {
  if (ACTIVE_OCC.includes(occ.status)) {
    if (!scheduleLive(schMap.get(occ.scheduleId), semMap)) return occEnd(occ) <= now ? 'completed' : 'inactive';
    if (occEnd(occ) <= now) return 'completed';
  }
  return occ.status;
}

// Untouched, not-yet-started occurrences can be regenerated safely. Everything else is history and is preserved.
export const isReplaceable = (occ, now) => occ.status === 'scheduled' && !occ.override && !occ.cancellation && occStart(occ) > now;

export const occId = (scheduleId, date) => `OCC-${scheduleId}-${date.replace(/-/g, '')}`;

// Dates a schedule teaches on: inside its range, on its weekdays, skipping holidays.
// Unless `fromStart`, classes that have already started are not generated (history is never invented).
export function datesFor(schedule, semester, now, fromStart = false) {
  const holidays = new Set((semester?.holidays ?? []).map((h) => h.date));
  const out = [];
  const end = fromISO(schedule.endDate);
  let d = fromISO(schedule.startDate);
  for (let i = 0; d <= end && i < 800; i++, d = addDays(d, 1)) {
    const iso = toISO(d);
    if (!schedule.days.includes(d.getDay()) || holidays.has(iso)) continue;
    if (!fromStart && atTime(iso, schedule.startTime) <= now) continue;
    out.push(iso);
  }
  return out;
}

export const histEntry = (actor, now, action, detail) => ({
  at: now.toISOString(), byId: actor?.id ?? 'system', byName: actor?.name ?? 'System', role: actor?.role ?? 'system', action, detail,
});

export function buildOccurrence(s, date, actor, now) {
  return {
    id: occId(s.id, date), scheduleId: s.id, semesterId: s.semesterId,
    courseName: s.courseName, courseCode: s.courseCode,
    teacherId: s.teacherId, teacherName: s.teacherName, teacherStaffId: s.teacherStaffId,
    roomId: s.roomId, batch: s.batch, section: s.section,
    date, startTime: s.startTime, endTime: s.endTime,
    status: 'scheduled', override: null, cancellation: null,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    history: [histEntry(actor, now, 'created', 'Occurrence generated from the recurring schedule')],
  };
}

// Existing occurrences always win, so generating twice never creates duplicates.
export function mergeOccurrences(existing, incoming) {
  const map = new Map(existing.map((o) => [o.id, o]));
  let added = 0;
  for (const o of incoming) {
    if (!map.has(o.id)) {
      map.set(o.id, o);
      added++;
    }
  }
  return { list: [...map.values()], added };
}

// ---------- conflicts ----------
const norm = (s) => String(s ?? '').trim().toLowerCase();

// items: [{ date, startTime, endTime, roomId, teacherId, teacherName, batch, section }]
// ctx: { occurrences, schedules, semesters, bookings, rooms, ignore }
export function detectConflicts(items, ctx) {
  const { occurrences, schedules, semesters, bookings = [], rooms, ignore = () => false } = ctx;
  const { sch, sem } = maps({ schedules, semesters });
  const roomName = (id) => rooms.find((r) => r.id === id)?.name ?? id;

  const byDate = new Map();
  for (const o of occurrences) {
    if (!ACTIVE_OCC.includes(o.status) || ignore(o) || !scheduleLive(sch.get(o.scheduleId), sem)) continue;
    const e = effective(o);
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push({ o, e });
  }
  const bookByDate = new Map();
  for (const b of bookings) {
    if (b.status !== 'pending' && b.status !== 'approved') continue;
    if (!bookByDate.has(b.date)) bookByDate.set(b.date, []);
    bookByDate.get(b.date).push(b);
  }

  const found = new Map();
  const add = (key, base, date) => {
    const cur = found.get(key);
    if (cur) cur.count++;
    else found.set(key, { ...base, firstDate: date, count: 1 });
  };

  for (const it of items) {
    for (const { o, e } of byDate.get(it.date) ?? []) {
      if (!timeOverlap(it.startTime, it.endTime, e.startTime, e.endTime)) continue;
      const other = `${o.courseCode} ${o.courseName} (Batch ${o.batch}-${o.section})`;
      const when = range12(e.startTime, e.endTime);
      if (e.roomId === it.roomId) add(`room:${o.scheduleId}`, { type: 'room', text: `${roomName(it.roomId)} is already used by ${other}, taught by ${e.teacherName}`, when }, it.date);
      if (it.teacherId && e.teacherId === it.teacherId) add(`teacher:${o.scheduleId}`, { type: 'teacher', text: `${it.teacherName} already teaches ${other} in ${roomName(e.roomId)}`, when }, it.date);
      if (norm(o.batch) === norm(it.batch) && norm(o.section) === norm(it.section)) add(`batch:${o.scheduleId}`, { type: 'batch', text: `Batch ${it.batch} Section ${it.section} already has ${o.courseCode} ${o.courseName} with ${e.teacherName} in ${roomName(e.roomId)}`, when }, it.date);
    }
    for (const b of bookByDate.get(it.date) ?? []) {
      if (b.roomId !== it.roomId || !timeOverlap(it.startTime, it.endTime, b.start, b.end)) continue;
      add(`booking:${b.id}`, { type: 'booking', text: `${roomName(it.roomId)} is reserved by booking ${b.id} (${b.userName}: ${b.purpose})`, when: range12(b.start, b.end) }, it.date);
    }
  }

  return [...found.values()].map((c) => {
    const more = c.count - 1;
    return { type: c.type, message: `${c.text} on ${fmtDate(c.firstDate)}, ${c.when}${more ? ` and ${more} more date${more > 1 ? 's' : ''}` : ''}.` };
  });
}

export function roomStatusConflict(room) {
  if (!room) return null;
  if (room.status === 'maintenance') return { type: 'room_status', message: `${room.name} is under maintenance and cannot be scheduled.` };
  if (room.status === 'unavailable') return { type: 'room_status', message: `${room.name} is currently unavailable.` };
  return null;
}

// ---------- field validation ----------
export function validateScheduleFields(f, { semester, users, rooms, mode = 'create', skipTeacherCheck = false }) {
  const e = [];
  const bad = (field, message) => e.push({ field, message });
  if (!f.courseName || f.courseName.trim().length < 3) bad('courseName', 'Enter the course name (min 3 characters).');
  if (!/^[A-Z]{2,5} ?\d{3,4}[A-Z]?$/i.test(f.courseCode ?? '')) bad('courseCode', 'Enter a course code like CSE 2203.');
  if (!f.teacherId) bad('teacherId', 'Select a teacher.');
  else if (!skipTeacherCheck) {
    const t = users.find((u) => u.id === f.teacherId);
    if (!t || t.role !== 'teacher') bad('teacherId', 'The selected user is not a teacher.');
    else if (t.status !== 'active') bad('teacherId', `${t.name}'s account is suspended.`);
  }
  if (!f.roomId) bad('roomId', 'Select a room.');
  else if (!rooms.some((r) => r.id === f.roomId)) bad('roomId', 'The selected room does not exist.');
  if (!String(f.batch ?? '').trim()) bad('batch', 'Enter the batch.');
  if (!String(f.section ?? '').trim()) bad('section', 'Enter the section.');
  if (!semester) bad('semesterId', 'Select a semester.');
  else if (mode === 'create' && !['active', 'upcoming'].includes(semester.status)) bad('semesterId', `${semester.name} is ${semester.status}. Choose an active or upcoming semester.`);
  else if (mode !== 'create' && semester.status === 'inactive') bad('semesterId', `${semester.name} is inactive.`);
  if (!Array.isArray(f.days) || !f.days.length || f.days.some((d) => !Number.isInteger(Number(d)) || d < 0 || d > 6)) bad('days', 'Select at least one class day.');
  if (!isTime(f.startTime)) bad('startTime', 'Enter a valid start time.');
  if (!isTime(f.endTime)) bad('endTime', 'Enter a valid end time.');
  if (isTime(f.startTime) && isTime(f.endTime) && toMin(f.endTime) <= toMin(f.startTime)) bad('endTime', 'End time must be after the start time.');
  else if (isTime(f.startTime) && isTime(f.endTime) && toMin(f.endTime) - toMin(f.startTime) < 15) bad('endTime', 'A class must last at least 15 minutes.');
  if (!isDate(f.startDate)) bad('startDate', 'Enter a valid start date.');
  if (!isDate(f.endDate)) bad('endDate', 'Enter a valid end date.');
  if (isDate(f.startDate) && isDate(f.endDate)) {
    if (f.endDate < f.startDate) bad('endDate', 'End date must be on or after the start date.');
    if (semester && (f.startDate < semester.startDate || f.endDate > semester.endDate)) {
      bad('startDate', `Dates must stay inside ${semester.name} (${fmtDate(semester.startDate)} to ${fmtDate(semester.endDate)}).`);
    }
  }
  if ((f.notes ?? '').length > 300) bad('notes', 'Keep notes under 300 characters.');
  return e;
}

// Semester name/year helpers (used by seeds)
export function semesterMeta(startISO) {
  const d = fromISO(startISO);
  const m = d.getMonth() + 1;
  const y = d.getFullYear();
  const season = m >= 9 ? 'Fall' : m >= 5 ? 'Summer' : 'Spring';
  return { name: `${season} ${y}`, academicYear: season === 'Fall' ? `${y}-${y + 1}` : `${y - 1}-${y}` };
}
