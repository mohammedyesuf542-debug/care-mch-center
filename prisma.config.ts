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
function databaseTarget(source: string) {
  const connection = new URL(source)
  return [decodeURIComponent(connection.pathname), connection.searchParams.get('schema') || 'public'].join('\0')
}

if (postgres && (databaseProvider(migrationUrl) !== 'postgresql' || databaseTarget(migrationUrl) !== databaseTarget(url))) {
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
