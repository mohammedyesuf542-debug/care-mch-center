import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import express from 'express'
import sharp from 'sharp'

const supported = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png'], ['image/webp', 'webp']])
const isImage = req => supported.has(req.get('Content-Type')?.split(';')[0].trim().toLowerCase())
const signatures = {
  jpeg: buffer => buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255,
  png: buffer => buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  webp: buffer => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
}
const defaultDirectory = fileURLToPath(new URL('../uploads/', import.meta.url))

export function mountUploads(app, admin, limit, { directory = process.env.UPLOAD_DIR || defaultDirectory, photos } = {}) {
  app.post('/api/upload', admin, limit(30, 15), express.raw({
    type: isImage, limit: '5mb', inflate: false
  }), async (req, res) => {
    if (!isImage(req)) return res.status(415).json({ error: 'Select a JPEG, PNG, or WebP image.' })
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ error: 'Select an image to upload.' })
    }
    const expected = supported.get(req.get('Content-Type').split(';')[0].trim().toLowerCase())
    if (!signatures[expected](req.body)) return res.status(400).json({ error: 'The file does not match its selected image format.' })
    let image
    try {
      const input = sharp(req.body, { limitInputPixels: 24_000_000, failOn: 'warning' })
      const { format, pages } = await input.metadata()
      if (format !== expected || (pages ?? 1) > 1) {
        return res.status(415).json({ error: 'Choose a still image matching the selected format.' })
      }
      image = await input.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer()
    } catch {
      return res.status(400).json({ error: 'This image is damaged or exceeds 24 megapixels.' })
    }
    const id = randomUUID()
    const name = id + '.webp'
    if (photos) await photos.create({ data: { id, bytes: image } })
    else {
      await mkdir(directory, { recursive: true })
      await writeFile(join(directory, name), image, { flag: 'wx' })
    }
    res.status(201).json({ url: '/uploads/' + name })
  })
  app.get('/uploads/:name', async (req, res, next) => {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/i.test(req.params.name)) return next()
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
    if (photos) {
      const photo = await photos.findUnique({ where: { id: req.params.name.slice(0, -5) }, select: { bytes: true } })
      if (!photo) return res.sendStatus(404)
      return res.set('Cache-Control', 'public, max-age=31536000, immutable').type('image/webp').send(Buffer.from(photo.bytes))
    }
    res.sendFile(req.params.name, { root: resolve(directory), immutable: true, maxAge: '1y' }, error => {
      if (!error) return
      if (error.status === 404) return res.sendStatus(404)
      next(error)
    })
  })
}

