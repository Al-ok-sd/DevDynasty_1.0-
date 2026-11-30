export const toSecurityLogResponse = (log) => {
  const user = log.userId?.fullName ? log.userId : null;
  return {
    id: String(log._id),
    action: log.action,
    description: log.description,
    status: log.status,
    userId: log.userId?._id ? String(log.userId._id) : log.userId ? String(log.userId) : null,
    ...(user && { user: { fullName: user.fullName, email: user.email, role: user.role } }),
    ipAddress: log.ipAddress ?? null,
    userAgent: log.userAgent ?? null,
    createdAt: log.createdAt,
  };
};
