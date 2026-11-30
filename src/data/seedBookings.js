import { addDays, toISO } from '../utils/time.js';

const WHO = {
  student: { userId: 'u-1001', userName: 'Rafiq Ahmed', studentId: '2024-1001' },
  teacher: { userId: 'u-2001', userName: 'Dr. Nusrat Jahan', studentId: 'FAC-2001' },
  moderator: { userId: 'u-3001', userName: 'Tanvir Hasan', studentId: '2023-3001' },
  nabila: { userId: 'u-1002', userName: 'Nabila Rahman', studentId: '2024-1002' },
  farhana: { userId: 'u-1003', userName: 'Farhana Islam', studentId: '2023-1003' },
  imran: { userId: 'u-1004', userName: 'Imran Hossain', studentId: '2022-1004' },
  mahmud: { userId: 'u-1005', userName: 'Mahmud Hasan', studentId: '2024-1005' },
  kamal: { userId: 'u-2002', userName: 'Prof. Kamal Uddin', studentId: 'FAC-2002' },
  sadia: { userId: 'u-3002', userName: 'Sadia Karim', studentId: '2023-3002' },
};

const at = (iso, hour) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, hour).toISOString();
};

// Demo history. Dates are relative to the moment the data is first created.
export function buildSeed(now = new Date()) {
  let n = 1000;
  const out = [];
  const add = (who, roomId, off, start, end, purpose, participants, status, note) => {
    n += 1;
    const date = toISO(addDays(now, off));
    const created = status === 'pending' ? new Date(now.getTime() - (2 + (n % 5)) * 3600000).toISOString() : at(toISO(addDays(now, off - 3)), 10);
    let updated = created;
    let checkedInAt;
    if (status === 'approved' && off < 0) {
      updated = at(date, parseInt(end, 10));
      checkedInAt = new Date(new Date(at(date, parseInt(start, 10))).getTime() + 3 * 60000).toISOString();
    }
    if (status === 'cancelled' || status === 'rejected') updated = at(toISO(addDays(now, off - 2)), 12);
    out.push({
      id: `BK-${n}`, roomId, ...WHO[who], date, start, end, purpose, participants, status,
      createdAt: created, updatedAt: updated, ...(note ? { note } : {}), ...(checkedInAt ? { checkedInAt } : {}),
    });
  };

  // Student (Rafiq): history
  add('student', 'CL-202', -53, '10:00', '12:00', 'Database lab practice', 3, 'approved');
  add('student', 'MR-203', -46, '14:00', '16:00', 'Project planning meeting', 5, 'approved');
  add('student', 'CLS-401', -40, '09:00', '11:00', 'Study group: Algorithms', 8, 'approved');
  add('student', 'CL-301', -33, '13:00', '16:00', 'Networking lab session', 4, 'approved');
  add('student', 'SP-107', -27, '15:00', '17:00', 'Exam revision', 4, 'approved');
  add('student', 'CLS-204', -22, '11:00', '13:00', 'Peer tutoring', 6, 'cancelled');
  add('student', 'SR-301', -20, '10:00', '12:00', 'Seminar rehearsal', 12, 'approved');
  add('student', 'CL-202', -14, '14:00', '16:00', 'Capstone coding session', 4, 'approved');
  add('student', 'CR-105', -11, '09:00', '11:00', 'Club committee meeting', 10, 'rejected', 'Room held for a university event.');
  add('student', 'MR-203', -9, '11:00', '12:00', 'Mentor check-in', 3, 'approved');
  add('student', 'CLS-110', -6, '16:00', '18:00', 'Group presentation prep', 9, 'approved');
  add('student', 'CR-105', -5, '14:00', '16:00', 'Internship interview panel', 6, 'cancelled');
  add('student', 'SR-402', -3, '10:00', '12:00', 'Debate club practice', 25, 'approved');
  // Student (Rafiq): upcoming
  add('student', 'SR-301', 1, '10:00', '12:00', 'Thesis defence rehearsal', 15, 'approved');
  add('student', 'CL-202', 2, '14:00', '16:00', 'Machine learning workshop', 6, 'approved');
  add('student', 'CR-105', 4, '11:00', '13:00', 'Startup pitch practice', 8, 'pending');
  add('student', 'SR-402', 6, '09:00', '12:00', 'CSE Club orientation', 40, 'pending');

  // Teachers
  add('teacher', 'CLS-401', -10, '10:00', '12:00', 'Extra lecture: Data Structures', 40, 'approved');
  add('teacher', 'CL-301', -2, '13:00', '15:00', 'Lab exam supervision', 30, 'approved');
  add('teacher', 'CLS-110', 1, '14:00', '16:00', 'Makeup class', 45, 'approved');
  add('teacher', 'SR-402', 3, '10:00', '12:00', 'Guest lecture', 60, 'pending');

  // Club moderators
  add('moderator', 'SR-301', -7, '15:00', '17:00', 'Club general meeting', 35, 'approved');
  add('moderator', 'AUD-A1', 2, '15:00', '18:00', 'Annual club showcase', 180, 'approved');

  // Other users (for the admin console)
  add('nabila', 'CLS-204', -4, '10:00', '12:00', 'Peer study session', 8, 'approved');
  add('nabila', 'SR-301', -2, '14:00', '16:00', 'Society meeting', 20, 'cancelled');
  add('nabila', 'SR-301', 3, '14:00', '16:00', 'Literature society debate', 30, 'pending');
  add('farhana', 'CL-301', -8, '14:00', '16:00', 'Web development lab', 5, 'approved');
  add('farhana', 'CL-202', 1, '10:00', '12:00', 'Web development practice', 6, 'approved');
  add('farhana', 'SR-301', 7, '09:00', '11:00', 'Final year project demo', 25, 'pending');
  add('imran', 'MR-305', -15, '11:00', '13:00', 'Team retro', 6, 'approved');
  add('imran', 'MR-203', 3, '10:00', '11:00', 'Study circle', 5, 'approved');
  add('mahmud', 'AUD-A1', -4, '09:00', '12:00', 'Open mic night', 90, 'rejected', 'Clashes with the exam schedule.');
  add('mahmud', 'SP-107', 1, '14:00', '16:00', 'Solo revision', 2, 'approved');
  add('mahmud', 'SR-402', 2, '13:00', '15:00', 'Programming contest briefing', 50, 'pending');
  add('kamal', 'CLS-110', -12, '09:00', '11:00', 'Seminar: Research methods', 55, 'approved');
  add('kamal', 'CLS-401', 2, '09:00', '11:00', 'Lecture: Operating Systems', 45, 'approved');
  add('kamal', 'CR-105', 5, '10:00', '12:00', 'Department curriculum review', 14, 'pending');
  add('sadia', 'CR-105', -6, '10:00', '12:00', 'Club planning committee', 12, 'approved');
  add('sadia', 'AUD-A1', 4, '10:00', '13:00', 'Cultural night rehearsal', 120, 'pending');

  return out;
}
