import { validationResult } from 'express-validator';
import ApiError from '../utils/ApiError.js';

// Turns express-validator results into a 400 response. Submitted values are never echoed back.
const validate = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array({ onlyFirstError: true }).map((error) => ({
    field: error.path,
    message: error.msg,
  }));
  return next(new ApiError(400, 'Validation failed', errors, 'VALIDATION_ERROR'));
};

export default validate;
