import { setupToken } from './auth.js'
import { port, production, sampleEmail, samplePassword } from './config.js'
import { db } from './database.js'
import bcrypt from 'bcryptjs'
import { access } from 'node:fs/promises'
import { createApp } from './app.js'


if (production) {
  await access(new URL('../../frontend/dist/index.html', import.meta.url)).catch(() => {
    throw new Error('The frontend build is missing. Run npm run build before starting production.')
  })
}
await db.$connect()
if (production) {
  const admins = await db.adminUser.findMany({ where: { role: 'ADMIN' } })
  if ((!admins.length && Buffer.byteLength(setupToken()) < 32) || admins.some(admin => admin.email === sampleEmail) ||
    (await Promise.all(admins.map(admin => bcrypt.compare(samplePassword, admin.passwordHash)))).some(Boolean)) {
    await db.$disconnect()
    throw new Error('Remove demo credentials. Provision a clinic admin or set ADMIN_SETUP_TOKEN to at least 32 bytes.')
  }
}
const server = createApp(db, { serveFrontend: true }).listen(port,
  process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1'), () => console.log('Care MCH API listening on port ' + port))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => { await db.$disconnect() })
    setTimeout(() => server.closeAllConnections(), 5000).unref()
  })
}



