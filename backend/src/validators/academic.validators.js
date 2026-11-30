import { body, param } from 'express-validator';

export const ACADEMIC_ACTIONS = Object.freeze([
  'createSemester',
  'updateSemester',
  'setSemesterStatus',
  'createSchedule',
  'updateSchedule',
  'setScheduleStatus',
  'cancelSchedule',
  'cancelOccurrenceByTeacher',
  'cancelOccurrenceByAdmin',
  'changeOccurrenceRoom',
  'rescheduleOccurrence',
  'assignSubstitute',
]);

export const academicActionValidator = [
  param('action').isIn(ACADEMIC_ACTIONS).withMessage('Unknown academic action'),
  body('args').exists().withMessage('args is required').bail().isObject({ strict: true }).withMessage('args must be an object'),
  body('revision').isInt({ min: 0 }).withMessage('revision must be a non-negative integer').toInt(),
];
