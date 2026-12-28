export const kinds = ['Basic', 'Backroom', 'Sales floor', 'Service area'] as const
export const priorities = ['High', 'Medium', 'Low'] as const
export const types = [
  'Modular reset',
  'Signage',
  'Cleaning',
  'Fixtures',
  'Stocking',
  'Pricing',
  'Safety',
  'Inspection',
  'Other',
]
export type Aisle = {
  id: string
  n: number
  sections: number
  features: number[]
  notes?: Record<number, string>
}
export type Walk = { current: string; visited: string[]; updatedAt?: number; spot?: number }
export type Zone = {
  id: string
  code: string
  name: string
  kind: (typeof kinds)[number]
  aisles: Aisle[]
  tour?: Walk
}
export type Location = Aisle & { zone: string; code: string; label: string; kind: Zone['kind'] }
export type Targets = Record<string, number[]> // empty array = entire aisle
export type Task = {
  id: string
  title: string
  type: string
  owner: string
  priority: (typeof priorities)[number]
  due: string
  notes: string
  targets: Targets
  photos: string[]
  started: boolean
  done: string
  checked: string[] // stable aisle ID, or aisle ID and spot number for a section or feature
}
export type TourDefaults = Pick<Task, 'priority' | 'owner'>
export type Plan = {
  id: string
  name: string
  zones: Zone[]
  tasks: Task[]
  sample: boolean
  tourDefaults?: TourDefaults
}
export type Catalog = { current: string; plans: Plan[] }
export const uid = () => crypto.randomUUID() as string
export const keyDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export function shift(days: number, base = keyDate()) {
  const d = new Date(base + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return keyDate(d)
}
export const daysLeft = (day: string, now = keyDate()) =>
  Math.round((Date.parse(day) - Date.parse(now)) / 86400000)
export const dateLabel = (day: string, year = false) =>
  day
    ? new Date(day + 'T12:00:00').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: year ? 'numeric' : undefined,
      })
    : 'No due date'
export const plural = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's')
export const percentage = (n: number, total: number) =>
  total ? Math.min(n === total ? 100 : 99, Math.round((n * 100) / total)) : 0
export const series = (count: number, by = 1) => Array.from({ length: count }, (_, i) => (i + 1) * by)
export const featureOptions = series(99, 100)

// The first release stored a count, implicitly starting at 100.
export function readFeatures(value: unknown): number[] {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= featureOptions.length
  )
    return series(value, 100)
  if (
    !Array.isArray(value) ||
    value.length > featureOptions.length ||
    !value.every((n) => featureOptions.includes(n)) ||
    new Set(value).size !== value.length
  )
    throw Error('Choose a different number for each feature, from 100 to 9900 in steps of 100.')
  return [...value].sort((a, b) => a - b)
}

export function resizeFeatures(previous: number[], count: number) {
  if (count <= previous.length) return previous.slice(0, count)
  const unused = featureOptions.filter((n) => !previous.includes(n))
  const last = previous.at(-1) ?? 0
  return [...previous, ...unused.filter((n) => n > last), ...unused.filter((n) => n < last)].slice(
    0,
    count,
  )
}

export const slots = (a: Aisle) => [...series(a.sections), ...a.features]
export const noteCount = (a: Aisle) => Object.values(a.notes ?? {}).filter((s) => s.trim()).length
export const zoneNoteCount = (z: Zone) => z.aisles.reduce((n, a) => n + noteCount(a), 0)
export const noteLimit = 12000

export function setNote(aisle: Aisle, spot: number, value: string): Aisle {
  const notes = { ...aisle.notes }
  if (value) notes[spot] = value
  else delete notes[spot]
  return { ...aisle, notes }
}

export function tourProgress(zones: Zone[]) {
  let total = 0, visited = 0
  let latest: Zone | undefined
  for (const zone of zones) {
    total += zone.aisles.length
    if (!zone.tour) continue
    visited += zone.tour.visited.length
    if (zone.tour.visited.length === zone.aisles.length) continue
    if (!latest || (zone.tour.updatedAt ?? 0) > (latest.tour?.updatedAt ?? 0)) latest = zone
  }
  return { total, visited, percent: percentage(visited, total), latest }
}

