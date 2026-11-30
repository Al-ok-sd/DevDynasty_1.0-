// Simultaneous-request tests: the guarantees that matter most (no double booking, single-use QR).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, dateIn } from '../helpers/setup.js';

let t;
let admin;
let admin2;
before(async () => {
  t = await startTestApp();
  admin = await t.createUser({ role: 'admin' });
  admin2 = await t.createUser({ role: 'admin' });
});
after(async () => {
  await t.stop();
});

const makeStudents = (n) => Promise.all(Array.from({ length: n }, () => t.createUser({ role: 'student' })));
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const overlaps = (a, b) => toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);

describe('simultaneous booking requests', () => {
  it('10 students racing for the SAME slot: exactly one succeeds, the rest get SLOT_CONFLICT', async () => {
    const room = await t.createRoomDirect({ capacity: 50 });
    const students = await makeStudents(10);
    const body = t.bookingBody(room._id, { date: dateIn(3), startTime: '10:00', endTime: '11:00' });

    const results = await Promise.all(students.map((s) => t.api('POST', '/bookings', { token: s.token, body })));

    const winners = results.filter((r) => r.status === 201);
    const losers = results.filter((r) => r.status !== 201);
    assert.equal(winners.length, 1, `statuses: ${results.map((r) => r.status)}`);
    assert.ok(losers.every((r) => r.status === 409 && r.body.code === 'SLOT_CONFLICT'), `statuses: ${losers.map((r) => r.status)}`);

    assert.equal(await t.models.Booking.countDocuments({ roomId: room._id }), 1);
    assert.equal(await t.models.BookingSlot.countDocuments({ roomId: room._id }), 2); // 10:00 and 10:30 only, no stray claims
  });

  it('overlapping-but-different windows racing: the accepted bookings never overlap and no claims leak', async () => {
    const room = await t.createRoomDirect({ capacity: 50 });
    const date = dateIn(4);
    const windows = [
      ['10:00', '11:00'], ['10:30', '11:30'], ['11:00', '12:00'], ['10:00', '12:00'],
      ['09:30', '10:30'], ['11:30', '12:30'], ['10:30', '11:00'], ['09:00', '10:00'],
    ];
    const students = await makeStudents(windows.length);

    const results = await Promise.all(
      windows.map(([startTime, endTime], i) =>
        t.api('POST', '/bookings', { token: students[i].token, body: t.bookingBody(room._id, { date, startTime, endTime }) })
      )
    );
    for (const r of results) assert.ok([201, 409].includes(r.status), `unexpected status ${r.status}: ${JSON.stringify(r.body)}`);

    const accepted = results.filter((r) => r.status === 201).map((r) => r.body.data.booking);
    assert.ok(accepted.length >= 1);
    for (let i = 0; i < accepted.length; i += 1) {
      for (let j = i + 1; j < accepted.length; j += 1) {
        assert.equal(overlaps(accepted[i], accepted[j]), false, `${accepted[i].startTime}-${accepted[i].endTime} overlaps ${accepted[j].startTime}-${accepted[j].endTime}`);
      }
    }

    const expectedSlots = accepted.reduce((sum, b) => sum + (toMinutes(b.endTime) - toMinutes(b.startTime)) / 30, 0);
    assert.equal(await t.models.BookingSlot.countDocuments({ roomId: room._id }), expectedSlots, 'every claimed slot must belong to an accepted booking');
    assert.equal(await t.models.Booking.countDocuments({ roomId: room._id }), accepted.length);
  });

  it('the same user firing the same request many times gets one booking', async () => {
    const room = await t.createRoomDirect();
    const [student] = await makeStudents(1);
    const body = t.bookingBody(room._id, { date: dateIn(5) });
    const results = await Promise.all(Array.from({ length: 6 }, () => t.api('POST', '/bookings', { token: student.token, body })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(await t.models.Booking.countDocuments({ roomId: room._id }), 1);
  });
});

describe('simultaneous state changes', () => {
  it('two admins approving the same booking: one 200, one 409', async () => {
    const room = await t.createRoomDirect();
    const [student] = await makeStudents(1);
    const created = await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) });
    const id = created.body.data.booking.id;

    const [a, b] = await Promise.all([
      t.api('PATCH', `/bookings/${id}/approve`, { token: admin.token }),
      t.api('PATCH', `/bookings/${id}/approve`, { token: admin2.token }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const stored = await t.models.Booking.findById(id);
    assert.equal(stored.status, 'approved');
    assert.equal(stored.statusHistory.filter((h) => h.status === 'approved').length, 1, 'history must not record the approval twice');
  });

  it('approve and reject at the same moment: exactly one wins and the slots match the outcome', async () => {
    const room = await t.createRoomDirect();
    const [student] = await makeStudents(1);
    const created = await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) });
    const id = created.body.data.booking.id;

    const [approve, reject] = await Promise.all([
      t.api('PATCH', `/bookings/${id}/approve`, { token: admin.token }),
      t.api('PATCH', `/bookings/${id}/reject`, { token: admin2.token, body: { reason: 'race' } }),
    ]);
    assert.deepEqual([approve.status, reject.status].sort(), [200, 409]);
    const stored = await t.models.Booking.findById(id);
    const slots = await t.models.BookingSlot.countDocuments({ bookingId: id });
    assert.equal(slots, stored.status === 'approved' ? 2 : 0);
  });

  it('cancelling the same booking many times at once succeeds exactly once', async () => {
    const room = await t.createRoomDirect();
    const [student] = await makeStudents(1);
    const created = await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) });
    const id = created.body.data.booking.id;

    const results = await Promise.all(Array.from({ length: 5 }, () => t.api('PATCH', `/bookings/${id}/cancel`, { token: student.token, body: {} })));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409));
    assert.equal(await t.models.BookingSlot.countDocuments({ bookingId: id }), 0);
  });
});

