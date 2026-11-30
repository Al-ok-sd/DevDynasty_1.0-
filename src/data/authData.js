import { GraduationCap, Presentation, Users } from 'lucide-react';

// Assumption: change this if the official university mail domain differs.
export const UNIVERSITY_DOMAIN = 'presidency.edu.bd';

export const SESSION_KEY = 'campusspace.auth';
export const USERS_KEY = 'campusspace.users.v2';
export const LEGACY_USERS_KEY = 'campusspace.users';
export const SESSION_TTL = {
  remember: 7 * 24 * 60 * 60 * 1000, // 7 days
  short: 8 * 60 * 60 * 1000, // 8 hours
};

export const MOCK_OTP = '123456';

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

// Frontend-only mock accounts. Never ship real credentials like this.
export const MOCK_USERS = [
  { id: 'u-1001', name: 'Rafiq Ahmed', studentId: '2024-1001', email: `student@${UNIVERSITY_DOMAIN}`, password: 'Student@123', role: 'student', status: 'active', joinedAt: '2025-09-02T09:00:00.000Z' },
  { id: 'u-2001', name: 'Dr. Nusrat Jahan', studentId: 'FAC-2001', email: `teacher@${UNIVERSITY_DOMAIN}`, password: 'Teacher@123', role: 'teacher', status: 'active', joinedAt: '2025-07-15T09:00:00.000Z' },
  { id: 'u-3001', name: 'Tanvir Hasan', studentId: '2023-3001', email: `moderator@${UNIVERSITY_DOMAIN}`, password: 'Club@1234', role: 'moderator', status: 'active', joinedAt: '2025-08-20T09:00:00.000Z' },
  { id: 'u-9001', name: 'Admin Operator', studentId: 'ADM-9001', email: `admin@${UNIVERSITY_DOMAIN}`, password: 'Admin@1234', role: 'admin', status: 'active', joinedAt: '2025-06-01T08:00:00.000Z' },
];

const mk = (id, name, studentId, local, role, joinedAt, status = 'active') => ({
  id, name, studentId, email: `${local}@${UNIVERSITY_DOMAIN}`, password: 'Demo@1234', role, status, joinedAt,
});

// Extra directory entries so the admin Users page has something to manage.
export const EXTRA_USERS = [
  mk('u-1002', 'Nabila Rahman', '2024-1002', 'nabila.rahman', 'student', '2025-09-14T10:00:00.000Z'),
  mk('u-1003', 'Farhana Islam', '2023-1003', 'farhana.islam', 'student', '2025-02-03T10:00:00.000Z'),
  mk('u-1004', 'Imran Hossain', '2022-1004', 'imran.hossain', 'student', '2024-09-01T10:00:00.000Z'),
  mk('u-1005', 'Mahmud Hasan', '2024-1005', 'mahmud.hasan', 'student', '2025-10-05T10:00:00.000Z', 'suspended'),
  mk('u-1006', 'Arif Chowdhury', '2025-1006', 'arif.chowdhury', 'student', '2026-01-12T10:00:00.000Z'),
  mk('u-1007', 'Tasnim Akter', '2025-1007', 'tasnim.akter', 'student', '2026-02-20T10:00:00.000Z'),
  mk('u-2002', 'Prof. Kamal Uddin', 'FAC-2002', 'kamal.uddin', 'teacher', '2024-03-10T10:00:00.000Z'),
  mk('u-3002', 'Sadia Karim', '2023-3002', 'sadia.karim', 'moderator', '2025-04-18T10:00:00.000Z'),
  mk('u-2003', 'Dr. Farzana Mim', 'FAC-2003', 'farzana.mim', 'teacher', '2024-08-12T10:00:00.000Z'),
  mk('u-2004', 'Mr. Shahriar Alam', 'FAC-2004', 'shahriar.alam', 'teacher', '2025-01-20T10:00:00.000Z'),
];

export const SEED_USERS = [...MOCK_USERS, ...EXTRA_USERS];
