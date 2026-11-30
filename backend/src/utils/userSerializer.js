// Explicit whitelist: only these fields are ever sent to clients.
export const toUserResponse = (user) => ({
  id: user._id.toString(),
  fullName: user.fullName,
  studentId: user.studentId ?? null,
  email: user.email,
  role: user.role,
  isEmailVerified: user.isEmailVerified,
  isActive: user.isActive,
  createdAt: user.createdAt,
});
