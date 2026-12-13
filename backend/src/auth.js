import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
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
const accountProfile = { username: details.username, email: details.email.optional(), fullName: details.fullName.optional() }
const setupInput = z.object({ ...accountProfile, password: newPassword, setupToken: z.string().max(512).optional() }).strict()
const credentialInput = z.object({ ...accountProfile, currentPassword: password, newPassword: password.optional() }).strict()
const staffInput = z.object({ ...accountProfile, password, currentPassword: password.optional() }).strict()
const pin = /^[0-9]{4}$/
const loopback = address => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)
const allowLocalPin = req => !production && process.env.ALLOW_LOCAL_STAFF_PIN === 'true' &&
  loopback(req.ip) && loopback(req.socket.remoteAddress)
const allowedNewPassword = (value, req) => value.length >= 12 || (allowLocalPin(req) && pin.test(value))
const protectedUsername = 'care'
const protectedError = { error: 'The care account is protected.' }
const editableUsername = { OR: [{ username: null }, { username: { not: protectedUsername } }] }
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
  const loginAttempts = limit(10, 15)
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
    res.json({ setupRequired, setupTokenRequired: setupRequired && Boolean(setupToken()), localPin: allowLocalPin(_req) })
  })
  app.post('/api/auth/setup', limit(10, 15), validate(setupInput), async (req, res) => {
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
      return tx.adminUser.create({ data: { id: 'clinic-initial-admin', ...account,
        fullName: account.fullName || account.username, email: account.email || randomUUID() + '@staff.invalid', passwordHash } })
    })
    if (!user) return res.status(409).json({ error: 'An administrator has already been configured.' })
    res.status(201).json(session(user))
  })
  app.post('/api/auth/login', loginAttempts, validate(loginInput), async (req, res) => {
    const login = req.input.identifier || req.input.username || req.input.email
    const where = login.includes('@') ? { email: login } : { username: login }
    const user = await db.adminUser.findUnique({ where })
    const valid = await bcrypt.compare(req.input.password, user?.passwordHash || dummyHash)
    if (!valid || user?.role !== 'ADMIN' || (pin.test(req.input.password) && !allowLocalPin(req))) return res.status(401).json({ error: 'Invalid username, email, or password.' })
    res.json(session(user))
  })
  app.get('/api/auth/staff', admin, async (req, res) => {
    const accounts = await db.adminUser.findMany({
      where: { role: 'ADMIN' }, select: publicAccount, orderBy: { username: 'asc' }
    })
    res.json(accounts.map(({ id, username }) => ({ id, username, isCurrent: id === req.admin.id, isProtected: username === protectedUsername })))
  })
  app.delete('/api/auth/staff/:id', admin, limit(10, 15), async (req, res) => {
    const { id } = req.params
    if (id === req.admin.id && req.admin.username === protectedUsername) return res.status(403).json(protectedError)
    if (id === req.admin.id) return res.status(409).json({ error: 'You cannot remove the account you are using.' })

    const result = await db.$transaction(async tx => {
      const actor = await tx.adminUser.findFirst({
        where: { id: req.admin.id, role: 'ADMIN', credentialVersion: req.admin.credentialVersion },
        select: { id: true }
      })
      if (!actor) return null
      const target = await tx.adminUser.findUnique({ where: { id }, select: { username: true } })
      if (target?.username === protectedUsername) return { protected: true }
      return tx.adminUser.deleteMany({ where: { id, role: 'ADMIN', ...editableUsername } })
    }, { isolationLevel: 'Serializable' })
    if (!result) return res.status(409).json({ error: 'The session changed. Sign in again.' })
    if (result.protected) return res.status(403).json(protectedError)
    if (!result.count) return res.status(404).json({ error: 'Staff account not found.' })
    res.sendStatus(204)
  })
  app.post('/api/auth/staff', admin, limit(10, 15), validate(staffInput), async (req, res) => {
    const { currentPassword, password, ...account } = req.input
    const current = await db.adminUser.findUnique({ where: { id: req.admin.id } })
    if (current?.credentialVersion !== req.admin.credentialVersion ||
      (currentPassword && !await bcrypt.compare(currentPassword, current.passwordHash))) {
      return res.status(403).json({ error: 'The current password is incorrect or the session changed.' })
    }
    if (!allowedNewPassword(password, req)) {
      return res.status(400).json({ error: 'Use a password of at least 12 characters.' })
    }
    if (account.email === sampleEmail || password === samplePassword || password === currentPassword) {
      return res.status(400).json({ error: 'Choose a unique password and clinic email for the new account.' })
    }
    try {
      const user = await db.adminUser.create({
        data: { ...account, fullName: account.fullName || account.username,
          email: account.email || randomUUID() + '@staff.invalid', passwordHash: await bcrypt.hash(password, 12) },
        select: { id: true, username: true, role: true }
      })
      res.status(201).json(user)
    } catch (error) {
      if (error.code !== 'P2002') throw error
      res.status(409).json({ error: 'That username or email is already in use.' })
    }
  })
  app.patch('/api/auth/staff/:id', admin, limit(10, 15), validate(credentialInput), async (req, res) => {
    const { id } = req.params
    const { currentPassword, newPassword, username } = req.input
    const target = await db.adminUser.findUnique({ where: { id }, select: { username: true } })
    if (target?.username === protectedUsername) return res.status(403).json(protectedError)
    if (id === req.admin.id) return res.status(409).json({ error: 'Use your own sign-in settings to edit this account.' })
    const current = await db.adminUser.findUnique({ where: { id: req.admin.id } })
    if (current?.credentialVersion !== req.admin.credentialVersion ||
      !await bcrypt.compare(currentPassword, current.passwordHash)) {
      return res.status(403).json({ error: 'The current password is incorrect or the session changed.' })
    }
    if (newPassword && (!allowedNewPassword(newPassword, req) ||
      newPassword === samplePassword || newPassword === currentPassword)) {
      return res.status(400).json({ error: 'Choose a unique password that meets the password requirements.' })
    }
    const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : undefined
    try {
      const user = await db.adminUser.update({
        where: { id, role: 'ADMIN', ...editableUsername },
        data: { username, passwordHash, credentialVersion: { increment: 1 } },
        select: { id: true, username: true }
      })
      res.json(user)
    } catch (error) {
      if (error.code !== 'P2002') throw error
      res.status(409).json({ error: 'That username is already in use.' })
    }
  })
  app.get('/api/auth/credentials', admin, (req, res) => {
    const { username, email, fullName } = req.admin
    res.json({ username, email, fullName })
  })
  app.put('/api/auth/credentials', admin, limit(10, 15), validate(credentialInput), async (req, res) => {
    if (req.admin.username === protectedUsername) return res.status(403).json(protectedError)
    const { currentPassword, newPassword, ...account } = req.input
    const current = await db.adminUser.findUnique({ where: { id: req.admin.id } })
    if (!current || !await bcrypt.compare(currentPassword, current.passwordHash)) {
      return res.status(403).json({ error: 'The current password is incorrect.' })
    }
    if (newPassword && !allowedNewPassword(newPassword, req)) {
      return res.status(400).json({ error: 'Use a password of at least 12 characters.' })
    }
    if (production && (account.email === sampleEmail || newPassword === samplePassword)) {
      return res.status(400).json({ error: 'Choose clinic credentials.' })
    }
    const result = await db.adminUser.updateMany({
      where: { id: current.id, credentialVersion: req.admin.credentialVersion, ...editableUsername },
      data: { ...account, ...(newPassword ? { passwordHash: await bcrypt.hash(newPassword, 12) } : {}),
        credentialVersion: { increment: 1 } }
    })
    if (!result.count) return res.status(409).json({ error: 'The account changed. Sign in again.' })
    res.json(session({ ...current, ...account, credentialVersion: current.credentialVersion + 1 }))
  })
  return admin
}
