import { photoUrl } from './photo-url.js'
import { z } from 'zod'
import { production } from './config.js'

const text = max => z.string().trim().min(1).max(max)
const name = { nameEn: text(120), nameAm: text(120) }
const visibility = {
  isActive: z.boolean().default(true),
  displayOrder: z.number().int().min(0).max(10000).default(0)
}
const doctorInput = z.object({
  ...name, photoUrl, roleEn: text(120), roleAm: text(120), specialtyEn: text(120), specialtyAm: text(120),
  bioEn: text(1800), bioAm: text(1800), ...visibility
}).strict()
const facilityInput = z.object({
  ...name, photoUrl, categoryEn: text(120), categoryAm: text(120),
  descriptionEn: text(1800), descriptionAm: text(1800), ...visibility
}).strict()

export function mountDirectory(app, db, admin, validate) {
  const orderBy = [{ displayOrder: 'asc' }, { id: 'asc' }]
  const publicWhere = {
    isActive: true,
    ...(production ? { NOT: { id: { startsWith: 'demo-' } } } : {})
  }

  for (const [name, model, schema] of [
    ['doctors', db.doctor, doctorInput],
    ['facilities', db.facility, facilityInput]
  ]) {
    const path = '/api/' + name
    const adminPath = '/api/admin/' + name

    app.get(path, async (_req, res) => {
      const records = await model.findMany({ where: publicWhere, orderBy })
      if (production && name === 'doctors' && !records.length) {
        return res.json(await model.findMany({ where: { isActive: true, id: { startsWith: 'demo-doctor-' } }, orderBy }))
      }
      res.json(records)
    })
    app.get(adminPath, admin, async (_req, res) => {
      res.json(await model.findMany({ orderBy }))
    })
    app.get(adminPath + '/:id', admin, async (req, res) => {
      res.json(await model.findUniqueOrThrow({ where: { id: req.params.id } }))
    })
    app.post(path, admin, validate(schema), async (req, res) => {
      const record = await model.create({ data: req.input })
      res.location(adminPath + '/' + record.id).status(201).json(record)
    })
    app.put(path + '/:id', admin, validate(schema), async (req, res) => {
      res.json(await model.update({ where: { id: req.params.id }, data: req.input }))
    })
    app.delete(path + '/:id', admin, async (req, res) => {
      await model.delete({ where: { id: req.params.id } })
      res.sendStatus(204)
    })
  }
}

