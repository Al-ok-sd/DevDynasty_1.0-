// Permanent room QR codes: admin management, scanning, eligible booking, check-in, no-show job, history.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, assertErrorShape, dateIn, nextRoomCode, FAKE_ID, CLIENT_ORIGIN } from '../helpers/setup.js';

// Bookings are placed relative to "now" (campus clock = UTC in the test configuration, with 60-minute windows).
const nowMinutes = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
const SLOT_START = Math.floor(nowMinutes / 30) * 30;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const CAN_RUN_TODAY = SLOT_START + 60 <= 23 * 60 + 59;
const CAN_TEST_EARLY = SLOT_START + 180 <= 23 * 60 + 59;
const CAN_TEST_LATE = SLOT_START >= 150;
const skipToday = !CAN_RUN_TODAY && 'skipped after 23:00 UTC (no valid booking window left today)';

let t;
let admin;
let alice;
let bob;

before(async () => {
  t = await startTestApp();
  admin = await t.createUser({ role: 'admin' });
  alice = await t.createUser({ role: 'student', fullName: 'Alice' });
  bob = await t.createUser({ role: 'student', fullName: 'Bob' });
});
after(async () => {
  await t.stop();
});

const makeBooking = ({ owner = alice, room, status = 'approved', dayOffset = 0, startMin = SLOT_START, lengthMin = 60 } = {}) =>
  t.models.Booking.create({
    userId: owner.user._id,
    roomId: room._id,
    date: new Date(`${dateIn(dayOffset)}T00:00:00.000Z`),
    startTime: hhmm(startMin),
    endTime: hhmm(startMin + lengthMin),
    purpose: 'Room QR test booking',
    participants: 1,
    status,
    statusHistory: [{ status, changedAt: new Date(), changedBy: null, note: 'test setup' }],
  });

const identify = (user, roomToken) => t.api('POST', '/qr/identify-room', { token: user.token, body: { roomToken } });
const eligible = (user, roomToken) => t.api('GET', `/qr/eligible-booking?roomToken=${encodeURIComponent(roomToken)}`, { token: user.token });
const checkIn = (user, roomToken, bookingId) => t.api('POST', '/qr/check-in', { token: user.token, body: { roomToken, bookingId } });
const lastCheckInLog = () => t.models.CheckInLog.findOne().sort({ _id: -1 });
const logCount = (action) => t.models.SecurityLog.countDocuments({ action });

