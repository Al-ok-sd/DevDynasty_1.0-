export function mapUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.fullName,
    studentId: user.studentId ?? '',
    email: user.email,
    role: user.role === 'club_moderator' ? 'moderator' : user.role,
    status: user.isActive ? 'active' : 'suspended',
    joinedAt: user.createdAt,
  };
}
