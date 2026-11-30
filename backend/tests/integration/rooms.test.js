import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, assertErrorShape, nextRoomCode, dateIn, FAKE_ID } from '../helpers/setup.js';
import env from '../../src/config/env.js';

let t;
let admin;
let student;
before(async () => {
  t = await startTestApp();
  admin = await t.createUser({ role: 'admin' });
  student = await t.createUser({ role: 'student' });
});
after(async () => {
  await t.stop();
});

const newRoomBody = (over = {}) => ({
  name: `Lab ${nextRoomCode()}`,
  roomId: nextRoomCode(),
  building: 'Science Block',
  floor: 2,
  capacity: 40,
  roomType: 'laboratory',
  facilities: ['Projector', 'Air Conditioning'],
  description: 'Test room',
  ...over,
});

describe('room access control', () => {
  it('allows public room reads and requires login for writes', async () => {
    const room = await t.createRoomDirect();
    for (const path of [
      '/rooms',
      `/rooms/${room._id}`,
      `/rooms/${room._id}/availability?date=${dateIn(1)}`,
    ]) {
      const read = await t.api('GET', path);
      assert.equal(read.status, 200, `GET ${path}`);
      assert.ok(!read.text.includes(room.qrCodeId), 'public room reads never expose the room QR token');
    }

    for (const [method, path] of [
      ['POST', '/rooms'],
      ['PUT', `/rooms/${room._id}`],
      ['DELETE', `/rooms/${room._id}`],
    ]) {
      const res = await t.api(method, path);
      assert.equal(res.status, 401, `${method} ${path}`);
      assertErrorShape(assert, res);
    }
  });

  it('only administrators can create, update or delete rooms (403)', async () => {
    const room = await t.createRoomDirect();
    assert.equal((await t.api('POST', '/rooms', { token: student.token, body: newRoomBody() })).status, 403);
    assert.equal((await t.api('PUT', `/rooms/${room._id}`, { token: student.token, body: { capacity: 10 } })).status, 403);
    assert.equal((await t.api('DELETE', `/rooms/${room._id}`, { token: student.token })).status, 403);
    const unchanged = await t.models.Room.findById(room._id);
    assert.equal(unchanged.capacity, room.capacity);
  });
});

describe('create / read / update', () => {
  it('admin creates a room; facilities are normalised; response has the documented shape', async () => {
    const res = await t.api('POST', '/rooms', {
      token: admin.token,
      body: newRoomBody({ facilities: ['Projector', 'projector ', 'Whiteboard'], number: '5A', area: 95, requiresApproval: true }),
    });
    assert.equal(res.status, 201);
    const room = res.body.data.room;
    assert.deepEqual(room.facilities.sort(), ['projector', 'whiteboard']);
    assert.equal(room.status, 'available');
    assert.equal(room.isBookable, true);
    assert.equal(room.number, '5A');
    assert.equal(room.area, 95);
    assert.equal(room.requiresApproval, true);
    assert.equal(typeof room.id, 'string');
  });

  it('validates input (400) and rejects duplicates (409)', async () => {
    const bad = [
      { capacity: 0 }, { capacity: 'many' }, { floor: -1 }, { roomType: 'ballroom' },
      { roomId: '!!' }, { name: '' }, { image: 'javascript:alert(1)' }, { status: 'broken' },
    ];
    for (const over of bad) {
      const res = await t.api('POST', '/rooms', { token: admin.token, body: newRoomBody(over) });
      assert.equal(res.status, 400, JSON.stringify(over));
      assert.equal(res.body.code, 'VALIDATION_ERROR');
    }
    assert.equal((await t.api('POST', '/rooms', { token: admin.token, body: { name: 'Only name' } })).status, 400);

    const first = newRoomBody();
    assert.equal((await t.api('POST', '/rooms', { token: admin.token, body: first })).status, 201);
    const sameCode = await t.api('POST', '/rooms', { token: admin.token, body: newRoomBody({ roomId: first.roomId }) });
    assert.equal(sameCode.status, 409);
    assert.equal(sameCode.body.code, 'ROOM_ID_TAKEN');
    const sameName = await t.api('POST', '/rooms', { token: admin.token, body: newRoomBody({ name: first.name, building: first.building }) });
    assert.equal(sameName.status, 409);
    assert.equal(sameName.body.code, 'ROOM_NAME_TAKEN');
  });

  it('handles invalid and unknown room IDs', async () => {
    const invalid = await t.api('GET', '/rooms/not-an-id', { token: student.token });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.errors[0].message, 'Invalid room ID');
    const unknown = await t.api('GET', `/rooms/${FAKE_ID}`, { token: student.token });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.code, 'ROOM_NOT_FOUND');
  });

  it('returns room details with all documented fields', async () => {
    const room = await t.createRoomDirect({ description: 'Details' });
    const res = await t.api('GET', `/rooms/${room._id}`, { token: student.token });
    assert.equal(res.status, 200);
    for (const key of ['id', 'roomId', 'name', 'building', 'floor', 'capacity', 'roomType', 'facilities', 'description', 'image', 'status']) {
      assert.ok(key in res.body.data.room, `missing ${key}`);
    }
    assert.ok(!('qrCodeId' in res.body.data.room) && !res.text.includes(room.qrCodeId), 'the room QR identity is never shown to normal users');
  });

  it('updates any subset of fields; empty updates are rejected', async () => {
    const room = await t.createRoomDirect();
    const ok = await t.api('PUT', `/rooms/${room._id}`, { token: admin.token, body: { capacity: 55, description: 'Updated' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.room.capacity, 55);
    assert.equal(ok.body.data.room.name, room.name); // untouched
    const empty = await t.api('PUT', `/rooms/${room._id}`, { token: admin.token, body: {} });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.code, 'NO_FIELDS');
  });
});

