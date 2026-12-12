import { createHash, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { jwtSecret, production, sampleEmail, samplePassword } from './config.js'

const tokenOptions = { algorithm: 'HS256', issuer: 'care-mch', audience: 'care-mch-admin' }
const dummyHash = bcrypt.hashSync('unused-local-login-hash', 12)
const identifier = z.string().trim().min(1).max(254).toLowerCase()
const password = z.string().min(1).max(72).refine(value => Buffer.byteLength(value) <= 72, 'Use at most 72 UTF-8 bytes.')
const newPassword = password.refine(value => value.length >= 12, 'Use at least 12 characters.')
const details = {
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,39}$/, 'Use 3–40 letters, numbers, dots, underscores, or hyphens.'),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  fullName: z.string().trim().min(1).max(100)
}
const loginInput = z.object({
  identifier: identifier.optional(), username: identifier.optional(), email: identifier.optional(), password
}).strict().refine(body => [body.identifier, body.username, body.email].filter(Boolean).length === 1, {
  message: 'Enter one username or email.', path: ['identifier']
})
const setupInput = z.object({ ...details, password: newPassword, setupToken: z.string().max(512).optional() }).strict()
const credentialInput = z.object({ ...details, currentPassword: password, newPassword: newPassword.optional() }).strict()
const publicAccount = { id: true, username: true, email: true, fullName: true, role: true }
const digest = value => createHash('sha256').update(value).digest()
export const setupToken = () => process.env.ADMIN_SETUP_TOKEN || ''

function session(user) {
  return {
    token: jwt.sign({ version: user.credentialVersion }, jwtSecret, { ...tokenOptions, subject: user.id, expiresIn: '1h' }),
    user: { username: user.username, email: user.email, fullName: user.fullName, role: user.role }
  }
}

export function mountAuth(app, db, validate, limit) {
  const attempts = limit(10, 15)
  app.use('/api/auth', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })

  async function admin(req, res, next) {
    res.set('Cache-Control', 'no-store')
    let claims
    try {
      claims = jwt.verify(req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1], jwtSecret, {
        algorithms: [tokenOptions.algorithm], issuer: tokenOptions.issuer, audience: tokenOptions.audience
      })
    } catch {
      return res.status(401).json({ error: 'Sign in to continue.' })
    }
    if (typeof claims.sub !== 'string') return res.status(401).json({ error: 'Sign in to continue.' })
    const user = await db.adminUser.findUnique({
      where: { id: claims.sub }, select: { ...publicAccount, credentialVersion: true }
    })
    if (user?.role !== 'ADMIN' || user.credentialVersion !== claims.version) {
      return res.status(401).json({ error: 'Sign in to continue.' })
    }
    req.admin = user
    next()
  }

  app.get('/api/auth/status', async (_req, res) => {
    const setupRequired = !(await db.adminUser.count({ where: { role: 'ADMIN' } }))
    res.json({ setupRequired, setupTokenRequired: setupRequired && Boolean(setupToken()) })
  })
  app.post('/api/auth/setup', attempts, validate(setupInput), async (req, res) => {
    const { password, setupToken: supplied, ...account } = req.input
    if (await db.adminUser.count({ where: { role: 'ADMIN' } })) {
      return res.status(409).json({ error: 'An administrator has already been configured.' })
    }
    const token = setupToken()
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)
    if (token ? !timingSafeEqual(digest(token), digest(supplied || '')) : (production || !local)) {
      return res.status(403).json({ error: 'A valid setup code is required.' })
    }
    if (production && (account.email === sampleEmail || password === samplePassword)) {
      return res.status(400).json({ error: 'Choose clinic credentials.' })
    }
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await db.$transaction(async tx => {
      if (await tx.adminUser.count({ where: { role: 'ADMIN' } })) return null
      return tx.adminUser.create({ data: { id: 'clinic-initial-admin', ...account, passwordHash } })
    })
    if (!user) return res.status(409).json({ error: 'An administrator has already been configured.' })
    res.status(201).json(session(user))
  })
  app.post('/api/auth/login', attempts, validate(loginInput), async (req, res) => {
    const login = req.input.identifier || req.input.username || req.input.email
    const where = login.includes('@') ? { email: login } : { username: login }
    const user = await db.adminUser.findUnique({ where })
    const valid = await bcrypt.compare(req.input.password, user?.passwordHash || dummyHash)
    if (!valid || user?.role !== 'ADMIN') return res.status(401).json({ error: 'Invalid username, email, or password.' })
    res.json(session(user))
  })
  app.get('/api/auth/credentials', admin, (req, res) => {
    const { username, email, fullName } = req.admin
    res.json({ username, email, fullName })
  })
  app.put('/api/auth/credentials', admin, attempts, validate(credentialInput), async (req, res) => {
    const { currentPassword, newPassword, ...account } = req.input
    const current = await db.adminUser.findUnique({ where: { id: req.admin.id } })
    if (!current || !await bcrypt.compare(currentPassword, current.passwordHash)) {
      return res.status(403).json({ error: 'The current password is incorrect.' })
    }
    if (production && (account.email === sampleEmail || newPassword === samplePassword)) {
      return res.status(400).json({ error: 'Choose clinic credentials.' })
    }
    const result = await db.adminUser.updateMany({
      where: { id: current.id, credentialVersion: req.admin.credentialVersion },
      data: { ...account, ...(newPassword ? { passwordHash: await bcrypt.hash(newPassword, 12) } : {}),
        credentialVersion: { increment: 1 } }
    })
    if (!result.count) return res.status(409).json({ error: 'The account changed. Sign in again.' })
    res.json(session({ ...current, ...account, credentialVersion: current.credentialVersion + 1 }))
  })
  return admin
}
