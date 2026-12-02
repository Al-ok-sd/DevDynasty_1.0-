# Sentinel Backend

REST API for the Presidency University room-booking platform. Node.js · Express · MongoDB (Mongoose) · JWT · bcrypt · Nodemailer.

Requires Node.js 20 or newer.

| Document | What it is |
|---|---|
| **`API_DOCUMENTATION.md`** | Every endpoint: auth, request, response, errors |
| **`FRONTEND_CONNECTION_GUIDE.md`** | How to wire a React/Vite frontend to this API, page by page |
| **`SECURITY_AUDIT.md`** | What was tested, what was found, residual risks, production checklist |
| `docs/Sentinel.postman_collection.json` | Importable Postman collection |

## Quick start
```bash
npm install
cp .env.example .env            # then fill in the values below
npm run generate:secret         # prints a value for JWT_SECRET
npm run seed:admin              # creates the first administrator (reads ADMIN_* from .env)
npm run dev                     # http://localhost:5000/api/health
```
Minimum `.env`:
```
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/sentinel         # or your Atlas connection string
JWT_SECRET=<64+ random characters>
CLIENT_URL=http://localhost:5173                        # exact origin of your Vite app, no trailing slash
```
In development, account registration skips email verification; password-reset links are printed in the server console when SMTP is unset. Production registration requires email verification, so configure SMTP.

**MongoDB:** local (`mongod`) works; MongoDB Atlas is recommended because it supports transactions. For Atlas add your IP under *Network Access* and URL-encode special characters in the password.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` / `npm start` | Run with auto-reload / run normally |
| `npm run seed:admin` | Create the first admin (public registration can never create one) |
| `npm run generate:secret` | Random value for `JWT_SECRET` |
| `npm run audit:routes` | Check every route, handler, import and documentation entry (no DB needed) |
| `npm run test:unit` | Unit tests (no DB needed) |
| `npm run test:integration` | Full API tests; needs `MONGODB_URI_TEST` (a **separate** DB whose name contains `test` — it is erased) |
| `npm test` | Unit + integration |
| `npm run backfill:room-qr` | Give every existing room that has no QR identity one (rooms created through the API get theirs automatically) |
| `npm run migrate:legacy-qr` | One-time cleanup of the retired per-booking QR design (old `qrToken` values and the `qrpasses` collection) |

## Project structure
```
src/
  app.js, server.js          Express app (Helmet, CORS, cookies, rate limits) / startup & shutdown
  config/                    env.js (all settings + startup validation), db.js, initDatabase.js, bookingPolicy.js
  routes/                    health, auth, rooms, bookings, academic, qr, admin, cron
  controllers/               thin HTTP handlers
  services/                  business logic (auth, rooms, room QR codes, bookings, check-in, analytics, maintenance, email, tokens)
  validators/                express-validator rules (one file per area)
  middleware/                authMiddleware, roleMiddleware, rateLimiter, validate, errorHandler, notFound, noStore
  models/                    User, Room (with permanent QR identity), Booking, BookingSlot, AcademicStore, CheckInLog, SecurityLog, VerificationToken, RevokedToken, SystemLock
  utils/                     pure helpers (slots, booking policy, check-in policy), serializers, transaction & lock helpers
tests/ unit/ integration/ helpers/ run.js
scripts/audit-routes.mjs
```

Academic scheduling services reuse framework-independent rules from the sibling `frontend/src/utils/` directory.

## Configuration reference (`.env`)
Everything is optional unless marked **required**; defaults in parentheses. The server validates the configuration at startup and tells you what is wrong.

| Group | Variables |
|---|---|
| Core | `PORT` (5000), **`MONGODB_URI`**, **`CLIENT_URL`** (`http://localhost:5173`, comma-separated list allowed), `TRUST_PROXY` |
| Auth | **`JWT_SECRET`** (≥ 32 chars), `JWT_EXPIRES_IN` (1d), `COOKIE_SAME_SITE` (lax), `COOKIE_SECURE` (true in production), `COOKIE_DOMAIN` |
| University email | `UNIVERSITY_EMAIL_DOMAINS`, `ENFORCE_UNIVERSITY_EMAIL` — nothing is hard-coded; set the real domain yourself |
| OTP / reset | `OTP_EXPIRES_MINUTES` (10), `OTP_MAX_ATTEMPTS` (5), `OTP_RESEND_COOLDOWN_SECONDS` (60), `PASSWORD_RESET_EXPIRES_MINUTES` (30), `PASSWORD_RESET_PATH` (/reset-password) |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` |
| Booking policy | `BOOKING_OPEN_TIME` (08:00), `BOOKING_CLOSE_TIME` (20:00), `BOOKING_SLOT_MINUTES` (30 — **never change after go-live**), `BOOKING_MAX_DURATION_MINUTES` (240), `BOOKING_MAX_ADVANCE_DAYS` (30), `BOOKING_CANCEL_CUTOFF_MINUTES` (0), `BOOKING_AUTO_APPROVE_ROLES` (teacher,admin), `BOOKING_MAINTENANCE_INTERVAL_MINUTES` (1; 0 disables the local interval) |
| Vercel cron | `CRON_SECRET` — required for the scheduled booking-maintenance endpoint |
| Campus clock | `TIMEZONE` (Asia/Dhaka) — all booking times and check-in windows use it, never the user's device |
| Room QR check-in | `CHECKIN_EARLY_MINUTES` (10), `CHECKIN_GRACE_MINUTES` (10), `QR_BASE_URL` (first `CLIENT_URL`), `QR_CHECKIN_PATH` (/check-in) |
| Rate limits | `RATE_LIMIT_API_MAX` (1000), `RATE_LIMIT_LOGIN_IP_MAX` (100), `RATE_LIMIT_REGISTER_MAX` (30) |
| First admin | `ADMIN_FULL_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (used only by `seed:admin`) |
| Tests | `MONGODB_URI_TEST` |

The booking-policy defaults are **assumptions, not university rules** — confirm them with the university.

Academic semesters, schedules, and occurrences are stored in MongoDB. The server checks class/booking conflicts on schedule changes, booking requests and room availability. The first academic store is empty; browser-local sample data is not automatically migrated.

Public registration creates student accounts. Create the first admin with `npm run seed:admin`; an administrator can assign teacher or additional admin roles from the Users page.

## Troubleshooting
| Message | Meaning |
|---|---|
| `Invalid configuration: …` | The startup check found a problem; the list says which variable. |
| `MongoDB connection failed: …` | The message explains the likely cause (not running, wrong credentials, Atlas IP allow-list, …). The connection string is never printed. |
| `Critical: the unique BookingSlot index is missing` | Indexes could not be built (database permissions?). The server refuses to run without the double-booking guard. |
| `403 CORS_BLOCKED` | `CLIENT_URL` does not match the page's exact origin. |
| First start prints `transactions unavailable` | You are on a standalone MongoDB. Everything works; use Atlas/replica set for full transactional guarantees. |

## Permanent room QR codes
Each room has **one permanent QR code** (printed and attached to its door). Scanning it only identifies the room; the logged-in user must then confirm their check-in for their own booking. Created rooms get a code automatically; get the printable code from `GET /api/admin/rooms/:roomId/qr` (existing rooms: run `npm run backfill:room-qr` once). A booking can be checked in from 10 minutes before its start to 10 minutes after (configurable); after that a background job marks it `no_show` and releases the time. See `API_DOCUMENTATION.md` (QR check-in endpoints) and `FRONTEND_CONNECTION_GUIDE.md` §4.7.

> **QR check-in is a software prototype.** It records a check-in in the database. It does not control any physical lock.
