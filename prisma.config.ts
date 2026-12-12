import { fileURLToPath } from 'node:url'
import { databaseProvider, sqliteDatabaseUrl } from './backend/src/database-config.js'
import { defineConfig, env } from 'prisma/config'

const url = env('DATABASE_URL')
const postgres = databaseProvider(url) === 'postgresql'
const sqliteUrl = postgres ? '' : sqliteDatabaseUrl(url)
// Prisma's schema engine expects an absolute Windows file path without the URI authority slashes.
const migrationUrl = postgres ? (process.env.DIRECT_DATABASE_URL || url) :
  process.platform === 'win32' && sqliteUrl.startsWith('file:///')
    ? 'file:' + fileURLToPath(sqliteUrl).replaceAll('\\', '/')
    : sqliteUrl
if (databaseProvider(migrationUrl) !== databaseProvider(url)) {
  throw new Error('DIRECT_DATABASE_URL must point to the PostgreSQL database used by DATABASE_URL.')
}

export default defineConfig({
  schema: postgres ? 'backend/prisma/schema.postgresql.prisma' : 'backend/prisma/schema.prisma',
  migrations: {
    path: postgres ? 'backend/prisma/postgresql-migrations' : 'backend/prisma/migrations',
    seed: 'node backend/prisma/seed.js'
  },
  datasource: { url: migrationUrl }
})

