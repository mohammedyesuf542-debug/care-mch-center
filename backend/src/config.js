import dotenv from 'dotenv'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })
process.env.DATABASE_URL ||= 'file:./dev.db'

export function databaseProvider(url = process.env.DATABASE_URL) {
  if (/^postgres(?:ql)?:\/\//i.test(url)) return 'postgresql'
  if (url.startsWith('file:')) return 'sqlite'
  throw new Error('DATABASE_URL must be a PostgreSQL connection URL or a SQLite file URL.')
}

export const production = process.env.NODE_ENV === 'production'
export const jwtSecret = process.env.JWT_SECRET || randomBytes(48).toString('hex')
if (production && (!process.env.JWT_SECRET || Buffer.byteLength(jwtSecret) < 32)) {
  throw new Error('Set a unique JWT_SECRET of at least 32 bytes for production.')
}
export const port = Number(process.env.PORT || 4000)
export const origins = (process.env.CORS_ORIGIN || process.env.CORS_ORIGINS || (production ? '' :
  'http://localhost:5173,http://127.0.0.1:5173')).split(',').map(origin => origin.trim().replace(/\/+$/, '')).filter(Boolean)
export const clinicZone = 'Africa/Addis_Ababa'
export const sampleEmail = 'admin@caremch.com'
export const samplePassword = 'CareMCH@2026'

