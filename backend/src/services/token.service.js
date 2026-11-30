import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

const JWT_ISSUER = 'campusspace-api';

// ---- JWT ----
export const signAccessToken = (userId) => {
  const token = jwt.sign({}, env.jwtSecret, {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: env.jwtExpiresIn,
    jwtid: crypto.randomUUID(),
    issuer: JWT_ISSUER,
  });
  const { exp } = jwt.decode(token);
  return { token, expiresAt: new Date(exp * 1000) };
};

export const verifyAccessToken = (token) =>
  jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'], issuer: JWT_ISSUER });

// ---- OTP (6 digits, cryptographically random) ----
export const generateOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

// A 6-digit OTP has only 1,000,000 values, so a plain hash could be brute-forced if the
// database leaked. An HMAC keyed with a server secret (and bound to the user) prevents that.
export const hashOtp = (userId, otp) =>
  crypto.createHmac('sha256', env.jwtSecret).update(`email-otp:${userId}:${otp}`).digest('hex');

// ---- Password reset token (256-bit random; a fast hash is sufficient) ----
export const generateResetToken = () => crypto.randomBytes(32).toString('hex');
export const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

// ---- Auth cookie (HTTP-only) ----
const cookieBaseOptions = () => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  domain: env.cookie.domain,
  path: '/',
});

export const setAuthCookie = (res, token, expiresAt) => {
  res.cookie(env.cookie.name, token, { ...cookieBaseOptions(), expires: expiresAt });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(env.cookie.name, cookieBaseOptions());
};
