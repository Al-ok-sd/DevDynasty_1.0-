# Sentinel

University room booking platform for **Presidency University, Bangladesh**.

The React/Vite client uses the Express/MongoDB API in [`backend/`](./backend/README.md) for authentication, room browsing and management, reservations, check-in, and admin user/security/analytics views.

## Requirements

- Node.js 20.19 or newer
- MongoDB (local or Atlas)

## Start the backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run generate:secret
```

Set the generated secret as `JWT_SECRET` in `backend/.env`, configure `MONGODB_URI`, and keep `CLIENT_URL=http://localhost:5173` for local development. Create the first administrator using `ADMIN_FULL_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the same file, then run:

```powershell
npm run seed:admin
npm run dev
```

The API health check is `http://localhost:5000/api/health`. In development, new accounts do not require email OTP; password-reset links are printed by the backend process if SMTP is unset. Production registration requires configured SMTP. See the backend README for configuration and production requirements.

## Start the frontend

In a second terminal, from the project root:

```powershell
cd frontend
npm install
npm run dev
```

In development, the client defaults to `http://localhost:5000/api`. Production builds default to the same-origin `/api` path (configure the web server to proxy it to the backend). To use a separately hosted API, set `VITE_API_URL` in `frontend/.env`, for example:

```env
VITE_API_URL=http://localhost:5000/api
```

Build for deployment with `npm run build` from `frontend/`. For Vercel, set the project Root Directory to `frontend` and configure `VITE_API_URL` for the deployed API.

## Deploy the backend on Vercel

Create a separate Vercel project from this repository and set its **Root Directory** to `backend`. Vercel detects the Express entry point at `backend/src/server.js`; [`backend/vercel.json`](./backend/vercel.json) configures it and schedules booking maintenance once daily. Enable Vercel's option to include source files outside the Root Directory, because the academic service imports shared rules from `frontend/src/utils/`.

Add the backend environment variables to this Vercel project: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL=https://dev-dynasty-1-0.vercel.app`, `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `TIMEZONE=Asia/Dhaka`, `QR_BASE_URL=https://dev-dynasty-1-0.vercel.app`, SMTP settings, and a private `CRON_SECRET`. Leave `COOKIE_DOMAIN` unset. Production requires SMTP configuration. Never put these backend secrets in the frontend project.

After deploying the backend, copy its Vercel URL into the frontend Vercel project's `VITE_API_URL` as `https://<backend-project-url>/api`, then redeploy the frontend. On Vercel Hobby, the scheduled maintenance runs daily, so expired/no-show bookings may not update until that run.

## Core workflows

- Register student accounts, sign in, reset password, edit profile, and change password through the API. Email verification is required in production but skipped in development. Sessions use an HTTP-only cookie; credentials are not stored in localStorage.
- Create the first administrator with the backend seed command; administrators can assign teacher or additional administrator roles from the Users page.
- Browse live room availability, request/cancel bookings, and process admin approvals.
- Manage server-backed academic schedules; active classes reserve room time and block conflicting bookings.
- Print permanent admin-managed door QR codes. Their opaque tokens can be deactivated or regenerated; check-in is revalidated by the backend against the signed-in user, booking, room, and campus-time check-in window.
- Manage rooms and users, review server-backed security events, and view server-backed room analytics.

QR check-in records attendance in the database; it does not operate a physical door lock. Confirm the booking and check-in policy values with the university before production use.

## Scope notes

Academic schedules are stored by the API and checked against room bookings. The old browser-local sample schedules are not automatically migrated. Booking policy is server-managed and cannot be changed in the frontend.

## Validation

```powershell
cd frontend
npm run test:availability
npm run build
cd ..\backend
npm run audit:routes
npm run test:unit
```

The backend integration suite requires `MONGODB_URI_TEST` to point to a dedicated test database whose name contains `test`; it erases that database before running.
