/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}` — a player's page, **its
 * matchday figures as they stood at the instant**.
 *
 * Rebuilt from the player's raw [performance](./playerPerformance.ts), which
 * has every match of the season:
 *
 *  - **`ph`** — the last five matchdays' points, newest first, anchored on
 *    `day` (the payload carries a five-day window, not the season). Rebuilt
 *    for the last matchday that had started by the instant; a matchday whose
 *    match is not over reads `{ hp: false }`, as it does live.
 *  - **`tp`, `ap`, `g`, `a`, `y`, `r`, `sec`** — the season figures, less
 *    what the later matches added. `sec` is given back a whole minute per
 *    minute played, so it can sit up to a minute per match off the exact
 *    value.
 *  - **`mdsum`** — the three fixtures from that matchday on, with the score
 *    the instant had reached.
 *
 * Market value, status, owner and lineup probability are today's.
 */

import type {
  PlayerDetailResponse,
  PlayerFixtureSummary,
  PlayerMatchdayPoints,
  PlayerPerformanceMatch,
} from '@/api/types'

import {
  averageOf,
  currentSeason,
  isUnplayedAt,
  lastStartedMatchday,
  readPerformance,
  scoredMatchesAt,
  seasonDeltaAfter,
} from '../derive'
import { matchPhaseOf } from '../matchClock'
import { defineRewinder, type RewindContext } from '../registry'
import { matchAt, scoreOf } from './matchDetails'

/** How many matchdays `ph` carries — observed five on every player. */
const PH_WINDOW = 5

const MDST = { UPCOMING: 0, RUNNING: 1, FINISHED: 2 } as const

export const playerRewinder = defineRewinder<PlayerDetailResponse>({
  name: 'Spieler',
  pattern: /^\/v4\/leagues\/(?<leagueId>[^/]+)\/players\/(?<playerId>[^/]+)$/,
  async rewind(raw, ctx, request) {
    const leagueId = request.route.leagueId ?? ''
    const playerId = request.route.playerId ?? raw.i
    const [perf, fixtures] = await Promise.all([
      readPerformance(ctx, leagueId, playerId),
      ctx.fixtures(),
    ])
    const day = lastStartedMatchday(fixtures, ctx.instant)
    if (day === undefined) return raw

    const realNow = Date.now()
    const matches = [...(currentSeason(perf)?.ph ?? [])].sort(
      (a, b) => a.day - b.day,
    )
    const byDay = new Map(matches.map((entry) => [entry.day, entry]))
    const delta = seasonDeltaAfter(perf, ctx.instant, realNow)
    const tp = (raw.tp ?? 0) - delta.points

    const ph: PlayerMatchdayPoints[] = []
    const width = Math.min(raw.ph?.length ?? PH_WINDOW, day)
    for (let d = day; d > day - width; d -= 1) {
      const entry = byDay.get(d)
      ph.push(
        entry === undefined ||
          isUnplayedAt(entry, ctx.instant, realNow) ||
          entry.p === undefined ||
          entry.p === null
          ? { hp: false }
          : { hp: true, p: entry.p },
      )
    }

    const summaries = await Promise.all(
      [day, day + 1, day + 2]
        .map((d) => byDay.get(d))
        .filter((entry): entry is PlayerPerformanceMatch => entry !== undefined)
        .map((entry) => summaryAt(entry, day, ctx)),
    )

    return {
      ...raw,
      day,
      ph,
      tp: raw.tp === undefined && tp === 0 ? undefined : tp,
      ap:
        raw.ap === undefined && tp === 0
          ? undefined
          : averageOf(tp, scoredMatchesAt(perf, ctx.instant, realNow)),
      g: less(raw.g, delta.goals),
      a: less(raw.a, delta.assists),
      y: less(raw.y, delta.yellows),
      r: less(raw.r, delta.reds),
      sec: less(raw.sec, delta.minutes * 60),
      mdsum: summaries,
    }
  },
})

/** A season count less what the later matches added; absent stays absent. */
function less(value: number | undefined, by: number): number | undefined {
  return value === undefined ? undefined : Math.max(0, value - by)
}

async function summaryAt(
  entry: PlayerPerformanceMatch,
  current: number,
  ctx: RewindContext,
): Promise<PlayerFixtureSummary> {
  const phase = matchPhaseOf(entry.md, ctx.instant)
  const base: PlayerFixtureSummary = {
    t1: entry.t1,
    t2: entry.t2,
    day: entry.day,
    md: entry.md,
    cur: entry.day === current,
    mdln: `Spieltag ${String(entry.day)}`,
    t1im: entry.t1im,
    t2im: entry.t2im,
  }
  if (phase?.status === 'finished') {
    return { ...base, t1g: entry.t1g, t2g: entry.t2g, mdst: MDST.FINISHED }
  }
  if (phase?.status === 'running') {
    const score = scoreOf(await matchAt(ctx, entry.mi))
    return {
      ...base,
      t1g: score?.home ?? 0,
      t2g: score?.away ?? 0,
      mdst: MDST.RUNNING,
    }
  }
  return { ...base, t1g: 0, t2g: 0, mdst: MDST.UPCOMING }
}
