import { photoUrl } from './photo-url.js'
import { z } from 'zod'
import { clinicZone } from './config.js'

const text = max => z.string().trim().min(1).max(max)
const optional = max => z.string().trim().max(max).optional().transform(value => value || null)
const email = z.email().max(254)
export const statuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']
export const categories = ['MATERNAL', 'CHILD', 'FAMILY']
export const appointmentDate = z.iso.date()
export const statusInput = z.object({ status: z.enum(statuses) }).strict()
export const phonePattern = /^(?:\+251|00251|0)[1-9]\d{8}$/

export function clinicDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: clinicZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now)
  return ['year', 'month', 'day'].map(part => parts.find(entry => entry.type === part).value).join('-')
}

export const appointmentInput = z.object({
  patientName: text(100).pipe(z.string().min(2)),
  phone: text(30).transform(value => value.replace(/[\s().-]/g, ''))
    .refine(value => phonePattern.test(value), 'Enter an Ethiopian phone number.')
    .transform(value => '+251' + value.slice(-9)),
  email: z.union([email, z.literal('')]).optional().transform(value => value || null),
  serviceId: text(80),
  preferredDate: appointmentDate.refine(value => value >= clinicDate(), 'Choose today or a future date.'),
  preferredTime: z.iso.time({ precision: -1 }),
  notes: optional(1000)
}).strict()

export const serviceInput = z.object({
  titleEn: text(120), titleAm: text(120), category: z.enum(categories),
  descriptionEn: text(1200), descriptionAm: text(1200), priceInfo: optional(120), priceInfoAm: optional(120), photoUrl,
  durationMinutes: z.number().int().min(5).max(1440),
  isActive: z.boolean().default(true), displayOrder: z.number().int().min(0).max(10000).default(0)
}).strict()

export const tipInput = z.object({
  titleEn: text(120), titleAm: text(120), summaryEn: text(350), summaryAm: text(350),
  contentEn: text(12000), contentAm: text(12000), tag: text(60), photoUrl
}).strict()