// A bookmark moves the cursor without counting the current aisle as walked.
export function bookmark(zone: Zone, aisle: Aisle, spot?: number): Walk {
  return { current: aisle.id, visited: zone.tour?.visited ?? [], spot, updatedAt: Date.now() }
}

// Match by stable ID so renaming or renumbering an aisle keeps the walk intact.
export function keepTour(zone: Zone, aisles: Aisle[]): Walk | undefined {
  if (!zone.tour || !aisles.length) return undefined
  const ids = new Set(aisles.map((a) => a.id))
  const visited = zone.tour.visited.filter((id) => ids.has(id))
  const next = aisles.find((a) => !visited.includes(a.id)) ?? aisles[0]
  const wasComplete = zone.tour.visited.length === zone.aisles.length
  const current = wasComplete || !ids.has(zone.tour.current) ? next.id : zone.tour.current
  const walk: Walk = { ...zone.tour, current, visited }
  if (walk.spot !== undefined && (current !== zone.tour.current ||
      !slots(aisles.find(a => a.id === current)!).includes(walk.spot))) delete walk.spot
  return walk
}

export function advanceTour(zone: Zone, index: number): Walk {
  const visited = new Set(zone.tour?.visited)
  const here = zone.aisles[index]
  visited.add(here.id)
  const pending = (a: Aisle) => !visited.has(a.id)
  const next = zone.aisles.slice(index + 1).find(pending) ?? zone.aisles.find(pending)
  return { current: next?.id ?? here.id, visited: [...visited] }
}

export function tourNotes(zones: Zone[]) {
  return zones.flatMap((zone) =>
    zone.aisles.flatMap((aisle) =>
      Object.entries(aisle.notes ?? {})
        .filter(([, note]) => note.trim())
        .map(([spot, note]) => ({
          zone,
          aisle,
          spot: Number(spot),
          note,
          location: zone.code + aisle.n + '-' + spot,
        })),
    ),
  )
}
export const locations = (plan: Plan): Location[] =>
  plan.zones.flatMap((z) =>
    z.aisles.map((a) => ({ ...a, zone: z.id, code: z.code, label: z.code + a.n, kind: z.kind })),
  )
export function parseNumbers(input: string, max = 9999) {
  const values = new Set<number>()
  if (!input.trim()) return []
  for (const entry of input.split(',')) {
    const match = entry.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!match) throw new Error('Use numbers or ranges separated by commas, like 1, 3–6.')
    const lo = Number(match[1]),
      hi = Number(match[2] || match[1])
    if (lo < 1 || hi > max || lo > hi) throw new Error(`Choose ascending numbers between 1 and ${max}.`)
    for (let i = lo; i <= hi; i++) values.add(i)
  }
  return [...values].sort((a, b) => a - b)
}
export function targetLabel(a: Location, parts: number[]) {
  return a.label + (parts.length ? '-' + parts.join(', ' + a.label + '-') : '')
}
export function labels(targets: Targets, all: Location[]) {
  return all.filter((a) => targets[a.id]).map((a) => targetLabel(a, targets[a.id]))
}

export function assignees(input: string) {
  const seen = new Set<string>()
  const names: string[] = []
  for (const value of input.split(',')) {
    const name = value.trim().replace(/\s+/g, ' ')
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    names.push(name)
  }
  return names
}
export const ownerList = (input: string) => assignees(input).join(', ')
export function assignedTo(task: Task, name: string) {
  const names = assignees(task.owner)
  return names.length
    ? names.some(person => person.toLowerCase() === name.toLowerCase())
    : name === 'Unassigned'
}

