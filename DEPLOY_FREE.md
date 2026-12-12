# Deploy Care MCH Center for free client testing

One Render Web Service runs the built React site and API. PostgreSQL stores data and uploaded photos across service restarts. Use synthetic bookings during client testing. See [Render's free-service limits](https://render.com/docs/free).

## 1. Push the project to GitHub

Create an empty GitHub repository, preferably private. Use these PowerShell commands for a project without Git. If Git is already configured, commit and push the deployment files on your existing branch.

```powershell
Set-Location 'C:\Users\Yesuf\Documents\Projects\care-mch-center'
git init -b main
git add .
git diff --staged --stat
git commit -m "Prepare Care MCH Center for Render"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

Review the staged files before committing. Both Prisma schemas and their migration directories belong in Git. Local database files, uploads, environment files, and secret values stay out of the repository.

## 2. Create a PostgreSQL database

- **Neon.** Create a Free project. Open **Connect**, select your database and role, and copy the direct connection URL including the TLS options it supplies. Use that for `DATABASE_URL`. If you choose a pooled runtime URL, set the direct URL as `DIRECT_DATABASE_URL` for migrations. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
- **Render Postgres.** Select **New → Postgres** and choose **Free**. Deploy the Web Service in the same Render region and set `DATABASE_URL` to the database's **Internal Database URL**. The free database expires after 30 days. [Render Postgres setup](https://render.com/docs/postgresql-creating-connecting) · [Free database limits](https://render.com/docs/free)

## 3. Deploy from the Render Blueprint

Link the GitHub repository to a Render Blueprint using the root `render.yaml` on `main`. Provide the PostgreSQL connection URL as `DATABASE_URL`. The Blueprint sets the repository root, Node 24, production mode, listening address, build and start commands, and health path. It generates `JWT_SECRET` and `ADMIN_SETUP_TOKEN` for a new service and preserves existing secrets. When importing a service, use the existing Render service name in the Blueprint.

| Blueprint setting | Value |
| --- | --- |
| Branch | `main` |
| Build | `npm run render:build` |
| Start | `npm run render:start` |
| Health check | `/api/health` |
| Automatic deploy | After GitHub checks pass |

The build installs Vite and Prisma with production mode enabled, validates the environment, generates the PostgreSQL ESM client, and builds React. Startup applies migrations and seeds defaults before launching Express. GitHub checks cover both fresh and schema-pushed PostgreSQL databases and the SQLite test suite. The Blueprint deploys after the checks succeed. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Render deployment checks](https://render.com/docs/deploys)

For a pooled runtime connection, set the direct connection as `DIRECT_DATABASE_URL`. Both URLs must point to the same PostgreSQL database and schema. Render supplies `PORT`.

### Optional separate frontend

For the single service, leave `CORS_ORIGIN` and `VITE_API_URL` blank. With a separate static frontend, configure the exact frontend origin in backend `CORS_ORIGIN` (comma-separated for multiple origins). Set `VITE_API_URL` to the backend HTTPS origin when building the frontend. Rebuild after changing it. Configure the frontend host to rewrite client routes to `index.html`. The configured backend then receives API requests, live text events, and requests for uploaded photos.

## 4. Verify the live service

1. Open `https://YOUR-SERVICE.onrender.com/api/health` and check for `{"status":"ok"}`. The `X-Care-Release` header identifies the deployed commit when Render provides it.
2. Open the homepage, switch EN/አማ, and submit a synthetic appointment. Check the reference on the booking receipt.
3. Open `/admin`. On a new database, use the setup code to create the first admin and sign in. Check the appointment in the dashboard.
4. Upload a test photo and publish a site-text edit. Verify both appear on the public site and persist after a redeploy.

A free Render service can sleep after 15 idle minutes, and waking it can take about a minute. Its filesystem is ephemeral. The PostgreSQL configuration stores uploaded images in the database as well as the rest of the site's data. Free database storage and retention limits still apply. [Render free-tier details](https://render.com/docs/free)

## Local SQLite development

Use Node.js 24 LTS. Leave `DATABASE_URL` unset or set `DATABASE_URL=file:./dev.db` in `backend/.env`.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

Open `http://localhost:5173/` or `http://localhost:5173/admin`. Run `npm.cmd test` with the local SQLite configuration. When switching database providers, rerun `npm.cmd run db:generate` before starting the app. Existing SQLite records remain in that database. A new PostgreSQL database uses its own migration history and seed.

### Prisma troubleshooting

The root `prisma.config.ts` selects `backend/prisma/schema.postgresql.prisma` for PostgreSQL URLs and `backend/prisma/schema.prisma` for SQLite. Both generate the server client at `backend/generated/prisma/client.ts`. Use Node.js 24 on Render so the server can load the generated ESM TypeScript client.

Run `npm run db:generate` and `npm run db:migrate` from the repository root. The latter uses the checked-in migration history. For a disposable database where you specifically want schema push, run `npx prisma db push --config prisma.config.ts` with that database's URL. If a provider database was already initialized with schema push, startup records the baseline only when Prisma confirms an exact schema match. A mismatch stops startup and leaves existing data intact.
