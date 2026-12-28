import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advanceTour, bookmark, keepTour, progress, samplePlan, setNote, tourNotes, tourProgress, uid,
} from '../src/model.ts'
import { mergeNotes, notesCsv, parseNotesCsv } from '../src/notes-csv.ts'
import { importPlans } from '../src/storage.ts'

function fixture() {
  const p = samplePlan()
  p.tasks = []
  p.zones = [
    {
      ...p.zones[0],
      aisles: [1, 3, 4].map((n) => ({ id: uid(), n, sections: 3, features: [200, 500] })),
    },
  ]
  return p
}
const read = (data) => importPlans(new File([JSON.stringify(data)], 'transfer.json'))

test('pausing preserves the exact stop without credit for an unfinished aisle', async () => {
  const p = fixture(), z = p.zones[0]
  const [one, three, four] = z.aisles
  z.tour = bookmark(z, one, 2)
  assert.equal(tourProgress([z]).percent, 0)
  assert.equal(tourProgress([z]).latest, z)
  z.tour = advanceTour(z, 0)
  z.tour = bookmark(z, three, 200)
  z.aisles[1] = setNote(three, 200, 'Finish tomorrow')
  const data = await read({ format: 3, current: p.id, plans: [p], images: {} })
  const restored = data.plans[0].zones[0]
  assert.deepEqual(restored.tour, z.tour)
  assert.equal(restored.aisles[1].notes[200], 'Finish tomorrow')
  assert.equal(tourProgress([restored]).percent, 33)
  restored.tour = advanceTour(restored, 1)
  assert.equal(restored.tour.current, four.id)
  assert.equal(restored.tour.spot, undefined)
  assert.equal(tourProgress([restored]).percent, 67)
  restored.tour = advanceTour(restored, 2)
  assert.deepEqual(tourProgress([restored]), { total: 3, visited: 3, percent: 100, latest: undefined })
})

test('the latest unfinished zone is independent of the overall aisle percentage', () => {
  const a = fixture().zones[0], b = fixture().zones[0]
  b.aisles = b.aisles.slice(0, 1)
  assert.deepEqual(tourProgress([]), { total: 0, visited: 0, percent: 0, latest: undefined })
  a.tour = advanceTour(a, 0) // existing tour from an older release
  b.tour = bookmark(b, b.aisles[0])
  assert.deepEqual(tourProgress([a, b]), { total: 4, visited: 1, percent: 25, latest: b })
  b.tour = advanceTour(b, 0)
  assert.deepEqual(tourProgress([a, b]), { total: 4, visited: 2, percent: 50, latest: a })
})

test('bookmarks follow renumbering and clear only an invalid section or feature', async () => {
  const p = fixture(), z = p.zones[0], [one, three] = z.aisles
  z.tour = bookmark(z, one, 500)
  assert.deepEqual(keepTour(z, [{ ...one, n: 7 }, three]), z.tour)
  assert.equal(keepTour(z, [{ ...one, features: [200] }, three]).spot, undefined)
  assert.equal(keepTour(z, [three]).current, three.id)
  assert.equal(keepTour(z, [three]).spot, undefined)
  for (const patch of [{ spot: 100 }, { spot: 4 }, { updatedAt: 'bad' }]) {
    z.tour = { ...bookmark(z, one, 200), ...patch }
    await assert.rejects(read({ format: 3, current: p.id, plans: [p], images: {} }))
  }
})

test('jumping over an aisle still brings the guide back to unvisited locations', () => {
  const p = fixture(),
    z = p.zones[0],
    [one, three, four] = z.aisles
  z.tour = advanceTour(z, 0)
  assert.deepEqual(z.tour, { current: three.id, visited: [one.id] })
  z.tour = advanceTour(z, 2)
  assert.deepEqual(z.tour, { current: three.id, visited: [one.id, four.id] })
  z.tour = advanceTour(z, 1)
  assert.equal(new Set(z.tour.visited).size, 3)
  assert.equal(progress(p).complete, 0)
  assert.equal(keepTour(z, [one, three, four, { id: 'new' }]).current, 'new')
  assert.deepEqual(keepTour(z, [one, four]), { current: one.id, visited: [one.id, four.id] })
  assert.equal(keepTour(z, []), undefined)
})

