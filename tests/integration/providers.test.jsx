// Provider-level integration test: real React contexts (Auth, Rooms, Academic, Booking) against a jsdom localStorage.
// Not part of `npm run build`; run with temporary tooling:
//   npm install --no-save vitest@2 jsdom @testing-library/react@16
//   npx vitest run --environment jsdom tests/integration
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { AppProvider } from '../../src/context/AppContext.jsx';
import { AuditProvider } from '../../src/context/AuditContext.jsx';
import { SettingsProvider } from '../../src/context/SettingsContext.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { RoomProvider, useRooms } from '../../src/context/RoomContext.jsx';
import { AcademicProvider, useAcademic } from '../../src/context/AcademicContext.jsx';
import { BookingProvider, useBookings } from '../../src/context/BookingContext.jsx';
import { ROOMS } from '../../src/data/rooms.js';
import { SEED_USERS as MOCK_USERS, SESSION_KEY } from '../../src/data/authData.js';
import * as ops from '../../src/utils/academicOps.js';
import { effective } from '../../src/utils/academic.js';
import { classesOn } from '../../src/utils/roomAvailability.js';

const NOW = new Date(2026, 10, 30, 9, 0);
const R1 = 'CLS-204'; const R2 = 'CL-301';
const SUN = '2026-12-06'; const TUE = '2026-12-08';
const admin = { id: 'u-9001', name: 'Admin Operator', role: 'admin' };

const sem = { id: 'SEM-1', name: 'Fall 2026', academicYear: '2026-2027', startDate: '2026-09-01', endDate: '2027-01-31', status: 'active', holidays: [] };
const rooms = ROOMS.map((r) => ({ status: 'available', maintenanceNote: '', ...r, busy: 0, requiresApproval: false }));
const users = MOCK_USERS.map((u) => ({ ...u }));
const sched = { courseName: 'Data Structures', courseCode: 'CSE 2203', teacherId: 'u-2001', roomId: R1, batch: '24', section: 'A', semesterId: 'SEM-1', days: [0, 2], startTime: '10:00', endTime: '11:30', startDate: '2026-12-01', endDate: '2027-01-31', notes: '' };
const makeStore = () => ops.createSchedule({ version: 1, semesters: [sem], schedules: [], occurrences: [] }, sched, { now: NOW, actor: admin, bookings: [], rooms, users }).store;

const api = {};
function Probe() {
  api.bk = useBookings(); api.ac = useAcademic(); api.rm = useRooms();
  return null;
}
const mount = () => render(
  <AppProvider><AuditProvider><SettingsProvider><AuthProvider><RoomProvider><AcademicProvider><BookingProvider><Probe /></BookingProvider></AcademicProvider></RoomProvider></AuthProvider></SettingsProvider></AuditProvider></AppProvider>
);
const loginAs = (id) => {
  const u = MOCK_USERS.find((x) => x.id === id);
  localStorage.setItem(SESSION_KEY, JSON.stringify({ user: { id: u.id, name: u.name, studentId: u.studentId, email: u.email, role: u.role }, expiresAt: Date.now() + 3600000 }));
};
const book = (roomId, date, start, end) => api.bk.createBooking({ roomId, date, start, end, purpose: 'Study group session', participants: '2' });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.setItem('campusspace.rooms.v1', JSON.stringify(rooms));
  localStorage.setItem('campusspace.academic.v1', JSON.stringify(makeStore()));
  localStorage.setItem('campusspace.bookings.v3', JSON.stringify([]));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('student booking against academic classes', () => {
  it('blocks a booking that overlaps a class, with the class details', () => {
    loginAs('u-1001'); mount();
    let res; act(() => { res = book(R1, SUN, '10:00', '11:00'); });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/reserved for CSE 2203 \(Data Structures\) on Sunday, December 6, from 10:00 AM to 11:30 AM/);
    expect(api.bk.bookings).toHaveLength(0);
  });
  it('allows the slot right after the class and other rooms', () => {
    loginAs('u-1001'); mount();
    let a; let b;
    act(() => { a = book(R1, SUN, '12:00', '13:00'); b = book(R2, SUN, '10:00', '11:00'); });
    expect(a.ok).toBe(true); expect(b.ok).toBe(true);
  });
  it('prevents a same-tick double booking of one slot', () => {
    loginAs('u-1001'); mount();
    let a; let b;
    act(() => { a = book(R2, SUN, '12:00', '13:00'); b = book(R2, SUN, '12:00', '13:00'); });
    expect(a.ok).toBe(true); expect(b.ok).toBe(false);
    expect(api.bk.bookings).toHaveLength(1);
  });
  it('uses the latest academic data after another tab changes it (storage event)', () => {
    loginAs('u-1001'); mount();
    const freed = makeStore();
    const cancelled = ops.cancelOccurrenceByAdmin(freed, { id: freed.occurrences.find((o) => o.date === SUN).id, reason: 'Exam' }, { now: NOW, actor: admin, bookings: [], rooms, users }).store;
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'campusspace.academic.v1', newValue: JSON.stringify(cancelled) })); });
    let res; act(() => { res = book(R1, SUN, '10:00', '11:00'); });
    expect(res.ok).toBe(true);
  });
});

