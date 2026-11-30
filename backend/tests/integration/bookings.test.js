import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, assertErrorShape, dateIn, FAKE_ID } from '../helpers/setup.js';

let t;
let admin;
let teacher;
let alice;
let bob;
let room;

before(async () => {
  t = await startTestApp();
  admin = await t.createUser({ role: 'admin' });
  teacher = await t.createUser({ role: 'teacher' });
  alice = await t.createUser({ role: 'student', fullName: 'Alice' });
  bob = await t.createUser({ role: 'student', fullName: 'Bob' });
  room = await t.createRoomDirect({ capacity: 20 });
});
after(async () => {
  await t.stop();
});

const book = (user, over = {}, roomDoc = room) => t.api('POST', '/bookings', { token: user.token, body: t.bookingBody(roomDoc._id, over) });
const slotCount = (bookingDbId) => t.models.BookingSlot.countDocuments({ bookingId: bookingDbId });

describe('creating bookings', () => {
  it('requires authentication', async () => {
    const res = await t.api('POST', '/bookings', { body: t.bookingBody(room._id) });
    assert.equal(res.status, 401);
  });

  it('student booking is PENDING, has a unique booking ID and holds its slots', async () => {
    const res = await book(alice, { date: dateIn(2), startTime: '09:00', endTime: '10:30' });
    assert.equal(res.status, 201);
    const b = res.body.data.booking;
    assert.equal(b.status, 'pending');
    assert.match(b.bookingId, /^BK-/);
    assert.equal(b.room.name, room.name);
    assert.equal(b.statusHistory.length, 1);
    assert.ok(!('qrToken' in b), 'QR tokens are never part of booking responses');
    assert.equal(b.checkInStatus, 'pending');
    assert.ok(new Date(b.checkInWindow.closesAt) > new Date(b.checkInWindow.opensAt));
    assert.equal(b.checkedInAt, null);
    assert.equal(await slotCount(b.id), 3); // 09:00, 09:30, 10:00
    const second = await book(bob, { date: dateIn(2), startTime: '15:00', endTime: '16:00' });
    assert.notEqual(second.body.data.booking.bookingId, b.bookingId);
  });

  it('teacher and admin bookings are APPROVED automatically (configurable policy)', async () => {
    const asTeacher = await book(teacher, { date: dateIn(3), startTime: '09:00', endTime: '10:00' });
    assert.equal(asTeacher.status, 201);
    assert.equal(asTeacher.body.data.booking.status, 'approved');
    assert.match(asTeacher.body.data.booking.statusHistory[0].note, /Auto-approved/);
    const asAdmin = await book(admin, { date: dateIn(3), startTime: '11:00', endTime: '12:00' });
    assert.equal(asAdmin.body.data.booking.status, 'approved');
  });

  it('rejects invalid input (400)', async () => {
    const cases = [
      { over: { roomId: 'abc' } },
      { over: { date: '2026-02-30' } },
      { over: { date: 'tomorrow' } },
      { over: { startTime: '9:00' } },
      { over: { endTime: '09:00', startTime: '10:00' } },
      { over: { purpose: 'a' } },
      { over: { participants: 0 } },
      { over: { participants: 'many' } },
      { over: { participants: { $gt: 1 } } },
      { over: { purpose: { $ne: null } } },
    ];
    for (const { over } of cases) {
      const res = await book(alice, over);
      assert.equal(res.status, 400, JSON.stringify(over));
      assertErrorShape(assert, res);
    }
  });

  it('enforces booking rules with specific error codes', async () => {
    const expectCode = async (over, code, status = 400) => {
      const res = await book(alice, { date: dateIn(4), ...over });
      assert.equal(res.status, status, JSON.stringify(over));
      assert.equal(res.body.code, code, JSON.stringify(over));
    };
    await expectCode({ startTime: '09:10', endTime: '10:00' }, 'INVALID_SLOT_ALIGNMENT');
    await expectCode({ startTime: '09:00', endTime: '13:30' }, 'DURATION_EXCEEDED');
    await expectCode({ startTime: '07:00', endTime: '08:00' }, 'OUTSIDE_OPERATING_HOURS');
    await expectCode({ startTime: '19:30', endTime: '20:30' }, 'OUTSIDE_OPERATING_HOURS');
    await expectCode({ date: dateIn(-1) }, 'BOOKING_IN_PAST');
    await expectCode({ date: dateIn(45) }, 'TOO_FAR_AHEAD');
    await expectCode({ participants: 21 }, 'CAPACITY_EXCEEDED');
  });

  it('refuses unknown rooms (404) and rooms under maintenance or inactive (409/404)', async () => {
    const unknown = await t.api('POST', '/bookings', { token: alice.token, body: t.bookingBody(FAKE_ID) });
    assert.equal(unknown.status, 404);
    const maintenance = await t.createRoomDirect({ status: 'maintenance' });
    const m = await book(alice, {}, maintenance);
    assert.equal(m.status, 409);
    assert.equal(m.body.code, 'ROOM_NOT_BOOKABLE');
    const inactive = await t.createRoomDirect({ status: 'inactive' });
    assert.equal((await book(alice, {}, inactive)).status, 404);
  });
});

