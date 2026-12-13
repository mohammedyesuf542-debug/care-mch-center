import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { test, before, after } from 'node:test'
import sharp from 'sharp'
import { dirname, join } from 'node:path'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/database.js'

const credentials = { username: 'qa-admin', password: 'Test-only-password' }
let db, server, base, token, service, booking
const servicePayload = {
  titleEn: 'Antenatal care', titleAm: 'የቅድመ ወሊድ ክትትል', category: 'MATERNAL',
  descriptionEn: 'Appointment test service', descriptionAm: 'የቀጠሮ ሙከራ', durationMinutes: 35
}
const preferredDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
const appointment = () => ({
  patientName: 'Test Patient', phone: '0911 234 567', serviceId: service.id,
  preferredDate, preferredTime: '10:30', email: '', notes: 'Test scheduling note'
})

async function request(path, { method = 'GET', data, file, mime, auth = false, status = 200 } = {}) {
  const response = await fetch(base + '/api' + path, {
    method, headers: { ...(auth ? { Authorization: 'Bearer ' + (auth === true ? token : auth) } : {}),
      ...(file ? { 'Content-Type': mime } : data ? { 'Content-Type': 'application/json' } : {}) },
    body: file || (data ? JSON.stringify(data) : undefined)
  })
  const body = response.status === 204 ? null : await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body
}

before(async () => {
  const file = process.env.CARE_TEST_DB
  if (!file) throw new Error('Run this suite with npm test.')
  const migrations = new URL('../prisma/migrations/', import.meta.url)
  const sqlite = new DatabaseSync(file)
  try {
    const entries = await readdir(migrations, { withFileTypes: true })
    for (const directory of entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
      sqlite.exec(await readFile(new URL(directory + '/migration.sql', migrations), 'utf8'))
    }
  } finally {
    sqlite.close()
  }
  db = createDatabase(pathToFileURL(file).href)
  process.env.ADMIN_SETUP_TOKEN = 'An isolated integration test setup code'
  const frontendDirectory = join(dirname(file), 'dist')
  await mkdir(join(frontendDirectory, 'assets'), { recursive: true })
  await writeFile(join(frontendDirectory, 'index.html'), '<main>Care MCH SPA</main>')
  await writeFile(join(frontendDirectory, 'assets', 'index-qa.js'), 'console.log("built");')
  server = createApp(db, { serveFrontend: true, frontendDirectory, uploadDirectory: join(dirname(file), 'uploads') })
    .listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  await db?.$disconnect()
})

test('first administrator setup requires the configured code and closes after provisioning', async () => {
  assert.deepEqual(await request('/auth/status'), { setupRequired: true, setupTokenRequired: true, localPin: false })
  const data = credentials
  await request('/auth/setup', { method: 'POST', data, status: 403 })
  const result = await request('/auth/setup', { method: 'POST', data: { ...data, setupToken: process.env.ADMIN_SETUP_TOKEN }, status: 201 })
  assert.equal(result.user.username, data.username)
  assert.ok(result.token)
  await request('/auth/setup', { method: 'POST', data, status: 409 })
  assert.equal((await request('/auth/status')).setupRequired, false)
})

