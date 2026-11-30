# Connecting the React (Vite) Frontend to the CampusSpace API

This guide is written for a React + Vite + JavaScript + Tailwind + React Router DOM app. It does **not** touch your project: every snippet below is for you to copy into your own files. Field-by-field request/response details are in `API_DOCUMENTATION.md`.

I could not see your frontend code, so file names and mock-data shapes below are examples. Adapt names to your project; the API calls and rules are exact.

---

## 1. One-time setup

### 1.1 Backend `.env`
```
PORT=5000
CLIENT_URL=http://localhost:5173
```
`CLIENT_URL` must be the **exact browser origin** of your Vite app: scheme + host + port, **no trailing slash, no path**. If you open the app as `http://127.0.0.1:5173` as well, list both, comma-separated. Restart the backend after changing `.env`. For production add your real HTTPS origin: `CLIENT_URL=http://localhost:5173,https://campusspace.yourdomain.edu`.

### 1.2 Frontend `.env` (Vite only exposes `VITE_*` variables)
```
VITE_API_URL=http://localhost:5000/api
```

### 1.3 Cookies vs. Bearer token — use the cookie
`POST /auth/login` does two things: it sets an **HTTP-only cookie** (JavaScript cannot read it, so an XSS bug cannot steal your session) **and** returns the token in the body. The simplest and safest setup:

- send **every** request with `credentials: 'include'` (fetch) / `withCredentials: true` (axios);
- **do not** store the returned `token` in `localStorage`;
- keep user info in React state/context.

In development `localhost:5173` → `localhost:5000` counts as the same *site*, so the default `SameSite=Lax` cookie works. If you deploy the frontend and API on **different sites** (e.g. `app.example.com` and `api.other.com`) set `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true` on the backend (HTTPS required).

*Alternative without CORS in development:* proxy the API through Vite so the browser only talks to `localhost:5173`:
```js
// vite.config.js
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:5000' } },
});
```
and set `VITE_API_URL=/api`. (Keep `CLIENT_URL` correct anyway.)

---

## 2. The API client (create once, use everywhere)

