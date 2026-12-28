import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assignedTo, assignees, checkMiniTask, existingFollowUp, locations, miniTasks, newTask, ownerList,
  progress, retarget, samplePlan, setNote, status, taskFromNote, taskProgress, toggleDone, upgradeTask,
} from '../src/model.ts'
import { importPlans } from '../src/storage.ts'

function mixed() {
  const plan = samplePlan()
  const all = locations(plan)
  const a = all[0], b = all.at(-1)
  const task = { ...newTask({ [a.id]: [1, 2, 200], [b.id]: [] }), title: 'Inspect' }
  plan.tasks = [task]
  return { plan, task, a, b, all }
}

const read = (plan, format) => importPlans(new File([
  JSON.stringify({ format, current:plan.id, plans:[plan], images:{} }),
], 'fixture.json'))

test('whole aisles, sections and features each count once, including specialty zones', () => {
  const { plan, task, all } = mixed()
  const items = miniTasks(task, all)
  assert.deepEqual(items.map(i => i.label), ['A1-1', 'A1-2', 'A1-200', 'BR2'])
  for (const [index, item] of items.entries()) {
    plan.tasks[0] = checkMiniTask(plan.tasks[0], item.key)
    assert.equal(taskProgress(plan.tasks[0]).percent, 25 * (index + 1))
    assert.equal(progress(plan).complete, [0, 0, 1, 2][index])
    assert.equal(progress(plan).completed, index === 3 ? 1 : 0)
  }
  const reopened = checkMiniTask(plan.tasks[0], items[1].key)
  assert.equal(status(reopened), 'In progress')
  assert.equal(taskProgress(reopened).percent, 75)
  assert.equal(reopened.done, '')
  assert.equal(miniTasks(reopened, all).filter(i => !i.done)[0].label, 'A1-2')
  assert.equal(checkMiniTask(reopened, 'unknown'), reopened)
  assert.equal(taskProgress(toggleDone(reopened)).percent, 100)
  assert.deepEqual(toggleDone(toggleDone(reopened)).checked, [])
})

test('changing locations preserves only matching completed work and reopens new items', () => {
  const { task, a, b } = mixed()
  const done = toggleDone(task)
  const edited = retarget(done, { [a.id]: [2, 3, 200], [b.id]: [] })
  assert.deepEqual(taskProgress(edited), { total: 4, completed: 3, percent: 75 })
  assert.equal(edited.done, '')
  assert.ok(retarget(edited, { [a.id]: [2, 200] }).done)
  assert.equal(taskProgress(retarget(edited, { [a.id]: [] })).percent, 0)
  assert.equal(taskProgress(retarget(done, {})).percent, 0)
  const single = toggleDone(newTask())
  assert.equal(retarget(single, {}).done, single.done)
})

test('comma assignments deduplicate by name and filter independently', () => {
  const owner = '  Lee Park ,Kim  Jones , ,lee park, '
  assert.deepEqual(assignees(owner), ['Lee Park', 'Kim Jones'])
  assert.equal(ownerList(owner), 'Lee Park, Kim Jones')
  assert.ok(assignedTo({ owner }, 'LEE PARK'))
  assert.ok(assignedTo({ owner }, 'Kim Jones'))
  assert.ok(!assignedTo({ owner }, 'Kim'))
  assert.ok(assignedTo({ owner: '  ,  ' }, 'Unassigned'))
})

test('tour tasks retain the note, selected feature and defaults, with no duplicate open follow-up', () => {
  const { a } = mixed()
  const aisle = setNote(a, 200, 'Replace label\nCheck size')
  const task = taskFromNote(aisle, 200, 'A1-200')
  assert.equal(task.priority, 'Medium')
  assert.equal(task.owner, '')
  assert.equal(task.notes, aisle.notes[200])
  assert.equal(task.title, 'Replace label')
  assert.deepEqual(task.targets, { [a.id]: [200] })
  assert.equal(existingFollowUp([task], aisle, 200), task)
  assert.equal(existingFollowUp([task], setNote(aisle, 200, 'Another issue'), 200), undefined)
  assert.equal(existingFollowUp([toggleDone(task)], aisle, 200), undefined)
  const custom = taskFromNote(aisle, 200, 'A1-200', { priority:'High', owner:'Lee, Max, lee' })
  assert.equal(custom.owner, 'Lee, Max')
  assert.equal(custom.priority, 'High')
})

test('previous aisle checks expand once and new backup restores partial checks and settings', async () => {
  const { plan, task, a } = mixed()
  task.checked = [a.id]
  const legacy = (await read(plan, 3)).plans[0].tasks[0]
  assert.equal(taskProgress(legacy).percent, 75)
  upgradeTask(legacy)
  assert.equal(taskProgress(legacy).percent, 75)
  plan.tasks = [checkMiniTask(legacy, legacy.checked[0])]
  plan.tourDefaults = { owner: 'Jess, Avery', priority:'Low' }
  const restored = (await read(plan, 4)).plans[0]
  assert.deepEqual(restored.tourDefaults, plan.tourDefaults)
  assert.deepEqual(restored.tasks, plan.tasks)
  assert.equal(taskProgress(restored.tasks[0]).percent, 50)
  plan.tasks[0].checked.push(a.id + ':500')
  await assert.rejects(read(plan, 4))
})