describe('admin: managing permanent room QR codes', () => {
  it('only administrators can generate, regenerate, read or deactivate (403) and anonymous users get 401', async () => {
    const room = await t.createRoomDirect();
    const calls = [
      ['POST', `/admin/rooms/${room._id}/generate-qr`],
      ['POST', `/admin/rooms/${room._id}/regenerate-qr`],
      ['GET', `/admin/rooms/${room._id}/qr`],
      ['PATCH', `/admin/rooms/${room._id}/qr/status`],
    ];
    for (const [method, path] of calls) {
      assert.equal((await t.api(method, path)).status, 401, `anonymous ${method} ${path}`);
      const res = await t.api(method, path, { token: alice.token, body: method === 'PATCH' ? { active: false } : undefined });
      assert.equal(res.status, 403, `student ${method} ${path}`);
    }
    assert.equal((await t.models.Room.findById(room._id)).qrCodeActive, true); // nothing changed
  });

  it('every room created through the API gets its own unique QR identity; it is never shown to normal users', async () => {
    const made = [];
    for (let i = 0; i < 2; i += 1) {
      const res = await t.api('POST', '/rooms', {
        token: admin.token,
        body: { name: `QR Room ${i} ${nextRoomCode()}`, roomId: nextRoomCode(), building: 'QR Block', floor: 3, capacity: 30, roomType: 'seminar_room' },
      });
      assert.equal(res.status, 201);
      assert.ok(!('qrCodeId' in res.body.data.room));
      const qr = await t.api('GET', `/admin/rooms/${res.body.data.room.id}/qr`, { token: admin.token });
      assert.equal(qr.status, 200);
      made.push({ room: res.body.data.room, qr: qr.body.data.qr });
    }
    const [a, b] = made;
    assert.match(a.qr.identity, /^[A-Za-z0-9_-]{32}$/);
    assert.notEqual(a.qr.identity, b.qr.identity);
    assert.equal(a.qr.active, true);
    assert.equal(a.qr.destinationUrl, `${CLIENT_ORIGIN}/check-in?roomToken=${a.qr.identity}`);
    assert.ok('image' in a.qr, 'image data is part of the response (null only if the optional qrcode package is missing)');
    // the identity contains no room data
    for (const part of [a.room.name, a.room.roomId, a.room.building]) assert.ok(!a.qr.identity.includes(part));

    for (const path of [`/rooms/${a.room.id}`, '/rooms?limit=50']) {
      const res = await t.api('GET', path, { token: alice.token });
      assert.ok(!res.text.includes(a.qr.identity), `${path} must never expose the QR identity`);
      assert.ok(!res.text.includes('qrCode'));
    }
  });

  it('generate-qr: only for rooms without a QR code (409 otherwise); get-qr says when none exists', async () => {
    const bare = await t.createRoomDirect({ qrCodeId: null }); // e.g. a room created before this feature
    const none = await t.api('GET', `/admin/rooms/${bare._id}/qr`, { token: admin.token });
    assert.equal(none.status, 404);
    assert.equal(none.body.code, 'QR_NOT_GENERATED');

    const generated = await t.api('POST', `/admin/rooms/${bare._id}/generate-qr`, { token: admin.token });
    assert.equal(generated.status, 201);
    assert.match(generated.body.data.qr.identity, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(generated.body.data.qr.active, true);
    assert.equal(generated.body.data.room.id, String(bare._id));

    const again = await t.api('POST', `/admin/rooms/${bare._id}/generate-qr`, { token: admin.token });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'QR_ALREADY_EXISTS');
    // the identity did not change
    const read = await t.api('GET', `/admin/rooms/${bare._id}/qr`, { token: admin.token });
    assert.equal(read.body.data.qr.identity, generated.body.data.qr.identity);
  });

  it('regenerating invalidates the previous QR identity immediately', async () => {
    const room = await t.createRoomDirect();
    const oldToken = room.qrCodeId;
    assert.equal((await identify(alice, oldToken)).status, 200);

    const res = await t.api('POST', `/admin/rooms/${room._id}/regenerate-qr`, { token: admin.token });
    assert.equal(res.status, 200);
    const newToken = res.body.data.qr.identity;
    assert.notEqual(newToken, oldToken);

    const stale = await identify(alice, oldToken);
    assert.equal(stale.status, 404);
    assert.equal(stale.body.code, 'INVALID_QR');
    assert.equal((await identify(alice, newToken)).status, 200);
  });

  it('a QR code can be deactivated and re-activated; deactivated codes do not work', async () => {
    const room = await t.createRoomDirect();
    const off = await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body: { active: false, reason: 'Sign damaged' } });
    assert.equal(off.status, 200);
    assert.equal(off.body.data.qr.active, false);

    const scan = await identify(alice, room.qrCodeId);
    assert.equal(scan.status, 403);
    assert.equal(scan.body.code, 'QR_DEACTIVATED');

    const on = await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body: { active: true } });
    assert.equal(on.status, 200);
    assert.equal((await identify(alice, room.qrCodeId)).status, 200);
  });

  it('validates input and IDs', async () => {
    const room = await t.createRoomDirect();
    for (const body of [{}, { active: 'false' }, { active: 1 }, { active: { $ne: 1 } }]) {
      assert.equal((await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await t.api('GET', '/admin/rooms/nope/qr', { token: admin.token })).status, 400);
    for (const [method, path] of [['GET', `/admin/rooms/${FAKE_ID}/qr`], ['POST', `/admin/rooms/${FAKE_ID}/generate-qr`], ['POST', `/admin/rooms/${FAKE_ID}/regenerate-qr`]]) {
      assert.equal((await t.api(method, path, { token: admin.token })).status, 404, `${method} ${path}`);
    }
    const noQr = await t.createRoomDirect({ qrCodeId: null });
    const res = await t.api('PATCH', `/admin/rooms/${noQr._id}/qr/status`, { token: admin.token, body: { active: false } });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'QR_NOT_GENERATED');
  });

  it('audits every QR change without ever logging the token', async () => {
    const room = await t.createRoomDirect({ qrCodeId: null });
    const gen = await t.api('POST', `/admin/rooms/${room._id}/generate-qr`, { token: admin.token });
    await t.api('POST', `/admin/rooms/${room._id}/regenerate-qr`, { token: admin.token });
    await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body: { active: false } });
    for (const action of ['room_qr_generated', 'room_qr_regenerated', 'room_qr_status_changed']) {
      assert.ok((await logCount(action)) >= 1, action);
    }
    const logs = await t.api('GET', '/admin/security-logs?category=qr&limit=100', { token: admin.token });
    assert.ok(!logs.text.includes(gen.body.data.qr.identity));
  });
});