`src/api/client.js`
```js
const BASE_URL = import.meta.env.VITE_API_URL;

export class ApiError extends Error {
  constructor({ status, code, message, errors }) {
    super(message);
    this.status = status;   // HTTP status
    this.code = code;       // e.g. 'SLOT_CONFLICT' — branch on this, not on message
    this.errors = errors;   // [{ field, message }] for VALIDATION_ERROR
  }
  // { email: 'Please provide a valid email address', ... } for forms
  get fieldErrors() {
    return Array.isArray(this.errors)
      ? Object.fromEntries(this.errors.map((e) => [e.field, e.message]))
      : {};
  }
}

let onSessionExpired = () => {};
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

export async function api(path, { method = 'GET', body, query } = {}) {
  const qs = query
    ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== '' && v !== null))
    : '';
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}${qs}`, {
      method,
      credentials: 'include',                                   // <- sends the HTTP-only cookie
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError({ status: 0, code: 'NETWORK', message: 'Cannot reach the server. Check your connection.' });
  }

  const json = await res.json().catch(() => null);

  if (!res.ok || json?.success === false) {
    const err = new ApiError({ status: res.status, code: json?.code, message: json?.message ?? 'Request failed', errors: json?.errors });
    if (res.status === 401 && ['TOKEN_EXPIRED', 'TOKEN_INVALID', 'TOKEN_REVOKED'].includes(err.code)) onSessionExpired();
    throw err;
  }
  return json; // { success: true, message?, data? }
}
```

Usage: `const { data } = await api('/rooms', { query: { page: 1, search: 'lab' } });`

### Per-resource modules (thin wrappers keep pages clean)
`src/api/rooms.js`
```js
import { api } from './client';
export const listRooms = (query) => api('/rooms', { query }).then((r) => r.data);          // { rooms, pagination }
export const getRoom = (id) => api(`/rooms/${id}`).then((r) => r.data.room);
export const getAvailability = (id, query) => api(`/rooms/${id}/availability`, { query }).then((r) => r.data);
```
`src/api/bookings.js`
```js
import { api } from './client';
export const createBooking = (body) => api('/bookings', { method: 'POST', body }).then((r) => r);       // keep message
export const myBookings = (query) => api('/bookings/my-bookings', { query }).then((r) => r.data);       // { bookings, pagination }
export const getBooking = (id) => api(`/bookings/${id}`).then((r) => r.data.booking);
export const cancelBooking = (id, reason) => api(`/bookings/${id}/cancel`, { method: 'PATCH', body: reason ? { reason } : {} });
```
`src/api/auth.js`
```js
import { api } from './client';
export const register = (body) => api('/auth/register', { method: 'POST', body });
export const verifyEmail = (email, otp) => api('/auth/verify-email', { method: 'POST', body: { email, otp } });
export const resendOtp = (email) => api('/auth/resend-otp', { method: 'POST', body: { email } });
export const login = (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }).then((r) => r.data.user);
export const logout = () => api('/auth/logout', { method: 'POST' });
export const me = () => api('/auth/me').then((r) => r.data.user);
export const forgotPassword = (email) => api('/auth/forgot-password', { method: 'POST', body: { email } });
export const resetPassword = (token, password) => api('/auth/reset-password', { method: 'POST', body: { token, password } });
```

---

## 3. Auth state and protected routes (React Router v6)

`src/auth/AuthContext.jsx`
```jsx
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import * as authApi from '../api/auth';
import { setSessionExpiredHandler } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);   // true until we know whether a session exists

  useEffect(() => {
    authApi.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
    setSessionExpiredHandler(() => setUser(null)); // any 401 TOKEN_* anywhere logs the user out in the UI
  }, []);

  const signIn = useCallback(async (email, password) => {
    const u = await authApi.login(email, password);
    setUser(u);
    return u;
  }, []);
  const signOut = useCallback(async () => { await authApi.logout().catch(() => {}); setUser(null); }, []);

  return <AuthContext.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthContext.Provider>;
}
```
`src/auth/guards.jsx`
```jsx
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function RequireAuth({ roles }) {            // <Route element={<RequireAuth roles={['admin']} />}> ... </Route>
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8 text-center">Loading…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
```
> Hiding an admin page in React is only **usability**. The server enforces the role on every request, so a student who forces the route still gets `403`.

Wrap your app once: `<AuthProvider><RouterProvider … /></AuthProvider>` (or `<BrowserRouter>`), then:
```jsx
<Route element={<RequireAuth />}>
  <Route path="/dashboard" element={<StudentDashboard />} />
  <Route path="/rooms" element={<Rooms />} />
  <Route path="/rooms/:id" element={<RoomDetails />} />
  <Route path="/my-bookings" element={<MyBookings />} />
  <Route path="/scan" element={<QrScanner />} />
  <Route path="/check-in" element={<CheckInPage />} />   {/* the room QR code opens this page */}
</Route>
<Route element={<RequireAuth roles={['admin']} />}>
  <Route path="/admin" element={<AdminDashboard />} />
</Route>
```

---

## 4. Page by page

### 4.1 Login page
| UI | API |
|---|---|
| Submit | `signIn(email, password)` → `POST /auth/login` |
| Success | read `user.role`: `admin` → `/admin`, everyone else → `/dashboard` (or back to `location.state.from`) |

```jsx
try {
  const user = await signIn(email, password);
  navigate(user.role === 'admin' ? '/admin' : (location.state?.from?.pathname ?? '/dashboard'), { replace: true });
} catch (err) {
  if (err.code === 'EMAIL_NOT_VERIFIED') return navigate(`/verify-email?email=${encodeURIComponent(email)}`);
  if (err.code === 'ACCOUNT_DISABLED') return setError('Your account is deactivated. Contact an administrator.');
  if (err.status === 429) return setError('Too many attempts. Please wait a few minutes and try again.');
  setError(err.message);                      // INVALID_CREDENTIALS: "Invalid email or password"
}
```

### 4.2 Registration page (+ OTP, + password reset)
1. Form fields → `register({ fullName, studentId, email, password })`. **Do not send `role`** (public registration is always a student). `studentId` is required.
2. Show field errors from `err.fieldErrors` next to each input; map codes: `EMAIL_TAKEN` → "This email is already registered", `STUDENT_ID_TAKEN` → "This student ID is already registered".
3. On `201` go to the OTP screen: `/verify-email?email=…`. If `data.emailSent === false`, show "We couldn't send the code — tap *Resend*".
4. OTP screen: 6-digit input → `verifyEmail(email, otp)`; success → `/login`. Handle `INVALID_OTP` (wrong/expired), `OTP_ATTEMPTS_EXCEEDED` (force *Resend*). *Resend* → `resendOtp(email)`; disable the button for 60 seconds (the server also enforces it).
5. Forgot password: `forgotPassword(email)` and always show "If an account exists, we sent a link" (the server answers identically either way).
6. Reset page (route `/reset-password`): read the token with `useSearchParams()`, **then remove it from the address bar** (`navigate('/reset-password', { replace: true })` keeping the token in state), submit `resetPassword(token, newPassword)` → on success go to `/login`. `INVALID_RESET_TOKEN` → offer to request a new link.

Password rule to show users: 8+ characters, at least one letter and one number, not a very common password.

### 4.3 Student dashboard
Everything comes from existing endpoints; no special "dashboard" call is needed.

| Widget | Call |
|---|---|
| Welcome name | `useAuth().user.fullName` |
| Upcoming bookings | `GET /bookings/my-bookings?status=pending,approved&dateFrom=<today>&order=asc&limit=5` |
| Counts per status (cards) | one call per status with `limit=1`, read `data.pagination.total`: `…?status=pending&limit=1`, `…?status=approved&limit=1`, … |
| "Next booking" card + countdown | first item of the upcoming list; use `startsAt` (ISO) for the countdown |
| Quick links | `/rooms`, `/my-bookings` |

`<today>` must be the **campus date** `YYYY-MM-DD`. In Bangladesh: `new Date(Date.now() + 6*3600e3).toISOString().slice(0, 10)`.

### 4.4 Room exploration
```jsx
const [filters, setFilters] = useState({ page: 1, limit: 12, search: '', building: '', capacity: '', roomType: '', facilities: '' });
useEffect(() => {
  const handle = setTimeout(() => {                         // debounce the search box
    listRooms(filters).then(setResult).catch(setError);
  }, 300);
  return () => clearTimeout(handle);
}, [filters]);
```
| Filter control | Query parameter |
|---|---|
| Search box | `search` |
| Building dropdown | `building` (exact name) |
| "Fits at least N people" | `capacity=N` |
| Room type chips | `roomType=classroom,laboratory` (comma-separated) |
| Facility checkboxes | `facilities=projector,whiteboard` (room must have **all**) |
| Status | `status=available` |
| Sort | `sort=-capacity` |

Render `result.rooms` as cards: `name`, `roomId` (the code), `building`, `floor`, `capacity`, `facilities`, `image` (may be `null` → show a placeholder), and a badge from `status`/`isBookable` (a room in `maintenance` should show "Under maintenance", not a Book button). Build the pager from `result.pagination` (`page`, `totalPages`, `hasNextPage`, `hasPrevPage`). Room details page: `getRoom(id)` plus the availability widget below.

### 4.5 Booking page
Flow: **pick room → pick date → see free slots → pick start/end → submit.**

1. `getAvailability(room.id, { date })` → draw `availableSlots` as selectable ranges and grey out `occupiedSlots`. If `isBookable` is `false`, show `reason` and no form.
2. Time pickers must use **30-minute steps** inside `operatingHours`.
3. Optional live check while the user adjusts the time: `getAvailability(id, { date, startTime, endTime })` → `requested.isAvailable` / `requested.reason`.
4. Submit:
```js
try {
  const res = await createBooking({
    roomId: room.id,                  // the DATABASE id, not the "CL-101" code
    date, startTime, endTime, purpose, participants: Number(participants),
  });
  toast.success(res.message);         // "Booking confirmed" (teacher/admin) or "…awaiting approval" (student)
  navigate('/my-bookings');
} catch (err) {
  switch (err.code) {
    case 'SLOT_CONFLICT': refetchAvailability(); setError('Someone just booked that time. Please choose another slot.'); break;
    case 'CAPACITY_EXCEEDED': setError(err.message); break;
    case 'ROOM_NOT_BOOKABLE': setError('This room is not available for booking right now.'); break;
    case 'VALIDATION_ERROR': setFieldErrors(err.fieldErrors); break;
    default: setError(err.message);   // INVALID_SLOT_ALIGNMENT, DURATION_EXCEEDED, OUTSIDE_OPERATING_HOURS, BOOKING_IN_PAST, TOO_FAR_AHEAD
  }
}
```
Availability is advisory: another user can take a slot between your check and your submit, and the server is the final judge (`SLOT_CONFLICT`). Never trust the frontend check alone.

### 4.6 My bookings
| UI | API |
|---|---|
| List + status tabs | `myBookings({ status: 'pending,approved', page, limit: 10 })` |
| Date filter | `date=YYYY-MM-DD` or `dateFrom`/`dateTo` |
| Details drawer | `getBooking(id)` → show `statusHistory` as a timeline |
| Cancel button | `cancelBooking(id, reason)` → `PATCH /bookings/:id/cancel`; show only for `pending`/`approved`; after success refetch |
| "Check in" button | for an `approved` booking whose `checkInWindow` is open: send the user to the room's QR scanner (see 4.7). Show the window (`checkInWindow.opensAt`–`closesAt`) and `checkInStatus` (`pending` / `checked_in` / `no_show`). |

Status colours (Tailwind): `pending` amber, `approved` green, `rejected` red, `cancelled` gray, `completed` blue, `no_show` orange. Cancel errors worth friendly text: `CANCELLATION_WINDOW_CLOSED`, `ALREADY_CHECKED_IN`, `BOOKING_COMPLETED`, `STATE_CHANGED` (just refetch).

### 4.7 Room QR check-in (permanent QR code on the door)

**The concept.** Every room has **one permanent QR code**, printed and stuck on its door. There are no per-booking QR codes any more. Scanning it only *identifies the room*; the user must be logged in and must **explicitly confirm** to check in. The QR encodes a link such as `https://yourapp.edu/check-in?roomToken=<random token>`.

**The flow your pages implement**

| Step | Screen | API call |
|---|---|---|
| 1 | **Scanner** inside the website (camera) reads the QR text; or the phone's camera opens the link directly | — extract `roomToken` from the URL |
| 2 | Not logged in? → login page, **keep `roomToken`** and come back to `/check-in?roomToken=…` | see 3 (guards) |
| 3 | `/check-in` page loads: "You are at **Seminar Room 301**, Main Building, floor 3" | `POST /qr/identify-room` `{ roomToken }` |
| 4 | Show the booking the user can check in to now | `GET /qr/eligible-booking?roomToken=…` |
| 5 | User taps **Confirm check-in** | `POST /qr/check-in` `{ roomToken, bookingId }` |
| 6 | Success screen | response `message: "CHECK-IN SUCCESSFUL"` |

**API helpers** (`src/api/qr.js`) — note these three endpoints return `room` / `booking` at the top level, not under `data`:
```js
import { api } from './client';
export const identifyRoom = (roomToken) => api('/qr/identify-room', { method: 'POST', body: { roomToken } }).then((r) => r.room);
export const findEligibleBooking = (roomToken) => api('/qr/eligible-booking', { query: { roomToken } }).then((r) => r.booking);
export const confirmCheckIn = (roomToken, bookingId) => api('/qr/check-in', { method: 'POST', body: { roomToken, bookingId } }).then((r) => r);
```

**The check-in page** (`/check-in`, inside `RequireAuth`; `useSearchParams` reads the token):
```jsx
const [params] = useSearchParams();
const roomToken = params.get('roomToken');
const [state, setState] = useState({ step: 'loading' });

useEffect(() => {
  if (!roomToken) return setState({ step: 'error', message: 'No QR code found. Please scan the code on the room door.' });
  (async () => {
    try {
      const room = await identifyRoom(roomToken);                 // step 3
      try {
        const booking = await findEligibleBooking(roomToken);     // step 4
        setState({ step: 'confirm', room, booking });
      } catch (err) {
        setState({ step: 'noBooking', room, code: err.code, message: err.message, window: err.errors });
      }
    } catch (err) {
      setState({ step: 'error', code: err.code, message: err.message });
    }
  })();
}, [roomToken]);

const onConfirm = async () => {                                   // step 5: ONLY on an explicit tap
  try {
    const res = await confirmCheckIn(roomToken, state.booking.bookingId);
    setState({ step: 'done', message: res.message, booking: res.booking });
  } catch (err) {
    setState((s) => ({ ...s, step: 'noBooking', code: err.code, message: err.message, window: err.errors }));
  }
};
```
Never call `check-in` automatically after a scan; the user must press the button.

**What to show for each error `code`**

| `code` | Message to the user |
|---|---|
| `INVALID_QR` | "This QR code is not valid. If the sign is old, ask an administrator for the new one." |
| `QR_DEACTIVATED` | "This QR code is switched off. Please contact an administrator." |
| `ROOM_UNAVAILABLE` | "This room is currently unavailable (maintenance)." |
| `NO_BOOKING_FOR_ROOM` | "You have no booking for this room today." + link to *Book a room* |
| `BOOKING_NOT_APPROVED` | "Your booking is still waiting for approval." |
| `CHECKIN_NOT_OPEN` | "Check-in opens at …" — format `window.opensAt` in the campus time zone |
| `CHECKIN_WINDOW_CLOSED` | "The check-in window has closed. Your booking was released." |
| `ALREADY_CHECKED_IN` | "You are already checked in." |
| `WRONG_ROOM` | "This booking is for a different room." |
| `FORBIDDEN` | "This booking belongs to someone else." |
| `CHECKIN_CONFLICT` | "Something changed — please try again." |

**Scanner component** (`npm i html5-qrcode`): when it decodes text, parse it as a URL and read `roomToken`, then `navigate('/check-in?roomToken=' + token)`. Accept only your own origin (`new URL(text).origin === window.location.origin`) so the scanner cannot be used to open arbitrary links.

**Rules for the UI**
- **Times come from the server.** The check-in window is decided by the server clock in the campus time zone; do not compare against `new Date()` to decide eligibility. Use `checkInWindow` only to display text or to decide whether to *show* the Check-in button.
- **Window:** by default 10 minutes before the start until 10 minutes after (09:50–10:10 for a 10:00 booking). After that the server marks the booking `no_show` automatically, even if nobody has the website open.
- The room token is **not secret** (it is printed on a door), so it is fine in the URL; but never display it to normal users and never store it.
- Label the feature honestly: it **records a check-in in the system; it does not unlock any door.**

### 4.8 Admin dashboard
| Section | Call |
|---|---|
| Stat cards (rooms, users, bookings, active, pending, available) | `GET /admin/dashboard?days=30` → `data.totals` |
| Utilization gauge | `data.utilization.today.percentage`, `.period.percentage` |
| Charts | `data.breakdown.bookingsByStatus` / `usersByRole` / `roomsByStatus` (e.g. Recharts pie) |
| **Approval queue** | `GET /admin/bookings?status=pending&order=asc` → buttons `PATCH /bookings/:id/approve` and `/reject` (`{ reason }`) |
| Users table | `GET /admin/users?search=&role=&isActive=&page=` · toggle: `PATCH /admin/users/:id/status` with `{ isActive: false }` (**JSON boolean**) · role dropdown: `PATCH /admin/users/:id/role` |
| Security monitor | `GET /admin/security-logs?category=login_failed&page=` + `data.summary` for the headline counters |
| Room analytics | `GET /admin/analytics/rooms?top=5` → `mostBooked`, `leastBooked`, `noShows`, `rooms` |
| Check-in history | `GET /qr/check-ins?result=denied` |
| **Room QR codes** | per room: `GET /admin/rooms/:roomId/qr` → show `qr.image.pngDataUrl` (or render `qr.destinationUrl` with `qrcode.react`) with a **Print** button · `POST …/generate-qr` (rooms without a code) · `POST …/regenerate-qr` (confirm first: the old printed sign stops working) · `PATCH …/qr/status` `{ active }` to switch a code off/on |
| Room CRUD | `POST /rooms`, `PUT /rooms/:id`, `DELETE /rooms/:id` (response `data.action` is `deleted` or `deactivated`) |
| **Maintenance** | see below |

**Maintenance flow (important):** call `PATCH /admin/rooms/:id/maintenance` with `{ status: 'maintenance' }`. If bookings are affected the server answers `409 AFFECTED_BOOKINGS_REQUIRE_DECISION` with `errors.affectedBookings`. Open a dialog that shows the list (`GET /admin/rooms/:id/affected-bookings`) and lets the admin choose **Cancel them (owners are emailed)** or **Keep them**, then repeat the call with `bookingAction: 'cancel'` or `'keep'`. Restore with `{ status: 'available' }`.

Admin-only conflicts to handle: `LAST_ADMIN`, `SELF_MODIFICATION`, `TARGET_NOT_ELIGIBLE`, `ADMIN_GUARD_BUSY` (retry once).

---

## 5. Replacing mock data with real API calls

Do it screen by screen, so the app always works.

1. **Inventory the mocks.** Search your project for `mock`, `dummy`, `fakeData`, hard-coded arrays in `useState([...])`, and files under `src/data/`. Write down each screen's data shape.
2. **Create the `src/api/*` modules** from section 2 and add `VITE_API_URL`.
3. **Add adapters** that convert API objects into the shape your components already use, so components stay untouched. Example (rename fields to match *your* mocks):
```js
// src/api/adapters.js
export const toRoomCard = (r) => ({
  id: r.id, code: r.roomId, name: r.name, building: r.building, floor: r.floor,
  capacity: r.capacity, type: r.roomType, amenities: r.facilities, photo: r.image,
  available: r.isBookable, status: r.status,
});
export const toBookingRow = (b) => ({
  id: b.id, reference: b.bookingId, roomName: b.room?.name, roomCode: b.room?.roomId,
  date: b.date, start: b.startTime, end: b.endTime, purpose: b.purpose,
  attendees: b.participants, status: b.status, startsAt: b.startsAt,
});
```
4. **Swap one screen at a time** behind a flag:
```js
const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
const load = () => (USE_MOCKS ? Promise.resolve(mockRooms) : listRooms(filters).then((d) => d.rooms.map(toRoomCard)));
```
5. **Add the three states every real screen needs:** loading (skeleton/spinner), empty ("No rooms match your filters") and error (show `err.message`; for `429` say "please wait").
6. **Mapping notes**

| Mock habit | Real API |
|---|---|
| numeric/auto ids | 24-char string `id`; use it in URLs and requests |
| one `time: "10:00 - 11:30"` string | separate `startTime` / `endTime` |
| `status: "Pending"` (capitalised) | `pending` — keep a small label map for display |
| client-side filtering of all rooms | send filters as query parameters and use `pagination` |
| client-generated booking ids | `bookingId` (e.g. `BK-LZ3K9A-1F2E3D`) comes from the server |
| role stored on the client | read it from `/auth/me`; never trust a role the client set |

7. **Delete the mock files** once every screen is switched and `VITE_USE_MOCKS` is gone.

---

## 6. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Browser console: *blocked by CORS policy* | `CLIENT_URL` doesn't match the page's exact origin (port! `localhost` vs `127.0.0.1`! trailing slash!). Fix `.env`, restart the backend. |
| Login works but the next request is `401 AUTH_REQUIRED` | Requests are missing `credentials: 'include'` (or axios `withCredentials: true`), or the cookie is blocked cross-site (see 1.3). |
| `403 CORS_BLOCKED` JSON from the API | Same as the first row, seen from the server side. |
| `400 VALIDATION_ERROR` | Show `err.fieldErrors` next to the inputs. |
| `isActive must be true or false` | Send a JSON boolean, not the string `"false"`. |
| Date off by one day | Always send the campus date as `YYYY-MM-DD`; do not send `toISOString()` of a local midnight. |
| `429 RATE_LIMITED` | Read the `Retry-After` header; show a friendly wait message. |
| Slot looked free but `SLOT_CONFLICT` | Normal: someone else booked it first. Refetch availability. |
| Session suddenly ends | Sessions last 24 h; on `TOKEN_EXPIRED` redirect to login (the client above does this). |
