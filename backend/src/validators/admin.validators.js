import { body, param, query } from 'express-validator';
import { USER_ROLES } from '../models/User.js';
import { SECURITY_ACTIONS, SECURITY_ACTION_GROUPS, SECURITY_LOG_STATUSES } from '../models/SecurityLog.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const USER_SORT_VALUES = ['fullName', 'email', 'createdAt', 'role'].flatMap((field) => [field, `-${field}`]);
const CATEGORIES = Object.keys(SECURITY_ACTION_GROUPS);

const splitList = (value) =>
  String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const toBool = (value) => value === 'true';

const page = () => query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('page must be a positive whole number').toInt();
const limit = (max) =>
  query('limit').optional().isInt({ min: 1, max }).withMessage(`limit must be between 1 and ${max}`).toInt();

const optionalDate = (name) =>
  query(name)
    .optional({ values: 'falsy' })
    .isString().withMessage(`${name} must be text`).bail()
    .trim()
    .matches(DATE_REGEX).withMessage(`${name} must be in YYYY-MM-DD format`).bail()
    .isISO8601({ strict: true }).withMessage(`${name} is not a valid calendar date`);

const dateRangeCheck = (chain) =>
  chain.custom((value, { req }) => {
    if (req.query.dateFrom && value < req.query.dateFrom) throw new Error('dateTo cannot be before dateFrom');
    return true;
  });

const optionalMongoId = (name) =>
  query(name).optional({ values: 'falsy' }).isString().bail().isMongoId().withMessage(`${name} is not a valid ID`);

const optionalBoolean = (name) =>
  query(name)
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(['true', 'false']).withMessage(`${name} must be true or false`)
    .customSanitizer(toBool);

const reasonField = (max) =>
  body('reason')
    .optional({ values: 'falsy' })
    .isString().withMessage('reason must be text').bail()
    .trim()
    .isLength({ max }).withMessage(`reason cannot exceed ${max} characters`);

export const userIdParam = [param('id').isMongoId().withMessage('Invalid user ID')];

// ---- dashboard ----
export const dashboardValidator = [
  query('days').optional({ values: 'falsy' }).isInt({ min: 1, max: 365 }).withMessage('days must be between 1 and 365').toInt(),
];

// ---- users ----
export const listUsersValidator = [
  page(),
  limit(100),
  query('search')
    .optional({ values: 'falsy' })
    .isString().withMessage('search must be text').bail()
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage('search must be 1-100 characters'),
  query('role')
    .optional({ values: 'falsy' })
    .isString().bail()
    .customSanitizer(splitList)
    .custom((list) => list.length > 0 && list.every((item) => USER_ROLES.includes(item)))
    .withMessage(`role must be one or more of: ${USER_ROLES.join(', ')}`),
  optionalBoolean('isActive'),
  optionalBoolean('isEmailVerified'),
  query('sort').optional({ values: 'falsy' }).isString().bail().isIn(USER_SORT_VALUES).withMessage(`sort must be one of: ${USER_SORT_VALUES.join(', ')}`),
];

export const userStatusValidator = [
  body('isActive')
    .exists().withMessage('isActive is required').bail()
    .custom((value) => typeof value === 'boolean').withMessage('isActive must be true or false (a JSON boolean)'),
  reasonField(200),
];

export const userRoleValidator = [
  body('role')
    .exists().withMessage('role is required').bail()
    .isString().bail()
    .isIn(USER_ROLES).withMessage(`role must be one of: ${USER_ROLES.join(', ')}`),
  reasonField(200),
];

// ---- security logs ----
export const securityLogsValidator = [
  page(),
  limit(100),
  query('category')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(CATEGORIES).withMessage(`category must be one of: ${CATEGORIES.join(', ')}`),
  query('action')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(SECURITY_ACTIONS).withMessage('action is not a known security action'),
  query('status')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(SECURITY_LOG_STATUSES).withMessage(`status must be one of: ${SECURITY_LOG_STATUSES.join(', ')}`),
  optionalMongoId('userId'),
  query('ipAddress')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(/^[0-9a-fA-F:.]{3,64}$/).withMessage('ipAddress must be a valid IPv4 or IPv6 address'),
  optionalDate('dateFrom'),
  dateRangeCheck(optionalDate('dateTo')),
  query('order').optional({ values: 'falsy' }).isString().bail().isIn(['asc', 'desc']).withMessage('order must be asc or desc'),
];

// ---- analytics ----
export const roomAnalyticsValidator = [
  optionalDate('dateFrom'),
  dateRangeCheck(optionalDate('dateTo')),
  query('top').optional({ values: 'falsy' }).isInt({ min: 1, max: 20 }).withMessage('top must be between 1 and 20').toInt(),
  page(),
  limit(100),
];

// ---- room maintenance ----
export const affectedBookingsValidator = [optionalDate('until'), page(), limit(100)];

export const maintenanceValidator = [
  body('status')
    .exists().withMessage('status is required').bail()
    .isString().bail()
    .isIn(['maintenance', 'available']).withMessage('status must be "maintenance" or "available"'),

  body('bookingAction')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(['cancel', 'keep']).withMessage('bookingAction must be "cancel" or "keep"').bail()
    .custom((value, { req }) => {
      if (req.body.status !== 'maintenance') throw new Error('bookingAction only applies when status is "maintenance"');
      return true;
    }),

  body('until')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(DATE_REGEX).withMessage('until must be in YYYY-MM-DD format').bail()
    .isISO8601({ strict: true }).withMessage('until is not a valid calendar date').bail()
    .custom((value, { req }) => {
      if (req.body.status !== 'maintenance') throw new Error('until only applies when status is "maintenance"');
      return true;
    }),

  reasonField(300),
];

// ---- room QR codes ----
export const roomQrParam = [param('roomId').isMongoId().withMessage('Invalid room ID')];

export const roomQrStatusValidator = [
  body('active')
    .exists().withMessage('active is required').bail()
    .custom((value) => typeof value === 'boolean').withMessage('active must be true or false (a JSON boolean)'),
  reasonField(200),
];