describe('teacher / admin changes are reflected immediately', () => {
  it('teacher cancels one class: that slot opens (persisted), later classes stay reserved', () => {
    loginAs('u-2001'); mount();
    const occ = api.ac.occurrences.find((o) => o.date === SUN);
    let r; act(() => { r = api.ac.actions.cancelOccurrenceByTeacher({ id: occ.id, reason: 'Illness' }); });
    expect(r.ok).toBe(true);
    expect(classesOn(R1, SUN, api.bk.availability)).toHaveLength(0);
    expect(classesOn(R1, TUE, api.bk.availability)).toHaveLength(1);
    cleanup(); localStorage.removeItem(SESSION_KEY); loginAs('u-1001'); mount(); // reload as a student
    let ok; let blocked;
    act(() => { ok = book(R1, SUN, '10:00', '11:00'); blocked = book(R1, TUE, '10:00', '11:00'); });
    expect(ok.ok).toBe(true); expect(blocked.ok).toBe(false);
  });
  it('a teacher cannot cancel another teacher\'s class', () => {
    loginAs('u-2002'); mount();
    const occ = api.ac.occurrences.find((o) => o.date === SUN);
    let r; act(() => { r = api.ac.actions.cancelOccurrenceByTeacher({ id: occ.id, reason: 'Illness' }); });
    expect(r.ok).toBe(false); expect(r.denied).toBe(true);
  });
  it('admin room change / reschedule moves the reservation immediately', () => {
    loginAs('u-9001'); mount();
    const occ = api.ac.occurrences.find((o) => o.date === SUN);
    let r; act(() => { r = api.ac.actions.changeOccurrenceRoom({ id: occ.id, roomId: R2 }); });
    expect(r.ok).toBe(true);
    expect(classesOn(R1, SUN, api.bk.availability)).toHaveLength(0);
    expect(classesOn(R2, SUN, api.bk.availability)).toHaveLength(1);
  });
});

describe('admin approval revalidates availability', () => {
  const seedPending = () => localStorage.setItem('campusspace.bookings.v3', JSON.stringify([{
    id: 'BK-1100', roomId: R2, userId: 'u-1001', userName: 'Rafiq Ahmed', studentId: '2024-1001', date: SUN, start: '10:00', end: '11:00',
    purpose: 'Study group session', participants: 2, status: 'pending', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
  }]));
  it('approves when nothing conflicts', () => {
    seedPending(); loginAs('u-9001'); mount();
    let r; act(() => { r = api.bk.decideBooking('BK-1100', 'approve'); });
    expect(r.ok).toBe(true);
    expect(api.bk.bookings[0].status).toBe('approved');
  });
  it('refuses to approve once a class (from another tab) holds the room; reject still works', () => {
    seedPending(); loginAs('u-9001'); mount();
    const st = makeStore();
    const moved = ops.changeOccurrenceRoom(st, { id: st.occurrences.find((o) => o.date === SUN).id, roomId: R2 }, { now: NOW, actor: admin, bookings: JSON.parse(localStorage.getItem('campusspace.bookings.v3')), rooms, users });
    expect(moved.ok).toBe(false); // the pending booking already protects the slot, so the class cannot be moved in
    const forced = { ...st, occurrences: st.occurrences.map((o) => (o.date === SUN ? { ...o, override: { roomId: R2 }, status: 'scheduled' } : o)) };
    expect(effective(forced.occurrences.find((o) => o.date === SUN)).roomId).toBe(R2);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'campusspace.academic.v1', newValue: JSON.stringify(forced) })); });
    let r; act(() => { r = api.bk.decideBooking('BK-1100', 'approve'); });
    expect(r.ok).toBe(false); expect(r.error).toMatch(/cannot be approved: This room is reserved for CSE 2203/);
    expect(api.bk.bookings[0].status).toBe('pending');
    act(() => { r = api.bk.decideBooking('BK-1100', 'reject', 'Room taken by a class'); });
    expect(r.ok).toBe(true); expect(api.bk.bookings[0].status).toBe('rejected');
  });
  it('refuses to approve when the room went into maintenance', () => {
    seedPending(); loginAs('u-9001'); mount();
    act(() => { api.rm.updateRoom(R2, { status: 'maintenance' }); });
    let r; act(() => { r = api.bk.decideBooking('BK-1100', 'approve'); });
    expect(r.ok).toBe(false); expect(r.error).toMatch(/maintenance/);
  });
});

describe('regular booking rules are untouched', () => {
  it('an approved booking that nobody checks in to is auto-cancelled, academic classes are not', () => {
    const start = new Date(NOW.getTime() + 86400000);
    const iso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    localStorage.setItem('campusspace.bookings.v3', JSON.stringify([{
      id: 'BK-1200', roomId: R2, userId: 'u-1001', userName: 'Rafiq Ahmed', studentId: '2024-1001', date: iso, start: '10:00', end: '11:00',
      purpose: 'Lab practice', participants: 2, status: 'approved', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    }]));
    vi.setSystemTime(new Date(start.getFullYear(), start.getMonth(), start.getDate(), 10, 11)); // 11 minutes after the booking start
    loginAs('u-1001'); mount();
    expect(api.bk.bookings[0].status).toBe('cancelled');
    expect(api.bk.bookings[0].note).toMatch(/no check-in/);
    expect(api.ac.occurrences.filter((o) => o.status === 'scheduled').length).toBeGreaterThan(10); // classes untouched
  });
});
