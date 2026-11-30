// Conflict detection for academic schedules and occurrence changes.
// Room and booking clashes come from the central availability service; teacher and batch clashes are academic-only rules.
import { range12, timeOverlap, toMin } from './academic.js';
import { academicOn, overlaps, reservationsFor, roomStatusIssue } from './roomAvailability.js';
import { fmtDate } from './time.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

// items: [{ date, startTime, endTime, roomId, teacherId, teacherName, batch, section }]
// ctx: { store: { semesters, schedules, occurrences }, bookings, rooms, ignore?(occurrence) }
// Never reads the demo timetable: only real classes and real bookings can block a schedule.
export function detectConflicts(items, ctx) {
  const { store, bookings = [], rooms, ignore } = ctx;
  const avail = { bookings, academic: store };
  const roomName = (id) => rooms.find((r) => r.id === id)?.name ?? id;

  const found = new Map();
  const add = (key, base, date) => {
    const cur = found.get(key);
    if (cur) cur.count++;
    else found.set(key, { ...base, firstDate: date, count: 1 });
  };

  for (const it of items) {
    const a = toMin(it.startTime);
    const z = toMin(it.endTime);

    // room: other classes and regular bookings that hold this room at an overlapping time
    for (const r of reservationsFor(it.roomId, it.date, avail, { ignoreOccurrence: ignore })) {
      if (!overlaps(a, z, r.startMin, r.endMin)) continue;
      if (r.kind === 'academic') {
        add(`room:${r.scheduleId}`, { type: 'room', text: `${roomName(it.roomId)} is already used by ${r.courseCode} ${r.courseName} (Batch ${r.batch}-${r.section}), taught by ${r.teacherName}`, when: range12(r.startTime, r.endTime) }, it.date);
      } else if (r.kind === 'booking') {
        const b = r.booking;
        add(`booking:${b.id}`, { type: 'booking', text: `${roomName(it.roomId)} is reserved by booking ${b.id} (${b.userName}: ${b.purpose})`, when: range12(b.start, b.end) }, it.date);
      }
    }

    // teacher and batch/section: any live class that day, in any room
    for (const r of academicOn(avail, it.date)) {
      if (ignore?.(r.occurrence) || !timeOverlap(it.startTime, it.endTime, r.startTime, r.endTime)) continue;
      const other = `${r.courseCode} ${r.courseName} (Batch ${r.batch}-${r.section})`;
      const when = range12(r.startTime, r.endTime);
      if (it.teacherId && r.teacherId === it.teacherId) add(`teacher:${r.scheduleId}`, { type: 'teacher', text: `${it.teacherName} already teaches ${other} in ${roomName(r.roomId)}`, when }, it.date);
      if (norm(r.batch) === norm(it.batch) && norm(r.section) === norm(it.section)) add(`batch:${r.scheduleId}`, { type: 'batch', text: `Batch ${it.batch} Section ${it.section} already has ${r.courseCode} ${r.courseName} with ${r.teacherName} in ${roomName(r.roomId)}`, when }, it.date);
    }
  }

  return [...found.values()].map((c) => {
    const more = c.count - 1;
    return { type: c.type, message: `${c.text} on ${fmtDate(c.firstDate)}, ${c.when}${more ? ` and ${more} more date${more > 1 ? 's' : ''}` : ''}.` };
  });
}

// Maintenance / unavailable rooms cannot take classes. Same rule as regular bookings, via the central service.
export function roomStatusConflict(room) {
  const issue = roomStatusIssue(room);
  if (!issue || issue.kind === 'missing') return null;
  return { type: 'room_status', message: issue.kind === 'maintenance' ? `${room.name} is under maintenance and cannot be scheduled.` : `${room.name} is currently unavailable.` };
}
