import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { stamp } from '../scripts/release.mjs'

const base = 'https://example.org/refresh-planner/'
const worker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8')

// Simulate a static host returning files from different releases and a separate
// app sharing the same site's CacheStorage.
async function host(t, drop = () => false) {
  const dir = await mkdtemp(join(tmpdir(), 'planner-release-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await mkdir(join(dir, 'assets'))
  for (const name of ['spark.svg', 'touch-icon.png', 'manifest.webmanifest', 'updates.js']) {
    await writeFile(join(dir, name), name)
  }
  const other = 'refresh-planner-shell:' + base + 'other/1'
  const stores = new Map([[other, new Map()]])
  const caches = {
    keys: () => [...stores.keys()],
    delete: name => stores.delete(name),
    open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)
      return {
        keys: () => [...store.keys()],
        match: url => store.get(url)?.clone(),
        put: (url, response) => { if (!drop(url)) store.set(url, response) },
      }
    },
  }
  const requests = []
  const listeners = {}
  const self = {
    registration: {},
    location: new URL('sw.js', base),
    addEventListener: (type, fn) => { listeners[type] = fn },
  }
  const fetch = async (url, options) => {
    requests.push({ url, options })
    const path = new URL(url).pathname.slice('/refresh-planner/'.length)
    return new Response(await readFile(join(dir, path)))
  }
  runInNewContext(worker, {
    self, fetch, caches, crypto, URL, TextDecoder, AbortController, setTimeout, clearTimeout,
  })
  return {
    requests, dir, stores, other,
    async publish(build) {
      await writeFile(join(dir,'index.html'), '<head></head>')
      await writeFile(join(dir,'assets','app.js'), 'release ' + build)
      await stamp(dir, build)
    },
    async check() {
      let done, reply
      listeners.message({
        data: 'CHECK',
        ports: [{ postMessage: value => { reply = value } }],
        waitUntil: promise => { done = promise },
      })
      await done
      return reply
    },
    async cached(path = '') {
      let result
      listeners.fetch({
        request: new Request(base + path),
        respondWith: response => { result = response },
      })
      return (await result)?.text()
    },
  }
}

test('a partial release never replaces a working copy and can be retried', async t => {
  const site = await host(t)
  await site.publish(1)
  assert.equal(await site.check(), 1)
  assert.match(await site.cached(), /refresh-build" content="1"/)
  await site.publish(2)
  await writeFile(join(site.dir,'assets','app.js'), 'release 1')
  assert.equal(await site.check(), null)
  assert.match(await site.cached('?build=2'), /refresh-build" content="1"/)
  assert.equal(await site.cached('assets/app.js'), 'release 1')
  await site.publish(2)
  assert.equal(await site.check(), 2)
  assert.match(await site.cached(), /refresh-build" content="2"/)
  assert.equal(await site.cached('assets/app.js'), 'release 2')
  await site.publish(3)
  assert.equal(await site.check(), 3)
  assert.equal(site.stores.size, 3)
  assert(site.stores.has(site.other))
  await site.publish(1)
  assert.equal(await site.check(), 3)
  assert.equal(await site.cached('assets/app.js'), 'release 3')
})

test('missing cache entries are detected before switching releases', async t => {
  let missing = false
  const site = await host(t, url => missing && url.endsWith('app.js'))
  await site.publish(1)
  assert.equal(await site.check(), 1)
  await site.publish(2)
  missing = true
  assert.equal(await site.check(), null)
  assert.match(await site.cached(), /refresh-build" content="1"/)
  missing = false
  assert.equal(await site.check(), 2)
  assert.equal(await site.cached('assets/app.js'), 'release 2')
  const name = 'refresh-planner-shell:' + base + '2'
  const stale = site.stores.get(name)
  stale.clear()
  assert.equal(await site.check(), 2)
  assert.notEqual(site.stores.get(name), stale)
  assert.equal(await site.cached('assets/app.js'), 'release 2')
})

test('checks bypass the HTTP cache and reject unexpected paths before fetching them', async t => {
  const site = await host(t)
  await site.publish(1)
  await site.check()
  const count = site.requests.length
  assert.equal(await site.check(), 1)
  assert.equal(site.requests.length, count + 1)
  for (const {url, options} of site.requests) {
    assert(url.startsWith(base))
    assert.equal(options.cache, 'no-store')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.body, undefined)
  }
  const file = join(site.dir, 'release.json')
  const release = JSON.parse(await readFile(file, 'utf8'))
  release.build++
  release.files['../private.json'] = 'invalid'
  await writeFile(file, JSON.stringify(release))
  assert.equal(await site.check(), null)
  assert.equal(site.requests.length, count + 2)
  assert.equal(await site.cached('private.json'), undefined)
})
