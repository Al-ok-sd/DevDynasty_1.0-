import SecurityLog from '../models/SecurityLog.js';

// Writes an audit record. Logging must never break the request, so errors are swallowed.
export const logSecurityEvent = async ({
  req = null,
  userId = null,
  action,
  description,
  status = 'success',
}) => {
  try {
    await SecurityLog.create({
      userId,
      action,
      description: String(description).slice(0, 500),
      status,
      ipAddress: req?.ip ?? null,
      userAgent: req?.get?.('user-agent')?.slice(0, 500) ?? null,
    });
  } catch (error) {
    console.error('Failed to write security log:', error.message);
  }
};
