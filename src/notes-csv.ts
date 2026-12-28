import { noteLimit, slots, type Plan } from './model.ts'

// Keep cells as text in spreadsheet apps. Double an existing leading apostrophe for round trips.
const sheetPrefix = /^(?:'|[\t\r\n]|\s*[=+\-@＝＋－＠])/u
function encode(value: string) {
  const prefix = sheetPrefix.test(value) ? "'" : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

export function notesCsv(plan: Plan, includeBlanks = false) {
  const rows = ['Location,Note']
  for (const z of plan.zones)
    for (const a of z.aisles)
      for (const n of slots(a)) {
        const value = a.notes?.[n] ?? ''
        if (includeBlanks || value.trim()) rows.push(z.code + a.n + '-' + n + ',' + encode(value))
      }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

function rowsOf(text: string) {
  const rows: string[][] = []
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let row: string[] = [],
    cell = '',
    quoted = false,
    closed = false
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? '\n'
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (source[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (ch === ',' || ch === '\n') {
      row.push(cell)
      cell = ''
      closed = false
      if (ch === '\n') {
        if (row.some((v) => v.trim())) rows.push(row)
        row = []
      }
    } else if (ch === '"' && !cell && !closed) quoted = true
    else if (closed || ch === '"') throw Error('Check the quotation marks in your CSV file.')
    else cell += ch
  }
  if (quoted) throw Error('A quoted field is missing its closing quote.')
  return rows
}

export type NoteChange = { label: string; aisle: string; spot: number; note: string; conflict: boolean }
export function parseNotesCsv(plan: Plan, text: string): NoteChange[] {
  const [header, ...rows] = rowsOf(text)
  if (header?.length !== 2 || header.map((c) => c.trim().toLowerCase()).join(',') !== 'location,note')
    throw Error('Use a CSV with Location and Note columns. Export a blank sheet to get started.')
  const lookup = new Map(plan.zones.flatMap((z) => z.aisles.map((a) => [z.code + a.n, a] as const)))
  const seen = new Set<string>(),
    changes: NoteChange[] = []
  for (const [i, row] of rows.entries()) {
    if (row.length !== 2) throw Error('Expected two columns in record ' + (i + 1) + '.')
    const label = row[0].trim().toUpperCase()
    let note = row[1]
    if (!note.trim()) continue
    if (note.startsWith("'") && sheetPrefix.test(note.slice(1))) note = note.slice(1)
    if (note.length > noteLimit)
      throw Error('Note exceeds ' + noteLimit + ' characters in record ' + (i + 1) + '.')
    const match = /^([A-Z]{1,5}[1-9]\d{0,3})-([1-9]\d{0,3})$/.exec(label)
    const a = match && lookup.get(match[1]),
      spot = Number(match?.[2])
    if (!a || !slots(a).includes(spot))
      throw Error(
        'Unknown location in record ' + (i + 1) + '. Check the selected plan and aisle numbers.',
      )
    if (seen.has(label)) throw Error('More than one note for ' + label + '. Combine them in one row.')
    seen.add(label)
    const previous = a.notes?.[spot]
    if (previous !== note) changes.push({ label, aisle: a.id, spot, note, conflict: !!previous?.trim() })
  }
  if (!changes.length) throw Error('No new or changed notes found. Blank notes are skipped.')
  return changes
}

export function mergeNotes(plan: Plan, changes: NoteChange[], replace: boolean): Plan {
  const patch = new Map<string, Record<number, string>>()
  for (const change of changes) {
    if (change.conflict && !replace) continue
    const notes = patch.get(change.aisle) ?? {}
    notes[change.spot] = change.note
    patch.set(change.aisle, notes)
  }
  return {
    ...plan,
    zones: plan.zones.map((z) => ({
      ...z,
      aisles: z.aisles.map((a) =>
        patch.has(a.id) ? { ...a, notes: { ...a.notes, ...patch.get(a.id) } } : a,
      ),
    })),
  }
}
