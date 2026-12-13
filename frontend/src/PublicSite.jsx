import { useEffect, useRef, useState } from 'react'
import {
  Baby, CalendarDays, Check, ClipboardList, Clock3, HeartHandshake,
  HeartPulse, MapPin, Menu, Pause, Phone, Play, ShieldCheck, Sparkles, Stethoscope, Syringe, X
} from 'lucide-react'
import { api, categories, todayInAddis } from './api'
import { Brand } from './Brand'
import { DirectoryCards } from './DirectoryCards'
import { CatalogPhoto } from './CatalogPhoto'
import { useSiteContent } from './site-content'

const serviceIcons = {
  antenatal: HeartPulse, delivery: Baby, immunization: Syringe,
  'well-baby': Stethoscope, postnatal: HeartHandshake, 'family-planning': ClipboardList
}
const standards = [
  [ShieldCheck, 'standards.safety'],
  [Sparkles, 'standards.cleanliness'],
  [HeartHandshake, 'standards.compassion'],
  [Baby, 'standards.family']
]

function publicLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : '' }
  catch { return '' }
}

function Heading({ label, children, description }) {
  return <header className="section-heading"><span className="eyebrow">{label}</span><h2>{children}</h2>
    {description && <p>{description}</p>}</header>
}

function Article({ tip, t, localize, close }) {
  const dialog = useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return <dialog ref={dialog} className="article" onClose={close} aria-labelledby="article-title">
    <button className="icon-button close" aria-label={t('tips.close')} onClick={() => dialog.current.close()}><X /></button>
    <span className="eyebrow">{categories[tip.tag] ? t('category.' + tip.tag.toLowerCase()) : tip.tag}</span>
    <h2 id="article-title">{localize(tip, 'title')}</h2>
    <CatalogPhoto url={tip.photoUrl} className="article-photo" />
    <p className="article-content">{localize(tip, 'content')}</p>
  </dialog>
}

function displayBookingTime(value) {
  const [hour, minute] = value.split(':')
  return (Number(hour) % 12 || 12) + ':' + minute + (Number(hour) < 12 ? ' AM' : ' PM')
}

