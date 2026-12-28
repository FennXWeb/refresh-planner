import { useState } from 'react'
import { ChevronDown, ChevronRight, ListChecks, Pencil, Plus, Route, Trash2 } from 'lucide-react'
import {
  keepTour,
  kinds,
  newTask,
  noteCount,
  percentage,
  plural,
  progress,
  series,
  type Aisle,
} from './model'
import { Alert, Confirm, Empty, SearchBox, ZoneBadge, ZoneEditor, usePlan } from './ui'

export function Locations({ initial }: { initial: string }) {
  const { plan, save, edit, navigate } = usePlan()
  const [selected, select] = useState(initial),
    [expanded, expand] = useState(''),
    [query, search] = useState('')
  const [editing, setEditing] = useState<'zone' | 'new' | 'create' | Aisle>(),
    [remove, ask] = useState<'zone' | Aisle>()
  const stats = progress(plan)
  const zone = stats.zones.find((z) => z.id === selected)
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase())
  const includes = (code: string, name: string, nums: Aisle[]) =>
    match(code + ' ' + name) || nums.some((a) => match(code + a.n))
  const affected = !remove || !zone ? [] : remove === 'zone' ? zone.aisles : [remove]
  const used = plan.tasks.filter((t) => affected.some((a) => t.targets[a.id]))
  const notes = affected.reduce((sum, a) => sum + noteCount(a), 0)
  async function erase() {
    if (!zone || !remove || used.length) return
    const zones =
      remove === 'zone'
        ? plan.zones.filter((z) => z.id !== zone.id)
        : plan.zones.map((z) => {
            if (z.id !== zone.id) return z
            const aisles = z.aisles.filter((a) => a.id !== remove.id)
            return { ...z, aisles, tour: keepTour(z, aisles) }
          })
    if (await save({ ...plan, zones }, remove === 'zone' ? 'Zone deleted' : 'Aisle deleted')) {
      ask(undefined)
      if (remove === 'zone') choose('')
    }
  }
  function choose(id: string) {
    select(id)
    expand('')
    search('')
    window.scrollTo(0, 0)
  }
  const list = stats.zones.filter((z) => includes(z.code, z.name, z.aisles))
  const aisles = zone?.aisles.filter((a) => match(zone.code + a.n))
  return (
    <>
      {zone && (
        <button className="link back" onClick={() => choose('')}>
          All zones <ChevronRight /> Zone {zone.code}
        </button>
      )}
      <div className="pageHead">
        <div>
          <h1>{zone ? zone.code + (zone.name ? ' · ' + zone.name : '') : 'Locations'}</h1>
          <p>
            {zone
              ? zone.kind +
                ' · ' +
                plural(zone.aisles.length, 'aisle') +
                ' · ' +
                zone.complete +
                ' complete'
              : plural(plan.zones.length, 'zone') + ' · ' + plural(stats.count, 'aisle')}
          </p>
        </div>
        <div className="wrap">
          {zone && (
            <>
              <button className="icon danger" aria-label="Delete zone" onClick={() => ask('zone')}>
                <Trash2 />
              </button>
              <button className="btn" onClick={() => setEditing('zone')}>
                <Pencil />
                Edit zone
              </button>
            </>
          )}
          <button className="btn primary" onClick={() => setEditing(zone ? 'new' : 'create')}>
            <Plus />
            {zone ? 'Add aisles' : 'New zone'}
          </button>
        </div>
      </div>
      <section className="card locationList">
        <div className="toolbar">
          <SearchBox
            value={query}
            set={search}
            placeholder={zone ? 'Find an aisle' : 'Search zones or aisles'}
          />
          {zone && zone.aisles.length > 0 && (
            <button className="btn small" onClick={() => navigate('Tour', zone.id)}>
              <Route />
              Tour this zone
            </button>
          )}
        </div>
        {!zone
          ? kinds.map((kind) => {
              const zs = list.filter((z) => z.kind === kind)
              return (
                zs.length > 0 && (
                  <div key={kind}>
                    <h3 className="subHead">
                      {kind === 'Basic' ? 'Letter zones' : kind} ({zs.length})
                    </h3>
                    {zs.map((z) => (
                      <button className="locationRow" key={z.id} onClick={() => choose(z.id)}>
                        <ZoneBadge zone={z} />
                        <strong>{z.name || 'Zone ' + z.code}</strong>
                        <span>{plural(z.aisles.length, 'aisle')}</span>
                        <span className="zonePercent">
                          {percentage(z.complete, z.aisles.length)}% complete
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                )
              )
            })
          : aisles?.map((a) => {
              const code = zone.code + a.n
              return (
                <div className="aisle" key={a.id}>
                  <div className="inline">
                    <button
                      className="locationRow"
                      aria-expanded={a.id === expanded}
                      onClick={() => expand(a.id === expanded ? '' : a.id)}
                    >
                      {a.id === expanded ? <ChevronDown /> : <ChevronRight />}
                      <strong>{code}</strong>
                      <span>{plural(a.sections, 'section')}</span>
                      <span>{plural(a.features.length, 'feature')}</span>
                    </button>
                    <button className="icon" aria-label={'Edit ' + code} onClick={() => setEditing(a)}>
                      <Pencil />
                    </button>
                    <button className="icon danger" aria-label={'Delete ' + code} onClick={() => ask(a)}>
                      <Trash2 />
                    </button>
                  </div>
                  {a.id === expanded && (
                    <div className="stack pad aisleDetail">
                      <div className="wrap">
                        <button className="btn small" onClick={() => edit(newTask({ [a.id]: [] }))}>
                          <Plus />
                          New task for {code}
                        </button>
                        <button className="link" onClick={() => navigate('Tasks', code)}>
                          <ListChecks />
                          View tasks
                        </button>
                      </div>
                      <small>Pick a section or feature to create a task there.</small>
                      {[series(a.sections), a.features].map(
                        (numbers, i) =>
                          numbers.length > 0 && (
                            <div className="wrap" key={i}>
                              <b>{i ? 'Features' : 'Sections'}</b>
                              {numbers.map((n) => (
                                <button
                                  className="chip"
                                  key={n}
                                  onClick={() => edit(newTask({ [a.id]: [n] }))}
                                >
                                  {code}-{n}
                                </button>
                              ))}
                            </div>
                          ),
                      )}
                    </div>
                  )}
                </div>
              )
            })}
        {!(zone ? aisles?.length : list.length) && (
          <Empty title={query ? 'No matches' : zone ? 'No aisles yet' : 'Start with a zone'}>
            <button className="link" onClick={() => setEditing(zone ? 'new' : 'create')}>
              <Plus />
              {zone ? 'Add aisles' : 'New zone'}
            </button>
          </Empty>
        )}
      </section>
      {editing && (
        <ZoneEditor
          zone={editing === 'create' ? undefined : plan.zones.find((z) => z.id === selected)}
          aisle={editing === 'zone' || editing === 'create' ? undefined : editing}
          added={choose}
          close={() => setEditing(undefined)}
        />
      )}
      {remove && zone && (
        <Confirm
          title={
            remove === 'zone' ? 'Delete zone ' + zone.code + '?' : 'Delete ' + zone.code + remove.n + '?'
          }
          close={() => ask(undefined)}
          ok={erase}
          disabled={!!used.length}
        >
          {used.length ? (
            <Alert
              msg={plural(used.length, 'task') + ' still linked. Reassign or delete that work first.'}
            />
          ) : (
            <>
              This will remove {plural(affected.length, 'aisle')} and all associated sections and
              features.
              {notes > 0 && (
                <Alert msg={plural(notes, 'tour note') + ' will also be permanently deleted.'} />
              )}
            </>
          )}
        </Confirm>
      )}
    </>
  )
}
