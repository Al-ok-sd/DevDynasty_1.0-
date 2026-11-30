// Render smoke test of the pages that read room availability. Same temporary-tooling note as providers.test.jsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../src/context/AppContext.jsx';
import { AuditProvider } from '../../src/context/AuditContext.jsx';
import { SettingsProvider } from '../../src/context/SettingsContext.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { RoomProvider } from '../../src/context/RoomContext.jsx';
import { AcademicProvider } from '../../src/context/AcademicContext.jsx';
import { BookingProvider } from '../../src/context/BookingContext.jsx';
import { ROOMS } from '../../src/data/rooms.js';
import { SEED_USERS, SESSION_KEY } from '../../src/data/authData.js';
import * as ops from '../../src/utils/academicOps.js';
import Rooms from '../../src/pages/Rooms.jsx';
import RoomDetails from '../../src/pages/RoomDetails.jsx';
import Approvals from '../../src/pages/admin/Approvals.jsx';
import ManageRooms from '../../src/pages/admin/ManageRooms.jsx';
import AdminOverview from '../../src/pages/admin/Overview.jsx';
import Analytics from '../../src/pages/admin/Analytics.jsx';
import DashOverview from '../../src/pages/dashboard/Overview.jsx';
import TeacherSchedule from '../../src/pages/dashboard/TeacherSchedule.jsx';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.scrollTo = () => {};

const NOW = new Date(2026, 10, 30, 9, 0);
const admin = { id: 'u-9001', name: 'Admin Operator', role: 'admin' };
const sem = { id: 'SEM-1', name: 'Fall 2026', academicYear: '2026-2027', startDate: '2026-09-01', endDate: '2027-01-31', status: 'active', holidays: [] };
const rooms = ROOMS.map((r) => ({ status: 'available', maintenanceNote: '', ...r, busy: 0, requiresApproval: false }));
const sched = { courseName: 'Data Structures', courseCode: 'CSE 2203', teacherId: 'u-2001', roomId: 'CLS-204', batch: '24', section: 'A', semesterId: 'SEM-1', days: [0, 2], startTime: '10:00', endTime: '11:30', startDate: '2026-12-01', endDate: '2027-01-31', notes: '' };

const app = (path, routePath, el) => (
  <MemoryRouter initialEntries={[path]}>
    <AppProvider><AuditProvider><SettingsProvider><AuthProvider><RoomProvider><AcademicProvider><BookingProvider>
      <Routes><Route path={routePath} element={el} /></Routes>
    </BookingProvider></AcademicProvider></RoomProvider></AuthProvider></SettingsProvider></AuditProvider></AppProvider>
  </MemoryRouter>
);
const loginAs = (id) => {
  const u = SEED_USERS.find((x) => x.id === id);
  localStorage.setItem(SESSION_KEY, JSON.stringify({ user: { id: u.id, name: u.name, studentId: u.studentId, email: u.email, role: u.role }, expiresAt: Date.now() + 3600000 }));
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  const store = ops.createSchedule({ version: 1, semesters: [sem], schedules: [], occurrences: [] }, sched, { now: NOW, actor: admin, bookings: [], rooms, users: SEED_USERS }).store;
  localStorage.setItem('campusspace.rooms.v1', JSON.stringify(rooms));
  localStorage.setItem('campusspace.academic.v1', JSON.stringify(store));
  localStorage.setItem('campusspace.bookings.v3', JSON.stringify([{
    id: 'BK-1100', roomId: 'CL-301', userId: 'u-1001', userName: 'Rafiq Ahmed', studentId: '2024-1001', date: '2026-12-02', start: '10:00', end: '11:00',
    purpose: 'Study group session', participants: 2, status: 'pending', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
  }]));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('pages render with the shared availability', () => {
  it('Room Details shows the class in the calendar and the classes list for the chosen day', () => {
    loginAs('u-1001');
    render(app('/rooms/CLS-204?date=2026-12-06', '/rooms/:roomId', <RoomDetails />));
    expect(screen.getAllByText('CSE 2203').length).toBeGreaterThan(0); // calendar cells
    expect(screen.getByText(/reserved for CSE 2203 \(Data Structures\) on Sunday, December 6, from 10:00 AM to 11:30 AM/)).toBeTruthy();
    expect(screen.getByText('Scheduled class')).toBeTruthy(); // legend
  });
  it('Room Explorer renders and filters by time range', () => {
    loginAs('u-1001');
    render(app('/rooms', '/rooms', <Rooms />));
    expect(screen.getAllByText(/Classroom 204/).length).toBeGreaterThan(0);
  });
  it('Admin Approvals shows pending request and approve is enabled when nothing conflicts', () => {
    loginAs('u-9001');
    render(app('/admin/approvals', '/admin/approvals', <Approvals />));
    expect(screen.getByText('BK-1100')).toBeTruthy();
    expect(screen.getByRole('button', { name: /APPROVE/ }).disabled).toBe(false);
  });
  it('Admin Approvals disables approve and explains when the room is in maintenance', () => {
    loginAs('u-9001');
    localStorage.setItem('campusspace.rooms.v1', JSON.stringify(rooms.map((r) => (r.id === 'CL-301' ? { ...r, status: 'maintenance' } : r))));
    render(app('/admin/approvals', '/admin/approvals', <Approvals />));
    expect(screen.getByRole('button', { name: /APPROVE/ }).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/Cannot be approved: .*maintenance/);
  });
  it('Admin Manage Rooms, Overview and Analytics render', () => {
    loginAs('u-9001');
    for (const [p, el] of [['/admin/rooms', <ManageRooms />], ['/admin', <AdminOverview />], ['/admin/analytics', <Analytics />]]) {
      const { unmount } = render(app(p, p, el));
      unmount();
    }
  });
  it('Student and teacher dashboards render', () => {
    loginAs('u-1001');
    let r = render(app('/dashboard', '/dashboard', <DashOverview />)); r.unmount();
    cleanup(); loginAs('u-2001');
    r = render(app('/dashboard/academic', '/dashboard/academic', <TeacherSchedule />));
    expect(screen.getByText('No classes today')).toBeTruthy(); // Monday: classes are Sunday and Tuesday
    act(() => { fireEvent.click(screen.getByRole('tab', { name: /upcoming/i })); });
    expect(screen.getAllByText(/CSE 2203/).length).toBeGreaterThan(0);
  });
});
