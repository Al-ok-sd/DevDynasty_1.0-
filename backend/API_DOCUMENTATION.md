# Sentinel API Documentation

Backend for the Presidency University room-booking platform. This document describes **every** endpoint (46), with authentication, request, response and error details. It is checked automatically against the real route files by `npm run audit:routes`.

- [Conventions](#conventions) · [Common errors](#common-errors) · [Rate limits](#rate-limits) · [Data objects](#data-objects)
- [Health](#health) · [Authentication](#authentication-endpoints) · [Rooms](#room-endpoints) · [Bookings](#booking-endpoints) · [Academic scheduling](#academic-scheduling-endpoints) · [QR check-in](#qr-check-in-endpoints) · [Admin](#admin-endpoints)

## Endpoint index

| # | Method | URL | Auth | Purpose |
|---|---|---|---|---|
| 1 | GET | `/api/health` | none | Health check |
| 2 | POST | `/api/auth/register` | none (admin to assign roles) | Create account |
| 3 | POST | `/api/auth/verify-email` | none | Verify email with OTP |
| 4 | POST | `/api/auth/resend-otp` | none | Resend OTP |
| 5 | POST | `/api/auth/login` | none | Log in |
| 6 | POST | `/api/auth/logout` | optional | Log out |
| 7 | GET | `/api/auth/me` | any user | Current user |
| 8 | PATCH | `/api/auth/profile` | any user | Update display name |
| 9 | PATCH | `/api/auth/change-password` | any user | Change password and revoke current session |
| 10 | POST | `/api/auth/forgot-password` | none | Request reset link |
| 11 | POST | `/api/auth/reset-password` | none | Set a new password |
| 12 | GET | `/api/rooms` | public | List/search rooms |
| 13 | GET | `/api/rooms/:id` | public | Room details |
| 14 | GET | `/api/rooms/:id/availability` | public | Free/occupied slots |
| 15 | POST | `/api/rooms` | admin | Create room (gets its own QR code) |
| 16 | PUT | `/api/rooms/:id` | admin | Update room |
| 17 | DELETE | `/api/rooms/:id` | admin | Delete / deactivate room |
| 18 | POST | `/api/bookings` | any user | Create booking |
| 19 | GET | `/api/bookings/my-bookings` | any user | My bookings |
| 20 | GET | `/api/bookings` | admin | All bookings |
| 21 | POST | `/api/bookings/maintenance/run` | admin | Run the no-show job now |
| 22 | GET | `/api/bookings/:id` | owner or admin | Booking details |
| 23 | PATCH | `/api/bookings/:id/cancel` | owner or admin | Cancel booking |
| 24 | PATCH | `/api/bookings/:id/approve` | admin | Approve booking |
| 25 | PATCH | `/api/bookings/:id/reject` | admin | Reject booking |
| 26 | POST | `/api/qr/identify-room` | any user | Scanned room QR → room |
| 27 | GET | `/api/qr/eligible-booking` | any user | My bookings eligible for check-in here |
| 28 | POST | `/api/qr/check-in` | booking owner | Confirm presence (check in) |
| 29 | GET | `/api/qr/check-ins` | admin | Check-in attempt history |
| 30 | GET | `/api/admin/dashboard` | admin | Dashboard statistics |
| 31 | GET | `/api/admin/users` | admin | List users |
| 32 | GET | `/api/admin/users/:id` | admin | User details |
| 33 | PATCH | `/api/admin/users/:id/status` | admin | Activate/deactivate user |
| 34 | PATCH | `/api/admin/users/:id/role` | admin | Change user role |
| 35 | GET | `/api/admin/bookings` | admin | Bookings (admin view) |
| 36 | GET | `/api/admin/security-logs` | admin | Security monitoring |
| 37 | GET | `/api/admin/analytics/rooms` | admin | Room analytics |
| 38 | GET | `/api/admin/rooms/:id/affected-bookings` | admin | Bookings hit by maintenance |
| 39 | PATCH | `/api/admin/rooms/:id/maintenance` | admin | Start/end room maintenance |
| 40 | POST | `/api/admin/rooms/:roomId/generate-qr` | admin | Generate a room's permanent QR code |
| 41 | POST | `/api/admin/rooms/:roomId/regenerate-qr` | admin | Replace a room's QR code |
| 42 | GET | `/api/admin/rooms/:roomId/qr` | admin | Get a room's QR code (for printing) |
| 43 | PATCH | `/api/admin/rooms/:roomId/qr/status` | admin | Activate/deactivate a room's QR code |
| 44 | GET | `/api/academic` | signed-in user | Current campus academic timetable |
| 45 | POST | `/api/academic/actions/:action` | signed-in user | Create or update academic scheduling data |
| 46 | GET | `/api/cron/booking-maintenance` | Vercel Cron secret | Scheduled booking maintenance |

---

## Conventions

**Base URL:** `http://localhost:5000/api` (development). All bodies are JSON (`Content-Type: application/json`), max **10 KB**.

**Success envelope**
```json
{ "success": true, "message": "optional text", "data": { } }
```

**Error envelope** (every error, without exception)
```json
{ "success": false, "message": "Human-readable text", "code": "MACHINE_READABLE_CODE", "errors": [ { "field": "email", "message": "…" } ] }
```
`code` and `errors` appear only when relevant. `errors` is an array of `{field, message}` for `VALIDATION_ERROR`; a few business errors use an object (documented where it happens). A `stack` field is included **only** when `NODE_ENV=development`. Branch on `code`, not on `message`.

**Exception to the envelope:** the three room-QR check-in endpoints (`/api/qr/identify-room`, `/api/qr/eligible-booking`, `/api/qr/check-in`) return `room` / `booking` at the **top level** (next to `success`), exactly as specified for the frontend. Their errors still use the standard error envelope.

**Time and time zone:** every date, time and check-in window is decided by the **server clock** in the configured campus time zone (`TIMEZONE`, default `Asia/Dhaka`), never by the user's device. Booking `date`/`startTime`/`endTime` are campus-local; `startsAt`, `endsAt`, `checkedInAt` and window times are UTC ISO strings.

**Authentication** — two equivalent ways to send the session:
1. **HTTP-only cookie** `campusspace_token` (set by `/auth/login`; the browser sends it automatically when you use `credentials: 'include'`). *Recommended for the web app.*
2. **Bearer header** `Authorization: Bearer <token>` (the token is also returned in the login response body).

The user's **role is always read from the database**, never from the token. Sessions last 24 h by default (`JWT_EXPIRES_IN`) and there is no refresh token: when you get `TOKEN_EXPIRED`, send the user to the login page.

**Formats**

| Thing | Format |
|---|---|
| IDs | 24-character MongoDB ObjectId string. Invalid IDs return `400` before any lookup. |
| Date | `YYYY-MM-DD` (campus calendar day) |
| Time | `HH:mm`, 24-hour, on 30-minute boundaries for bookings (`09:00`, `09:30`) |
| Timestamps | ISO-8601 UTC strings |
| Lists | `?page=1&limit=20` → `data.pagination` |

**Pagination object**
```json
{ "page": 1, "limit": 10, "total": 23, "totalPages": 3, "hasNextPage": true, "hasPrevPage": false }
```

**Two different "room IDs":** `room.id` is the database ID (use it in URLs and in `roomId` of booking requests). `room.roomId` is the human-readable code such as `CL-101` (for display/search). In booking responses, `booking.roomId` is the database ID and `booking.room.roomId` is the code.

## Common errors

| HTTP | `code` | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid input; see `errors[]`. Also returned for malformed JSON. |
| 401 | `AUTH_REQUIRED` | No credentials sent |
| 401 | `TOKEN_INVALID` | Bad signature / unknown user / password changed since login |
| 401 | `TOKEN_EXPIRED` | Session expired — log in again |
| 401 | `TOKEN_REVOKED` | Token was logged out |
| 403 | `FORBIDDEN` | Logged in but not allowed (role or ownership) |
| 403 | `ACCOUNT_DISABLED` | Account deactivated by an administrator |
| 403 | `CORS_BLOCKED` / `ORIGIN_NOT_ALLOWED` | Request came from an origin that is not `CLIENT_URL` |
| 404 | — | Unknown route, or `*_NOT_FOUND` for a missing record |
| 413 | — | Body larger than 10 KB |
| 429 | `RATE_LIMITED` | Too many requests; see `Retry-After` / `RateLimit` headers |
| 500 | — | Unexpected error; message is always `Internal Server Error` outside development |

These apply to every endpoint below and are not repeated except where an endpoint adds its own codes.

## Rate limits

Limits are per IP unless stated. Raise the IP-based ones (`RATE_LIMIT_*` in `.env`) if many users share one public IP.

| Endpoint | Limit |
|---|---|
| All `/api` | 1000 / 15 min |
| Register | 30 / hour |
| Login | 10 failed / 15 min per IP **+ email**; 100 failed / 15 min per IP |
| Verify email | 10 / 15 min per IP + email |
| Resend OTP, Forgot password | 5 / hour per IP + email |
| Reset password | 10 / hour |
| Create booking | 30 / hour per user |
| All `/api/qr` endpoints | 120 / 15 min per user |
| Admin writes (status, role, maintenance) | 60 / 15 min per admin |

## Data objects

**User**
```json
{ "id": "66f…", "fullName": "Rahim Uddin", "studentId": "STU-2026-001", "email": "rahim@example.com",
  "role": "student", "isEmailVerified": true, "isActive": true, "createdAt": "2026-11-29T08:00:00.000Z" }
```
`role` ∈ `student | teacher | club_moderator | admin`. `studentId` is `null` for non-students. Password data is never returned.

**Room**
```json
{ "id": "66f…", "roomId": "CL-101", "number": "101", "name": "Computer Lab 1", "building": "Main Building", "floor": 1, "capacity": 40,
  "area": 90, "requiresApproval": false,
  "roomType": "laboratory", "facilities": ["projector", "air conditioning"], "description": "…", "image": "https://…" ,
  "status": "available", "isBookable": true, "createdAt": "…", "updatedAt": "…" }
```
`roomType` ∈ `classroom | laboratory | seminar_room | conference_room | meeting_room | auditorium | study_pod`; `status` ∈ `available | maintenance | inactive`. `image` may be `null`; `number`, `area`, and `requiresApproval` may be empty/defaulted for legacy rooms.

**Booking**
```json
{ "id": "66f…", "bookingId": "BK-LZ3K9A-1F2E3D", "roomId": "66f…",
  "room": { "id": "66f…", "roomId": "CL-101", "name": "Computer Lab 1", "building": "Main Building", "floor": 1,
            "capacity": 40, "roomType": "laboratory", "status": "available", "image": null },
  "userId": "66f…", "user": { "id": "…", "fullName": "…", "email": "…", "studentId": "…", "role": "student" },
  "date": "2026-12-01", "startTime": "10:00", "endTime": "11:30",
  "startsAt": "2026-12-01T04:00:00.000Z", "endsAt": "2026-12-01T05:30:00.000Z",
  "purpose": "Group project meeting", "participants": 12, "status": "pending",
  "checkInStatus": "pending", "checkInWindow": { "opensAt": "2026-12-01T03:50:00.000Z", "closesAt": "2026-12-01T04:10:00.000Z" },
  "checkedInAt": null, "approvedAt": null, "rejectedAt": null, "rejectionReason": null,
  "cancelledAt": null, "cancellationReason": null,
  "statusHistory": [ { "status": "pending", "changedAt": "…", "note": "Booking request submitted" } ],
  "createdAt": "…", "updatedAt": "…" }
```
`status` ∈ `pending | approved | rejected | cancelled | completed | no_show`. `checkInStatus` ∈ `pending | checked_in | no_show`; `checkInWindow` is when the booking can be checked in (default: 10 minutes before the start until 10 minutes after). `room` is present when the room was populated (all booking endpoints). `user` appears **only in admin views**. `statusHistory[].changedBy` (user ID or `null` = system) appears only in admin views.

---

## Health

### GET /api/health
**Auth:** none · Returns `200` only when MongoDB is connected; returns `503` while the database is unavailable.
**Success `200`:**
```json
{ "success": true, "message": "Sentinel API is operational", "data": { "database": "connected" } }
```
**Unavailable `503`:**
```json
{ "success": false, "message": "Sentinel API is unavailable", "data": { "database": "disconnected" } }
```

---

## Authentication endpoints

### POST /api/auth/register
**Auth:** none. Creating an account with any role other than `student` requires an **admin** session (cookie or Bearer). Public requests always create students.

**Body**

| Field | Rules |
|---|---|
| `fullName` | required, 2–100 chars, letters/spaces/`.`/`'`/`-` |
| `studentId` | **required when role is student**; 4–20 chars `A-Z a-z 0-9 -` (stored upper-case) |
| `email` | required, valid email, stored lower-case. If `ENFORCE_UNIVERSITY_EMAIL=true`, must use a configured university domain |
| `password` | required, 8–72 bytes, at least one letter and one number, not a very common password |
| `role` | optional; default `student`; other roles admin-only |

```json
{ "fullName": "Rahim Uddin", "studentId": "STU-2026-001", "email": "rahim@example.com", "password": "Passw0rdTest" }
```
Unknown fields (e.g. `isActive`) are ignored.

**Success `201`**
```json
{ "success": true, "message": "Account created. A verification code has been sent to your email.",
  "data": { "user": { "id": "…", "role": "student", "isEmailVerified": false, "…": "…" }, "emailSent": true, "emailVerificationRequired": true } }
```
In `NODE_ENV=development`, account creation skips email verification: the user is immediately verified, `emailVerificationRequired` and `emailSent` are `false`, and the user may sign in. In test and production environments, verification remains required. If the email could not be sent the account still exists: `emailSent` is `false`; use *resend OTP*.

**Errors:** `400 VALIDATION_ERROR` · `403 FORBIDDEN` (non-admin asked for a privileged role) · `409 EMAIL_TAKEN` · `409 STUDENT_ID_TAKEN` · `429`.

### POST /api/auth/verify-email
**Auth:** none · **Body:** `{ "email": "rahim@example.com", "otp": "123456" }` (`otp` = exactly 6 digits).
The code expires after 10 minutes, allows 5 attempts, and works once.

**Success `200`:** `{ "success": true, "message": "Email verified successfully. You can now log in.", "data": { "user": { … } } }`

**Errors:** `400 INVALID_OTP` (wrong, expired, already used, or unknown email — deliberately indistinguishable) · `429 OTP_ATTEMPTS_EXCEEDED` (request a new code) · `429 RATE_LIMITED`.

### POST /api/auth/resend-otp
**Auth:** none · **Body:** `{ "email": "rahim@example.com" }`
**Success `200`** (always the same, whether or not the account exists):
`{ "success": true, "message": "If the account exists and is not yet verified, a new code has been sent." }`
A 60-second cooldown applies per account (silently). **Errors:** `400`, `429`.

### POST /api/auth/login
**Auth:** none · **Body:** `{ "email": "rahim@example.com", "password": "Passw0rdTest" }`

**Success `200`** — also sets the HTTP-only cookie (`Set-Cookie: campusspace_token=…; HttpOnly; SameSite=Lax`)
```json
{ "success": true, "message": "Login successful",
  "data": { "user": { "id": "…", "fullName": "…", "role": "student", "…": "…" }, "token": "eyJhbGciOi…", "expiresAt": "2026-11-30T08:00:00.000Z" } }
```
**Errors:** `400` · `401 INVALID_CREDENTIALS` (same message for wrong password and unknown email) · `403 EMAIL_NOT_VERIFIED` (show the OTP screen) · `403 ACCOUNT_DISABLED` · `429 RATE_LIMITED`.

### POST /api/auth/logout
**Auth:** optional (if a valid session is sent, its token is revoked immediately). **Body:** none.
**Success `200`:** `{ "success": true, "message": "Logged out successfully" }` — always succeeds, and clears the cookie.

### GET /api/auth/me
**Auth:** any logged-in user. **Success `200`:** `{ "success": true, "data": { "user": { … } } }`
**Errors:** `401` codes, `403 ACCOUNT_DISABLED`.

### PATCH /api/auth/profile
**Auth:** any logged-in user · **Body:** `{ "fullName": "Rahim Uddin" }`
Only the display name is editable. The server validates and returns the updated public user object.

### PATCH /api/auth/change-password
**Auth:** any logged-in user · **Body:** `{ "currentPassword": "OldPassw0rd", "password": "NewPassw0rd99" }`
The current password is verified, the new password is bcrypt-hashed, and all existing sessions including the current one are invalidated. Sign in again after a successful change.
**Errors:** `400 INVALID_CURRENT_PASSWORD` or `400 VALIDATION_ERROR` · `401`.

### POST /api/auth/forgot-password
**Auth:** none · **Body:** `{ "email": "rahim@example.com" }`
**Success `200`** (identical for unknown emails): `{ "success": true, "message": "If an account exists for this email, a password reset link has been sent." }`
The email contains `CLIENT_URL` + `PASSWORD_RESET_PATH` (default `/reset-password`) + `?token=<64 hex chars>`. The link is valid 30 minutes and single-use. **Errors:** `400`, `429`.

### POST /api/auth/reset-password
**Auth:** none · **Body:** `{ "token": "<64 hex chars from the link>", "password": "NewPassw0rd99" }` (same password rules as registration)
**Success `200`:** `{ "success": true, "message": "Password reset successful. Please log in with your new password." }` — all older sessions stop working.
**Errors:** `400 VALIDATION_ERROR` · `400 INVALID_RESET_TOKEN` (unknown, expired or already used) · `429`.

---

## Room endpoints

Room catalogue and availability reads are public so visitors can browse before signing in. Management writes require an admin session. Non-admins never see `inactive` rooms (they are omitted from lists and return `404`).

### GET /api/rooms
**Auth:** any user.

| Query | Meaning |
|---|---|
| `page`, `limit` | default 1 / 10, `limit` ≤ 50 |
| `search` | matches name, room code or building (case-insensitive, literal text) |
| `building` | exact building name (case-insensitive) |
| `capacity` | rooms that fit **at least** this many people · `maxCapacity` = upper bound |
| `roomType` | one or more, comma-separated: `classroom,laboratory` |
| `status` | one or more, comma-separated: `available,maintenance` |
| `facilities` | comma-separated; a room must have **all** of them: `projector,whiteboard` |
| `sort` | `name`, `roomId`, `building`, `floor`, `capacity`, `createdAt`; prefix `-` to reverse |

**Success `200`:** `{ "success": true, "data": { "rooms": [ Room, … ], "pagination": { … } } }`
**Errors:** `400 VALIDATION_ERROR` (unknown filter values, `limit` > 50, …).

### GET /api/rooms/:id
**Auth:** any user. **Success `200`:** `{ "success": true, "data": { "room": Room } }`
**Errors:** `400` (invalid ID) · `404 ROOM_NOT_FOUND`.

### GET /api/rooms/:id/availability
**Auth:** any user. Pending/approved bookings and active academic classes block time. Maintenance and inactive rooms are never bookable.

| Query | Rules |
|---|---|
| `date` | required, `YYYY-MM-DD` |
| `startTime`, `endTime` | optional, but only together; checks one specific window |

**Success `200`**
```json
{ "success": true, "data": {
  "room": { "id": "…", "roomId": "CL-101", "name": "Computer Lab 1", "status": "available" },
  "date": "2026-12-01", "campusToday": "2026-12-01", "campusTime": "09:15", "campusTimezone": "Asia/Dhaka",
  "operatingHours": { "open": "08:00", "close": "20:00" },
  "bookingPolicy": { "slotMinutes": 30, "maxDurationMinutes": 240, "maxAdvanceDays": 30 },
  "isBookable": true, "reason": null,
  "availableSlots": [ { "startTime": "08:00", "endTime": "10:00" }, { "startTime": "12:00", "endTime": "20:00" } ],
  "occupiedSlots": [ { "startTime": "10:00", "endTime": "12:00", "status": "approved", "kind": "booking" },
                     { "startTime": "13:00", "endTime": "14:00", "status": "academic", "kind": "academic", "courseCode": "CSE 2203" } ],
  "requested": { "startTime": "10:00", "endTime": "11:30", "isAvailable": false,
                 "reason": "Time slot overlaps with an existing booking",
                 "conflicts": [ { "startTime": "10:00", "endTime": "12:00", "status": "approved" } ] } } }
```
`requested` appears only when both times were sent. For a room in maintenance: `isBookable: false`, `reason` explains why, `availableSlots: []`. Admins additionally get `bookingId` in each occupied booking slot. **This is advisory only** — the booking endpoint re-validates everything.
**Errors:** `400` (invalid ID/date/time) · `404 ROOM_NOT_FOUND`.

### POST /api/rooms
**Auth:** admin.

| Field | Rules |
|---|---|
| `name` | required, 2–100 |
| `roomId` | required code, 2–20 chars `A-Z 0-9 -` (stored upper-case), unique |
| `building` | required, 1–100 |
| `floor` | required integer 0–100 |
| `capacity` | required integer 1–1000 |
| `number` | optional, up to 10 chars |
| `area` | optional number 0–2000 m² |
| `requiresApproval` | optional boolean, default `false` |
| `roomType` | required enum |
| `facilities` | optional array (≤ 30 strings, each ≤ 50); trimmed, lower-cased, de-duplicated |
| `description` | optional, ≤ 1000 |
| `image` | optional `http(s)` URL, or `null`/`""` for none |
| `status` | optional, default `available` |

```json
{ "name": "Computer Lab 1", "roomId": "CL-101", "building": "Main Building", "floor": 1, "capacity": 40,
  "roomType": "laboratory", "facilities": ["Projector", "Air Conditioning"], "description": "General-purpose lab" }
```
**Success `201`:** `{ "success": true, "message": "Room created successfully", "data": { "room": Room } }`
Every room automatically receives its own permanent QR identity when it is created; an administrator retrieves it with [`GET /api/admin/rooms/:roomId/qr`](#get-apiadminroomsroomidqr). The identity is never part of any `Room` object.
**Errors:** `400` · `403` · `409 ROOM_ID_TAKEN` · `409 ROOM_NAME_TAKEN` (same name in the same building).

### PUT /api/rooms/:id
**Auth:** admin. Send **any subset** of the fields above (partial update; omitted fields keep their value). `image: null` removes the image.
**Success `200`:** `{ "success": true, "message": "Room updated successfully", "data": { "room": Room, "upcomingActiveBookings": 0 } }`
**Errors:** `400 NO_FIELDS` (empty body) · `400` · `403` · `404` · `409` (duplicates) · `409 AFFECTED_CLASSES_REQUIRE_DECISION` — upcoming classes must be rescheduled or cancelled before taking a room out of service · `409 AFFECTED_BOOKINGS_REQUIRE_DECISION` — moving a room to `maintenance`/`inactive` while upcoming pending/approved bookings exist is refused (`errors: { "affectedBookings": n }`); use `PATCH /api/admin/rooms/:id/maintenance`.

### DELETE /api/rooms/:id
**Auth:** admin. A room with booking or academic scheduling history is **deactivated** (`status: inactive`) so records stay intact. A room with upcoming bookings or classes cannot be deleted.
**Success `200`:** `{ "success": true, "message": "Room deleted successfully" | "Room has booking history, so it was deactivated instead of deleted", "data": { "action": "deleted" | "deactivated", "room": Room } }`
**Errors:** `403` · `404` · `409 ROOM_HAS_ACTIVE_BOOKINGS` (pending/approved bookings from today on — cancel them first) · `409 ROOM_HAS_ACTIVE_CLASSES` (reschedule or cancel the upcoming classes first).

---

## Booking endpoints

**Booking rules** (all configurable in `.env`; defaults shown): operating hours `08:00–20:00`; times on 30-minute boundaries; maximum duration 240 minutes; at most 30 days ahead; start must be in the future; participants ≤ room capacity. Pending/approved bookings and active academic classes hold a room's time. Initial status follows the approval policy: **student / club_moderator → `pending`**, **teacher / admin → `approved`** (`BOOKING_AUTO_APPROVE_ROLES`).

### POST /api/bookings
**Auth:** any user.

| Field | Rules |
|---|---|
| `roomId` | required, the room's **database ID** (`room.id`) |
| `date` | required `YYYY-MM-DD` |
| `startTime`, `endTime` | required `HH:mm`, `endTime` > `startTime`, 30-minute boundaries |
| `purpose` | required, 3–500 chars |
| `participants` | required integer 1–1000 |

```json
{ "roomId": "66f1a2b3c4d5e6f708192a3b", "date": "2026-12-01", "startTime": "10:00", "endTime": "11:30",
  "purpose": "Group project meeting", "participants": 12 }
```
**Success `201`** — `message` is `"Booking request submitted and is awaiting approval"` (pending) or `"Booking confirmed"` (approved)
```json
{ "success": true, "message": "Booking request submitted and is awaiting approval", "data": { "booking": { "…": "Booking object, status pending" } } }
```
**Errors**

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | malformed fields |
| 400 | `INVALID_TIME_RANGE`, `INVALID_SLOT_ALIGNMENT`, `DURATION_EXCEEDED`, `OUTSIDE_OPERATING_HOURS`, `BOOKING_IN_PAST`, `TOO_FAR_AHEAD` | time rules |
| 400 | `CAPACITY_EXCEEDED` | more participants than the room holds |
| 404 | `ROOM_NOT_FOUND` | unknown room (or inactive room, for non-admins) |
| 409 | `ROOM_NOT_BOOKABLE` | room under maintenance / inactive |
| 409 | `SLOT_CONFLICT` | any part of the time is already taken — **safe under simultaneous requests**; exactly one request wins |
| 409 | `ACADEMIC_CONFLICT` | the requested time overlaps an active campus class |
| 429 | `RATE_LIMITED` | more than 30 bookings per hour |

### GET /api/bookings/my-bookings
**Auth:** any user. Always returns **only the caller's** bookings (any `userId` parameter is ignored).

| Query | Meaning |
|---|---|
| `page`, `limit` | default 1 / 10, `limit` ≤ 50 |
| `status` | comma-separated: `pending,approved` |
| `date` | exact day · or `dateFrom` / `dateTo` for a range |
| `roomId` | database ID |
| `order` | `desc` (default, newest first) or `asc` |

**Success `200`:** `{ "success": true, "data": { "bookings": [ Booking, … ], "pagination": { … } } }`

### GET /api/bookings
**Auth:** admin. Same filters as above plus `userId` (database ID) and `search` (booking ID prefix such as `BK-LZ3`). Bookings include `user` and `statusHistory[].changedBy`.
**Success `200`:** same shape as *my-bookings*. **Errors:** `400`, `403`.

### POST /api/bookings/maintenance/run
**Auth:** admin. Runs the housekeeping job immediately. On a long-running server, it also runs automatically at the configured interval; on Vercel, a scheduled function runs it daily instead: approved bookings that were not checked in before their check-in deadline become `no_show` (`checkInStatus: no_show`) and their reserved time is released; checked-in bookings that ended become `completed`; pending requests whose start passed are rejected as expired; orphaned slot claims are released.
**Success `200`:** `{ "success": true, "message": "Booking maintenance completed", "data": { "completed": 0, "noShows": 2, "expiredPending": 1, "orphanSlotsReleased": 0 } }`

### GET /api/cron/booking-maintenance
**Auth:** Vercel Cron's `Authorization: Bearer <CRON_SECRET>` header. This endpoint is for the scheduled job, not frontend use. On Vercel Hobby it runs once daily, around midnight in Asia/Dhaka; booking status changes may be delayed until then.
**Success `200`:** same summary as `POST /api/bookings/maintenance/run`. **Errors:** `401 CRON_UNAUTHORIZED`, `503 CRON_NOT_CONFIGURED`.

### GET /api/bookings/:id
**Auth:** the booking's owner, or an admin. Admins also receive `user` details.
**Success `200`:** `{ "success": true, "data": { "booking": Booking } }`
**Errors:** `400` (invalid ID) · `403 FORBIDDEN` (someone else's booking; logged as unauthorized access) · `404 BOOKING_NOT_FOUND`.

### PATCH /api/bookings/:id/cancel
**Auth:** the booking's owner, or an admin. **Body (optional):** `{ "reason": "Meeting postponed" }` (≤ 300 chars).
Releases the reserved time immediately. Owners can cancel until the start time (`BOOKING_CANCEL_CUTOFF_MINUTES`); admins are not bound by that cut-off.
**Success `200`:** `{ "success": true, "message": "Booking cancelled. The reserved time has been released.", "data": { "booking": Booking } }`

| HTTP | `code` | When |
|---|---|---|
| 403 | `FORBIDDEN` | not your booking |
| 404 | `BOOKING_NOT_FOUND` | |
| 409 | `BOOKING_COMPLETED` | completed bookings cannot be cancelled |
| 409 | `BOOKING_NOT_CANCELLABLE` | already cancelled / rejected / no_show |
| 409 | `ALREADY_CHECKED_IN` | user is already using the room |
| 409 | `CANCELLATION_WINDOW_CLOSED` | owner tried after the cut-off |
| 409 | `STATE_CHANGED` | someone changed it at the same moment — refresh |

### PATCH /api/bookings/:id/approve
**Auth:** admin. Moves a **pending** booking to `approved`.
**Success `200`:** `{ "success": true, "message": "Booking approved", "data": { "booking": Booking } }`
**Errors:** `403` · `404` · `409 INVALID_STATUS` (not pending) · `409 ROOM_NOT_BOOKABLE` (room is now in maintenance) · `409 ACADEMIC_CONFLICT` (class now reserves the room) · `409 BOOKING_EXPIRED` (start time passed) · `409 STATE_CHANGED`.

### PATCH /api/bookings/:id/reject
**Auth:** admin. **Body (optional):** `{ "reason": "Room reserved for an exam" }`. Moves a **pending** booking to `rejected` and releases its time.
**Success `200`:** `{ "success": true, "message": "Booking rejected. The reserved time has been released.", "data": { "booking": Booking } }`
**Errors:** `403` · `404` · `409 INVALID_STATUS` · `409 STATE_CHANGED`.

---

## Academic scheduling endpoints

The academic store is persisted in MongoDB. It starts empty; the former browser-local sample timetable is not copied into the database. Schedule changes and regular booking/room-status changes share a server lock and recheck conflicts before writing.

### GET /api/academic
**Auth:** any signed-in user. Returns the current store and revision used for optimistic concurrency.

**Success `200`:**
```json
{ "success": true, "data": {
  "store": { "version": 1, "semesters": [], "schedules": [], "occurrences": [] },
  "revision": 0, "campusNow": "2026-11-30T21:45:00"
} }
```

### POST /api/academic/actions/:action
**Auth:** any signed-in user; each action enforces its own role/ownership rules. Administrators manage semesters and recurring schedules. Teachers may cancel only their own upcoming class occurrence. Supported actions: `createSemester`, `updateSemester`, `setSemesterStatus`, `createSchedule`, `updateSchedule`, `setScheduleStatus`, `cancelSchedule`, `cancelOccurrenceByTeacher`, `cancelOccurrenceByAdmin`, `changeOccurrenceRoom`, `rescheduleOccurrence`, `assignSubstitute`.

**Body:** `{ "args": { ...action-specific fields... }, "revision": 0 }`. Use the latest revision from `GET /api/academic`; the server rejects stale writes rather than overwriting another administrator's changes.

**Success `200`:** `{ "success": true, "message": "...", "data": { "result": { ... }, "store": { ... }, "revision": 1, "campusNow": "..." } }`.

**Errors:** `400 VALIDATION_ERROR` / `ACADEMIC_VALIDATION_FAILED` · `401` · `403 FORBIDDEN` · `409 ACADEMIC_STATE_CHANGED` (reload before retry) · `409` for class/booking conflicts · `413 ACADEMIC_STORE_LIMIT` if the store exceeds 8 MiB.

Active, non-cancelled occurrences of active schedules reserve their effective room/date/time. These reservations appear in room availability and prevent conflicting bookings, schedule edits, room deactivation, and room maintenance. A schedule or class with a conflict must be changed/cancelled before the conflicting operation can proceed.

---

## QR check-in endpoints

> **This is a software-based check-in system.** A successful check-in records the user's presence in the database. It does **not** control any physical lock or door.

**How it works (permanent room QR codes).** Every room has **one permanent QR code**, printed and attached to its door. It encodes an opaque link such as `https://<frontend>/check-in?roomToken=<random token>`; the token contains no room, booking or personal data. A user scans it with the camera scanner inside the Sentinel website, and the frontend then:

1. extracts `roomToken` and sends the user to **log in** if they are not logged in (**scanning alone never confirms attendance**);
2. `POST /api/qr/identify-room` → shows which room this is;
3. `GET /api/qr/eligible-booking` → finds the user's booking for this room that can be checked in right now;
4. the user taps **Confirm** → `POST /api/qr/check-in` (the server re-verifies everything).

**Check-in window (server time, campus time zone):** from `CHECKIN_EARLY_MINUTES` (default **10**) before the booking's start until `CHECKIN_GRACE_MINUTES` (default **10**) after it. A 10:00–12:00 booking can be checked in from 09:50 to 10:10. After the deadline an automatic background job (every minute) marks the booking `no_show`, sets `checkInStatus: no_show`, and releases its reserved time.

All three endpoints require login. Replay/duplicate check-ins are impossible: the booking can be checked in exactly once, enforced by one atomic database update.

### POST /api/qr/identify-room
**Auth:** any logged-in user. **Body:** `{ "roomToken": "<token from the scanned link>" }` (text, 1–200 chars).
Validates the QR identity, confirms it is active and that the room is usable. **No booking information is revealed.**

**Success `200`**
```json
{ "success": true, "room": { "id": "66f1a2b3c4d5e6f708192a3b", "name": "Seminar Room 301", "building": "Main Building", "floor": 3 } }
```
**Errors**

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | missing / non-text `roomToken` |
| 404 | `INVALID_QR` | unknown, malformed, or **replaced** (regenerated) QR code |
| 403 | `QR_DEACTIVATED` | an administrator deactivated this QR code |
| 409 | `ROOM_UNAVAILABLE` | room under maintenance or inactive |
| 401 / 429 | | not logged in / rate limited |

### GET /api/qr/eligible-booking
**Auth:** any logged-in user. **Query:** `roomToken` (required). Looks only at the **caller's own** bookings for **this** room **today**.

Returns the booking that is approved, not yet checked in, and whose check-in window is open **now**.

**Success `200`**
```json
{ "success": true,
  "booking": { "id": "66f…", "bookingId": "BK-LZ3K9A-1F2E3D",
               "room": { "id": "66f…", "name": "Seminar Room 301", "building": "Main Building", "floor": 3 },
               "date": "2026-11-29", "startTime": "10:00", "endTime": "12:00", "purpose": "Thesis defence rehearsal", "participants": 8,
               "checkInStatus": "pending",
               "checkInWindow": { "opensAt": "2026-11-29T03:50:00.000Z", "closesAt": "2026-11-29T04:10:00.000Z", "timezone": "Asia/Dhaka" } } }
```
**Errors** (besides the QR errors above: `INVALID_QR`, `QR_DEACTIVATED`, `ROOM_UNAVAILABLE`)

| HTTP | `code` | Meaning for the user |
|---|---|---|
| 404 | `NO_BOOKING_FOR_ROOM` | no booking of yours for this room today (a booking for another room or day does not count) |
| 409 | `BOOKING_NOT_APPROVED` | your booking is still waiting for approval |
| 409 | `CHECKIN_NOT_OPEN` | too early; `errors: { "opensAt", "closesAt" }` (UTC ISO) |
| 409 | `CHECKIN_WINDOW_CLOSED` | deadline passed (or already marked `no_show`) |
| 409 | `ALREADY_CHECKED_IN` | you already checked in |

### POST /api/qr/check-in
**Auth:** any logged-in user — but only the **booking's owner** can succeed.

| Field | Rules |
|---|---|
| `roomToken` | required, from the scanned QR link |
| `bookingId` | required: the booking code (`BK-…`, as returned by the booking endpoints) **or** its database ID |

```json
{ "roomToken": "Xk3v9QmZr1Lp0aTn7YbWc2HdEf4GhJ5s", "bookingId": "BK-LZ3K9A-1F2E3D" }
```
The server verifies **everything again**, in this order: QR identity valid and active → room usable → booking exists → belongs to the logged-in user → belongs to the scanned room → not already checked in → approved → booking date is today → server time inside the check-in window. Then it flips the booking to `checked_in` with one atomic update. Any time or user information sent in the body is ignored.

**Success `200`**
```json
{ "success": true, "message": "CHECK-IN SUCCESSFUL",
  "booking": { "bookingId": "BK-LZ3K9A-1F2E3D", "room": "Seminar Room 301", "checkInStatus": "checked_in",
               "checkedInAt": "2026-11-29T04:05:00.000Z", "checkedInAtLocal": "2026-11-29T10:05:00", "timezone": "Asia/Dhaka" } }
```
`checkedInAt` is UTC; `checkedInAtLocal` is the same moment on the campus clock.

**Errors**

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad body / `bookingId` format |
| 404 | `INVALID_QR` / `BOOKING_NOT_FOUND` | unknown or replaced QR code / unknown booking |
| 403 | `QR_DEACTIVATED` | QR code deactivated |
| **403** | **`FORBIDDEN`** | **the booking belongs to someone else** (nothing changes; logged as unauthorized access) |
| 409 | `ROOM_UNAVAILABLE` | room under maintenance / inactive |
| 409 | `WRONG_ROOM` | the booking is for a different room than the one scanned |
| 409 | `ALREADY_CHECKED_IN` | duplicate check-in (logged as a duplicate attempt) |
| 409 | `BOOKING_NOT_APPROVED` / `BOOKING_NOT_ELIGIBLE` | pending / cancelled, rejected or completed |
| 409 | `WRONG_DATE` | booking is not for today |
| 409 | `CHECKIN_NOT_OPEN` / `CHECKIN_WINDOW_CLOSED` | outside the window (`errors` carries `opensAt`/`closesAt`); also returned once the booking is `no_show` |
| 409 | `CHECKIN_CONFLICT` | the booking changed at the same instant (for example the no-show job ran); try again |

### GET /api/qr/check-ins
**Auth:** admin. Every check-in **attempt**, successful or not. Room tokens are never included.

| Query | Meaning |
|---|---|
| `page`, `limit` | default 1 / 20, `limit` ≤ 100 |
| `result` | `granted` or `denied` |
| `reason` | upper-case code: `OK`, `INVALID_QR`, `QR_DEACTIVATED`, `ROOM_UNAVAILABLE`, `BOOKING_NOT_FOUND`, `FORBIDDEN`, `WRONG_ROOM`, `ALREADY_CHECKED_IN`, `BOOKING_NOT_APPROVED`, `BOOKING_NOT_ELIGIBLE`, `WRONG_DATE`, `CHECKIN_NOT_OPEN`, `CHECKIN_WINDOW_CLOSED`, `CHECKIN_CONFLICT` |
| `bookingId`, `roomId`, `userId` (booking owner), `verifiedBy` | database IDs |
| `dateFrom`, `dateTo` | campus days, inclusive |
| `order` | `desc` (default) / `asc` |

**Success `200`**
```json
{ "success": true, "data": { "checkIns": [ {
  "id": "…", "result": "denied", "reason": "FORBIDDEN", "bookingId": "…",
  "booking": { "bookingId": "BK-…", "date": "2026-11-29", "startTime": "10:00", "endTime": "12:00", "status": "approved" },
  "roomId": "…", "room": { "roomId": "SR-301", "name": "Seminar Room 301", "building": "Main Building", "floor": 3 },
  "owner": { "id": "…", "fullName": "…", "email": "…", "studentId": "…" },
  "verifiedBy": { "id": "…", "fullName": "…", "role": "student" },
  "tokenFingerprint": "a1b2c3d4e5f6", "ipAddress": "203.0.113.7", "userAgent": "…", "createdAt": "…" } ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false } } }
```
`verifiedBy` is the logged-in user who attempted the check-in. **Errors:** `400` · `401` · `403`.

---

## Admin endpoints

Every `/api/admin/*` endpoint requires an **administrator** session (anonymous → `401`, other roles → `403`, and the attempt is logged). Responses are `Cache-Control: no-store`.

### GET /api/admin/dashboard
**Query:** `days` (1–365, default 30) — length of the utilization period.
**Success `200`**
```json
{ "success": true, "data": {
  "generatedAt": "2026-11-29T08:00:00.000Z",
  "totals": { "rooms": 24, "users": 1310, "bookings": 5120, "activeBookings": 87, "pendingApprovals": 14, "availableRooms": 21 },
  "breakdown": { "roomsByStatus": { "available": 21, "maintenance": 2, "inactive": 1 },
                 "usersByRole": { "student": 1200, "teacher": 90, "club_moderator": 14, "admin": 6 },
                 "bookingsByStatus": { "pending": 14, "approved": 73, "rejected": 40, "cancelled": 300, "completed": 4500, "no_show": 193 } },
  "utilization": { "operatingHours": { "open": "08:00", "close": "20:00" },
                   "today":  { "from": "2026-11-29", "to": "2026-11-29", "days": 1,  "rooms": 23, "bookedMinutes": 3180, "availableMinutes": 16560, "percentage": 19.2 },
                   "period": { "from": "2026-10-31", "to": "2026-11-29", "days": 30, "rooms": 23, "bookedMinutes": 61500, "availableMinutes": 496800, "percentage": 12.4 } } } }
```
*Active* = pending or approved from today onward. *Utilization* = booked minutes of approved+completed bookings ÷ (non-inactive rooms × days × daily operating minutes).

### GET /api/admin/users
**Query:** `page`, `limit` (≤ 100, default 20), `search` (name, email or student ID), `role` (comma-separated), `isActive` (`true`/`false`), `isEmailVerified` (`true`/`false`), `sort` (`fullName`, `email`, `createdAt`, `role`; prefix `-` to reverse).
**Success `200`:** `{ "success": true, "data": { "users": [ User, … ], "pagination": { … } } }`

### GET /api/admin/users/:id
**Success `200`:** `{ "success": true, "data": { "user": User, "bookingSummary": { "total": 12, "byStatus": { "pending": 1, "approved": 2, "rejected": 0, "cancelled": 3, "completed": 5, "no_show": 1 } } } }`
**Errors:** `400` (invalid ID) · `404 USER_NOT_FOUND`.

### PATCH /api/admin/users/:id/status
**Body:** `{ "isActive": false, "reason": "Left the university" }` — `isActive` must be a JSON **boolean**; `reason` optional (≤ 200, goes into the audit log). Takes effect on the user's very next request. Their bookings are not changed.
**Success `200`:** `{ "success": true, "message": "Account deactivated. The user still has 2 upcoming booking(s), which were not changed.", "data": { "user": User, "upcomingBookings": 2 } }` (`upcomingBookings` only when deactivating)
**Errors:** `400` · `404 USER_NOT_FOUND` · `409 SELF_MODIFICATION` · `409 NO_CHANGE` · `409 LAST_ADMIN` · `409 ADMIN_GUARD_BUSY` (retry) · `409 STATE_CHANGED`.

### PATCH /api/admin/users/:id/role
**Body:** `{ "role": "teacher", "reason": "Appointed as faculty" }`.
Rules: you cannot change your own role; only **active, email-verified** accounts can become `admin`; assigning `student` requires a student ID; the last active administrator cannot be demoted.
**Success `200`:** `{ "success": true, "message": "Role changed from student to teacher", "data": { "user": User, "previousRole": "student" } }`
**Errors:** `400 VALIDATION_ERROR` · `400 STUDENT_ID_REQUIRED` · `404` · `409 SELF_MODIFICATION` · `409 NO_CHANGE` · `409 TARGET_NOT_ELIGIBLE` · `409 LAST_ADMIN` · `409 ADMIN_GUARD_BUSY` · `409 STATE_CHANGED`.
The admin Users page includes a role selector. Public sign-up always creates a student; create the first administrator with `npm run seed:admin`, then use this endpoint to assign staff/admin roles.

### GET /api/admin/bookings
**Auth:** admin. Same query parameters and response as [`GET /api/bookings`](#get-apibookings): `status`, `date`/`dateFrom`/`dateTo`, `roomId`, `userId`, `search`, `page`, `limit` (≤ 50), `order`.

### GET /api/admin/security-logs
**Query:** `page`, `limit` (≤ 100, default 25), `category`, `action`, `status`, `userId`, `ipAddress`, `dateFrom`, `dateTo`, `order`.

| `category` | Actions included |
|---|---|
| `login_success` | `login_success` |
| `login_failed` | `login_failed` |
| `booking` | `booking_created`, `booking_approved`, `booking_rejected`, `booking_cancelled`, `booking_no_show` |
| `qr` | `qr_scanned`, `room_identified`, `qr_invalid`, `booking_verification_failed`, `checkin_success`, `checkin_duplicate`, `room_qr_generated`, `room_qr_regenerated`, `room_qr_status_changed` (plus legacy `qr_generated`, `qr_verified`, `qr_verification_failed` from the retired per-booking system) |
| `unauthorized` | `unauthorized_access` |
| `account` | `user_registered`, `email_verified`, `email_verification_failed`, `otp_resent`, `password_reset_requested`, `password_reset_completed`, `password_change_failed`, `password_changed`, `profile_updated`, `logout` |
| `admin` | `room_created`, `room_updated`, `room_deactivated`, `room_deleted`, `room_maintenance_started`, `room_maintenance_ended`, `user_status_changed`, `user_role_changed` |

`status` ∈ `success | failure | warning`. `summary` always covers the whole date range, regardless of the other filters. `qrVerificationAttempts` counts check-in attempts: successful check-ins, duplicates, invalid QR codes and failed booking checks.
**Success `200`**
```json
{ "success": true, "data": {
  "summary": { "successfulLogins": 412, "failedLogins": 38, "bookingActivities": 220, "qrVerificationAttempts": 96, "unauthorizedAccessAttempts": 3 },
  "logs": [ { "id": "…", "action": "login_failed", "description": "Incorrect password", "status": "failure",
              "userId": "…", "user": { "fullName": "…", "email": "…", "role": "student" },
              "ipAddress": "203.0.113.7", "userAgent": "Mozilla/5.0 …", "createdAt": "…" } ],
  "pagination": { "page": 1, "limit": 25, "total": 38, "totalPages": 2, "hasNextPage": true, "hasPrevPage": false } } }
```
Logs never contain passwords, tokens or OTPs.

### GET /api/admin/analytics/rooms
**Query:** `dateFrom`, `dateTo` (default: last 30 days; max range 366 days), `top` (1–20, default 5), `page`, `limit` (≤ 100, default 20) for the full `rooms` table.
"Booked" bookings are those that reached approval (`approved`, `completed`, `no_show`). `noShows.rate` = no-shows ÷ (completed + no-shows), `null` when there are none.
**Success `200`**
```json
{ "success": true, "data": {
  "period": { "from": "2026-10-31", "to": "2026-11-29", "days": 30 },
  "summary": { "rooms": 23, "bookings": 410, "utilizationPercent": 12.4 },
  "mostBooked":  [ { "room": { "id": "…", "roomId": "CL-101", "name": "Computer Lab 1", "building": "…", "floor": 1, "capacity": 40, "roomType": "laboratory", "status": "available" },
                     "bookingCount": 42, "totalRequests": 55,
                     "byStatus": { "pending": 1, "approved": 4, "rejected": 2, "cancelled": 6, "completed": 35, "no_show": 3 },
                     "bookedMinutes": 3600, "utilizationPercent": 41.7, "noShowCount": 3, "noShowRate": 7.9 } ],
  "leastBooked": [ { "…": "same shape; rooms with zero bookings are included" } ],
  "noShows": { "count": 31, "resolvedBookings": 380, "rate": 8.2, "byRoom": [ { "room": { "…": "…" }, "noShowCount": 3, "noShowRate": 7.9 } ] },
  "rooms": [ { "…": "every room, most booked first" } ],
  "pagination": { "page": 1, "limit": 20, "total": 23, "totalPages": 2, "hasNextPage": true, "hasPrevPage": false } } }
```
**Errors:** `400` (bad dates, `dateTo` before `dateFrom`, range over 366 days).

### GET /api/admin/rooms/:id/affected-bookings
Lists the pending/approved bookings (from today on) that a maintenance period would affect. **Query:** `until` (`YYYY-MM-DD`, optional: only bookings up to that day), `page`, `limit` (≤ 100, default 20).
**Success `200`:** `{ "success": true, "data": { "room": Room + { "maintenance": null | { "since", "until", "note" } }, "summary": { "total": 3, "pending": 1, "approved": 2 }, "bookings": [ Booking (with user), … ], "pagination": { … } } }`
**Errors:** `400` · `404 ROOM_NOT_FOUND`.

### PATCH /api/admin/rooms/:id/maintenance
Marks a room under maintenance or restores it. **Maintenance never silently invalidates bookings:** if upcoming bookings exist, you must choose what happens to them.

**Body**

| Field | Rules |
|---|---|
| `status` | required: `"maintenance"` or `"available"` |
| `bookingAction` | only with `maintenance`. `"cancel"` — cancel affected bookings (time released, owners emailed, history recorded; checked-in/finished ones skipped). `"keep"` — leave them in place; they cannot be checked in while the room is closed. Required when bookings are affected. |
| `until` | only with `maintenance`; expected end day `YYYY-MM-DD` (not in the past); limits which bookings count as affected |
| `reason` | optional, ≤ 300; stored on the room and used as the cancellation reason |

```json
{ "status": "maintenance", "bookingAction": "cancel", "reason": "Projector replacement", "until": "2026-12-10" }
```
**Success `200` (start)**
```json
{ "success": true, "message": "Room placed under maintenance. 3 booking(s) were cancelled and their owners notified.",
  "data": { "room": { "…": "Room", "maintenance": { "since": "…", "until": "2026-12-10", "note": "Projector replacement" } },
            "affected": { "found": 3, "cancelled": 3, "skipped": 0, "keptForReview": 0 } } }
```
**Success `200` (restore, `status: "available"`):** `{ "success": true, "message": "Room restored to available. Previously cancelled bookings are not reinstated.", "data": { "room": Room, "upcomingBookings": 1 } }`

**Errors**

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad body, or `bookingAction`/`until` used with `available` |
| 400 | `INVALID_DATE` | `until` in the past |
| 404 | `ROOM_NOT_FOUND` | |
| 409 | `AFFECTED_BOOKINGS_REQUIRE_DECISION` | bookings exist and no `bookingAction` was given; `errors: { "affectedBookings": n }`. Nothing was changed. |
| 409 | `AFFECTED_CLASSES_REQUIRE_DECISION` | active classes fall in the maintenance period; reschedule or cancel them first. Nothing was changed. |
| 409 | `ROOM_INACTIVE` | inactive rooms cannot enter maintenance (reactivate with `PUT /api/rooms/:id`) |
| 409 | `NOT_IN_MAINTENANCE` | restore requested for a room that is not in maintenance |
| 409 | `STATE_CHANGED` | the room changed at the same moment — refresh |

### POST /api/admin/rooms/:roomId/generate-qr
Generates the permanent QR identity for a room that has none (rooms created through `POST /api/rooms` already have one; this is for rooms that pre-date the feature — you can also run `npm run backfill:room-qr`). **Body:** none.

The QR identity is 192 bits of cryptographic randomness. It contains **no** room name, number or personal data; the backend validates it by lookup.

**Success `201`**
```json
{ "success": true, "message": "Room QR code generated",
  "data": { "room": { "id": "66f…", "roomId": "SR-301", "name": "Seminar Room 301", "building": "Main Building", "floor": 3, "status": "available" },
            "qr": { "identity": "Xk3v9QmZr1Lp0aTn7YbWc2HdEf4GhJ5s", "active": true, "generatedAt": "2026-11-29T08:00:00.000Z",
                    "destinationUrl": "https://sentinel.example.edu/check-in?roomToken=Xk3v9QmZr1Lp0aTn7YbWc2HdEf4GhJ5s",
                    "image": { "pngDataUrl": "data:image/png;base64,iVBOR…", "svg": "<svg …>…</svg>" } } } }
```
Print `destinationUrl` as the QR code: either show the ready-made `image` (PNG data URL or SVG) or render `destinationUrl` with a QR library such as `qrcode.react`. `image.pngDataUrl` / `image.svg` are `null` only if the optional `qrcode` package is not installed on the server. The base address comes from `QR_BASE_URL` (default: the first `CLIENT_URL`) and `QR_CHECKIN_PATH` (default `/check-in`). **This response and `GET …/qr` are the only places the QR identity is ever returned.**
**Errors:** `400` (invalid ID) · `403` · `404 ROOM_NOT_FOUND` · `409 QR_ALREADY_EXISTS` (use regenerate).

### POST /api/admin/rooms/:roomId/regenerate-qr
Replaces the room's QR identity (for example if a sign was photographed or lost). **The previous QR code stops working immediately** (scans return `INVALID_QR`), the new one is active, and the old printed sign must be replaced. **Body:** none.
**Success `200`:** same shape as *generate-qr*, with `message: "Room QR code regenerated. The previous QR code no longer works: print and replace the sign on the door."`
**Errors:** `400` · `403` · `404 ROOM_NOT_FOUND`.

### GET /api/admin/rooms/:roomId/qr
Returns the room's current QR identity, destination URL and printable image.
**Success `200`:** `{ "success": true, "data": { "room": { … }, "qr": { "identity", "active", "generatedAt", "destinationUrl", "image" } } }`
**Errors:** `400` · `403` · `404 ROOM_NOT_FOUND` · `404 QR_NOT_GENERATED`.

### PATCH /api/admin/rooms/:roomId/qr/status
Activates or deactivates the room's QR code. A **deactivated** code is refused by every QR endpoint (`QR_DEACTIVATED`) until it is activated again. The identity does not change.
**Body:** `{ "active": false, "reason": "Sign damaged" }` — `active` must be a JSON **boolean**; `reason` optional (≤ 200 chars, goes into the audit log).
**Success `200`:** `{ "success": true, "message": "Room QR code deactivated. Scans of the printed code will be refused.", "data": { "room": { … }, "qr": { … } } }`
**Errors:** `400` · `403` · `404 ROOM_NOT_FOUND` · `409 QR_NOT_GENERATED`.
