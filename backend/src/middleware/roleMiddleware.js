import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { USER_ROLES } from '../models/User.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

/**
 * Allows only the listed roles. Must run AFTER authenticate.
 * Example: router.get('/x', authenticate, authorizeRoles('admin', 'teacher'), handler)
 */
export const authorizeRoles = (...allowedRoles) => {
  const roles = allowedRoles.flat();

  // Catch typos (e.g. 'moderator') when the route is defined, not at request time.
  if (roles.length === 0 || roles.some((role) => !USER_ROLES.includes(role))) {
    throw new Error(`authorizeRoles: invalid role list [${roles.join(', ')}]`);
  }

  return asyncHandler(async (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', null, 'AUTH_REQUIRED'));
    }

    if (!roles.includes(req.user.role)) {
      await logSecurityEvent({
        req,
        userId: req.user._id,
        action: 'unauthorized_access',
        description: `Role "${req.user.role}" denied access to ${req.method} ${req.originalUrl}`,
        status: 'warning',
      });
      return next(
        new ApiError(403, 'You do not have permission to perform this action', null, 'FORBIDDEN')
      );
    }

    return next();
  });
};

export const requireAdmin = authorizeRoles('admin');
