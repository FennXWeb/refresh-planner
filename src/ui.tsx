import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronRight, MapPin, Plus, Search, TriangleAlert, X } from 'lucide-react'
import {
  assignees,
  featureOptions,
  keepTour,
  kinds,
  locations,
  parseNumbers,
  plural,
  readFeatures,
  resizeFeatures,
  series,
  slots,
  uid,
  type Aisle,
  type Plan,
  type Targets,
  type Task,
  type Zone,
} from './model'
import { readPhoto, type Images } from './storage'

export type Page = 'Overview' | 'Tasks' | 'Locations' | 'Tour' | 'Printouts'
export type Planner = {
  plan: Plan
  all: ReturnType<typeof locations>
  today: string
  save: (next: Plan, msg: string, images?: Images) => Promise<boolean>
  navigate: (page: Page, filter?: string) => void
  edit: (task?: Task) => void
  view: (task: Task) => void
  print: (ids?: string[]) => void
  update: (t: Task, message: string) => Promise<boolean>
  zone: (id: string) => void
  saveZone: (zone: Zone) => void
  noteState: 'saved' | 'saving' | 'failed'
  dataTools: (notes?: boolean, zoneId?: string) => void
  busy: boolean
}
export const Context = createContext<Planner>(null!)
export const usePlan = () => useContext(Context)
export function AssigneeField({ value, change }: { value: string; change: (input: string) => void }) {
  const { plan } = usePlan()
  const id = useId()
  const names = assignees(value)
  const prefix = value.slice(0, value.lastIndexOf(',') + 1)
  const selected = assignees(prefix).map(n => n.toLowerCase())
  const known = assignees([...plan.tasks.map(t => t.owner), plan.tourDefaults?.owner].join(','))
  return (
    <div className="field">
      <label htmlFor={id}>Assigned to</label>
      <input
        id={id}
        list={id + '-people'}
        aria-describedby={id + '-hint'}
        placeholder="Unassigned"
        autoComplete="off"
        maxLength={500}
        value={value}
        onChange={e => change(e.target.value)}
      />
      <datalist id={id + '-people'}>
        {known.sort().filter(n => !selected.includes(n.toLowerCase())).map(n => (
          <option key={n} value={(prefix ? prefix + ' ' : '') + n} />
        ))}
      </datalist>
      <small id={id + '-hint'}>
        {names.length > 1 ? names.length + ' people · ' : ''}Separate names with commas.
      </small>
    </div>
  )
}
export function Modal({
  children,
  title,
  close,
  wide = false,
}: {
  children: ReactNode
  title: string
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
    >
      <div className="modalHead">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Actions({ close, children }: { close: () => void; children: ReactNode }) {
  return (
    <div className="actions">
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
      {children}
    </div>
  )
}
export function Alert({ msg }: { msg: string }) {
  return msg ? (
    <div className="warning" role="alert">
      <TriangleAlert size={18} />
      {msg}
    </div>
  ) : null
}
export function Confirm({
  title,
  children,
  close,
  ok,
  disabled,
}: {
  title: string
  children: ReactNode
  close: () => void
  ok: () => void
  disabled?: boolean
}) {
  return (
    <Modal title={title} close={close}>
      <div className="pad">{children}</div>
      <Actions close={close}>
        <button className="btn red" disabled={disabled} onClick={ok}>
          Delete
        </button>
      </Actions>
    </Modal>
  )
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="emptyArt">
        <Check size={25} />
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string
  set: (s: string) => void
  placeholder: string
}) {
  return (
    <label className="search">
      <Search />
      <input
        autoComplete="off"
        type="search"
        aria-label={placeholder}
        value={value}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
export function Photo({ id, blob }: { id: string; blob?: Blob }) {
  const [url, set] = useState('')
  useEffect(() => {
    let active = true,
      src = ''
    Promise.resolve(blob || readPhoto(id))
      .then((data) => {
        if (active && data) {
          src = URL.createObjectURL(data)
          set(src)
        }
      })
      .catch(() => set(''))
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [id, blob])
  return url ? <img src={url} alt="Task attachment" /> : <span className="muted">Photo</span>
}
export function ZoneBadge({ zone }: { zone: Zone }) {
  return <span className={'zoneBadge tone' + ((zone.code.charCodeAt(0) - 65) % 6)}>{zone.code}</span>
}
export function ZoneEditor({
  zone,
  aisle,
  close,
  added,
}: {
  zone?: Zone
  aisle?: Aisle | 'new'
  close: () => void
  added?: (id: string) => void
}) {
  const { plan, save, busy } = usePlan()
  const [code, setCode] = useState(zone?.code || ''),
    [name, setName] = useState(zone?.name || '')
  const [kind, setKind] = useState(zone?.kind || kinds[0]),
    [error, setError] = useState('')
  const existing = aisle && aisle !== 'new' ? aisle : undefined
  const [numbers, setNumbers] = useState(existing ? String(existing.n) : '')
  const [sections, setSections] = useState(String(existing?.sections ?? 10))
  const [featureCount, setFeatureCount] = useState(String(existing?.features.length ?? 1))
  const [features, setFeatures] = useState(existing?.features ?? [100])
  const selected = new Set(features)
  const title = aisle ? (existing ? 'Edit aisle' : 'Add aisles') : zone ? 'Edit zone' : 'New zone'
  async function submit() {
    const list = parseNumbers(numbers)
    if (!aisle) {
      if (!/^[A-Z]{1,5}$/.test(code)) throw Error('Enter a code of 1–5 letters.')
      if (plan.zones.some((z) => z.code === code && z.id !== zone?.id))
        throw Error('This zone code already exists.')
      if (kind !== 'Basic' && !name.trim()) throw Error('Name this specialty zone.')
    } else {
      if (!list.length || (existing && list.length !== 1)) throw Error('Enter an aisle number.')
      const dup = zone!.aisles.find((a) => list.includes(a.n) && a.id !== existing?.id)
      if (dup) throw Error(code + dup.n + ' already exists.')
    }
    const config = { sections: +sections, features: readFeatures(features) }
    if (list.length && !(config.sections + config.features.length))
      throw Error('Add at least one section or feature.')
    if (
      existing &&
      Object.keys(existing.notes ?? {}).some(
        (key) => !slots({ ...existing, ...config }).includes(Number(key)),
      )
    )
      throw Error(
        'A section or feature you’re removing has a tour note. Move or clear that note in Tour first.',
      )
    if (
      existing &&
      plan.tasks.some((t) =>
        t.targets[existing.id]?.some((n) => !slots({ ...existing, ...config }).includes(n)),
      )
    )
      throw Error('A task uses a section or feature that would be removed. Edit that assignment first.')
    const aisles = [
      ...(zone?.aisles || []).filter((a) => a.id !== existing?.id),
      ...list.map((n) => ({ ...existing, id: existing?.id || uid(), n, ...config })),
    ].sort((a, b) => a.n - b.n)
    const updated: Zone = {
      id: zone?.id || uid(),
      code,
      name: name.trim(),
      kind,
      aisles,
      tour: zone && keepTour(zone, aisles),
    }
    const zones = zone
      ? plan.zones.map((z) => (z.id === zone.id ? updated : z))
      : [...plan.zones, updated]
    if (
      await save(
        { ...plan, zones },
        aisle
          ? existing
            ? 'Aisle updated'
            : plural(list.length, 'aisle') + ' added'
          : zone
            ? 'Zone updated'
            : 'Zone created',
      )
    ) {
      added?.(updated.id)
      close()
    }
  }
  return (
    <Modal title={title} close={close}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          void submit().catch((e) => setError(e.message))
        }}
      >
        <div className="stack pad">
          {!aisle ? (
            <>
              <label>
                Zone category
                <select value={kind} onChange={(e) => setKind(e.target.value as Zone['kind'])}>
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {k === 'Basic' ? 'Basic · Letter zone' : 'Specialty · ' + k}
                    </option>
                  ))}
                </select>
              </label>
              <div className="pair codePair">
                <label>
                  Letter code
                  <input
                    autoFocus
                    required
                    value={code}
                    maxLength={5}
                    placeholder={kind === 'Basic' ? 'A' : 'BR'}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                </label>
                <label>
                  Zone name {kind === 'Basic' && '(optional)'}
                  <input
                    value={name}
                    maxLength={60}
                    placeholder={kind === 'Basic' ? 'Grocery' : 'Receiving'}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </div>
            </>
          ) : (
            <div className="inline">
              <ZoneBadge zone={zone!} />
              <strong>{zone?.name || 'Zone ' + code}</strong>
            </div>
          )}
          {(aisle || !zone) && (
            <>
              <label>
                {existing ? 'Aisle number' : 'Aisle numbers' + (!aisle ? ' (optional)' : '')}
                <input
                  autoFocus={!!aisle}
                  value={numbers}
                  maxLength={1000}
                  placeholder={existing ? '1' : '1–12, 15, 20'}
                  onChange={(e) => setNumbers(e.target.value)}
                />
              </label>
              {!existing && <small>Use commas or a range to create several aisles at once.</small>}
              <div className="pair">
                <label>
                  Sections per aisle
                  <input
                    type="number"
                    required
                    min="0"
                    max="99"
                    value={sections}
                    onChange={(e) => setSections(e.target.value)}
                  />
                </label>
                <label>
                  Features per aisle
                  <input
                    type="number"
                    required
                    min="0"
                    max={featureOptions.length}
                    value={featureCount}
                    onChange={(e) => {
                      const { value, valueAsNumber, validity } = e.target
                      setFeatureCount(value)
                      if (validity.valid) setFeatures((prev) => resizeFeatures(prev, valueAsNumber))
                    }}
                  />
                </label>
              </div>
              {features.length > 0 && (
                <div className="field" role="group" aria-label="Feature numbers">
                  Feature numbers
                  <div className="featureNumbers">
                    {features.map((feature, i) => (
                      <select
                        key={i}
                        aria-label={'Feature ' + (i + 1)}
                        value={feature}
                        onChange={(e) => {
                          const next = Number(e.target.value)
                          setFeatures(features.map((n, j) => (i === j ? next : n)))
                        }}
                      >
                        {featureOptions.map((n) =>
                          n === feature || !selected.has(n) ? <option key={n}>{n}</option> : null,
                        )}
                      </select>
                    ))}
                  </div>
                  <small>Choose the numbers on the aisle. You can skip 100 or leave gaps.</small>
                </div>
              )}
            </>
          )}
          <Alert msg={error} />
        </div>
        <Actions close={close}>
          <button className="btn primary" disabled={busy}>
            {existing || (zone && !aisle) ? 'Save changes' : aisle ? 'Add aisles' : 'Create zone'}
          </button>
        </Actions>
      </form>
    </Modal>
  )
}
export function Picker({
  value,
  apply,
  close,
}: {
  value: Targets
  apply: (t: Targets) => void
  close: () => void
}) {
  const { plan, all } = usePlan()
  const [chosen, set] = useState(value),
    [zone, setZone] = useState(''),
    [nums, setNums] = useState(''),
    [parts, setParts] = useState('')
  const [expanded, expand] = useState(''),
    [only, showOnly] = useState(false),
    [create, setCreate] = useState(false)
  let numbers: number[] = [],
    spots: number[] = [],
    error = ''
  try {
    numbers = parseNumbers(nums)
    spots = parseNumbers(parts, 9900)
  } catch (e) {
    error = (e as Error).message
  }
  const filtered = all.filter(
    (a) =>
      (!zone || a.zone === zone) &&
      (!numbers.length || numbers.includes(a.n)) &&
      (!only || chosen[a.id]),
  )
  const matches = filtered.filter((a) => spots.every((n) => slots(a).includes(n)))
  const count = Object.keys(chosen).length
  function select(list: typeof all, replace = false) {
    const next: Targets = replace ? {} : { ...chosen }
    for (const a of list) {
      const prev = next[a.id]
      next[a.id] =
        replace || !spots.length || prev?.length === 0
          ? []
          : [...new Set([...(prev || []), ...spots])].sort((a, b) => a - b)
    }
    set(next)
  }
  function toggle(id: string, n?: number) {
    const next = { ...chosen },
      before = next[id] || []
    if (n) {
      const after = before.includes(n)
        ? before.filter((i) => i !== n)
        : [...before, n].sort((a, b) => a - b)
      if (after.length) next[id] = after
      else delete next[id]
    } else if (next[id]) delete next[id]
    else next[id] = []
    set(next)
  }
  return (
    <Modal title="Choose locations" close={close} wide>
      <div className="stack pad picker">
        <div className="wrap">
          <button className="chip" onClick={() => select(all, true)}>
            All aisles
          </button>
          <button
            className="chip"
            onClick={() =>
              select(
                all.filter((a) => a.kind === 'Basic'),
                true,
              )
            }
          >
            All basic aisles
          </button>
          <button className="link" onClick={() => set({})}>
            Clear
          </button>
          <button className="link push" onClick={() => setCreate(true)}>
            <Plus />
            New zone
          </button>
        </div>
        <div className="pickFilters">
          <label>
            Zone
            <select aria-label="Zone" value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value="">All zones</option>
              {plan.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code} · {z.name || z.kind}
                </option>
              ))}
            </select>
          </label>
          <label>
            Aisle numbers
            <input value={nums} placeholder="1, 3–5" onChange={(e) => setNums(e.target.value)} />
          </label>
          <label>
            Sections / features
            <input value={parts} placeholder="1–3, 100" onChange={(e) => setParts(e.target.value)} />
          </label>
        </div>
        <small>
          Enter all the numbers each aisle must have. Expand a row to pick individual sections or
          features.
        </small>
        <Alert msg={error} />
        <div className="between">
          <label className="inline">
            <input type="checkbox" checked={only} onChange={(e) => showOnly(e.target.checked)} />
            Selected only
          </label>
          <button
            disabled={!matches.length || !!error}
            className="btn small"
            onClick={() => select(matches)}
          >
            Add matches ({error ? 0 : matches.length})
          </button>
        </div>
        <div className="pickerList">
          {(!matches.length || error) && (
            <p className="pad muted">
              {all.length ? 'No matching aisles.' : 'Create a zone with aisles to assign a location.'}
            </p>
          )}
          {!error &&
            matches.map((a) => (
              <div key={a.id} className="pickRow">
                <div className="inline">
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={!!chosen[a.id]}
                      onChange={() => (chosen[a.id] ? toggle(a.id) : select([a]))}
                    />
                    {a.label}
                  </label>
                  <button
                    className="expand"
                    onClick={() => expand(expanded === a.id ? '' : a.id)}
                    aria-expanded={expanded === a.id}
                  >
                    <span>
                      {chosen[a.id]
                        ? chosen[a.id].length
                          ? 'Selected · ' + chosen[a.id].join(', ')
                          : 'Entire aisle'
                        : plural(a.sections, 'section') + ' · ' + plural(a.features.length, 'feature')}
                    </span>
                    {expanded === a.id ? <ChevronDown /> : <ChevronRight />}
                  </button>
                </div>
                {expanded === a.id && (
                  <div className="spots">
                    {[series(a.sections), a.features].map(
                      (group, i) =>
                        group.length > 0 && (
                          <div key={i} className="wrap">
                            <b>{i ? 'Features' : 'Sections'}</b>
                            {group.map((n) => (
                              <button
                                key={n}
                                aria-pressed={chosen[a.id]?.includes(n) || false}
                                className="chip"
                                onClick={() => toggle(a.id, n)}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        ),
                    )}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
      <Actions close={close}>
        <button className="btn primary" onClick={() => apply(chosen)}>
          <MapPin />
          {count ? 'Use ' + plural(count, 'aisle') : 'Use store-wide'}
        </button>
      </Actions>
      {create && (
        <ZoneEditor
          close={() => setCreate(false)}
          added={(id) => {
            setZone(id)
            setNums('')
            setParts('')
            showOnly(false)
          }}
        />
      )}
    </Modal>
  )
}
