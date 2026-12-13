import { useEffect, useState } from 'react'
import { api, apiUrl } from './api'
import defaults from './site-content.json'

const fallback = new Map(defaults.map(entry => [entry.key, entry]))
export function useSiteContent(am) {
  const [records, setRecords] = useState(null)
  useEffect(() => {
    let controller
    function refresh() {
      controller?.abort()
      controller = new AbortController()
      api('/site-content', { signal: controller.signal }).then(rows => {
        setRecords(new Map(rows.map(row => [row.key, row])))
      }).catch(() => { /* The site can render defaults while the API is unavailable. */ })
    }
    const onVisibility = () => { if (!document.hidden) refresh() }
    refresh()
    const interval = window.setInterval(onVisibility, 15000)
    const events = new EventSource(apiUrl('/site-content/events'))
    events.addEventListener('site-copy', refresh)
    events.addEventListener('open', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      controller?.abort()
      clearInterval(interval)
      events.close()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  return (key, shared = false) => {
    const row = records?.get(key) ?? fallback.get(key)
    return row?.[am ? 'valueAm' : 'valueEn'] || (shared ? row?.[am ? 'valueEn' : 'valueAm'] : '') || ''
  }
}


