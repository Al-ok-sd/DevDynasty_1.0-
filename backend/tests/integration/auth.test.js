import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { startTestApp, assertErrorShape, sleep, nextEmail, nextStudentId, PASSWORD, JWT_SECRET, FAKE_ID } from '../helpers/setup.js';

let t;
before(async () => {
  t = await startTestApp();
});
after(async () => {
  await t.stop();
});

const register = (over = {}) =>
  t.api('POST', '/auth/register', {
    body: { fullName: 'Rahim Uddin', studentId: nextStudentId(), email: nextEmail('reg'), password: PASSWORD, ...over },
  });

const lastOtpFor = (email) => {
  const mail = [...t.outbox()].reverse().find((m) => m.to === email && /verification code/i.test(m.subject));
  return mail?.text.match(/is: (\d{6})/)?.[1];
};
const lastResetTokenFor = (email) => {
  const mail = [...t.outbox()].reverse().find((m) => m.to === email && /reset/i.test(m.subject));
  return mail?.text.match(/token=([a-f0-9]{64})/)?.[1];
};
const forgeToken = (userId, { secret = JWT_SECRET, withJti = true, expSecondsFromNow, algorithm = 'HS256' } = {}) =>
  jwt.sign(expSecondsFromNow === undefined ? {} : { exp: Math.floor(Date.now() / 1000) + expSecondsFromNow }, secret, {
    algorithm,
    subject: String(userId),
    issuer: 'campusspace-api',
    ...(withJti && { jwtid: crypto.randomUUID() }),
    ...(expSecondsFromNow === undefined && { expiresIn: '1h' }),
  });

describe('health and unknown routes', () => {
  it('GET /health is public and uses the standard shape', async () => {
    const res = await t.api('GET', '/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      success: true,
      message: 'CampusSpace API is operational',
      data: { database: 'connected' },
    });
  });

  it('unknown routes return a JSON 404 in the standard error shape', async () => {
    const res = await t.api('GET', '/does-not-exist');
    assert.equal(res.status, 404);
    assertErrorShape(assert, res);
  });

  it('malformed JSON returns 400, not 500', async () => {
    const res = await t.api('POST', '/auth/login', { body: '{"email": ' });
    assert.equal(res.status, 400);
    assertErrorShape(assert, res);
  });
});

