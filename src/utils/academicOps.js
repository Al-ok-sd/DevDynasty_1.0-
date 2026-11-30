// Academic scheduling: store operations. Each op is (store, args, env) -> { ok, store, ... } | { ok: false, error }.
// env = { now, actor: { id, name, role }, bookings, rooms, users }.
// Permissions are checked here, inside the data operations, not just in the UI. (Frontend simulation only.)
import {
  ACTIVE_OCC, CANCEL_REASONS, atTime, buildOccurrence, datesFor, effective, histEntry, isDate, isReplaceable,
  isTime, maps, mergeOccurrences, occEnd, occStart, scheduleLive, toMin, validateScheduleFields,
} from './academic.js';
import { detectConflicts, roomStatusConflict } from './scheduleConflicts.js';
import { addDays, fmtDate, fromISO, toISO } from './time.js';

export const EMPTY_STORE = { version: 1, semesters: [], schedules: [], occurrences: [] };

const fail = (error, extra = {}) => ({ ok: false, error, ...extra });
const needRole = (actor, roles) =>
  actor && roles.includes(actor.role) ? null : { ok: false, denied: true, error: `Permission denied: ${actor?.role ?? 'guest'} accounts cannot perform this action.` };
const nextId = (list, prefix) => `${prefix}-${1 + list.reduce((m, x) => Math.max(m, parseInt(String(x.id).slice(prefix.length + 1), 10) || 0), 1000)}`;
const replaceIn = (list, item) => list.map((x) => (x.id === item.id ? item : x));
const SCHEDULE_FIELDS = ['courseName', 'courseCode', 'teacherName', 'roomId', 'batch', 'section', 'days', 'startTime', 'endTime', 'startDate', 'endDate', 'notes'];

// ================= schedules =================
export function normalizeSchedule(f, env) {
  const t = env.users.find((u) => u.id === f.teacherId);
  return {
    courseName: (f.courseName ?? '').trim(),
    courseCode: (f.courseCode ?? '').trim().toUpperCase().replace(/\s+/g, ' '),
    teacherId: f.teacherId ?? '',
    teacherName: t?.name ?? f.teacherName ?? '',
    teacherStaffId: t?.studentId ?? f.teacherStaffId ?? '',
    roomId: f.roomId ?? '',
    batch: String(f.batch ?? '').trim(),
    section: String(f.section ?? '').trim().toUpperCase(),
    semesterId: f.semesterId ?? '',
    days: [...new Set((f.days ?? []).map(Number))].sort(),
    startTime: f.startTime, endTime: f.endTime, startDate: f.startDate, endDate: f.endDate,
    notes: (f.notes ?? '').trim(),
  };
}

// Field errors first, then room-status and clash checks against every live class and regular booking.
export function validateSchedule(clean, store, env, opts = {}) {
  const semester = store.semesters.find((s) => s.id === clean.semesterId);
  const errors = validateScheduleFields(clean, { semester, users: env.users, rooms: env.rooms, mode: opts.mode ?? 'create', skipTeacherCheck: opts.skipTeacherCheck });
  const conflicts = [];
  if (!errors.length) {
    const rs = roomStatusConflict(env.rooms.find((r) => r.id === clean.roomId));
    if (rs) conflicts.push(rs);
    const items = datesFor(clean, semester, env.now).map((date) => ({
      date, startTime: clean.startTime, endTime: clean.endTime, roomId: clean.roomId,
      teacherId: clean.teacherId, teacherName: clean.teacherName, batch: clean.batch, section: clean.section,
    }));
    if (!items.length && !opts.allowEmpty) {
      errors.push({ field: 'startDate', message: 'No class dates remain in this range. Classes that have already started and holidays are skipped.' });
    } else {
      conflicts.push(...detectConflicts(items, { store, bookings: env.bookings, rooms: env.rooms, ignore: opts.ignore }));
    }
  }
  return { errors, conflicts, ok: !errors.length && !conflicts.length };
}
const failValidation = (v) => fail(v.errors[0]?.message ?? v.conflicts[0]?.message ?? 'Validation failed.', { errors: v.errors, conflicts: v.conflicts });

