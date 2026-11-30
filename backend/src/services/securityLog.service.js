import SecurityLog, { SECURITY_ACTION_GROUPS } from '../models/SecurityLog.js';
import { campusDayRange } from '../utils/dateTime.js';
import { buildPagination } from '../utils/pagination.js';

export const listSecurityLogs = async (q) => {
  const page = q.page ?? 1;
  const limit = q.limit ?? 25;
  const direction = q.order === 'asc' ? 1 : -1;

  const dateFilter = q.dateFrom || q.dateTo ? { createdAt: campusDayRange(q.dateFrom, q.dateTo) } : {};

  const filter = { ...dateFilter };
  if (q.category) filter.action = { $in: SECURITY_ACTION_GROUPS[q.category] };
  if (q.action) filter.action = q.action; // an exact action overrides the category
  if (q.status) filter.status = q.status;
  if (q.userId) filter.userId = q.userId;
  if (q.ipAddress) filter.ipAddress = q.ipAddress;

  const [logs, total, countsByAction] = await Promise.all([
    SecurityLog.find(filter)
      .sort({ createdAt: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', 'fullName email role')
      .lean(),
    SecurityLog.countDocuments(filter),
    // Headline numbers for the same date range, regardless of the other filters.
    SecurityLog.aggregate([{ $match: dateFilter }, { $group: { _id: '$action', count: { $sum: 1 } } }]),
  ]);

  const count = (actions) =>
    countsByAction.filter((row) => actions.includes(row._id)).reduce((sum, row) => sum + row.count, 0);

  return {
    logs,
    pagination: buildPagination(page, limit, total),
    summary: {
      successfulLogins: count(SECURITY_ACTION_GROUPS.login_success),
      failedLogins: count(SECURITY_ACTION_GROUPS.login_failed),
      bookingActivities: count(SECURITY_ACTION_GROUPS.booking),
      // QR check-in attempts: successful check-ins plus every refused attempt (invalid QR, failed booking checks, duplicates)
      qrVerificationAttempts: count([
        'checkin_success', 'checkin_duplicate', 'qr_invalid', 'booking_verification_failed',
        'qr_verified', 'qr_verification_failed',
      ]),
      unauthorizedAccessAttempts: count(SECURITY_ACTION_GROUPS.unauthorized),
    },
  };
};