function Booking({ t, services, selected, setSelected, localize }) {
  const [booking, setBooking] = useState({ state: 'idle' })
  const fieldLabels = {
    patientName: t('booking.name'), phone: t('booking.phone'),
    email: t('booking.email'), serviceId: t('booking.service'),
    preferredDate: t('booking.date'), preferredTime: t('booking.time'),
    notes: t('booking.notes')
  }
  async function submit(event) {
    event.preventDefault()
    if (booking.state === 'loading') return
    const form = event.currentTarget
    setBooking({ state: 'loading' })
    try {
      const { hour, minute, period, ...fields } = Object.fromEntries(new FormData(form))
      const hour24 = Number(hour) % 12 + (period === 'PM' ? 12 : 0)
      const preferredTime = /^(?:0?[1-9]|1[0-2])$/.test(hour) && /^[0-5]?[0-9]$/.test(minute) && period
        ? String(hour24).padStart(2, '0') + ':' + minute.padStart(2, '0') : null
      const receipt = await api('/appointments', { method: 'POST', data: { ...fields, preferredTime } })
      form.reset()
      setSelected('')
      setBooking({ state: 'success', receipt })
    } catch (error) {
      setBooking({ state: 'error', fields: Object.keys(error.fields || {}) })
    }
  }
  function field(name, props) {
    return <label>{fieldLabels[name]}<input name={name} {...props} /></label>
  }
  return <section className="booking" id="booking"><div className="shell booking-grid">
    <div><Heading label={t('booking.kicker')}>{t('booking.title')}</Heading>
      <p>{t('booking.intro')}</p>
      <p>{t('booking.phone-only')}</p>
      <div className="booking-info"><Clock3 size={19} />{t('booking.timezone')}</div>
      <div className="booking-info"><ShieldCheck size={19} />{t('booking.privacy')}</div>
    </div>
    <form className="form-card" noValidate onSubmit={submit}>
      <fieldset disabled={booking.state === 'loading'} className="form-grid">
        {field('patientName', { maxLength: 100, autoComplete: 'name' })}
        {field('phone', { required: true, type: 'tel', pattern: '(?:\\+251|00251|0)[ .\\-]*[1-9](?:[ .\\-]*[0-9]){8}', autoComplete: 'tel', maxLength: 30, placeholder: t('booking.phone-placeholder') })}
        <label>{fieldLabels.serviceId}<select name="serviceId" value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">{t('booking.select-service')}</option>
          {services.map(service => <option key={service.id} value={service.id}>{localize(service, 'title')}</option>)}
        </select></label>
        {field('email', { type: 'email', autoComplete: 'email', maxLength: 254 })}
        {field('preferredDate', { type: 'date', min: todayInAddis() })}
        <div className="booking-time" role="group" aria-labelledby="booking-time-label">
          <span id="booking-time-label">{fieldLabels.preferredTime}</span>
          <div className="time-segments">
            <input aria-label={t('booking.hour')} name="hour" inputMode="numeric" maxLength={2}
              pattern="(?:0?[1-9]|1[0-2])" placeholder="2" />
            <span aria-hidden="true">:</span>
            <input aria-label={t('booking.minute')} name="minute" inputMode="numeric" maxLength={2}
              pattern="[0-5]?[0-9]" placeholder="00" />
            <select aria-label={t('booking.period')} name="period" defaultValue="">
              <option value="">AM / PM</option>
              <option value="AM">AM</option><option value="PM">PM</option>
            </select>
          </div>
        </div>
        <label className="wide">{fieldLabels.notes}<textarea name="notes" rows={2} maxLength={1000}
          placeholder={t('booking.notes-placeholder')} /></label>
      </fieldset>
      <div aria-live="polite">
        {booking.state === 'error' && <p className="alert error">{booking.fields.length ?
          t('booking.validation') + ' — ' + booking.fields.map(name => fieldLabels[name] || name).join(', ') :
          t('booking.error')}</p>}
        {booking.state === 'success' && <div className="alert success"><strong>{t('booking.received')}</strong>
          <div>{t('booking.reference')} <code>{booking.receipt.id}</code></div>
          <div>{[booking.receipt.preferredDate?.slice(0, 10),
            booking.receipt.preferredTime && displayBookingTime(booking.receipt.preferredTime),
            t(booking.receipt.preferredTime ? 'booking.pending' : 'booking.call-to-arrange')].filter(Boolean).join(' · ')}</div></div>}
      </div>
      <button className="button primary wide-button" disabled={booking.state === 'loading'} type="submit">
        <CalendarDays size={17} />{booking.state === 'loading' ? t('booking.sending') : t('booking.submit')}
      </button>
    </form>
  </div></section>
}

