import { body, param, query } from 'express-validator';
import { BOOKING_STATUSES } from '../models/Booking.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const splitList = (value) =>
  String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const dateRule = (chain, label) =>
  chain
    .isString().withMessage(`${label} must be text`).bail()
    .trim()
    .matches(DATE_REGEX).withMessage(`${label} must be in YYYY-MM-DD format`).bail()
    .isISO8601({ strict: true }).withMessage(`${label} is not a valid calendar date`);

export const bookingIdParam = [param('id').isMongoId().withMessage('Invalid booking ID')];

// ---- POST /api/bookings ----
export const createBookingValidator = [
  body('roomId')
    .exists().withMessage('roomId is required').bail()
    .isString().bail()
    .isMongoId().withMessage('roomId is not a valid room ID'),

  dateRule(body('date').exists().withMessage('date is required').bail(), 'date'),

  body('startTime')
    .exists().withMessage('startTime is required').bail()
    .isString().bail()
    .trim()
    .matches(TIME_REGEX).withMessage('startTime must be in HH:mm (24-hour) format'),

  body('endTime')
    .exists().withMessage('endTime is required').bail()
    .isString().bail()
    .trim()
    .matches(TIME_REGEX).withMessage('endTime must be in HH:mm (24-hour) format').bail()
    .custom((value, { req }) => {
      const start = String(req.body.startTime ?? '').trim();
      if (TIME_REGEX.test(start) && value <= start) throw new Error('endTime must be later than startTime');
      return true;
    }),

  body('purpose')
    .exists().withMessage('purpose is required').bail()
    .isString().withMessage('purpose must be text').bail()
    .trim()
    .isLength({ min: 3, max: 500 }).withMessage('purpose must be between 3 and 500 characters'),

  body('participants')
    .exists().withMessage('participants is required').bail()
    .isInt({ min: 1, max: 1000 }).withMessage('participants must be a whole number between 1 and 1000')
    .toInt(),
];

// ---- list filters ----
const listFilters = () => [
  query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('page must be a positive whole number').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be between 1 and 50').toInt(),

  query('status')
    .optional({ values: 'falsy' })
    .isString().withMessage('status must be text').bail()
    .customSanitizer(splitList)
    .custom((list) => list.length > 0 && list.every((item) => BOOKING_STATUSES.includes(item)))
    .withMessage(`status must be one or more of: ${BOOKING_STATUSES.join(', ')}`),

  dateRule(query('date').optional({ values: 'falsy' }), 'date'),
  dateRule(query('dateFrom').optional({ values: 'falsy' }), 'dateFrom'),
  dateRule(query('dateTo').optional({ values: 'falsy' }), 'dateTo')
    .custom((value, { req }) => {
      if (req.query.dateFrom && value < req.query.dateFrom) throw new Error('dateTo cannot be before dateFrom');
      return true;
    }),

  query('roomId').optional({ values: 'falsy' }).isString().bail().isMongoId().withMessage('roomId is not a valid room ID'),

  query('order').optional({ values: 'falsy' }).isString().bail().isIn(['asc', 'desc']).withMessage('order must be asc or desc'),
];

export const myBookingsValidator = listFilters();

export const adminListValidator = [
  ...listFilters(),
  query('userId').optional({ values: 'falsy' }).isString().bail().isMongoId().withMessage('userId is not a valid user ID'),
  query('search')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(/^[A-Za-z0-9-]{1,40}$/).withMessage('search must be a booking ID (letters, numbers, hyphens)'),
];

// ---- optional reason for cancel / reject ----
export const reasonValidator = [
  body('reason')
    .optional({ values: 'falsy' })
    .isString().withMessage('reason must be text').bail()
    .trim()
    .isLength({ max: 300 }).withMessage('reason cannot exceed 300 characters'),
];
