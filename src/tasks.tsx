import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Flag,
  ImagePlus,
  MapPin,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import {
  assignedTo,
  assignees,
  checkMiniTask,
  dateLabel,
  labels,
  miniTasks,
  newTask,
  ownerList,
  plural,
  priorities,
  retarget,
  shift,
  status,
  summary,
  taskProgress,
  toggleDone,
  types,
  uid,
  type Task,
} from './model'
import { Actions, Alert, AssigneeField, Confirm, Empty, Modal, Photo, Picker, SearchBox, usePlan } from './ui'
import { convertPhoto, type Images } from './storage'

const unique = (items: string[]) =>
  [...new Set(items)].filter(Boolean).sort((a, b) => a.localeCompare(b))
function Avatar({ name, others = 0, title }: { name: string; others?: number; title?: string }) {
  const words = name.trim().split(/\s+/)
  const initials = name ? (words[0][0] + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase() : '–'
  const index = Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0)
  return (
    <span className="person" title={title || name || 'Unassigned'}>
      <span className={'avatar tone' + (index % 6)}>{initials}</span>
      {others > 0 && <b className="others" aria-label={others + ' more people'}>+{others}</b>}
      <span>{title || name || 'Unassigned'}</span>
    </span>
  )
}
function People({ owner, expanded = false }: { owner: string; expanded?: boolean }) {
  const names = assignees(owner)
  if (names.length < 2) return <Avatar name={names[0] ?? ''} />
  if (!expanded) return <Avatar name={names[0]} others={names.length - 1} title={names.join(', ')} />
  return (
    <div className="wrap sharedPeople">
      {names.map(name => <Avatar key={name} name={name} />)}
    </div>
  )
}