export function previewSchedule(store, { input, scheduleId, scope = 'all', fromDate }, env) {
  const clean = normalizeSchedule(input, env);
  const mode = scheduleId ? 'update' : 'create';
  let ignore;
  if (scheduleId) {
    const old = store.schedules.find((s) => s.id === scheduleId);
    if (scope === 'future' && isDate(fromDate) && old && fromDate > old.startDate) {
      clean.startDate = fromDate;
      ignore = (o) => o.scheduleId === scheduleId && o.date >= fromDate && isReplaceable(o, env.now);
    } else ignore = (o) => o.scheduleId === scheduleId && isReplaceable(o, env.now);
  }
  return validateSchedule(clean, store, env, { mode, ignore, allowEmpty: mode === 'update' && scope === 'all' });
}

export function createSchedule(store, input, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const clean = normalizeSchedule(input, env);
  const v = validateSchedule(clean, store, env, { mode: 'create' });
  if (!v.ok) return failValidation(v);
  const semester = store.semesters.find((s) => s.id === clean.semesterId);
  const schedule = {
    ...clean, id: nextId(store.schedules, 'SCH'), status: 'active', revision: 1,
    createdAt: env.now.toISOString(), updatedAt: env.now.toISOString(), createdBy: env.actor.id,
    history: [histEntry(env.actor, env.now, 'created', `Schedule created for ${semester.name}`)],
  };
  const occs = datesFor(schedule, semester, env.now).map((date) => buildOccurrence(schedule, date, env.actor, env.now));
  const merged = mergeOccurrences(store.occurrences, occs);
  return {
    ok: true, schedule, created: merged.added,
    store: { ...store, schedules: [...store.schedules, schedule], occurrences: merged.list },
    message: `Created schedule ${schedule.id} (${schedule.courseCode}, ${merged.added} classes)`,
  };
}

// Regenerate only the untouched upcoming occurrences of a schedule. Past, cancelled and overridden ones are kept.
function rebuildUpcoming(store, schedule, semester, env) {
  const prev = new Map(store.occurrences.map((o) => [o.id, o]));
  const keep = store.occurrences.filter((o) => o.scheduleId !== schedule.id || !isReplaceable(o, env.now));
  const fresh = datesFor(schedule, semester, env.now).map((date) => {
    const n = buildOccurrence(schedule, date, env.actor, env.now);
    const old = prev.get(n.id);
    return old && isReplaceable(old, env.now)
      ? { ...n, createdAt: old.createdAt, history: [...old.history, histEntry(env.actor, env.now, 'updated', 'Regenerated after the schedule changed')] }
      : n;
  });
  return mergeOccurrences(keep, fresh).list;
}

// scope 'all': update the schedule in place (upcoming classes regenerated, past ones preserved).
// scope 'future': end the current schedule the day before `fromDate` and start a new linked schedule from that date.
export function updateSchedule(store, { id, input, scope = 'all', fromDate }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const old = store.schedules.find((s) => s.id === id);
  if (!old) return fail('Schedule not found.');
  if (old.status === 'cancelled') return fail('Cancelled schedules cannot be edited.');
  const clean = normalizeSchedule(input, env);
  let mode = scope;
  if (scope === 'future') {
    if (!isDate(fromDate) || fromDate < toISO(env.now)) return fail('Choose a change date that is today or later.');
    if (fromDate <= old.startDate) mode = 'all';
    else clean.startDate = fromDate;
  }
  const ignore = mode === 'all'
    ? (o) => o.scheduleId === id && isReplaceable(o, env.now)
    : (o) => o.scheduleId === id && o.date >= fromDate && isReplaceable(o, env.now);
  const v = validateSchedule(clean, store, env, { mode: 'update', ignore, allowEmpty: mode === 'all' });
  if (!v.ok) return failValidation(v);

  const semester = store.semesters.find((s) => s.id === clean.semesterId);
  const changed = SCHEDULE_FIELDS.filter((k) => JSON.stringify(old[k]) !== JSON.stringify(clean[k]) && !(mode === 'future' && k === 'startDate'));

  if (mode === 'all') {
    const updated = {
      ...old, ...clean, updatedAt: env.now.toISOString(), revision: (old.revision ?? 1) + 1,
      history: [...old.history, histEntry(env.actor, env.now, 'updated', `Entire schedule updated (${changed.join(', ') || 'no field changes'}). Past classes preserved.`)],
    };
    return {
      ok: true, scope: 'all', schedule: updated,
      store: { ...store, schedules: replaceIn(store.schedules, updated), occurrences: rebuildUpcoming(store, updated, semester, env) },
      message: `Updated schedule ${id} (entire schedule)`,
    };
  }

  const newId = nextId(store.schedules, 'SCH');
  const truncated = {
    ...old, endDate: toISO(addDays(fromISO(fromDate), -1)), updatedAt: env.now.toISOString(),
    history: [...old.history, histEntry(env.actor, env.now, 'split', `Ended before ${fmtDate(fromDate)}; later classes moved to ${newId}`)],
  };
  const created = {
    ...clean, id: newId, status: old.status, revision: 1, splitFrom: id,
    createdAt: env.now.toISOString(), updatedAt: env.now.toISOString(), createdBy: env.actor.id,
    history: [histEntry(env.actor, env.now, 'created', `Created from ${id}; changes effective ${fmtDate(fromDate)} (${changed.join(', ') || 'no field changes'})`)],
  };
  const kept = store.occurrences.filter((o) => !(o.scheduleId === id && o.date >= fromDate && isReplaceable(o, env.now)));
  const occs = datesFor(created, semester, env.now).map((date) => buildOccurrence(created, date, env.actor, env.now));
  return {
    ok: true, scope: 'future', schedule: created, previous: truncated,
    store: { ...store, schedules: [...replaceIn(store.schedules, truncated), created], occurrences: mergeOccurrences(kept, occs).list },
    message: `Updated future classes of ${id} from ${fromDate}; new schedule ${newId}`,
  };
}

