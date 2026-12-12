import { useState } from 'react'
import { uploadUrl } from './api'

export function CatalogPhoto({ url, className = '', fallback = null }) {
  const [failed, setFailed] = useState(null)
  if (!url || url === failed) return fallback
  return <img className={'catalog-photo ' + className} src={uploadUrl(url)} alt="" loading="lazy"
    decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
}

