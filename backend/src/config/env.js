import dotenv from 'dotenv';
import { USER_ROLES } from '../models/User.js';

dotenv.config();

const toPositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const toDomainList = (value) =>
  (value || '')
    .split(',')
    .map((item) => item.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);

const toNonNegativeNumber = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

// Roles whose bookings are approved automatically. Unset = teacher + admin; "none" = nobody.
const parseAutoApproveRoles = (value) => {
  if (!value) return ['teacher', 'admin'];
  if (value.trim().toLowerCase() === 'none') return [];
  return value.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
};

const parseTrustProxy = (value) => {
  if (!value) return false;
  if (value === 'true') return true;
  const asNumber = Number(value);
  return Number.isInteger(asNumber) ? asNumber : value;
};

// ---- Campus time zone ------------------------------------------------------------------------
// The university's clock is configured by name (TIMEZONE, default Asia/Dhaka) and converted to a fixed
// UTC offset once at startup. Zones with daylight saving are refused (Bangladesh has none).
const zoneOffsetMinutes = (timeZone, date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
};

const resolveTimezone = () => {
  const name = process.env.TIMEZONE || 'Asia/Dhaka';
  const override = process.env.LOCAL_UTC_OFFSET_MINUTES; // explicit offset wins (used by the automated tests)
  try {
    const year = new Date().getUTCFullYear();
    const winter = zoneOffsetMinutes(name, new Date(Date.UTC(year, 0, 1)));
    const summer = zoneOffsetMinutes(name, new Date(Date.UTC(year, 6, 1)));
    return {
      name: override ? process.env.TIMEZONE || `UTC offset ${override} min` : name,
      offsetMinutes: override ? Number(override) : winter,
      observesDst: !override && winter !== summer,
      error: null,
    };
  } catch {
    return { name, offsetMinutes: override ? Number(override) : 0, observesDst: false, error: `TIMEZONE "${name}" is not a valid IANA time zone (example: Asia/Dhaka)` };
  }
};
const timezone = resolveTimezone();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const smtpPort = toPositiveNumber(process.env.SMTP_PORT, 587);
const defaultClientUrls = ['https://dev-dynasty-1-0.vercel.app'];

