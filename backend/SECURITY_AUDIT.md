# CampusSpace Backend — Test & Security Audit Report

## 1. Verification status (read this first)

The development sandbox had **no network access and no MongoDB server**, so the integration tests could be **written but not executed** there. Here is exactly what was and was not run:

| Check | Status |
|---|---|
| Syntax check of every `.js` / `.mjs` file (`src`, `tests`, `scripts`) | **Executed — passed** |
| Unit tests (`npm run test:unit`): 17 tests — time slots, booking rules, room-QR identity and check-in window logic | **Executed — passed (17/17)** |
| Route audit (`npm run audit:routes`): 41 routes, every handler/validator/middleware imported **and** exported, no `/:id` shadowing, every route documented, nothing documented that doesn't exist | **Executed — passed** (also proven to fail on a deliberately broken copy) |
| Campus time-zone logic (`TIMEZONE`): Asia/Dhaka = +06:00, other fixed zones, daylight-saving zones refused, invalid names reported — tested in isolation | **Executed — passed** |
| Load check: all 68 modules imported with stubbed dependencies (catches load-time errors such as use-before-define) | **Executed — passed** (stubs cannot validate real library behaviour) |
| Manual code review of auth, booking, QR, admin and error handling | **Done** — findings in section 3 |
| **Integration tests** (`npm run test:integration`: 152 tests in 7 files) against a real MongoDB | **Written, NOT executed** |
| `npm audit` (known-vulnerable dependencies) | **Not run** (no network) |
| Real SMTP delivery, real MongoDB Atlas connection, a real browser CORS/cookie round-trip | **Not run** |

**What this means for you:** the code is complete and statically verified, but you should run `npm run test:integration` once before relying on it. A first run can surface small mistakes in the tests themselves or in code paths that only a live database exercises; the tests are written so a failure message points straight at the cause.

### How to run everything
```bash
npm install
npm run audit:routes            # no database needed
npm run test:unit               # no database needed
# integration tests need a SEPARATE database — the suite ERASES it:
echo MONGODB_URI_TEST=mongodb://127.0.0.1:27017/campusspace_test >> .env
npm run test:integration
```
The suite refuses to run unless the database name contains `test`. For MongoDB **transaction** behaviour use an Atlas cluster or a local replica set; on a standalone `mongod` the code uses its compensating-cleanup path, and the tests pass the same assertions either way.

## 2. Test coverage map

### Functional (requested list)
| Area | File | Highlights |
|---|---|---|
| Authentication, registration, email verification, login, logout | `tests/integration/auth.test.js` | field validation, hashed password/OTP storage, OTP attempt limit & single use, cookie flags, uniform login errors, deactivated user, token revocation, password reset single-use |
| Room management, availability | `tests/integration/rooms.test.js` | admin-only writes, validation, duplicates, filters/pagination, availability maths, delete-vs-deactivate, no silent invalidation |
| Booking, approval, cancellation, no-show | `tests/integration/bookings.test.js` | pending vs auto-approved, every rule/code, conflicts, ownership, history, slot release, no-show job |
| Room QR codes, scanning, eligible booking, check-in, automatic no-show | `tests/integration/qr.test.js` | admin-only QR management, regenerate/deactivate invalidation, no token exposure, ownership and room checks, window, duplicate check-in, no-show job idempotency, history |
| Admin dashboard, users, security logs, analytics, maintenance | `tests/integration/admin.test.js` | shapes, user/role rules, last-admin protection, maintenance decisions |
| Unit logic | `tests/unit/*.test.js` | pure rules, no database |

