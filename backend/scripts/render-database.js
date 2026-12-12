import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { databaseProvider } from '../src/database-config.js'

const prisma = fileURLToPath(new URL('prisma.js', import.meta.url))
const schema = fileURLToPath(new URL('../prisma/schema.postgresql.prisma', import.meta.url))
const migrations = new URL('../prisma/postgresql-migrations/', import.meta.url)
const baseline = '20261212000000_cloud_init'

function validateEnvironment() {
  if (process.env.NODE_ENV !== 'production') throw new Error('Set NODE_ENV=production for Render.')
  if (databaseProvider() !== 'postgresql') throw new Error('Set DATABASE_URL to the Render or Neon PostgreSQL connection URL.')
  if (Buffer.byteLength(process.env.JWT_SECRET || '') < 32) {
    throw new Error('Configure a JWT_SECRET of at least 32 bytes before deploying.')
  }
}

function run(args, capture = false) {
  const result = spawnSync(process.execPath, [prisma, ...args], {
    encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
  })
  if (result.error) throw result.error
  return result
}

function ensureSuccess(result, failure) {
  if (result.status !== 0) throw new Error(failure)
}

function migrate() {
  const initial = run(['migrate', 'deploy'], true)
  process.stdout.write(initial.stdout || '')
  if (initial.status === 0) return
  if (!/\bP3005\b/.test(initial.stderr + initial.stdout)) {
    process.stderr.write(initial.stderr || '')
    throw new Error('PostgreSQL migration did not complete.')
  }

  const directories = readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory())
  if (directories.length !== 1 || directories[0].name !== baseline) {
    throw new Error('The database has no migration history. Automatic baselining requires the original single migration.')
  }

  console.log('Checking whether the existing PostgreSQL schema matches the initial migration.')
  const comparison = run(['migrate', 'diff', '--from-config-datasource', '--to-schema', schema, '--exit-code'])
  if (comparison.status === 2) {
    throw new Error('The existing PostgreSQL schema differs from the app schema. Review the differences before baselining.')
  }
  ensureSuccess(comparison, 'Could not verify the existing PostgreSQL schema.')
  ensureSuccess(run(['migrate', 'resolve', '--applied', baseline]), 'Could not record the verified baseline.')
  ensureSuccess(run(['migrate', 'deploy']), 'PostgreSQL migration did not complete after baselining.')
}

try {
  validateEnvironment()
  const command = process.argv[2]
  if (command === 'migrate') migrate()
  else if (command !== 'check') throw new Error('Expected check or migrate.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