// An entire aisle is one unit. Explicit spots each get their own unit instead.
export function aisleKeys(id: string, parts: number[]) {
  return parts.length ? parts.map(n => id + ':' + n) : [id]
}
export function taskKeys(targets: Targets) {
  return Object.entries(targets).flatMap(([id, parts]) => aisleKeys(id, parts))
}
export function miniTasks(task: Task, all: Location[]) {
  const checked = new Set(task.checked)
  return all.flatMap(a => {
    const parts = task.targets[a.id]
    if (!parts) return []
    return aisleKeys(a.id, parts).map((key, i) => {
      const spot = parts[i]
      return {
        key,
        label: spot ? a.label + '-' + spot : a.label,
        kind: spot ? (spot >= 100 ? 'Feature' : 'Section') : 'Entire aisle',
        done: checked.has(key),
      }
    })
  })
}
export function taskProgress(task: Task) {
  const total = Object.values(task.targets).reduce((n, parts) => n + (parts.length || 1), 0)
  const completed = task.checked.length
  return { total, completed, percent: total ? percentage(completed, total) : task.done ? 100 : 0 }
}
// Earlier plans only recorded whole-aisle checks, including for lists of spots.
export function upgradeTask(task: Task) {
  task.owner = ownerList(task.owner)
  task.checked = task.done
    ? taskKeys(task.targets)
    : task.checked.flatMap(key => task.targets[key] ? aisleKeys(key, task.targets[key]) : [key])
}
export function retarget(task: Task, targets: Targets): Task {
  const keys = taskKeys(targets)
  const previous = new Set(task.checked)
  const checked = keys.filter(key => previous.has(key))
  const done = keys.length
    ? checked.length === keys.length ? task.done || keyDate() : ''
    : Object.keys(task.targets).length ? '' : task.done
  return { ...task, targets, checked, done, started: !done && task.started }
}
export function summary(targets: Targets, all: Location[]) {
  const list = all.filter((a) => targets[a.id])
  if (!list.length) return 'Store-wide'
  if (list.length === 1) {
    const [a] = list,
      parts = targets[a.id]
    return (
      targetLabel(a, parts.slice(0, 2)) + (parts.length > 2 ? ' +' + (parts.length - 2) + ' more' : '')
    )
  }
  return (
    list
      .slice(0, 2)
      .map((a) => a.label)
      .join(', ') + (list.length > 2 ? ' +' + (list.length - 2) + ' more' : '')
  )
}
export function progress(plan: Plan, today = keyDate()) {
  const completed = plan.tasks.filter((t) => t.done)
  const dated = completed.filter((t) => t.due)
  const timely = dated.filter((t) => t.done <= t.due).length
  const latest = plan.tasks.reduce((value, t) => (t.due > value ? t.due : value), '')
  const used = new Set<string>(),
    pending = new Set<string>()
  for (const t of plan.tasks) {
    const checked = new Set(t.checked)
    for (const id of Object.keys(t.targets)) {
      used.add(id)
      if (!t.done && !aisleKeys(id, t.targets[id]).every(key => checked.has(key))) pending.add(id)
    }
  }
  const zones = plan.zones.map((z) => ({
    ...z,
    complete: z.aisles.filter((a) => used.has(a.id) && !pending.has(a.id)).length,
  }))
  const count = zones.reduce((n, z) => n + z.aisles.length, 0)
  return {
    completed: completed.length,
    total: plan.tasks.length,
    timely,
    dated: dated.length,
    latest,
    days: latest ? daysLeft(latest, today) : null,
    zones,
    count,
    complete: used.size - pending.size,
  }
}
export const status = (t: Task) =>
  t.done ? 'Completed' : t.started || t.checked.length ? 'In progress' : 'To do'
