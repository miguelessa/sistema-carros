


export function sanitizeString(value, max = 500) {
  if (value === null || value === undefined) return ''
  let s = String(value)

  s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')

  s = s.replace(/<[^>]*>/g, '')

  s = s.replace(/on\w+=/gi, '')
  s = s.replace(/javascript:/gi, '')

  if (s.length > max) s = s.slice(0, max)
  return s.trim()
}


export function sanitizeForm(obj, max = 500) {
  const out = {}
  for (const k in obj) {
    const v = obj[k]
    out[k] = typeof v === 'string' ? sanitizeString(v, max) : v
  }
  return out
}


export function isValidPlaca(value) {
  if (!value) return true
  const s = String(value).toUpperCase().replace(/[^A-Z0-9]/g, '')

  return /^[A-Z]{3}[0-9]{4}$/.test(s) || /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(s)
}


export function sanitizeName(value, max = 120) {
  if (!value) return ''
  let s = sanitizeString(value, max)

  s = s.replace(/[<>'"`;{}()\\]/g, '')
  return s
}