describe('registration', () => {
  it('rejects invalid input with field-level errors (400)', async () => {
    const cases = [
      { over: { fullName: '' }, field: 'fullName' },
      { over: { email: 'not-an-email' }, field: 'email' },
      { over: { password: 'short1' }, field: 'password' },
      { over: { password: 'onlyletters' }, field: 'password' },
      { over: { password: '12345678' }, field: 'password' },
      { over: { password: 'password123' }, field: 'password' }, // common-password list
      { over: { studentId: '' }, field: 'studentId' }, // required for students
      { over: { studentId: 'x' }, field: 'studentId' },
      { over: { role: 'superuser' }, field: 'role' },
    ];
    for (const { over, field } of cases) {
      const res = await register(over);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(over)}`);
      assert.equal(res.body.code, 'VALIDATION_ERROR');
      assert.ok(res.body.errors.some((e) => e.field === field), `expected an error on "${field}"`);
    }
  });

  it('rejects object values (NoSQL-injection style payloads)', async () => {
    const res = await register({ email: { $gt: '' } });
    assert.equal(res.status, 400);
    assertErrorShape(assert, res);
  });

  it('creates an unverified student, never returns the password, and sends an OTP email', async () => {
    const email = nextEmail('ok');
    t.clearOutbox();
    const res = await register({ email, isActive: false, isEmailVerified: true }); // extra fields must be ignored
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, 'student');
    assert.equal(res.body.data.user.isEmailVerified, false);
    assert.equal(res.body.data.user.isActive, true);
    assert.equal(res.body.data.emailSent, true);
    assert.equal(res.body.data.emailVerificationRequired, true);
    assert.ok(!res.text.includes(PASSWORD));
    assert.ok(!('password' in res.body.data.user));
    assert.match(lastOtpFor(email) ?? '', /^\d{6}$/);
  });

  it('stores only a bcrypt hash of the password', async () => {
    const email = nextEmail('hash');
    await register({ email });
    const stored = await t.models.User.findOne({ email }).select('+password');
    assert.match(stored.password, /^\$2[aby]\$/);
    assert.notEqual(stored.password, PASSWORD);
  });

  it('rejects duplicate email (case-insensitive) and duplicate student ID with 409', async () => {
    const email = nextEmail('dup');
    const studentId = nextStudentId();
    assert.equal((await register({ email, studentId })).status, 201);

    const sameEmail = await register({ email: email.toUpperCase(), studentId: nextStudentId() });
    assert.equal(sameEmail.status, 409);
    assert.equal(sameEmail.body.code, 'EMAIL_TAKEN');

    const sameStudentId = await register({ email: nextEmail('dup2'), studentId });
    assert.equal(sameStudentId.status, 409);
    assert.equal(sameStudentId.body.code, 'STUDENT_ID_TAKEN');
  });

  it('blocks public registration with a privileged role (privilege escalation)', async () => {
    for (const role of ['admin', 'teacher', 'club_moderator']) {
      const res = await register({ role });
      assert.equal(res.status, 403, `role ${role} must be refused`);
      assert.equal(res.body.code, 'FORBIDDEN');
    }
    // the attempt is audited
    const logged = await t.models.SecurityLog.countDocuments({ action: 'unauthorized_access' });
    assert.ok(logged >= 3);
  });

  it('lets only an administrator create privileged accounts', async () => {
    const student = await t.createUser({ role: 'student' });
    const asStudent = await t.api('POST', '/auth/register', {
      token: student.token,
      body: { fullName: 'Sneaky', email: nextEmail('sn'), password: PASSWORD, role: 'admin' },
    });
    assert.equal(asStudent.status, 403);

    const admin = await t.createUser({ role: 'admin' });
    const asAdmin = await t.api('POST', '/auth/register', {
      token: admin.token,
      body: { fullName: 'New Teacher', email: nextEmail('tch'), password: PASSWORD, role: 'teacher' },
    });
    assert.equal(asAdmin.status, 201);
    assert.equal(asAdmin.body.data.user.role, 'teacher');
  });
});

describe('email verification', () => {
  it('blocks login until the email is verified', async () => {
    const email = nextEmail('unv');
    await register({ email });
    const res = await t.api('POST', '/auth/login', { body: { email, password: PASSWORD } });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'EMAIL_NOT_VERIFIED');
  });

  it('rejects a wrong OTP, accepts the right one once, and rejects reuse', async () => {
    const email = nextEmail('otp');
    await register({ email });
    const code = lastOtpFor(email);
    const wrong = code === '000000' ? '111111' : '000000';

    const bad = await t.api('POST', '/auth/verify-email', { body: { email, otp: wrong } });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'INVALID_OTP');

    const good = await t.api('POST', '/auth/verify-email', { body: { email, otp: code } });
    assert.equal(good.status, 200);
    assert.equal(good.body.data.user.isEmailVerified, true);

    const reuse = await t.api('POST', '/auth/verify-email', { body: { email, otp: code } });
    assert.equal(reuse.status, 400);

    assert.equal((await t.api('POST', '/auth/login', { body: { email, password: PASSWORD } })).status, 200);
  });

  it('stores only a hash of the OTP', async () => {
    const email = nextEmail('hashotp');
    await register({ email });
    const code = lastOtpFor(email);
    const user = await t.models.User.findOne({ email });
    const record = await t.models.VerificationToken.findOne({ userId: user._id, purpose: 'email_verification' });
    assert.ok(record);
    assert.notEqual(record.tokenHash, code);
    assert.match(record.tokenHash, /^[a-f0-9]{64}$/);
  });

  it('locks the code after too many wrong attempts, even for the right code, until a new one is requested', async () => {
    const email = nextEmail('lock');
    await register({ email });
    const code = lastOtpFor(email);
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i += 1) {
      const res = await t.api('POST', '/auth/verify-email', { body: { email, otp: wrong } });
      assert.equal(res.status, 400);
    }
    const locked = await t.api('POST', '/auth/verify-email', { body: { email, otp: code } });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.code, 'OTP_ATTEMPTS_EXCEEDED');

    await sleep(1200); // OTP_RESEND_COOLDOWN_SECONDS=1 in the test configuration
    t.clearOutbox();
    assert.equal((await t.api('POST', '/auth/resend-otp', { body: { email } })).status, 200);
    const fresh = lastOtpFor(email);
    assert.ok(fresh);
    assert.equal((await t.api('POST', '/auth/verify-email', { body: { email, otp: fresh } })).status, 200);
  });

  it('resend-otp gives the same answer for unknown emails (no account enumeration)', async () => {
    const res = await t.api('POST', '/auth/resend-otp', { body: { email: nextEmail('ghost') } });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });
});

describe('login', () => {
  let user;
  before(async () => {
    user = await t.createUser({ role: 'student', login: false });
  });

  it('succeeds, returns the token and user, sets an HTTP-only cookie, and never returns a hash', async () => {
    const res = await t.api('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.data.token, 'string');
    assert.equal(res.body.data.user.email, user.email);
    assert.ok(!('password' in res.body.data.user));
    assert.ok(!res.text.includes('$2'), 'no bcrypt hash may appear in the response');
    const cookie = [].concat(res.headers['set-cookie'] ?? []).join(';');
    assert.match(cookie, /campusspace_token=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrongPassword = await t.api('POST', '/auth/login', { body: { email: user.email, password: 'Wrong1234pass' } });
    const unknown = await t.api('POST', '/auth/login', { body: { email: nextEmail('nobody'), password: 'Wrong1234pass' } });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrongPassword.body.message, unknown.body.message);
    assert.equal(wrongPassword.body.code, 'INVALID_CREDENTIALS');
  });

  it('rejects malformed and injection-style bodies with 400', async () => {
    assert.equal((await t.api('POST', '/auth/login', { body: {} })).status, 400);
    assert.equal((await t.api('POST', '/auth/login', { body: { email: { $gt: '' }, password: 'x' } })).status, 400);
    assert.equal((await t.api('POST', '/auth/login', { body: { email: user.email, password: { $ne: null } } })).status, 400);
  });

  it('refuses deactivated accounts with 403', async () => {
    const blocked = await t.createUser({ role: 'student', login: false, isActive: false });
    const res = await t.api('POST', '/auth/login', { body: { email: blocked.email, password: PASSWORD } });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'ACCOUNT_DISABLED');
  });

  it('records successful and failed attempts in the security log', async () => {
    const ok = await t.models.SecurityLog.countDocuments({ action: 'login_success' });
    const failed = await t.models.SecurityLog.countDocuments({ action: 'login_failed' });
    assert.ok(ok >= 1);
    assert.ok(failed >= 1);
  });
});

describe('sessions: /me, logout and JWT validation', () => {
  it('GET /me works with a Bearer token and with the HTTP-only cookie', async () => {
    const u = await t.createUser({ role: 'student' });
    const viaHeader = await t.api('GET', '/auth/me', { token: u.token });
    assert.equal(viaHeader.status, 200);
    assert.equal(viaHeader.body.data.user.email, u.email);
    const viaCookie = await t.api('GET', '/auth/me', { cookie: `campusspace_token=${u.token}` });
    assert.equal(viaCookie.status, 200);
  });

  it('requires authentication (401, AUTH_REQUIRED)', async () => {
    const none = await t.api('GET', '/auth/me');
    assert.equal(none.status, 401);
    assert.equal(none.body.code, 'AUTH_REQUIRED');
    const basic = await t.api('GET', '/auth/me', { headers: { Authorization: 'Basic abc' } });
    assert.equal(basic.status, 401);
  });

  it('updates only the authenticated user profile and records the event', async () => {
    const u = await t.createUser({ role: 'student' });
    const res = await t.api('PATCH', '/auth/profile', {
      token: u.token,
      body: { fullName: 'Updated Student', role: 'admin', isActive: false },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.fullName, 'Updated Student');
    assert.equal(res.body.data.user.role, 'student');
    assert.equal(res.body.data.user.isActive, true);
    assert.equal((await t.models.SecurityLog.countDocuments({ userId: u.user._id, action: 'profile_updated' })), 1);
  });

  it('verifies the current password and revokes the active session after a password change', async () => {
    const u = await t.createUser({ role: 'student' });
    const wrong = await t.api('PATCH', '/auth/change-password', {
      token: u.token,
      body: { currentPassword: 'WrongCurrentPass1', password: 'NewPassw0rd99' },
    });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.code, 'INVALID_CURRENT_PASSWORD');

    const changed = await t.api('PATCH', '/auth/change-password', {
      token: u.token,
      body: { currentPassword: PASSWORD, password: 'NewPassw0rd99' },
    });
    assert.equal(changed.status, 200);
    assert.match([].concat(changed.headers['set-cookie'] ?? []).join(';'), /campusspace_token=;/);
    assert.equal((await t.api('GET', '/auth/me', { token: u.token })).body.code, 'TOKEN_REVOKED');
    assert.equal((await t.api('POST', '/auth/login', { body: { email: u.email, password: PASSWORD } })).status, 401);
    assert.equal((await t.api('POST', '/auth/login', { body: { email: u.email, password: 'NewPassw0rd99' } })).status, 200);
    assert.equal((await t.models.SecurityLog.countDocuments({ userId: u.user._id, action: 'password_change_failed' })), 1);
    assert.equal((await t.models.SecurityLog.countDocuments({ userId: u.user._id, action: 'password_changed' })), 1);
  });

  it('rejects invalid JWTs: garbage, wrong signature, alg=none, missing jti, unknown user', async () => {
    const u = await t.createUser({ role: 'student' });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: String(u.user._id), jti: 'x', iss: 'campusspace-api' })
    ).toString('base64url')}.`;

    const attempts = {
      garbage: 'not.a.jwt',
      wrongSignature: forgeToken(u.user._id, { secret: 'a-completely-different-secret-value-1234567' }),
      algNone: none,
      missingJti: forgeToken(u.user._id, { withJti: false }),
      unknownUser: forgeToken(FAKE_ID),
    };
    for (const [name, token] of Object.entries(attempts)) {
      const res = await t.api('GET', '/auth/me', { token });
      assert.equal(res.status, 401, `${name} must be rejected`);
      assert.equal(res.body.code, 'TOKEN_INVALID', name);
    }
  });

  it('rejects an expired JWT with TOKEN_EXPIRED', async () => {
    const u = await t.createUser({ role: 'student' });
    const res = await t.api('GET', '/auth/me', { token: forgeToken(u.user._id, { expSecondsFromNow: -60 }) });
    assert.equal(res.status, 401);
    assert.equal(res.body.code, 'TOKEN_EXPIRED');
  });

  it('logout revokes the token immediately and clears the cookie', async () => {
    const u = await t.createUser({ role: 'student' });
    const out = await t.api('POST', '/auth/logout', { token: u.token });
    assert.equal(out.status, 200);
    assert.match([].concat(out.headers['set-cookie'] ?? []).join(';'), /campusspace_token=;/);
    const after = await t.api('GET', '/auth/me', { token: u.token });
    assert.equal(after.status, 401);
    assert.equal(after.body.code, 'TOKEN_REVOKED');
  });

  it('logout without a session still succeeds (idempotent)', async () => {
    assert.equal((await t.api('POST', '/auth/logout')).status, 200);
  });

  it('a deactivated user is locked out immediately, even with a valid token', async () => {
    const u = await t.createUser({ role: 'student' });
    await t.models.User.updateOne({ _id: u.user._id }, { $set: { isActive: false } });
    const res = await t.api('GET', '/auth/me', { token: u.token });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'ACCOUNT_DISABLED');
  });
});