describe('conflicts', () => {
  const date = dateIn(6);
  let first;

  it('the same slot cannot be booked twice, even by different users', async () => {
    first = await book(alice, { date, startTime: '10:00', endTime: '11:00' });
    assert.equal(first.status, 201);
    const clash = await book(bob, { date, startTime: '10:00', endTime: '11:00' });
    assert.equal(clash.status, 409);
    assert.equal(clash.body.code, 'SLOT_CONFLICT');
  });

  it('partial overlaps are refused from both sides and when fully contained', async () => {
    for (const [s, e] of [['09:30', '10:30'], ['10:30', '11:30'], ['09:00', '12:00'], ['10:30', '11:00']]) {
      const res = await book(bob, { date, startTime: s, endTime: e });
      assert.equal(res.status, 409, `${s}-${e}`);
    }
  });

  it('back-to-back bookings are allowed', async () => {
    assert.equal((await book(bob, { date, startTime: '11:00', endTime: '12:00' })).status, 201);
    assert.equal((await book(bob, { date, startTime: '09:00', endTime: '10:00' })).status, 201);
  });

  it('the same time in a different room or on a different day is fine', async () => {
    const other = await t.createRoomDirect();
    assert.equal((await book(bob, { date, startTime: '10:00', endTime: '11:00' }, other)).status, 201);
    assert.equal((await book(bob, { date: dateIn(7), startTime: '10:00', endTime: '11:00' })).status, 201);
  });

  it('a request that fails half-way leaves no stray slot claims behind', async () => {
    // Bob holds 15:00-16:00 on this day (created above). Alice's 14:00-16:00 claims 14:00 and 14:30 first,
    // then hits Bob's slot, so those two early claims must be rolled back / cleaned up.
    const before = await t.models.BookingSlot.countDocuments();
    const res = await book(alice, { date: dateIn(2), startTime: '14:00', endTime: '16:00' });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'SLOT_CONFLICT');
    assert.equal(await t.models.BookingSlot.countDocuments(), before);
    // and the early part of that window is still free for someone else
    assert.equal((await book(bob, { date: dateIn(2), startTime: '14:00', endTime: '15:00' })).status, 201);
  });
});

describe('my bookings and booking details', () => {
  it('my-bookings returns only the caller\'s bookings, with filters and pagination', async () => {
    const mine = await t.api('GET', '/bookings/my-bookings?limit=50', { token: alice.token });
    assert.equal(mine.status, 200);
    assert.ok(mine.body.data.bookings.length >= 1);
    assert.ok(mine.body.data.bookings.every((b) => b.userId === alice.id));

    const pending = await t.api('GET', '/bookings/my-bookings?status=pending', { token: alice.token });
    assert.ok(pending.body.data.bookings.every((b) => b.status === 'pending'));
    const onDate = await t.api('GET', `/bookings/my-bookings?date=${dateIn(2)}`, { token: alice.token });
    assert.ok(onDate.body.data.bookings.every((b) => b.date === dateIn(2)));
    const paged = await t.api('GET', '/bookings/my-bookings?limit=1&page=1', { token: alice.token });
    assert.equal(paged.body.data.bookings.length, 1);
    assert.ok(paged.body.data.pagination.total >= 1);
  });

  it('cannot be tricked into listing someone else\'s bookings', async () => {
    const res = await t.api('GET', `/bookings/my-bookings?userId=${bob.id}&limit=50`, { token: alice.token });
    assert.equal(res.status, 200);
    assert.ok(res.body.data.bookings.every((b) => b.userId === alice.id));
    assert.equal((await t.api('GET', '/bookings/my-bookings?status[$ne]=x', { token: alice.token })).status, 400);
    assert.equal((await t.api('GET', '/bookings/my-bookings?status=bogus', { token: alice.token })).status, 400);
  });

  it('only the owner or an administrator can open a booking', async () => {
    const created = await book(alice, { date: dateIn(8), startTime: '14:00', endTime: '15:00' });
    const id = created.body.data.booking.id;
    assert.equal((await t.api('GET', `/bookings/${id}`, { token: alice.token })).status, 200);
    const other = await t.api('GET', `/bookings/${id}`, { token: bob.token });
    assert.equal(other.status, 403);
    assert.equal(other.body.code, 'FORBIDDEN');
    const asAdmin = await t.api('GET', `/bookings/${id}`, { token: admin.token });
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.body.data.booking.user.email, alice.email); // admin sees who booked
    const asOwner = await t.api('GET', `/bookings/${id}`, { token: alice.token });
    assert.ok(!('user' in asOwner.body.data.booking));
    assert.equal((await t.api('GET', '/bookings/not-an-id', { token: alice.token })).status, 400);
    assert.equal((await t.api('GET', `/bookings/${FAKE_ID}`, { token: alice.token })).status, 404);
  });
});

