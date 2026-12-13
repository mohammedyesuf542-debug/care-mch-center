import defaults from '../../frontend/src/site-content.json' with { type: 'json' }
import { z } from 'zod'

const defaultRows = new Map(defaults.map(entry => [entry.key, entry]))
const key = z.string().trim().regex(/^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/).max(100)
const value = z.string().trim().max(3000)
const values = { valueEn: value, valueAm: value }
const edit = z.object({ key, ...values }).strict()
const create = edit.extend({
  section: z.string().trim().min(1).max(60),
  labelEn: z.string().trim().min(1).max(120),
  labelAm: z.string().trim().min(1).max(120)
}).strict()

const webLinks = new Set(['contact.map', 'contact.telegram', 'contact.tiktok', 'contact.instagram'])
const optional = new Set(['contact.hours', 'contact.phone', 'contact.email', ...webLinks])
function isHttpsLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password }
  catch { return false }
}
function contentInput(schema) {
  return schema.superRefine((entry, context) => {
    for (const field of ['valueEn', 'valueAm']) {
      const value = entry[field]
      if (defaultRows.has(entry.key) && !optional.has(entry.key) && !value) {
        context.addIssue({ code: 'custom', path: [field], message: 'Enter a value for this language.' })
      }
      if (webLinks.has(entry.key) && value && !isHttpsLink(value)) {
        context.addIssue({ code: 'custom', path: [field], message: 'Enter a valid HTTPS link.' })
      }
      if (entry.key === 'contact.email' && value && !z.email().safeParse(value).success) {
        context.addIssue({ code: 'custom', path: [field], message: 'Enter a valid email address.' })
      }
      if (entry.key === 'contact.phone' && value &&
        (!/^[+\d .()-]+$/.test(value) || value.replace(/\D/g, '').length < 3)) {
        context.addIssue({ code: 'custom', path: [field], message: 'Enter a phone number.' })
      }
    }
  })
}
export function mountSiteContent(app, db, admin, validate) {
  const listeners = new Set()
  function publish() {
    for (const listener of listeners) listener.write('event: site-copy\ndata: {}\n\n')
  }
  app.get('/api/site-content/events', (_req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
    res.flushHeaders()
    listeners.add(res)
    const keepAlive = setInterval(() => res.write(': keep-alive\n\n'), 25000)
    res.once('close', () => {
      clearInterval(keepAlive)
      listeners.delete(res)
    })
  })
  app.get('/api/site-content', async (_req, res) => {
    const records = new Map(defaultRows)
    for (const entry of await db.siteContent.findMany()) records.set(entry.key, entry)
    res.set('Cache-Control', 'no-store').json([...records.values()].sort((a, b) =>
      a.section.localeCompare(b.section) || a.key.localeCompare(b.key)))
  })
  app.post('/api/site-content', admin, validate(contentInput(create)), async (req, res) => {
    const record = await db.siteContent.create({ data: req.input })
    publish()
    res.status(201).json(record)
  })
  app.put('/api/site-content', admin, validate(contentInput(edit)), async (req, res) => {
    const { key, ...data } = req.input
    const fallback = defaultRows.get(key)
    const result = fallback
      ? await db.siteContent.upsert({ where: { key }, update: data, create: { ...fallback, ...data } })
      : await db.siteContent.update({ where: { key }, data })
    publish()
    res.json(result)
  })
}



