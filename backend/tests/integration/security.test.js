// Security tests. This file runs WITH rate limiting enabled; the other files run with it switched off.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, assertErrorShape, nextEmail, dateIn, PASSWORD, CLIENT_ORIGIN, FAKE_ID } from '../helpers/setup.js';

let t;
let admin;
let alice;
before(async () => {
  t = await startTestApp({ RATE_LIMITING: 'on' });
  admin = await t.createUser({ role: 'admin' });
  alice = await t.createUser({ role: 'student' });
});
after(async () => {
  await t.stop();
});

describe('rate limiting', () => {
  it('blocks repeated failed logins per account (11th attempt => 429) without locking other accounts', async () => {
    const victim = await t.createUser({ role: 'student', login: false });
    for (let i = 0; i < 10; i += 1) {
      const res = await t.api('POST', '/auth/login', { body: { email: victim.email, password: 'Wrong1234pass' } });
      assert.equal(res.status, 401, `attempt ${i + 1}`);
    }
    const blocked = await t.api('POST', '/auth/login', { body: { email: victim.email, password: 'Wrong1234pass' } });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'RATE_LIMITED');
    assertErrorShape(assert, blocked);
    assert.ok(blocked.headers['retry-after'] !== undefined || blocked.headers.ratelimit !== undefined, 'clients are told when to retry');

    // even the correct password is refused while blocked, and other accounts are unaffected
    assert.equal((await t.api('POST', '/auth/login', { body: { email: victim.email, password: PASSWORD } })).status, 429);
    const other = await t.createUser({ role: 'student', login: false });
    assert.equal((await t.api('POST', '/auth/login', { body: { email: other.email, password: PASSWORD } })).status, 200);
  });

  it('limits OTP resend and password-reset requests (6th request => 429)', async () => {
    for (const path of ['/auth/resend-otp', '/auth/forgot-password']) {
      const email = nextEmail('rl');
      const statuses = [];
      for (let i = 0; i < 6; i += 1) statuses.push((await t.api('POST', path, { body: { email } })).status);
      assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429], path);
    }
  });

  it('limits OTP guessing (11th attempt => 429)', async () => {
    const email = nextEmail('guess');
    const statuses = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await t.api('POST', '/auth/verify-email', { body: { email, otp: '123456' } })).status);
    assert.equal(statuses[9], 400);
    assert.equal(statuses[10], 429);
  });
});

describe('CORS', () => {
  it('allows the configured frontend origin and supports credentials', async () => {
    const res = await t.api('GET', '/health', { origin: CLIENT_ORIGIN });
    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], CLIENT_ORIGIN);
    assert.equal(res.headers['access-control-allow-credentials'], 'true');
    assert.match(res.headers.vary ?? '', /Origin/i);
  });

  it('allows the deployed frontend origin', async () => {
    const origin = 'https://dev-dynasty-1-0.vercel.app';
    const res = await t.api('GET', '/health', { origin });
    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], origin);
    assert.equal(res.headers['access-control-allow-credentials'], 'true');
  });

  it('answers preflight requests for the frontend origin', async () => {
    const res = await t.api('OPTIONS', '/bookings', {
      origin: CLIENT_ORIGIN,
      headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' },
    });
    assert.equal(res.status, 204);
    assert.match(res.headers['access-control-allow-methods'], /POST/);
    assert.match(res.headers['access-control-allow-headers'].toLowerCase(), /authorization/);
  });

  it('refuses other origins, and never reflects them', async () => {
    const res = await t.api('GET', '/health', { origin: 'http://evil.example' });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'CORS_BLOCKED');
    assert.equal(res.headers['access-control-allow-origin'], undefined);
    const preflight = await t.api('OPTIONS', '/bookings', { origin: 'http://evil.example', headers: { 'Access-Control-Request-Method': 'POST' } });
    assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  });

  it('a cookie-authenticated write from a foreign origin is refused (CSRF defence) and changes nothing', async () => {
    const room = await t.createRoomDirect();
    const body = t.bookingBody(room._id);
    const evil = await t.api('POST', '/bookings', { cookie: `campusspace_token=${alice.token}`, origin: 'http://evil.example', body });
    assert.equal(evil.status, 403);
    assert.ok(['CORS_BLOCKED', 'ORIGIN_NOT_ALLOWED'].includes(evil.body.code));
    assert.equal(await t.models.Booking.countDocuments({ roomId: room._id }), 0);

    const own = await t.api('POST', '/bookings', { cookie: `campusspace_token=${alice.token}`, origin: CLIENT_ORIGIN, body });
    assert.equal(own.status, 201); // the real frontend works with the cookie
  });
});