### Security (requested list)
| Check | Where it is tested |
|---|---|
| Unauthorized access | `security.test.js` — *every protected endpoint refuses anonymous requests*; *every admin-only endpoint refuses a student, and attempts are logged* |
| Invalid JWT | `auth.test.js` — garbage, wrong signature, `alg: none`, missing `jti`, unknown user |
| Expired JWT | `auth.test.js` — `TOKEN_EXPIRED` |
| Role privilege escalation | `auth.test.js` (public/student registration with a role), `admin.test.js` (role rules, self-change, ineligible targets), `security.test.js` (forged admin token, every route) |
| Duplicate registrations | `auth.test.js` — email (case-insensitive) and student ID |
| Password security | `auth.test.js` — bcrypt hash stored, weak/common passwords refused, reset invalidates old sessions; `admin.test.js` — no hashes in any response |
| Invalid input | every file; `security.test.js` — NoSQL operators in body/query/params, regex characters, oversize and malformed JSON, mass assignment |
| Rate limiting | `security.test.js` — login (11th attempt), OTP resend, password reset, OTP guessing |
| Booking conflicts | `bookings.test.js` — same slot, partial overlaps, containment, back-to-back, rollback of half-claimed bookings |
| Simultaneous booking requests | `concurrency.test.js` — 10 racing users on one slot (exactly 1 wins); 8 overlapping windows (accepted ones never overlap, no leaked slot claims); duplicate submits |
| QR replay / duplicate check-in | `qr.test.js` — second check-in refused and logged as a duplicate, forged/replaced/deactivated codes, another user's booking, wrong room, outside the window; `concurrency.test.js` — 8 simultaneous check-ins for one booking (exactly 1 succeeds), owner racing an intruder |
| Unauthorized booking cancellation | `bookings.test.js`, `security.test.js` — other users get `403` and nothing changes |
| CORS | `security.test.js` — allowed origin + credentials, preflight, foreign origin refused and never reflected, cookie write from a foreign origin refused |
| Information leakage | `security.test.js` — security headers, no `X-Powered-By`, 500s never expose internals, one error envelope |

## 3. Findings and fixes from the audit

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | Medium | A forgotten `NODE_ENV=production` would have exposed stack traces and raw driver error messages. | **Fixed** — details are exposed only when `NODE_ENV=development`; all other modes return a generic 500 message |
| 2 | Medium | IP-based rate limits (50 failed logins / 10 registrations per IP) would throttle a whole campus behind one NAT address. | **Fixed** — limits raised and configurable (`RATE_LIMIT_*`); per-account login limit kept strict |
| 3 | Medium | `isActive` was validated with an option that does not exist in express-validator v7, so the string `"false"` was accepted. | **Fixed** — must be a JSON boolean (found while writing the tests) |
| 4 | Low | Very common passwords that satisfy "letter + number" (`password123`) were accepted. | **Fixed** — small deny-list added (a breach-list check is still recommended) |
| 5 | Low | `CLIENT_URL` with a trailing slash silently breaks CORS. | **Fixed** — normalised, and an invalid value stops the server at startup with a clear message |
| 6 | Low | CORS did not expose rate-limit headers or cache preflights. | **Fixed** — `RateLimit`, `Retry-After` exposed; preflight cached 10 min |
| 7 | Low | MongoDB connection failures were slow (30 s) and cryptic. | **Fixed** — 10 s timeout and a plain-language hint; the connection string (with credentials) is never printed |
| 8 | High (earlier parts) | `PUT /api/rooms/:id` could take a room out of service while approved bookings existed. | **Fixed in Part 7** — returns `409 AFFECTED_BOOKINGS_REQUIRE_DECISION` |
| 9 | High (earlier parts) | Part 5 stored a per-booking QR token in plain text. | **Superseded** — the per-booking QR system was removed entirely in favour of permanent room QR codes; `npm run migrate:legacy-qr` deletes the old values and collection |

