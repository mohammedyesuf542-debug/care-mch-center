# Care MCH Center

A bilingual English and Amharic clinic website, appointment-request API, SQLite database and staff dashboard. Appointments retain a preferred local date and time and remain pending until staff confirm them.

See [Deploying on Render](DEPLOY_FREE.md) for the single-service PostgreSQL setup.

See [Deploying to the Care MCH VPS](DEPLOY_VPS.md) for the persistent PostgreSQL setup and HTTPS on both clinic domains.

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
3. Follow the Render Blueprint guide above for a PostgreSQL test deployment. For a fresh database, use the configured setup code on /admin to create the first staff account.
4. For a self-hosted installation, use HTTPS and configure forwarded-header trust for the actual reverse proxy. The bundled site and API share an origin.
5. Restrict database and backup access, verify restores, and apply clinic access and retention policies before receiving real bookings.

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

In Care Team, Services, Facilities, and Health Tips, open an entry to edit its texts and photo. Upload JPEG, PNG, or WebP up to 5 MB or choose a preset or HTTPS photo URL. Uploads are verified and converted to WebP. PostgreSQL stores uploads in the database. With SQLite, images are stored in backend/uploads or the directory configured by UPLOAD_DIR. Save an empty Photo URL to clear the entry's photo.

Use Staff account to change the display name, username, email, or password. The current password is required. Changes invalidate other sessions. Login accepts either the username or email. The demo seed provisions credentials only when no administrator exists. For an unseeded local account, stop the app and set SEED_DEMO=false before seeding or leave the database unseeded after migration. Open /admin to create the first account. Setup without a code is limited to localhost, and production requires the configured setup code for an empty account database.
