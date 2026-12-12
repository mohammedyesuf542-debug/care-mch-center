import express from 'express'
import { mountDirectory } from './directory.js'
import { mountAuth } from './auth.js'
import { mountUploads } from './uploads.js'
import { mountSiteContent } from './site-content.js'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { fileURLToPath } from 'node:url'
import { extname } from 'node:path'
import { databaseProvider, enforceHttps, origins } from './config.js'
import { appointmentDate, appointmentInput, serviceInput, statusInput, statuses, tipInput } from './validation.js'

const transitions = { PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCELLED'] }
const serviceOrder = [{ displayOrder: 'asc' }, { id: 'asc' }]

function validate(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Check the submitted fields.',
        fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.'), issue.message]))
      })
    }
    req.input = parsed.data
    next()
  }
}

const builtFrontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

function frontendApiOrigin() {
  try {
    const url = new URL(process.env.VITE_API_URL)
    if (['http:', 'https:'].includes(url.protocol)) return [url.origin]
  } catch { /* Same-origin deployment needs no extra CSP origin. */ }
  return []
}

export function createApp(db, { serveFrontend = false, frontendDirectory = builtFrontend, uploadDirectory } = {}) {
  const app = express()
  const postgres = databaseProvider() === 'postgresql'
  const upstream = frontendApiOrigin()
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS))
  app.use(helmet({ strictTransportSecurity: enforceHttps ? undefined : false,
    contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'https:', ...upstream], connectSrc: ["'self'", ...upstream], upgradeInsecureRequests: enforceHttps ? [] : null } } }))
  app.use(['/api', '/uploads'], cors({ origin: (origin, callback) => callback(null, !origin || origins.includes(origin)) }))
  app.use('/api', express.json({ limit: '72kb' }))
  const limit = (max, minutes) => rateLimit({
    limit: max, windowMs: minutes * 60_000, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Please try again shortly.' }
  })

  const admin = mountAuth(app, db, validate, limit)
  mountUploads(app, admin, limit, { directory: uploadDirectory, photos: postgres ? db.uploadedPhoto : undefined })
  mountSiteContent(app, db, admin, validate)
  app.get('/api/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`
    const commit = process.env.RAILWAY_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT
    if (commit && /^[0-9a-f]{7,40}$/i.test(commit)) res.set('X-Care-Release', commit)
    res.set('Cache-Control', 'no-store').json({ status: 'ok' })
  })
  app.get('/api/services', async (_req, res) => {
    res.json(await db.service.findMany({ where: { isActive: true }, orderBy: serviceOrder }))
  })
  app.get('/api/admin/services', admin, async (_req, res) => {
    res.json(await db.service.findMany({ orderBy: serviceOrder }))
  })
  app.post('/api/services', admin, validate(serviceInput), async (req, res) => {
    res.status(201).json(await db.service.create({ data: req.input }))
  })
  app.put('/api/services/:id', admin, validate(serviceInput), async (req, res) => {
    res.json(await db.service.update({ where: { id: req.params.id }, data: req.input }))
  })
  app.delete('/api/services/:id', admin, async (req, res) => {
    await db.service.update({ where: { id: req.params.id }, data: { isActive: false } })
    res.sendStatus(204)
  })

  app.post('/api/appointments', limit(15, 15), validate(appointmentInput), async (req, res) => {
    const { preferredDate, ...details } = req.input
    const localTime = new Date(preferredDate + 'T' + details.preferredTime + ':00+03:00')
    if (localTime <= new Date()) {
      return res.status(400).json({ error: 'Choose a future appointment time in Addis Ababa.', fields: { preferredTime: 'Future time required.' } })
    }
    const appointment = await db.$transaction(async tx => {
      const service = await tx.service.findFirst({ where: { id: details.serviceId, isActive: true } })
      if (!service) return null
      return tx.appointment.create({
        data: { ...details, preferredDate: new Date(preferredDate + 'T00:00:00Z') },
        select: { id: true, status: true, preferredDate: true, preferredTime: true }
      })
    })
    if (!appointment) return res.status(400).json({ error: 'Select an available service.', fields: { serviceId: 'Unavailable service.' } })
    res.set('Cache-Control', 'no-store').status(201).json(appointment)
  })
  app.get('/api/appointments', admin, async (req, res) => {
    const { status, search, date, seen, page = '1' } = req.query
    const pageNumber = Number(page)
    if ((status && !statuses.includes(status)) || (search !== undefined && (typeof search !== 'string' || search.length > 100)) ||
      (date !== undefined && date !== '' && !appointmentDate.safeParse(date).success) ||
      (seen !== undefined && !['', 'seen', 'unseen'].includes(seen)) ||
      !Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 100000) {
      return res.status(400).json({ error: 'Invalid appointment filter.' })
    }
    const query = search?.trim()
    const phone = query?.replace(/[\s().-]/g, '').replace(/^(?:\+251|00251|0)/, '')
    const where = {
      status: status || undefined,
      preferredDate: date ? new Date(date + 'T00:00:00Z') : undefined,
      seenAt: seen === 'seen' ? { not: null } : seen === 'unseen' ? null : undefined,
      OR: query ? [{ patientName: { contains: query, ...(postgres ? { mode: 'insensitive' } : {}) } }, ...(phone ? [{ phone: { contains: phone } }] : [])] : undefined
    }
    const [items, total] = await db.$transaction([
      db.appointment.findMany({ where, include: { service: { select: { titleEn: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 25, skip: (pageNumber - 1) * 25 }),
      db.appointment.count({ where })
    ])
    res.json({ items, total, page: pageNumber, pageSize: 25 })
  })
  app.put('/api/appointments/:id/seen', admin, async (req, res) => {
    const { id } = req.params
    await db.appointment.updateMany({ where: { id, seenAt: null }, data: { seenAt: new Date() } })
    const appointment = await db.appointment.findUnique({ where: { id }, select: { seenAt: true } })
    if (!appointment) return res.status(404).json({ error: 'Appointment not found.' })
    res.json(appointment)
  })
  app.patch('/api/appointments/:id', admin, validate(statusInput), async (req, res) => {
    const { id } = req.params
    const current = await db.appointment.findUnique({ where: { id } })
    if (!current) return res.status(404).json({ error: 'Appointment not found.' })
    if (current.status === req.input.status) return res.json(current)
    if (!transitions[current.status]?.includes(req.input.status)) {
      return res.status(409).json({ error: 'This status change is unavailable.' })
    }
    const result = await db.appointment.updateMany({ where: { id, status: current.status }, data: req.input })
    if (!result.count) return res.status(409).json({ error: 'The appointment changed. Refresh and try again.' })
    res.json({ ...current, status: req.input.status })
  })
  app.get('/api/admin/dashboard', admin, async (_req, res) => {
    const [total, pending, confirmed, unseen, activeServices] = await db.$transaction([
      db.appointment.count(),
      db.appointment.count({ where: { status: 'PENDING' } }),
      db.appointment.count({ where: { status: 'CONFIRMED' } }),
      db.appointment.count({ where: { seenAt: null, status: { in: ['PENDING', 'CONFIRMED'] } } }),
      db.service.count({ where: { isActive: true } })
    ])
    res.json({ total, active: pending + confirmed, pending, confirmed, unseen, activeServices })
  })
  app.get('/api/health-tips', async (_req, res) => {
    res.json(await db.healthTip.findMany({ where: { publishedAt: { lte: new Date() } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }] }))
  })
  app.post('/api/health-tips', admin, validate(tipInput), async (req, res) => {
    res.status(201).json(await db.healthTip.create({ data: req.input }))
  })

  app.get('/api/admin/health-tips', admin, async (_req, res) => {
    res.json(await db.healthTip.findMany({ orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }] }))
  })
  app.put('/api/health-tips/:id', admin, validate(tipInput), async (req, res) => {
    res.json(await db.healthTip.update({ where: { id: req.params.id }, data: req.input }))
  })
  app.delete('/api/health-tips/:id', admin, async (req, res) => {
    await db.healthTip.delete({ where: { id: req.params.id } })
    res.sendStatus(204)
  })

  mountDirectory(app, db, admin, validate)

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
  app.use('/uploads', (_req, res) => res.sendStatus(404))
  if (serveFrontend) {
    app.use('/assets', express.static(frontendDirectory + '/assets', { index: false, immutable: true, maxAge: '1y' }))
    app.use(express.static(frontendDirectory, { index: false }))
    app.get('/{*path}', (req, res, next) => {
      if (!req.accepts('html') || extname(req.path) || /^\/(?:assets|images)(?:\/|$)/i.test(req.path)) return next()
      res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: frontendDirectory })
    })
  }
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (error.type === 'encoding.unsupported') return res.status(415).json({ error: 'Compressed uploads are not supported.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' })
    if (error.status === 404) return res.sendStatus(404)
    if (error.code === 'P2025') return res.status(404).json({ error: 'Record not found.' })
    if (error.code === 'P2002') return res.status(409).json({ error: 'That identifier is already in use.' })
    if (error.code === 'P2034') return res.status(409).json({ error: 'Please retry the request.' })
    console.error('Server error', error.code || error.name)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })
  return app
}