describe('cancellation', () => {
  it('another student cannot cancel (403) and nothing changes', async () => {
    const created = await book(alice, { date: dateIn(9), startTime: '10:00', endTime: '11:00' });
    const id = created.body.data.booking.id;
    const res = await t.api('PATCH', `/bookings/${id}/cancel`, { token: bob.token, body: {} });
    assert.equal(res.status, 403);
    assert.equal((await t.models.Booking.findById(id)).status, 'pending');
    assert.equal(await slotCount(id), 2);
  });

  it('the owner can cancel; the time is released and can be booked again; history is kept', async () => {
    const date = dateIn(10);
    const created = await book(alice, { date, startTime: '10:00', endTime: '11:00' });
    const id = created.body.data.booking.id;

    const res = await t.api('PATCH', `/bookings/${id}/cancel`, { token: alice.token, body: { reason: 'Plans changed' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.booking.status, 'cancelled');
    assert.equal(res.body.data.booking.cancellationReason, 'Plans changed');
    assert.equal(await slotCount(id), 0);

    const rebook = await book(bob, { date, startTime: '10:00', endTime: '11:00' });
    assert.equal(rebook.status, 201);

    const stored = await t.models.Booking.findById(id);
    assert.deepEqual(stored.statusHistory.map((h) => h.status), ['pending', 'cancelled']);
    assert.equal(String(stored.cancelledBy), alice.id);
  });

  it('cancelling twice, or cancelling completed / rejected bookings, returns 409', async () => {
    const created = await book(alice, { date: dateIn(11), startTime: '10:00', endTime: '11:00' });
    const id = created.body.data.booking.id;
    assert.equal((await t.api('PATCH', `/bookings/${id}/cancel`, { token: alice.token, body: {} })).status, 200);
    const again = await t.api('PATCH', `/bookings/${id}/cancel`, { token: alice.token, body: {} });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'BOOKING_NOT_CANCELLABLE');

    const done = await book(alice, { date: dateIn(11), startTime: '12:00', endTime: '13:00' });
    await t.models.Booking.updateOne({ _id: done.body.data.booking.id }, { $set: { status: 'completed' } });
    const completed = await t.api('PATCH', `/bookings/${done.body.data.booking.id}/cancel`, { token: alice.token, body: {} });
    assert.equal(completed.status, 409);
    assert.equal(completed.body.code, 'BOOKING_COMPLETED');
  });

  it('an administrator may cancel on behalf of a user', async () => {
    const created = await book(alice, { date: dateIn(12), startTime: '10:00', endTime: '11:00' });
    const res = await t.api('PATCH', `/bookings/${created.body.data.booking.id}/cancel`, { token: admin.token, body: { reason: 'Room needed' } });
    assert.equal(res.status, 200);
  });
});

describe('approval workflow', () => {
  it('students cannot approve or reject (403); admin approves once, a second approval is 409', async () => {
    const created = await book(alice, { date: dateIn(13), startTime: '10:00', endTime: '11:00' });
    const id = created.body.data.booking.id;
    assert.equal((await t.api('PATCH', `/bookings/${id}/approve`, { token: alice.token })).status, 403);
    assert.equal((await t.api('PATCH', `/bookings/${id}/reject`, { token: bob.token, body: {} })).status, 403);

    const ok = await t.api('PATCH', `/bookings/${id}/approve`, { token: admin.token });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.booking.status, 'approved');
    const again = await t.api('PATCH', `/bookings/${id}/approve`, { token: admin.token });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'INVALID_STATUS');
    assert.equal((await t.api('PATCH', `/bookings/${id}/reject`, { token: admin.token, body: {} })).status, 409);
  });

  it('rejecting releases the slots and records the reason', async () => {
    const date = dateIn(14);
    const created = await book(alice, { date, startTime: '10:00', endTime: '11:00' });
    const id = created.body.data.booking.id;
    const res = await t.api('PATCH', `/bookings/${id}/reject`, { token: admin.token, body: { reason: 'Exam in the room' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.booking.status, 'rejected');
    assert.equal(res.body.data.booking.rejectionReason, 'Exam in the room');
    assert.equal(await slotCount(id), 0);
    assert.equal((await book(bob, { date, startTime: '10:00', endTime: '11:00' })).status, 201);
  });

  it('a booking cannot be approved after its room goes under maintenance', async () => {
    const r = await t.createRoomDirect();
    const created = await book(alice, { date: dateIn(15) }, r);
    await t.models.Room.updateOne({ _id: r._id }, { $set: { status: 'maintenance' } });
    const res = await t.api('PATCH', `/bookings/${created.body.data.booking.id}/approve`, { token: admin.token });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'ROOM_NOT_BOOKABLE');
  });
});

