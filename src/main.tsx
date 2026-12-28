import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheckBig,
  ArrowLeftRight,
  FolderOpen,
  LayoutGrid,
  ListChecks,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Route,
  ShieldCheck,
  Store,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import {
  dateLabel,
  keyDate,
  locations,
  newPlan,
  newTask,
  percentage,
  plural,
  progress,
  type Catalog,
  type Plan,
  type Task,
} from './model'
import { openPlanner, type Images, type Workspace } from './storage'
import { useStorage } from './use-storage'
import { ResumeTour, Tour } from './tour'
import { DataTools } from './data-tools'
import { Alert, Confirm, Context, Empty, Modal, ZoneBadge, usePlan, type Page, type Planner } from './ui'
import { Queue, TaskDetail, TaskEditor, Tasks } from './tasks'
import { Locations } from './locations'
import './style.css'
import './controls.css'
import './responsive.css'
import './tour.css'

const links = {
  Overview: LayoutGrid,
  Tasks: ListChecks,
  Locations: MapPin,
  Tour: Route,
  Printouts: Printer,
}
type Dialog = 'transfer' | 'notes' | 'plans' | 'privacy' | 'metrics' | 'editor' | 'detail'
function Overview({ explain }: { explain: () => void }) {
  const { plan, today, edit, print, navigate, zone } = usePlan()
  const p = progress(plan, today)
  const metrics = [
    {
      title: 'Task completion',
      value: percentage(p.completed, p.total),
      note: p.completed + ' of ' + plural(p.total, 'task'),
      Icon: CircleCheckBig,
    },
    {
      title: 'Aisles complete',
      value: percentage(p.complete, p.count),
      note: p.complete + ' of ' + plural(p.count, 'aisle'),
      Icon: MapPin,
    },
    {
      title: 'On-time rate',
      value: percentage(p.timely, p.dated),
      note: p.dated ? p.timely + ' of ' + p.dated + ' on time' : 'No dated tasks done',
      Icon: Timer,
    },
    {
      title: p.days !== null && p.days < 0 ? 'Past deadline' : 'Time remaining',
      value: null,
      note: p.latest ? 'Due ' + dateLabel(p.latest, true) : 'No due dates yet',
      Icon: CalendarClock,
    },
  ]
  return (
    <>
      <section className="hero">
        <div className="scene" aria-hidden="true" />
        <div className="heroText">
          <div className="date">
            <CalendarDays />
            {new Date(today + 'T12:00:00').toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
          <h1>Refresh overview</h1>
          <div className="inline">
            <button className="btn yellow" onClick={() => edit()}>
              <Plus />
              New task
            </button>
            {plan.tasks.length ? (
              <button
                className="btn glass"
                aria-label="Print tasks"
                title="Print tasks"
                onClick={() => print()}
              >
                <Printer />
                Print tasks
              </button>
            ) : (
              <button
                className="btn glass"
                aria-label="Set up locations"
                title="Set up locations"
                onClick={() => navigate('Locations')}
              >
                <MapPin />
                Set up locations
              </button>
            )}
          </div>
        </div>
      </section>
      <ResumeTour />
      <section className="metrics" aria-label="Refresh progress">
        {metrics.map(({ title, value, note, Icon }, i) => (
          <button className={'card metric metric' + i} key={title} onClick={explain}>
            <span className="metricCopy">
              <span>{title}</span>
              <strong className={value === null && Math.abs(p.days || 0) >= 1000 ? 'longDate' : ''}>
                {value !== null
                  ? value + '%'
                  : p.days === null
                    ? '—'
                    : p.days === 0
                      ? 'Today'
                      : plural(Math.abs(p.days), 'day')}
              </strong>
              <small>{note}</small>
            </span>
            <span className="ring">
              {value !== null && (
                <svg viewBox="0 0 70 70" aria-hidden="true">
                  <circle className="track" cx="35" cy="35" r="31" />
                  <circle
                    className="meter"
                    cx="35"
                    cy="35"
                    r="31"
                    pathLength="100"
                    strokeDasharray="100"
                    strokeDashoffset={100 - value}
                  />
                </svg>
              )}
              <Icon strokeWidth={1.9} />
            </span>
          </button>
        ))}
      </section>
      <div className="dashboard">
        <Queue />
        <section className="card zones">
          <div className="cardHead">
            <h2>Zone progress</h2>
            <button className="link" onClick={() => navigate('Locations')}>
              View all <ArrowRight />
            </button>
          </div>
          {p.zones.length ? (
            <div className="zoneBars">
              {p.zones.slice(0, 6).map((z) => {
                const pct = percentage(z.complete, z.aisles.length)
                return (
                  <button
                    onClick={() => zone(z.id)}
                    className="zoneLine"
                    key={z.id}
                    title={z.complete + ' of ' + plural(z.aisles.length, 'aisle') + ' complete'}
                  >
                    <ZoneBadge zone={z} />
                    <span className="zoneInfo">
                      <span className="between">
                        <strong>{z.name || 'Zone ' + z.code}</strong>
                        <b>{pct}%</b>
                      </span>
                      <span className="bar">
                        <span style={{ width: pct + '%' }} />
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <Empty title="No zones yet">
              <button className="link" onClick={() => navigate('Locations')}>
                Set up locations
                <ArrowRight />
              </button>
            </Empty>
          )}
        </section>
      </div>
    </>
  )
}
function Definitions({ close }: { close: () => void }) {
  return (
    <Modal title="How progress is measured" close={close}>
      <div className="pad stack explanation">
        <div>
          <h3>Task completion</h3>Completed tasks divided by all tasks, including store-wide work.
          Each selected aisle, section or feature counts equally toward its parent task. The parent
          counts as one completed task when all its mini tasks are checked.
        </div>
        <div>
          <h3>Aisles complete</h3>An aisle is complete when it has work assigned and all of it is checked
          off. All aisles count toward the total, including specialty zones. Zone progress uses the same
          rule.
        </div>
        <div>
          <h3>On-time rate</h3>Of completed tasks with a due date, the share finished by the end of that
          day. The rate starts at 0% until one qualifies.
        </div>
        <div>
          <h3>Time remaining</h3>Calendar days until the latest due date in this plan, including
          completed tasks. All dates use your device’s local time.
        </div>
      </div>
    </Modal>
  )
}
function UpdateStatus() {
  const build = Number(document.querySelector<HTMLMetaElement>('meta[name="refresh-build"]')?.content)
  const [status, setStatus] = useState(document.documentElement.dataset.updateStatus)
  useEffect(() => {
    const read = () => setStatus(document.documentElement.dataset.updateStatus)
    window.addEventListener('refresh:status', read)
    read()
    return () => window.removeEventListener('refresh:status', read)
  }, [])
  if (!build) return null
  return (
    <div className="hint stack compact">
      <div role="status">
        <strong>
          {status === 'current'
            ? 'App is up to date'
            : status === 'waiting'
              ? 'Update ready. Close this window and finish any edits to apply it.'
              : status === 'retry'
                ? 'Couldn’t check for updates. The app will retry automatically.'
                : 'Checking for updates…'}
        </strong>
        <div>Installed release · {new Date(build).toLocaleString()}</div>
      </div>
      {status !== 'waiting' && (
        <button
          className="btn small"
          disabled={status === 'checking'}
          onClick={() => window.dispatchEvent(new Event('refresh:check'))}
        >
          <RefreshCw />
          Check for updates
        </button>
      )}
    </div>
  )
}
function Plans({
  data,
  commit,
  close,
  privacy,
}: {
  data: Workspace
  commit: (next: Catalog, msg: string, images?: Images) => Promise<boolean>
  close: () => void
  privacy: boolean
}) {
  const { plan, busy, dataTools } = usePlan()
  const [name, setName] = useState(''),
    [rename, setRename] = useState(false),
    [deleting, ask] = useState(false)
  async function change(plans: Plan[], id: string, msg: string, images?: Images) {
    if (await commit({ current: id, plans }, msg, images)) close()
  }
  const others = data.plans.filter((p) => p.id !== plan.id)
  return (
    <Modal title={privacy ? 'Local storage & data' : 'Your plans'} close={close}>
      <div className="stack pad">
        {privacy ? (
          <div className="stack compact explanation">
            <h3 className="inline">
              <ShieldCheck />
              Only in this browser
            </h3>
            <p>
              Tasks, names, tour notes, locations and photos stay in this browser profile. The app has no
              account, sync, analytics or upload service. GitHub Pages serves the app files.
            </p>
            <UpdateStatus />
            <p>
              Use a trusted device. Anyone with access to this profile may see the plan. Site storage is
              shared by pages on this host. Clearing site data, private browsing or low device space can
              erase your work.
            </p>
            <p>
              Backups include photos and are unencrypted. Save them locally and use only approved
              printers. This independent tool does not certify compliance with company policy.
            </p>
          </div>
        ) : (
          <>
            {plan.sample && (
              <div className="hint">
                You’re viewing an editable sample. Create a blank plan below to start with your own data.
              </div>
            )}
            <div className="planList">
              {data.plans.map((p) => (
                <button
                  key={p.id}
                  className="planChoice"
                  disabled={p.id === plan.id || busy}
                  onClick={() => change(data.plans, p.id, 'Plan opened')}
                >
                  <FolderOpen />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {plural(p.zones.length, 'zone')} · {plural(p.tasks.length, 'task')}
                    </small>
                  </span>
                  {p.id === plan.id ? <Check /> : <ChevronRight />}
                </button>
              ))}
            </div>
            <form
              className="stack compact"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) return
                const p = rename ? { ...plan, name: name.trim() } : newPlan(name.trim())
                void change(
                  rename ? data.plans.map((x) => (x.id === p.id ? p : x)) : [...data.plans, p],
                  p.id,
                  rename ? 'Plan renamed' : 'Blank plan created',
                )
              }}
            >
              <label>
                {rename ? 'Rename current plan' : 'Create a blank plan'}
                <input
                  maxLength={70}
                  value={name}
                  required
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Plan name"
                />
              </label>
              <div className="between">
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setName(rename ? '' : plan.name)
                    setRename(!rename)
                  }}
                >
                  {rename ? 'Cancel rename' : 'Rename current plan'}
                </button>
                <button className="btn primary small" disabled={!name.trim() || busy}>
                  {rename ? (
                    'Save name'
                  ) : (
                    <>
                      <Plus />
                      Create plan
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
        <button className="btn" onClick={() => dataTools()}>
          <ArrowLeftRight />
          Import / export data
        </button>
        {!privacy && (
          <button className="link danger" disabled={busy} onClick={() => ask(true)}>
            <Trash2 />
            Delete current plan
          </button>
        )}
      </div>
      {deleting && (
        <Confirm
          title="Delete this plan?"
          close={() => ask(false)}
          ok={() => {
            const remaining = others.length ? others : [newPlan('My refresh')]
            void change(remaining, remaining[0].id, 'Plan deleted')
          }}
        >
          All tasks, locations, notes and photos in “{plan.name}” will be permanently removed from this
          browser.
        </Confirm>
      )}
    </Modal>
  )
}
function App({ initial }: { initial: Workspace }) {
  const [data, setData] = useState(initial),
    [today, setToday] = useState(keyDate())
  const [page, setPage] = useState<Page>('Overview'),
    [filter, setFilter] = useState(''),
    [ids, setIds] = useState<string[]>()
  const [dialog, show] = useState<Dialog>(),
    [current, setTask] = useState<Task>()
  const [exportZone, setExportZone] = useState('')
  const [busy, setBusy] = useState(false),
    writing = useRef(false)
  const [error, setError] = useState(''),
    [message, notify] = useState(''),
    timer = useRef(0)
  const showFailure = (e: unknown) =>
    setError(
      e instanceof Error && e.message.includes('another tab')
        ? 'Another tab changed this planner. Export any unsaved notes before reloading.'
        : 'Your changes were not saved. Check available space and browser storage permissions, then try again.',
    )
  const { store, autosave, noteState } = useStorage(initial, showFailure)
  const plan = data.plans.find((p) => p.id === data.current)!
  const task = plan.tasks.find((t) => t.id === current?.id)
  useEffect(() => {
    const tick = () => setToday(keyDate())
    const interval = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', tick)
    }
  }, [])
  const close = () => show(undefined)
  const navigate: Planner['navigate'] = (next, f = '') => {
    setPage(next)
    setFilter(f)
    setIds(undefined)
    close()
    window.scrollTo(0, 0)
  }
  async function commit(next: Catalog, msg: string, images?: Images) {
    if (writing.current) return false
    writing.current = true
    setBusy(true)
    try {
      const saved = await store(next, images)
      if (!saved) return false
      if (next.current !== data.current) navigate('Overview')
      setData(saved)
      notify(msg)
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => notify(''), 2300)
      return true
    } catch (e) {
      showFailure(e)
      return false
    } finally {
      setBusy(false)
      writing.current = false
    }
  }
  const save: Planner['save'] = (next, msg, images) =>
    commit({ ...data, plans: data.plans.map((p) => (p.id === next.id ? next : p)) }, msg, images)
  const value: Planner = {
    plan,
    all: locations(plan),
    today,
    busy,
    navigate,
    save,
    update: (task, msg) =>
      save({ ...plan, tasks: plan.tasks.map((t) => (t.id === task.id ? task : t)) }, msg),
    view: (t) => {
      setTask(t)
      show('detail')
    },
    edit: (t = newTask()) => {
      setTask(t)
      show('editor')
    },
    zone: (id) => navigate('Locations', id),
    noteState,
    saveZone: (zone) => {
      const updated = { ...plan, zones: plan.zones.map((z) => (z.id === zone.id ? zone : z)) }
      const next = { ...data, plans: data.plans.map((p) => (p.id === plan.id ? updated : p)) }
      setData(next)
      autosave(next)
    },
    dataTools: (notes = false, zoneId = '') => {
      setExportZone(zoneId)
      show(notes ? 'notes' : 'transfer')
    },
    print: (ids) => {
      navigate('Printouts')
      setIds(ids)
    },
  }
  return (
    <Context.Provider value={value}>
      <header data-hold-update={busy || noteState !== 'saved' || error ? '' : undefined}>
        <div className="container top">
          <button className="brand" onClick={() => navigate('Overview')}>
            <img src="./spark.svg" alt="" />
            Refresh
          </button>
          <nav aria-label="Primary">
            {(Object.keys(links) as Page[]).map((label) => {
              const Icon = links[label]
              return (
                <button
                  className={page === label ? 'active' : ''}
                  aria-current={page === label ? 'page' : undefined}
                  key={label}
                  onClick={() => navigate(label)}
                >
                  <Icon />
                  {label}
                </button>
              )
            })}
          </nav>
          <div className="tools">
            <button
              className="local"
              onClick={() => show('privacy')}
              aria-label="Local only · Storage and data"
            >
              <ShieldCheck />
              <span>Local only</span>
            </button>
            <button
              className="dataButton"
              title="Import / export data"
              aria-label="Import / export data"
              onClick={() => show('transfer')}
            >
              <ArrowLeftRight />
              <span>Data</span>
            </button>
            <button className="account" onClick={() => show('plans')}>
              <Store />
              <strong>{plan.name}</strong>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="container" key={page + filter + plan.id}>
        {page === 'Overview' ? (
          <Overview explain={() => show('metrics')} />
        ) : page === 'Tour' ? (
          <Tour initial={filter} />
        ) : page === 'Locations' ? (
          <Locations initial={filter} />
        ) : (
          <Tasks initial={filter} ids={ids} printing={page === 'Printouts'} />
        )}
      </main>
      <footer className="container">
        <span>Independent Walmart refresh planner</span>
        <button className="link" onClick={() => show('transfer')}>
          <ArrowLeftRight />
          Import / export data
        </button>
      </footer>
      {(dialog === 'transfer' || dialog === 'notes') && (
        <DataTools
          data={data}
          commit={commit}
          close={close}
          notes={dialog === 'notes'}
          initialZone={dialog === 'notes' ? exportZone : ''}
        />
      )}
      {dialog === 'metrics' && <Definitions close={close} />}
      {(dialog === 'plans' || dialog === 'privacy') && (
        <Plans privacy={dialog === 'privacy'} commit={commit} data={data} close={close} />
      )}
      {dialog === 'editor' && current && <TaskEditor original={current} close={close} />}
      {dialog === 'detail' && task && <TaskDetail task={task} close={close} />}
      {error && (
        <Modal title="Save failed" close={() => setError('')}>
          <div className="pad">
            <Alert msg={error} />
          </div>
        </Modal>
      )}
      {message && (
        <div className="toast" role="status">
          <Check />
          {message}
          <button aria-label="Dismiss" onClick={() => notify('')}>
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
openPlanner()
  .then((initial) => root.render(<App initial={initial} />))
  .catch(() =>
    root.render(
      <main className="container">
        <div className="card stack pad">
          <h2>Local storage is unavailable</h2>
          <p>
            Enable browser site storage for this page, then reload. Refresh needs IndexedDB to keep your
            work on this device.
          </p>
          <button className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>,
    ),
  )