export function setScheduleStatus(store, { id, status }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const s = store.schedules.find((x) => x.id === id);
  if (!s) return fail('Schedule not found.');
  if (s.status === 'cancelled') return fail('Cancelled schedules cannot be changed.');
  if (!['active', 'inactive'].includes(status)) return fail('Invalid schedule status.');
  if (s.status === status) return fail(`Schedule is already ${status}.`);
  if (status === 'active') {
    const sem = store.semesters.find((x) => x.id === s.semesterId);
    if (sem?.status === 'inactive') return fail(`${sem.name} is inactive. Reactivate the semester first.`);
    const items = store.occurrences
      .filter((o) => o.scheduleId === id && ACTIVE_OCC.includes(o.status) && occStart(o) > env.now)
      .map((o) => itemOf(o, {}));
    const conflicts = detectConflicts(items, { store, bookings: env.bookings, rooms: env.rooms });
    const rs = roomStatusConflict(env.rooms.find((r) => r.id === s.roomId));
    if (rs) conflicts.push(rs);
    if (conflicts.length) return fail(`Cannot reactivate: ${conflicts[0].message}`, { conflicts });
  }
  const updated = {
    ...s, status, updatedAt: env.now.toISOString(),
    history: [...s.history, histEntry(env.actor, env.now, status === 'active' ? 'activated' : 'deactivated', status === 'active' ? 'Schedule reactivated' : 'Schedule deactivated. Rooms are released; past classes are kept.')],
  };
  return { ok: true, schedule: updated, store: { ...store, schedules: replaceIn(store.schedules, updated) }, message: `${status === 'active' ? 'Activated' : 'Deactivated'} schedule ${id}` };
}

// Cancels every upcoming class of the schedule. Past occurrences and all records are preserved.
export function cancelSchedule(store, { id, reason }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const s = store.schedules.find((x) => x.id === id);
  if (!s) return fail('Schedule not found.');
  if (s.status === 'cancelled') return fail('This schedule is already cancelled.');
  if (!reason?.trim()) return fail('Enter a reason for cancelling the schedule.');
  const at = env.now.toISOString();
  let count = 0;
  const occurrences = store.occurrences.map((o) => {
    if (o.scheduleId !== id || !ACTIVE_OCC.includes(o.status) || occStart(o) <= env.now) return o;
    count++;
    return {
      ...o, status: 'cancelled_by_admin', updatedAt: at,
      cancellation: { by: env.actor.id, byName: env.actor.name, role: 'admin', at, reason: reason.trim(), details: 'Entire recurring schedule cancelled' },
      history: [...o.history, histEntry(env.actor, env.now, 'cancelled_by_admin', `Schedule cancelled: ${reason.trim()}`)],
    };
  });
  const updated = {
    ...s, status: 'cancelled', cancelledAt: at, cancelReason: reason.trim(), updatedAt: at,
    history: [...s.history, histEntry(env.actor, env.now, 'cancelled', `Entire schedule cancelled (${count} upcoming classes): ${reason.trim()}`)],
  };
  return { ok: true, count, schedule: updated, store: { ...store, schedules: replaceIn(store.schedules, updated), occurrences }, severity: 'warning', message: `Cancelled schedule ${id} (${count} upcoming classes)` };
}