describe('listing: pagination, search and filters', () => {
  before(async () => {
    for (let i = 0; i < 12; i += 1) {
      await t.createRoomDirect({
        name: `Listing Room ${String(i).padStart(2, '0')}`,
        building: i % 2 === 0 ? 'North Wing' : 'South Wing',
        capacity: 10 + i * 5,
        roomType: i % 3 === 0 ? 'laboratory' : 'classroom',
        facilities: i % 2 === 0 ? ['projector', 'whiteboard'] : ['whiteboard'],
      });
    }
  });

  it('paginates', async () => {
    const res = await t.api('GET', '/rooms?search=Listing Room&limit=5&page=3', { token: student.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 2);
    assert.deepEqual(
      { page: res.body.data.pagination.page, total: res.body.data.pagination.total, totalPages: res.body.data.pagination.totalPages, hasNextPage: res.body.data.pagination.hasNextPage },
      { page: 3, total: 12, totalPages: 3, hasNextPage: false }
    );
  });

  it('filters by building, capacity, type, facilities and status', async () => {
    const q = (qs) => t.api('GET', `/rooms?search=Listing Room&limit=50&${qs}`, { token: student.token });
    assert.ok((await q('building=north wing')).body.data.rooms.every((r) => r.building === 'North Wing'));
    assert.ok((await q('capacity=40')).body.data.rooms.every((r) => r.capacity >= 40));
    assert.ok((await q('maxCapacity=25')).body.data.rooms.every((r) => r.capacity <= 25));
    assert.ok((await q('roomType=laboratory')).body.data.rooms.every((r) => r.roomType === 'laboratory'));
    const both = await q('facilities=projector,whiteboard');
    assert.equal(both.body.data.rooms.length, 6);
    assert.ok(both.body.data.rooms.every((r) => r.facilities.includes('projector') && r.facilities.includes('whiteboard')));
    assert.equal((await q('status=available')).body.data.pagination.total, 12);
    assert.equal((await q('status=maintenance')).body.data.rooms.length, 0);
  });

  it('rejects invalid filters and injection attempts (400)', async () => {
    for (const qs of ['limit=999', 'page=0', 'roomType=ballroom', 'capacity=abc', 'sort=password', 'building[$ne]=x', 'status[$ne]=x']) {
      const res = await t.api('GET', `/rooms?${qs}`, { token: student.token });
      assert.equal(res.status, 400, qs);
    }
  });

  it('hides inactive rooms from non-admins but not from admins', async () => {
    const hidden = await t.createRoomDirect({ name: 'Hidden Inactive Room', status: 'inactive' });
    const asStudent = await t.api('GET', '/rooms?search=Hidden Inactive Room', { token: student.token });
    assert.equal(asStudent.body.data.rooms.length, 0);
    assert.equal((await t.api('GET', `/rooms/${hidden._id}`, { token: student.token })).status, 404);
    const asAdmin = await t.api('GET', '/rooms?search=Hidden Inactive Room', { token: admin.token });
    assert.equal(asAdmin.body.data.rooms.length, 1);
  });
});

describe('availability', () => {
  it('returns the whole operating day for an empty day', async () => {
    const room = await t.createRoomDirect();
    const res = await t.api('GET', `/rooms/${room._id}/availability?date=${dateIn(3)}`, { token: student.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.isBookable, true);
    assert.match(res.body.data.campusToday, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(res.body.data.campusTime, /^\d{2}:\d{2}$/);
    assert.equal(res.body.data.campusTimezone, env.timezone);
    assert.deepEqual(res.body.data.bookingPolicy, {
      slotMinutes: env.booking.slotMinutes,
      maxDurationMinutes: env.booking.maxDurationMinutes,
      maxAdvanceDays: env.booking.maxAdvanceDays,
    });
    assert.deepEqual(res.body.data.availableSlots, [{ startTime: '08:00', endTime: '20:00' }]);
    assert.deepEqual(res.body.data.occupiedSlots, []);
  });

  it('shows pending and approved bookings as occupied and checks a specific window', async () => {
    const room = await t.createRoomDirect();
    const date = dateIn(3);
    const book = await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id, { date, startTime: '10:00', endTime: '11:00' }) });
    assert.equal(book.status, 201);

    const day = await t.api('GET', `/rooms/${room._id}/availability?date=${date}`, { token: student.token });
    assert.deepEqual(day.body.data.occupiedSlots, [{ startTime: '10:00', endTime: '11:00', status: 'pending' }]);
    assert.deepEqual(day.body.data.availableSlots, [
      { startTime: '08:00', endTime: '10:00' },
      { startTime: '11:00', endTime: '20:00' },
    ]);

    const clash = await t.api('GET', `/rooms/${room._id}/availability?date=${date}&startTime=10:30&endTime=11:30`, { token: student.token });
    assert.equal(clash.body.data.requested.isAvailable, false);
    assert.equal(clash.body.data.requested.conflicts.length, 1);
    const free = await t.api('GET', `/rooms/${room._id}/availability?date=${date}&startTime=11:00&endTime=12:00`, { token: student.token });
    assert.equal(free.body.data.requested.isAvailable, true);
    // no personal data in occupied slots for non-admins
    assert.ok(!('bookingId' in day.body.data.occupiedSlots[0]));
  });

  it('maintenance and inactive rooms are not bookable', async () => {
    const room = await t.createRoomDirect({ status: 'maintenance' });
    const res = await t.api('GET', `/rooms/${room._id}/availability?date=${dateIn(3)}`, { token: student.token });
    assert.equal(res.body.data.isBookable, false);
    assert.deepEqual(res.body.data.availableSlots, []);
    assert.match(res.body.data.reason, /maintenance/i);
  });

  it('validates the query (400)', async () => {
    const room = await t.createRoomDirect();
    for (const qs of ['', 'date=2026-02-30', 'date=tomorrow', `date=${dateIn(1)}&startTime=10:00`, `date=${dateIn(1)}&startTime=11:00&endTime=10:00`, `date=${dateIn(1)}&startTime=25:00&endTime=26:00`]) {
      const res = await t.api('GET', `/rooms/${room._id}/availability?${qs}`, { token: student.token });
      assert.equal(res.status, 400, qs);
    }
  });
});