test('health endpoint checks the database', async () => {
  assert.deepEqual(await request('/health'), { status: 'ok' })
})
test('admin login validates credentials and protects appointments and management', async () => {
  await request('/appointments', { status: 401 })
  await request('/admin/dashboard', { status: 401 })
  await request('/services', { method: 'POST', data: servicePayload, status: 401 })
  await request('/auth/login', { method: 'POST', data: { ...credentials, password: 'Incorrect' }, status: 401 })
  const result = await request('/auth/login', { method: 'POST', data: credentials })
  assert.equal(result.user.role, 'ADMIN')
  assert.ok(result.token)
  token = result.token
})
test('admin creates and edits a bilingual service', async () => {
  service = await request('/services', { method: 'POST', auth: true, data: servicePayload, status: 201 })
  const data = { ...servicePayload, durationMinutes: 40 }
  const result = await request('/services/' + service.id, { method: 'PUT', auth: true, data })
  assert.equal(result.durationMinutes, 40)
  assert.equal((await request('/services'))[0].titleAm, data.titleAm)
})
test('appointment validates input, persists a request and returns a private receipt', async () => {
  await request('/appointments', { method: 'POST', data: { ...appointment(), phone: '123' }, status: 400 })
  booking = await request('/appointments', { method: 'POST', data: appointment(), status: 201 })
  assert.equal(booking.status, 'PENDING')
  assert.ok(booking.id)
  assert.equal(booking.phone, undefined)
  const { items, total } = await request('/appointments?status=PENDING&search=0911', { auth: true })
  assert.equal(total, 1)
  assert.equal(items[0].phone, '+251911234567')
  assert.equal((await db.appointment.findUnique({ where: { id: booking.id } })).notes, appointment().notes)
})
test('staff can filter by visit date and mark an appointment seen', async () => {
  const path = '/appointments/' + booking.id + '/seen'
  const date = booking.preferredDate.slice(0, 10)
  const filters = '&date=' + date + '&search=' + encodeURIComponent('+251 911-234-567')
  await request(path, { method: 'PUT', status: 401 })
  await request('/appointments?date=2026-02-30', { auth: true, status: 400 })
  assert.equal((await request('/appointments?date=2000-01-01', { auth: true })).total, 0)
  assert.equal((await request('/appointments?seen=unseen' + filters, { auth: true })).items[0].id, booking.id)
  const marked = await request(path, { method: 'PUT', auth: true })
  assert.ok(marked.seenAt)
  assert.deepEqual(await request(path, { method: 'PUT', auth: true }), marked)
  assert.equal((await request('/appointments?seen=unseen' + filters, { auth: true })).total, 0)
  assert.equal((await request('/appointments?seen=seen' + filters, { auth: true })).items[0].id, booking.id)
})
test('staff can confirm and complete bookings and dashboard counts change', async () => {
  const path = '/appointments/' + booking.id
  await request(path, { method: 'PATCH', data: { status: 'CONFIRMED' }, status: 401 })
  await request(path, { method: 'PATCH', data: { status: 'COMPLETED' }, auth: true, status: 409 })
  assert.equal((await request(path, { method: 'PATCH', data: { status: 'CONFIRMED' }, auth: true })).status, 'CONFIRMED')
  assert.deepEqual(await request('/admin/dashboard', { auth: true }), { total: 1, active: 1, pending: 0, confirmed: 1, unseen: 0, activeServices: 1 })
  assert.equal((await request(path, { method: 'PATCH', data: { status: 'COMPLETED' }, auth: true })).status, 'COMPLETED')
  assert.equal((await request('/admin/dashboard', { auth: true })).active, 0)
  const second = await request('/appointments', { method: 'POST', data: appointment(), status: 201 })
  assert.equal((await request('/appointments/' + second.id, { method: 'PATCH', data: { status: 'CANCELLED' }, auth: true })).status, 'CANCELLED')
})
test('deactivation retains booking history and ignores unavailable service preferences', async () => {
  await request('/services/' + service.id, { method: 'DELETE', auth: true, status: 204 })
  assert.deepEqual(await request('/services'), [])
  assert.equal((await request('/admin/services', { auth: true }))[0].isActive, false)
  const receipt = await request('/appointments', { method: 'POST', data: appointment(), status: 201 })
  const { items } = await request('/appointments?search=patient', { auth: true })
  assert.equal(items.find(item => item.id === receipt.id).service, null)
  assert.equal(items.filter(item => item.serviceId === service.id).length, 2)
})
test('a valid phone alone is sufficient and unusable preferences do not block submission', async () => {
  await request('/appointments', { method: 'POST', data: {}, status: 400 })
  for (const extra of [{}, { patientName: 'A', email: 'invalid', serviceId: 'unknown',
    preferredDate: '2020-01-01', preferredTime: '25:00' }]) {
    const receipt = await request('/appointments', { method: 'POST', data: { phone: '0912345678', ...extra }, status: 201 })
    assert.equal(receipt.status, 'PENDING')
    assert.equal(receipt.preferredDate, null)
    assert.equal(receipt.preferredTime, null)
    const { items } = await request('/appointments?seen=unseen&search=0912345678', { auth: true })
    const item = items.find(appointment => appointment.id === receipt.id)
    assert.equal(item.patientName, null)
    assert.equal(item.email, null)
    assert.equal(item.service, null)
  }
})
test('staff can publish a bilingual health tip', async () => {
  const data = { titleEn: 'Bring your vaccine card', titleAm: 'የክትባት ካርድ',
    summaryEn: 'Bring it to your visit.', summaryAm: 'ካርዱን ይዘው ይምጡ።',
    contentEn: 'Ask about your next visit.', contentAm: 'ስለ ቀጣዩ ቀጠሮ ይጠይቁ።', tag: 'CHILD' }
  await request('/health-tips', { method: 'POST', data, status: 401 })
  const tip = await request('/health-tips', { method: 'POST', data, status: 201, auth: true })
  assert.equal((await request('/health-tips'))[0].contentAm, tip.contentAm)
})




