import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  ClipboardCheck,
  Download,
  MapPin,
  NotebookPen,
  Route,
  Save,
  SlidersHorizontal,
} from 'lucide-react'
import {
  advanceTour,
  bookmark,
  dateLabel,
  keyDate,
  defaultTourTask,
  existingFollowUp,
  noteCount,
  noteLimit,
  ownerList,
  percentage,
  plural,
  priorities,
  series,
  setNote,
  shift,
  taskFromNote,
  tourNotes,
  tourProgress,
  zoneNoteCount,
  type Aisle,
  type TourDefaults,
  type Zone,
} from './model'
import { Actions, AssigneeField, Empty, Modal, SearchBox, usePlan, ZoneBadge } from './ui'

const complete = (z: Zone) => !!z.aisles.length && z.tour?.visited.length === z.aisles.length
const title = (z: Zone) => 'Zone ' + z.code + (z.name ? ' · ' + z.name : '')

function savedWhen(zone: Zone, today: string) {
  if (!zone.tour?.updatedAt) return 'Saved locally'
  const day = keyDate(new Date(zone.tour.updatedAt))
  if (day === today) return 'Saved today'
  if (day === shift(-1, today)) return 'Saved yesterday'
  return 'Saved ' + dateLabel(day, day.slice(0, 4) !== today.slice(0, 4))
}

function tourStop(zone: Zone) {
  const aisle = zone.aisles.find(a => a.id === zone.tour?.current)
  if (!aisle) return ''
  return zone.code + aisle.n + (zone.tour?.spot ? '-' + zone.tour.spot : '')
}

function TourRing({ percent }: { percent: number }) {
  return (
    <span className="tourRing">
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="25" />
        <circle cx="28" cy="28" r="25" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - percent} />
      </svg>
      <strong>{percent}%</strong>
    </span>
  )
}

export function ResumeTour() {
  const { plan, navigate, today } = usePlan()
  const { latest } = tourProgress(plan.zones)
  if (!latest) return null
  const { percent, visited, total } = tourProgress([latest])
  return (
    <button className="card tourReturn" onClick={() => navigate('Tour', latest.id)}>
      <TourRing percent={percent} />
      <span className="tourName">
        <strong>Zone {latest.code} tour{latest.name && ' · ' + latest.name}</strong>
        <small>{visited} of {total} aisles walked · {savedWhen(latest, today)}</small>
      </span>
      <span className="goTour">Resume {tourStop(latest)} <ArrowRight /></span>
    </button>
  )
}

function TourSettings() {
  const { plan, save, busy } = usePlan()
  const defaults = plan.tourDefaults ?? defaultTourTask
  const [draft, set] = useState<TourDefaults>()
  const close = () => set(undefined)
  async function submit() {
    if (!draft || busy) return
    const tourDefaults = { ...draft, owner: ownerList(draft.owner) }
    if (await save({ ...plan, tourDefaults }, 'Tour task defaults saved')) close()
  }
  return (
    <>
      <button className="tourDefaults" onClick={() => set(defaults)} disabled={busy}>
        <SlidersHorizontal />
        <strong>Task defaults</strong>
        <span>{defaults.priority} · {defaults.owner || 'Unassigned'}</span>
        <ChevronRight />
      </button>
      {draft && (
        <Modal title="Tour task defaults" close={close}>
          <form onSubmit={e => { e.preventDefault(); void submit() }}>
            <div className="stack pad">
              <p>Use these settings for new tasks from tour notes in this plan.</p>
              <label>
                Priority
                <select
                  value={draft.priority}
                  onChange={e => set({ ...draft, priority: e.target.value as TourDefaults['priority'] })}
                >
                  {priorities.map(n => <option key={n}>{n}</option>)}
                </select>
              </label>
              <AssigneeField value={draft.owner} change={owner => set({ ...draft, owner })} />
            </div>
            <Actions close={close}>
              <button className="btn primary" disabled={busy}>Save defaults</button>
            </Actions>
          </form>
        </Modal>
      )}
    </>
  )
}

