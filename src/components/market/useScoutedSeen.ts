import { useCallback, useRef, useState } from 'react'

import { readJson, writeJson } from '@/lib/storage'

const storageKey = (leagueId: string) => `litbase.scouted.seen.${leagueId}`

/**
 * **Which marked players were on the market the last time this list was
 * opened** — the memory the tab's badge is measured against.
 *
 * Nothing on Kickbase's side records when a reader last looked at anything, so
 * "seit du zuletzt geschaut hast" can only be kept here. What is stored is the
 * **set of ids that were listed**, not a timestamp: a listing is a thing that
 * comes and goes, and a player who was already on the market an hour ago is
 * not news now even though the market has turned over twice since.
 *
 * `undefined` means *nothing is remembered yet* — a first visit, or storage
 * that cannot be read — and is deliberately distinct from an empty set. It is
 * what stops the badge greeting a new reader with their whole list; see
 * [`newlyOnMarket`](./scoutedList.ts).
 */
export function useScoutedSeen(leagueId: string): {
  /** The ids listed at the last visit, or `undefined` if there was none. */
  seen: ReadonlySet<string> | undefined
  /** Record what is listed now. Safe to call on every render. */
  remember: (ids: readonly string[]) => void
} {
  /*
   * Read once and then held, rather than re-read after each write: the badge
   * must go on being measured against what was listed at the *last* visit for
   * as long as this visit lasts, or opening the list would erase the very
   * marks that brought you to it. {@link remember} writes through to storage
   * and leaves this alone.
   */
  const [seen] = useState<ReadonlySet<string> | undefined>(() => {
    const stored = readJson<string[]>(storageKey(leagueId))
    return stored === null ? undefined : new Set(stored)
  })

  /* What has been written this visit, so a list that re-renders twenty times
     while its market poll ticks does not write twenty times. */
  const written = useRef<string | null>(null)

  const remember = useCallback(
    (ids: readonly string[]) => {
      const next = [...ids].sort().join(',')
      if (written.current === next) return
      written.current = next
      writeJson(storageKey(leagueId), [...ids])
    },
    [leagueId],
  )

  return { seen, remember }
}
