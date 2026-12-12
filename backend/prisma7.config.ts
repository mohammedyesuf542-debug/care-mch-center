import { databaseProvider } from './src/config.js'
import { defineConfig, env } from 'prisma/config'

const url = env('DATABASE_URL')
const postgres = databaseProvider(url) === 'postgresql'
const migrationUrl = postgres ? (process.env.DIRECT_DATABASE_URL || url) : url
if (databaseProvider(migrationUrl) !== databaseProvider(url)) {
  throw new Error('DIRECT_DATABASE_URL must point to the PostgreSQL database used by DATABASE_URL.')
}

export default defineConfig({
  schema: postgres ? 'prisma/schema.postgresql.prisma' : 'prisma/schema.prisma',
  migrations: {
    path: postgres ? 'prisma/postgresql-migrations' : 'prisma/migrations',
    seed: 'node prisma/seed.js'
  },
  datasource: { url: migrationUrl }
})
