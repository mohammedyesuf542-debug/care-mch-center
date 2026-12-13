import { useCallback, useEffect, useState } from 'react'
import { FileText, UserRound, Building2, Stethoscope, CalendarDays, ClipboardList, Clock3, HeartPulse, LayoutDashboard, LogOut, Newspaper, Plus } from 'lucide-react'
import { api, categories } from './api'
import { Brand } from './Brand'
import { Credentials, SignIn } from './AdminAccount'
import { SiteTexts } from './AdminSiteTexts'
import { PhotoFields } from './AdminPhoto'
import { CatalogPhoto } from './CatalogPhoto'

const sessionKey = 'care-admin-token'
const tabs = [
  ['appointments', 'Appointments', CalendarDays], ['services', 'Services', HeartPulse],
  ['doctors', 'Care team', Stethoscope], ['facilities', 'Facilities', Building2], ['health-tips', 'Health tips', Newspaper],
  ['about', 'About Us', FileText], ['contact', 'Contact & links', FileText],
  ['site-texts', 'Site Texts (EN / አማ)', FileText], ['account', 'Staff account', UserRound]
]
const statusNames = { PENDING: 'Pending', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled' }
const actions = { PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCELLED'] }
const actionNames = { CONFIRMED: 'Confirm', COMPLETED: 'Complete', CANCELLED: 'Cancel' }

function ErrorMessage({ children }) {
  return children && <p className="alert error" role="alert">{children}</p>
}

function Appointments({ request, changed }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [seen, setSeen] = useState('unseen')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [result, setResult] = useState({ items: [], total: 0, pageSize: 25 })
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const data = await request('/appointments?' + new URLSearchParams({ status, search, date, seen, page }), { signal: controller.signal })
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize))
        if (page > lastPage) setPage(lastPage)
        else setResult(data)
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [request, status, search, date, seen, page, revision])

  async function update(item, nextStatus) {
    setBusy(item.id)
    setError('')
    try {
      const path = '/appointments/' + item.id
      if (nextStatus) await request(path, { method: 'PATCH', data: { status: nextStatus } })
      else await request(path + '/seen', { method: 'PUT' })
      changed()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setRevision(value => value + 1)
      setBusy('')
    }
  }
  return <section className="admin-panel">
    <div className="panel-header"><h2>Appointment requests</h2><div className="panel-filters">
      <label>Search<input type="search" value={search} maxLength={100} placeholder="Patient name or phone" onChange={event => { setSearch(event.target.value); setPage(1); setError('') }} /></label>
      <label>Visit date<input type="date" value={date} onChange={event => { setDate(event.target.value); setPage(1); setError('') }} /></label>
      <label>Review<select value={seen} onChange={event => { setSeen(event.target.value); setPage(1); setError('') }}>
        <option value="">All requests</option><option value="unseen">Unseen</option><option value="seen">Seen</option>
      </select></label>
      <label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); setError('') }}>
        <option value="">All statuses</option>{Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div></div>
    <ErrorMessage>{error}</ErrorMessage>
    {loading && <p role="status">Loading appointments…</p>}
    {!loading && !result.items.length && <p>No appointments match this filter.</p>}
    {!!result.items.length && <div className="table-scroll"><table><thead><tr>
      <th>Patient</th><th>Service</th><th>Requested visit</th><th>Review</th><th>Status</th><th>Actions</th>
    </tr></thead><tbody>{result.items.map(item => <tr key={item.id}>
      <td><strong>{item.patientName || 'Name not provided'}</strong><small><a href={'tel:' + item.phone}>{item.phone}</a></small>
        {item.email && <small>{item.email}</small>}
        <details><summary>Request details</summary><small>Reference {item.id}</small>{item.notes && <p>{item.notes}</p>}</details>
      </td>
      <td>{item.service?.titleEn || 'To be discussed'}</td>
      <td>{item.preferredDate?.slice(0, 10) || 'To be arranged'}<small>{item.preferredTime ? item.preferredTime + ' EAT' : ''}</small></td>
      <td>{item.seenAt ? <span className="status confirmed">Seen</span> :
        <button className="button outline compact" type="button" disabled={!!busy || loading}
          onClick={() => update(item)}>Unseen · Mark seen</button>}</td>
      <td><span className={'status ' + item.status.toLowerCase()}>{statusNames[item.status]}</span></td>
      <td><div className="row-actions">{actions[item.status]?.map(nextStatus => <button className="button outline compact"
        key={nextStatus} disabled={!!busy || loading} onClick={() => update(item, nextStatus)}>{actionNames[nextStatus]}</button>) || '—'}</div></td>
    </tr>)}</tbody></table></div>}
    {result.total > result.pageSize && <div className="pagination">
      <button className="button outline compact" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {Math.ceil(result.total / result.pageSize)}</span>
      <button className="button outline compact" disabled={page * result.pageSize >= result.total || loading} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </section>
}

const localizedFields = (name, label, max = 120, multiline = false) => [
  [name + 'En', label + ' (EN)', max, multiline],
  [name + 'Am', label + ' (አማ)', max, multiline]
]
const titles = localizedFields('title', 'Title')
const names = localizedFields('name', 'Name')
const catalogs = {
  services: {
    heading: 'Clinic services', add: 'Add service', name: 'service',
    fields: [...titles, ...localizedFields('description', 'Description', 1200, true)],
    visibility: true,
    summary: entry => categories[entry.category]?.[0] + ' · ' + entry.durationMinutes + ' min'
  },
  'health-tips': {
    heading: 'Published health tips', add: 'Write health tip', name: 'health tip',
    fields: [...titles, ...localizedFields('summary', 'Summary', 350, true), ...localizedFields('content', 'Article', 12000, true)],
    summary: entry => entry.publishedAt.slice(0, 10)
  },
  doctors: {
    heading: 'Care team', add: 'Add team member', name: 'team member', directory: true, visibility: true,
    fields: [...names, ...localizedFields('role', 'Role'), ...localizedFields('specialty', 'Specialty'), ...localizedFields('bio', 'Bio', 1800, true)],
    summary: entry => entry.roleEn + ' · ' + entry.specialtyEn
  },
  facilities: {
    heading: 'Facilities & diagnostics', add: 'Add facility', name: 'facility', directory: true, visibility: true,
    fields: [...names, ...localizedFields('category', 'Category'), ...localizedFields('description', 'Description', 1800, true)],
    summary: entry => entry.categoryEn
  }
}

function Editor({ type, item, submit, close, busy }) {
  const config = catalogs[type]
  const [photo, setPhoto] = useState(item.photoUrl || '')
  const [file, setFile] = useState(null)
  return <form onSubmit={event => submit(event, photo, file, url => {
    setPhoto(url)
    setFile(null)
  })} className="editor">
    <h3>{(item.id ? 'Edit ' : 'New ') + config.name}</h3>
    <fieldset className="form-grid" disabled={busy}>
      {config.fields.map(([name, title, maxLength, multiline]) => <label key={name}>{title}
        {multiline ? <textarea lang={name.endsWith('Am') ? 'am' : 'en'} name={name}
          defaultValue={item[name]} maxLength={maxLength} rows={3} required /> :
          <input lang={name.endsWith('Am') ? 'am' : 'en'} name={name} defaultValue={item[name]} maxLength={maxLength} required />}
      </label>)}
      {type === 'services' && <>
        <label>Category<select name="category" defaultValue={item.category || 'MATERNAL'}>
          {Object.entries(categories).map(([name, [label]]) => <option key={name} value={name}>{label}</option>)}
        </select></label>
        <label>Price information (EN)<input name="priceInfo" defaultValue={item.priceInfo || ''} maxLength={120} /></label>
        <label>Price information (አማ)<input name="priceInfoAm" defaultValue={item.priceInfoAm || ''} maxLength={120} /></label>
        <label>Duration (minutes)<input name="durationMinutes" type="number" min="5" max="1440" defaultValue={item.durationMinutes ?? 30} required /></label>
      </>}
      {config.visibility && <>
        <label>Display order<input name="displayOrder" type="number" min="0" max="10000" defaultValue={item.displayOrder ?? 0} required /></label>
        <label className="checkbox wide"><input name="isActive" type="checkbox" defaultChecked={item.isActive ?? true} /> Visible on the public website</label>
      </>}
      {type === 'health-tips' && <label>Topic<select name="tag" defaultValue={item.tag || 'MATERNAL'}>
        {item.tag && !categories[item.tag] && <option value={item.tag}>{item.tag}</option>}
        {Object.entries(categories).map(([name, [label]]) => <option key={name} value={name}>{label}</option>)}
      </select></label>}
      <PhotoFields url={photo} setUrl={setPhoto} setFile={setFile} isDoctor={type === 'doctors'} />
    </fieldset>
    <div className="row-actions">
      <button className="button primary" disabled={busy}>
        {busy ? 'Saving…' : (config.visibility || item.id ? 'Save ' : 'Publish ') + config.name}
      </button>
      <button type="button" className="button outline" disabled={busy} onClick={close}>Close</button>
    </div>
  </form>
}

function Catalog({ type, request, changed }) {
  const config = catalogs[type]
  const endpoint = '/' + type
  const readPath = '/admin' + endpoint
  const [items, setItems] = useState([])
  const [item, setItem] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    request(readPath, { signal: controller.signal }).then(setItems).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [request, readPath])

  async function mutate(method, path, data, message) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await request(path, { method, data })
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
      return
    }
    setItem(null)
    setNotice(message)
    if (type === 'services') changed()
    try {
      setItems(await request(readPath))
    } catch (failure) {
      setError('The change was saved, but the list could not refresh. ' + failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function save(event, photo, file, reusePhoto) {
    event.preventDefault()
    const form = event.currentTarget
    const raw = new FormData(form)
    raw.delete('photoFile')
    const { isActive, durationMinutes, displayOrder, ...fields } = Object.fromEntries(raw)
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Select an image up to 5 MB.')
        return
      }
      setBusy(true)
      setError('')
      setNotice('')
      try {
        const uploaded = await request('/upload', { method: 'POST', file })
        photo = uploaded.url
        form.elements.photoFile.value = ''
        reusePhoto(photo)
      } catch (failure) {
        setBusy(false)
        setError(failure.message)
        return
      }
    }
    const data = {
      ...fields, photoUrl: photo || null,
      ...(config.visibility ? { isActive: Boolean(isActive), displayOrder: Number(displayOrder) } : {}),
      ...(type === 'services' ? { durationMinutes: Number(durationMinutes) } : {})
    }
    mutate(item.id ? 'PUT' : 'POST', item.id ? endpoint + '/' + item.id : endpoint, data,
      config.visibility || item.id ? 'Changes saved.' : 'Health tip published.')
  }

  function toggle(entry) {
    const { id, ...data } = entry
    const path = endpoint + '/' + id
    if (type === 'services' && entry.isActive) {
      mutate('DELETE', path, undefined, 'Service deactivated.')
      return
    }
    if (type === 'services') {
      data.priceInfo ||= ''
      data.priceInfoAm ||= ''
    }
    mutate('PUT', path, { ...data, isActive: !entry.isActive }, entry.isActive ? 'Entry hidden.' : 'Entry activated.')
  }

  function remove(entry) {
    if (window.confirm('Delete “' + (entry.nameEn || entry.titleEn) + '” permanently?')) {
      mutate('DELETE', endpoint + '/' + entry.id, undefined, 'Entry deleted.')
    }
  }

  return <section className="admin-panel">
    <div className="panel-header"><h2>{config.heading}</h2>
      <button className="button primary" onClick={() => { setItem({}); setError(''); setNotice('') }} disabled={busy}>
        <Plus size={17} />{config.add}
      </button></div>
    <ErrorMessage>{error}</ErrorMessage>
    {notice && <p className="alert success" role="status">{notice}</p>}
    {item && <Editor key={item.id || 'new'} type={type} item={item} submit={save} busy={busy} close={() => setItem(null)} />}
    {loading && <p role="status">Loading…</p>}
    {!loading && !items.length && !error && <p>No entries yet.</p>}
    <div className="catalog-list">{items.map(entry => <article key={entry.id}>
      <div className="catalog-record"><CatalogPhoto url={entry.photoUrl} className="catalog-thumb" /><div><strong>{entry.nameEn ?? entry.titleEn}</strong><small lang="am">{entry.nameAm ?? entry.titleAm}</small>
        <small>{config.summary(entry)}{config.directory && entry.id.startsWith('demo-') ? ' · Example' : ''}</small></div></div>
      <div className="row-actions">
        {config.visibility && <span className={'status ' + (entry.isActive ? 'confirmed' : 'cancelled')}>{entry.isActive ? 'Active' : 'Inactive'}</span>}
        <button className="button outline compact" disabled={busy} onClick={() => { setItem(entry); setError(''); setNotice('') }}>Edit</button>
        {config.visibility && <button className="button outline compact" disabled={busy} onClick={() => toggle(entry)}>
          {entry.isActive ? 'Deactivate' : 'Activate'}
        </button>}
        {type !== 'services' && <button className="button outline compact" disabled={busy} onClick={() => remove(entry)}>
          Delete
        </button>}
      </div>
    </article>)}</div>
  </section>
}

