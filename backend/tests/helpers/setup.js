// Shared test harness: boots the real Express app against a throw-away MongoDB database.
// Every test file runs in its own process, so each one calls startTestApp() once.
import http from 'node:http';
import { once } from 'node:events';
import { generateRoomToken } from '../../src/utils/checkInPolicy.js';

export const PASSWORD = 'Passw0rdTest';
export const JWT_SECRET = 'test-secret-test-secret-test-secret-0123456789';
export const CLIENT_ORIGIN = 'http://localhost:5173';
export const FAKE_ID = '64b7f0f0f0f0f0f0f0f0f0f0'; // a valid ObjectId that matches nothing

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Tests run with LOCAL_UTC_OFFSET_MINUTES=0, so campus dates == UTC dates.
export const dateIn = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

let counter = 0;
export const nextEmail = (prefix = 'user') => `${prefix}${++counter}.${Date.now()}@test.example`;
export const nextStudentId = () => `STU-${Date.now().toString().slice(-6)}-${++counter}`;
export const nextRoomCode = () => `RM-${Date.now().toString().slice(-5)}-${++counter}`;

const TEST_ENV = {
  NODE_ENV: 'test',
  JWT_SECRET,
  CLIENT_URL: CLIENT_ORIGIN,
  RATE_LIMITING: 'off',
  LOCAL_UTC_OFFSET_MINUTES: '0',
  BOOKING_OPEN_TIME: '08:00',
  BOOKING_CLOSE_TIME: '20:00',
  BOOKING_SLOT_MINUTES: '30',
  BOOKING_MAX_DURATION_MINUTES: '240',
  BOOKING_MAX_ADVANCE_DAYS: '30',
  BOOKING_CANCEL_CUTOFF_MINUTES: '0',
  BOOKING_AUTO_APPROVE_ROLES: 'teacher,admin',
  // generous windows so tests are not time-of-day sensitive; the 10/10 default is covered by unit tests
  CHECKIN_EARLY_MINUTES: '60',
  CHECKIN_GRACE_MINUTES: '60',
  OTP_RESEND_COOLDOWN_SECONDS: '1',
  BOOKING_MAINTENANCE_INTERVAL_MINUTES: '0',
  SMTP_HOST: '',
  ENFORCE_UNIVERSITY_EMAIL: 'false',
  COOKIE_SAME_SITE: 'lax',
  COOKIE_SECURE: 'false',
};

const databaseName = (uri) => uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/)?.[1] ?? '';

const rawRequest = (baseUrl, method, path, { headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const payload = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        agent: false,
        headers: {
          ...(payload !== undefined && {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          }),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = { raw: text };
          }
          resolve({ status: res.statusCode, body: json, headers: res.headers, text });
        });
      }
    );
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });

export const startTestApp = async (overrides = {}) => {
  const uri = process.env.MONGODB_URI_TEST;
  if (!uri) throw new Error('MONGODB_URI_TEST is not set (see .env.example)');

  // Safety: the suite erases the database, so it refuses anything that is not clearly a test database.
  if (!/test/i.test(databaseName(uri))) {
    throw new Error(
      `Refusing to run: the database name in MONGODB_URI_TEST ("${databaseName(uri)}") must contain "test", because the suite ERASES it.`
    );
  }

  // Configuration MUST be in place before any application module is imported.
  Object.assign(process.env, TEST_ENV, overrides, { MONGODB_URI: uri });

  const { default: mongoose } = await import('mongoose');
  const { default: connectDB } = await import('../../src/config/db.js');
  const { initDatabase } = await import('../../src/config/initDatabase.js');
  const { default: app } = await import('../../src/app.js');
  const models = await import('../../src/models/index.js');
  const email = await import('../../src/services/email.service.js');

  await connectDB();
  if (!/test/i.test(mongoose.connection.name)) throw new Error('Connected database name does not contain "test"; aborting.');
  await mongoose.connection.dropDatabase();
  await initDatabase();

  const server = app.listen(0);
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  /** api('POST', '/auth/login', { body, token, cookie, origin, headers }) */
  const api = (method, path, { token, cookie, origin, body, headers = {} } = {}) =>
    rawRequest(baseUrl, method, path, {
      body,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(cookie && { Cookie: cookie }),
        ...(origin && { Origin: origin }),
        ...headers,
      },
    });

  const loginToken = async (emailAddress, password = PASSWORD) => {
    const res = await api('POST', '/auth/login', { body: { email: emailAddress, password } });
    if (res.status !== 200) throw new Error(`Test login failed for ${emailAddress}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.data.token;
  };

  /** Creates a user straight in the database (bypasses registration) and logs in. */
  const createUser = async ({ role = 'student', login = true, ...rest } = {}) => {
    const user = await models.User.create({
      fullName: rest.fullName ?? `Test ${role}`,
      email: rest.email ?? nextEmail(role),
      studentId: role === 'student' ? (rest.studentId ?? nextStudentId()) : rest.studentId,
      password: PASSWORD,
      role,
      isEmailVerified: rest.isEmailVerified ?? true,
      isActive: rest.isActive ?? true,
    });
    const token = login && user.isEmailVerified && user.isActive ? await loginToken(user.email) : null;
    return { user, token, email: user.email, id: String(user._id) };
  };

  // Rooms get a permanent QR identity, like rooms created through the API. The token is on `room.qrCodeId`.
  const createRoomDirect = (over = {}) =>
    models.Room.create({
      qrCodeId: over.qrCodeId === null ? undefined : (over.qrCodeId ?? generateRoomToken()),
      qrCodeActive: over.qrCodeActive ?? over.qrCodeId !== null,
      qrCodeGeneratedAt: new Date(),
      name: over.name ?? `Room ${nextRoomCode()}`,
      roomId: over.roomId ?? nextRoomCode(),
      building: over.building ?? 'Main Building',
      floor: over.floor ?? 1,
      capacity: over.capacity ?? 30,
      roomType: over.roomType ?? 'classroom',
      facilities: over.facilities ?? ['projector'],
      status: over.status ?? 'available',
    });

  const bookingBody = (roomDbId, over = {}) => ({
    roomId: String(roomDbId),
    date: dateIn(2),
    startTime: '10:00',
    endTime: '11:00',
    purpose: 'Study group session',
    participants: 5,
    ...over,
  });

  const stop = async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  };

  return {
    api,
    baseUrl,
    mongoose,
    models,
    createUser,
    loginToken,
    createRoomDirect,
    bookingBody,
    outbox: email.getTestOutbox,
    clearOutbox: email.clearTestOutbox,
    stop,
  };
};

// Every non-2xx response must use the same error envelope.
export const assertErrorShape = (assert, res) => {
  assert.equal(res.body?.success, false, `expected success:false, got ${JSON.stringify(res.body)}`);
  assert.equal(typeof res.body?.message, 'string');
};
