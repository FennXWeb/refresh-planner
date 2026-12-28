import { useState } from 'react'
import {
  Check,
  Download,
  FileInput,
  FileSpreadsheet,
  FolderOpen,
  Layers3,
  ShieldCheck,
} from 'lucide-react'
import { keyDate, plural, zoneNoteCount, type Catalog, type Plan } from './model'
import { download, exportPlans, importPlans, type Images } from './storage'
import { mergeNotes, notesCsv, parseNotesCsv, type NoteChange } from './notes-csv'
import { Alert, Modal, usePlan } from './ui'

const choices = [
  { id: 'plan', title: 'Current plan', icon: FolderOpen },
  { id: 'all', title: 'All plans', icon: Layers3 },
  { id: 'notes', title: 'Tour notes', icon: FileSpreadsheet },
] as const
type Kind = (typeof choices)[number]['id']
type Preview =
  { format: 'backup'; data: Catalog & { images: Images } } | { format: 'notes'; rows: NoteChange[] }
function stats(plans: Plan[]) {
  const zones = plans.flatMap((p) => p.zones)
  return [
    plural(zones.length, 'zone'),
    plural(
      zones.reduce((n, z) => n + z.aisles.length, 0),
      'aisle',
    ),
    plural(
      plans.reduce((n, p) => n + p.tasks.length, 0),
      'task',
    ),
    plural(
      zones.reduce((n, z) => n + zoneNoteCount(z), 0),
      'tour note',
    ),
  ].join(' · ')
}
export function DataTools({
  data,
  commit,
  close,
  notes,
  initialZone,
}: {
  initialZone: string
  data: Catalog
  commit: (c: Catalog, msg: string, images?: Images) => Promise<boolean>
  close: () => void
  notes: boolean
}) {
  const { plan, save, busy } = usePlan()
  const [importing, swap] = useState(false)
  const [kind, select] = useState<Kind>(notes ? 'notes' : 'plan')
  const [blanks, include] = useState(false)
  const [replace, allow] = useState(false)
  const [preview, show] = useState<Preview>()
  const [loading, load] = useState(false),
    [error, report] = useState(''),
    [message, info] = useState('')
  const waiting = busy || loading
  const [zone, selectZone] = useState(initialZone)
  const scope = zone ? plan.zones.filter((z) => z.id === zone) : plan.zones
  const noteTotal = scope.reduce((n, z) => n + zoneNoteCount(z), 0)
  const conflicts = preview?.format === 'notes' ? preview.rows.filter((row) => row.conflict).length : 0
  const count = preview?.format === 'notes' ? preview.rows.length - (replace ? 0 : conflicts) : 0
  function reset() {
    report('')
    info('')
    show(undefined)
    allow(false)
  }
  async function saveFile() {
    reset()
    load(true)
    try {
      if (kind === 'notes') {
        download(
          new Blob([notesCsv({ ...plan, zones: scope }, blanks)], { type: 'text/csv;charset=utf-8' }),
          'refresh-notes-' + keyDate() + '.csv',
        )
      } else await exportPlans({ current: plan.id, plans: kind === 'all' ? data.plans : [plan] })
      info('File prepared. Check your browser downloads.')
    } catch {
      report('Unable to export. Check available memory and try again.')
    } finally {
      load(false)
    }
  }
  async function readFile(file: File) {
    reset()
    load(true)
    const csv = file.name.toLowerCase().endsWith('.csv')
    try {
      if (csv) show({ format: 'notes', rows: parseNotesCsv(plan, await file.text()) })
      else
        show({
          format: 'backup',
          data: await importPlans(
            file,
            data.plans.map((p) => p.name),
          ),
        })
    } catch (e) {
      report(
        csv && e instanceof Error
          ? e.message
          : 'Could not read this backup. Choose a valid Refresh JSON file.',
      )
    } finally {
      load(false)
    }
  }
  async function apply() {
    if (!preview) return
    if (preview.format === 'backup') {
      const { plans, current, images } = preview.data
      if (
        await commit(
          { current, plans: [...data.plans, ...plans] },
          plural(plans.length, 'plan') + ' imported',
          images,
        )
      )
        close()
    } else if (
      count &&
      (await save(mergeNotes(plan, preview.rows, replace), plural(count, 'note') + ' imported'))
    )
      close()
  }
  return (
    <Modal title="Import / export data" close={close} wide>
      <div className="stack pad transfer">
        <div className="switcher">
          {['Export', 'Import'].map((name, i) => (
            <button
              key={name}
              disabled={waiting}
              aria-pressed={importing === !!i}
              onClick={() => {
                reset()
                swap(!!i)
              }}
            >
              {i ? <FileInput /> : <Download />}
              {name}
            </button>
          ))}
        </div>
        {!importing ? (
          <>
            <div className="stack compact">
              {choices.map(({ id, title, icon: Icon }) => (
                <button
                  key={id}
                  disabled={waiting}
                  className="outputChoice"
                  aria-pressed={id === kind}
                  onClick={() => {
                    reset()
                    select(id)
                  }}
                >
                  <span className="tileIcon">
                    <Icon />
                  </span>
                  <span>
                    <strong>
                      {title} <b>{id === 'notes' ? 'CSV' : 'JSON'}</b>
                    </strong>
                    <small>
                      {id === 'plan'
                        ? plan.name + ' · ' + stats([plan])
                        : id === 'all'
                          ? plural(data.plans.length, 'plan') + ' · ' + stats(data.plans)
                          : plural(noteTotal, 'note') +
                            ' in ' +
                            (zone ? 'Zone ' + scope[0]?.code : plan.name)}
                    </small>
                  </span>
                  <span className="radioMark">{kind === id && <Check />}</span>
                </button>
              ))}
            </div>
            {kind === 'notes' ? (
              <>
                <label>
                  Export zone
                  <select
                    value={zone}
                    onChange={(e) => {
                      info('')
                      selectZone(e.target.value)
                    }}
                  >
                    <option value="">All zones</option>
                    {plan.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        Zone {z.code}
                        {z.name ? ' · ' + z.name : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="inline">
                  <input type="checkbox" checked={blanks} onChange={(e) => include(e.target.checked)} />
                  Include empty sections and features
                </label>
                <small>
                  One row per location. Edit the Note column in a spreadsheet and import the CSV back
                  into the same layout.
                </small>
              </>
            ) : (
              <small>
                Includes locations, tasks, photos, tour notes and your place in each zone. You can
                restore this file in another browser.
              </small>
            )}
            <button
              className="btn primary"
              disabled={
                waiting ||
                (kind === 'notes' && !(blanks ? scope.some((z) => z.aisles.length) : noteTotal))
              }
              onClick={saveFile}
            >
              <Download />
              {kind === 'notes' ? 'Export notes CSV' : 'Export backup'}
            </button>
          </>
        ) : (
          <>
            <div className="stack compact explanation">
              <h3>Choose a local file</h3>
              <p>
                JSON backups create separate plans. CSV imports use the Location and Note columns to
                update <strong>{plan.name}</strong>.
              </p>
              <label className="btn attach">
                <FileInput />
                {preview ? 'Choose another file' : 'Choose JSON or CSV'}
                <input
                  type="file"
                  disabled={waiting}
                  accept=".json,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void readFile(file)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            {preview?.format === 'backup' && (
              <div className="stack compact">
                <h3>{plural(preview.data.plans.length, 'plan')} ready to import</h3>
                <div className="previewList">
                  {preview.data.plans.map((p) => (
                    <div key={p.id}>
                      <strong>{p.name}</strong>
                      <small>{stats([p])}</small>
                    </div>
                  ))}
                </div>
                <small>
                  Existing plans stay unchanged. The active plan from the backup opens after import.
                </small>
              </div>
            )}
            {preview?.format === 'notes' && (
              <div className="stack compact">
                <h3>
                  {plural(count, 'note')} to import into {plan.name}
                </h3>
                <div className="previewList">
                  {preview.rows.map((r) => (
                    <div key={r.label}>
                      <strong>
                        {r.label}
                        {r.conflict && (replace ? ' · Replace' : ' · Skip existing')}
                      </strong>
                      <small>{r.note}</small>
                    </div>
                  ))}
                </div>
                {conflicts > 0 && (
                  <label className="inline">
                    <input type="checkbox" checked={replace} onChange={(e) => allow(e.target.checked)} />
                    Replace {plural(conflicts, 'existing note')} with the CSV text
                  </label>
                )}
                <small>Blank and unchanged rows are ignored. Tour progress stays the same.</small>
              </div>
            )}
            {preview && (
              <button
                disabled={waiting || (preview.format === 'notes' && !count)}
                className="btn primary"
                onClick={apply}
              >
                <FileInput />
                {preview.format === 'backup'
                  ? preview.data.plans.length === 1
                    ? 'Import as new plan'
                    : 'Import as new plans'
                  : 'Import notes'}
              </button>
            )}
          </>
        )}
        {loading && <small role="status">Processing on this device…</small>}
        {message && (
          <div className="success" role="status">
            <Check />
            {message}
          </div>
        )}
        <Alert msg={error} />
        <div className="inline muted transferNotice">
          <ShieldCheck />
          Files stay on this device. Exports are unencrypted. Choose an approved local folder without
          cloud sync.
        </div>
      </div>
    </Modal>
  )
}