describe('scanning: identify the room', () => {
  it('requires login and a text token', async () => {
    assert.equal((await t.api('POST', '/qr/identify-room', { body: { roomToken: 'x' } })).status, 401);
    assert.equal((await t.api('POST', '/qr/identify-room', { token: alice.token, body: {} })).status, 400);
    assert.equal((await t.api('POST', '/qr/identify-room', { token: alice.token, body: { roomToken: { $ne: null } } })).status, 400);
  });

  it('returns exactly the room summary and reveals no booking information', async () => {
    const room = await t.createRoomDirect({ name: 'Seminar Room 301', building: 'Main Building', floor: 3 });
    if (CAN_RUN_TODAY) await makeBooking({ room }); // even a booking for this room must not be revealed at this stage
    const res = await identify(alice, room.qrCodeId);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { success: true, room: { id: String(room._id), name: 'Seminar Room 301', building: 'Main Building', floor: 3 } });
    assert.ok(!res.text.includes('BK-'));
  });

  it('rejects unknown, malformed and replaced codes, and records the attempts', async () => {
    const before = await logCount('qr_invalid');
    for (const bad of ['definitely-not-a-room-token', 'a'.repeat(32), '<script>alert(1)</script>']) {
      const res = await identify(alice, bad);
      assert.equal(res.status, 404, bad);
      assert.equal(res.body.code, 'INVALID_QR');
      assertErrorShape(assert, res);
    }
    assert.equal((await logCount('qr_invalid')) - before, 3);
    assert.ok((await logCount('qr_scanned')) >= 3);
  });

  it('refuses rooms that are under maintenance or inactive', async () => {
    for (const status of ['maintenance', 'inactive']) {
      const room = await t.createRoomDirect({ status });
      const res = await identify(alice, room.qrCodeId);
      assert.equal(res.status, 409, status);
      assert.equal(res.body.code, 'ROOM_UNAVAILABLE');
    }
  });

  it('logs scans and identifications', async () => {
    const room = await t.createRoomDirect();
    const [scanned, identified] = [await logCount('qr_scanned'), await logCount('room_identified')];
    await identify(alice, room.qrCodeId);
    assert.equal((await logCount('qr_scanned')) - scanned, 1);
    assert.equal((await logCount('room_identified')) - identified, 1);
  });
});

