// Logic tests for the academic <-> booking integration. Plain Node, no dependencies:  npm run test:availability
// Exercises the real modules (availability service, academic ops, booking rules, check-in rules).
import assert from 'node:assert/strict';
import { ROOMS } from '../src/data/rooms.js';
import { buildSeed } from '../src/data/seedBookings.js';
import * as ops from '../src/utils/academicOps.js';
import { effective } from '../src/utils/academic.js';
import { checkRoomAvailability, classesOn, reservationsFor, upcomingClassCount, describeReservation } from '../src/utils/roomAvailability.js';
import { daySlots, freeHours, rangeCheck, rangeCheckMinutes } from '../src/utils/availability.js';
import { serverDaySlots } from '../src/utils/serverAvailability.js';
import { effectiveStatus, isNoShow, validateBookingForm, nextId, buildStats, weeklySeries } from '../src/utils/bookings.js';
import { evaluateCheckIn } from '../src/utils/checkin.js';
import { occupancy } from '../src/utils/analytics.js';
import { HOURS, stampH } from '../src/utils/time.js';

let passed = 0;
const failures = [];
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { failures.push(name); console.log(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`); }
};

// ---------- fixture ----------
const NOW = new Date(2026, 10, 30, 9, 0); // Monday 30 Nov 2026, 09:00
const admin = { id: 'u-9001', name: 'Admin Operator', role: 'admin' };
const teacher = { id: 'u-2001', name: 'Dr. Nusrat Jahan', role: 'teacher' };
const teacher2 = { id: 'u-2002', name: 'Prof. Kamal Uddin', role: 'teacher' };
const student = { id: 'u-1001', name: 'Rafiq Ahmed', role: 'student' };
const users = [
  { id: 'u-2001', name: 'Dr. Nusrat Jahan', studentId: 'FAC-2001', role: 'teacher', status: 'active' },
  { id: 'u-2002', name: 'Prof. Kamal Uddin', studentId: 'FAC-2002', role: 'teacher', status: 'active' },
];
// busy: 0 so the decorative demo timetable never interferes with exact-interval assertions
const rooms = ROOMS.map((r) => ({ status: 'available', maintenanceNote: '', ...r, busy: 0 }));
const R1 = 'CLS-204'; const R2 = 'CL-301'; const R3 = 'CR-105';
const room = (id, patch = {}) => ({ ...rooms.find((r) => r.id === id), ...patch });
const sem = { id: 'SEM-1', name: 'Fall 2026', academicYear: '2026-2027', startDate: '2026-09-01', endDate: '2027-01-31', status: 'active', holidays: [{ date: '2026-12-13', name: 'Holiday' }] };
const empty = { version: 1, semesters: [sem], schedules: [], occurrences: [] };
const env = (over = {}) => ({ now: NOW, actor: admin, bookings: [], rooms, users, ...over });
const base = { courseName: 'Data Structures', courseCode: 'CSE 2203', teacherId: 'u-2001', roomId: R1, batch: '24', section: 'A', semesterId: 'SEM-1', days: [0, 2], startTime: '10:00', endTime: '11:30', startDate: '2026-12-01', endDate: '2027-01-31', notes: '' };
const mkStore = (input = {}, e = env()) => { const r = ops.createSchedule(empty, { ...base, ...input }, e); assert.ok(r.ok, r.error); return r; };
const occOn = (store, date, schedule) => store.occurrences.find((o) => effective(o).date === date && (!schedule || o.scheduleId === schedule));
const form = (date, start, end, over = {}) => ({ date, start, end, purpose: 'Study group', participants: '2', ...over });
const SUN = '2026-12-06'; const TUE = '2026-12-08'; const SUN2 = '2026-12-20'; const MON = '2026-12-21';
const bk = (id, roomId, date, start, end, status = 'approved', extra = {}) => ({ id, roomId, userId: 'u-1001', userName: 'Rafiq Ahmed', studentId: '2024-1001', date, start, end, purpose: 'Study group', participants: 2, status, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), ...extra });
const validate = (ctx, f, roomId = R1, now = NOW) => validateBookingForm(f, room(roomId), { bookings: ctx, userId: 'u-1001', now });

const { store: S0 } = mkStore();
const ctx0 = { bookings: [], academic: S0 };

console.log('\n1-3. Academic class blocks / frees regular bookings (real interval overlap)');
test('1. class blocks a booking during the same time, with the specific message', () => {
  const e = validate(ctx0, form(SUN, '10:00', '11:00'));
  assert.ok(e.range, 'expected a conflict');
  assert.match(e.range, /reserved for CSE 2203 \(Data Structures\) on Sunday, December 6, from 10:00 AM to 11:30 AM/);
  assert.match(e.range, /another time or another room/);
});
test('1b. partial overlap (11:00-12:00 touches the class until 11:30) is blocked', () => {
  assert.ok(validate(ctx0, form(SUN, '11:00', '12:00')).range);
});
test('2. booking outside the class time is allowed (12:00-13:00, and 08:00-10:00)', () => {
  assert.equal(validate(ctx0, form(SUN, '12:00', '13:00')).range, undefined);
  assert.equal(validate(ctx0, form(SUN, '08:00', '10:00')).range, undefined);
});
test('3. adjacent intervals do not conflict; any real overlap does (minute precision)', () => {
  const r = room(R1);
  const q = (a, b) => checkRoomAvailability({ room: r, date: SUN, startMin: a, endMin: b }, ctx0).available;
  assert.equal(q(11 * 60 + 30, 12 * 60 + 30), true, '11:30-12:30 is adjacent to 10:00-11:30');
  assert.equal(q(9 * 60, 10 * 60), true, '09:00-10:00 is adjacent before');
  assert.equal(q(10 * 60 + 30, 11 * 60), false, '10:30-11:00 is inside the class');
  assert.equal(q(11 * 60 + 29, 12 * 60 + 30), false, 'one minute of overlap');
  assert.equal(q(9 * 60 + 30, 10 * 60 + 1), false);
});
test('3b. other days and other rooms are unaffected', () => {
  assert.equal(validate(ctx0, form('2026-12-07', '10:00', '11:00')).range, undefined); // Monday
  assert.equal(validate(ctx0, form(SUN, '10:00', '11:00'), R2).range, undefined);
});
test('3c. half-hour bookings validate and conflicts report an hour, not a minute count', () => {
  assert.equal(validate(ctx0, form(SUN, '10:30', '11:00'), R2).range, undefined);
  const conflict = rangeCheckMinutes(room(R1), SUN, 10 * 60 + 30, 11 * 60, ctx0, 'u-1001', NOW);
  assert.equal(conflict.free, false);
  assert.equal(conflict.conflictHour, 10);
});
test('3d. server campus date and time govern the current-day calendar', () => {
  const data = {
    campusToday: SUN,
    campusTime: '12:15',
    isBookable: true,
    availableSlots: [{ startTime: '12:30', endTime: '20:00' }],
  };
  const slots = serverDaySlots(room(R2), SUN, data, [], NOW);
  assert.equal(slots.find((slot) => slot.hour === 10).state, 'past');
  assert.equal(slots.find((slot) => slot.hour === 13).state, 'free');
});

console.log('\n4-7. Cancellation, reschedule and room change release / reserve rooms');
test('4. teacher cancellation releases the room for that occurrence only', () => {
  const o = occOn(S0, SUN);
  const r = ops.cancelOccurrenceByTeacher(S0, { id: o.id, reason: 'Illness' }, env({ actor: teacher }));
  assert.ok(r.ok, r.error);
  assert.equal(r.occurrence.status, 'cancelled_by_teacher');
  assert.equal(r.occurrence.cancellation.by, 'u-2001');
  assert.equal(validate({ bookings: [], academic: r.store }, form(SUN, '10:00', '11:00')).range, undefined, 'room is free again');
});
test('5. teacher cancellation does not release future occurrences or the schedule', () => {
  const o = occOn(S0, SUN);
  const r = ops.cancelOccurrenceByTeacher(S0, { id: o.id, reason: 'Illness' }, env({ actor: teacher }));
  const c = { bookings: [], academic: r.store };
  assert.ok(validate(c, form(TUE, '10:00', '11:00')).range, 'next Tuesday class still reserved');
  assert.ok(validate(c, form(SUN2, '10:00', '11:00')).range, 'next Sunday class still reserved');
  assert.equal(r.store.schedules[0].status, 'active');
  assert.equal(r.store.occurrences.length, S0.occurrences.length, 'no record deleted');
});
test('6. admin cancellation releases the correct occurrence', () => {
  const o = occOn(S0, TUE);
  const r = ops.cancelOccurrenceByAdmin(S0, { id: o.id, reason: 'Exam hall needed' }, env());
  assert.ok(r.ok, r.error);
  assert.equal(r.occurrence.status, 'cancelled_by_admin');
  const c = { bookings: [], academic: r.store };
  assert.equal(validate(c, form(TUE, '10:00', '11:00')).range, undefined);
  assert.ok(validate(c, form(SUN, '10:00', '11:00')).range);
});
test('7a. reschedule releases the old slot and reserves the new one', () => {
  const o = occOn(S0, SUN2);
  const r = ops.rescheduleOccurrence(S0, { id: o.id, date: MON, startTime: '14:00', endTime: '15:30', reason: 'Seminar' }, env());
  assert.ok(r.ok, r.error);
  assert.equal(r.occurrence.status, 'rescheduled');
  const c = { bookings: [], academic: r.store };
  assert.equal(validate(c, form(SUN2, '10:00', '11:00')).range, undefined, 'old slot free');
  assert.ok(validate(c, form(MON, '14:00', '15:00')).range, 'new slot reserved');
  assert.equal(validate(c, form(MON, '10:00', '11:00')).range, undefined, 'new date, old time stays free');
});
test('7b. room change moves the reservation to the new room only', () => {
  const o = occOn(S0, SUN2);
  const r = ops.changeOccurrenceRoom(S0, { id: o.id, roomId: R2 }, env());
  assert.ok(r.ok, r.error);
  const c = { bookings: [], academic: r.store };
  assert.equal(validate(c, form(SUN2, '10:00', '11:00'), R1).range, undefined, 'original room released');
  assert.ok(validate(c, form(SUN2, '10:00', '11:00'), R2).range, 'new room occupied');
  assert.equal(reservationsFor(R1, SUN2, c).length + reservationsFor(R2, SUN2, c).length, 1, 'never two rooms at once');
});
test('7c. reschedule into a conflict is rejected and explained, nothing changes', () => {
  const o = occOn(S0, SUN2);
  const e = env({ bookings: [bk('BK-2001', R1, MON, '14:00', '15:00')] });
  const r = ops.rescheduleOccurrence(S0, { id: o.id, date: MON, startTime: '14:00', endTime: '15:30' }, e);
  assert.equal(r.ok, false);
  assert.match(r.error, /BK-2001/);
  assert.match(r.error, /Mon/);
});
test('7d. reschedule outside the semester is rejected', () => {
  const r = ops.rescheduleOccurrence(S0, { id: occOn(S0, SUN2).id, date: '2027-03-01', startTime: '10:00', endTime: '11:00' }, env());
  assert.equal(r.ok, false);
  assert.match(r.error, /outside/);
});
test('7e. substitute teacher keeps the room reserved', () => {
  const r = ops.assignSubstitute(S0, { id: occOn(S0, SUN2).id, teacherId: 'u-2002' }, env());
  assert.ok(r.ok, r.error);
  assert.ok(validate({ bookings: [], academic: r.store }, form(SUN2, '10:00', '11:00')).range);
});
test('7f. completed, inactive-schedule and cancelled-schedule classes do not block', () => {
  const off = ops.setScheduleStatus(S0, { id: S0.schedules[0].id, status: 'inactive' }, env());
  assert.equal(validate({ bookings: [], academic: off.store }, form(SUN, '10:00', '11:00')).range, undefined);
  const gone = ops.cancelSchedule(S0, { id: S0.schedules[0].id, reason: 'Course dropped' }, env());
  assert.equal(validate({ bookings: [], academic: gone.store }, form(SUN, '10:00', '11:00')).range, undefined);
});
test('7g. holidays and out-of-semester dates never reserve a room', () => {
  assert.equal(occOn(S0, '2026-12-13'), undefined, 'no occurrence generated on the holiday');
  assert.equal(validate(ctx0, form('2026-12-13', '10:00', '11:00')).range, undefined);
  // defensive: a stray occurrence on a holiday or outside the semester still must not reserve the room
  const stray = { ...occOn(S0, SUN), id: 'OCC-STRAY', date: '2026-12-13' };
  const stray2 = { ...occOn(S0, SUN), id: 'OCC-STRAY2', date: '2027-02-07' };
  const st = { ...S0, occurrences: [...S0.occurrences, stray, stray2] };
  assert.equal(reservationsFor(R1, '2026-12-13', { bookings: [], academic: st }).length, 0);
  assert.equal(reservationsFor(R1, '2027-02-07', { bookings: [], academic: st }).length, 0);
});

console.log('\n8-10. Regular bookings, maintenance and pending rules vs academic scheduling');
test('8. an approved booking prevents a conflicting academic schedule (names booking, date, time)', () => {
  const e = env({ bookings: [bk('BK-3001', R1, '2026-12-09', '14:00', '16:00', 'approved', { purpose: 'Capstone session' })] });
  const r = ops.createSchedule(empty, { ...base, days: [3], startTime: '15:00', endTime: '16:30' }, e);
  assert.equal(r.ok, false);
  const c = r.conflicts.find((x) => x.type === 'booking');
  assert.ok(c, 'booking conflict reported');
  assert.match(c.message, /BK-3001/); assert.match(c.message, /Capstone session/); assert.match(c.message, /Wed 9 Dec/); assert.match(c.message, /2:00 PM - 4:00 PM/);
  assert.equal(r.store, undefined, 'nothing saved');
});
test('8b. the booking is not touched and an adjacent class is allowed', () => {
  const b = bk('BK-3001', R1, '2026-12-09', '14:00', '16:00');
  const e = env({ bookings: [b] });
  const ok = ops.createSchedule(empty, { ...base, days: [3], startTime: '16:00', endTime: '17:30' }, e);
  assert.ok(ok.ok, ok.error);
  assert.equal(b.status, 'approved');
});
test('9a. maintenance blocks regular bookings', () => {
  const r = checkRoomAvailability({ room: room(R1, { status: 'maintenance' }), date: SUN, startMin: 720, endMin: 780 }, ctx0);
  assert.equal(r.available, false); assert.equal(r.reason, 'maintenance');
  assert.match(validateBookingForm(form(SUN, '12:00', '13:00'), room(R1, { status: 'maintenance' }), { bookings: ctx0, userId: 'u', now: NOW }).range, /maintenance/);
});
test('9b. maintenance and unavailable rooms block academic scheduling', () => {
  for (const status of ['maintenance', 'unavailable']) {
    const r = ops.createSchedule(empty, base, env({ rooms: rooms.map((x) => (x.id === R1 ? { ...x, status } : x)) }));
    assert.equal(r.ok, false); assert.ok(r.conflicts.some((c) => c.type === 'room_status'), status);
  }
});
test('9c. unavailable rooms block regular bookings', () => {
  const r = checkRoomAvailability({ room: room(R1, { status: 'unavailable' }), date: SUN, startMin: 720, endMin: 780 }, ctx0);
  assert.equal(r.reason, 'offline');
});
test('10a. pending bookings reserve the slot (existing rule), for bookings and classes', () => {
  const c = { bookings: [bk('BK-4001', R2, '2026-12-10', '10:00', '12:00', 'pending')], academic: S0 };
  assert.ok(validate(c, form('2026-12-10', '11:00', '12:00'), R2).range);
  const r = ops.createSchedule(empty, { ...base, roomId: R2, days: [4], startTime: '11:00', endTime: '12:00' }, env({ bookings: c.bookings }));
  assert.equal(r.ok, false); assert.ok(r.conflicts.some((x) => x.type === 'booking' && /BK-4001/.test(x.message)));
});
test('10b. rejected, cancelled and completed bookings do not reserve', () => {
  for (const status of ['rejected', 'cancelled', 'completed']) {
    const c = { bookings: [bk('BK-4002', R2, '2026-12-10', '10:00', '12:00', status)], academic: S0 };
    assert.equal(validate(c, form('2026-12-10', '10:00', '12:00'), R2).range, undefined, status);
  }
});
test('10c. approving revalidates: a class that now holds the room blocks the approval check', () => {
  const pending = bk('BK-4003', R1, SUN, '10:00', '11:00', 'pending');
  // simulate a class that appeared (e.g. from another tab) after the request was made
  const r = checkRoomAvailability({ room: room(R1), date: SUN, startMin: 600, endMin: 660 }, { bookings: [pending], academic: S0 }, { ignoreBookingId: pending.id });
  assert.equal(r.available, false); assert.equal(r.reason, 'class');
  const fine = checkRoomAvailability({ room: room(R2), date: SUN, startMin: 600, endMin: 660 }, { bookings: [pending], academic: S0 }, { ignoreBookingId: 'BK-4003' });
  assert.equal(fine.available, true, 'ignoring itself it is free');
});

console.log('\n11-13. QR check-in, no-show and academic classes');
const getRoom = (id) => rooms.find((r) => r.id === id);
const tomorrow = new Date(NOW.getTime() + 86400000);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const reg = bk('BK-5001', R2, iso(tomorrow), '10:00', '11:00', 'approved');
const at = (h, m) => new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), h, m);
test('11. regular QR check-in: opens 10 min before, closes 10 min after start (20 min window)', () => {
  const chk = (n) => evaluateCheckIn({ roomId: R2, bookingId: 'BK-5001', userId: 'u-1001', bookings: [reg], now: n, getRoom });
  assert.equal(chk(at(9, 49)).code, 'early');
  assert.equal(chk(at(9, 50)).ok, true);
  assert.equal(chk(at(10, 5)).ok, true);
  assert.equal(chk(at(10, 9)).ok, true);
  assert.equal(chk(at(10, 10)).code, 'late');
});
test('12. regular no-show cancellation is unchanged', () => {
  assert.equal(isNoShow(reg, at(10, 9)), false);
  assert.equal(isNoShow(reg, at(10, 10)), true);
  assert.equal(effectiveStatus(reg, at(10, 10)), 'cancelled');
  assert.equal(isNoShow({ ...reg, checkedInAt: at(10, 1).toISOString() }, at(10, 30)), false);
  // after auto-cancel the room is released
  const c = { bookings: [{ ...reg, status: 'cancelled' }], academic: S0 };
  assert.equal(validate(c, form(iso(tomorrow), '10:00', '11:00'), R2, new Date(NOW)).range, undefined);
});
test('13a. academic occurrences cannot be checked in with the booking flow', () => {
  const r = evaluateCheckIn({ roomId: R1, bookingId: occOn(S0, SUN).id, userId: 'u-2001', bookings: [reg], now: NOW, getRoom });
  assert.equal(r.ok, false); assert.equal(r.code, 'academic');
});
test('13b. the no-show sweep only looks at regular bookings; a late teacher never loses the room', () => {
  const o = occOn(S0, SUN);
  const late = new Date(2026, 11, 6, 10, 45); // 45 minutes after the class started, nobody checked in
  const lapsed = [reg, bk('BK-5002', R1, SUN, '10:00', '11:00')].filter((b) => isNoShow(b, late)); // the sweep input is bookings only
  assert.ok(!lapsed.some((b) => b.id === o.id));
  assert.equal(o.status, 'scheduled'); assert.equal(o.checkedInAt, undefined);
  assert.ok(reservationsFor(R1, SUN, { bookings: [], academic: S0 }).length === 1, 'room still reserved at 10:45');
  // sweepCompleted only completes classes that have ENDED
  assert.equal(occOn(ops.sweepCompleted(S0, late), SUN).status, 'scheduled');
  assert.equal(occOn(ops.sweepCompleted(S0, new Date(2026, 11, 6, 11, 31)), SUN).status, 'completed');
});

console.log('\n14. Regression: existing availability, search, dashboards');
// the original (pre-integration) hour-grid algorithm, copied for comparison
const oldSlots = (r, date, bookings, userId, now, blocks) => {
  if (r.status && r.status !== 'available') return HOURS.map((hour) => ({ hour, state: 'closed' }));
  const own = bookings.filter((b) => b.roomId === r.id && b.date === date && ['pending', 'approved'].includes(b.status)).map((b) => ({ start: parseInt(b.start, 10), end: parseInt(b.end, 10), source: 'booking', mine: b.userId === userId }));
  const all = [...blocks, ...own];
  return HOURS.map((hour) => {
    if (stampH(date, hour) <= now) return { hour, state: 'past' };
    const inB = (b) => hour >= b.start && hour < b.end;
    const blk = all.find((b) => b.source === 'booking' && inB(b)) ?? all.find(inB);
    return { hour, state: blk ? (blk.mine ? 'mine' : 'busy') : 'free' };
  });
};
test('14a. grid is identical to the old engine for bookings + demo timetable (no classes)', () => {
  const seed = buildSeed(NOW);
  const demoRooms = ROOMS.map((r) => ({ status: 'available', ...r }));
  let cells = 0;
  for (const r of demoRooms) for (let d = 0; d < 21; d++) {
    const date = iso(new Date(NOW.getTime() + d * 86400000));
    const neo = daySlots(r, date, { bookings: seed, academic: null }, 'u-1001', NOW).map((s) => ({ hour: s.hour, state: s.state }));
    const bg = reservationsFor(r.id, date, [], { room: r, includeDemoTimetable: true }).map((x) => ({ start: x.startMin / 60, end: x.endMin / 60, source: 'bg' }));
    assert.deepEqual(neo, oldSlots(r, date, seed, 'u-1001', NOW, bg), `${r.id} ${date}`);
    cells += neo.length;
  }
  assert.ok(cells > 1000);
});
test('14b. dashboards / search / analytics helpers still run and agree with the grid', () => {
  const seed = buildSeed(NOW);
  const ctx = { bookings: seed, academic: S0 };
  const demoRooms = ROOMS.map((r) => ({ status: 'available', ...r }));
  const occ = occupancy(demoRooms, ctx, NOW, 7);
  assert.ok(occ.overall >= 0 && occ.overall <= 100 && occ.byRoom.length === demoRooms.length);
  const withClasses = occupancy(demoRooms.map((r) => ({ ...r, busy: 0 })), ctx, NOW, 14).overall;
  const without = occupancy(demoRooms.map((r) => ({ ...r, busy: 0 })), { bookings: [], academic: null }, NOW, 14).overall;
  assert.ok(withClasses > without, 'classes raise measured utilisation');
  assert.equal(buildStats(seed.filter((b) => b.userId === 'u-1001'), NOW).length, 4);
  assert.equal(weeklySeries(seed, NOW).length, 8);
  const f = freeHours(room(R1), SUN, ctx0, 'u-1001', NOW);
  assert.ok(!f.includes(10) && !f.includes(11) && f.includes(12) && f.includes(9));
  assert.equal(upcomingClassCount(R1, S0, NOW) > 10, true);
});
test('14c. booking id generation and an array-only context still work (backwards compatible)', () => {
  assert.equal(nextId([{ id: 'BK-1005' }]), 'BK-1006');
  assert.equal(rangeCheck(room(R1), SUN, 12, 13, [], 'u', NOW).free, true);
});

console.log('\nPermissions, duplicates and data integrity');
test('student and teacher cannot manage schedules; teachers cannot cancel others\' classes', () => {
  assert.equal(ops.createSchedule(empty, base, env({ actor: student })).denied, true);
  assert.equal(ops.createSchedule(empty, base, env({ actor: teacher })).denied, true);
  const o = occOn(S0, SUN);
  assert.equal(ops.cancelOccurrenceByTeacher(S0, { id: o.id, reason: 'Illness' }, env({ actor: teacher2 })).denied, true);
  assert.equal(ops.cancelOccurrenceByTeacher(S0, { id: o.id, reason: 'Illness' }, env({ actor: student })).denied, true);
  assert.equal(ops.cancelOccurrenceByAdmin(S0, { id: o.id, reason: 'x' }, env({ actor: teacher })).denied, true);
});
test('teacher cannot cancel a class that has started', () => {
  const o = occOn(S0, SUN);
  const r = ops.cancelOccurrenceByTeacher(S0, { id: o.id, reason: 'Illness' }, env({ actor: teacher, now: new Date(2026, 11, 6, 10, 5) }));
  assert.equal(r.ok, false); assert.match(r.error, /already started/);
});
test('regenerating occurrences never duplicates; corrupted stored data is repaired', () => {
  const again = ops.reconcileOccurrences(ops.reconcileOccurrences(S0, NOW), NOW);
  assert.equal(again.occurrences.length, S0.occurrences.length);
  const dup = { ...S0, occurrences: [...S0.occurrences, S0.occurrences[0], { id: 'junk' }] };
  const res = ops.sanitizeStore(dup);
  assert.ok(res.ok && res.repaired && res.store.occurrences.length === S0.occurrences.length);
});
test('a class never conflicts with itself when its schedule is edited', () => {
  const r = ops.updateSchedule(S0, { id: S0.schedules[0].id, input: { ...base, startTime: '10:15', endTime: '11:45' }, scope: 'all' }, env());
  assert.ok(r.ok, r.error);
});
test('teacher / batch clashes are still detected alongside room checks', () => {
  const r = ops.createSchedule(S0, { ...base, roomId: R2, courseCode: 'CSE 2205', days: [0], startTime: '11:00', endTime: '12:00' }, env());
  assert.equal(r.ok, false);
  assert.ok(r.conflicts.some((c) => c.type === 'teacher')); assert.ok(r.conflicts.some((c) => c.type === 'batch'));
});
test('describeReservation wording for classes and bookings', () => {
  const [c] = classesOn(R1, SUN, ctx0);
  assert.equal(describeReservation(c), 'This room is reserved for CSE 2203 (Data Structures) on Sunday, December 6, from 10:00 AM to 11:30 AM.');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log('Failed:\n - ' + failures.join('\n - ')); process.exit(1); }
