import { useState } from 'react'
import { uploadUrl } from './api'

export function CatalogPhoto({ url, className = '' }) {
  const [failed, setFailed] = useState(null)
  if (!url || url === failed) return null
  return <img className={'catalog-photo ' + className} src={uploadUrl(url)} alt="" loading="lazy"
    decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
}

