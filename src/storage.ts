import {
  kinds,
  priorities,
  readFeatures,
  uid,
  samplePlan,
  noteLimit,
  slots,
  keyDate,
  ownerList,
  taskKeys,
  upgradeTask,
  type Catalog,
  type Plan,
  type Aisle,
} from './model.ts'

export type Images = Record<string, Blob>
export type Workspace = Catalog & { version: number }
let db: IDBDatabase
function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
function finished(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || new Error('Could not save changes.'))
  })
}
export async function openPlanner(): Promise<Workspace> {
  const req = indexedDB.open('refresh-planner-v1', 1)
  req.onupgradeneeded = () => {
    req.result.createObjectStore('plans')
    req.result.createObjectStore('photos')
  }
  db = await request(req)
  const tx = db.transaction('plans', 'readwrite'),
    store = tx.objectStore('plans')
  const saved = await request<Workspace | undefined>(store.get('local'))
  if (saved) {
    // Convert older records in memory. The next ordinary save persists the new format.
    for (const plan of saved.plans) {
      for (const task of plan.tasks) upgradeTask(task)
      for (const zone of plan.zones)
        for (const aisle of zone.aisles) aisle.features = readFeatures(aisle.features)
    }
    return saved
  }
  const plan = samplePlan(),
    initial = { current: plan.id, plans: [plan], version: 1 }
  store.add(initial, 'local')
  await finished(tx)
  return initial
}
const photoKeys = (data: Catalog) => data.plans.flatMap((p) => p.tasks.flatMap((t) => t.photos))
export async function persist(
  previous: Workspace,
  next: Catalog,
  images: Images = {},
): Promise<Workspace> {
  const tx = db.transaction(['plans', 'photos'], 'readwrite')
  const plans = tx.objectStore('plans'),
    photos = tx.objectStore('photos')
  const current: Workspace | undefined = await request(plans.get('local'))
  if (current?.version !== previous.version)
    throw Error('This planner changed in another tab. Reload before editing.')
  const updated = { ...next, version: previous.version + 1 }
  const keep = new Set(photoKeys(updated))
  for (const key of photoKeys(previous)) if (!keep.has(key)) photos.delete(key)
  for (const [id, blob] of Object.entries(images)) if (keep.has(id)) photos.add(blob, id)
  plans.put(updated, 'local')
  await finished(tx)
  return updated
}
export const readPhoto = (id: string): Promise<Blob> =>
  request(db.transaction('photos').objectStore('photos').get(id))
