import { GraduationCap, Presentation, Users } from 'lucide-react';

export const ROLES = [
  { value: 'student', label: 'Student', description: 'Reserve rooms for study and projects', icon: GraduationCap },
  { value: 'teacher', label: 'Teacher', description: 'Book classrooms and labs', icon: Presentation },
  { value: 'moderator', label: 'Club Moderator', description: 'Manage club spaces and events', icon: Users },
];

export const ROLE_LABELS = { ...Object.fromEntries(ROLES.map((r) => [r.value, r.label])), admin: 'Administrator' };

// Where each role lands after authentication.
export const ROLE_HOME = {
  student: '/dashboard',
  teacher: '/dashboard',
  moderator: '/dashboard',
  admin: '/admin',
};
