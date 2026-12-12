# Care MCH Center

A bilingual English and Amharic clinic website, appointment-request API, SQLite database and staff dashboard. Appointments retain a preferred local date and time and remain pending until staff confirm them.

See [Deploying on Render](DEPLOY_FREE.md) for the single-service PostgreSQL setup.

## Run locally in Windows PowerShell

Use Node.js 24 LTS (24.11+) or a newer supported even-numbered release. Run the following from this project directory.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

- Website: http://localhost:5173/
- Admin: http://localhost:5173/admin
- API health: http://127.0.0.1:4000/api/health
- Local demo login: `clinic-admin` or `admin@caremch.com` / `CareMCH@2026`
- SQLite file: `backend/dev.db`

To use separate terminal windows, run `npm.cmd run dev:backend` and `npm.cmd run dev:frontend` from the project directory. The Vite development proxy uses backend port 4000. Keep that port or update `frontend/vite.config.js` to match.

The seed is safe to rerun. It inserts missing records and preserves updates to existing records. The three sample appointments use fictional names and numbers. Without a configured JWT secret, restarting the development API invalidates existing staff sessions.

## Verify

```powershell
npm.cmd test
npm.cmd run build -w frontend
npm.cmd start
```

The API test suite uses an isolated temporary SQLite database. The build can be served by Express at http://127.0.0.1:4000/, including direct navigation to `/admin`. Staff tokens expire after one hour. Appointment search and status filtering run on the server. Deactivating a service hides it from public booking and preserves associated appointments.

## Prepare a live installation

1. Publish the verified street address, opening hours, emergency phone, and clinic email in /admin under Site Texts. The footer uses city-level location and generic urgent-care guidance until those details are set.
2. Have the clinic confirm the bilingual content, services, expected consultation durations and its booking confirmation process.
3. Set `NODE_ENV=production`, a unique `JWT_SECRET` (32 bytes or longer), `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` through a deployment secret store. Use a fresh database on persistent storage and set `DATABASE_URL` to its SQLite file URL. Run generation, migration and seed against that database. For browser setup, omit ADMIN_EMAIL and ADMIN_PASSWORD, set a random ADMIN_SETUP_TOKEN of at least 32 bytes, and open /admin to create the first account. The seed omits sample appointments in production, and the production server rejects demo admin credentials.
4. Run `npm.cmd run build`, then `npm.cmd start` behind an HTTPS reverse proxy. If using a reverse proxy, set `TRUST_PROXY_HOPS` to the actual trusted hop count and restrict direct access to the application port. Set `CORS_ORIGINS` only when the API needs to accept authorized cross-origin requests. The bundled website and API use the same origin.
5. Run one API instance for the SQLite deployment. Restrict access to the database and backups, verify restore, and apply the clinic’s patient-data access and retention policies before receiving bookings. Rotate the JWT secret to invalidate existing tokens when replacing credentials.

For PostgreSQL, set DATABASE_URL and rerun generation, migrations, and seed. The root Prisma config chooses the schema and migration history. Generate the ESM client before starting the server, including after switching providers. Existing local SQLite records stay in the local database.

## Project files

- `backend/src/` contains server startup, Express routes, authentication, input validation and the Prisma connection.
- `backend/prisma/` contains the schema, migration and bilingual seed.
- `backend/test/api.test.js` contains integration tests for the public endpoints and protected staff actions.
- `frontend/src/` contains the public site, bilingual catalog and booking views, staff dashboard and styles.
- `frontend/public/mother-and-baby.jpg` is generated illustrative imagery.



## Care team and facilities

Public sections load the ordered, active entries from GET /api/doctors and GET /api/facilities.
In /admin, open Care team or Facilities to add, edit, deactivate, reactivate, or permanently delete entries.
The admin list and record endpoints are under /api/admin/doctors and /api/admin/facilities.
Staff-authenticated POST, PUT, and DELETE requests use /api/doctors and /api/facilities, with the record ID on PUT and DELETE.

The development seed includes three fictional clinicians and three example facilities. These entries are labelled on the public site and are excluded from the production public API. Use the staff dashboard to create the clinic’s verified entries, including any confirmed operating hours.


## Staff editing and accounts

Use the Site Texts tab to publish English and Amharic copy, including the navigation, hero, contact details, section headings, booking form, and receipt messages. Public pages load saved copy from /api/site-content. Open public pages refresh when the API broadcasts a publish event. Visible pages also retry every 15 seconds if the event stream is unavailable. The seed preserves edited values and imports legacy contact values from frontend/.env for newly seeded rows.

In Care Team, Services, Facilities, and Health Tips, open an entry to edit its texts and photo. Upload JPEG, PNG, or WebP up to 5 MB or choose a preset or HTTPS photo URL. Uploads are verified and converted to WebP before storage in backend/uploads. Use UPLOAD_DIR to store the images on a persistent volume and back it up with the database. Save an empty Photo URL to clear the entry's photo.

Use Staff account to change the display name, username, email, or password. The current password is required. Changes invalidate other sessions. Login accepts either the username or email. The demo seed provisions credentials only when no administrator exists. For an unseeded local account, stop the app and set SEED_DEMO=false before seeding or leave the database unseeded after migration. Open /admin to create the first account. Setup without a code is limited to localhost, and production requires the configured setup code for an empty account database.
