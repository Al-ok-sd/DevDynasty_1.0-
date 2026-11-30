// Deterministic MOCK security telemetry (last 7 days) for the admin Security Center.
const rng = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const D = 'presidency.edu.bd';
const PEOPLE = ['student', 'teacher', 'moderator', 'nabila.rahman', 'farhana.islam', 'imran.hossain', 'kamal.uddin', 'sadia.karim', 'arif.chowdhury'].map((n) => `${n}@${D}`);
const MIN = 60000;

export function buildSecuritySeed(now = new Date()) {
  const r = rng(20261128);
  const out = [];
  const internal = () => `10.20.${Math.floor(r() * 40)}.${10 + Math.floor(r() * 200)}`;
  const external = () => `203.0.113.${1 + Math.floor(r() * 250)}`;
  const add = (minAgo, tag, severity, actor, message, ip, type) =>
    out.push({
      time: new Date(now.getTime() - minAgo * MIN).toISOString(),
      type: type ?? (tag === 'qr' ? 'qr' : tag === 'suspicious_booking' ? 'booking' : tag === 'unauthorized' ? 'security' : 'auth'),
      tag, severity, actor, message, ip,
    });

  // Successful logins and the occasional mistyped password, spread over 7 days
  for (let d = 0; d < 7; d++) {
    const logins = 5 + Math.floor(r() * 6);
    for (let i = 0; i < logins; i++) {
      add((d === 0 ? 10 : d * 1440) + Math.floor(r() * (d === 0 ? 1300 : 1380)), 'login', 'info', PEOPLE[Math.floor(r() * PEOPLE.length)], 'Signed in successfully', internal());
    }
    const fails = 1 + Math.floor(r() * 3);
    for (let i = 0; i < fails; i++) {
      const outsider = r() > 0.6;
      add((d === 0 ? 20 : d * 1440) + Math.floor(r() * (d === 0 ? 1200 : 1380)), 'failed_login', 'warning',
        outsider ? 'unknown@gmail.com' : PEOPLE[Math.floor(r() * PEOPLE.length)], 'Failed sign-in attempt (wrong password)', outsider ? external() : internal());
    }
  }

  // Brute-force bursts
  [95, 94, 93, 92, 91].forEach((m) => add(m, 'failed_login', 'warning', `admin@${D}`, 'Failed sign-in attempt (wrong password)', '203.0.113.45'));
  add(90, 'failed_login', 'critical', `admin@${D}`, 'Brute-force pattern: 5 failed sign-ins in 6 minutes', '203.0.113.45');
  [4330, 4329, 4328, 4327].forEach((m) => add(m, 'failed_login', 'warning', `root@${D}`, 'Failed sign-in attempt (unknown account)', '203.0.113.88'));
  add(74, 'failed_login', 'warning', `mahmud.hasan@${D}`, 'Blocked sign-in: account suspended', internal());

  // QR verification activity
  const rooms = ['Classroom 401', 'Seminar Room 301', 'Computer Lab 202', 'Conference Room 105', 'Meeting Room 203', 'Auditorium A1'];
  for (let i = 0; i < 12; i++) {
    add(30 + i * 410 + Math.floor(r() * 200), 'qr', 'info', PEOPLE[Math.floor(r() * PEOPLE.length)], `Room check-in: BK-${1010 + i} (${rooms[i % rooms.length]})`, internal());
  }
  add(45, 'qr', 'warning', `nabila.rahman@${D}`, 'Check-in denied: BK-1027 at Seminar Room 301 - Your booking is still awaiting approval.', internal());
  add(600, 'qr', 'warning', `imran.hossain@${D}`, 'Check-in denied: BK-1019 at Meeting Room 203 - Too early, check-in opens 10 minutes before start.', internal());
  add(1900, 'qr', 'warning', `farhana.islam@${D}`, 'Check-in denied: BK-1014 at Computer Lab 202 - Too late, booking auto-cancelled after 10 minutes.', internal());
  add(210, 'qr', 'critical', 'unknown device', 'Check-in denied: unrecognised QR code scanned', external());
  add(3100, 'qr', 'critical', 'unknown device', 'Check-in denied: booking ID not linked to this account', external());

  // Suspicious booking attempts
  add(55, 'suspicious_booking', 'warning', `student@${D}`, 'Rapid booking activity: 5 requests in 10 minutes', internal());
  add(320, 'suspicious_booking', 'warning', `imran.hossain@${D}`, 'Blocked booking attempt: overlaps an existing booking at 10:00.', internal());
  add(760, 'suspicious_booking', 'critical', `arif.chowdhury@${D}`, 'Bulk booking attempt blocked: 12 slots requested in one session', internal());
  add(1500, 'suspicious_booking', 'warning', `farhana.islam@${D}`, 'Blocked booking attempt: room is under maintenance', internal());
  add(2700, 'suspicious_booking', 'warning', `nabila.rahman@${D}`, 'Blocked booking attempt: participants exceed room capacity', internal());

  // Unauthorized access attempts
  add(38, 'unauthorized', 'critical', `student@${D}`, 'Unauthorized access attempt: /admin by student role', internal());
  add(140, 'unauthorized', 'warning', 'guest', 'Unauthenticated request for /admin/users', external());
  add(980, 'unauthorized', 'critical', `moderator@${D}`, 'Unauthorized access attempt: /admin/settings by moderator role', internal());
  add(1700, 'unauthorized', 'warning', 'guest', 'Unauthenticated request for /dashboard', external());
  add(3500, 'unauthorized', 'critical', 'guest', 'Unauthenticated request for /admin/logs', '203.0.113.88');
  add(5200, 'unauthorized', 'warning', `teacher@${D}`, 'Unauthorized access attempt: /admin by teacher role', internal());

  // Admin actions (untagged)
  add(35, undefined, 'info', `admin@${D}`, 'Approved BK-1010 (Classroom 401) for Rafiq Ahmed', undefined, 'booking');
  add(260, undefined, 'warning', `admin@${D}`, 'Suspended account of Mahmud Hasan', undefined, 'user');
  add(410, undefined, 'info', `admin@${D}`, 'Marked Meeting Room 305 as under maintenance', undefined, 'room');
  add(415, undefined, 'info', `admin@${D}`, 'Restored Meeting Room 305 to available', undefined, 'room');
  add(1500, undefined, 'info', 'system', 'Nightly data integrity check completed', undefined, 'system');

  return out.sort((a, b) => (a.time < b.time ? 1 : -1)).map((e, i) => ({ id: `LG-S${i + 1}`, ...e }));
}
