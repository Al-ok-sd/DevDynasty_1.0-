import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, assertErrorShape, dateIn, nextEmail, FAKE_ID, PASSWORD } from '../helpers/setup.js';

let t;
let admin;
let admin2;
let alice;
let bob;
let room;

before(async () => {
  t = await startTestApp();
  admin = await t.createUser({ role: 'admin', fullName: 'Admin One' });
  admin2 = await t.createUser({ role: 'admin', fullName: 'Admin Two' });
  alice = await t.createUser({ role: 'student', fullName: 'Alice' });
  bob = await t.createUser({ role: 'student', fullName: 'Bob' });
  room = await t.createRoomDirect({ capacity: 25 });
});
after(async () => {
  await t.stop();
});

const book = (user, over = {}, roomDoc = room) => t.api('POST', '/bookings', { token: user.token, body: t.bookingBody(roomDoc._id, over) });

describe('admin access control', () => {
  it('every /admin endpoint rejects anonymous users (401) and non-admins (403)', async () => {
    const routes = [
      ['GET', '/admin/dashboard'],
      ['GET', '/admin/users'],
      ['GET', `/admin/users/${FAKE_ID}`],
      ['PATCH', `/admin/users/${FAKE_ID}/status`],
      ['PATCH', `/admin/users/${FAKE_ID}/role`],
      ['GET', '/admin/bookings'],
      ['GET', '/admin/security-logs'],
      ['GET', '/admin/analytics/rooms'],
      ['GET', `/admin/rooms/${FAKE_ID}/affected-bookings`],
      ['PATCH', `/admin/rooms/${FAKE_ID}/maintenance`],
    ];
    for (const [method, path] of routes) {
      assert.equal((await t.api(method, path)).status, 401, `anonymous ${method} ${path}`);
      const res = await t.api(method, path, { token: alice.token, body: method === 'PATCH' ? {} : undefined });
      assert.equal(res.status, 403, `student ${method} ${path}`);
      assertErrorShape(assert, res);
    }
  });

  it('responses are marked non-cacheable (they contain personal data)', async () => {
    const res = await t.api('GET', '/admin/dashboard', { token: admin.token });
    assert.match(res.headers['cache-control'], /no-store/);
  });
});

describe('dashboard', () => {
  it('returns totals, breakdowns and utilization in the documented shape', async () => {
    await book(alice, { date: dateIn(2), startTime: '10:00', endTime: '12:00' });
    const approved = await book(admin, { date: dateIn(2), startTime: '14:00', endTime: '16:00' }); // auto-approved
    assert.equal(approved.body.data.booking.status, 'approved');

    const res = await t.api('GET', '/admin/dashboard', { token: admin.token });
    assert.equal(res.status, 200);
    const { totals, breakdown, utilization } = res.body.data;
    assert.ok(totals.rooms >= 1 && totals.users >= 4 && totals.bookings >= 2);
    assert.ok(totals.activeBookings >= 2);
    assert.ok(totals.pendingApprovals >= 1);
    assert.ok(totals.availableRooms >= 1);
    assert.equal(breakdown.usersByRole.admin, 2);
    assert.equal(breakdown.bookingsByStatus.pending >= 1, true);
    for (const window of [utilization.today, utilization.period]) {
      assert.ok(window.percentage >= 0 && window.percentage <= 100);
    }
    assert.equal(utilization.operatingHours.open, '08:00');
    assert.equal(utilization.period.days, 30);
  });

  it('validates the days parameter', async () => {
    assert.equal((await t.api('GET', '/admin/dashboard?days=0', { token: admin.token })).status, 400);
    assert.equal((await t.api('GET', '/admin/dashboard?days=7', { token: admin.token })).body.data.utilization.period.days, 7);
  });
});

