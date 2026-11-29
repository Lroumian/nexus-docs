/** Directory indexes that are valid with or without a trailing slash. */
export const DIRECTORY_INDEXES = ['/', '/guide', '/api', '/config', '/integration']

/**
 * If this 404 was caused by an extra trailing slash (or a missing one on a
 * directory index), jump to the canonical URL. Returns true when a redirect
 * was started.
 */
export function tryRedirectTrailingSlash(knownRoutes?: string[]): boolean {
  if (typeof window === 'undefined') return false
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || ''
  const raw = window.location.pathname
  let rest = raw
  if (base && (raw === base || raw.startsWith(`${base}/`))) {
    rest = raw.slice(base.length) || '/'
  }
  if (!rest.startsWith('/')) rest = `/${rest}`

  const trimmed = rest.replace(/\/+$/, '') || '/'
  const injected = (typeof window !== 'undefined' && (window as any).__NX_ROUTES__) || []
  const known = new Set((knownRoutes || injected).map((r: string) => r.replace(/\/+$/, '') || '/'))
  const isIndex = DIRECTORY_INDEXES.includes(trimmed)
  const exists = known.size === 0 ? true : known.has(trimmed) || isIndex

  if (rest.endsWith('/') && rest !== '/' && exists && !isIndex) {
    window.location.replace(`${base}${trimmed}${window.location.search}${window.location.hash}`)
    return true
  }
  if (!rest.endsWith('/') && isIndex && trimmed !== '/') {
    window.location.replace(`${base}${trimmed}/${window.location.search}${window.location.hash}`)
    return true
  }
  return false
}
