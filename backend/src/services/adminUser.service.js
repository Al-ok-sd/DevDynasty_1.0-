import User, { USER_ROLES } from '../models/User.js';
import Booking, { BOOKING_STATUSES, ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { buildPagination } from '../utils/pagination.js';
import { withAdminGuard } from '../utils/adminGuard.js';
import { getLocalToday } from '../utils/dateTime.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const notFound = () => new ApiError(404, 'User not found', null, 'USER_NOT_FOUND');

// ------------------------------------------------------------------- list
export const listUsers = async (q) => {
  const page = q.page ?? 1;
  const limit = q.limit ?? 20;

  const filter = {};
  if (q.search) {
    const pattern = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ fullName: pattern }, { email: pattern }, { studentId: pattern }];
  }
  if (q.role?.length) filter.role = { $in: q.role };
  if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.isEmailVerified !== undefined) filter.isEmailVerified = q.isEmailVerified;

  let sort = { createdAt: -1, _id: -1 };
  if (q.sort) {
    sort = { [q.sort.replace(/^-/, '')]: q.sort.startsWith('-') ? -1 : 1, _id: 1 };
  }

  // The password hash is never selected (select:false), and responses use a field whitelist.
  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return { users, pagination: buildPagination(page, limit, total) };
};

// ---------------------------------------------------------------- details
export const getUser = async (id) => {
  const user = await User.findById(id).lean();
  if (!user) throw notFound();

  const rows = await Booking.aggregate([
    { $match: { userId: user._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(BOOKING_STATUSES.map((status) => [status, 0]));
  for (const row of rows) byStatus[row._id] = row.count;

  return { user, bookingSummary: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), byStatus } };
};

// ------------------------------------------------------ shared safety rules
// Must run INSIDE withAdminGuard so the count cannot change underneath us.
const assertNotLastActiveAdmin = async (target) => {
  const otherActiveAdmins = await User.countDocuments({
    role: 'admin',
    isActive: true,
    _id: { $ne: target._id },
  });
  if (otherActiveAdmins === 0) {
    throw new ApiError(
      409,
      'This is the last active administrator. Promote or activate another administrator first.',
      null,
      'LAST_ADMIN'
    );
  }
};

// Re-checks the caller from the database: their session may be older than their demotion.
const loadActiveAdmin = async (actor) => {
  const fresh = await User.findById(actor._id);
  if (!fresh || !fresh.isActive || fresh.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to perform this action', null, 'FORBIDDEN');
  }
  return fresh;
};

// ----------------------------------------------------------------- status
export const setUserStatus = async (id, { isActive, reason }, actor, req) =>
  withAdminGuard(async () => {
    await loadActiveAdmin(actor);

    const target = await User.findById(id);
    if (!target) throw notFound();

    if (sameId(target, actor)) {
      throw new ApiError(409, 'You cannot change the status of your own account', null, 'SELF_MODIFICATION');
    }
    if (target.isActive === isActive) {
      throw new ApiError(409, `The account is already ${isActive ? 'active' : 'inactive'}`, null, 'NO_CHANGE');
    }
    if (!isActive && target.role === 'admin') await assertNotLastActiveAdmin(target);

    // Conditional update: only applies if nobody changed the account in the meantime.
    const updated = await User.findOneAndUpdate(
      { _id: target._id, isActive: target.isActive },
      { $set: { isActive } },
      { new: true }
    );
    if (!updated) {
      throw new ApiError(409, 'The account was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
    }

    // Deactivation takes effect immediately: every request re-checks isActive. Their bookings stay as they are.
    const activeBookings = isActive
      ? 0
      : await Booking.countDocuments({
          userId: target._id,
          status: { $in: ACTIVE_BOOKING_STATUSES },
          date: { $gte: getLocalToday() },
        });

    await logSecurityEvent({
      req,
      userId: actor._id,
      action: 'user_status_changed',
      description: `User ${target._id} ${isActive ? 'activated' : 'deactivated'}${reason ? ` (${reason})` : ''}`,
    });

    return { user: updated, activeBookings };
  });

// ------------------------------------------------------------------- role
export const setUserRole = async (id, { role, reason }, actor, req) =>
  withAdminGuard(async () => {
    await loadActiveAdmin(actor);

    if (!USER_ROLES.includes(role)) throw new ApiError(400, 'Invalid role', null, 'INVALID_ROLE');

    const target = await User.findById(id);
    if (!target) throw notFound();

    if (sameId(target, actor)) {
      throw new ApiError(409, 'You cannot change the role of your own account', null, 'SELF_MODIFICATION');
    }
    if (target.role === role) {
      throw new ApiError(409, `The user already has the role "${role}"`, null, 'NO_CHANGE');
    }

    // Privilege-escalation rules
    if (role === 'admin' && (!target.isActive || !target.isEmailVerified)) {
      throw new ApiError(
        409,
        'Only active, email-verified accounts can be promoted to administrator',
        null,
        'TARGET_NOT_ELIGIBLE'
      );
    }
    if (role === 'student' && !target.studentId) {
      throw new ApiError(400, 'A student ID is required before assigning the student role', null, 'STUDENT_ID_REQUIRED');
    }
    if (target.role === 'admin' && target.isActive) await assertNotLastActiveAdmin(target);

    const previousRole = target.role;
    const updated = await User.findOneAndUpdate(
      { _id: target._id, role: previousRole },
      { $set: { role } },
      { new: true }
    );
    if (!updated) {
      throw new ApiError(409, 'The account was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
    }

    await logSecurityEvent({
      req,
      userId: actor._id,
      action: 'user_role_changed',
      description: `Role of user ${target._id} changed from ${previousRole} to ${role}${reason ? ` (${reason})` : ''}`,
      status: role === 'admin' ? 'warning' : 'success',
    });

    return { user: updated, previousRole };
  });