describe('authentication and authorization sweep', () => {
  const protectedRoutes = () => [
    ['GET', '/auth/me'],
    ['PATCH', '/auth/profile'], ['PATCH', '/auth/change-password'],
    ['POST', '/rooms'], ['PUT', `/rooms/${FAKE_ID}`], ['DELETE', `/rooms/${FAKE_ID}`],
    ['POST', '/bookings'], ['GET', '/bookings/my-bookings'], ['GET', '/bookings'], ['POST', '/bookings/maintenance/run'],
    ['GET', `/bookings/${FAKE_ID}`], ['PATCH', `/bookings/${FAKE_ID}/cancel`], ['PATCH', `/bookings/${FAKE_ID}/approve`], ['PATCH', `/bookings/${FAKE_ID}/reject`],
    ['POST', '/qr/identify-room'], ['GET', '/qr/eligible-booking?roomToken=x'], ['POST', '/qr/check-in'], ['GET', '/qr/check-ins'],
    ['GET', '/admin/dashboard'], ['GET', '/admin/users'], ['GET', `/admin/users/${FAKE_ID}`],
    ['PATCH', `/admin/users/${FAKE_ID}/status`], ['PATCH', `/admin/users/${FAKE_ID}/role`], ['GET', '/admin/bookings'],
    ['GET', '/admin/security-logs'], ['GET', '/admin/analytics/rooms'],
    ['GET', `/admin/rooms/${FAKE_ID}/affected-bookings`], ['PATCH', `/admin/rooms/${FAKE_ID}/maintenance`],
    ['POST', `/admin/rooms/${FAKE_ID}/generate-qr`], ['POST', `/admin/rooms/${FAKE_ID}/regenerate-qr`],
    ['GET', `/admin/rooms/${FAKE_ID}/qr`], ['PATCH', `/admin/rooms/${FAKE_ID}/qr/status`],
  ];
  const adminOnly = new Set([
    'POST /rooms', `PUT /rooms/${FAKE_ID}`, `DELETE /rooms/${FAKE_ID}`, 'GET /bookings', 'POST /bookings/maintenance/run',
    `PATCH /bookings/${FAKE_ID}/approve`, `PATCH /bookings/${FAKE_ID}/reject`, 'GET /qr/check-ins',
  ]);

  it('allows anonymous room catalogue, detail, and availability reads without exposing door QR tokens', async () => {
    const room = await t.createRoomDirect();
    const responses = [
      await t.api('GET', '/rooms'),
      await t.api('GET', `/rooms/${room._id}`),
      await t.api('GET', `/rooms/${room._id}/availability?date=${dateIn(1)}`),
    ];
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.ok(!response.text.includes(room.qrCodeId));
    }
  });

  it('every protected endpoint refuses anonymous requests with 401', async () => {
    for (const [method, path] of protectedRoutes()) {
      const res = await t.api(method, path);
      assert.equal(res.status, 401, `${method} ${path}`);
      assertErrorShape(assert, res);
    }
  });

  it('every admin-only endpoint refuses a student with 403, and the attempts are logged', async () => {
    const before = await t.models.SecurityLog.countDocuments({ action: 'unauthorized_access' });
    let checked = 0;
    for (const [method, path] of protectedRoutes()) {
      if (!path.startsWith('/admin') && !adminOnly.has(`${method} ${path}`)) continue;
      const res = await t.api(method, path, { token: alice.token, body: ['POST', 'PUT', 'PATCH'].includes(method) ? {} : undefined });
      assert.equal(res.status, 403, `${method} ${path}`);
      checked += 1;
    }
    const expected = protectedRoutes().filter(([m, p]) => p.startsWith('/admin') || adminOnly.has(`${m} ${p}`)).length;
    assert.equal(checked, expected);
    assert.ok(checked >= 22);
    assert.ok((await t.models.SecurityLog.countDocuments({ action: 'unauthorized_access' })) >= before + checked);
  });

  it('a student cannot read or change another student\'s booking, QR pass or account', async () => {
    const room = await t.createRoomDirect();
    const bob = await t.createUser({ role: 'student' });
    const created = await t.api('POST', '/bookings', { token: bob.token, body: t.bookingBody(room._id) });
    const id = created.body.data.booking.id;
    assert.equal((await t.api('GET', `/bookings/${id}`, { token: alice.token })).status, 403);
    assert.equal((await t.api('PATCH', `/bookings/${id}/cancel`, { token: alice.token, body: {} })).status, 403);
    const checkInAttempt = await t.api('POST', '/qr/check-in', { token: alice.token, body: { roomToken: room.qrCodeId, bookingId: created.body.data.booking.bookingId } });
    assert.equal(checkInAttempt.status, 403); // another student's booking can never be used to check in
    assert.equal((await t.api('GET', `/admin/users/${bob.id}`, { token: alice.token })).status, 403);
    assert.equal((await t.models.Booking.findById(id)).status, 'pending');
  });

  it('role escalation attempts fail through every route', async () => {
    assert.equal((await t.api('PATCH', `/admin/users/${alice.id}/role`, { token: alice.token, body: { role: 'admin' } })).status, 403);
    assert.equal((await t.api('POST', '/auth/register', { body: { fullName: 'X Y', email: nextEmail('esc'), password: PASSWORD, role: 'admin' } })).status, 403);
    assert.equal((await t.api('POST', '/auth/register', { token: alice.token, body: { fullName: 'X Y', email: nextEmail('esc'), password: PASSWORD, role: 'admin' } })).status, 403);
    assert.equal((await t.models.User.findById(alice.id)).role, 'student');
    // a forged token that claims admin does not matter: the role always comes from the database
    const { default: jwt } = await import('jsonwebtoken');
    const forged = jwt.sign({ role: 'admin' }, 'not-the-real-secret-not-the-real-secret-1234', { subject: alice.id, jwtid: 'x', issuer: 'campusspace-api' });
    assert.equal((await t.api('GET', '/admin/dashboard', { token: forged })).status, 401);
  });
});

