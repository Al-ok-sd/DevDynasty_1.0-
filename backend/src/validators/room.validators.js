import { body, param, query } from 'express-validator';
import { ROOM_TYPES, ROOM_STATUSES } from '../models/Room.js';

const ROOM_CODE_REGEX = /^[A-Z0-9-]{2,20}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const SORT_FIELDS = ['name', 'roomId', 'building', 'floor', 'capacity', 'createdAt'];
const SORT_VALUES = SORT_FIELDS.flatMap((field) => [field, `-${field}`]);

const splitList = (value) =>
  String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

// ---- :id parameter ----
export const roomIdParam = [param('id').isMongoId().withMessage('Invalid room ID')];

// ---- GET /api/rooms ----
// Every filter is checked with isString() first, so objects like ?building[$ne]=x are rejected.
export const listRoomsValidator = [
  query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('page must be a positive whole number').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be between 1 and 50').toInt(),

  query('search')
    .optional({ values: 'falsy' })
    .isString().withMessage('search must be text').bail()
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage('search must be 1-100 characters'),

  query('building')
    .optional({ values: 'falsy' })
    .isString().withMessage('building must be text').bail()
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage('building must be 1-100 characters'),

  query('capacity')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 1000 }).withMessage('capacity must be a whole number between 1 and 1000').toInt(),
  query('maxCapacity')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 1000 }).withMessage('maxCapacity must be a whole number between 1 and 1000').bail()
    .toInt()
    .custom((value, { req }) => {
      const min = Number(req.query.capacity);
      if (Number.isFinite(min) && value < min) throw new Error('maxCapacity cannot be less than capacity');
      return true;
    }),

  query('roomType')
    .optional({ values: 'falsy' })
    .isString().withMessage('roomType must be text').bail()
    .customSanitizer(splitList)
    .custom((list) => list.length > 0 && list.every((item) => ROOM_TYPES.includes(item)))
    .withMessage(`roomType must be one or more of: ${ROOM_TYPES.join(', ')}`),

  query('status')
    .optional({ values: 'falsy' })
    .isString().withMessage('status must be text').bail()
    .customSanitizer(splitList)
    .custom((list) => list.length > 0 && list.every((item) => ROOM_STATUSES.includes(item)))
    .withMessage(`status must be one or more of: ${ROOM_STATUSES.join(', ')}`),

  query('facilities')
    .optional({ values: 'falsy' })
    .isString().withMessage('facilities must be a comma-separated list').bail()
    .customSanitizer((value) => splitList(value).map((item) => item.toLowerCase()))
    .custom((list) => list.length > 0 && list.length <= 10 && list.every((item) => item.length <= 50))
    .withMessage('facilities must contain 1-10 items of up to 50 characters'),

  query('sort')
    .optional({ values: 'falsy' })
    .isString().bail()
    .isIn(SORT_VALUES).withMessage(`sort must be one of: ${SORT_VALUES.join(', ')}`),
];

// ---- POST / PUT body ----
const roomBodyRules = (required) => {
  // `required` = true for create; false for update (every field optional).
  const field = (name, label) => {
    const chain = body(name);
    return required
      ? chain.exists().withMessage(`${label} is required`).bail()
      : chain.optional();
  };

  return [
    field('name', 'Room name')
      .isString().withMessage('Room name must be text').bail()
      .trim()
      .isLength({ min: 2, max: 100 }).withMessage('Room name must be between 2 and 100 characters'),

    field('roomId', 'Room ID')
      .isString().withMessage('Room ID must be text').bail()
      .trim()
      .toUpperCase()
      .matches(ROOM_CODE_REGEX).withMessage('Room ID may contain letters, numbers and hyphens (2-20 characters)'),

    body('number').optional()
      .isString().withMessage('Room number must be text').bail()
      .trim()
      .isLength({ max: 10 }).withMessage('Room number cannot exceed 10 characters'),

    field('building', 'Building')
      .isString().withMessage('Building must be text').bail()
      .trim()
      .isLength({ min: 1, max: 100 }).withMessage('Building must be between 1 and 100 characters'),

    field('floor', 'Floor')
      .isInt({ min: 0, max: 100 }).withMessage('Floor must be a whole number between 0 and 100').toInt(),

    field('capacity', 'Capacity')
      .isInt({ min: 1, max: 1000 }).withMessage('Capacity must be a whole number between 1 and 1000').toInt(),

    body('area').optional()
      .isFloat({ min: 0, max: 2000 }).withMessage('Area must be between 0 and 2000 square metres').toFloat(),

    body('requiresApproval').optional()
      .isBoolean().withMessage('requiresApproval must be a boolean').toBoolean(),

    field('roomType', 'Room type')
      .isString().bail()
      .isIn(ROOM_TYPES).withMessage(`Room type must be one of: ${ROOM_TYPES.join(', ')}`),

    body('facilities').optional()
      .isArray({ max: 30 }).withMessage('Facilities must be a list of up to 30 items'),
    body('facilities.*')
      .isString().withMessage('Each facility must be text').bail()
      .trim()
      .isLength({ min: 1, max: 50 }).withMessage('Each facility must be 1-50 characters'),

    body('description').optional()
      .isString().withMessage('Description must be text').bail()
      .trim()
      .isLength({ max: 1000 }).withMessage('Description cannot exceed 1000 characters'),

    // http(s) URL, or null / "" to clear the image.
    body('image').optional().custom((value) => {
      if (value === null || value === '') return true;
      if (typeof value !== 'string' || value.length > 500) throw new Error('Image must be a URL of up to 500 characters');
      let url;
      try {
        url = new URL(value.trim());
      } catch {
        throw new Error('Image must be a valid http(s) URL');
      }
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Image must be a valid http(s) URL');
      return true;
    }),

    body('status').optional()
      .isString().bail()
      .isIn(ROOM_STATUSES).withMessage(`Status must be one of: ${ROOM_STATUSES.join(', ')}`),
  ];
};

export const createRoomValidator = roomBodyRules(true);
export const updateRoomValidator = roomBodyRules(false);

// ---- GET /api/rooms/:id/availability ----
export const availabilityValidator = [
  query('date')
    .exists().withMessage('date is required').bail()
    .isString().withMessage('date must be text').bail()
    .trim()
    .matches(DATE_REGEX).withMessage('date must be in YYYY-MM-DD format').bail()
    .isISO8601({ strict: true }).withMessage('date is not a valid calendar date'),

  query('startTime')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(TIME_REGEX).withMessage('startTime must be in HH:mm (24-hour) format'),

  query('endTime')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .matches(TIME_REGEX).withMessage('endTime must be in HH:mm (24-hour) format')
    .bail()
    .custom((value, { req }) => {
      const start = req.query.startTime;
      if (!start) throw new Error('startTime is required when endTime is provided');
      if (value <= String(start).trim()) throw new Error('endTime must be later than startTime');
      return true;
    }),

  query('startTime').custom((value, { req }) => {
    if (value && !req.query.endTime) throw new Error('endTime is required when startTime is provided');
    return true;
  }),
];
