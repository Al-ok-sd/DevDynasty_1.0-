import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { toUserResponse } from '../utils/userSerializer.js';
import { setAuthCookie, clearAuthCookie } from '../services/token.service.js';
import * as authService from '../services/auth.service.js';

// matchedData() returns ONLY fields that passed validation, so unexpected body
// fields (isActive, isEmailVerified, ...) can never reach the database.
const bodyData = (req) => matchedData(req, { locations: ['body'] });

export const register = asyncHandler(async (req, res) => {
  const { user, emailSent, emailVerificationRequired } = await authService.registerUser(bodyData(req), req.user, req);

  res.status(201).json({
    success: true,
    message: !emailVerificationRequired
      ? 'Account created. Email verification is disabled in development; you can sign in.'
      : emailSent
        ? 'Account created. A verification code has been sent to your email.'
        : 'Account created, but the verification email could not be sent. Please request a new code.',
    data: { user: toUserResponse(user), emailSent, emailVerificationRequired },
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await authService.verifyEmail(bodyData(req), req);

  res.status(200).json({
    success: true,
    message: 'Email verified successfully. You can now log in.',
    data: { user: toUserResponse(user) },
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  await authService.resendOtp(bodyData(req), req);

  // Same answer whether or not the account exists.
  res.status(200).json({
    success: true,
    message: 'If the account exists and is not yet verified, a new code has been sent.',
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token, expiresAt } = await authService.loginUser(bodyData(req), req);

  setAuthCookie(res, token, expiresAt);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: { user: toUserResponse(user), token, expiresAt },
  });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.auth) await authService.logoutSession(req.user, req.auth, req);
  clearAuthCookie(res);

  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: toUserResponse(req.user) } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(bodyData(req), req.user, req);
  res.status(200).json({ success: true, message: 'Profile updated', data: { user: toUserResponse(user) } });
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(bodyData(req), req.user, req);
  clearAuthCookie(res);
  res.status(200).json({ success: true, message: 'Password changed. Please sign in again.' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(bodyData(req), req);

  res.status(200).json({
    success: true,
    message: 'If an account exists for this email, a password reset link has been sent.',
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(bodyData(req), req);

  res.status(200).json({
    success: true,
    message: 'Password reset successful. Please log in with your new password.',
  });
});
