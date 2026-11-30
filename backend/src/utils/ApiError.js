class ApiError extends Error {
  /**
   * @param {number} statusCode  HTTP status code
   * @param {string} message     Safe, user-facing message
   * @param {Array|null} details Optional field-level details
   * @param {string|null} errorCode Optional machine-readable code (e.g. EMAIL_NOT_VERIFIED)
   */
  constructor(statusCode, message, details = null, errorCode = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
    this.errorCode = errorCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export default ApiError;