// ================= occurrences =================
const findOcc = (store, id) => store.occurrences.find((o) => o.id === id);
const itemOf = (occ, change) => {
  const e = { ...effective(occ), ...change };
  return { date: e.date, startTime: e.startTime, endTime: e.endTime, roomId: e.roomId, teacherId: e.teacherId, teacherName: e.teacherName, batch: occ.batch, section: occ.section };
};
const cleanOverride = (o) => {
  const keys = Object.keys(o).filter((k) => o[k] !== undefined);
  return keys.length ? Object.fromEntries(keys.map((k) => [k, o[k]])) : null;
};
const statusFor = (override) => (override && (override.date || override.startTime || override.endTime) ? 'rescheduled' : 'scheduled');

// Conflicts a one-off change (room, date/time, teacher) would create. Used for live previews and for the ops themselves.
export function previewOccurrenceChange(store, { id, change }, env) {
  const occ = findOcc(store, id);
  if (!occ) return { errors: [{ message: 'Class not found.' }], conflicts: [] };
  const item = itemOf(occ, change);
  const conflicts = [];
  if (change.roomId) {
    const rs = roomStatusConflict(env.rooms.find((r) => r.id === change.roomId));
    if (rs) conflicts.push(rs);
  }
  conflicts.push(...detectConflicts([item], { store, bookings: env.bookings, rooms: env.rooms, ignore: (o) => o.id === id }));
  return { errors: [], conflicts };
}

export function cancelOccurrenceByTeacher(store, { id, reason, details }, env) {
  const d = needRole(env.actor, ['teacher']);
  if (d) return d;
  const occ = findOcc(store, id);
  if (!occ) return fail('Class not found.');
  if (effective(occ).teacherId !== env.actor.id) return { ...fail('You can only cancel classes assigned to you.'), denied: true };
  if (occ.status.startsWith('cancelled')) return fail('This class is already cancelled.');
  if (occ.status === 'completed' || occEnd(occ) <= env.now) return fail('This class has already taken place.');
  const { sch, sem } = maps(store);
  if (!scheduleLive(sch.get(occ.scheduleId), sem)) return fail('This schedule is not active.');
  if (occStart(occ) <= env.now) return fail('This class has already started, so it can no longer be cancelled. Contact an administrator if you need help.');
  if (!CANCEL_REASONS.includes(reason)) return fail('Select a reason for the cancellation.');
  if (reason === 'Other' && (details ?? '').trim().length < 5) return fail('Please describe the reason (at least 5 characters).');
  const at = env.now.toISOString();
  const updated = {
    ...occ, status: 'cancelled_by_teacher', updatedAt: at,
    cancellation: { by: env.actor.id, byName: env.actor.name, role: 'teacher', at, reason, details: (details ?? '').trim() },
    history: [...occ.history, histEntry(env.actor, env.now, 'cancelled_by_teacher', `${reason}${details?.trim() ? `: ${details.trim()}` : ''}`)],
  };
  return { ok: true, occurrence: updated, store: { ...store, occurrences: replaceIn(store.occurrences, updated) }, severity: 'warning', message: `Teacher cancelled ${occ.courseCode} on ${fmtDate(effective(occ).date)} (${reason})` };
}

export function cancelOccurrenceByAdmin(store, { id, reason, details }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const occ = findOcc(store, id);
  if (!occ) return fail('Class not found.');
  if (!ACTIVE_OCC.includes(occ.status)) return fail('Only scheduled classes can be cancelled.');
  if (occEnd(occ) <= env.now) return fail('This class has already ended.');
  if (!reason?.trim()) return fail('Enter a reason for the cancellation.');
  const at = env.now.toISOString();
  const updated = {
    ...occ, status: 'cancelled_by_admin', updatedAt: at,
    cancellation: { by: env.actor.id, byName: env.actor.name, role: 'admin', at, reason: reason.trim(), details: (details ?? '').trim() },
    history: [...occ.history, histEntry(env.actor, env.now, 'cancelled_by_admin', `${reason.trim()}${details?.trim() ? `: ${details.trim()}` : ''}`)],
  };
  return { ok: true, occurrence: updated, store: { ...store, occurrences: replaceIn(store.occurrences, updated) }, severity: 'warning', message: `Admin cancelled ${occ.courseCode} on ${fmtDate(effective(occ).date)}` };
}

