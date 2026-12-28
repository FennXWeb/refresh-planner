import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Download,
  MapPin,
  NotebookPen,
  Route,
  Save,
} from 'lucide-react'
import {
  advanceTour,
  newTask,
  noteCount,
  noteLimit,
  percentage,
  plural,
  series,
  setNote,
  tourNotes,
  zoneNoteCount,
  type Aisle,
  type Zone,
} from './model'
import { Empty, Modal, SearchBox, usePlan, ZoneBadge } from './ui'

const complete = (z: Zone) => !!z.aisles.length && z.tour?.visited.length === z.aisles.length
const title = (z: Zone) => 'Zone ' + z.code + (z.name ? ' · ' + z.name : '')
function TaskFromNote({ aisle, spot, location }: { aisle: Aisle; spot: number; location: string }) {
  const { edit } = usePlan()
  const text = aisle.notes?.[spot] ?? ''
  const launch = () =>
    edit({ ...newTask({ [aisle.id]: [spot] }), title: 'Follow up at ' + location, notes: text })
  return (
    <button
      className="icon followUp"
      title={'Create task for ' + location}
      aria-label={'Create task for ' + location}
      onClick={launch}
    >
      <ClipboardPlus />
    </button>
  )
}

function NoteField({
  aisle,
  spot,
  code,
  change,
}: {
  aisle: Aisle
  spot: number
  code: string
  change: (v: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const location = code + '-' + spot,
    value = aisle.notes?.[spot] ?? ''
  useLayoutEffect(() => {
    const el = ref.current!
    function size() {
      el.style.height = 'auto'
      el.style.height = el.scrollHeight + 2 + 'px'
    }
    size()
    if (!value) return
    let width = el.clientWidth
    const resize = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth
        size()
      }
    })
    resize.observe(el)
    return () => resize.disconnect()
  }, [value])
  return (
    <div className={'noteRow' + (value.trim() ? ' written' : '')}>
      <label htmlFor={'spot-' + spot}>{location}</label>
      <textarea
        ref={ref}
        rows={1}
        id={'spot-' + spot}
        aria-label={'Note for ' + location}
        autoComplete="off"
        maxLength={noteLimit}
        value={value}
        placeholder="Add a note…"
        onChange={(e) => change(e.target.value)}
      />
      <TaskFromNote aisle={aisle} spot={spot} location={location} />
    </div>
  )
}

function ZonePicker({ open, review }: { open: (z: Zone) => void; review: (z?: Zone) => void }) {
  const { plan, navigate, zone } = usePlan()
  const [query, search] = useState('')
  const list = plan.zones.filter((z) =>
    (title(z) + ' ' + z.kind).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const total = plan.zones.reduce((n, z) => n + zoneNoteCount(z), 0)
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Zone tour</h1>
          <p>Choose a zone to walk one aisle at a time and record notes.</p>
        </div>
        <button className="btn" onClick={() => review()}>
          <NotebookPen />
          All notes ({total})
        </button>
      </div>
      {plan.zones.length ? (
        <section className="card">
          <div className="toolbar">
            <div className="inline">
              <Route />
              <h2>Choose a zone</h2>
            </div>
            <div className="tourSearch">
              <SearchBox value={query} set={search} placeholder="Find a zone" />
            </div>
          </div>
          {list.map((z) => {
            const count = z.aisles.length,
              visited = z.tour?.visited.length ?? 0,
              notes = zoneNoteCount(z)
            const current = z.aisles.find((a) => a.id === z.tour?.current)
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
                </span>
                <span className="walkMeter">
                  <small>
                    {visited} of {count} walked
                  </small>
                  <span className="bar">
                    <span style={{ width: percentage(visited, count) + '%' }} />
                  </span>
                </span>
                <span className="goTour">
                  {!count
                    ? 'Add aisles'
                    : complete(z)
                      ? 'View summary'
                      : current
                        ? 'Resume ' + z.code + current.n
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
  const { plan, saveZone, noteState, busy } = usePlan()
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
    if (mode === 'walk' && target.current) {
      const field = document.getElementById('spot-' + target.current)
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: 'center' })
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
    if (!z.tour || a)
      saveZone({ ...z, tour: { current: (a ?? z.aisles[0]).id, visited: z.tour?.visited ?? [] } })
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
  const next = advanceTour(zone, index)
  const finish = next.visited.length === zone.aisles.length
  const nextAisle = zone.aisles.find((a) => a.id === next.current)!
  function advance() {
    if (!zone) return
    saveZone({ ...zone, tour: next })
    if (finish) review(zone)
  }
  function change(spot: number, value: string) {
    if (!zone || !aisle) return
    const aisles = zone.aisles.map((a) => (a.id === aisle.id ? setNote(a, spot, value) : a))
    saveZone({ ...zone, aisles, tour: zone.tour ?? { current: aisle.id, visited: [] } })
  }
  return (
    <div className="walk">
      <div className="between walkLinks">
        <button className="link" onClick={exit}>
          <ArrowLeft />
          All zones
        </button>
        <button className="link" onClick={() => review(zone)}>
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
            <div className="between">
              <small>
                {seen.size} of {zone.aisles.length} aisles walked
              </small>
              <strong>{percentage(seen.size, zone.aisles.length)}%</strong>
            </div>
            <span className="bar">
              <span style={{ width: percentage(seen.size, zone.aisles.length) + '%' }} />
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
                      />
                    ))}
                  </div>
                ),
            )}
          </section>
          <small className="inline taskTip">
            <ClipboardPlus />
            Create a task from any note with the clipboard button.
          </small>
          <div className="walkActions">
            <button
              className="btn"
              disabled={!index || busy}
              onClick={() => open(zone, zone.aisles[index - 1])}
            >
              <ChevronLeft />
              Previous
            </button>
            <button className="btn primary" disabled={busy} onClick={advance}>
              {finish ? (
                <>
                  <Check />
                  Finish tour
                </>
              ) : (
                <>
                  Next aisle · {zone.code + nextAisle.n}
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