describe('password reset', () => {
  it('does not reveal whether an email exists', async () => {
    t.clearOutbox();
    const unknown = await t.api('POST', '/auth/forgot-password', { body: { email: nextEmail('nope') } });
    assert.equal(unknown.status, 200);
    assert.equal(t.outbox().length, 0);
  });

  it('issues a single-use token, changes the password and invalidates older sessions', async () => {
    const u = await t.createUser({ role: 'student' });
    const oldToken = u.token;
    t.clearOutbox();

    assert.equal((await t.api('POST', '/auth/forgot-password', { body: { email: u.email } })).status, 200);
    const token = lastResetTokenFor(u.email);
    assert.match(token ?? '', /^[a-f0-9]{64}$/);

    // only a hash is stored
    const stored = await t.models.VerificationToken.findOne({ userId: u.user._id, purpose: 'password_reset' });
    assert.notEqual(stored.tokenHash, token);

    assert.equal((await t.api('POST', '/auth/reset-password', { body: { token: 'f'.repeat(64), password: 'NewPassw0rd99' } })).status, 400);
    assert.equal((await t.api('POST', '/auth/reset-password', { body: { token, password: 'weak' } })).status, 400);

    await sleep(1100); // passwordChangedAt has one-second precision
    const done = await t.api('POST', '/auth/reset-password', { body: { token, password: 'NewPassw0rd99' } });
    assert.equal(done.status, 200);

    const reuse = await t.api('POST', '/auth/reset-password', { body: { token, password: 'Another1Passw0rd' } });
    assert.equal(reuse.status, 400);
    assert.equal(reuse.body.code, 'INVALID_RESET_TOKEN');

    assert.equal((await t.api('POST', '/auth/login', { body: { email: u.email, password: PASSWORD } })).status, 401);
    assert.equal((await t.api('POST', '/auth/login', { body: { email: u.email, password: 'NewPassw0rd99' } })).status, 200);
    assert.equal((await t.api('GET', '/auth/me', { token: oldToken })).status, 401); // old session is dead
  });
});