describe('user management', () => {
  it('lists users with search, role filter and pagination, never exposing password data', async () => {
    const res = await t.api('GET', '/admin/users?limit=2&page=1', { token: admin.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.users.length, 2);
    assert.ok(res.body.data.pagination.total >= 4);
    assert.ok(!res.text.includes('password'));
    assert.ok(!res.text.includes('$2'));

    const byRole = await t.api('GET', '/admin/users?role=admin&limit=50', { token: admin.token });
    assert.ok(byRole.body.data.users.every((u) => u.role === 'admin'));
    const search = await t.api('GET', '/admin/users?search=alice', { token: admin.token });
    assert.ok(search.body.data.users.some((u) => u.fullName === 'Alice'));
    const inactive = await t.api('GET', '/admin/users?isActive=false', { token: admin.token });
    assert.ok(inactive.body.data.users.every((u) => u.isActive === false));
    for (const qs of ['role=wizard', 'isActive=maybe', 'limit=1000', 'sort=password', 'search[$ne]=x']) {
      assert.equal((await t.api('GET', `/admin/users?${qs}`, { token: admin.token })).status, 400, qs);
    }
  });

  it('shows user details with a booking summary; invalid and unknown IDs are handled', async () => {
    const res = await t.api('GET', `/admin/users/${alice.id}`, { token: admin.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, alice.email);
    assert.ok(res.body.data.bookingSummary.total >= 1);
    assert.equal((await t.api('GET', '/admin/users/not-an-id', { token: admin.token })).status, 400);
    const unknown = await t.api('GET', `/admin/users/${FAKE_ID}`, { token: admin.token });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.code, 'USER_NOT_FOUND');
  });

  it('deactivation locks the user out immediately and is audited; reactivation restores access', async () => {
    const victim = await t.createUser({ role: 'student' });
    const off = await t.api('PATCH', `/admin/users/${victim.id}/status`, { token: admin.token, body: { isActive: false, reason: 'Left university' } });
    assert.equal(off.status, 200);
    assert.equal(off.body.data.user.isActive, false);
    const blocked = await t.api('GET', '/auth/me', { token: victim.token });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'ACCOUNT_DISABLED');
    assert.equal((await t.api('POST', '/auth/login', { body: { email: victim.email, password: PASSWORD } })).status, 403);
    assert.ok(await t.models.SecurityLog.findOne({ action: 'user_status_changed', description: /deactivated/ }));

    assert.equal((await t.api('PATCH', `/admin/users/${victim.id}/status`, { token: admin.token, body: { isActive: false } })).status, 409); // no change
    assert.equal((await t.api('PATCH', `/admin/users/${victim.id}/status`, { token: admin.token, body: { isActive: true } })).status, 200);
    assert.equal((await t.api('POST', '/auth/login', { body: { email: victim.email, password: PASSWORD } })).status, 200);
  });

  it('validates status/role bodies (400)', async () => {
    assert.equal((await t.api('PATCH', `/admin/users/${bob.id}/status`, { token: admin.token, body: {} })).status, 400);
    assert.equal((await t.api('PATCH', `/admin/users/${bob.id}/status`, { token: admin.token, body: { isActive: 'false' } })).status, 400);
    assert.equal((await t.api('PATCH', `/admin/users/${bob.id}/role`, { token: admin.token, body: { role: 'superuser' } })).status, 400);
    assert.equal((await t.api('PATCH', `/admin/users/${bob.id}/role`, { token: admin.token, body: { role: { $ne: 1 } } })).status, 400);
  });

  it('role changes: allowed for admins; escalation rules are enforced', async () => {
    const teacherCandidate = await t.createUser({ role: 'student' });
    const ok = await t.api('PATCH', `/admin/users/${teacherCandidate.id}/role`, { token: admin.token, body: { role: 'teacher', reason: 'Appointed' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.user.role, 'teacher');
    assert.equal(ok.body.data.previousRole, 'student');
    assert.ok(await t.models.SecurityLog.findOne({ action: 'user_role_changed' }));

    assert.equal((await t.api('PATCH', `/admin/users/${teacherCandidate.id}/role`, { token: admin.token, body: { role: 'teacher' } })).status, 409); // no change

    // a student cannot promote anyone (or themselves)
    assert.equal((await t.api('PATCH', `/admin/users/${bob.id}/role`, { token: alice.token, body: { role: 'admin' } })).status, 403);
    assert.equal((await t.api('PATCH', `/admin/users/${alice.id}/role`, { token: alice.token, body: { role: 'admin' } })).status, 403);
    assert.equal((await t.models.User.findById(alice.id)).role, 'student');

    // only active, verified accounts can become administrators
    const unverified = await t.createUser({ role: 'student', isEmailVerified: false, login: false });
    const toAdmin = await t.api('PATCH', `/admin/users/${unverified.id}/role`, { token: admin.token, body: { role: 'admin' } });
    assert.equal(toAdmin.status, 409);
    assert.equal(toAdmin.body.code, 'TARGET_NOT_ELIGIBLE');

    // the student role needs a student ID
    const noStudentId = await t.createUser({ role: 'teacher' });
    const toStudent = await t.api('PATCH', `/admin/users/${noStudentId.id}/role`, { token: admin.token, body: { role: 'student' } });
    assert.equal(toStudent.status, 400);
    assert.equal(toStudent.body.code, 'STUDENT_ID_REQUIRED');
  });

  it('an administrator cannot change their own role or status (no self-lockout / self-escalation)', async () => {
    const role = await t.api('PATCH', `/admin/users/${admin.id}/role`, { token: admin.token, body: { role: 'student' } });
    assert.equal(role.status, 409);
    assert.equal(role.body.code, 'SELF_MODIFICATION');
    const status = await t.api('PATCH', `/admin/users/${admin.id}/status`, { token: admin.token, body: { isActive: false } });
    assert.equal(status.status, 409);
    assert.equal(status.body.code, 'SELF_MODIFICATION');
    assert.equal((await t.models.User.findById(admin.id)).role, 'admin');
  });

  it('there is always at least one active administrator, even when two admins act on each other at once', async () => {
    const [a, b] = await Promise.all([
      t.api('PATCH', `/admin/users/${admin2.id}/status`, { token: admin.token, body: { isActive: false } }),
      t.api('PATCH', `/admin/users/${admin.id}/status`, { token: admin2.token, body: { isActive: false } }),
    ]);
    const statuses = [a.status, b.status].sort();
    assert.ok(statuses.includes(200), `one request should succeed, got ${statuses}`);
    assert.ok(!(a.status === 200 && b.status === 200), 'both succeeding would leave no administrator');
    const activeAdmins = await t.models.User.countDocuments({ role: 'admin', isActive: true });
    assert.ok(activeAdmins >= 1, 'at least one active administrator must remain');
    await t.models.User.updateMany({ role: 'admin' }, { $set: { isActive: true } }); // restore for later tests
  });
});

describe('admin bookings, security logs and analytics', () => {
  it('GET /admin/bookings supports status, room, user and date filters', async () => {
    const all = await t.api('GET', '/admin/bookings?limit=50', { token: admin.token });
    assert.equal(all.status, 200);
    assert.ok(all.body.data.bookings.length >= 2);
    const byStatus = await t.api('GET', '/admin/bookings?status=approved', { token: admin.token });
    assert.ok(byStatus.body.data.bookings.every((b) => b.status === 'approved'));
    const byRoom = await t.api('GET', `/admin/bookings?roomId=${room._id}`, { token: admin.token });
    assert.ok(byRoom.body.data.bookings.every((b) => b.roomId === String(room._id)));
    const byUser = await t.api('GET', `/admin/bookings?userId=${alice.id}`, { token: admin.token });
    assert.ok(byUser.body.data.bookings.every((b) => b.userId === alice.id));
    const byDate = await t.api('GET', `/admin/bookings?date=${dateIn(2)}`, { token: admin.token });
    assert.ok(byDate.body.data.bookings.every((b) => b.date === dateIn(2)));
    assert.equal((await t.api('GET', '/admin/bookings?status=bogus', { token: admin.token })).status, 400);
  });

  it('security logs: categories, summary counts, filters and pagination', async () => {
    // generate some events
    await t.api('POST', '/auth/login', { body: { email: alice.email, password: 'Wrong1234pass' } });
    await t.api('GET', '/admin/users', { token: alice.token }); // unauthorized access attempt

    const failed = await t.api('GET', '/admin/security-logs?category=login_failed', { token: admin.token });
    assert.equal(failed.status, 200);
    assert.ok(failed.body.data.logs.length >= 1);
    assert.ok(failed.body.data.logs.every((l) => l.action === 'login_failed'));
    const { summary } = failed.body.data;
    for (const key of ['successfulLogins', 'failedLogins', 'bookingActivities', 'qrVerificationAttempts', 'unauthorizedAccessAttempts']) {
      assert.equal(typeof summary[key], 'number', key);
    }
    assert.ok(summary.successfulLogins >= 1 && summary.failedLogins >= 1 && summary.unauthorizedAccessAttempts >= 1);

    const unauthorized = await t.api('GET', '/admin/security-logs?category=unauthorized', { token: admin.token });
    assert.ok(unauthorized.body.data.logs.some((l) => l.user?.email === alice.email));
    const booking = await t.api('GET', '/admin/security-logs?category=booking', { token: admin.token });
    assert.ok(booking.body.data.logs.every((l) => l.action.startsWith('booking_')));
    const warnings = await t.api('GET', '/admin/security-logs?status=warning&limit=1', { token: admin.token });
    assert.ok(warnings.body.data.logs.length <= 1);
    const today = await t.api('GET', `/admin/security-logs?dateFrom=${dateIn(0)}&dateTo=${dateIn(0)}&limit=100`, { token: admin.token });
    assert.ok(today.body.data.pagination.total >= 1);
    for (const qs of ['category=nope', 'action=hack', 'status=meh', 'ipAddress=<script>', 'dateFrom=x', 'userId=1', 'limit=500']) {
      assert.equal((await t.api('GET', `/admin/security-logs?${qs}`, { token: admin.token })).status, 400, qs);
    }
  });

  it('security logs never contain secrets', async () => {
    const res = await t.api('GET', '/admin/security-logs?limit=100', { token: admin.token });
    assert.ok(!res.text.includes(PASSWORD));
    assert.ok(!res.text.includes('$2'));
    assert.ok(!/Bearer\s+ey/.test(res.text));
  });

  it('room analytics: ranking, utilization and no-show statistics', async () => {
    const quiet = await t.createRoomDirect({ name: 'Quiet Room' });
    const res = await t.api('GET', '/admin/analytics/rooms?top=3', { token: admin.token });
    assert.equal(res.status, 200);
    const d = res.body.data;
    assert.equal(d.period.days, 30);
    assert.ok(d.mostBooked.length <= 3 && d.leastBooked.length <= 3);
    assert.equal(d.mostBooked[0].room.id, String(room._id));
    assert.ok(d.mostBooked[0].bookingCount >= 1);
    assert.ok(d.rooms.some((r) => r.room.id === String(quiet._id) && r.bookingCount === 0)); // rooms with no bookings are included
    assert.ok(d.leastBooked.every((r) => r.bookingCount <= d.mostBooked[0].bookingCount));
    assert.ok('count' in d.noShows && 'rate' in d.noShows && Array.isArray(d.noShows.byRoom));
    assert.ok(d.summary.utilizationPercent >= 0 && d.summary.utilizationPercent <= 100);
    for (const qs of ['top=0', 'top=99', 'dateFrom=2026-12-10&dateTo=2026-12-01', 'dateFrom=2025-01-01&dateTo=2026-12-31', 'limit=0']) {
      assert.equal((await t.api('GET', `/admin/analytics/rooms?${qs}`, { token: admin.token })).status, 400, qs);
    }
  });
});

describe('room maintenance never silently invalidates bookings', () => {
  it('requires an explicit decision when bookings would be affected, and lists them', async () => {
    const r = await t.createRoomDirect();
    const created = await book(alice, { date: dateIn(5) }, r);
    assert.equal(created.status, 201);

    const affected = await t.api('GET', `/admin/rooms/${r._id}/affected-bookings`, { token: admin.token });
    assert.equal(affected.status, 200);
    assert.equal(affected.body.data.summary.total, 1);
    assert.equal(affected.body.data.bookings[0].user.email, alice.email);

    const blocked = await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'maintenance' } });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.code, 'AFFECTED_BOOKINGS_REQUIRE_DECISION');
    assert.equal(blocked.body.errors.affectedBookings, 1);
    assert.equal((await t.models.Room.findById(r._id)).status, 'available'); // nothing changed

    // the generic update endpoint cannot bypass the rule either
    assert.equal((await t.api('PUT', `/rooms/${r._id}`, { token: admin.token, body: { status: 'maintenance' } })).status, 409);
  });

  it('"keep": bookings stay, the room is closed, and nothing new can be booked', async () => {
    const r = await t.createRoomDirect();
    const created = await book(alice, { date: dateIn(5) }, r);
    const bookingId = created.body.data.booking.id;
    const res = await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, {
      token: admin.token,
      body: { status: 'maintenance', bookingAction: 'keep', reason: 'Projector repair', until: dateIn(10) },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.affected.keptForReview, 1);
    assert.equal(res.body.data.room.status, 'maintenance');
    assert.equal(res.body.data.room.maintenance.note, 'Projector repair');
    assert.equal((await t.models.Booking.findById(bookingId)).status, 'pending'); // untouched

    const newBooking = await book(bob, { date: dateIn(6) }, r);
    assert.equal(newBooking.status, 409);
    assert.equal(newBooking.body.code, 'ROOM_NOT_BOOKABLE');
    assert.equal((await t.api('PATCH', `/bookings/${bookingId}/approve`, { token: admin.token })).status, 409); // cannot approve into a closed room

    const restored = await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'available' } });
    assert.equal(restored.status, 200);
    assert.equal(restored.body.data.room.status, 'available');
    assert.equal(restored.body.data.room.maintenance, null);
    assert.equal(restored.body.data.upcomingBookings, 1);
    assert.equal((await book(bob, { date: dateIn(6) }, r)).status, 201);
  });

  it('"cancel": bookings are cancelled with history, slots released, passes revoked and owners emailed', async () => {
    const r = await t.createRoomDirect();
    const created = await book(alice, { date: dateIn(5), startTime: '10:00', endTime: '11:00' }, r);
    const bookingId = created.body.data.booking.id;
    t.clearOutbox();

    const res = await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, {
      token: admin.token,
      body: { status: 'maintenance', bookingAction: 'cancel', reason: 'Floor repairs' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.affected.cancelled, 1);

    const stored = await t.models.Booking.findById(bookingId);
    assert.equal(stored.status, 'cancelled');
    assert.equal(stored.cancellationReason, 'Floor repairs');
    assert.match(stored.statusHistory.at(-1).note, /administrator/i);
    assert.equal(await t.models.BookingSlot.countDocuments({ bookingId }), 0);
    assert.ok(t.outbox().some((m) => m.to === alice.email && /cancelled/i.test(m.subject)));
    assert.ok(await t.models.SecurityLog.findOne({ action: 'room_maintenance_started' }));

    // validation and state rules
    assert.equal((await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'available', bookingAction: 'cancel' } })).status, 400);
    assert.equal((await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'broken' } })).status, 400);
    assert.equal((await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'available' } })).status, 200);
    const again = await t.api('PATCH', `/admin/rooms/${r._id}/maintenance`, { token: admin.token, body: { status: 'available' } });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'NOT_IN_MAINTENANCE');
  });

  it('handles unknown and invalid room IDs', async () => {
    assert.equal((await t.api('PATCH', `/admin/rooms/${FAKE_ID}/maintenance`, { token: admin.token, body: { status: 'maintenance' } })).status, 404);
    assert.equal((await t.api('GET', '/admin/rooms/nope/affected-bookings', { token: admin.token })).status, 400);
  });
});
