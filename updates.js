// This bootstrap is independent of React and the planner database. An iOS
// Home Screen app may return to an existing document without a navigation.
;(() => {
  const current = Number(document.querySelector('meta[name="refresh-build"]')?.content)
  if (!current) return
  let attempted = Number(new URL(location.href).searchParams.get('build'))
  if (attempted) history.replaceState(null, '', './')
  let pending = 0, running = false, printing = false, retry, gate, fallback
  let failures = 0, recheck = false
  const visible = () => document.visibilityState !== 'hidden'
  function status(value) {
    document.documentElement.dataset.updateStatus = value
    window.dispatchEvent(new Event('refresh:status'))
  }

  function apply() {
    clearTimeout(gate)
    if (!pending || !visible()) return
    if (printing || document.querySelector('dialog, [data-hold-update], textarea:focus, .preview')) {
      status('waiting')
      gate = setTimeout(apply, 600)
      return
    }
    location.replace(new URL('./?build=' + pending, location.href))
  }

  async function worker() {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'})
        return registration.active || (await navigator.serviceWorker.ready).active
      } catch { /* Some browser profiles disallow service workers. */ }
    }
    return fallback ??= new Worker('./sw.js')
  }

  async function check() {
    if (!visible()) return
    if (running) {
      recheck = true
      return
    }
    if (pending) return apply()
    running = true
    clearTimeout(retry)
    status('checking')
    const channel = new MessageChannel()
    let timeout
    try {
      const build = await new Promise((resolve, reject) => {
        timeout = setTimeout(reject, 23000)
        channel.port1.onmessage = event => resolve(event.data)
        worker().then(target => target.postMessage('CHECK', [channel.port2])).catch(reject)
      })
      if (!Number.isSafeInteger(build) || build < current) throw Error('Release not yet available')
      // A stale navigation must not trigger a reload loop. Keep checking for
      // newer builds and allow another attempt on the next foreground event.
      if (build > current && build <= attempted) throw Error('Stale navigation')
      failures = 0
      if (build > current) {
        pending = build
        apply()
      } else {
        status('current')
      }
    } catch {
      status('retry')
      if (visible()) retry = setTimeout(check, Math.min(60000, 5000 * 2 ** failures++))
    } finally {
      clearTimeout(timeout)
      channel.port1.close()
      running = false
      if (recheck && !pending) wake()
      recheck = false
    }
  }

  let scheduled
  function wake(event) {
    clearTimeout(scheduled)
    if (event?.type === 'visibilitychange' || event?.type === 'online' ||
        event?.type === 'refresh:check' || event?.persisted) attempted = 0
    if (visible()) scheduled = setTimeout(check, 100)
  }
  document.addEventListener('visibilitychange', wake)
  // A replacement worker may activate just after the old one finishes a
  // check. Confirm that the new controller can still read the offline copy.
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', wake)
  for (const event of ['pageshow', 'focus', 'online', 'refresh:check']) window.addEventListener(event, wake)
  window.addEventListener('beforeprint', () => { printing = true })
  window.addEventListener('afterprint', () => { printing = false; apply() })
  wake()
})()