export function PublicSite() {
  const [am, setAm] = useState(() => localStorage.getItem('care-language') === 'am')
  const [heroMotionPaused, setHeroMotionPaused] = useState(false)
  const [menu, setMenu] = useState(false)
  const [section, setSection] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState('')
  const [article, setArticle] = useState(null)
  const [catalog, setCatalog] = useState({ services: [], doctors: [], facilities: [], 'health-tips': [] })
  const [issues, setIssues] = useState({})
  const [loading, setLoading] = useState({})
  const [reload, setReload] = useState(0)
  const t = useSiteContent(am)
  const pageTitle = t('navigation.page-title')
  useEffect(() => { document.title = pageTitle }, [pageTitle])
  const localize = (item, key) => item[key + (am ? 'Am' : 'En')]

  useEffect(() => {
    document.documentElement.lang = am ? 'am' : 'en'
    localStorage.setItem('care-language', am ? 'am' : 'en')
  }, [am])
  useEffect(() => {
    const controller = new AbortController()
    for (const key of ['services', 'doctors', 'facilities', 'health-tips']) {
      setLoading(current => ({ ...current, [key]: true }))
      api('/' + key, { signal: controller.signal }).then(items => {
        setCatalog(current => ({ ...current, [key]: items }))
        setIssues(current => ({ ...current, [key]: false }))
      }).catch(error => {
        if (error.name !== 'AbortError') setIssues(current => ({ ...current, [key]: true }))
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(current => ({ ...current, [key]: false }))
      })
    }
    return () => controller.abort()
  }, [reload])

  const nav = [
    ['home', t('navigation.home')], ['about', t('navigation.about')],
    ['services', t('navigation.services')], ['standards', t('navigation.standards')],
    ['team', t('navigation.team')], ['facilities', t('navigation.facilities')],
    ['tips', t('navigation.tips')], ['contact', t('navigation.contact')]
  ]
  const address = t('contact.address')
  const hours = t('contact.hours') || t('contact.hours-fallback')
  const emergency = t('contact.phone')
  const contactEmail = t('contact.email', true)
  const map = publicLink(t('contact.map', true))
  const social = [['Telegram', 'telegram'], ['TikTok', 'tiktok'], ['Instagram', 'instagram']]
    .map(([name, key]) => [name, publicLink(t('contact.' + key, true))]).filter(([, url]) => url)
  const services = catalog.services.filter(service => filter === 'all' || service.category === filter)
  const book = t('hero.cta')

  function collectionStatus(key, empty) {
    if (loading[key]) return <p role="status">{t('shared.loading')}</p>
    if (issues[key]) return <p role="alert">{t('shared.load-error')} <button className="text-button" onClick={() => setReload(reload + 1)}>{t('shared.retry')}</button></p>
    return empty && <p>{t('shared.empty')}</p>
  }

  return <div className="public-site">
    <a className="skip" href="#main">{t('navigation.skip')}</a>
    <header className="site-header"><div className="shell nav-shell">
      <Brand name={t('navigation.brand')} clinic={t('navigation.tagline')} />
      <nav className={menu ? 'nav-links open' : 'nav-links'} id="site-nav">
        {nav.map(([id, label]) => <a key={id} className={section === id ? 'current' : ''} href={'#' + id}
          onClick={() => { setMenu(false); setSection(id) }}>{label}</a>)}
      </nav>
      <div className="nav-actions">
        <div className="language" role="group" aria-label={t('navigation.language')}>
          <button aria-pressed={!am} onClick={() => setAm(false)}>{t('navigation.english')}</button>
          <button lang="am" aria-pressed={am} onClick={() => setAm(true)}>{t('navigation.amharic')}</button>
        </div>
        <a className="button primary nav-book" href="#booking">{book}</a>
        <button className="icon-button menu-button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="site-nav" aria-label={t('navigation.menu')}>{menu ? <X /> : <Menu />}</button>
      </div>
    </div></header>
    <main id="main">
      <section id="home" className="hero" data-motion-paused={heroMotionPaused}>
        <div className="hero-scene">
          <img className="hero-rocker"
            src={import.meta.env.BASE_URL + 'images/eshururu-rocking.webp'}
            width="1080" height="1261" fetchPriority="high"
            alt={t('hero.image-description')} />
          <div className="hero-ornaments" aria-hidden="true">
            <span className="hero-sparkle sparkle-one">✦</span>
            <span className="hero-sparkle sparkle-two">✦</span>
            <span className="hero-sparkle sparkle-three">✧</span>
          </div>
        </div>
        <div className="shell hero-copy">
          <span className="eyebrow">{t('hero.kicker')}</span>
          <h1>{t('hero.title')}<br />
            <span>{t('hero.title-accent')}</span>
          </h1>
          <p>{t('hero.subtitle')}</p>
          <div className="hero-actions"><a className="button primary" href="#booking"><CalendarDays size={17} />{book}</a>
            <a className="button outline" href="#services">{t('hero.secondary-cta')}</a></div>
          <div className="hero-trust"><span><Check size={15} />{t('hero.privacy-badge')}</span>
            <span><Check size={15} />{t('hero.family-badge')}</span></div>
        </div>
        <button className="hero-motion icon-button" type="button" onClick={() => setHeroMotionPaused(paused => !paused)}
          aria-label={heroMotionPaused ? t('hero.resume') :
            t('hero.pause')}>
          {heroMotionPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>
      </section>
      <section id="about" className="shell section about-section">
        <div className="about-panel">
          <Heading label={t('about.kicker')}>{t('about.title')}</Heading>
          <p>{t('about.description')}</p>
        </div>
      </section>
      <section id="services" className="shell section">
        <Heading label={t('services.kicker')} description={t('services.intro')}>{t('services.title')}</Heading>
        <div className="filters">{['all', ...Object.keys(categories)].map(key =>
          <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {key === 'all' ? t('services.all') : t('category.' + key.toLowerCase())}
          </button>)}</div>
        {collectionStatus('services', !services.length)}
        <div className="cards">{services.map(service => {
          const Icon = serviceIcons[service.id] || HeartPulse
          const price = localize(service, 'priceInfo') || service.priceInfo
          return <article key={service.id} className="card service-card">
            <CatalogPhoto url={service.photoUrl} />
            <div className="service-top"><span className="gem"><Icon size={21} strokeWidth={1.6} /></span>
              <span className="small-label">{categories[service.category] ? t('category.' + service.category.toLowerCase()) : service.category}</span></div>
            <h3>{localize(service, 'title')}</h3><p>{localize(service, 'description')}</p>
            <div className="service-foot"><span><Clock3 size={15} /> {service.durationMinutes} {t('services.minutes')}{price && ' · ' + price}</span>
              <a href="#booking" onClick={() => setSelected(service.id)}>{t('services.cta')}</a></div>
          </article>
        })}</div>
      </section>
      <section id="standards" className="standards section"><div className="shell">
        <Heading label={t('standards.kicker')}>{t('standards.title')}</Heading>
        <div className="standard-grid">{standards.map(([Icon, key]) =>
          <article key={key}><span className="gem"><Icon size={20} /></span><h3>{t(key + '-title')}</h3><p>{t(key + '-body')}</p></article>)}</div>
      </div></section>
      <section id="team" className="section shell directory-section">
        <Heading label={t('team.kicker')}>
          {t('team.title')}
        </Heading>
        {collectionStatus('doctors', !catalog.doctors.length)}
        <DirectoryCards records={catalog.doctors} type="doctors" localize={localize} t={t} />
      </section>
      <section id="facilities" className="section facilities"><div className="shell">
        <Heading label={t('facilities.kicker')}>{t('facilities.title')}</Heading>
        {collectionStatus('facilities', !catalog.facilities.length)}
        <DirectoryCards records={catalog.facilities} type="facilities" localize={localize} t={t} />
      </div></section>
      <Booking t={t} services={catalog.services} selected={selected} setSelected={setSelected} localize={localize} />
      <section id="tips" className="section shell">
        <Heading label={t('tips.kicker')}>{t('tips.title')}</Heading>
        {collectionStatus('health-tips', !catalog['health-tips'].length)}
        <div className="cards">{catalog['health-tips'].map(tip => <article className="card tip-card" key={tip.id}>
          <CatalogPhoto url={tip.photoUrl} />
          <span className="eyebrow">{categories[tip.tag] ? t('category.' + tip.tag.toLowerCase()) : tip.tag}</span>
          <h3>{localize(tip, 'title')}</h3><p>{localize(tip, 'summary')}</p>
          <button className="text-button" onClick={() => setArticle(tip)}>{t('tips.read')}</button>
        </article>)}</div>
      </section>
    </main>
    <footer id="contact"><div className="shell footer-grid">
      <div><Brand name={t('navigation.brand')} clinic={t('navigation.tagline')} /><p className="footer-location"><MapPin size={17} />{address}</p>
        {map && <p><a href={map} target="_blank" rel="noreferrer">{t('contact.map-label')} ↗</a></p>}</div>
      <div><strong>{t('contact.hours-label')}</strong><p><Clock3 size={17} />{hours}</p></div>
      <div><strong>{t('contact.phone-label')}</strong>
        <p><Phone size={17} />{emergency ? <a href={'tel:' + emergency.replace(/[^+\d]/g, '')}>{emergency}</a> :
          t('contact.emergency-guidance')}</p></div>
      {contactEmail && <div><strong>{t('contact.email-label')}</strong><p><a href={'mailto:' + contactEmail}>{contactEmail}</a></p></div>}
      {social.length > 0 && <div><strong>{t('contact.social-label')}</strong><ul className="social-links">
        {social.map(([label, url]) => <li key={label}><a href={url} target="_blank" rel="noreferrer">{label} ↗</a></li>)}
      </ul></div>}
      <a className="staff-link" href="/admin">{t('navigation.staff')}</a>
    </div></footer>
    {article && <Article tip={article} localize={localize} t={t} close={() => setArticle(null)} />}
  </div>
}








