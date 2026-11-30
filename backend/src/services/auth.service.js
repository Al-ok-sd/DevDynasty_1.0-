import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import User from '../models/User.js';
import VerificationToken from '../models/VerificationToken.js';
import RevokedToken from '../models/RevokedToken.js';
import ApiError from '../utils/ApiError.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import { requiresEmailVerification } from '../utils/emailVerificationPolicy.js';
import {
  signAccessToken,
  generateOtp,
  hashOtp,
  generateResetToken,
  hashResetToken,
  safeEqual,
} from './token.service.js';
import { sendVerificationOtpEmail, sendPasswordResetEmail } from './email.service.js';

const EMAIL_PURPOSE = 'email_verification';
const RESET_PURPOSE = 'password_reset';

// Used so a login for an unknown email takes as long as one for a real email (no timing leak).
const DUMMY_HASH = bcrypt.hashSync('campusspace-dummy-password', 12);

const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60 * 1000);

const isWithinCooldown = (record) =>
  record && Date.now() - record.lastSentAt.getTime() < env.otp.resendCooldownSeconds * 1000;

// Creates (or replaces) the user's OTP and emails it. If emailing fails the OTP is discarded.
const issueEmailOtp = async (user) => {
  const otp = generateOtp();
  await VerificationToken.findOneAndUpdate(
    { userId: user._id, purpose: EMAIL_PURPOSE },
    {
      $set: {
        tokenHash: hashOtp(user._id, otp),
        expiresAt: minutesFromNow(env.otp.expiresMinutes),
        attempts: 0,
        lastSentAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  try {
    await sendVerificationOtpEmail(user, otp);
  } catch (error) {
    await VerificationToken.deleteOne({ userId: user._id, purpose: EMAIL_PURPOSE });
    throw error;
  }
};

// ---------------------------------------------------------------- register
export const registerUser = async (data, actor, req) => {
  const requestedRole = data.role || 'student';

  // Privilege-escalation guard: only an authenticated admin may assign a non-student role.
  if (requestedRole !== 'student' && actor?.role !== 'admin') {
    await logSecurityEvent({
      req,
      userId: actor?._id ?? null,
      action: 'unauthorized_access',
      description: `Registration attempted with privileged role "${requestedRole}" without admin rights`,
      status: 'warning',
    });
    throw new ApiError(403, 'Only administrators can create accounts with this role', null, 'FORBIDDEN');
  }

  const { fullName, email, password } = data;
  const studentId = data.studentId || undefined;
  const emailVerificationRequired = requiresEmailVerification(env.nodeEnv);

  if (await User.exists({ email })) {
    throw new ApiError(409, 'An account with this email already exists', null, 'EMAIL_TAKEN');
  }
  if (studentId && (await User.exists({ studentId }))) {
    throw new ApiError(409, 'An account with this student ID already exists', null, 'STUDENT_ID_TAKEN');
  }

  // Only whitelisted fields are passed in: isActive / isEmailVerified can never be mass-assigned.
  const user = await User.create({
    fullName,
    studentId,
    email,
    password,
    role: requestedRole,
    isEmailVerified: !emailVerificationRequired,
  });

  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'user_registered',
    description: actor
      ? `Account created with role "${user.role}" by admin ${actor._id}`
      : 'Account registered',
  });

  let emailSent = false;
  if (emailVerificationRequired) {
    emailSent = true;
    try {
      await issueEmailOtp(user);
    } catch (error) {
      emailSent = false;
      console.error('Failed to send verification email:', error.message);
    }
  }

  return { user, emailSent, emailVerificationRequired };
};

// ------------------------------------------------------------ verify email
export const verifyEmail = async ({ email, otp }, req) => {
  const invalid = () => new ApiError(400, 'Invalid or expired verification code', null, 'INVALID_OTP');

  const user = await User.findOne({ email });
  if (!user || user.isEmailVerified) throw invalid();

  const now = new Date();

  // Reserve one attempt atomically BEFORE comparing, so parallel guesses cannot exceed the limit.
  const record = await VerificationToken.findOneAndUpdate(
    {
      userId: user._id,
      purpose: EMAIL_PURPOSE,
      expiresAt: { $gt: now },
      attempts: { $lt: env.otp.maxAttempts },
    },
    { $inc: { attempts: 1 } },
    { new: true }
  );

  if (!record) {
    const stillValid = await VerificationToken.exists({
      userId: user._id,
      purpose: EMAIL_PURPOSE,
      expiresAt: { $gt: now },
    });
    if (stillValid) {
      await logSecurityEvent({
        req,
        userId: user._id,
        action: 'email_verification_failed',
        description: 'Verification attempts exceeded',
        status: 'warning',
      });
      throw new ApiError(
        429,
        'Too many incorrect attempts. Please request a new code.',
        null,
        'OTP_ATTEMPTS_EXCEEDED'
      );
    }
    throw invalid();
  }

  if (!safeEqual(record.tokenHash, hashOtp(user._id, otp))) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'email_verification_failed',
      description: `Incorrect verification code (attempt ${record.attempts} of ${env.otp.maxAttempts})`,
      status: 'failure',
    });
    throw invalid();
  }

  // Single use: whoever deletes the record first wins; a replay finds nothing.
  const consumed = await VerificationToken.findOneAndDelete({ _id: record._id });
  if (!consumed) throw invalid();

  user.isEmailVerified = true;
  await User.updateOne({ _id: user._id }, { $set: { isEmailVerified: true } });

  await logSecurityEvent({ req, userId: user._id, action: 'email_verified', description: 'Email verified' });
  return user;
};

