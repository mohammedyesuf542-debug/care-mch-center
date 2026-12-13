import { useEffect, useState } from 'react'

const contactExamples = {
  'contact.email': 'hello@example.com',
  'contact.map': 'https://www.google.com/maps/search/?api=1&query=Addis+Ababa',
  'contact.telegram': 'https://t.me/YourClinic',
  'contact.tiktok': 'https://www.tiktok.com/@YourClinic',
  'contact.instagram': 'https://www.instagram.com/YourClinic/'
}
function TextEditor({ entry, request, update }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = { key: entry.key, ...Object.fromEntries(new FormData(form)) }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const saved = await request('/site-content', { method: 'PUT', data })
      form.elements.valueEn.value = saved.valueEn
      form.elements.valueAm.value = saved.valueAm
      update(saved)
      setMessage('Published.')
    } catch (failure) {
      setError(failure.fields ? [...new Set(Object.values(failure.fields))].join(' ') : failure.message)
    } finally {
      setBusy(false)
    }
  }
  const example = contactExamples[entry.key]
  return <form className="editor site-text-row" onSubmit={save}>
    <h3>{entry.labelEn}</h3><p lang="am">{entry.labelAm}</p>
    <fieldset className="form-grid" disabled={busy}>
      <label>English<textarea name="valueEn" lang="en" defaultValue={entry.valueEn} placeholder={example} maxLength={3000} rows={2} /></label>
      <label>አማርኛ<textarea name="valueAm" lang="am" defaultValue={entry.valueAm} placeholder={example} maxLength={3000} rows={2} /></label>
    </fieldset>
    <div className="row-actions"><button className="button primary compact" disabled={busy}>{busy ? 'Publishing…' : 'Publish text'}</button>
      {message && <span className="site-text-success" role="status">{message}</span>}
      {error && <span className="site-text-error" role="alert">{error}</span>}
    </div>
  </form>
}

const sectionNames = { hero: 'Hero', navigation: 'Navigation & clinic name', booking: 'Booking & receipts',
  about: 'About Us', contact: 'Contact & social links', services: 'Services', standards: 'Care standards', team: 'Care team', facilities: 'Facilities',
  tips: 'Health tips', category: 'Category labels', shared: 'Shared messages' }

export function SiteTexts({ request, initialSection = 'hero' }) {
  const [records, setRecords] = useState(null)
  const [section, setSection] = useState(initialSection)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    request('/site-content', { signal: controller.signal }).then(setRecords).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [request])

  function update(entry) {
    setRecords(rows => rows.map(row => row.key === entry.key ? entry : row))
  }
  const query = search.trim().toLowerCase()
  const visible = records?.filter(row =>
    (!section || row.section === section) &&
    [row.key, row.labelEn, row.labelAm, row.valueEn, row.valueAm].some(value => value.toLowerCase().includes(query))
  )
  const sections = [...new Set(records?.map(entry => entry.section))]
  return <section className="admin-panel">
    <div className="panel-header"><h2>Site Texts <small>(EN / አማ)</small></h2>
      <div className="panel-filters">
        <label>Section<select value={section} onChange={event => setSection(event.target.value)}>
          <option value="">All sections</option>
          {sections.map(value => <option key={value} value={value}>{sectionNames[value] || value}</option>)}
        </select></label>
        <label>Search text<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      </div>
    </div>
    {error && <p className="alert error" role="alert">{error}</p>}
    {!records && !error && <p role="status">Loading site text…</p>}
    {visible?.length === 0 && <p>No matching text fields.</p>}
    {visible?.map(entry => <TextEditor key={entry.key} entry={entry} request={request} update={update} />)}
  </section>
}


