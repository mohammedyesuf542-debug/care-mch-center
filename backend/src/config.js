import { randomBytes } from 'node:crypto'

export { databaseProvider } from './database-config.js'

export const production = process.env.NODE_ENV === 'production'
export const jwtSecret = process.env.JWT_SECRET || randomBytes(48).toString('hex')
if (production && (!process.env.JWT_SECRET || Buffer.byteLength(jwtSecret) < 32)) {
  throw new Error('Set a unique JWT_SECRET of at least 32 bytes for production.')
}
export const port = Number(process.env.PORT || 4000)
export const origins = (process.env.CORS_ORIGIN || process.env.CORS_ORIGINS || (production ? '' :
  'http://localhost:5173,http://127.0.0.1:5173')).split(',').map(origin => origin.trim().replace(/\/+$/, '')).filter(Boolean)
const appOrigin = process.env.APP_ORIGIN ? new URL(process.env.APP_ORIGIN) : null
if (appOrigin && (!['http:', 'https:'].includes(appOrigin.protocol) || appOrigin.href !== appOrigin.origin + '/')) {
  throw new Error('APP_ORIGIN must be an HTTP or HTTPS origin without a path.')
}
export const enforceHttps = production && appOrigin?.protocol !== 'http:'
export const clinicZone = 'Africa/Addis_Ababa'
export const sampleEmail = 'admin@caremch.com'
export const samplePassword = 'CareMCH@2026'
