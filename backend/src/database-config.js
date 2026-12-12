import dotenv from 'dotenv'
import { fileURLToPath, pathToFileURL } from 'node:url'

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })
process.env.DATABASE_URL ||= 'file:./dev.db'

export function databaseProvider(url = process.env.DATABASE_URL) {
  if (/^postgres(?:ql)?:\/\//i.test(url)) return 'postgresql'
  if (url.startsWith('file:')) return 'sqlite'
  throw new Error('DATABASE_URL must be a PostgreSQL connection URL or a SQLite file URL.')
}

export function sqliteDatabaseUrl(source) {
  if (!source.startsWith('file:./')) return source
  return pathToFileURL(fileURLToPath(new URL('../' + source.slice('file:'.length), import.meta.url))).href
}
