import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkAisle,
  daysLeft,
  keyDate,
  labels,
  locations,
  newPlan,
  newTask,
  parseNumbers,
  percentage,
  progress,
  samplePlan,
  shift,
  slots,
  status,
  toggleDone,
} from '../src/model.ts'

test('range entry de-duplicates numbers and rejects ambiguous or invalid ranges', () => {
  assert.deepEqual(parseNumbers('5,2-4, 1–3, 7'), [1, 2, 3, 4, 5, 7])
  for (const input of ['0', '4-1', 'A1', '1.5', '1,', '10000', '1--2'])
    assert.throws(() => parseNumbers(input))
})
test('feature codes are multiples of 100, distinct from numbered sections', () => {
  assert.deepEqual(slots({ sections: 3, features: 3 }), [1, 2, 3, 100, 200, 300])
  const all = locations(samplePlan())
  assert.deepEqual(labels({ [all[0].id]: [1, 100], [all.at(-1).id]: [] }, all), ['A1-1, A1-100', 'BR2'])
})
test('task closure, partial checklist, and reopening affect coverage independently', () => {
  const p = samplePlan()
  const [a, b] = locations(p)
  const cross = newTask({ [a.id]: [], [b.id]: [100] })
  const extra = newTask({ [a.id]: [1] })
  p.tasks = [cross, extra, newTask()]
  p.tasks[0] = checkAisle(cross, a.id)
  assert.equal(status(p.tasks[0]), 'In progress')
  assert.equal(progress(p).complete, 0)
  p.tasks[1] = toggleDone(extra)
  assert.equal(progress(p).complete, 1)
  p.tasks[0] = checkAisle(p.tasks[0], b.id)
  assert.equal(progress(p).complete, 2)
  assert.equal(progress(p).completed, 2)
  assert.equal(progress(p).count, 30)
  p.tasks[0] = toggleDone(p.tasks[0])
  assert.equal(progress(p).complete, 0)
  assert.equal(status(p.tasks[0]), 'To do')
})
test('on-time denominator excludes undated and open work, deadline uses latest due date', () => {
  const plan = newPlan('QA')
  assert.equal(progress(plan).days, null)
  plan.tasks = [
    { ...newTask(), due: '2026-05-01', done: '2026-05-01' },
    { ...newTask(), due: '2026-05-02', done: '2026-05-03' },
    { ...newTask(), due: '2026-05-06' },
    toggleDone(newTask()),
  ]
  const stats = progress(plan, '2026-05-03')
  assert.deepEqual(
    [stats.completed, stats.total, stats.timely, stats.dated, stats.days],
    [3, 4, 1, 2, 3],
  )
  assert.equal(progress(plan, '2026-05-08').days, -2)
  assert.equal(percentage(0, 0), 0)
  assert.equal(percentage(999, 1000), 99)
})
test('local dates handle DST and year boundaries without drifting', () => {
  assert.equal(daysLeft('2026-03-09', '2026-03-07'), 2)
  assert.equal(shift(-1, '2027-01-01'), '2026-12-31')
  assert.equal(keyDate(new Date(2026, 10, 1, 23, 55)), '2026-11-01')
})
