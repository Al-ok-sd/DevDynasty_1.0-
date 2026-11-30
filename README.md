# CampusSpace

University room booking platform for **Presidency University, Bangladesh**.
*CONTROL YOUR SPACE. SECURE YOUR FUTURE.*

A frontend-only prototype with a doomsday command-center theme. No backend and no database:
all data is mock data kept in the browser (localStorage).

## Run

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). Build with `npm run build`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Student | student@presidency.edu.bd | Student@123 |
| Teacher | teacher@presidency.edu.bd | Teacher@123 |
| Club Moderator | moderator@presidency.edu.bd | Club@1234 |
| Administrator | admin@presidency.edu.bd | Admin@1234 |

The login page has one-click demo buttons. Registration works too (email verification code in demo mode: `123456`).

## What to try

1. **Explore rooms** (`/rooms`): search and filter by type, capacity, building, date, time and availability.
2. **Book a room**: open a room, click free cells on the weekly calendar, confirm. Overlaps are blocked.
3. **My Bookings / Room check-in** (student dashboard): cancel bookings, then check in by scanning the room's door QR with the camera (or the demo door on the Room Check-in page) and entering the booking ID. Check-in opens 10 minutes before the start and closes 10 minutes after; otherwise the booking is auto-cancelled.
4. **Admin console** (`/admin`, log in as admin): approve/reject requests, manage rooms and users, analytics,
   settings (including lockdown mode), printable **door QR codes** (Manage Rooms) and the **Security Center** with live threat monitoring.
5. **Reset**: Admin > Settings > Reset all demo data (or clear localStorage keys starting with `campusspace.`).


## Academic Scheduling

Official class timetables, separate from regular room bookings (stored under `campusspace.academic.v1`).

- **Admin > Academic Scheduling** (`/admin/academic`): *Schedules* (recurring weekly classes with search, filters, sorting and
  grouping by teacher/course/room/batch/section/semester), *Class Occurrences* (cancel, change room, reschedule or assign a
  substitute for one class) and *Semesters* (dates, status, holidays).
- **Teacher > My Academic Schedule** (`/dashboard/academic`): today's classes, upcoming, weekly timetable and previous classes.
  Teachers can cancel only their own upcoming classes, before they start, with a required reason.
- Scheduled classes block their rooms in the room calendars. Schedules are checked for room, teacher, batch/section,
  regular-booking and maintenance conflicts using real time-overlap logic.
- Editing a schedule: update the whole schedule (upcoming classes only) or only from a chosen date (the schedule is split;
  past classes are never rewritten). Cancelled and completed classes are never deleted.
- Demo teacher login: `teacher@presidency.edu.bd` / `Teacher@123` (has a seeded timetable).

### Academic classes and room bookings (integration)

One availability service (`src/utils/roomAvailability.js`) decides whether a room is free; the Room Explorer, room details,
weekly calendar, dashboards, analytics, booking validation, booking approval and academic scheduling all use it.

- A room is reserved by: a scheduled/rescheduled class occurrence (using its *effective* room, date and time), a pending or approved
  booking, and nothing else. Cancelled, completed and inactive classes release the room; moving a class releases the old room/time
  and reserves the new one. Maintenance/unavailable rooms are blocked for both bookings and classes.
- Overlap is real minute-interval overlap (`start < otherEnd && otherStart < end`): a 10:00-11:30 class leaves 11:30 onwards free.
  Regular bookings are still whole hours, so the 11:00-12:00 slot is blocked and 12:00-13:00 is free.
- Admin approval re-checks availability at that moment; creating/changing a schedule, rescheduling and changing a room are validated
  against all bookings and classes inside the data operations (not only in the forms).
- Classes never use QR check-in and are never auto-cancelled: the no-show sweep only reads regular bookings.
- Tests: `npm run test:availability` (no dependencies). Provider/page tests live in `tests/integration` and need temporary tooling:
  `npm install --no-save vitest@2 jsdom @testing-library/react@16 && npx vitest run --environment jsdom tests/integration`.

## Stack

React 18 + Vite (JavaScript/JSX), Tailwind CSS 3, React Router DOM 6, Framer Motion, Lucide React,
Recharts, qrcode.react (door QR codes), jsQR (camera scanning), React Context API.

## Structure

```
src/
  components/   reusable UI (ui/, auth/, rooms/, bookings/, qr/, dashboard/, admin/, security/, home/)
  pages/        public pages, dashboard/ (student) and admin/
  layouts/      MainLayout, Shell, DashboardLayout, AdminLayout
  context/      App, Audit, Settings, Auth, Room, Academic, Booking (localStorage-backed)
  data/         mock rooms, users, bookings, security telemetry
  utils/        availability engine, booking rules, analytics, QR, validators
```

## Notes

- Authentication, approvals and the QR check-in are **simulations** for demonstration. They are not real
  security and do not control any physical access.
- Bookings are whole hours between 08:00 and 20:00, up to 4 hours, up to 60 days ahead (see `src/utils/time.js`).
- The assumed university email domain is `presidency.edu.bd` (see `src/data/authData.js`).
