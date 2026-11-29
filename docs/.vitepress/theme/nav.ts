export const sections = [
  { text: '介绍', link: '/', match: [/^\/$/, /^\/guide\//] },
  { text: 'API', link: '/api/', match: [/^\/api\//] },
  { text: '配置', link: '/config/', match: [/^\/config\//] },
  { text: '对接', link: '/integration/', match: [/^\/integration\//] },
] as const

export function normalizePagePath(path: string, base = '/') {
  let p = (path || '/').split('?')[0].split('#')[0]
  const b = base.endsWith('/') ? base.slice(0, -1) : base
  if (b && b !== '/' && (p === b || p.startsWith(`${b}/`))) {
    p = p.slice(b.length) || '/'
  }
  p = p.replace(/\/index\.html$/, '/').replace(/\.html$/, '')
  if (!p.startsWith('/')) p = `/${p}`
  return p.replace(/\/$/, '') || '/'
}

export function sectionOf(path: string, base = '/') {
  const cleaned = normalizePagePath(path, base)
  const withSlash = cleaned === '/' ? '/' : `${cleaned}/`
  return sections.find((s) => s.match.some((re) => re.test(withSlash) || re.test(cleaned))) ?? sections[0]
}

export type SideItem = { text: string; link: string }

export function flattenSidebar(
  sidebar: Record<string, { text?: string; items?: SideItem[] }[] | undefined> | undefined,
  path: string,
  base = '/',
): SideItem[] {
  const cleaned = normalizePagePath(path, base)
  if (!sidebar) return []
  const keys = Object.keys(sidebar).sort((a, b) => b.length - a.length)
  const key = keys.find((k) => {
    const kk = k.replace(/\/$/, '') || '/'
    if (kk === '/') return cleaned === '/' || cleaned.startsWith('/guide')
    return cleaned === kk || cleaned.startsWith(`${kk}/`)
  })
  const groups = (key && sidebar[key]) || []
  return groups.flatMap((g) => g.items || [])
}

export function samePath(a: string, b: string, base = '/') {
  return normalizePagePath(a, base) === normalizePagePath(b, base)
}