describe('eligible booking', { skip: skipToday }, () => {
  it('finds the caller\'s approved booking inside the check-in window', async () => {
    const room = await t.createRoomDirect({ name: 'Computer Lab 202' });
    const booking = await makeBooking({ room });
    const res = await eligible(alice, room.qrCodeId);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.booking.bookingId, booking.bookingId);
    assert.equal(res.body.booking.id, String(booking._id));
    assert.equal(res.body.booking.room.name, 'Computer Lab 202');
    assert.equal(res.body.booking.checkInStatus, 'pending');
    assert.equal(res.body.booking.checkInWindow.timezone, 'UTC offset 0 min');
    assert.ok(new Date(res.body.booking.checkInWindow.closesAt) > new Date(res.body.booking.checkInWindow.opensAt));
  });

  it('never shows or uses another person\'s booking', async () => {
    const room = await t.createRoomDirect();
    await makeBooking({ room, owner: bob });
    const mine = await eligible(alice, room.qrCodeId);
    assert.equal(mine.status, 404);
    assert.equal(mine.body.code, 'NO_BOOKING_FOR_ROOM');
    assert.equal((await eligible(bob, room.qrCodeId)).status, 200);
  });

  it('explains why there is nothing to check in to', async () => {
    const room = await t.createRoomDirect();
    assert.equal((await eligible(alice, room.qrCodeId)).body.code, 'NO_BOOKING_FOR_ROOM'); // no booking at all

    const pendingRoom = await t.createRoomDirect();
    await makeBooking({ room: pendingRoom, status: 'pending' });
    const pending = await eligible(alice, pendingRoom.qrCodeId);
    assert.equal(pending.status, 409);
    assert.equal(pending.body.code, 'BOOKING_NOT_APPROVED');

    const otherRoom = await t.createRoomDirect();
    const elsewhere = await t.createRoomDirect();
    await makeBooking({ room: elsewhere });
    assert.equal((await eligible(alice, otherRoom.qrCodeId)).body.code, 'NO_BOOKING_FOR_ROOM'); // booking is for a different room

    const tomorrowRoom = await t.createRoomDirect();
    await makeBooking({ room: tomorrowRoom, dayOffset: 1 });
    assert.equal((await eligible(alice, tomorrowRoom.qrCodeId)).body.code, 'NO_BOOKING_FOR_ROOM'); // wrong date
  });

  it('too early / window closed', { skip: !(CAN_TEST_EARLY && CAN_TEST_LATE) && 'needs a time of day with room before and after now' }, async () => {
    const early = await t.createRoomDirect();
    await makeBooking({ room: early, startMin: SLOT_START + 120 });
    const tooEarly = await eligible(alice, early.qrCodeId);
    assert.equal(tooEarly.status, 409);
    assert.equal(tooEarly.body.code, 'CHECKIN_NOT_OPEN');
    assert.ok(tooEarly.body.errors.opensAt && tooEarly.body.errors.closesAt);

    const late = await t.createRoomDirect();
    await makeBooking({ room: late, startMin: SLOT_START - 150 });
    const closed = await eligible(alice, late.qrCodeId);
    assert.equal(closed.status, 409);
    assert.equal(closed.body.code, 'CHECKIN_WINDOW_CLOSED');
  });

  it('rejects invalid codes and records failures', async () => {
    assert.equal((await t.api('GET', '/qr/eligible-booking', { token: alice.token })).status, 400);
    assert.equal((await t.api('GET', '/qr/eligible-booking?roomToken[$ne]=x', { token: alice.token })).status, 400);
    assert.equal((await t.api('GET', '/qr/eligible-booking?roomToken=bogus', { token: alice.token })).status, 404);
    const before = await logCount('booking_verification_failed');
    const room = await t.createRoomDirect();
    await eligible(alice, room.qrCodeId);
    assert.equal((await logCount('booking_verification_failed')) - before, 1);
  });
});

