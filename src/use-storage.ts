import { useEffect, useRef, useState } from 'react'
import { persist, type Images, type Workspace } from './storage'
import type { Catalog } from './model'

// Start the first note write immediately. While IndexedDB is busy, retain just the
// newest snapshot, which includes all edits since the last acknowledgement.
export function useStorage(initial: Workspace, onFailure: (error: unknown) => void) {
  const disk = useRef(initial)
  const pending = useRef<Catalog | null>(null)
  const running = useRef<Promise<boolean> | null>(null)
  const [noteState, setState] = useState<'saved' | 'saving' | 'failed'>('saved')
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (pending.current) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  async function writeNotes() {
    setState('saving')
    try {
      while (pending.current) {
        const next = pending.current
        disk.current = await persist(disk.current, next)
        if (pending.current === next) pending.current = null
      }
      setState('saved')
      return true
    } catch (e) {
      setState('failed')
      onFailure(e)
      return false
    } finally {
      running.current = null
    }
  }
  function autosave(data: Catalog) {
    pending.current = data
    running.current ??= writeNotes()
  }
  async function store(data: Catalog, images?: Images) {
    if (pending.current && !(await (running.current ??= writeNotes()))) return
    disk.current = await persist(disk.current, data, images)
    return disk.current
  }
  return { noteState, autosave, store }
}