function ProgressLine({ task }: { task: Task }) {
  const { total, completed, percent } = taskProgress(task)
  if (total < 2) return null
  return (
    <small className="miniProgress">
      <span className="bar"><span style={{ width: percent + '%' }} /></span>
      <b>{percent}%</b> · {completed}/{total} mini tasks
    </small>
  )
}
function Priority({ task: t }: { task: Task }) {
  return (
    <span className={'priority ' + t.priority}>
      <Flag size={12} fill="currentColor" />
      {t.priority}
    </span>
  )
}
function Due({ task: t }: { task: Task }) {
  const { today } = usePlan()
  const overdue = !t.done && t.due && t.due < today
  return (
    <span title={dateLabel(t.due, true)} className={'due ' + (overdue ? 'late' : '')}>
      <CalendarDays />
      {t.due === today
        ? 'Today'
        : t.due === shift(1, today)
          ? 'Tomorrow'
          : t.due === shift(-1, today)
            ? 'Yesterday'
            : dateLabel(t.due)}
    </span>
  )
}
export function TaskEditor({ original, close }: { original: Task; close: () => void }) {
  const { all, plan, save, busy } = usePlan()
  const [draft, setDraft] = useState(original),
    [choosing, choose] = useState(false)
  const [custom, setCustom] = useState(false)
  const availableTypes = unique([...types, original.type, ...plan.tasks.map((t) => t.type)])
  const [images, setImages] = useState<Images>({}),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('')
  const patch = (part: Partial<Task>) => setDraft((prev) => ({ ...prev, ...part }))
  const assigned = labels(draft.targets, all)
  const { total } = taskProgress(draft)
  const editing = plan.tasks.some((t) => t.id === draft.id)
  const [discard, setDiscard] = useState(false)
  const cancel = () => (draft === original ? close() : setDiscard(true))
  async function addPhotos(files: File[]) {
    setError('')
    setLoading(true)
    try {
      for (const file of files) {
        const blob = await convertPhoto(file),
          id = uid()
        setImages((prev) => ({ ...prev, [id]: blob }))
        setDraft((prev) => ({ ...prev, photos: [...prev.photos, id] }))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  async function submit() {
    if (!draft.title.trim() || !draft.type.trim()) {
      setError('Enter a title and task type.')
      return
    }
    const task = retarget({
      ...draft, targets: original.targets,
      owner: ownerList(draft.owner),
      type: draft.type.trim(),
      title: draft.title.trim(),
    }, draft.targets)
    const tasks = editing ? plan.tasks.map((t) => (t.id === draft.id ? task : t)) : [task, ...plan.tasks]
    if (await save({ ...plan, tasks }, editing ? 'Task updated' : 'Task created', images)) close()
  }
  return (
    <Modal title={editing ? 'Edit task' : 'New task'} close={cancel} wide>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="stack pad">
          <label>
            Task title
            <input
              autoFocus
              required
              maxLength={160}
              placeholder="What needs to be done?"
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
          <div className="pair">
            <label>
              Task type
              <select
                value={custom ? '' : draft.type}
                onChange={(e) => {
                  setCustom(!e.target.value)
                  patch({ type: e.target.value })
                }}
              >
                {availableTypes.map((n) => (
                  <option key={n}>{n}</option>
                ))}
                <option value="">+ Custom type</option>
              </select>
            </label>
            <label>
              Priority
              <select
                value={draft.priority}
                onChange={(e) => patch({ priority: e.target.value as Task['priority'] })}
              >
                {priorities.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          {custom && (
            <label>
              Custom type
              <input
                required
                maxLength={50}
                autoFocus
                value={draft.type}
                onChange={(e) => patch({ type: e.target.value })}
                placeholder="Type name"
              />
            </label>
          )}
          <div className="pair">
            <AssigneeField value={draft.owner} change={owner => patch({ owner })} />
            <label>
              Due date
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={draft.due}
                onChange={(e) => patch({ due: e.target.value })}
              />
            </label>
          </div>
          <div className="field">
            Aisle locations
            <button className="target" type="button" onClick={() => choose(true)}>
              <MapPin />
              <span>
                {assigned.length
                  ? assigned.slice(0, 3).join(' · ') +
                    (assigned.length > 3 ? ' +' + (assigned.length - 3) + ' more' : '')
                  : 'Store-wide'}
              </span>
              <b>{assigned.length ? 'Change' : 'Choose locations'}</b>
              <ChevronRight />
            </button>
            {total > 1 && <small>{total} mini tasks · Each selected location counts equally.</small>}
            {original.done && JSON.stringify(original.targets) !== JSON.stringify(draft.targets) && (
              <small>Adding or changing locations may reopen this task.</small>
            )}
          </div>
          <label>
            Details
            <textarea
              rows={3}
              maxLength={12000}
              placeholder="Add instructions or notes…"
              value={draft.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
          <div className="wrap">
            {draft.photos.map((id) => (
              <div key={id} className="thumb">
                <Photo id={id} blob={images[id]} />
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => patch({ photos: draft.photos.filter((x) => x !== id) })}
                >
                  <X />
                </button>
              </div>
            ))}
            <label className="btn attach">
              <ImagePlus />
              {loading ? 'Processing…' : 'Add photos'}
              <input
                disabled={loading}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void addPhotos(Array.from(e.target.files || []))
                  e.target.value = ''
                }}
              />
            </label>
            <small>Saved only in this browser</small>
          </div>
          <Alert msg={error} />
        </div>
        <Actions close={cancel}>
          <button disabled={loading || busy} className="btn primary">
            {editing ? 'Save changes' : 'Create task'}
          </button>
        </Actions>
      </form>
      {choosing && (
        <Picker
          value={draft.targets}
          close={() => choose(false)}
          apply={(targets) => {
            patch({ targets })
            choose(false)
          }}
        />
      )}
      {discard && (
        <Modal title="Discard unsaved changes?" close={() => setDiscard(false)}>
          <div className="actions">
            <button className="btn" onClick={() => setDiscard(false)}>
              Keep editing
            </button>
            <button className="btn red" onClick={close}>
              Discard
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  )
}
function MiniChecklist({ task }: { task: Task }) {
  const { all, busy, update } = usePlan()
  const [query, search] = useState('')
  const [remaining, setRemaining] = useState(false)
  const { total, completed, percent } = taskProgress(task)
  const items = miniTasks(task, all)
  const shown = items.filter(item =>
    (!remaining || !item.done) && item.label.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <section className="stack compact miniList">
      <div className="between">
        <h3>{total > 1 ? 'Mini tasks' : 'Aisle location'}</h3>
        <small aria-live="polite">{completed} of {total} complete · <strong>{percent}%</strong></small>
      </div>
      <span className="bar" role="progressbar" aria-label="Task completion" aria-valuenow={percent}>
        <span style={{ width: percent + '%' }} />
      </span>
      {total > 6 && (
        <div className="wrap miniTools">
          <SearchBox value={query} set={search} placeholder="Find a location" />
          <button className="chip" aria-pressed={remaining} onClick={() => setRemaining(!remaining)}>
            Remaining ({total - completed})
          </button>
        </div>
      )}
      <div className="pickerList">
        {shown.map(item => (
          <label className="inline checkRow" key={item.key}>
            <input
              type="checkbox"
              aria-label={item.label}
              checked={item.done}
              disabled={busy}
              onChange={() => {
                const next = checkMiniTask(task, item.key)
                void update(next, next.done ? 'Task completed' : '')
              }}
            />
            <b>{item.label}</b>
            <small className="push">{item.kind}</small>
          </label>
        ))}
        {!shown.length && <p className="pad muted">{remaining && completed === total ? 'All locations complete' : 'No matching locations'}</p>}
      </div>
    </section>
  )
}

export function TaskDetail({ task: t, close }: { task: Task; close: () => void }) {
  const { plan, save, update, edit, print, busy } = usePlan()
  const [remove, ask] = useState(false),
    [photo, show] = useState('')
  const { total } = taskProgress(t)
  return (
    <Modal title="Task details" close={close} wide>
      <div className="stack pad">
        <div className="wrap">
          <Priority task={t} />
          <span className="muted">{t.type}</span>
          <strong className="push">{status(t)}</strong>
        </div>
        <h2>{t.title}</h2>
        <div className="between detailMeta">
          <People owner={t.owner} expanded />
          <span className="inline muted">
            <CalendarDays />
            {t.due ? 'Due ' + dateLabel(t.due, true) : 'No due date'}
          </span>
        </div>
        {t.done && (
          <div className="success">
            <CheckCircle2 />
            Completed {dateLabel(t.done, true)}
            {t.due && (t.done <= t.due ? ' · On time' : ' · Late')}
          </div>
        )}
        {t.notes && <p className="notes">{t.notes}</p>}
        {t.photos.length > 0 && (
          <div className="wrap">
            {t.photos.map((id) => (
              <button className="thumb" key={id} onClick={() => show(id)}>
                <Photo id={id} />
              </button>
            ))}
          </div>
        )}
        {total ? (
          <MiniChecklist task={t} />
        ) : (
          <div className="inline muted">
            <MapPin />
            Store-wide
          </div>
        )}
        <div className="wrap">
          <button className="btn small" onClick={() => edit(t)}>
            <Pencil />
            Edit
          </button>
          <button className="btn small" onClick={() => print([t.id])}>
            <Printer />
            Print
          </button>
          <button className="icon danger push" aria-label="Delete task" onClick={() => ask(true)}>
            <Trash2 />
          </button>
        </div>
      </div>
      <div className="actions">
        {!t.done && !t.checked.length && (
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              update({ ...t, started: !t.started }, t.started ? 'Moved to To do' : 'Task started')
            }
          >
            {t.started ? <RotateCcw /> : <Play />}
            {t.started ? 'Reset status' : 'Start task'}
          </button>
        )}
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            if (await update(toggleDone(t), t.done ? 'Task reopened' : 'Task completed')) close()
          }}
        >
          {t.done ? (
            <>
              <RotateCcw />
              Reopen task
            </>
          ) : (
            <>
              <Check />
              {total > 1 ? 'Complete all' : 'Mark complete'}
            </>
          )}
        </button>
      </div>
      {remove && (
        <Confirm
          title="Delete task?"
          close={() => ask(false)}
          ok={async () => {
            if (await save({ ...plan, tasks: plan.tasks.filter((x) => x.id !== t.id) }, 'Task deleted'))
              close()
          }}
        >
          The task “{t.title}” and its attached photos will be removed from this plan.
        </Confirm>
      )}
      {photo && (
        <Modal title="Photo" close={() => show('')} wide>
          <div className="fullPhoto">
            <Photo id={photo} />
          </div>
        </Modal>
      )}
    </Modal>
  )
}
function TaskList({
  tasks,
  short = false,
  selected,
  toggle,
}: {
  tasks: Task[]
  short?: boolean
  selected?: string[]
  toggle?: (id: string) => void
}) {
  const { all, view, update, busy } = usePlan()
  return (
    <div className={'table ' + (short ? 'short' : '')}>
      <div className="taskRow tableHead">
        <span>Task</span>
        <span>Assigned to</span>
        <span>Priority</span>
        <span>Due date</span>
        {!short && <span>Status</span>}
      </div>
      {tasks.map((t) => (
        <div
          key={t.id}
          className={'taskRow ' + (t.done ? 'done' : '') + (selected?.includes(t.id) ? ' selected' : '')}
        >
          <input
            type="checkbox"
            aria-label={(selected ? 'Select ' : t.done ? 'Reopen ' : 'Complete ') + t.title}
            checked={selected ? selected.includes(t.id) : !!t.done}
            disabled={busy}
            onChange={() =>
              toggle ? toggle(t.id) : update(toggleDone(t), t.done ? 'Task reopened' : 'Task completed')
            }
          />
          <button className="rowButton" onClick={() => (toggle ? toggle(t.id) : view(t))}>
            <span className="taskName">
              <strong>
                {t.title}
                {!!t.photos.length && <Paperclip />}
              </strong>
              <small>
                <MapPin />
                {summary(t.targets, all)}
                <span className="dot" /> {t.type}
              </small>
              <ProgressLine task={t} />
            </span>
            <People owner={t.owner} />
            <Priority task={t} />
            <Due task={t} />
            {!short && (
              <span
                className={'status ' + (t.done ? 'green' : status(t) === 'In progress' ? 'blue' : '')}
              >
                {status(t)}
              </span>
            )}
          </button>
        </div>
      ))}
    </div>
  )
}
const byDue = (a: Task, b: Task) =>
  (a.due || 'z').localeCompare(b.due || 'z') ||
  priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
export function Queue() {
  const { plan, today, navigate, edit } = usePlan()
  const [tab, setTab] = useState(0)
  const open = plan.tasks.filter((t) => !t.done).sort(byDue)
  const groups = [open, open.filter((t) => t.due === today), open.filter((t) => t.due && t.due < today)]
  return (
    <section className="card queue">
      <div className="cardHead">
        <h2>Task queue</h2>
        <button className="link" onClick={() => navigate('Tasks', ['Open', 'Today', 'Overdue'][tab])}>
          View all <ArrowRight />
        </button>
      </div>
      <div className="tabs">
        {['All open', 'Due today', 'Overdue'].map((label, i) => (
          <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {label} <span>{groups[i].length}</span>
          </button>
        ))}
      </div>
      {groups[tab].length ? (
        <TaskList tasks={groups[tab].slice(0, 5)} short />
      ) : (
        <Empty
          title={
            tab === 2
              ? 'No overdue tasks'
              : tab === 1
                ? 'Nothing due today'
                : plan.tasks.length
                  ? 'All tasks complete'
                  : 'No tasks yet'
          }
        >
          <button className="link" onClick={() => edit()}>
            <Plus />
            New task
          </button>
        </Empty>
      )}
    </section>
  )
}
function PrintedLocations({ task }: { task: Task }) {
  const { all } = usePlan()
  const items = miniTasks(task, all)
  const { completed, total, percent } = taskProgress(task)
  if (total < 2) return <p><b>Location</b> {items[0]?.label ?? 'Store-wide'}</p>
  return (
    <>
      <p><b>Mini tasks</b> · {completed} of {total} complete · {percent}%</p>
      <div className="printedLocations">
        {items.map(item => (
          <span key={item.key}><i>{item.done && <Check />}</i>{item.label}</span>
        ))}
      </div>
    </>
  )
}

function signatureLabels(task: Task) {
  const names = assignees(task.owner)
  const associates = names.length > 1
    ? names.map(name => 'Associate sign-off · ' + name)
    : ['Associate sign-off']
  return [...associates, 'Manager verification']
}

function Sheet({ tasks, close }: { tasks: Task[]; close: () => void }) {
  const { plan, today } = usePlan()
  const [photos, include] = useState(false)
  return (
    <div className="preview">
      <div className="between noPrint wrap">
        <button className="btn" onClick={close}>
          Back to selection
        </button>
        <label className="inline">
          <input type="checkbox" checked={photos} onChange={(e) => include(e.target.checked)} />
          Include photos
        </label>
        <button className="btn primary" disabled={!tasks.length} onClick={() => window.print()}>
          <Printer />
          Print / Save PDF
        </button>
      </div>
      <div className="sheet">
        <div className="between">
          <h2>{plan.name} · Refresh sign-off</h2>
          <b>{dateLabel(today, true)}</b>
        </div>
        {tasks.map((t) => (
          <article key={t.id}>
            <div className="between">
              <h3>{t.title}</h3>
              <strong>{t.priority} priority</strong>
            </div>
            <p>
              {t.type} · Assigned to <b>{t.owner || '________________'}</b> ·{' '}
              {t.due ? 'Due ' + dateLabel(t.due, true) : 'No due date'}
            </p>
            <PrintedLocations task={t} />
            {t.notes && <p className="notes">{t.notes}</p>}
            {photos && (
              <div className="wrap">
                {t.photos.map((id) => (
                  <Photo id={id} key={id} />
                ))}
              </div>
            )}
            <div className="signatures">
              {signatureLabels(t).map((label) => (
                <div key={label}>
                  <b>
                    <i />
                    {label}
                  </b>
                  <div>
                    Signature <span /> Date <span />
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
export function Tasks({
  initial = '',
  ids,
  printing = false,
}: {
  initial?: string
  ids?: string[]
  printing?: boolean
}) {
  const { plan, all, edit, today, print, navigate } = usePlan()
  const [query, search] = useState(''),
    [filters, set] = useState<Record<string, string>>(
      initial ? (/\d/.test(initial) ? { Location: initial } : { Status: initial }) : {},
    )
  const [sort, sortBy] = useState('Due date'),
    [selected, select] = useState<string[]>(ids || []),
    [preview, show] = useState(!!ids?.length)
  const options: Record<string, string[]> = {
    Status: ['Open', 'To do', 'In progress', 'Completed', 'Today', 'Overdue'],
    Type: unique(plan.tasks.map((t) => t.type)),
    Priority: [...priorities],
    'Assigned to': unique(assignees(plan.tasks.map(t => t.owner || 'Unassigned').join(','))),
    Location: ['Store-wide', ...plan.zones.map((z) => 'Zone ' + z.code), ...all.map((a) => a.label)],
  }
  const filtered = plan.tasks
    .filter((t) => {
      const f = filters,
        loc = f.Location
      if (
        f.Status &&
        !(
          {
            Open: !t.done,
            Today: !t.done && t.due === today,
            Overdue: !t.done && t.due && t.due < today,
            [status(t)]: true,
          } as Record<string, unknown>
        )[f.Status]
      )
        return false
      if (
        (f.Type && t.type !== f.Type) ||
        (f.Priority && t.priority !== f.Priority) ||
        (f['Assigned to'] && !assignedTo(t, f['Assigned to']))
      )
        return false
      if (
        loc &&
        (loc === 'Store-wide'
          ? Object.keys(t.targets).length
          : !all.some((a) => (a.label === loc || 'Zone ' + a.code === loc) && t.targets[a.id]))
      )
        return false
      return (
        !query ||
        [t.title, t.notes, t.type, t.owner, t.priority, ...labels(t.targets, all)]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase().trim())
      )
    })
    .sort((a, b) => {
      switch (sort) {
        case 'Priority':
          return priorities.indexOf(a.priority) - priorities.indexOf(b.priority) || byDue(a, b)
        case 'Assigned to':
          return a.owner.localeCompare(b.owner) || byDue(a, b)
        case 'Location':
          return summary(a.targets, all).localeCompare(summary(b.targets, all), 'en', { numeric: true })
        case 'Type':
          return a.type.localeCompare(b.type) || byDue(a, b)
        default:
          return Number(!!a.done) - Number(!!b.done) || byDue(a, b)
      }
    })
  const selectedTasks = plan.tasks
    .filter((t) => selected.includes(t.id))
    .sort((a, b) => a.owner.localeCompare(b.owner) || byDue(a, b))
  if (preview) return <Sheet tasks={selectedTasks} close={() => show(false)} />
  return (
    <>
      <div className="pageHead" data-hold-update={selected.length ? '' : undefined}>
        <div>
          <h1>{printing ? 'Printouts' : 'Tasks'}</h1>
          <p>
            {printing
              ? 'Select tasks for associate sign-off and manager verification.'
              : plural(plan.tasks.filter((t) => !t.done).length, 'open task') +
                ' · ' +
                plan.tasks.filter((t) => t.done).length +
                ' completed'}
          </p>
        </div>
        <div className="wrap">
          {printing ? (
            <button className="btn primary" disabled={!selected.length} onClick={() => show(true)}>
              <Printer />
              Preview ({selected.length})
            </button>
          ) : (
            <>
              <button
                className="btn"
                disabled={!filtered.length}
                onClick={() => print(filtered.map((t) => t.id))}
              >
                <Printer />
                Print results
              </button>
              <button className="btn primary" onClick={() => edit(newTask())}>
                <Plus />
                New task
              </button>
            </>
          )}
        </div>
      </div>
      <section className="card">
        <div className="toolbar">
          <SearchBox value={query} set={search} placeholder="Search tasks or aisles" />
          {Object.entries(options).map(([label, items]) => (
            <select
              key={label}
              aria-label={label}
              className={filters[label] ? 'chosen' : ''}
              value={filters[label] || ''}
              onChange={(e) => set({ ...filters, [label]: e.target.value })}
            >
              <option value="">{label}</option>
              {items.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          ))}
        </div>
        <div className="resultBar">
          <span className="inline">
            <ClipboardList />
            {plural(filtered.length, 'task')}
          </span>
          {printing && (
            <>
              <button
                className="link"
                onClick={() => select([...new Set([...selected, ...filtered.map((t) => t.id)])])}
              >
                Select results
              </button>
              <button className="link" onClick={() => select([])}>
                Clear selection
              </button>
            </>
          )}
          {(query || Object.values(filters).some(Boolean)) && (
            <button
              className="link"
              onClick={() => {
                set({})
                search('')
              }}
            >
              Reset filters
            </button>
          )}
          <label className="inline push">
            Sort by
            <select value={sort} onChange={(e) => sortBy(e.target.value)}>
              {['Due date', 'Priority', 'Assigned to', 'Location', 'Type'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {filtered.length ? (
          <TaskList
            tasks={filtered}
            selected={printing ? selected : undefined}
            toggle={
              printing
                ? (id) =>
                    select(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id])
                : undefined
            }
          />
        ) : (
          <Empty title={plan.tasks.length ? 'No matches' : 'No tasks yet'}>
            <button className="link" onClick={() => (printing ? navigate('Tasks') : edit())}>
              {printing ? 'Go to tasks' : 'Create task'}
            </button>
          </Empty>
        )}
      </section>
    </>
  )
}
