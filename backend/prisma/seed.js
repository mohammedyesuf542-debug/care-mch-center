import { parse } from 'dotenv'
import { existsSync, readFileSync } from 'node:fs'
import siteDefaults from '../../frontend/src/site-content.json' with { type: 'json' }
import bcrypt from 'bcryptjs'
import { attachDoctorExamplePhotos, seedDirectory, seedDoctorExamples } from './directory-seed.js'
import { db } from '../src/database.js'
import { databaseProvider, production, sampleEmail, samplePassword } from '../src/config.js'

const demo = process.env.SEED_DEMO !== 'false' && !production
const services = [
  ['antenatal', 'MATERNAL', 'Antenatal Care', 'የቅድመ ወሊድ ክትትል', 'Pregnancy checkups, birth preparation and time to discuss your questions with your care team.', 'የእርግዝና ምርመራ፣ የወሊድ ዝግጅት እና ጥያቄዎችን ከጤና ባለሙያ ጋር ለመወያየት የሚያስችል ቀጠሮ።', 35],
  ['delivery', 'MATERNAL', 'Delivery & Maternity', 'የወሊድ አገልግሎት', 'Discuss your birth plan, maternity care options and what to expect during labor and delivery.', 'ስለ ወሊድ ዕቅድ፣ የወሊድ አገልግሎት አማራጮች እና በምጥና በወሊድ ወቅት ስለሚጠበቁ ነገሮች ውይይት።', 40],
  ['immunization', 'CHILD', 'Child Immunization', 'የሕፃናት ክትባት', 'Review your child’s vaccination card and plan routine or catch-up immunizations with the care team.', 'የልጅዎን የክትባት ካርድ መገምገም እና መደበኛ ወይም ያመለጡ ክትባቶችን ከባለሙያ ጋር ማቀድ።', 20],
  ['well-baby', 'CHILD', 'Pediatric Well-Baby Checkup', 'የጤናማ ሕፃን ምርመራ', 'Check growth and development and ask about feeding, sleep and everyday care.', 'የሕፃኑን እድገት መከታተል እና ስለ አመጋገብ፣ እንቅልፍ እና ዕለታዊ እንክብካቤ ምክር ማግኘት።', 30],
  ['postnatal', 'MATERNAL', 'Postnatal Care', 'የድኅረ ወሊድ ክትትል', 'Support after birth, including a recovery check and help with feeding and newborn care.', 'የእናትን የድኅረ ወሊድ ጤና መከታተል፣ የጡት ማጥባት ድጋፍ እና የአራስ እንክብካቤ ምክር።', 35],
  ['family-planning', 'FAMILY', 'Family Planning & Maternal Counseling', 'የቤተሰብ ምጣኔ እና የእናቶች ምክር', 'A private conversation about family planning options and your reproductive health goals.', 'ስለ ቤተሰብ ምጣኔ አማራጮች እና የሥነ ተዋልዶ ጤና ፍላጎቶችዎ የግል ምክክር።', 30]
]
const tips = [
  ['first-visit', 'MATERNAL', 'Preparing for your first antenatal visit', 'ለመጀመሪያው የእርግዝና ቀጠሮ መዘጋጀት', 'A short checklist for your first pregnancy appointment.', 'ለመጀመሪያው የእርግዝና ቀጠሮ አጭር የዝግጅት ዝርዝር።', 'If you have previous health records, bring them along. Write down the medicines and supplements you take, as well as any questions about your pregnancy.\n\nAsk your care team when to return and whom to contact if you have concerns between visits.', 'ያለፉ የሕክምና መዝገቦች ካሉዎት ይዘው ይምጡ። የሚወስዷቸውን መድኃኒቶች፣ የምግብ ማሟያዎች እና ስለ እርግዝናዎ ያሉዎትን ጥያቄዎች ይጻፉ።\n\nየሚቀጥለውን ቀጠሮ እና በቀጠሮዎች መካከል ስጋት ቢኖርዎት ማንን እንደሚያነጋግሩ ይጠይቁ።'],
  ['vaccine-card', 'CHILD', 'Keep your child’s vaccine card handy', 'የልጅዎን የክትባት ካርድ በአጠገብዎ ያስቀምጡ', 'Bring the vaccine card to each visit so the care team can review your child’s record.', 'የጤና ባለሙያው መዝገቡን እንዲመለከት በየቀጠሮው የክትባት ካርዱን ይዘው ይምጡ።', 'Store the vaccination card with your other health records. Before leaving a visit, ask the care team to show you the next appointment date. If you miss an appointment or lose the card, contact the clinic to ask how to proceed.', 'የክትባት ካርዱን ከሌሎች የጤና መዝገቦች ጋር ያስቀምጡ። ከቀጠሮው ሲወጡ ቀጣዩን ቀን እንዲያሳዩዎት ባለሙያውን ይጠይቁ። ቀጠሮ ካመለጠዎት ወይም ካርዱ ከጠፋ ክሊኒኩን ያግኙ።'],
  ['feeding-support', 'FAMILY', 'Finding breastfeeding support', 'የጡት ማጥባት ድጋፍ ማግኘት', 'Make space to ask for help with feeding in the early days.', 'በመጀመሪያዎቹ ቀናት ጡት ለማጥባት ድጋፍ ይጠይቁ።', 'Ask your maternity team to show you a comfortable feeding position. If feeding hurts or you are concerned about how your baby is feeding, ask a health professional to observe a feed and discuss your concerns. A family member can help by bringing you water, meals and time to rest.', 'ጡት ለማጥባት የሚመች አቀማመጥ እንዲያሳዩዎት የጤና ባለሙያዎን ይጠይቁ። ህመም ካለዎት ወይም የሕፃኑ አመጋገብ ካሳሰበዎት ባለሙያ ጡት ማጥባትዎን እንዲመለከት ይጠይቁ። ቤተሰብ ምግብና ውሃ በማቅረብ እና የዕረፍት ጊዜ በመስጠት ሊረዳ ይችላል።']
]