export function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem(sessionKey))
  const [tab, setTab] = useState('appointments')
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const signOut = useCallback(() => {
    sessionStorage.removeItem(sessionKey)
    setToken(null)
    setTab('appointments')
    setStats(null)
    setError('')
  }, [])
  function signIn(value) {
    sessionStorage.setItem(sessionKey, value)
    setToken(value)
  }
  const request = useCallback(async (path, options = {}) => {
    try { return await api(path, { ...options, token }) }
    catch (failure) {
      if (failure.status === 401) signOut()
      throw failure
    }
  }, [token, signOut])
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    request('/admin/dashboard', { signal: controller.signal }).then(data => {
      setStats(data)
      setError('')
    }).catch(failure => {
      if (!controller.signal.aborted && failure.status !== 401) setError(failure.message)
    })
    return () => controller.abort()
  }, [request, token, revision])

  if (!token) return <SignIn signIn={signIn} />
  const changed = () => setRevision(value => value + 1)
  return <div className="admin">
    <header className="site-header"><div className="shell nav-shell">
      <Brand /><button className="button outline" onClick={signOut}><LogOut size={16} />Sign out</button>
    </div></header>
    <main className="shell admin-main">
      <span className="eyebrow"><LayoutDashboard size={15} /> Clinic administration</span><h1>Dashboard</h1>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="kpis">{[['active', 'Active appointments', ClipboardList], ['pending', 'Pending requests', Clock3],
        ['confirmed', 'Confirmed', CalendarDays], ['unseen', 'Unseen active requests', FileText], ['activeServices', 'Active services', HeartPulse]].map(([key, label, Icon]) =>
        <article key={key} className="card"><Icon size={20} /><strong>{stats?.[key] ?? '—'}</strong><span>{label}</span></article>)}</div>
      <nav className="filters" aria-label="Admin sections">{tabs.map(([key, label, Icon]) =>
        <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}><Icon size={16} />{label}</button>)}</nav>
      {tab === 'appointments' ? <Appointments request={request} changed={changed} /> :
        tab === 'account' ? <Credentials request={request} signIn={signIn} /> :
        ['site-texts', 'about', 'contact'].includes(tab) ?
          <SiteTexts key={tab} request={request} initialSection={tab === 'site-texts' ? 'hero' : tab} /> :
        <Catalog key={tab} type={tab} request={request} changed={changed} />}
    </main>
  </div>
}