function TaskFromNote({ aisle, spot, location }: { aisle: Aisle; spot: number; location: string }) {
  const { edit, plan, view, busy } = usePlan()
  const existing = existingFollowUp(plan.tasks, aisle, spot)
  const label = (existing ? 'View task for ' : 'Create task for ') + location
  return (
    <button
      className={'icon followUp' + (existing ? ' linkedTask' : '')}
      title={label}
      aria-label={label}
      disabled={busy}
      onClick={() => existing ? view(existing) : edit(taskFromNote(aisle, spot, location, plan.tourDefaults))}
    >
      {existing ? <ClipboardCheck /> : <ClipboardPlus />}
    </button>
  )
}

function NoteField({
  aisle,
  spot,
  code,
  change,
  mark,
  marked,
}: {
  aisle: Aisle
  spot: number
  code: string
  change: (v: string) => void
  mark: () => void
  marked: boolean
}) {
  const { busy, plan, save } = usePlan()
  const ref = useRef<HTMLTextAreaElement>(null)
  const shiftBreak = useRef(false)
  const location = code + '-' + spot,
    value = aisle.notes?.[spot] ?? ''
  function createTask() {
    if (busy || !value.trim() || existingFollowUp(plan.tasks, aisle, spot)) return
    const task = taskFromNote(aisle, spot, location, plan.tourDefaults)
    void save({ ...plan, tasks: [task, ...plan.tasks] }, 'Task created for ' + location)
  }
  // Some mobile keyboards insert a paragraph without a keyboard Enter event.
  const mobileSubmit = useEffectEvent(createTask)
  useEffect(() => {
    const field = ref.current!
    function beforeInput(event: InputEvent) {
      if (event.isComposing || shiftBreak.current || !event.cancelable) return
      if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
        event.preventDefault()
        mobileSubmit()
      }
    }
    field.addEventListener('beforeinput', beforeInput)
    return () => field.removeEventListener('beforeinput', beforeInput)
  }, [])
  useLayoutEffect(() => {
    const el = ref.current!
    function size() {
      el.style.height = 'auto'
      el.style.height = el.scrollHeight + 2 + 'px'
    }
    size()
    if (!value) return
    let width = el.clientWidth, frame = 0
    const resize = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(size)
      }
    })
    resize.observe(el)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [value])
  return (
    <div className={'noteRow' + (value.trim() ? ' written' : '') + (marked ? ' marked' : '')}>
      <label htmlFor={'spot-' + spot}>
        {location}
        {marked && <Bookmark aria-label="Saved place" />}
      </label>
      <textarea
        ref={ref}
        rows={1}
        id={'spot-' + spot}
        aria-label={'Note for ' + location}
        autoComplete="off"
        enterKeyHint="send"
        aria-keyshortcuts="Enter Shift+Enter"
        maxLength={noteLimit}
        readOnly={busy}
        value={value}
        onFocus={mark}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return
          shiftBreak.current = e.shiftKey
          if (e.shiftKey) return
          e.preventDefault()
          if (!e.repeat) createTask()
        }}
        onKeyUp={() => { shiftBreak.current = false }}
        onBlur={() => { shiftBreak.current = false }}
        placeholder="Add a note…"
        onChange={(e) => change(e.target.value)}
      />
      <TaskFromNote aisle={aisle} spot={spot} location={location} />
    </div>
  )
}