describe('injection and malformed input', () => {
  it('rejects NoSQL operators in bodies, queries and params (never a 500, never leaked data)', async () => {
    const attempts = [
      ['POST', '/auth/login', { body: { email: { $gt: '' }, password: { $gt: '' } } }],
      ['POST', '/auth/register', { body: { fullName: { $ne: 1 }, email: 'a@b.co', password: PASSWORD } }],
      ['POST', '/auth/forgot-password', { body: { email: { $ne: null } } }],
      ['POST', '/auth/reset-password', { body: { token: { $ne: null }, password: PASSWORD } }],
      ['GET', '/rooms?building[$ne]=x', { token: alice.token }],
      ['GET', '/bookings/my-bookings?status[$ne]=x', { token: alice.token }],
      ['GET', '/admin/users?search[$regex]=.*', { token: admin.token }],
      ['GET', '/rooms/%7B%22$ne%22:1%7D', { token: alice.token }],
      ['POST', '/qr/identify-room', { token: alice.token, body: { roomToken: { $ne: null } } }],
      ['POST', '/qr/check-in', { token: alice.token, body: { roomToken: { $ne: null }, bookingId: 'BK-ABC123' } }],
      ['GET', '/qr/eligible-booking?roomToken[$ne]=x', { token: alice.token }],
    ];
    for (const [method, path, opts] of attempts) {
      const res = await t.api(method, path, opts);
      assert.equal(res.status, 400, `${method} ${path} -> ${res.status} ${JSON.stringify(res.body)}`);
      assertErrorShape(assert, res);
    }
  });

  it('treats regex characters in search literally (no ReDoS, no injection)', async () => {
    const res = await t.api('GET', `/rooms?search=${encodeURIComponent('(a+)+$')}`, { token: alice.token });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.rooms, []);
  });

  it('rejects oversized bodies and bad JSON without a 500', async () => {
    const huge = await t.api('POST', '/auth/login', { body: { email: 'a@b.co', password: 'x'.repeat(20000) } });
    assert.equal(huge.status, 413);
    assert.equal((await t.api('POST', '/auth/login', { body: '{bad json' })).status, 400);
    assert.equal((await t.api('POST', '/auth/login', { body: '[]', headers: {} })).status, 400);
  });

  it('ignores unexpected fields instead of storing them (mass assignment)', async () => {
    const room = await t.createRoomDirect();
    const res = await t.api('PUT', `/rooms/${room._id}`, { token: admin.token, body: { capacity: 12, _id: FAKE_ID, createdAt: '2000-01-01', __v: 99, isAdmin: true } });
    assert.equal(res.status, 200);
    const stored = await t.models.Room.findById(room._id);
    assert.equal(stored.capacity, 12);
    assert.equal(String(stored._id), String(room._id));
    assert.notEqual(stored.createdAt.getFullYear(), 2000);
  });
});

describe('transport and information-leak protections', () => {
  it('sends hardened security headers and hides the framework', async () => {
    const res = await t.api('GET', '/health');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.ok(res.headers['x-frame-options'] || res.headers['content-security-policy']);
  });

  it('unexpected server errors never expose internals', async () => {
    const { default: errorHandler } = await import('../../src/middleware/errorHandler.js');
    const res = { code: null, payload: null, status(c) { this.code = c; return this; }, json(p) { this.payload = p; return this; } };
    const originalError = console.error;
    console.error = () => {};
    try {
      errorHandler(new Error('connection string mongodb://user:hunter2@host failed'), {}, res, () => {});
    } finally {
      console.error = originalError;
    }
    assert.equal(res.code, 500);
    assert.equal(res.payload.message, 'Internal Server Error');
    assert.ok(!('stack' in res.payload));
    assert.ok(!JSON.stringify(res.payload).includes('hunter2'));
  });

  it('every error response uses the same envelope', async () => {
    const samples = [
      await t.api('GET', '/nope'),
      await t.api('GET', '/admin/dashboard'),
      await t.api('POST', '/auth/login', { body: {} }),
      await t.api('POST', '/auth/login', { body: { email: 'x@y.co', password: 'Wrong1234pass' } }),
      await t.api('GET', '/rooms/bad-id', { token: alice.token }),
      await t.api('POST', '/rooms', { token: alice.token, body: {} }),
    ];
    for (const res of samples) {
      assert.ok(res.status >= 400);
      assertErrorShape(assert, res);
      assert.ok(!('stack' in res.body));
    }
  });
});