for (const [type, fields] of [
  ['doctors', {
    roleEn: 'Pediatrician', roleAm: 'የሕፃናት ሐኪም', specialtyEn: 'Child health', specialtyAm: 'የሕፃናት ጤና',
    bioEn: 'Supports routine child health visits.', bioAm: 'መደበኛ የሕፃናት ምርመራ ያከናውናሉ።'
  }],
  ['facilities', {
    categoryEn: 'Imaging', categoryAm: 'የምስል ምርመራ',
    descriptionEn: 'An ultrasound room.', descriptionAm: 'የአልትራሳውንድ ክፍል።'
  }]
]) {
  test(type + ' support protected CRUD, bilingual validation, ordering and public visibility', async () => {
    const path = '/' + type
    const adminPath = '/admin' + path
    const data = { nameEn: 'Test entry', nameAm: 'የሙከራ መዝገብ', ...fields, displayOrder: 5 }
    assert.deepEqual(await request(path), [])
    await request(adminPath, { status: 401 })
    await request(path, { method: 'POST', data, status: 401 })
    await request(path, { method: 'POST', data: { ...data, nameAm: '', displayOrder: -1 }, auth: true, status: 400 })

    const visible = await request(path, { method: 'POST', data, auth: true, status: 201 })
    const hidden = await request(path, {
      method: 'POST', data: { ...data, isActive: false, displayOrder: 1 }, auth: true, status: 201
    })
    const editPath = path + '/' + hidden.id
    assert.deepEqual((await request(path)).map(entry => entry.id), [visible.id])
    assert.equal((await request(adminPath, { auth: true })).length, 2)
    await request(adminPath + '/' + hidden.id, { status: 401 })
    assert.equal((await request(adminPath + '/' + hidden.id, { auth: true })).nameAm, data.nameAm)
    await request(editPath, { method: 'PUT', data, status: 401 })
    await request(editPath, { method: 'DELETE', status: 401 })

    await request(editPath, {
      method: 'PUT', data: { ...data, nameEn: 'Updated entry', isActive: true, displayOrder: 1 }, auth: true
    })
    const published = await request(path)
    assert.deepEqual(published.map(entry => entry.id), [hidden.id, visible.id])
    assert.equal(published[0].nameEn, 'Updated entry')

    await request(editPath, { method: 'PUT', data: { ...data, isActive: false }, auth: true })
    assert.deepEqual((await request(path)).map(entry => entry.id), [visible.id])
    await request(editPath, { method: 'DELETE', auth: true, status: 204 })
    await request(adminPath + '/' + hidden.id, { auth: true, status: 404 })
    assert.equal((await request(adminPath, { auth: true })).length, 1)
  })
}