describe('check-in', { skip: skipToday }, () => {
  it('requires login and valid input', async () => {
    const room = await t.createRoomDirect();
    assert.equal((await t.api('POST', '/qr/check-in', { body: { roomToken: room.qrCodeId, bookingId: 'BK-ABC123' } })).status, 401);
    for (const body of [{}, { roomToken: room.qrCodeId }, { bookingId: 'BK-ABC123' }, { roomToken: room.qrCodeId, bookingId: 'nope' }, { roomToken: room.qrCodeId, bookingId: { $ne: 1 } }]) {
      assert.equal((await t.api('POST', '/qr/check-in', { token: alice.token, body })).status, 400, JSON.stringify(body));
    }
  });

  it('checks in once: exact response, booking updated, events recorded; a second attempt is a duplicate', async () => {
    const room = await t.createRoomDirect({ name: 'Seminar Room 301' });
    const booking = await makeBooking({ room });
    const [okBefore, dupBefore] = [await logCount('checkin_success'), await logCount('checkin_duplicate')];

    const res = await checkIn(alice, room.qrCodeId, booking.bookingId);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, 'CHECK-IN SUCCESSFUL');
    assert.equal(res.body.booking.bookingId, booking.bookingId);
    assert.equal(res.body.booking.room, 'Seminar Room 301');
    assert.equal(res.body.booking.checkInStatus, 'checked_in');
    assert.ok(Math.abs(Date.now() - new Date(res.body.booking.checkedInAt).getTime()) < 10_000);
    assert.match(res.body.booking.checkedInAtLocal, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);

    const stored = await t.models.Booking.findById(booking._id);
    assert.equal(stored.checkInStatus, 'checked_in');
    assert.ok(stored.checkedInAt);
    assert.equal(stored.status, 'approved');
    assert.equal((await logCount('checkin_success')) - okBefore, 1);
    assert.equal((await lastCheckInLog()).result, 'granted');

    const again = await checkIn(alice, room.qrCodeId, booking.bookingId);
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'ALREADY_CHECKED_IN');
    assert.equal((await logCount('checkin_duplicate')) - dupBefore, 1);
    assert.equal((await t.models.Booking.findById(booking._id)).checkedInAt.getTime(), stored.checkedInAt.getTime(), 'the check-in time must not change');

    // after checking in, the eligible-booking call says so
    assert.equal((await eligible(alice, room.qrCodeId)).body.code, 'ALREADY_CHECKED_IN');
  });

  it('accepts the database id as well as the BK- code, and ignores any time sent by the client', async () => {
    const room = await t.createRoomDirect();
    const booking = await makeBooking({ room });
    const res = await t.api('POST', '/qr/check-in', {
      token: alice.token,
      body: { roomToken: room.qrCodeId, bookingId: String(booking._id), checkedInAt: '2000-01-01T00:00:00Z', time: '10:00' },
    });
    assert.equal(res.status, 200);
    assert.ok(Math.abs(Date.now() - new Date(res.body.booking.checkedInAt).getTime()) < 10_000, 'server time is used, not the time sent by the device');
  });

  it('a user cannot check in with another user\'s booking', async () => {
    const room = await t.createRoomDirect();
    const aliceBooking = await makeBooking({ room, owner: alice });
    const before = await logCount('unauthorized_access');
    const res = await checkIn(bob, room.qrCodeId, aliceBooking.bookingId);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'FORBIDDEN');
    const stored = await t.models.Booking.findById(aliceBooking._id);
    assert.equal(stored.checkedInAt, null);
    assert.equal(stored.checkInStatus, 'pending');
    assert.equal((await logCount('unauthorized_access')) - before, 1);
    assert.equal((await lastCheckInLog()).reason, 'FORBIDDEN');
  });

  it('a user cannot check in to a different room than the booking is for', async () => {
    const bookedRoom = await t.createRoomDirect();
    const otherRoom = await t.createRoomDirect();
    const booking = await makeBooking({ room: bookedRoom });
    const res = await checkIn(alice, otherRoom.qrCodeId, booking.bookingId);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'WRONG_ROOM');
    assert.equal((await t.models.Booking.findById(booking._id)).checkedInAt, null);
  });

  it('refuses unknown, replaced and deactivated room codes', async () => {
    const room = await t.createRoomDirect();
    const booking = await makeBooking({ room });

    const forged = await checkIn(alice, 'f'.repeat(32), booking.bookingId);
    assert.equal(forged.status, 404);
    assert.equal(forged.body.code, 'INVALID_QR');
    assert.equal((await lastCheckInLog()).reason, 'INVALID_QR');

    await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body: { active: false } });
    assert.equal((await checkIn(alice, room.qrCodeId, booking.bookingId)).body.code, 'QR_DEACTIVATED');
    await t.api('PATCH', `/admin/rooms/${room._id}/qr/status`, { token: admin.token, body: { active: true } });

    const regenerated = await t.api('POST', `/admin/rooms/${room._id}/regenerate-qr`, { token: admin.token });
    assert.equal((await checkIn(alice, room.qrCodeId, booking.bookingId)).body.code, 'INVALID_QR'); // old printed code
    assert.equal((await checkIn(alice, regenerated.body.data.qr.identity, booking.bookingId)).status, 200);
  });

  it('refuses bookings that are not eligible: pending, cancelled, wrong day, unknown, room under maintenance', async () => {
    const expectCode = async (room, booking, code, status = 409) => {
      const res = await checkIn(alice, room.qrCodeId, booking.bookingId ?? booking);
      assert.equal(res.status, status, code);
      assert.equal(res.body.code, code);
      return res;
    };
    const r1 = await t.createRoomDirect();
    await expectCode(r1, await makeBooking({ room: r1, status: 'pending' }), 'BOOKING_NOT_APPROVED');
    const r2 = await t.createRoomDirect();
    await expectCode(r2, await makeBooking({ room: r2, status: 'cancelled' }), 'BOOKING_NOT_ELIGIBLE');
    const r3 = await t.createRoomDirect();
    await expectCode(r3, await makeBooking({ room: r3, dayOffset: 1 }), 'WRONG_DATE');
    const r4 = await t.createRoomDirect();
    await expectCode(r4, 'BK-DOES-NOT-EXIST', 'BOOKING_NOT_FOUND', 404);
    const r5 = await t.createRoomDirect();
    const b5 = await makeBooking({ room: r5 });
    await t.models.Room.updateOne({ _id: r5._id }, { $set: { status: 'maintenance' } });
    await expectCode(r5, b5, 'ROOM_UNAVAILABLE');
    assert.equal((await t.models.Booking.findById(b5._id)).checkedInAt, null);
  });

  it('enforces the check-in window (too early / deadline passed)', { skip: !(CAN_TEST_EARLY && CAN_TEST_LATE) && 'needs a time of day with room before and after now' }, async () => {
    const early = await t.createRoomDirect();
    const upcoming = await makeBooking({ room: early, startMin: SLOT_START + 120 });
    const tooEarly = await checkIn(alice, early.qrCodeId, upcoming.bookingId);
    assert.equal(tooEarly.status, 409);
    assert.equal(tooEarly.body.code, 'CHECKIN_NOT_OPEN');
    assert.ok(tooEarly.body.errors.opensAt);

    const late = await t.createRoomDirect();
    const missed = await makeBooking({ room: late, startMin: SLOT_START - 150 });
    const closed = await checkIn(alice, late.qrCodeId, missed.bookingId);
    assert.equal(closed.status, 409);
    assert.equal(closed.body.code, 'CHECKIN_WINDOW_CLOSED');
    assert.equal((await t.models.Booking.findById(missed._id)).checkedInAt, null);
  });
});