function editableOcc(store, id, env) {
  const occ = findOcc(store, id);
  if (!occ) return { err: fail('Class not found.') };
  if (!ACTIVE_OCC.includes(occ.status) || occStart(occ) <= env.now) return { err: fail('Only upcoming scheduled classes can be changed.') };
  return { occ };
}
const applyOverride = (store, occ, patch, action, detail, env) => {
  const override = cleanOverride({ ...(occ.override ?? {}), ...patch });
  const updated = { ...occ, override, status: statusFor(override), updatedAt: env.now.toISOString(), history: [...occ.history, histEntry(env.actor, env.now, action, detail)] };
  return { ok: true, occurrence: updated, store: { ...store, occurrences: replaceIn(store.occurrences, updated) }, message: `${detail} (${occ.courseCode}, ${fmtDate(effective(occ).date)})` };
};

export function changeOccurrenceRoom(store, { id, roomId, reason }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const { occ, err } = editableOcc(store, id, env);
  if (err) return err;
  const room = env.rooms.find((r) => r.id === roomId);
  if (!room) return fail('Select a valid room.');
  if (roomId === effective(occ).roomId) return fail('This class is already in that room.');
  const v = previewOccurrenceChange(store, { id, change: { roomId } }, env);
  if (v.conflicts.length) return fail(v.conflicts[0].message, v);
  const restore = roomId === occ.roomId;
  return applyOverride(store, occ, { roomId: restore ? undefined : roomId }, 'room_changed', `${restore ? 'Restored original room' : `Room changed to ${room.name}`}${reason?.trim() ? ` (${reason.trim()})` : ''}`, env);
}

export function rescheduleOccurrence(store, { id, date, startTime, endTime, roomId, reason }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const { occ, err } = editableOcc(store, id, env);
  if (err) return err;
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!isTime(startTime) || !isTime(endTime)) return fail('Enter valid start and end times.');
  if (toMin(endTime) <= toMin(startTime)) return fail('End time must be after the start time.');
  if (atTime(date, startTime) <= env.now) return fail('The new time must be in the future.');
  const sem = store.semesters.find((s) => s.id === occ.semesterId);
  if (sem && (date < sem.startDate || date > sem.endDate)) return fail(`${fmtDate(date)} is outside ${sem.name} (${fmtDate(sem.startDate)} to ${fmtDate(sem.endDate)}).`);
  if (sem?.holidays.some((h) => h.date === date)) return fail(`${fmtDate(date)} is a holiday (${sem.holidays.find((h) => h.date === date).name}).`);
  const room = roomId ? env.rooms.find((r) => r.id === roomId) : null;
  if (roomId && !room) return fail('Select a valid room.');
  const change = { date, startTime, endTime, ...(roomId ? { roomId } : {}) };
  const v = previewOccurrenceChange(store, { id, change }, env);
  if (v.conflicts.length) return fail(v.conflicts[0].message, v);
  const e0 = effective(occ);
  return applyOverride(store, occ, { date, startTime, endTime, roomId: roomId && roomId !== occ.roomId ? roomId : occ.override?.roomId }, 'rescheduled',
    `Rescheduled from ${fmtDate(e0.date)} ${e0.startTime}-${e0.endTime} to ${fmtDate(date)} ${startTime}-${endTime}${reason?.trim() ? ` (${reason.trim()})` : ''}`, env);
}

export function assignSubstitute(store, { id, teacherId, reason }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const { occ, err } = editableOcc(store, id, env);
  if (err) return err;
  if (!teacherId || teacherId === occ.teacherId) {
    return applyOverride(store, occ, { teacherId: undefined, teacherName: undefined, teacherStaffId: undefined }, 'substitute_removed', `Original teacher ${occ.teacherName} restored`, env);
  }
  const t = env.users.find((u) => u.id === teacherId);
  if (!t || t.role !== 'teacher') return fail('Select a valid teacher.');
  if (t.status !== 'active') return fail(`${t.name}'s account is suspended.`);
  if (teacherId === effective(occ).teacherId) return fail(`${t.name} is already assigned to this class.`);
  const v = previewOccurrenceChange(store, { id, change: { teacherId, teacherName: t.name } }, env);
  if (v.conflicts.length) return fail(v.conflicts[0].message, v);
  return applyOverride(store, occ, { teacherId, teacherName: t.name, teacherStaffId: t.studentId }, 'substitute_assigned', `Substitute teacher ${t.name}${reason?.trim() ? ` (${reason.trim()})` : ''}`, env);
}