describe('delete and deactivate', () => {
  it('deletes a room with no booking history', async () => {
    const room = await t.createRoomDirect();
    const res = await t.api('DELETE', `/rooms/${room._id}`, { token: admin.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.action, 'deleted');
    assert.equal(await t.models.Room.findById(room._id), null);
  });

  it('refuses to delete a room with active bookings (409)', async () => {
    const room = await t.createRoomDirect();
    assert.equal((await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) })).status, 201);
    const res = await t.api('DELETE', `/rooms/${room._id}`, { token: admin.token });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'ROOM_HAS_ACTIVE_BOOKINGS');
    assert.ok(await t.models.Room.findById(room._id));
  });

  it('deactivates instead of deleting when only history exists', async () => {
    const room = await t.createRoomDirect();
    const book = await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) });
    assert.equal((await t.api('PATCH', `/bookings/${book.body.data.booking.id}/cancel`, { token: student.token, body: {} })).status, 200);
    const res = await t.api('DELETE', `/rooms/${room._id}`, { token: admin.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.action, 'deactivated');
    assert.equal((await t.models.Room.findById(room._id)).status, 'inactive');
  });

  it('PUT cannot silently invalidate bookings by moving a room out of service (409)', async () => {
    const room = await t.createRoomDirect();
    assert.equal((await t.api('POST', '/bookings', { token: student.token, body: t.bookingBody(room._id) })).status, 201);
    for (const status of ['maintenance', 'inactive']) {
      const res = await t.api('PUT', `/rooms/${room._id}`, { token: admin.token, body: { status } });
      assert.equal(res.status, 409);
      assert.equal(res.body.code, 'AFFECTED_BOOKINGS_REQUIRE_DECISION');
    }
    assert.equal((await t.models.Room.findById(room._id)).status, 'available');
  });
});
