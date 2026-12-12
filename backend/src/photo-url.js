import { z } from 'zod'

export const photoUrl = z.union([z.string().trim().max(2048), z.null()]).optional()
  .transform(value => value === '' ? null : value)
  .refine(value => {
    if (value == null) return true
    if (/^\/uploads\/[\da-f-]{36}\.webp$/i.test(value) ||
      /^\/images\/[a-z0-9_-]+\.(?:jpeg|jpg|png|webp)$/i.test(value) || value === '/mother-and-baby.jpg') return true
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && !url.username && !url.password
    } catch {
      return false
    }
  }, 'Use an uploaded image, a clinic preset, or an HTTPS image URL.')