// Check-in needs a booking that is inside its check-in window right now.
const nowMinutes = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
const SLOT_START = Math.floor(nowMinutes / 30) * 30;
const SLOT_END = SLOT_START + 60;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const skipCheckIn = SLOT_END > 23 * 60 + 59 && 'skipped after 23:00 UTC (no valid booking window left today)';

describe('simultaneous check-ins', { skip: skipCheckIn }, () => {
  const todayBooking = async (owner, room) =>
    t.models.Booking.create({
      userId: owner.user._id, roomId: room._id, date: new Date(`${dateIn(0)}T00:00:00.000Z`),
      startTime: hhmm(SLOT_START), endTime: hhmm(SLOT_END), purpose: 'Concurrency check-in test', participants: 1, status: 'approved',
      statusHistory: [{ status: 'approved', changedAt: new Date(), changedBy: null, note: 'test' }],
    });

  it('8 parallel check-ins for one booking: exactly one succeeds, the rest are duplicates', async () => {
    const [owner] = await makeStudents(1);
    const room = await t.createRoomDirect();
    const booking = await todayBooking(owner, room);

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        t.api('POST', '/qr/check-in', { token: owner.token, body: { roomToken: room.qrCodeId, bookingId: booking.bookingId } })
      )
    );
    assert.equal(results.filter((r) => r.status === 200).length, 1, `statuses: ${results.map((r) => r.status)}`);
    assert.ok(
      results.filter((r) => r.status !== 200).every((r) => r.status === 409 && ['ALREADY_CHECKED_IN', 'CHECKIN_CONFLICT'].includes(r.body.code)),
      JSON.stringify(results.map((r) => [r.status, r.body.code]))
    );
    assert.equal(await t.models.CheckInLog.countDocuments({ bookingId: booking._id, result: 'granted' }), 1);
    assert.equal(await t.models.SecurityLog.countDocuments({ action: 'checkin_success', description: new RegExp(booking.bookingId) }), 1);
    const stored = await t.models.Booking.findById(booking._id);
    assert.equal(stored.checkInStatus, 'checked_in');
    assert.ok(stored.checkedInAt);
  });

  it('the owner racing an intruder: only the owner can ever succeed', async () => {
    const [owner, intruder] = await makeStudents(2);
    const room = await t.createRoomDirect();
    const booking = await todayBooking(owner, room);
    const attempts = [owner, intruder, owner, intruder, owner, intruder].map((user) =>
      t.api('POST', '/qr/check-in', { token: user.token, body: { roomToken: room.qrCodeId, bookingId: booking.bookingId } })
    );
    const results = await Promise.all(attempts);
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    const stored = await t.models.Booking.findById(booking._id);
    assert.ok(stored.checkedInAt);
    assert.equal(await t.models.CheckInLog.countDocuments({ bookingId: booking._id, result: 'granted', verifiedBy: owner.user._id }), 1);
    assert.equal(await t.models.CheckInLog.countDocuments({ bookingId: booking._id, result: 'granted', verifiedBy: intruder.user._id }), 0);
  });
});