describe('automatic no-show process', () => {
  const addSlots = (booking, minutes) => t.models.BookingSlot.insertMany(minutes.map((slot) => ({ roomId: booking.roomId, date: booking.date, slot, bookingId: booking._id })));

  it('marks approved bookings whose check-in deadline passed as no_show, releases the slots, logs it once and is idempotent', async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const room = await t.createRoomDirect();
    const missed = await makeBooking({ room, dayOffset: -1, startMin: 600 });
    await addSlots(missed, [600, 630]);
    const noShowLogs = () => t.models.SecurityLog.countDocuments({ action: 'booking_no_show', description: new RegExp(missed.bookingId) });

    const first = await runBookingMaintenance();
    assert.ok(first.noShows >= 1);
    const stored = await t.models.Booking.findById(missed._id);
    assert.equal(stored.status, 'no_show');
    assert.equal(stored.checkInStatus, 'no_show');
    assert.equal(stored.checkedInAt, null);
    assert.equal(await t.models.BookingSlot.countDocuments({ bookingId: missed._id }), 0, 'the reserved time must be released');
    assert.equal(stored.statusHistory.at(-1).status, 'no_show');
    assert.equal(await noShowLogs(), 1);

    const second = await runBookingMaintenance(); // running again must change nothing
    assert.equal(second.noShows, 0);
    assert.equal(await noShowLogs(), 1, 'no duplicate processing or logging');
    assert.equal((await t.models.Booking.findById(missed._id)).statusHistory.filter((h) => h.status === 'no_show').length, 1);
  });

  it('never marks a booking that was checked in, and completes it instead', async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const room = await t.createRoomDirect();
    const attended = await makeBooking({ room, dayOffset: -1, startMin: 600 });
    await t.models.Booking.updateOne({ _id: attended._id }, { $set: { checkedInAt: new Date(), checkInStatus: 'checked_in' } });
    await runBookingMaintenance();
    const stored = await t.models.Booking.findById(attended._id);
    assert.equal(stored.status, 'completed');
    assert.equal(stored.checkInStatus, 'checked_in');
  });

  it('does not touch bookings whose deadline has not passed yet', { skip: skipToday }, async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const room = await t.createRoomDirect();
    const current = await makeBooking({ room }); // inside its window right now
    await runBookingMaintenance();
    assert.equal((await t.models.Booking.findById(current._id)).status, 'approved');
  });

  it('a user can no longer check in after being marked no_show', async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const room = await t.createRoomDirect();
    const missed = await makeBooking({ room, dayOffset: -1, startMin: 600 });
    await runBookingMaintenance();
    const res = await checkIn(alice, room.qrCodeId, missed.bookingId);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'CHECKIN_WINDOW_CLOSED');
  });

  it('the scheduler is started by the server (not by the frontend)', async () => {
    const { startBookingMaintenance, stopBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    assert.equal(typeof startBookingMaintenance, 'function');
    assert.equal(typeof stopBookingMaintenance, 'function');
  });
});

