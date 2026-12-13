import { useEffect, useRef, useState } from 'react'

import { readJson, writeJson } from '@/lib/storage'

/**
 * One entry for every live log ever opened (duel or match), keyed
 * `<league>:<duel>:<matchday>` or `<league>:match:<matchId>`, valued by the newest `seq` seen.
 */
const STORAGE_KEY = 'litbase.duelLive.lastSeen.v1'

/**
 * How many markers are kept. A matchday's duels are a handful, and a marker is
 * worth nothing once its matchday is over — so the oldest go first.
 */
const KEEP = 40

type Markers = Record<string, number>

function read(key: string): number | undefined {
  const value = readJson<Markers>(STORAGE_KEY)?.[key]
  return typeof value === 'number' ? value : undefined
}

function write(key: string, seq: number): void {
  const markers = { ...readJson<Markers>(STORAGE_KEY) }
  // Re-inserted at the end, so insertion order is recency.
  delete markers[key]
  markers[key] = seq
  const keys = Object.keys(markers)
  for (const stale of keys.slice(0, Math.max(0, keys.length - KEEP))) {
    delete markers[stale]
  }
  writeJson(STORAGE_KEY, markers)
}

/**
 * **The newest row the reader has seen**, for the "seit du weg warst" divider.
 *
 * Read once when the tab opens and **held still while it is being read**: a
 * marker that advanced under the reader would sweep the divider away the
 * moment anything new arrived, which is exactly when it is worth having.
 *
 * It advances at the two moments the reader stops looking — **the tab is left**
 * (unmount) and **the document is hidden** (another app, another browser tab,
 * the phone locked). Coming back to a hidden document re-reads it, so the
 * divider then marks what happened while the screen was off.
 */
export function useLiveLastSeen(
  key: string,
  newestSeq: number | undefined,
): number | undefined {
  const [lastSeen, setLastSeen] = useState(() => read(key))

  const newest = useRef(newestSeq)
  useEffect(() => {
    newest.current = newestSeq
  }, [newestSeq])

  useEffect(() => {
    const save = () => {
      if (newest.current !== undefined) write(key, newest.current)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save()
      else setLastSeen(read(key))
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      save()
    }
  }, [key])

  return lastSeen
}