describe('admin booking list', () => {
  it('is admin-only and supports status, room, user and date filters with pagination', async () => {
    assert.equal((await t.api('GET', '/bookings', { token: alice.token })).status, 403);

    const all = await t.api('GET', '/bookings?limit=50', { token: admin.token });
    assert.equal(all.status, 200);
    assert.ok(all.body.data.bookings[0].user.fullName);

    const pending = await t.api('GET', '/bookings?status=pending&limit=50', { token: admin.token });
    assert.ok(pending.body.data.bookings.every((b) => b.status === 'pending'));
    const byRoom = await t.api('GET', `/bookings?roomId=${room._id}&limit=50`, { token: admin.token });
    assert.ok(byRoom.body.data.bookings.every((b) => b.roomId === String(room._id)));
    const byUser = await t.api('GET', `/bookings?userId=${bob.id}&limit=50`, { token: admin.token });
    assert.ok(byUser.body.data.bookings.every((b) => b.userId === bob.id));
    const byDate = await t.api('GET', `/bookings?date=${dateIn(6)}&limit=50`, { token: admin.token });
    assert.ok(byDate.body.data.bookings.every((b) => b.date === dateIn(6)));
    const range = await t.api('GET', `/bookings?dateFrom=${dateIn(6)}&dateTo=${dateIn(7)}&limit=50`, { token: admin.token });
    assert.ok(range.body.data.bookings.every((b) => b.date >= dateIn(6) && b.date <= dateIn(7)));
    assert.equal((await t.api('GET', '/bookings?dateFrom=2026-12-10&dateTo=2026-12-01', { token: admin.token })).status, 400);
  });
});

describe('no-show handling', () => {
  it('marks an approved booking with no check-in as no_show and releases its slots', async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const r = await t.createRoomDirect();
    const created = await book(teacher, { date: dateIn(2) }, r); // auto-approved
    const id = created.body.data.booking.id;
    assert.equal(await slotCount(id), 2);

    // Move the booking into the past (a test shortcut: the API itself never allows past bookings).
    await t.models.Booking.updateOne({ _id: id }, { $set: { date: new Date(`${dateIn(-1)}T00:00:00.000Z`) } });
    const summary = await runBookingMaintenance();
    assert.ok(summary.noShows >= 1);

    const stored = await t.models.Booking.findById(id);
    assert.equal(stored.status, 'no_show');
    assert.equal(stored.checkInStatus, 'no_show');
    assert.equal(await slotCount(id), 0);
    assert.equal(stored.statusHistory.at(-1).status, 'no_show');
  });

  it('completes bookings that were checked in, and never marks a checked-in booking as no_show', async () => {
    const { runBookingMaintenance } = await import('../../src/services/bookingMaintenance.service.js');
    const r = await t.createRoomDirect();
    const created = await book(teacher, { date: dateIn(2) }, r);
    const id = created.body.data.booking.id;
    await t.models.Booking.updateOne({ _id: id }, { $set: { date: new Date(`${dateIn(-1)}T00:00:00.000Z`), checkedInAt: new Date() } });
    await runBookingMaintenance();
    assert.equal((await t.models.Booking.findById(id)).status, 'completed');
  });

  it('admin can trigger maintenance manually; students cannot', async () => {
    assert.equal((await t.api('POST', '/bookings/maintenance/run', { token: alice.token })).status, 403);
    const res = await t.api('POST', '/bookings/maintenance/run', { token: admin.token });
    assert.equal(res.status, 200);
    assert.ok('noShows' in res.body.data);
  });
});
