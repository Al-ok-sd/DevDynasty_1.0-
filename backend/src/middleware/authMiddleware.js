import mongoose from 'mongoose';
import env from '../config/env.js';
import User from '../models/User.js';
import RevokedToken from '../models/RevokedToken.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import { verifyAccessToken } from '../services/token.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const SUSPICIOUS_CODES = new Set(['TOKEN_INVALID', 'TOKEN_REVOKED', 'ORIGIN_NOT_ALLOWED']);

// Accepts "Authorization: Bearer <jwt>" or the HTTP-only auth cookie.
const extractToken = (req) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) return { token, source: 'header' };
  }
  const cookieToken = req.cookies?.[env.cookie.name];
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return null;
};

// CSRF defence for cookie auth: browsers always send Origin on cross-site writes,
// so a state-changing request from an origin we don't trust is refused.
const assertTrustedOrigin = (req, source) => {
  if (source !== 'cookie' || SAFE_METHODS.has(req.method)) return;
  const origin = req.get('origin');
  if (origin && !env.clientUrls.includes(origin)) {
    throw new ApiError(403, 'Request origin is not allowed', null, 'ORIGIN_NOT_ALLOWED');
  }
};

const invalidToken = () => new ApiError(401, 'Invalid authentication token', null, 'TOKEN_INVALID');

const resolveAuth = async (req) => {
  const found = extractToken(req);
  if (!found) throw new ApiError(401, 'Authentication required', null, 'AUTH_REQUIRED');

  assertTrustedOrigin(req, found.source);

  let payload;
  try {
    payload = verifyAccessToken(found.token);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Session expired. Please log in again.', null, 'TOKEN_EXPIRED');
    }
    throw invalidToken();
  }

  if (!payload.jti || !mongoose.isValidObjectId(payload.sub)) throw invalidToken();

  if (await RevokedToken.exists({ jti: payload.jti })) {
    throw new ApiError(401, 'This session has been logged out. Please log in again.', null, 'TOKEN_REVOKED');
  }

  // The role is always read from the database, never from the token,
  // so a demoted or deactivated user loses access immediately.
  const user = await User.findById(payload.sub);
  if (!user) throw invalidToken();
  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated', null, 'ACCOUNT_DISABLED');
  }
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) {
    throw new ApiError(401, 'Password was changed. Please log in again.', null, 'TOKEN_INVALID');
  }

  return {
    user,
    auth: { jti: payload.jti, expiresAt: new Date(payload.exp * 1000), source: found.source },
  };
};

// Requires a valid login. Sets req.user (Mongoose document, no password) and req.auth.
export const authenticate = asyncHandler(async (req, res, next) => {
  try {
    const { user, auth } = await resolveAuth(req);
    req.user = user;
    req.auth = auth;
    next();
  } catch (error) {
    if (error instanceof ApiError && SUSPICIOUS_CODES.has(error.errorCode)) {
      await logSecurityEvent({
        req,
        action: 'unauthorized_access',
        description: `Rejected request to ${req.method} ${req.originalUrl}: ${error.errorCode}`,
        status: 'warning',
      });
    }
    next(error);
  }
});

// Identifies the user when a valid token is present, but never blocks the request.
export const optionalAuth = asyncHandler(async (req, res, next) => {
  try {
    const { user, auth } = await resolveAuth(req);
    req.user = user;
    req.auth = auth;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error; // real failures (e.g. database) still surface
  }
  next();
});