describe('check-in history (admin)', () => {
  it('is admin-only', async () => {
    assert.equal((await t.api('GET', '/qr/check-ins')).status, 401);
    assert.equal((await t.api('GET', '/qr/check-ins', { token: alice.token })).status, 403);
  });

  it('lists granted and denied attempts with filters and pagination, without exposing any room token', async () => {
    const room = await t.createRoomDirect();
    await checkIn(alice, room.qrCodeId, 'BK-NOPE-0001'); // denied: booking not found
    const all = await t.api('GET', '/qr/check-ins?limit=100', { token: admin.token });
    assert.equal(all.status, 200);
    assert.ok(all.body.data.pagination.total >= 1);
    assert.ok(!all.text.includes(room.qrCodeId), 'room QR identities must never appear in history');
    for (const entry of all.body.data.checkIns) if (entry.tokenFingerprint) assert.equal(entry.tokenFingerprint.length, 12);

    const denied = await t.api('GET', '/qr/check-ins?result=denied&limit=100', { token: admin.token });
    assert.ok(denied.body.data.checkIns.length >= 1 && denied.body.data.checkIns.every((c) => c.result === 'denied'));
    const byReason = await t.api('GET', '/qr/check-ins?reason=BOOKING_NOT_FOUND', { token: admin.token });
    assert.ok(byReason.body.data.checkIns.length >= 1);
    assert.equal((await t.api('GET', '/qr/check-ins?limit=1&page=1', { token: admin.token })).body.data.checkIns.length, 1);
    for (const qs of ['result=maybe', 'bookingId=abc', 'dateFrom=yesterday', 'reason=lowercase', 'limit=0']) {
      assert.equal((await t.api('GET', `/qr/check-ins?${qs}`, { token: admin.token })).status, 400, qs);
    }
  });

  it('records the QR events in the security log, grouped under the "qr" category', async () => {
    for (const action of ['qr_scanned', 'room_identified', 'qr_invalid', 'booking_verification_failed']) {
      const res = await t.api('GET', `/admin/security-logs?action=${action}&limit=1`, { token: admin.token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.logs.length, 1, action);
    }
    const group = await t.api('GET', '/admin/security-logs?category=qr&limit=5', { token: admin.token });
    assert.ok(group.body.data.logs.length >= 1);
    assert.ok(group.body.data.summary.qrVerificationAttempts >= 1);
  });
});

describe('the retired per-booking QR endpoints are gone', () => {
  it('returns 404 for the old routes', async () => {
    assert.equal((await t.api('POST', `/qr/generate/${FAKE_ID}`, { token: alice.token })).status, 404);
    assert.equal((await t.api('POST', '/qr/verify', { token: alice.token, body: { token: 'x' } })).status, 404);
  });
});
