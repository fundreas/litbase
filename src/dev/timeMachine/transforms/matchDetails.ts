/**
 * `GET /v4/matches/{matchId}/details` — one match, **as it stood at the
 * instant**: status, minute, score and feed.
 *
 * ## Cutting the feed
 *
 * The feed has no `ei` and is sorted by **`mt` descending** — not by time:
 * the first half's last whistle (`ke` 11, `mt` 48) sorts *above* the second
 * half's kick-off (`ke` 12, `mt` 45). So the half an entry belongs to has to
 * be read from its minute and the two markers:
 *
 *  - `mt` below 45 — first half.
 *  - above the first half's last minute (`ke` 11's `mt`, 48 if absent) —
 *    second half.
 *  - the markers themselves: `ke` 10/11 first half, `ke` 12/13 second; `ke`
 *    26 (added time announced) first half at 45, second at 90.
 *  - a **substitution at 45** (`ke` 8/9) — second half. On matchday 12 these
 *    were the only entries in the ambiguous range, in three of nine matches:
 *    changes made at the break, which arrive with the restart.
 *  - anything else from 45 up to that last minute **is ambiguous**: first-half
 *    stoppage and the second half's opening minutes share it. Taken as the
 *    first half. A goal in the 46th minute of the second half would therefore
 *    appear up to eighteen replayed minutes early here, while the scorer's
 *    player centre — which has `ei` and cuts exactly — still waits. None
 *    occurred on matchday 12; stated rather than solved.
 *
 * ## The score
 *
 * Goals among the kept entries: `ke` 1 for the scorer's side (`tid`), `ke` 2
 * (own goal) for the other. Checked against the captured 3:1 — the whole feed
 * adds up to the payload's own `t1g`/`t2g`.
 */

import type { MatchDetailsResponse, MatchEventItem } from '@/api/types'

import { hasReached, matchPhaseOf, type MatchPhase } from '../matchClock'
import { defineRewinder, type RewindContext } from '../registry'

const KE = {
  GOAL: 1,
  OWN_GOAL: 2,
  SUBSTITUTED_IN: 8,
  SUBSTITUTED_OFF: 9,
  KICK_OFF: 10,
  FIRST_HALF_END: 11,
  SECOND_HALF_START: 12,
  FULL_TIME: 13,
  ADDED_TIME: 26,
} as const

const SECOND_HALF_MINUTE = 45
const DEFAULT_FIRST_HALF_END = 48

/** `mst` while a match runs — the value teamcenter carries for one. */
const MST_RUNNING = 1
const MST_UPCOMING = 0

/** Which half a feed entry belongs to; see the module comment. */
export function halfOfFeedEntry(
  entry: MatchEventItem,
  firstHalfEnd: number,
): 1 | 2 {
  switch (entry.ke) {
    case KE.KICK_OFF:
    case KE.FIRST_HALF_END:
      return 1
    case KE.SECOND_HALF_START:
    case KE.FULL_TIME:
      return 2
    case KE.ADDED_TIME:
      return entry.mt <= SECOND_HALF_MINUTE ? 1 : 2
    case KE.SUBSTITUTED_IN:
    case KE.SUBSTITUTED_OFF:
      if (entry.mt === SECOND_HALF_MINUTE) return 2
      return entry.mt > firstHalfEnd ? 2 : 1
    default:
      if (entry.mt < SECOND_HALF_MINUTE) return 1
      return entry.mt > firstHalfEnd ? 2 : 1
  }
}

/** The feed entries the clock has reached at `phase`, order kept. */
export function cutFeed(
  events: readonly MatchEventItem[],
  phase: MatchPhase,
): MatchEventItem[] {
  if (phase.status === 'finished') return [...events]
  if (phase.status === 'upcoming') return []
  const firstHalfEnd =
    events.find((entry) => entry.ke === KE.FIRST_HALF_END)?.mt ??
    DEFAULT_FIRST_HALF_END
  return events.filter((entry) =>
    hasReached(phase, entry.mt, halfOfFeedEntry(entry, firstHalfEnd)),
  )
}

export interface Score {
  home: number
  away: number
}

/** Goals among `events`, by side. */
export function countGoals(
  events: readonly MatchEventItem[],
  homeTeamId: string,
  awayTeamId: string,
): Score {
  const score = { home: 0, away: 0 }
  for (const entry of events) {
    if (entry.ke !== KE.GOAL && entry.ke !== KE.OWN_GOAL) continue
    const team = String(entry.tid)
    const forHome =
      entry.ke === KE.GOAL ? team === homeTeamId : team === awayTeamId
    if (forHome) score.home += 1
    else score.away += 1
  }
  return score
}

/** The match at `instant` — pure, so it can be tested on a capture. */
export function rewindMatchDetails(
  data: MatchDetailsResponse,
  instant: number,
): MatchDetailsResponse {
  const phase = matchPhaseOf(data.md, instant)
  if (phase === undefined || phase.status === 'finished') return data

  // Team sheets go out about an hour before kick-off, each with its own
  // publication time — so they can be taken back exactly.
  const sheets = {
    t1lp: published(data.ts1, instant) ? data.t1lp : [],
    t1nlp: published(data.ts1, instant) ? data.t1nlp : [],
    ts1: published(data.ts1, instant) ? data.ts1 : undefined,
    t2lp: published(data.ts2, instant) ? data.t2lp : [],
    t2nlp: published(data.ts2, instant) ? data.t2nlp : [],
    ts2: published(data.ts2, instant) ? data.ts2 : undefined,
  }

  if (phase.status === 'upcoming') {
    return {
      ...data,
      ...sheets,
      mst: MST_UPCOMING,
      mt: 0,
      mtd: undefined,
      t1g: undefined,
      t2g: undefined,
      events: [],
    }
  }

  const events = cutFeed(data.events ?? [], phase)
  const score = countGoals(events, String(data.t1), String(data.t2))
  return {
    ...data,
    ...sheets,
    mst: MST_RUNNING,
    mt: phase.minute,
    mtd: String(Math.min(phase.minute, phase.half === 2 ? 90 : 45)),
    t1g: score.home,
    t2g: score.away,
    events,
  }
}

function published(at: string | undefined, instant: number): boolean {
  if (at === undefined) return true
  const time = Date.parse(at)
  return Number.isNaN(time) || time <= instant
}

/**
 * Match `matchId` at the context's instant, read through the raw cache — for
 * the payloads that repeat a score or a player's match events (fixture list,
 * player centre) and must agree with the match page. `undefined` if it cannot
 * be read.
 */
export async function matchAt(
  ctx: RewindContext,
  matchId: string,
): Promise<MatchDetailsResponse | undefined> {
  try {
    const raw = await ctx.read<MatchDetailsResponse>(
      `/v4/matches/${matchId}/details`,
    )
    return rewindMatchDetails(raw, ctx.instant)
  } catch {
    return undefined
  }
}

/** The score of a rewound match, `undefined` before kick-off. */
export function scoreOf(
  match: MatchDetailsResponse | undefined,
): Score | undefined {
  if (match?.t1g === undefined || match.t2g === undefined) return undefined
  return { home: match.t1g, away: match.t2g }
}

export const matchDetailsRewinder = defineRewinder<MatchDetailsResponse>({
  name: 'Spieldetails',
  pattern: /^\/v4\/matches\/(?<matchId>[^/]+)\/details$/,
  rewind: (raw, ctx) => rewindMatchDetails(raw, ctx.instant),
})
