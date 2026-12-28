// Runs outside the planner. The only network inputs are a clock tick, a
// public build number and an allowlist of paths in this app's own directory.
const base = new URL('./', self.location.href).href
const prefix = 'refresh-planner-shell:' + base
const shell = ['index.html', 'updates.js', 'manifest.webmanifest', 'spark.svg', 'touch-icon.png']
const allowed = path => shell.includes(path) || /^assets\/[\w-][\w.-]*\.(js|css|woff2|svg)$/.test(path)
const isServiceWorker = 'registration' in self
const ownCache = name => name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length))

async function completeBuilds() {
  const names = (await caches.keys()).filter(ownCache)
  const builds = []
  for (const name of names) {
    const build = Number(name.slice(prefix.length))
    const cache = await caches.open(name)
    if (Number.isSafeInteger(build) && await cache.match(base + 'index.html')) {
      builds.push(build)
    }
  }
  return builds.sort((a,b) => b - a)
}

async function readable(name, paths) {
  const cache = await caches.open(name)
  const checks = await Promise.all(paths.map(path => cache.match(base + path)))
  return checks.every(response => response?.ok)
}

async function download(path, query, signal) {
  const response = await fetch(base + path + '?' + query, {
    signal, cache: 'no-store', mode: 'same-origin', redirect: 'error',
    credentials: 'omit', referrerPolicy: 'no-referrer',
  })
  if (response.status !== 200) throw Error('Release unavailable')
  return response
}

async function stage(signal) {
  const response = await download('release.json', 'check=' + Date.now(), signal)
  const { build, files } = await response.json()
  const paths = Object.keys(files)
  if (!Number.isSafeInteger(build) || build < 1 || !shell.every(path => paths.includes(path)) ||
      !paths.every(allowed) || !paths.some(path => path.startsWith('assets/') && path.endsWith('.js'))) {
    throw Error('Invalid release')
  }

  const builds = await completeBuilds()
  if (builds[0] > build) return builds[0]
  const name = prefix + build
  if (builds[0] === build && await readable(name, paths)) return build

  // A Pages deployment can reach different CDN nodes at different times.
  // Don't expose a new index until every dependency matches this release.
  const responses = await Promise.all(paths.map(async path => {
    const file = await download(path, 'build=' + build, signal)
    const bytes = await file.clone().arrayBuffer()
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const hash = Array.from(digest, byte => byte.toString(16).padStart(2,'0')).join('')
    if (hash !== files[path]) throw Error('Release still publishing')
    if (path === 'index.html' && !new TextDecoder().decode(bytes).includes(`name="refresh-build" content="${build}"`)) {
      throw Error('Mismatched shell')
    }
    return [path, file]
  }))
  const assets = new Map(responses)
  // After an interrupted installation WebKit can retain an empty cache
  // under the target name. Recreate that empty container before retrying.
  if (!builds.includes(build) && (await caches.keys()).includes(name)) {
    const incomplete = await caches.open(name)
    if (!(await incomplete.keys()).length) await caches.delete(name)
  }
  const cache = await caches.open(name)
  for (const [path, file] of assets) {
    if (path !== 'index.html') await cache.put(base + path, file)
  }
  if (!await readable(name, paths.filter(path => path !== 'index.html'))) {
    throw Error('App files unavailable')
  }
  await cache.put(base + 'index.html', assets.get('index.html'))
  if (!await readable(name, ['index.html'])) throw Error('App shell unavailable')
  // Only prune confirmed older builds. A worker taking over from this one
  // may already be staging a newer release in a different cache.
  const older = builds.filter(id => id < build)
  for (const old of older.slice(1)) await caches.delete(prefix + old)
  return build
}

let checking
function check() {
  if (!checking) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 18000)
    checking = stage(controller.signal).finally(() => {
      clearTimeout(timer)
      checking = undefined
    })
  }
  return checking
}

self.addEventListener('message', event => {
  if (event.data !== 'CHECK' || !event.ports[0]) return
  const reply = build => event.ports[0].postMessage(build)
  const result = check().then(reply, () => reply(null))
  if (isServiceWorker) event.waitUntil(result)
})

async function serve(request, path) {
  try {
    for (const build of await completeBuilds()) {
      const cache = await caches.open(prefix + build)
      const response = await cache.match(base + path)
      if (response) return response
    }
  } catch { /* The browser can deny access to storage. */ }
  return fetch(request)
}

if (isServiceWorker) {
  // The current worker can install any new app release. Let a replacement
  // worker take over between sessions instead of interrupting a cache write.
  self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
  self.addEventListener('fetch', event => {
    const { request } = event
    if (request.method !== 'GET' || !request.url.startsWith(base)) return
    const path = new URL(request.url).pathname.slice(new URL(base).pathname.length) || 'index.html'
    if (allowed(path)) event.respondWith(serve(request, path))
  })
}