export async function convertPhoto(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type) || file.size > 25 * 1024 * 1024)
    throw Error('Choose a supported photo up to 25 MB. Try JPEG or PNG.')
  const source = await createImageBitmap(file).catch(() => {
    throw Error('Cannot read this image. Try JPEG or PNG.')
  })
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 1800 / Math.max(source.width, source.height))
  canvas.width = Math.max(1, Math.round(source.width * ratio))
  canvas.height = Math.max(1, Math.round(source.height * ratio))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  source.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Cannot save photo.'))),
      'image/jpeg',
      0.86,
    ),
  )
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export async function exportPlans(catalog: Catalog) {
  const images: Record<string, string> = {}
  for (const key of photoKeys(catalog)) {
    const blob = await readPhoto(key)
    images[key] = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve((reader.result as string).split(',')[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  }
  download(
    new Blob([JSON.stringify({ format: 4, current: catalog.current, plans: catalog.plans, images })], {
      type: 'application/json',
    }),
    (catalog.plans.length > 1 ? 'refresh-all-' : 'refresh-') + keyDate() + '.backup.json',
  )
}

export async function importPlans(file: File, existingNames: string[] = []) {
  const raw = JSON.parse(await file.text())
  const legacy = raw.format === 1 || raw.format === 2
  const input: Plan[] = legacy ? [raw.plan] : raw.plans
  if ((!legacy && raw.format !== 3 && raw.format !== 4) || !Array.isArray(input) || !input.length)
    throw Error('Unsupported backup.')
  const images: Images = {}
  const currentIndex = legacy ? 0 : input.findIndex((p) => p.id === raw.current)
  if (currentIndex < 0) throw Error('Missing active plan.')
  const usedNames = new Set(existingNames)
  const plans = input.map((p) => {
    const restored = restorePlan(p, raw.format, raw.images, images)
    const base = p.name
      .trim()
      .replace(/(?: \(restored(?: \d+)?\))+$/, '')
      .slice(0, 54)
    let name = base + ' (restored)'
    for (let i = 2; usedNames.has(name); i++) name = base + ' (restored ' + i + ')'
    usedNames.add(name)
    return { ...restored, name }
  })
  return { plans, current: plans[currentIndex].id, images }
}

function restorePlan(p: Plan, format: number, raw: Record<string, string>, images: Images): Plan {
  const check = (b: unknown) => {
    if (!b) throw Error('Invalid backup.')
  }
  const text = (v: string) => typeof v === 'string'
  const validDay = (v: string) =>
    text(v) && (!v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && keyDate(new Date(v + 'T12:00:00')) === v))
  const ids = new Set<string>()
  function unique(id: string) {
    check(text(id) && /^[0-9a-f-]{36}$/.test(id) && !ids.has(id))
    ids.add(id)
  }
  check(text(p.name) && !!p.name.trim() && Array.isArray(p.zones) && Array.isArray(p.tasks))
  if (p.tourDefaults !== undefined) {
    check(p.tourDefaults && text(p.tourDefaults.owner) && priorities.includes(p.tourDefaults.priority))
    p.tourDefaults = { owner: ownerList(p.tourDefaults.owner), priority: p.tourDefaults.priority }
  }
  const aisles = new Map<string, Aisle>(),
    codes = new Set<string>()
  for (const z of p.zones) {
    unique(z.id)
    check(
      kinds.includes(z.kind) &&
        text(z.name) &&
        text(z.code) &&
        /^[A-Z]{1,5}$/.test(z.code) &&
        !codes.has(z.code) &&
        Array.isArray(z.aisles),
    )
    codes.add(z.code)
    const numbers = new Set<number>()
    for (const a of z.aisles) {
      unique(a.id)
      check(
        [a.n, a.sections].every(Number.isInteger) &&
          a.n > 0 &&
          a.n <= 9999 &&
          !numbers.has(a.n) &&
          a.sections >= 0 &&
          a.sections <= 99 &&
          (format === 1 ? typeof a.features === 'number' : Array.isArray(a.features)),
      )
      a.features = readFeatures(a.features)
      check(a.sections + a.features.length > 0)
      if (format < 3) delete a.notes
      if (a.notes !== undefined) {
        check(a.notes && typeof a.notes === 'object' && !Array.isArray(a.notes))
        const allowed = new Set(slots(a).map(String))
        for (const [spot, value] of Object.entries(a.notes)) {
          check(allowed.has(spot) && text(value) && value.length <= noteLimit)
        }
      }
      numbers.add(a.n)
      aisles.set(a.id, a)
    }
    z.aisles.sort((a, b) => a.n - b.n)
    if (format < 3) delete z.tour
    if (z.tour !== undefined) {
      const local = new Set(z.aisles.map((a) => a.id))
      const { current, visited, spot, updatedAt } = z.tour
      check(
        local.has(current) &&
          (spot === undefined || slots(aisles.get(current)!).includes(spot)) &&
          (updatedAt === undefined ||
            (Number.isSafeInteger(updatedAt) && updatedAt >= 0 && updatedAt <= 8640000000000000)) &&
          Array.isArray(visited) &&
          new Set(visited).size === visited.length &&
          visited.every((id) => local.has(id)),
      )
    }
  }
  for (const t of p.tasks) {
    unique(t.id)
    check(
      [t.title, t.type, t.notes, t.owner].every(text) &&
        priorities.includes(t.priority) &&
        validDay(t.due) &&
        validDay(t.done) &&
        typeof t.started === 'boolean',
    )
    check(
      t.targets &&
        typeof t.targets === 'object' &&
        !Array.isArray(t.targets) &&
        Array.isArray(t.checked) &&
        Array.isArray(t.photos),
    )
    for (const [id, parts] of Object.entries(t.targets)) {
      const aisle = aisles.get(id)
      check(aisle && Array.isArray(parts) && new Set(parts).size === parts.length &&
        parts.every((n) => slots(aisle).includes(n)))
    }
    const validChecks = new Set(format < 4 ? Object.keys(t.targets) : taskKeys(t.targets))
    check(
      t.checked.every((id) => validChecks.has(id)) &&
        new Set(t.checked).size === t.checked.length,
    )
    if (format === 4 && validChecks.size) check(!!t.done === (t.checked.length === validChecks.size))
    upgradeTask(t)
    t.photos = t.photos.map((id) => {
      unique(id)
      const bytes = Uint8Array.from(atob(raw[id]), (c) => c.charCodeAt(0))
      check(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
      const key = uid()
      images[key] = new Blob([bytes], { type: 'image/jpeg' })
      return key
    })
  }
  return { ...p, id: uid(), sample: false }
}