function ZonePicker({ open, review }: { open: (z: Zone) => void; review: (z?: Zone) => void }) {
  const { plan, navigate, zone, today } = usePlan()
  const [query, search] = useState('')
  const overall = tourProgress(plan.zones)
  const list = plan.zones.filter((z) =>
    (title(z) + ' ' + z.kind).toLowerCase().includes(query.trim().toLowerCase()),
  ).sort((a, b) => {
    const recent = (z: Zone) => z.tour && !complete(z) ? z.tour.updatedAt ?? 1 : 0
    return recent(b) - recent(a)
  })
  const total = plan.zones.reduce((n, z) => n + zoneNoteCount(z), 0)
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Zone tour</h1>
          <p>Walk one aisle at a time. Save your place and come back any day.</p>
        </div>
        <button className="btn" onClick={() => review()}>
          <NotebookPen />
          All notes ({total})
        </button>
      </div>
      {plan.zones.length ? (
        <section className="card">
          <div className="toolbar">
            <div className="inline tourTotal">
              <TourRing percent={overall.percent} />
              <div>
                <h2>All zones</h2>
                <small>{overall.visited} of {overall.total} aisles walked</small>
              </div>
            </div>
            <div className="tourSearch">
              <SearchBox value={query} set={search} placeholder="Find a zone" />
            </div>
          </div>
          {list.map((z) => {
            const count = z.aisles.length,
              visited = z.tour?.visited.length ?? 0,
              notes = zoneNoteCount(z)
            const current = tourStop(z)
            const percent = percentage(visited, count)
            return (
              <button
                key={z.id}
                className="tourZone"
                onClick={() => (!count ? zone(z.id) : complete(z) ? review(z) : open(z))}
              >
                <ZoneBadge zone={z} />
                <span className="tourName">
                  <strong>{title(z)}</strong>
                  <small>
                    {z.kind === 'Basic' ? '' : z.kind + ' · '}
                    {plural(count, 'aisle')} · {plural(notes, 'note')}
                  </small>
                  {current && !complete(z) && <small className="lastWalk">{savedWhen(z, today)}</small>}
                </span>
                <span className="walkMeter">
                  <small className="between">
                    {visited} of {count} walked <strong>{percent}%</strong>
                  </small>
                  <span className="bar">
                    <span style={{ width: percent + '%' }} />
                  </span>
                </span>
                <span className="goTour">
                  {!count
                    ? 'Add aisles'
                    : complete(z)
                      ? 'View summary'
                      : current
                        ? 'Resume ' + current
                        : 'Start tour'}{' '}
                  <ChevronRight />
                </span>
              </button>
            )
          })}
          {!list.length && <Empty title="No matching zones" />}
        </section>
      ) : (
        <div className="card">
          <Empty title="Create your first zone to start a tour">
            <button className="btn primary" onClick={() => navigate('Locations')}>
              Set up locations
            </button>
          </Empty>
        </div>
      )}
    </>
  )
}

