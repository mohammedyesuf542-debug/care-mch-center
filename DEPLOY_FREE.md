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

## 3. Create the Render service

Select **New → Blueprint**, connect the GitHub repository, and choose the branch. The root `render.yaml` specifies a free Node service. Supply `DATABASE_URL` and `ADMIN_SETUP_TOKEN` when prompted. Render generates `JWT_SECRET`. For Render Postgres, make sure the Web Service and database share a region. You can specify its region in the Blueprint before connecting it or use the manual configuration below.

To configure the service manually, use **New → Web Service**, select your repo and branch, choose **Node** and **Free**, and clear Root Directory so Render runs commands from the repository root. In an existing service, update the settings below and check the deployed branch contains these files.

| Render setting | Value |
| --- | --- |
| Build Command | `npm run render:build` |
| Start Command | `npm run render:start` |
| Health Check Path | `/api/health` |

Generate two distinct secrets. Use the first for `JWT_SECRET` if setting it manually, and the second for `ADMIN_SETUP_TOKEN`.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set the variables in the service's **Environment** settings.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your PostgreSQL connection string |
| `JWT_SECRET` | First secret or the Blueprint-generated secret |
| `ADMIN_SETUP_TOKEN` | Second secret, entered privately during initial staff setup |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `24.x` |
| `TRUST_PROXY_HOPS` | `1` for the Render reverse proxy |
| `DIRECT_DATABASE_URL` | Optional direct URL for migrations when the runtime URL is pooled |

The build script runs `npm ci --include=dev && npm run db:generate && npm run build`. Keeping dev dependencies during installation provides both Vite and the Prisma CLI with `NODE_ENV=production`. The start script runs `npm run db:migrate && npm run db:seed && npm run start`, and the root start script launches the backend workspace.

If an existing Render service still shows the old commands, set these values in its **Settings**, then choose **Manual Deploy → Clear build cache & deploy** once after pushing the changes. Keep the repository root as the service root. The source directories are `backend/src` and `frontend/src`.

Render supplies the port. The start command applies pending migrations and runs the seed before launching the server. The production seed fills missing site-text defaults and initializes the catalog once. Edits, deletions and existing admin credentials survive later starts. The seed omits demo staff and appointments in production. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Render deploy steps](https://render.com/docs/deploys)

### Optional separate frontend

For the single service, leave `CORS_ORIGIN` and `VITE_API_URL` blank. With a separate static frontend, configure the exact frontend origin in backend `CORS_ORIGIN` (comma-separated for multiple origins). Set `VITE_API_URL` to the backend HTTPS origin when building the frontend. Rebuild after changing it. Configure the frontend host to rewrite client routes to `index.html`. The configured backend then receives API requests, live text events, and requests for uploaded photos.

## 4. Verify the live service

1. Open `https://YOUR-SERVICE.onrender.com/api/health` and check for `{"status":"ok"}`.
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

Run `npm run db:generate` and `npm run db:migrate` from the repository root. The latter uses the checked-in migration history. For a disposable database where you specifically want schema push, run `npx prisma db push --config prisma.config.ts` with that database's URL. Use a fresh PostgreSQL database for the first deployment. If Prisma reports P3005 for a database previously populated by schema push, inspect and baseline the existing database before running migrations. Preserve any existing data.