// ================= maintenance =================
// Persist "completed" for classes that have ended. Returns the same object when nothing changed.
export function sweepCompleted(store, now) {
  const { sch, sem } = maps(store);
  let changed = false;
  const occurrences = store.occurrences.map((o) => {
    if (!ACTIVE_OCC.includes(o.status) || occEnd(o) > now || !scheduleLive(sch.get(o.scheduleId), sem)) return o;
    changed = true;
    return { ...o, status: 'completed', updatedAt: now.toISOString() };
  });
  return changed ? { ...store, occurrences } : store;
}

// Add any missing upcoming occurrences of live schedules (by deterministic ID). Never overwrites or duplicates.
export function reconcileOccurrences(store, now) {
  const { sem } = maps(store);
  const system = { id: 'system', name: 'System', role: 'system' };
  let list = store.occurrences;
  let added = 0;
  for (const s of store.schedules) {
    if (s.status !== 'active' || sem.get(s.semesterId)?.status === 'inactive') continue;
    const incoming = datesFor(s, sem.get(s.semesterId), now).map((date) => buildOccurrence(s, date, system, now));
    const merged = mergeOccurrences(list, incoming);
    list = merged.list;
    added += merged.added;
  }
  return added ? { ...store, occurrences: list } : store;
}

// Validate persisted data: drop malformed records, dedupe occurrences by ID, fill defaults.
export function sanitizeStore(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.semesters) || !Array.isArray(raw.schedules) || !Array.isArray(raw.occurrences)) return { ok: false };
  const str = (v) => typeof v === 'string' && v.length > 0;
  const semesters = raw.semesters
    .filter((s) => s && str(s.id) && isDate(s.startDate) && isDate(s.endDate))
    .map((s) => ({ status: 'upcoming', name: s.id, academicYear: '', ...s, holidays: Array.isArray(s.holidays) ? s.holidays.filter((h) => h && isDate(h.date)) : [] }));
  const schedules = raw.schedules
    .filter((s) => s && str(s.id) && str(s.semesterId) && isDate(s.startDate) && isDate(s.endDate) && isTime(s.startTime) && isTime(s.endTime) && Array.isArray(s.days))
    .map((s) => ({ status: 'active', history: [], notes: '', ...s }));
  const byId = new Map();
  for (const o of raw.occurrences) {
    if (!o || !str(o.id) || !str(o.scheduleId) || !isDate(o.date) || !isTime(o.startTime) || !isTime(o.endTime)) continue;
    const clean = { status: 'scheduled', override: null, cancellation: null, history: [], ...o };
    const prev = byId.get(clean.id);
    if (!prev || (clean.history?.length ?? 0) > (prev.history?.length ?? 0)) byId.set(clean.id, clean);
  }
  const occurrences = [...byId.values()];
  const repaired = semesters.length !== raw.semesters.length || schedules.length !== raw.schedules.length || occurrences.length !== raw.occurrences.length;
  return { ok: true, store: { version: 1, semesters, schedules, occurrences }, repaired };
}

