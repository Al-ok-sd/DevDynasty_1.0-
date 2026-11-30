import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';
import validate from '../middleware/validate.js';
import {
  registerLimiter,
  loginIpLimiter,
  loginLimiter,
  verifyEmailLimiter,
  resendOtpLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
} from '../middleware/rateLimiter.js';
import {
  registerValidator,
  verifyEmailValidator,
  resendOtpValidator,
  loginValidator,
  profileValidator,
  changePasswordValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
} from '../validators/auth.validators.js';

const router = Router();

// optionalAuth lets a logged-in admin create accounts with other roles; anonymous callers are students only.
router.post('/register', registerLimiter, optionalAuth, registerValidator, validate, authController.register);
router.post('/verify-email', verifyEmailLimiter, verifyEmailValidator, validate, authController.verifyEmail);
router.post('/resend-otp', resendOtpLimiter, resendOtpValidator, validate, authController.resendOtp);
router.post('/login', loginIpLimiter, loginLimiter, loginValidator, validate, authController.login);
router.post('/logout', optionalAuth, authController.logout);
router.get('/me', authenticate, authController.getMe);
router.patch('/profile', authenticate, profileValidator, validate, authController.updateProfile);
router.patch('/change-password', authenticate, changePasswordValidator, validate, authController.changePassword);
router.post('/forgot-password', forgotPasswordLimiter, forgotPasswordValidator, validate, authController.forgotPassword);
router.post('/reset-password', resetPasswordLimiter, resetPasswordValidator, validate, authController.resetPassword);

export default router;
