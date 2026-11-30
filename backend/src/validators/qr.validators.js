import { body, query } from 'express-validator';
import { CHECKIN_RESULTS } from '../models/CheckInLog.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalDate = (name) =>
  query(name)
    .optional({ values: 'falsy' })
    .isString().withMessage(`${name} must be text`).bail()
    .trim()
    .matches(DATE_REGEX).withMessage(`${name} must be in YYYY-MM-DD format`).bail()
    .isISO8601({ strict: true }).withMessage(`${name} is not a valid calendar date`);

const optionalMongoId = (name) =>
  query(name).optional({ values: 'falsy' }).isString().bail().isMongoId().withMessage(`${name} is not a valid ID`);

const roomTokenBody = () =>
  body('roomToken')
    .exists().withMessage('roomToken is required').bail()
    .isString().withMessage('roomToken must be text').bail()
    .trim()
    .isLength({ min: 1, max: 200 }).withMessage('roomToken must be between 1 and 200 characters');

// Anything that is merely a string is accepted here ON PURPOSE: a wrong or forged token must reach the
// service so the attempt is rejected with INVALID_QR and recorded in the security log.
export const identifyRoomValidator = [roomTokenBody()];

export const eligibleBookingValidator = [
  query('roomToken')
    .exists().withMessage('roomToken is required').bail()
    .isString().withMessage('roomToken must be text').bail()
    .trim()
    .isLength({ min: 1, max: 200 }).withMessage('roomToken must be between 1 and 200 characters'),
];

export const checkInValidator = [
  roomTokenBody(),
  body('bookingId')
    .exists().withMessage('bookingId is required').bail()
    .isString().withMessage('bookingId must be text').bail()
    .trim()
    .matches(/^(BK-[A-Za-z0-9-]{3,40}|[a-fA-F0-9]{24})$/).withMessage('bookingId must be a booking ID such as BK-XXXX or a database ID'),
];

export const checkInHistoryValidator = [
  query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('page must be a positive whole number').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100').toInt(),
  query('result')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(CHECKIN_RESULTS).withMessage(`result must be one of: ${CHECKIN_RESULTS.join(', ')}`),
  query('reason')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(/^[A-Z_]{1,60}$/).withMessage('reason must be an upper-case reason code, e.g. TOKEN_EXPIRED'),
  optionalMongoId('bookingId'),
  optionalMongoId('roomId'),
  optionalMongoId('userId'),
  optionalMongoId('verifiedBy'),
  optionalDate('dateFrom'),
  optionalDate('dateTo').custom((value, { req }) => {
    if (req.query.dateFrom && value < req.query.dateFrom) throw new Error('dateTo cannot be before dateFrom');
    return true;
  }),
  query('order').optional({ values: 'falsy' }).isString().bail().isIn(['asc', 'desc']).withMessage('order must be asc or desc'),
];