// ================= semesters =================
export function validateSemester(f, store, excludeId) {
  const e = [];
  const bad = (field, message) => e.push({ field, message });
  if (!f.name || f.name.trim().length < 3) bad('name', 'Enter a semester name (min 3 characters).');
  else if (store.semesters.some((s) => s.id !== excludeId && s.name.trim().toLowerCase() === f.name.trim().toLowerCase())) bad('name', 'A semester with this name already exists.');
  if (!/^\d{4}-\d{4}$/.test(f.academicYear ?? '')) bad('academicYear', 'Use the format 2026-2027.');
  if (!isDate(f.startDate)) bad('startDate', 'Enter a valid start date.');
  if (!isDate(f.endDate)) bad('endDate', 'Enter a valid end date.');
  if (isDate(f.startDate) && isDate(f.endDate) && f.endDate <= f.startDate) bad('endDate', 'End date must be after the start date.');
  if (!['active', 'upcoming', 'completed', 'inactive'].includes(f.status)) bad('status', 'Select a status.');
  if (f.status === 'active') {
    const other = store.semesters.find((s) => s.id !== excludeId && s.status === 'active');
    if (other) bad('status', `${other.name} is already active. Deactivate or complete it first.`);
  }
  const seen = new Set();
  (f.holidays ?? []).forEach((h, i) => {
    if (!isDate(h.date)) bad('holidays', `Holiday ${i + 1}: enter a valid date.`);
    else if (isDate(f.startDate) && isDate(f.endDate) && (h.date < f.startDate || h.date > f.endDate)) bad('holidays', `Holiday ${fmtDate(h.date)} is outside the semester.`);
    else if (seen.has(h.date)) bad('holidays', `Holiday ${fmtDate(h.date)} is listed twice.`);
    else seen.add(h.date);
    if (!h.name?.trim()) bad('holidays', `Holiday ${i + 1}: enter a name.`);
  });
  return e;
}
const cleanSemester = (f) => ({
  name: f.name.trim(), academicYear: f.academicYear.trim(), startDate: f.startDate, endDate: f.endDate, status: f.status,
  holidays: [...(f.holidays ?? [])].map((h) => ({ date: h.date, name: h.name.trim() })).sort((a, b) => (a.date < b.date ? -1 : 1)),
});

export function createSemester(store, input, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const errors = validateSemester(input, store);
  if (errors.length) return fail(errors[0].message, { errors });
  const semester = { ...cleanSemester(input), id: nextId(store.semesters, 'SEM'), createdAt: env.now.toISOString(), updatedAt: env.now.toISOString() };
  return { ok: true, semester, store: { ...store, semesters: [...store.semesters, semester] }, message: `Created semester ${semester.name}` };
}

// Re-check every live schedule of a semester after the semester changed, regenerating untouched upcoming classes.
function reapplySemester(store, semester, env) {
  let next = { ...store, semesters: replaceIn(store.semesters, semester) };
  for (const s of store.schedules.filter((x) => x.semesterId === semester.id && x.status !== 'cancelled')) {
    if (s.startDate < semester.startDate || s.endDate > semester.endDate) {
      return fail(`${s.courseCode} runs ${fmtDate(s.startDate)} to ${fmtDate(s.endDate)}, outside the new semester dates. Edit that schedule first.`);
    }
    if (s.status !== 'active' || semester.status === 'inactive') continue;
    const v = validateSchedule(normalizeSchedule(s, env), next, env, {
      mode: 'update', skipTeacherCheck: true, allowEmpty: true, ignore: (o) => o.scheduleId === s.id && isReplaceable(o, env.now),
    });
    if (!v.ok) return fail(`${s.courseCode}: ${(v.errors[0] ?? v.conflicts[0]).message}`);
    next = { ...next, occurrences: rebuildUpcoming(next, s, semester, env) };
  }
  return { ok: true, store: next };
}

export function updateSemester(store, { id, input }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const old = store.semesters.find((s) => s.id === id);
  if (!old) return fail('Semester not found.');
  const errors = validateSemester(input, store, id);
  if (errors.length) return fail(errors[0].message, { errors });
  const semester = { ...old, ...cleanSemester(input), updatedAt: env.now.toISOString() };
  const applied = reapplySemester(store, semester, env);
  if (!applied.ok) return applied;
  return { ok: true, semester, store: applied.store, message: `Updated semester ${semester.name}` };
}

export function setSemesterStatus(store, { id, status }, env) {
  const d = needRole(env.actor, ['admin']);
  if (d) return d;
  const old = store.semesters.find((s) => s.id === id);
  if (!old) return fail('Semester not found.');
  if (old.status === status) return fail(`Semester is already ${status}.`);
  const errors = validateSemester({ ...old, status }, store, id);
  if (errors.length) return fail(errors[0].message, { errors });
  const semester = { ...old, status, updatedAt: env.now.toISOString() };
  const applied = reapplySemester(store, semester, env);
  if (!applied.ok) return applied;
  return { ok: true, semester, store: applied.store, severity: status === 'inactive' ? 'warning' : 'info', message: `Semester ${semester.name} set to ${status}` };
}
