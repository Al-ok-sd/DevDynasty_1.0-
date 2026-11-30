import { addDays, toISO } from '../utils/time.js';
import { buildOccurrence, datesFor, histEntry, semesterMeta } from '../utils/academic.js';
import { sweepCompleted } from '../utils/academicOps.js';

const SYSTEM = { id: 'system', name: 'System', role: 'system' };
const T1 = { teacherId: 'u-2001', teacherName: 'Dr. Nusrat Jahan', teacherStaffId: 'FAC-2001' };
const T2 = { teacherId: 'u-2002', teacherName: 'Prof. Kamal Uddin', teacherStaffId: 'FAC-2002' };

// Demo semesters and timetable, relative to today. Rooms/times avoid the demo bookings.
export function buildAcademicSeed(now = new Date()) {
  const day = (n) => toISO(addDays(now, n));
  const sem = (n, start, end, status, holidays = []) => ({
    id: `SEM-${1000 + n}`, ...semesterMeta(day(start)), startDate: day(start), endDate: day(end), status, holidays,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  });
  const semesters = [
    sem(1, -170, -50, 'completed'),
    sem(2, -45, 75, 'active', [{ date: day(14), name: 'Mid-semester break' }, { date: day(15), name: 'Mid-semester break' }]),
    sem(3, 95, 200, 'upcoming'),
  ];
  const [prev, cur] = semesters;

  const sch = (n, semester, t, v) => ({
    id: `SCH-${1000 + n}`, semesterId: semester.id, ...t, ...v, startDate: semester.startDate, endDate: semester.endDate,
    status: 'active', revision: 1, createdAt: now.toISOString(), updatedAt: now.toISOString(), createdBy: 'u-9001',
    history: [histEntry({ id: 'u-9001', name: 'Admin Operator', role: 'admin' }, now, 'created', `Schedule created for ${semester.name}`)],
  });
  const schedules = [
    sch(1, cur, T1, { courseName: 'Data Structures and Algorithms', courseCode: 'CSE 2203', roomId: 'CLS-204', batch: '24', section: 'A', days: [0, 2], startTime: '14:00', endTime: '15:30', notes: 'Bring laptops on Tuesdays.' }),
    sch(2, cur, T1, { courseName: 'Database Systems Lab', courseCode: 'CSE 2205', roomId: 'CL-301', batch: '24', section: 'A', days: [1], startTime: '09:00', endTime: '12:00', notes: '' }),
    sch(3, cur, T2, { courseName: 'Operating Systems', courseCode: 'CSE 3101', roomId: 'CLS-204', batch: '23', section: 'B', days: [1, 3], startTime: '14:00', endTime: '15:30', notes: '' }),
    sch(4, cur, T2, { courseName: 'Computer Networks', courseCode: 'CSE 3103', roomId: 'CL-301', batch: '23', section: 'B', days: [4], startTime: '09:00', endTime: '10:30', notes: '' }),
    sch(5, cur, T1, { courseName: 'Linear Algebra', courseCode: 'MAT 1201', roomId: 'CLS-204', batch: '25', section: 'C', days: [4], startTime: '15:45', endTime: '17:15', notes: '' }),
    sch(6, prev, T2, { courseName: 'Structured Programming', courseCode: 'CSE 1101', roomId: 'CLS-204', batch: '25', section: 'C', days: [0, 2], startTime: '14:00', endTime: '15:30', notes: '' }),
  ];
  const bySem = new Map(semesters.map((s) => [s.id, s]));
  let occurrences = schedules.flatMap((s) => datesFor(s, bySem.get(s.semesterId), now, true).map((d) => buildOccurrence(s, d, SYSTEM, now)));

  // One past class the teacher cancelled, so the history views have something to show.
  const past = occurrences.filter((o) => o.scheduleId === 'SCH-1001' && o.date < day(-3)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (past) {
    const at = new Date(now.getTime() - 5 * 86400000).toISOString();
    occurrences = occurrences.map((o) => (o.id === past.id ? {
      ...o, status: 'cancelled_by_teacher', updatedAt: at,
      cancellation: { by: 'u-2001', byName: 'Dr. Nusrat Jahan', role: 'teacher', at, reason: 'Illness', details: 'Doctor advised rest.' },
      history: [...o.history, histEntry({ id: 'u-2001', name: 'Dr. Nusrat Jahan', role: 'teacher' }, now, 'cancelled_by_teacher', 'Illness: Doctor advised rest.')],
    } : o));
  }
  return sweepCompleted({ version: 1, semesters, schedules, occurrences }, now);
}