test('bilingual site text publishes through authenticated endpoints and persists', async () => {
  const original = (await request('/site-content')).find(entry => entry.key === 'hero.title')
  assert.equal(original.valueEn, 'Care for mothers')
  const data = { key: original.key, valueEn: 'Care close to home', valueAm: 'እንክብካቤ በአቅራቢያዎ' }
  await request('/site-content', { method: 'PUT', data, status: 401 })
  assert.equal((await request('/site-content', { method: 'PUT', data, auth: true })).valueAm, data.valueAm)
  assert.equal((await db.siteContent.findUnique({ where: { key: data.key } })).valueEn, data.valueEn)
  const newRow = { ...data, key: 'about.extra', section: 'about', labelEn: 'Extra', labelAm: 'ተጨማሪ' }
  await request('/site-content', { method: 'POST', data: newRow, status: 401 })
  await request('/site-content', { method: 'POST', data: newRow, auth: true, status: 201 })
  assert.ok((await request('/site-content')).some(row => row.key === newRow.key))
})
test('staff can upload a verified image, assign it to all catalogs and edit or remove it', async () => {
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#C87D87' } }).png().toBuffer()
  await request('/upload', { method: 'POST', file: png, mime: 'image/png', status: 401 })
  await request('/upload', { method: 'POST', file: Buffer.from('<svg/>'), mime: 'image/svg+xml', auth: true, status: 415 })
  await request('/upload', { method: 'POST', file: Buffer.from('not an image'), mime: 'image/png', auth: true, status: 400 })
  const { url } = await request('/upload', { method: 'POST', file: png, mime: 'image/png', auth: true, status: 201 })
  const response = await fetch(base + url)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^image\/webp/)
  assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format, 'webp')
  const name = { nameEn: 'Photo QA', nameAm: 'የፎቶ ሙከራ' }
  const cases = [
    ['/doctors', { ...name, roleEn: 'Physician', roleAm: 'ሐኪም', specialtyEn: 'Maternal health', specialtyAm: 'የእናቶች ጤና', bioEn: 'Profile', bioAm: 'መገለጫ' }],
    ['/facilities', { ...name, categoryEn: 'Diagnostics', categoryAm: 'ምርመራ', descriptionEn: 'Test room', descriptionAm: 'የሙከራ ክፍል' }],
    ['/services', servicePayload],
    ['/health-tips', { titleEn: 'Photo QA', titleAm: 'ሙከራ', summaryEn: 'Photo test', summaryAm: 'ሙከራ', contentEn: 'Test content', contentAm: 'ሙከራ', tag: 'CHILD' }]
  ]
  for (const [path, fields] of cases) {
    await request(path, { method: 'POST', data: { ...fields, photoUrl: 'javascript:alert(1)' }, auth: true, status: 400 })
    const record = await request(path, { method: 'POST', data: { ...fields, photoUrl: url }, auth: true, status: 201 })
    assert.equal((await request(path)).find(entry => entry.id === record.id).photoUrl, url)
    const replacement = 'https://example.com/clinic.webp'
    assert.equal((await request(path + '/' + record.id, {
      method: 'PUT', data: { ...fields, photoUrl: replacement }, auth: true
    })).photoUrl, replacement)
    assert.equal((await request(path + '/' + record.id, {
      method: 'PUT', data: { ...fields, photoUrl: null }, auth: true
    })).photoUrl, null)
  }
})
test('creating staff requires an admin session, current password and unique credentials', async () => {
  const path = '/auth/staff'
  const data = {
    username: 'ruth-test',
    currentPassword: credentials.password, password: 'Unique QA staff password'
  }
  await request(path, { method: 'POST', data, status: 401 })
  await request(path, { method: 'POST', data: { ...data, password: '1234' }, auth: true, status: 400 })
  await request(path, { method: 'POST', data: { ...data, currentPassword: 'Wrong' }, auth: true, status: 403 })
  const { currentPassword, ...newStaff } = data
  const staff = await request(path, { method: 'POST', data: newStaff, auth: true, status: 201 })
  assert.equal(staff.username, data.username)
  assert.equal(staff.passwordHash, undefined)
  await request(path, { method: 'POST', data, auth: true, status: 409 })
  const login = await request('/auth/login', { method: 'POST', data: { username: staff.username, password: data.password } })
  await request('/admin/dashboard', { auth: login.token })
  const accounts = await request(path, { auth: true })
  const ownId = accounts.find(account => account.isCurrent).id
  assert.ok(accounts.some(account => account.id === staff.id && !account.isCurrent))
  assert.ok(accounts.every(account => !('passwordHash' in account)))
  const changes = { username: 'edited-staff', newPassword: 'Updated QA staff password', currentPassword }
  await request(path + '/' + staff.id, { method: 'PATCH', data: changes, status: 401 })
  const edited = await request(path + '/' + staff.id, { method: 'PATCH', data: changes, auth: true })
  assert.equal(edited.username, changes.username)
  await request('/admin/dashboard', { auth: login.token, status: 401 })
  await request(path + '/' + staff.id, { method: 'DELETE', status: 401 })
  await request(path + '/' + ownId, { method: 'DELETE', auth: true, status: 409 })
  await request(path + '/' + staff.id, { method: 'DELETE', auth: true, status: 204 })
  await request('/admin/dashboard', { auth: login.token, status: 401 })
  assert.ok(!(await request(path, { auth: true })).some(account => account.id === staff.id))
})