### Security properties by design
- **Passwords:** bcrypt (12 rounds), 8–72 bytes, never selected from the database by default, never serialised. Login timing is equalised for unknown emails.
- **Sessions:** HS256 JWT pinned to one algorithm and issuer, 24 h life, revocable (`jti` blocklist on logout), invalidated by password changes, role and active-status read from the database on **every** request.
- **Cookies:** HTTP-only, `SameSite=Lax` (or `None`+`Secure`), plus an `Origin` check on cookie-authenticated writes as defence in depth against CSRF.
- **OTPs / reset tokens:** stored only as hashes (OTP as a keyed HMAC), expiring, attempt-limited, single-use, responses do not reveal whether an account exists.
- **Input:** every field type-checked before use (blocks `{"$gt": ""}` operators), IDs validated before queries, search text escaped, bodies capped at 10 KB, unknown fields dropped (no mass assignment).
- **Double booking:** unique database index on `(room, date, 30-minute slot)`; claims and booking created together (transaction when available, compensating cleanup otherwise); startup refuses to run without that index.
- **Room QR codes:** each room has one permanent identity: 192 random bits, opaque (no room/personal data), unique-indexed, excluded from every normal query and response, managed by admins only; regenerating replaces it immediately and deactivating blocks it. A QR scan identifies the room only: check-in needs a logged-in user, **their own approved booking for that room, for today, inside the server-clock window** (default 09:50–10:10 for a 10:00 booking), and is a single atomic update, so duplicates and simultaneous requests cannot succeed twice. Every scan, failure, duplicate and success is logged (token never logged, only a hash prefix).
- **No-shows:** a server-side job (every minute, no frontend needed) marks missed bookings `no_show`, releases their time and logs it once; conditional atomic updates make it safe to run repeatedly and from several servers.
- **Admin safety:** admin routes gated twice (login + role), denied attempts logged, writes rate-limited, last-active-admin protection serialised by a lock, no self-demotion/self-deactivation.
- **Audit trail:** logins, registrations, booking and QR events, room and user changes, denied access — without secrets.

## 4. Residual risks and recommendations

| Risk | Recommendation |
|---|---|
| Rate-limit counters live in server memory (reset on restart, not shared between instances). | Use a Redis store if you run more than one instance. |
| No refresh tokens: a 24-hour session ends abruptly. | Acceptable for this scope; add refresh tokens if the UX needs it. |
| Registration reveals whether an email/student ID exists (`409`). This was requested behaviour. | Keep the registration rate limit; consider a generic message later. |
| No CAPTCHA and no per-account lockout beyond rate limiting. | Add CAPTCHA on register/forgot-password if abuse appears. |
| **A permanent QR code can be photographed.** Anyone with a photo of the sign *and* their own approved booking for that room could check in without being at the door (the QR identifies the room; it does not prove location). | Accepted trade-off of the permanent-QR design. Mitigations in place: login, own booking, correct room/day and a 20-minute window, full logging. For stronger proof of presence add a location check or rotating codes later, and use `regenerate-qr` if a sign is compromised. |
| Check-in records show a software verdict only. | **This prototype does not control physical doors.** Real access control needs hardware, fail-safe design and a separate security review. |
| Security logs are ordinary documents (no tamper-proofing, no retention policy). | Decide a retention period; ship logs to an append-only store for production. |
| Password reset link carries the token in the query string. | The frontend must strip it from the URL (see the frontend guide). |
| Dependencies were not audited. | Run `npm audit` and keep packages updated. |
| Only HTTP is served by the app. | Terminate HTTPS at a reverse proxy, set `TRUST_PROXY=1`, `NODE_ENV=production`, secure cookies. |

## 5. Production checklist
- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET` ≥ 32 random characters (`npm run generate:secret`), never committed
- [ ] `CLIENT_URL` = the exact production frontend origin(s)
- [ ] HTTPS in front of the API; `TRUST_PROXY=1`; if frontend and API are on different sites: `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`
- [ ] SMTP configured (`SMTP_*`, `EMAIL_FROM`) — the server refuses to start in production without it
- [ ] `UNIVERSITY_EMAIL_DOMAINS` set to the real domain(s) and `ENFORCE_UNIVERSITY_EMAIL=true` if wanted
- [ ] MongoDB Atlas (or a replica set) so booking claims use transactions; IP allow-list configured
- [ ] First admin created with `npm run seed:admin`, then `ADMIN_PASSWORD` removed from `.env`
- [ ] Operating hours, approval roles and no-show grace confirmed with the university
- [ ] `npm run audit:routes`, `npm run test:unit`, `npm run test:integration` and `npm audit` all clean
