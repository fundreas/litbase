import type { DuelLog } from '@/lib/duelLive/types'

/** Where the "seit du weg warst" divider goes, and what it says. */
export interface SinceLastVisit {
  /**
   * Index into the newest-first {@link DuelLog.rows} of the **first row
   * already seen** — the divider is drawn directly above it, under everything
   * that is new. Equal to `rows.length` when every row is new.
   */
  index: number
  /** Each side's points since the reader was last here, in side order. */
  swing: number[]
}

/**
 * **What happened while the reader was away**, split off a log at the newest
 * `seq` they had seen.
 *
 * `undefined` when there is nothing to say: no marker (a first visit), or no
 * row newer than it. The swing is the score now minus the score at the
 * marker, both off the log's own backwards-derived series, so it agrees with
 * the rows it sits between — and a reversal that landed while away counts,
 * though it drew no row.
 */
export function sinceLastVisit(
  log: DuelLog,
  lastSeenSeq: number | undefined,
): SinceLastVisit | undefined {
  if (lastSeenSeq === undefined) return undefined

  const index = log.rows.findIndex((row) => row.seq <= lastSeenSeq)
  const firstSeen = index === -1 ? log.rows.length : index
  if (firstSeen === 0) return undefined

  const now = log.series.at(-1)?.score ?? log.baseline
  let then = log.baseline
  for (const point of log.series) {
    if (point.seq > lastSeenSeq) break
    then = point.score
  }

  return {
    index: firstSeen,
    swing: now.map((value, side) => value - (then[side] ?? 0)),
  }
}
