/**
 * `GET /v4/leagues/{leagueId}/managers/{userId}/performance` — a manager's
 * matchday totals, season by season, **as they stood at the instant**.
 *
 * Observed shape: one entry per matchday from the second on (`mdp` present up
 * to the next matchday, which reads `0`, absent after), `cur` on the last one
 * that had started, and season figures `tp` = Σ `mdp` and `ap` = `tp` over the
 * matchdays up to `cur`, rounded (1056 over 11 reads 96).
 *
 * At the instant: the current matchday's `mdp` is derived the way the
 * [ranking](./ranking.ts)'s is — the eleven of that day's ranking, cut — the
 * one after it reads `0`, later ones lose `mdp`, and `tp`/`ap` are summed
 * again. `tw` and the season's `mdw` (matchday wins) are given back for the
 * matchdays the instant takes away; `pl` is left as it is.
 */

import type {
  ManagerPerformanceResponse,
  ManagerPerformanceSeason,
  RankingResponse,
} from '@/api/types'

import {
  averageOf,
  lastStartedMatchday,
  managerPointsAt,
  matchdayStatusAt,
} from '../derive'
import { defineRewinder } from '../registry'

export const managerPerformanceRewinder =
  defineRewinder<ManagerPerformanceResponse>({
    name: 'Managerleistung',
    pattern:
      /^\/v4\/leagues\/(?<leagueId>[^/]+)\/managers\/(?<userId>[^/]+)\/performance$/,
    async rewind(raw, ctx, request) {
      const leagueId = request.route.leagueId ?? ''
      const userId = request.route.userId ?? ''
      const fixtures = await ctx.fixtures()
      const current = lastStartedMatchday(fixtures, ctx.instant)
      const seasons = raw.it ?? []
      const season = seasons.at(-1)
      if (season === undefined || current === undefined) return raw

      const status = matchdayStatusAt(fixtures, current, ctx.instant)
      let currentPoints: number | undefined
      if (status === 'running') {
        const ranking = await ctx.read<RankingResponse>(
          `/v4/leagues/${leagueId}/ranking`,
          { dayNumber: current },
        )
        const user = ranking.us?.find((entry) => entry.i === userId)
        currentPoints =
          user === undefined
            ? undefined
            : await managerPointsAt(ctx, leagueId, user, current)
      }

      let lostWins = 0
      const it = (season.it ?? []).map((entry) => {
        const isSettled =
          entry.day < current ||
          (entry.day === current && status === 'finished')
        if (isSettled) return { ...entry, cur: entry.day === current }
        if (entry.tw) lostWins += 1
        return {
          ...entry,
          cur: entry.day === current,
          tw: false,
          mdp:
            entry.day === current
              ? currentPoints
              : entry.day === current + 1
                ? 0
                : undefined,
        }
      })
      const counted = it.filter(
        (entry) => entry.day <= current && entry.mdp !== undefined,
      )
      const tp = counted.reduce((sum, entry) => sum + (entry.mdp ?? 0), 0)

      const rewound: ManagerPerformanceSeason = {
        ...season,
        it,
        tp,
        ap: averageOf(tp, counted.length),
        mdw: Math.max(0, season.mdw - lostWins),
      }
      return { ...raw, it: [...seasons.slice(0, -1), rewound] }
    },
  })
