import { Heart } from 'lucide-react'

export function Brand({ href = '/', clinic = 'Maternal & Child Health', name = 'Care MCH Center' }) {
  return <a className="brand" href={href}>
    <span className="brand-gem"><Heart size={17} strokeWidth={1.65} aria-hidden="true" /></span>
    <span><strong>{name}</strong><small>{clinic}</small></span>
  </a>
}

