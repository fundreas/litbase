/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}/performance` — a player's
 * matches season by season, **the current season as it stood at the
 * instant**.
 *
 * Each entry of the current season is one match. One the instant has not
 * seen kick off reads as a future fixture does (no `p`, `mp`, `k` or score,
 * `st` and `mdst` 0); one in progress reads as the live payload was observed
 * to (`p` absent, `mp` `0'`, `mdst` 1, its score cut from the match feed).
 * `cur` marks the last matchday that had started, and the season figures
 * every entry repeats (`tp`, `ap`) give back what the later matches added.
 *
 * `st` on a running match is left as the payload has it — a start (`5`) or a
 * substitute's appearance (`3`) — because the live value was never captured;
 * it can reveal that a player came on later.
 */

import type {
  PlayerPerformanceMatch,
  PlayerPerformanceResponse,
} from '@/api/types'

import {
  averageOf,
  isUnplayedAt,
  lastStartedMatchday,
  scoredMatchesAt,
  seasonDeltaAfter,
} from '../derive'
import { matchPhaseOf } from '../matchClock'
import { defineRewinder, type RewindContext } from '../registry'
import { matchAt, scoreOf } from './matchDetails'

const MDST_UPCOMING = 0
const MDST_RUNNING = 1

export const playerPerformanceRewinder =
  defineRewinder<PlayerPerformanceResponse>({
    name: 'Spielerleistung',
    pattern:
      /^\/v4\/leagues\/(?<leagueId>[^/]+)\/players\/(?<playerId>[^/]+)\/performance$/,
    rewind: (raw, ctx) => rewindPlayerPerformance(raw, ctx),
  })

export async function rewindPlayerPerformance(
  raw: PlayerPerformanceResponse,
  ctx: RewindContext,
): Promise<PlayerPerformanceResponse> {
  const seasons = raw.it ?? []
  const season = seasons.at(-1)
  if (season === undefined) return raw

  const realNow = Date.now()
  const delta = seasonDeltaAfter(raw, ctx.instant, realNow)
  const scored = scoredMatchesAt(raw, ctx.instant, realNow)
  const current = lastStartedMatchday(await ctx.fixtures(), ctx.instant)

  const rewindEntry = async (
    entry: PlayerPerformanceMatch,
  ): Promise<PlayerPerformanceMatch> => {
    const totals = {
      tp: entry.tp === undefined ? undefined : entry.tp - delta.points,
      ap:
        entry.tp === undefined
          ? entry.ap
          : averageOf(entry.tp - delta.points, scored),
      cur: entry.day === current,
    }
    if (!isUnplayedAt(entry, ctx.instant, realNow))
      return { ...entry, ...totals }
    const phase = matchPhaseOf(entry.md, ctx.instant)
    if (phase?.status !== 'running') {
      return {
        ...entry,
        ...totals,
        p: undefined,
        mp: undefined,
        k: undefined,
        st: 0,
        mdst: MDST_UPCOMING,
        t1g: undefined,
        t2g: undefined,
      }
    }
    const score = scoreOf(await matchAt(ctx, entry.mi))
    return {
      ...entry,
      ...totals,
      p: undefined,
      mp: "0'",
      k: [],
      mdst: MDST_RUNNING,
      t1g: score?.home,
      t2g: score?.away,
    }
  }

  return {
    ...raw,
    it: [
      ...seasons.slice(0, -1),
      { ...season, ph: await Promise.all((season.ph ?? []).map(rewindEntry)) },
    ],
  }
}
