import { databaseProvider } from './config.js'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PrismaLibSql } from '@prisma/adapter-libsql'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'

export function createDatabase(source = process.env.DATABASE_URL) {
  const provider = databaseProvider(source)
  if (provider === 'postgresql') {
    const url = new URL(source)
    const schema = url.searchParams.get('schema') || 'public'
    return new PrismaClient({ adapter: new PrismaPg({
      connectionString: source, max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 20000
    }, { schema }) })
  }
  const url = source.startsWith('file:./')
    ? pathToFileURL(fileURLToPath(new URL('../' + source.slice('file:'.length), import.meta.url))).href
    : source
  return new PrismaClient({ adapter: new PrismaLibSql({ url }) })
}
export const db = createDatabase()