export function toggleDone(t: Task): Task {
  return {
    ...t,
    done: t.done ? '' : keyDate(),
    started: false,
    checked: t.done ? [] : taskKeys(t.targets),
  }
}
function toggleKeys(t: Task, keys: string[]): Task {
  const checked = new Set(t.checked)
  const remove = keys.every(key => checked.has(key))
  for (const key of keys) {
    if (remove) checked.delete(key)
    else checked.add(key)
  }
  const done = checked.size === taskProgress(t).total ? keyDate() : ''
  return { ...t, checked: [...checked], started: !done, done }
}
export function checkAisle(t: Task, id: string): Task {
  return t.targets[id] ? toggleKeys(t, aisleKeys(id, t.targets[id])) : t
}
export function checkMiniTask(t: Task, key: string): Task {
  return taskKeys(t.targets).includes(key) ? toggleKeys(t, [key]) : t
}
export const newTask = (targets: Targets = {}): Task => ({
  id: uid(),
  title: '',
  type: types[0],
  owner: '',
  priority: 'Medium',
  due: '',
  notes: '',
  targets,
  photos: [],
  started: false,
  done: '',
  checked: [],
})
export const defaultTourTask: TourDefaults = { priority: 'Medium', owner: '' }
export function taskFromNote(aisle: Aisle, spot: number, location: string, settings = defaultTourTask) {
  const notes = aisle.notes?.[spot] ?? ''
  const firstLine = notes.trim().split(/\r?\n/, 1)[0]
  return {
    ...newTask({ [aisle.id]: [spot] }),
    type: 'Tour follow-up',
    priority: settings.priority,
    owner: ownerList(settings.owner),
    title: firstLine.slice(0, 160).trim() || 'Follow up at ' + location,
    notes,
  }
}
export function existingFollowUp(tasks: Task[], aisle: Aisle, spot: number) {
  const note = aisle.notes?.[spot]?.trim()
  if (!note) return
  return tasks.find(t =>
    !t.done && t.targets[aisle.id]?.length === 1 && t.targets[aisle.id][0] === spot &&
    t.notes.trim() === note && Object.keys(t.targets).length === 1,
  )
}
export const newPlan = (name: string): Plan => ({ id: uid(), name, zones: [], tasks: [], sample: false })
export function samplePlan() {
  const plan = newPlan('Sample plan')
  plan.sample = true
  const counts = [8, 6, 6, 5, 3, 2],
    finished = [6, 3, 4, 2, 1, 0]
  plan.zones = ['Grocery', 'Consumables', 'Apparel', 'Home', 'Electronics', 'Receiving'].map(
    (name, i) => ({
      id: uid(),
      name,
      code: ['A', 'B', 'C', 'D', 'E', 'BR'][i],
      kind: i === 5 ? 'Backroom' : 'Basic',
      aisles: series(counts[i]).map((n) => ({
        id: uid(),
        n,
        sections: 8 + (n % 4),
        features: [100, 200],
      })),
    }),
  )
  const people = ['Jordan Lee', 'Alex Morgan', 'Taylor Kim', 'Casey Davis', 'Sam Rivera']
  const add = (
    title: string,
    type: string,
    owner: number,
    priority: Task['priority'],
    days: number,
    z: number,
    n: number,
    parts: number[] = [],
    done = '',
  ) => {
    const zone = plan.zones[z],
      a = zone.aisles[n - 1]
    const task = {
      ...newTask({ [a.id]: parts }),
      title,
      type,
      priority,
      owner: people[owner],
      due: shift(days),
      done,
      notes: `Complete the ${type.toLowerCase()} in ${zone.name} and confirm the area is ready for customers.`,
    }
    if (done) task.checked = taskKeys(task.targets)
    plan.tasks.push(task)
    return task
  }
  add('Replace aisle signage', 'Signage', 0, 'High', -1, 0, 7, [1, 2])
  add('Reset cereal modular', 'Modular reset', 1, 'High', 0, 0, 8).started = true
  add('Deep clean shelving', 'Cleaning', 2, 'Medium', 0, 1, 4)
  add('Update endcap displays', 'Fixtures', 3, 'Medium', 1, 2, 5, [100])
  add('Verify shelf labels', 'Pricing', 4, 'Low', 1, 3, 3)
  add('Install new peg hooks', 'Fixtures', 0, 'High', 2, 4, 2).started = true
  add('Restock seasonal display', 'Stocking', 2, 'Medium', 3, 3, 4, [200])
  add('Reorganize receiving bins', 'Stocking', 1, 'Low', 4, 5, 1)
  add('Check clearance signs', 'Signage', 3, 'Medium', 6, 2, 6)
  add('Inspect safety barriers', 'Safety', 4, 'High', 8, 5, 2)
  add('Align fixture heights', 'Fixtures', 1, 'Medium', 10, 1, 5)
  add('Final walkthrough', 'Inspection', 2, 'Low', 14, 4, 3)
  finished.forEach((count, z) =>
    series(count).forEach((n) => {
      const i = plan.tasks.length - 12
      const desc = [
        'Reset shelf layout',
        'Install overhead signs',
        'Clean base decks',
        'Adjust dividers',
        'Replenish display',
        'Replace price strips',
        'Check fixture stability',
        'Verify layout',
      ]
      add(
        desc[i % 8],
        types[i % 8],
        i % 5,
        priorities[i % 3],
        -8 + (i % 6),
        z,
        n,
        [],
        shift(-8 + (i % 6) + (i % 10 === 0 ? 1 : 0)),
      )
    }),
  )
  return plan
}