test('care can sign in, and staff cannot edit or delete the account', async () => {
  const path = '/auth/staff'
  const data = { username: 'care', password: 'Protected QA staff password' }
  const care = await request(path, { method: 'POST', data, auth: true, status: 201 })
  const login = await request('/auth/login', { method: 'POST', data })
  const accounts = await request(path, { auth: true })
  assert.equal(accounts.find(account => account.id === care.id).isProtected, true)
  assert.equal(accounts.find(account => account.isCurrent).isProtected, false)
  await request(path + '/' + care.id, {
    method: 'PATCH', data: { username: 'renamed-care', currentPassword: credentials.password }, auth: true, status: 403
  })
  await request(path + '/' + care.id, { method: 'DELETE', auth: true, status: 403 })
  await request('/auth/credentials', {
    method: 'PUT', data: { username: 'renamed-care', currentPassword: data.password }, auth: login.token, status: 403
  })
  assert.equal((await request('/auth/credentials', { auth: login.token })).username, 'care')
})

test('four-digit staff PINs require the local preview opt-in', async () => {
  const data = { username: 'local-pin-test', password: '4729', currentPassword: credentials.password }
  await request('/auth/staff', { method: 'POST', data, auth: true, status: 400 })
  process.env.ALLOW_LOCAL_STAFF_PIN = 'true'
  try {
    assert.equal((await request('/auth/status')).localPin, true)
    await request('/auth/staff', { method: 'POST', data, auth: true, status: 201 })
    const login = await request('/auth/login', { method: 'POST', data: { username: data.username, password: data.password } })
    assert.equal(login.user.username, data.username)
  } finally {
    delete process.env.ALLOW_LOCAL_STAFF_PIN
  }
  await request('/auth/login', { method: 'POST', data: { username: data.username, password: data.password }, status: 401 })
})

test('credential changes require the current password, rotate sessions and persist new login details', async () => {
  const oldToken = token
  const account = { username: 'clinic-supervisor', email: 'supervisor@example.com', fullName: 'Clinic Supervisor' }
  const newPassword = 'A different secure test password'
  const result = await request('/auth/login', { method: 'POST', data: { identifier: 'QA-Admin', password: credentials.password } })
  assert.equal(result.user.username, 'qa-admin')
  await request('/auth/credentials', { method: 'PUT', data: { ...account, currentPassword: 'Wrong' }, auth: true, status: 403 })
  const saved = await request('/auth/credentials', {
    method: 'PUT', data: { ...account, currentPassword: credentials.password, newPassword }, auth: true
  })
  await request('/admin/dashboard', { auth: oldToken, status: 401 })
  assert.deepEqual(await request('/auth/credentials', { auth: saved.token }), account)
  await request('/auth/login', { method: 'POST', data: { identifier: account.username, password: credentials.password }, status: 401 })
  const loggedIn = await request('/auth/login', { method: 'POST', data: { identifier: account.email, password: newPassword } })
  assert.equal(loggedIn.user.fullName, account.fullName)
})

test('SPA navigation resolves without swallowing API, upload or asset errors', async () => {
  for (const path of ['/', '/admin', '/admin/services', '/clinic/services']) {
    const response = await fetch(base + path, { headers: { Accept: 'text/html' } })
    assert.equal(response.status, 200)
    assert.match(await response.text(), /Care MCH SPA/)
  }
  const asset = await fetch(base + '/assets/index-qa.js')
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('cache-control'), /immutable/)
  for (const path of ['/api/nonexistent', '/uploads/nonexistent', '/assets/nonexistent.js', '/images/nonexistent']) {
    assert.equal((await fetch(base + path, { headers: { Accept: 'text/html' } })).status, 404, path)
  }
})
