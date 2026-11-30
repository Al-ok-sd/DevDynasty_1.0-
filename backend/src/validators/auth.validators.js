import { body } from 'express-validator';
import env from '../config/env.js';
import { USER_ROLES } from '../models/User.js';

// Very common passwords that still satisfy "letters + a number". Not a substitute for a breach-list check.
const COMMON_PASSWORDS = new Set([
  'password1', 'password12', 'password123', 'passw0rd', 'qwerty123', 'qwerty12', 'abc12345', 'abcd1234',
  'welcome1', 'welcome123', 'admin123', 'admin1234', 'letmein1', 'iloveyou1', 'iloveyou123', 'football1',
  'monkey123', 'dragon123', 'master123', 'sunshine1', 'princess1', 'bangladesh1', 'dhaka1234',
]);

const STUDENT_ID_REGEX = /^[A-Z0-9-]{4,20}$/;
const NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u;

// Every field is checked with isString() first so objects such as {"$gt": ""} (NoSQL
// injection attempts) are rejected before reaching a database query.
const emailField = () =>
  body('email')
    .isString().withMessage('Email is required').bail()
    .trim()
    .toLowerCase()
    .isLength({ max: 254 }).withMessage('Email is too long').bail()
    .isEmail().withMessage('Please provide a valid email address');

const universityDomainRule = (chain) =>
  chain.custom((value) => {
    if (!env.enforceUniversityEmail) return true;
    const domain = value.split('@').pop();
    if (!env.universityEmailDomains.includes(domain)) {
      throw new Error(`Please use your university email address (${env.universityEmailDomains.map((d) => `@${d}`).join(', ')})`);
    }
    return true;
  });

const newPasswordField = (field = 'password') =>
  body(field)
    .isString().withMessage('Password is required').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be between 8 and 72 characters').bail()
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Password is too long').bail()
    .matches(/[A-Za-z]/).withMessage('Password must contain at least one letter').bail()
    .matches(/\d/).withMessage('Password must contain at least one number').bail()
    .custom((value) => !COMMON_PASSWORDS.has(value.toLowerCase())).withMessage('This password is too common. Please choose another one');

export const registerValidator = [
  body('fullName')
    .isString().withMessage('Full name is required').bail()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Full name must be between 2 and 100 characters').bail()
    .matches(NAME_REGEX).withMessage('Full name contains invalid characters'),

  body('studentId').custom((value, { req }) => {
    const role = req.body.role ?? 'student';
    const missing = value === undefined || value === null || String(value).trim() === '';
    if (role === 'student' && missing) throw new Error('Student ID is required for students');
    return true;
  }),
  body('studentId')
    .optional({ values: 'falsy' })
    .isString().withMessage('Student ID must be a string').bail()
    .trim()
    .toUpperCase()
    .matches(STUDENT_ID_REGEX).withMessage('Student ID may contain letters, numbers and hyphens (4-20 characters)'),

  universityDomainRule(emailField()),
  newPasswordField('password'),

  body('role')
    .optional()
    .isString().withMessage('Role must be a string').bail()
    .isIn(USER_ROLES).withMessage(`Role must be one of: ${USER_ROLES.join(', ')}`),
];

export const verifyEmailValidator = [
  emailField(),
  body('otp')
    .isString().withMessage('OTP is required').bail()
    .trim()
    .matches(/^\d{6}$/).withMessage('OTP must be a 6-digit code'),
];

export const resendOtpValidator = [emailField()];

export const loginValidator = [
  emailField(),
  body('password')
    .isString().withMessage('Password is required').bail()
    .isLength({ min: 1, max: 128 }).withMessage('Password is required'),
];

export const profileValidator = [
  body('fullName')
    .isString().withMessage('Full name is required').bail()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Full name must be between 2 and 100 characters').bail()
    .matches(NAME_REGEX).withMessage('Full name contains invalid characters'),
];

export const changePasswordValidator = [
  body('currentPassword')
    .isString().withMessage('Current password is required').bail()
    .isLength({ min: 1, max: 128 }).withMessage('Current password is required'),
  newPasswordField('password'),
];

export const forgotPasswordValidator = [emailField()];

export const resetPasswordValidator = [
  body('token')
    .isString().withMessage('Reset token is required').bail()
    .trim()
    .matches(/^[a-f0-9]{64}$/).withMessage('Reset token is invalid'),
  newPasswordField('password'),
];