const env = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  cronSecret: process.env.CRON_SECRET || '',

  // CLIENT_URL adds allowed origins to the deployed frontend and local development default.
  clientUrls: [...new Set([
    ...defaultClientUrls,
    ...(process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((url) => url.trim().replace(/\/+$/, '')),
  ].filter(Boolean))],

  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',

  cookie: {
    name: 'campusspace_token',
    sameSite: (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase(),
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProduction,
    domain: process.env.COOKIE_DOMAIN || undefined,
  },

  // Never hard-code the university domain: it comes from configuration only.
  universityEmailDomains: toDomainList(process.env.UNIVERSITY_EMAIL_DOMAINS),
  enforceUniversityEmail: process.env.ENFORCE_UNIVERSITY_EMAIL === 'true',

  otp: {
    expiresMinutes: toPositiveNumber(process.env.OTP_EXPIRES_MINUTES, 10),
    maxAttempts: toPositiveNumber(process.env.OTP_MAX_ATTEMPTS, 5),
    resendCooldownSeconds: toPositiveNumber(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60),
  },

  passwordReset: {
    expiresMinutes: toPositiveNumber(process.env.PASSWORD_RESET_EXPIRES_MINUTES, 30),
    path: process.env.PASSWORD_RESET_PATH || '/reset-password',
  },

  // Campus clock. All booking dates/times and check-in windows use this zone, never the user's device.
  timezone: timezone.name,
  localUtcOffsetMinutes: timezone.offsetMinutes,
  timezoneProblem: timezone.error ?? (timezone.observesDst ? `TIMEZONE "${timezone.name}" observes daylight saving time, which is not supported` : null),
  // All values below are policy settings, not university rules. Confirm them with the university.
  booking: {
    openTime: process.env.BOOKING_OPEN_TIME || '08:00',
    closeTime: process.env.BOOKING_CLOSE_TIME || '20:00',
    // Reservation granularity. Do NOT change after bookings exist (see README note in Part 5).
    slotMinutes: toPositiveNumber(process.env.BOOKING_SLOT_MINUTES, 30),
    maxDurationMinutes: toPositiveNumber(process.env.BOOKING_MAX_DURATION_MINUTES, 240),
    maxAdvanceDays: toPositiveNumber(process.env.BOOKING_MAX_ADVANCE_DAYS, 30),
    // Owners may cancel until this many minutes before the start time (0 = until it starts).
    cancelCutoffMinutes: toNonNegativeNumber(process.env.BOOKING_CANCEL_CUTOFF_MINUTES, 0),
    autoApproveRoles: parseAutoApproveRoles(process.env.BOOKING_AUTO_APPROVE_ROLES),
    // How often the background job runs (0 = disabled; use the admin endpoint instead).
    maintenanceIntervalMinutes: toNonNegativeNumber(process.env.BOOKING_MAINTENANCE_INTERVAL_MINUTES, 1),
  },

  // Rate limiting. Disabling is for automated tests only and is refused in production.
  // Raise the IP-based limits if many users share one public IP (campus Wi-Fi / NAT).
  rateLimit: {
    enabled: process.env.RATE_LIMITING !== 'off',
    apiMax: toPositiveNumber(process.env.RATE_LIMIT_API_MAX, 1000),
    loginIpMax: toPositiveNumber(process.env.RATE_LIMIT_LOGIN_IP_MAX, 100),
    registerMax: toPositiveNumber(process.env.RATE_LIMIT_REGISTER_MAX, 30),
  },

  // Check-in window around a booking's start time. With the defaults, a 10:00 booking can be checked in
  // from 09:50 to 10:10; after that the booking becomes no_show and its time is released.
  checkIn: {
    earlyMinutes: toNonNegativeNumber(process.env.CHECKIN_EARLY_MINUTES, 10),
    graceMinutes: toNonNegativeNumber(process.env.CHECKIN_GRACE_MINUTES, 10),
  },

  // Permanent room QR codes encode: <baseUrl><checkInPath>?roomToken=<opaque random token>
  qr: {
    baseUrl: (process.env.QR_BASE_URL || (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).trim().replace(/\/+$/, ''),
    checkInPath: process.env.QR_CHECKIN_PATH || '/check-in',
  },

  email: {
    host: process.env.SMTP_HOST || '',
    port: smtpPort,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || '',
    isConfigured: Boolean(process.env.SMTP_HOST),
  },
};

// Fail fast at startup when critical configuration is missing or unsafe.
export const assertConfig = () => {
  const problems = [];

  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    problems.push('JWT_SECRET must be set and at least 32 characters long');
  }
  if (!['lax', 'strict', 'none'].includes(env.cookie.sameSite)) {
    problems.push('COOKIE_SAME_SITE must be one of: lax, strict, none');
  }
  if (env.cookie.sameSite === 'none' && !env.cookie.secure) {
    problems.push('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
  }
  if (env.enforceUniversityEmail && env.universityEmailDomains.length === 0) {
    problems.push('ENFORCE_UNIVERSITY_EMAIL=true requires UNIVERSITY_EMAIL_DOMAINS to be set');
  }
  if (env.email.isConfigured && !env.email.from) {
    problems.push('EMAIL_FROM is required when SMTP_HOST is set');
  }
  if (env.isProduction && !env.email.isConfigured) {
    problems.push('SMTP settings are required in production (SMTP_HOST, EMAIL_FROM, ...)');
  }

  for (const origin of env.clientUrls) {
    let valid = false;
    try {
      const parsed = new URL(origin);
      valid = ['http:', 'https:'].includes(parsed.protocol) && parsed.origin === origin;
    } catch {
      valid = false;
    }
    if (!valid) {
      problems.push(`CLIENT_URL entry "${origin}" must be an origin like http://localhost:5173 (no path)`);
    }
  }
  if (env.isProduction && !env.rateLimit.enabled) {
    problems.push('RATE_LIMITING=off is not allowed in production');
  }

  if (env.timezoneProblem) problems.push(env.timezoneProblem);
  try {
    const parsed = new URL(env.qr.baseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== env.qr.baseUrl) throw new Error('bad origin');
  } catch {
    problems.push(`QR_BASE_URL "${env.qr.baseUrl}" must be an origin like https://sentinel.example.edu (no path)`);
  }
  if (!env.qr.checkInPath.startsWith('/')) problems.push('QR_CHECKIN_PATH must start with "/" (example: /check-in)');

  const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!TIME_REGEX.test(env.booking.openTime) || !TIME_REGEX.test(env.booking.closeTime)) {
    problems.push('BOOKING_OPEN_TIME and BOOKING_CLOSE_TIME must use HH:mm (24-hour) format');
  } else if (env.booking.closeTime <= env.booking.openTime) {
    problems.push('BOOKING_CLOSE_TIME must be later than BOOKING_OPEN_TIME');
  }
  if (
    !Number.isInteger(env.localUtcOffsetMinutes) ||
    env.localUtcOffsetMinutes < -720 ||
    env.localUtcOffsetMinutes > 840
  ) {
    problems.push('LOCAL_UTC_OFFSET_MINUTES must be a whole number between -720 and 840');
  }

  const { slotMinutes, maxDurationMinutes, openTime, closeTime, autoApproveRoles } = env.booking;
  if (![5, 10, 15, 20, 30, 60].includes(slotMinutes)) {
    problems.push('BOOKING_SLOT_MINUTES must be one of: 5, 10, 15, 20, 30, 60');
  } else {
    const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    if (TIME_REGEX.test(openTime) && TIME_REGEX.test(closeTime)) {
      if (minutesOf(openTime) % slotMinutes !== 0 || minutesOf(closeTime) % slotMinutes !== 0) {
        problems.push(`BOOKING_OPEN_TIME and BOOKING_CLOSE_TIME must align to ${slotMinutes}-minute slots`);
      }
    }
    if (maxDurationMinutes % slotMinutes !== 0) {
      problems.push('BOOKING_MAX_DURATION_MINUTES must be a multiple of BOOKING_SLOT_MINUTES');
    }
  }
  const unknownRoles = autoApproveRoles.filter((role) => !USER_ROLES.includes(role));
  if (unknownRoles.length > 0) {
    problems.push(`BOOKING_AUTO_APPROVE_ROLES contains unknown roles: ${unknownRoles.join(', ')}`);
  }

  if (problems.length > 0) {
    throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);
  }
};

export default env;
