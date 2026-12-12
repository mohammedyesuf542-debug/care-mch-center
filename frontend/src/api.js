const configuredOrigin = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '') || ''
const apiBase = configuredOrigin.endsWith('/api') ? configuredOrigin : configuredOrigin + '/api'

export function apiUrl(path) {
  return apiBase + path
}

export function uploadUrl(path) {
  if (!path.startsWith('/uploads/') || !configuredOrigin) return path
  return new URL(path, new URL(apiBase, window.location.origin)).href
}

export async function api(path, { method = 'GET', data, file, token, signal } = {}) {
  const response = await fetch(apiUrl(path), {
    method, signal,
    headers: {
      ...(file ? { 'Content-Type': file.type } : data ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: file || (data ? JSON.stringify(data) : undefined)
  })
  if (response.status === 204) return
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload) {
    throw Object.assign(new Error(payload?.error || 'Unable to reach the clinic server.'), {
      status: response.status, fields: payload?.fields
    })
  }
  return payload
}

export const categories = {
  MATERNAL: ['Maternal care', 'የእናቶች እንክብካቤ'],
  CHILD: ['Child health', 'የሕፃናት ጤና'],
  FAMILY: ['Family planning', 'የቤተሰብ ምጣኔ']
}

export const todayInAddis = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Africa/Addis_Ababa', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date())

