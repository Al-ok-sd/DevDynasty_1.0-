# CampusSpace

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

The API health check is `http://localhost:5000/api/health`. With SMTP unset in development, email verification codes and password-reset links are printed by the backend process. See the backend README for configuration and production requirements.

## Start the frontend

In a second terminal, from the project root:

```powershell
npm install
npm run dev
```

In development, the client defaults to `http://localhost:5000/api`. Production builds default to the same-origin `/api` path (configure the web server to proxy it to the backend). To use a separately hosted API, set `VITE_API_URL` in the root `.env` file, for example:

```env
VITE_API_URL=http://localhost:5000/api
```

Build for deployment with `npm run build`.

## Core workflows

- Register, verify email, sign in, reset password, edit profile, and change password through the API. Sessions use an HTTP-only cookie; credentials are not stored in localStorage.
- Browse live room availability, request/cancel bookings, and process admin approvals.
- Print permanent admin-managed door QR codes. Their opaque tokens can be deactivated or regenerated; check-in is revalidated by the backend against the signed-in user, booking, room, and campus-time check-in window.
- Manage rooms and users, review server-backed security events, and view server-backed room analytics.

QR check-in records attendance in the database; it does not operate a physical door lock. Confirm the booking and check-in policy values with the university before production use.

## Scope notes

Academic scheduling remains browser-local and is **not** persisted by this API or enforced by the booking service. The UI labels it as a preview. Booking policy is server-managed and cannot be changed in the frontend.

## Validation

```powershell
npm run test:availability
npm run build
cd backend
npm run audit:routes
npm run test:unit
```

The backend integration suite requires `MONGODB_URI_TEST` to point to a dedicated test database whose name contains `test`; it erases that database before running.