try {
  const email = (process.env.ADMIN_EMAIL || (demo ? sampleEmail : '')).trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || (demo ? samplePassword : '')
  const username = (process.env.ADMIN_USERNAME || 'clinic-admin').trim().toLowerCase()
  const provision = Boolean(email || password)
  if (provision && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password ||
    !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) ||
    (!demo && (email === sampleEmail || password === samplePassword || password.length < 12)) ||
    Buffer.byteLength(password) > 72)) {
    throw new Error('Set valid ADMIN_EMAIL, ADMIN_USERNAME and a unique ADMIN_PASSWORD of 12–72 bytes.')
  }
  const frontendEnvFile = new URL('../../frontend/.env', import.meta.url)
  const frontendEnv = existsSync(frontendEnvFile) ? parse(readFileSync(frontendEnvFile)) : {}
  const legacyContacts = {
    'contact.address': [frontendEnv.VITE_ADDRESS_EN, frontendEnv.VITE_ADDRESS_AM],
    'contact.hours': [frontendEnv.VITE_HOURS_EN, frontendEnv.VITE_HOURS_AM],
    'contact.phone': [frontendEnv.VITE_EMERGENCY_PHONE, frontendEnv.VITE_EMERGENCY_PHONE],
    'contact.email': [frontendEnv.VITE_CONTACT_EMAIL, frontendEnv.VITE_CONTACT_EMAIL]
  }

  await db.$transaction(async tx => {
    if (databaseProvider() === 'postgresql') {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(57423418)::text AS seed_lock`
    }
    if (provision && !(await tx.adminUser.count({ where: { role: 'ADMIN' } }))) {
      await tx.adminUser.create({ data: {
        email, username, passwordHash: await bcrypt.hash(password, 12),
        fullName: process.env.ADMIN_FULL_NAME || 'Clinic Administrator', role: 'ADMIN'
      } })
    }
    const existingKeys = new Set((await tx.siteContent.findMany({ select: { key: true } })).map(entry => entry.key))
    await tx.siteContent.createMany({ data: siteDefaults.filter(entry => !existingKeys.has(entry.key)).map(entry => {
      const [en, am] = legacyContacts[entry.key] || []
      return { ...entry, valueEn: en || entry.valueEn, valueAm: am || entry.valueAm }
    }) })
    if (production) {
      const doctorExamples = await tx.seedState.findUnique({ where: { key: 'doctor-examples-v1' } })
      if (!doctorExamples) {
        if (!await tx.doctor.count()) await seedDoctorExamples(tx)
        await tx.seedState.create({ data: { key: 'doctor-examples-v1' } })
      }
      if (!await tx.seedState.findUnique({ where: { key: 'doctor-example-photos-v1' } })) {
        await attachDoctorExamplePhotos(tx)
        await tx.seedState.create({ data: { key: 'doctor-example-photos-v1' } })
      }
      const initialized = await tx.seedState.findUnique({ where: { key: 'public-catalog-v1' } })
      if (initialized) return
      await tx.seedState.create({ data: { key: 'public-catalog-v1' } })
    }
    for (const [index, row] of services.entries()) {
      const [id, category, titleEn, titleAm, descriptionEn, descriptionAm, durationMinutes] = row
      await tx.service.upsert({ where: { id }, update: {}, create: {
        id, category, titleEn, titleAm, descriptionEn, descriptionAm, durationMinutes, displayOrder: index + 1
      } })
    }
    for (const [id, tag, titleEn, titleAm, summaryEn, summaryAm, contentEn, contentAm] of tips) {
      await tx.healthTip.upsert({ where: { id }, update: {}, create: {
        id, tag, titleEn, titleAm, summaryEn, summaryAm, contentEn, contentAm
      } })
    }
    if (demo) {
      await seedDirectory(tx)
      for (const [index, status] of ['PENDING', 'CONFIRMED', 'COMPLETED'].entries()) {
        const id = 'demo-appointment-' + (index + 1)
        const date = new Date()
        date.setUTCDate(date.getUTCDate() + (index === 2 ? -1 : index + 1))
        date.setUTCHours(0, 0, 0, 0)
        await tx.appointment.upsert({ where: { id }, update: {}, create: {
          id, patientName: 'Sample Patient ' + (index + 1), phone: '+25190000000' + index,
          serviceId: services[index][0], preferredDate: date, preferredTime: '10:00', status
        } })
      }
    }
  }, { timeout: 30000 })
  console.log(demo ? 'Seeded clinic catalog, admin, demo directory and sample appointments.' : 'Seeded clinic catalog and admin.')
} finally {
  await db.$disconnect()
}