// -------------------------------------------------------------- resend OTP
// Always resolves silently so the endpoint cannot be used to discover registered emails.
export const resendOtp = async ({ email }, req) => {
  const user = await User.findOne({ email });
  if (!user || user.isEmailVerified || !user.isActive) return;

  const existing = await VerificationToken.findOne({ userId: user._id, purpose: EMAIL_PURPOSE });
  if (isWithinCooldown(existing)) return;

  try {
    await issueEmailOtp(user);
    await logSecurityEvent({ req, userId: user._id, action: 'otp_resent', description: 'Verification code re-sent' });
  } catch (error) {
    console.error('Failed to resend verification email:', error.message);
  }
};

// ------------------------------------------------------------------- login
export const loginUser = async ({ email, password }, req) => {
  const user = await User.findOne({ email }).select('+password');

  const passwordMatches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  if (!user || !passwordMatches) {
    await logSecurityEvent({
      req,
      userId: user?._id ?? null,
      action: 'login_failed',
      description: user ? 'Incorrect password' : 'Login attempt for an unknown account',
      status: 'failure',
    });
    throw new ApiError(401, 'Invalid email or password', null, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'login_failed',
      description: 'Login attempt on a deactivated account',
      status: 'failure',
    });
    throw new ApiError(403, 'This account has been deactivated. Please contact an administrator.', null, 'ACCOUNT_DISABLED');
  }

  if (!user.isEmailVerified) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'login_failed',
      description: 'Login attempt before email verification',
      status: 'failure',
    });
    throw new ApiError(403, 'Please verify your email address before logging in', null, 'EMAIL_NOT_VERIFIED');
  }

  const { token, expiresAt } = signAccessToken(user._id);

  await logSecurityEvent({ req, userId: user._id, action: 'login_success', description: 'User logged in' });

  return { user, token, expiresAt };
};

export const updateProfile = async ({ fullName }, actor, req) => {
  const user = await User.findById(actor._id);
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Your session is no longer valid', null, 'TOKEN_INVALID');
  }

  user.fullName = fullName;
  await user.save();
  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'profile_updated',
    description: 'User updated their display name',
  });
  return user;
};

export const changePassword = async ({ currentPassword, password }, actor, req) => {
  const user = await User.findById(actor._id).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Your session is no longer valid', null, 'TOKEN_INVALID');
  }

  if (!(await user.comparePassword(currentPassword))) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'password_change_failed',
      description: 'Password change rejected because the current password was incorrect',
      status: 'failure',
    });
    throw new ApiError(400, 'Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
  }

  user.password = password;
  await user.save();
  await RevokedToken.updateOne(
    { jti: req.auth.jti },
    { $setOnInsert: { expiresAt: req.auth.expiresAt } },
    { upsert: true }
  );
  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'password_changed',
    description: 'User changed their password; existing sessions were invalidated',
  });
};

// ------------------------------------------------------------------ logout
export const logoutSession = async (user, auth, req) => {
  await RevokedToken.updateOne(
    { jti: auth.jti },
    { $setOnInsert: { expiresAt: auth.expiresAt } },
    { upsert: true }
  );
  await logSecurityEvent({ req, userId: user._id, action: 'logout', description: 'User logged out' });
};

// --------------------------------------------------------- forgot password
// Always resolves silently (same response whether or not the email exists).
export const forgotPassword = async ({ email }, req) => {
  const user = await User.findOne({ email });
  if (!user || !user.isActive) return;

  const existing = await VerificationToken.findOne({ userId: user._id, purpose: RESET_PURPOSE });
  if (isWithinCooldown(existing)) return;

  const token = generateResetToken();
  await VerificationToken.findOneAndUpdate(
    { userId: user._id, purpose: RESET_PURPOSE },
    {
      $set: {
        tokenHash: hashResetToken(token),
        expiresAt: minutesFromNow(env.passwordReset.expiresMinutes),
        attempts: 0,
        lastSentAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const resetUrl = `${env.clientUrls[0]}${env.passwordReset.path}?token=${token}`;

  try {
    await sendPasswordResetEmail(user, resetUrl);
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'password_reset_requested',
      description: 'Password reset email sent',
    });
  } catch (error) {
    await VerificationToken.deleteOne({ userId: user._id, purpose: RESET_PURPOSE });
    console.error('Failed to send password reset email:', error.message);
  }
};

// ---------------------------------------------------------- reset password
export const resetPassword = async ({ token, password }, req) => {
  const invalid = () => new ApiError(400, 'Invalid or expired reset token', null, 'INVALID_RESET_TOKEN');

  // Atomic find-and-delete makes the token strictly single-use.
  const record = await VerificationToken.findOneAndDelete({
    purpose: RESET_PURPOSE,
    tokenHash: hashResetToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!record) throw invalid();

  const user = await User.findById(record.userId).select('+password');
  if (!user || !user.isActive) throw invalid();

  user.password = password;
  await user.save(); // hashes the password and sets passwordChangedAt (invalidates old JWTs)

  await VerificationToken.deleteMany({ userId: user._id, purpose: RESET_PURPOSE });

  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'password_reset_completed',
    description: 'Password reset completed',
  });
};