function Review({
  zone,
  back,
  open,
  restart,
}: {
  zone?: Zone
  back: () => void
  open: (z: Zone, a?: Aisle, spot?: number) => void
  restart: () => void
}) {
  const { plan, dataTools } = usePlan()
  const [query, search] = useState('')
  const notes = tourNotes(zone ? [zone] : plan.zones)
  const filtered = notes.filter((item) =>
    (item.location + ' ' + item.zone.name + ' ' + item.note)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const finished = zone && complete(zone)
  return (
    <>
      <button className="link" onClick={back}>
        <ArrowLeft />
        All zones
      </button>
      <div className="pageHead">
        <div>
          <h1>{finished ? 'Tour complete' : zone ? 'Zone notes' : 'All tour notes'}</h1>
          <p>
            {zone
              ? title(zone) +
                ' · ' +
                tourProgress([zone]).percent +
                '% complete · ' +
                (zone.tour?.visited.length ?? 0) +
                ' of ' +
                zone.aisles.length +
                ' aisles walked'
              : plan.name}{' '}
            · {plural(notes.length, 'note')}
          </p>
        </div>
        <div className="wrap">
          <button className="btn" onClick={() => dataTools(true, zone?.id)}>
            <Download />
            Export notes
          </button>
          {zone && (
            <button className="btn primary" onClick={() => (finished ? restart() : open(zone))}>
              <Route />
              {finished ? 'Walk again' : 'Resume tour'}
            </button>
          )}
        </div>
      </div>
      <section className="card">
        <div className="toolbar">
          <SearchBox value={query} set={search} placeholder="Find a location or note" />
        </div>
        {filtered.length ? (
          filtered.map(({ zone: z, aisle, spot, location, note }) => (
            <div className="noteReview" key={aisle.id + '-' + spot}>
              <button onClick={() => open(z, aisle, spot)} aria-label={'Edit note for ' + location}>
                <span className="inline">
                  <b>{location}</b>
                  <small>{spot >= 100 ? 'Feature' : 'Section'}</small>
                  <ChevronRight />
                </span>
                <p>{note}</p>
              </button>
              <TaskFromNote aisle={aisle} spot={spot} location={location} />
            </div>
          ))
        ) : (
          <Empty title={query ? 'No matching notes' : 'No tour notes yet'}>
            <button className="link" onClick={zone ? () => open(zone) : back}>
              {zone ? 'Open aisle' : 'Choose a zone'}
              <ArrowRight />
            </button>
          </Empty>
        )}
      </section>
    </>
  )
}

export function Tour({ initial }: { initial: string }) {
  const { plan, saveZone, save, noteState, busy } = usePlan()
  const [zoneId, select] = useState(initial)
  const zone = plan.zones.find((z) => z.id === zoneId)
  const [mode, setMode] = useState<'zones' | 'walk' | 'review'>(
    zone?.aisles.length ? (complete(zone) ? 'review' : 'walk') : 'zones',
  )
  const [confirm, ask] = useState(false)
  const target = useRef<number | undefined>(undefined)
  const route = useRef<HTMLDivElement>(null)
  const index = Math.max(0, zone?.aisles.findIndex((a) => a.id === zone.tour?.current) ?? 0)
  const aisle = zone?.aisles[index]
  // A tour opened from Locations bypasses the zone picker.
  useEffect(() => {
    if (!busy && mode === 'walk' && zone && aisle && !zone.tour) {
      saveZone({ ...zone, tour: bookmark(zone, aisle) })
    }
  }, [busy, mode, zone, aisle, saveZone])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    const list = route.current
    const active = list?.querySelector<HTMLElement>('[aria-current]')
    if (
      list &&
      active &&
      (active.offsetTop < list.scrollTop ||
        active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight)
    ) {
      list.scrollTop = active.offsetTop - list.clientHeight / 2 + active.offsetHeight / 2
    }
    const spot = target.current ?? zone?.tour?.spot
    if (mode === 'walk' && spot) {
      const field = document.getElementById('spot-' + spot)
      if (target.current) field?.focus({ preventScroll: true })
      // Restore a bookmark without opening the phone keyboard.
      if (field && (target.current || field.getBoundingClientRect().bottom > window.innerHeight - 160))
        field.scrollIntoView({ block: 'center' })
      target.current = undefined
    }
  }, [mode, aisle?.id])
  function exit() {
    setMode('zones')
    select('')
  }
  function review(z?: Zone) {
    select(z?.id ?? '')
    setMode('review')
  }
  function open(z: Zone, a?: Aisle, spot?: number) {
    if (busy) return
    target.current = spot
    const here = a ?? z.aisles.find(item => item.id === z.tour?.current) ?? z.aisles[0]
    saveZone({ ...z, tour: bookmark(z, here, a ? spot : z.tour?.spot) })
    select(z.id)
    setMode('walk')
  }
  if (mode === 'review')
    return (
      <>
        <Review zone={zone} back={exit} open={open} restart={() => ask(true)} />
        {confirm && zone && (
          <Modal title="Walk this zone again?" close={() => ask(false)}>
            <div className="pad stack">
              <p>
                Your notes will stay in place. The walkthrough starts at the first aisle with the visited
                count reset.
              </p>
              <div className="wrap">
                <button className="btn" onClick={() => ask(false)}>
                  Cancel
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    ask(false)
                    open({ ...zone, tour: undefined })
                  }}
                >
                  Start new walk
                </button>
              </div>
            </div>
          </Modal>
        )}
      </>
    )
  if (mode === 'zones' || !zone || !aisle) return <ZonePicker open={open} review={review} />
  const code = zone.code + aisle.n
  const seen = new Set(zone.tour?.visited)
  const { percent } = tourProgress([zone])
  const next = advanceTour(zone, index)
  const finish = next.visited.length === zone.aisles.length
  const nextAisle = zone.aisles.find((a) => a.id === next.current)!
  async function advance() {
    if (!zone || busy) return
    if (complete(zone)) return review(zone)
    const walked = { ...zone, tour: { ...next, updatedAt: Date.now() } }
    const zones = plan.zones.map(z => z.id === walked.id ? walked : z)
    if (await save({ ...plan, zones }, '') && finish) review(walked)
  }
  async function pause() {
    if (!zone || !aisle || busy) return
    const paused = { ...zone, tour: bookmark(zone, aisle, zone.tour?.spot) }
    const zones = plan.zones.map(z => z.id === paused.id ? paused : z)
    const message = complete(paused)
      ? 'Tour saved · 100% complete'
      : 'Tour saved · Resume at ' + tourStop(paused)
    // The normal save waits for outstanding note writes and confirms the
    // IndexedDB transaction. A failed save leaves the walk open for retry.
    if (await save({ ...plan, zones }, message)) exit()
  }
  function mark(spot: number) {
    if (zone && aisle && !busy && zone.tour?.spot !== spot)
      saveZone({ ...zone, tour: bookmark(zone, aisle, spot) })
  }
  function change(spot: number, value: string) {
    if (!zone || !aisle || busy) return
    const aisles = zone.aisles.map((a) => (a.id === aisle.id ? setNote(a, spot, value) : a))
    saveZone({ ...zone, aisles, tour: bookmark(zone, aisle, spot) })
  }
  return (
    <div className="walk">
      <div className="between walkLinks">
        <button className="link" onClick={pause} disabled={busy}>
          <ArrowLeft />
          All zones
        </button>
        <button className="link" disabled={busy} onClick={() => review(zone)}>
          <NotebookPen />
          Review notes ({zoneNoteCount(zone)})
        </button>
      </div>
      <div className="walkLayout">
        <aside className="card itinerary">
          <div className="stack compact routeHead">
            <div className="inline">
              <Route />
              <h3>{title(zone)}</h3>
            </div>
            <div className="between walkProgress" aria-live="polite">
              <small>
                {seen.size} of {zone.aisles.length} aisles walked
              </small>
              <strong>{percent}%</strong>
            </div>
            <span className="bar" role="progressbar" aria-label="Zone tour completion" aria-valuenow={percent}>
              <span style={{ width: percent + '%' }} />
            </span>
          </div>
          <div className="routeList" ref={route}>
            {zone.aisles.map((a) => (
              <button
                key={a.id}
                aria-current={a.id === aisle.id ? 'step' : undefined}
                onClick={() => open(zone, a)}
              >
                {seen.has(a.id) ? <CheckCircle2 aria-label="Walked" /> : <MapPin />}
                <b>{zone.code + a.n}</b>
                <small>{plural(noteCount(a), 'note')}</small>
                <ChevronRight />
              </button>
            ))}
          </div>
        </aside>
        <div className="walkBody">
          <div className="walkBanner">
            <div>
              <span>
                Aisle {index + 1} of {zone.aisles.length}
              </span>
              <h1 aria-live="polite">{code}</h1>
            </div>
            <label>
              Jump to aisle
              <select
                value={aisle.id}
                onChange={(e) =>
                  open(
                    zone,
                    zone.aisles.find((a) => a.id === e.target.value),
                  )
                }
              >
                {zone.aisles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {zone.code + a.n}
                    {seen.has(a.id) ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TourSettings />
          <div className="between noteHead">
            <h2>Aisle notes</h2>
            <small className={'inline saved ' + noteState} role="status">
              {noteState === 'saved' ? (
                <>
                  <Check />
                  Saved locally
                </>
              ) : noteState === 'saving' ? (
                <>
                  <Save />
                  Saving…
                </>
              ) : (
                'Unsaved changes'
              )}
            </small>
          </div>
          <small className="quickHint">Enter creates a task. Shift + Enter adds a line.</small>
          <section key={aisle.id} className="card noteFields">
            {[series(aisle.sections), aisle.features].map(
              (group, i) =>
                group.length > 0 && (
                  <div key={i}>
                    <h3 className="subHead">
                      {i ? 'Features' : 'Sections'} ({group.length})
                    </h3>
                    {group.map((n) => (
                      <NoteField
                        key={n}
                        code={code}
                        spot={n}
                        aisle={aisle}
                        change={(v) => change(n, v)}
                        mark={() => mark(n)}
                        marked={zone.tour?.spot === n}
                      />
                    ))}
                  </div>
                ),
            )}
          </section>
          <small className="inline taskTip">
            <ClipboardPlus />
            Use the clipboard to edit a task before creating it or view a saved task.
          </small>
          <div className="walkActions">
            <button
              className="btn"
              aria-label="Previous"
              disabled={!index || busy}
              onClick={() => open(zone, zone.aisles[index - 1])}
            >
              <ChevronLeft />
              <span>Previous</span>
            </button>
            <button className="btn pauseTour" disabled={busy} onClick={pause}>
              <Bookmark />
              {busy ? 'Saving…' : 'Save & exit'}
            </button>
            <button className="btn primary" disabled={busy} onClick={advance}>
              {!seen.has(aisle.id) ? (
                <>
                  <Check />
                  <span>Complete aisle</span>
                </>
              ) : finish ? (
                <>
                  <Check />
                  View summary
                </>
              ) : (
                <>
                  <span>Next aisle · {zone.code + nextAisle.n}</span>
                  <ArrowRight />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
