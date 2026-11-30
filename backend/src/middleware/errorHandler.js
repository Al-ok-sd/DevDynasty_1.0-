import env from '../config/env.js';

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let details = err.details || null;

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON in request body';
  }

  // Mongoose: invalid ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for field "${err.path}"`;
  }

  // Mongoose: schema validation failure
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // MongoDB: duplicate key
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyValue || {}).join(', ');
    message = fields ? `Duplicate value for: ${fields}` : 'Duplicate value';
  }

  // Internals (stack traces, driver messages) are exposed ONLY in explicit development mode,
  // so a forgotten NODE_ENV can never leak them.
  const exposeDetails = env.nodeEnv === 'development';
  if (statusCode === 500 && !exposeDetails && !err.isOperational) {
    message = 'Internal Server Error';
  }

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.errorCode && { code: err.errorCode }),
    ...(details && { errors: details }),
    ...(exposeDetails && { stack: err.stack }),
  });
};

export default errorHandler;
