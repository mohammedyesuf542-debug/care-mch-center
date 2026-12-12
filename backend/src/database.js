import { databaseProvider, sqliteDatabaseUrl } from './database-config.js'
import { PrismaLibSql } from '@prisma/adapter-libsql'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'

export function createDatabase(source = process.env.DATABASE_URL) {
  const provider = databaseProvider(source)
  if (provider === 'postgresql') {
    const url = new URL(source)
    const schema = url.searchParams.get('schema') || 'public'
    return new PrismaClient({ adapter: new PrismaPg({
      connectionString: source, max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 20000
    }, { schema }) })
  }
  return new PrismaClient({ adapter: new PrismaLibSql({ url: sqliteDatabaseUrl(source) }) })
}
export const db = createDatabase()
