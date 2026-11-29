import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = join(dirname(fileURLToPath(import.meta.url)), '../docs/.vitepress/dist')
const BASE = '/nexus-docs'

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(path)))
    else out.push(path)
  }
  return out
}

function routeFor(rel) {
  if (rel === '404.html') return null
  if (rel.endsWith('/index.html') || rel === 'index.html') {
    const dir = rel === 'index.html' ? '' : rel.slice(0, -'/index.html'.length)
    return dir ? `/${dir}` : '/'
  }
  if (rel.endsWith('.html')) return `/${rel.slice(0, -'.html'.length)}`
  return null
}

const files = (await walk(dist)).filter((p) => p.endsWith('.html'))
const routes = new Set()
const leafCopies = []

for (const file of files) {
  const rel = relative(dist, file).replaceAll('\\', '/')
  const route = routeFor(rel)
  if (route) routes.add(route)
  if (rel === '404.html') continue
  if (rel.endsWith('/index.html') || rel === 'index.html') continue
  if (!rel.endsWith('.html')) continue
  const dest = join(dist, rel.slice(0, -'.html'.length), 'index.html')
  leafCopies.push({ file, dest, rel })
}

for (const { file, dest } of leafCopies) {
  await mkdir(dirname(dest), { recursive: true })
  await copyFile(file, dest)
}

const routeList = [...routes].sort()
const notFound = join(dist, '404.html')
let html = await readFile(notFound, 'utf8')
html = html
  .replace('<title>404 | Nexus</title>', '<title>页面不存在 | Nexus</title>')
  .replace('<meta name="description" content="Not Found">', '<meta name="description" content="没有找到这个页面">')

const script = `<script id="nx-slash-redirect">
(function () {
  var base = ${JSON.stringify(BASE)};
  var known = ${JSON.stringify(routeList)};
  window.__NX_ROUTES__ = known;
  var set = Object.create(null);
  for (var i = 0; i < known.length; i++) set[known[i]] = true;
  var indexes = {'/':1,'/guide':1,'/api':1,'/config':1,'/integration':1};
  var path = location.pathname;
  var rest = path;
  if (path === base || path.indexOf(base + '/') === 0) rest = path.slice(base.length) || '/';
  if (rest.charAt(0) !== '/') rest = '/' + rest;
  var trimmed = rest.replace(/\\/+$/, '') || '/';
  var isIndex = !!indexes[trimmed];
  var exists = !!set[trimmed] || isIndex;
  if (rest !== '/' && /\\/$/.test(rest) && exists && !isIndex) {
    location.replace(base + trimmed + location.search + location.hash);
    return;
  }
  if (rest === trimmed && isIndex && trimmed !== '/') {
    location.replace(base + trimmed + '/' + location.search + location.hash);
  }
})();
</script>`

if (!html.includes('id="nx-slash-redirect"')) {
  html = html.replace('<head>', `<head>\n    ${script}`)
}
await writeFile(notFound, html)

console.log(`postbuild: ${leafCopies.length} leaf index copies, ${routeList.length} routes, 404 redirect injected`)
