import rateLimit from 'express-rate-limit';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// Limits per IP + email, so one attacker cannot lock out everyone and one email cannot be hammered.
const ipAndEmailKey = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${req.ip}|${email}`;
};

// NOTE: counters live in server memory. If you run several server instances,
// switch to a shared store (e.g. Redis) so limits apply across all of them.
const createLimiter = ({ windowMs, limit, message, keyGenerator, skipSuccessfulRequests = false }) =>
  !env.rateLimit.enabled
    ? (req, res, next) => next() // only possible outside production (see assertConfig)
    : rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    ...(keyGenerator && { keyGenerator }),
    handler: (req, res, next) => next(new ApiError(429, message, null, 'RATE_LIMITED')),
  });

export const apiLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: env.rateLimit.apiMax,
  message: 'Too many requests. Please try again later.',
});

export const registerLimiter = createLimiter({
  windowMs: HOUR,
  limit: env.rateLimit.registerMax,
  message: 'Too many registration attempts. Please try again later.',
});

export const loginIpLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: env.rateLimit.loginIpMax,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please try again later.',
});

export const loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: ipAndEmailKey,
  message: 'Too many failed login attempts for this account. Please try again in 15 minutes.',
});

export const verifyEmailLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: ipAndEmailKey,
  message: 'Too many verification attempts. Please try again later.',
});

export const resendOtpLimiter = createLimiter({
  windowMs: HOUR,
  limit: 5,
  keyGenerator: ipAndEmailKey,
  message: 'Too many code requests. Please try again later.',
});

export const forgotPasswordLimiter = createLimiter({
  windowMs: HOUR,
  limit: 5,
  keyGenerator: ipAndEmailKey,
  message: 'Too many password reset requests. Please try again later.',
});

export const resetPasswordLimiter = createLimiter({
  windowMs: HOUR,
  limit: 10,
  message: 'Too many password reset attempts. Please try again later.',
});

// Per authenticated user (falls back to IP), so one account cannot flood the booking system.
export const createBookingLimiter = createLimiter({
  windowMs: HOUR,
  limit: 30,
  keyGenerator: (req) => String(req.user?._id ?? req.ip),
  message: 'Too many booking requests. Please try again later.',
});

// All QR check-in endpoints, limited per authenticated user.
export const qrLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 120,
  keyGenerator: (req) => String(req.user?._id ?? req.ip),
  message: 'Too many check-in requests. Please try again later.',
});

// Admin write actions (status, role, maintenance), limited per administrator.
export const adminWriteLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 60,
  keyGenerator: (req) => String(req.user?._id ?? req.ip),
  message: 'Too many administrative changes. Please try again later.',
});
