import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

async function filesIn(base, relative = '') {
  const entries = await readdir(join(base, relative), { withFileTypes:true })
  const paths = await Promise.all(entries.map(entry => {
    const file = join(relative, entry.name)
    return entry.isDirectory() ? filesIn(base, file) : [file]
  }))
  return paths.flat()
}

const base = new URL('../dist/',import.meta.url).pathname
const files = (await filesIn(base)).filter(path=> !['sw.js','_headers','_redirects'].includes(path)).sort()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(join(base,file)))
const version = hash.digest('hex').slice(0,16)
await writeFile(join(base,'sw.js'),`const prefix = 'fujitetsu-shell-'
const key = prefix + '${version}'
const assets = ${JSON.stringify(files.map(file => './' + file))}
const scope = self.registration.scope
self.addEventListener('install', event => {
  event.waitUntil(caches.open(key).then(cache => cache.addAll(assets.map(path => new Request(new URL(path, scope), { cache: 'reload' })))))
})
self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') self.skipWaiting()
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== key).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (!url.href.startsWith(scope) || event.request.method !== 'GET') return
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(key).then(cache => cache.match(new URL('index.html', scope))).then(response => response || fetch(event.request)))
  } else {
    event.respondWith(caches.open(key).then(cache => cache.match(event.request, { ignoreSearch: true })).then(response => response || fetch(event.request)))
  }
})
`)
console.log(`PWA cache ${version} · ${files.length} files`)
