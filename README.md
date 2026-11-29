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

## Stack

React 18 + Vite (JavaScript/JSX), Tailwind CSS 3, React Router DOM 6, Framer Motion, Lucide React,
Recharts, qrcode.react (door QR codes), jsQR (camera scanning), React Context API.

## Structure

```
src/
  components/   reusable UI (ui/, auth/, rooms/, bookings/, qr/, dashboard/, admin/, security/, home/)
  pages/        public pages, dashboard/ (student) and admin/
  layouts/      MainLayout, Shell, DashboardLayout, AdminLayout
  context/      App, Audit, Settings, Auth, Room, Booking (localStorage-backed)
  data/         mock rooms, users, bookings, security telemetry
  utils/        availability engine, booking rules, analytics, QR, validators
```

## Notes

- Authentication, approvals and the QR check-in are **simulations** for demonstration. They are not real
  security and do not control any physical access.
- Bookings are whole hours between 08:00 and 20:00, up to 4 hours, up to 60 days ahead (see `src/utils/time.js`).
- The assumed university email domain is `presidency.edu.bd` (see `src/data/authData.js`).