test('notes stay with the aisle through renumbering and can be cleared individually', () => {
  const z = fixture().zones[0]
  const original = z.aisles[0]
  z.aisles[0] = setNote(setNote(original, 1, 'Walk'), 200, 'Feature')
  assert.equal(original.notes, undefined)
  z.aisles[0].n = 8
  z.aisles[0] = setNote(z.aisles[0], 1, '')
  assert.deepEqual(
    tourNotes([z]).map((n) => [n.location, n.note]),
    [['A8-200', 'Feature']],
  )
})

test('notes sheet handles quotes, line breaks, spreadsheet formulas and apostrophes', () => {
  const p = fixture()
  const notes = {
    1: 'Milk, "dairy"\nnew shelf',
    2: '=1+2',
    3: "'=literal",
    200: ' @check',
    500: 'Étiquette',
  }
  p.zones[0].aisles[0].notes = notes
  const csv = notesCsv(p)
  assert.ok(csv.includes('"\'=1+2"'))
  const empty = fixture()
  const changes = parseNotesCsv(empty, csv)
  assert.deepEqual(mergeNotes(empty, changes, false).zones[0].aisles[0].notes, notes)
  const sheet = notesCsv(empty, true)
  assert.ok(sheet.includes('A1-200,'))
  assert.ok(!sheet.includes('A1-100,'))
  assert.throws(() => parseNotesCsv(p, csv), /No new/)
})

test('CSV preview protects existing notes and rejects invalid or duplicate locations', () => {
  const p = fixture()
  p.zones[0].aisles[0].notes = { 1: 'Existing' }
  const csv = 'Location,Note\n'
  const changes = parseNotesCsv(p, csv + 'A1-1,Updated\nA1-2,\na1-200,New')
  assert.equal(changes.filter((c) => c.conflict).length, 1)
  assert.deepEqual(mergeNotes(p, changes, false).zones[0].aisles[0].notes, { 1: 'Existing', 200: 'New' })
  assert.deepEqual(mergeNotes(p, changes, true).zones[0].aisles[0].notes, { 1: 'Updated', 200: 'New' })
  assert.deepEqual(p.zones[0].aisles[0].notes, { 1: 'Existing' })
  for (const invalid of ['A1-100,No', 'A1-4,Missing', 'A1-2,One\nA1-2,Two', 'A3-1,"Open', 'A1-1,a,b'])
    assert.throws(() => parseNotesCsv(p, csv + invalid))
})

test('all-plan import keeps active plan, notes and position but creates new independent plans', async () => {
  const p = fixture(),
    q = fixture(),
    z = q.zones[0]
  z.aisles[0].notes = { 500: 'Check here' }
  z.tour = advanceTour(z, 0)
  const result = await read({ format: 3, plans: [p, q], current: q.id, images: {} })
  assert.equal(result.plans.length, 2)
  assert.equal(result.current, result.plans[1].id)
  assert.notEqual(result.current, q.id)
  assert.deepEqual(result.plans[1].zones[0], z)
})

test('invalid notes and tour references invalidate the whole backup', async () => {
  for (const patch of [
    { tour: { current: 'unknown', visited: [] } },
    { notes: { 100: 'Missing feature' } },
    { notes: { 1: 42 } },
  ]) {
    const p = fixture(),
      z = p.zones[0]
    if (patch.notes) z.aisles[0].notes = patch.notes
    else z.tour = patch.tour
    await assert.rejects(read({ format: 3, plans: [fixture(), p], current: p.id, images: {} }))
  }
})

test('prior backups with feature counts or explicit numbers remain importable', async () => {
  for (const format of [1, 2]) {
    const plan = fixture()
    if (format === 1) for (const a of plan.zones[0].aisles) a.features = 2
    const { plans } = await read({ format, plan, images: {} })
    assert.deepEqual(plans[0].zones[0].aisles[0].features, format === 1 ? [100, 200] : [200, 500])
  }
})
