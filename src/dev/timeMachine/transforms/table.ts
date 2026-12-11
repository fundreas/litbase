/**
 * `GET /v4/competitions/{competitionId}/table` — the Bundesliga table, **as
 * it stood at the instant**.
 *
 * A row carries points (`cp`), matches (`mc`), goal difference (`gd`) and
 * place (`cpl`). Every fixture that had not finished by the instant gives its
 * real result back; one running at the instant puts in the score its feed
 * had reached, as a live table does. Places are sorted again by points, then
 * goal difference — the payload has no goals-scored column for the next
 * tiebreak, so equal rows keep their order.
 *
 * `sp` (the club's Kickbase points), `pcpl` and `mi` are left as they are.
 */

import type { CompetitionTableResponse, CompetitionTableRow } from '@/api/types'

import { allFixtures } from '../fixtures'
import { matchPhaseOf } from '../matchClock'
import { defineRewinder } from '../registry'
import { matchAt, scoreOf } from './matchDetails'

const WIN = 3
const DRAW = 1

export const tableRewinder = defineRewinder<CompetitionTableResponse>({
  name: 'Tabelle',
  pattern: /^\/v4\/competitions\/(?<competitionId>[^/]+)\/table$/,
  async rewind(raw, ctx, request) {
    const fixtures = await ctx.fixtures(request.route.competitionId)
    const realNow = Date.now()
    const rows = new Map(
      (raw.it ?? []).map((row) => [row.tid, { ...row } as CompetitionTableRow]),
    )

    const apply = (
      home: string,
      away: string,
      h: number,
      a: number,
      sign: 1 | -1,
    ) => {
      const credit = (teamId: string, scored: number, conceded: number) => {
        const row = rows.get(teamId)
        if (row === undefined) return
        row.mc += sign
        row.gd += sign * (scored - conceded)
        row.cp +=
          sign * (scored > conceded ? WIN : scored === conceded ? DRAW : 0)
      }
      credit(home, h, a)
      credit(away, a, h)
    }

    for (const fixture of allFixtures(fixtures)) {
      const kickoff = Date.parse(fixture.dt)
      if (Number.isNaN(kickoff) || kickoff > realNow) continue
      const phase = matchPhaseOf(fixture.dt, ctx.instant)
      if (phase === undefined || phase.status === 'finished') continue
      if (
        fixture.st === 2 &&
        fixture.t1g !== undefined &&
        fixture.t2g !== undefined
      ) {
        apply(fixture.t1, fixture.t2, fixture.t1g, fixture.t2g, -1)
      }
      if (phase.status === 'running') {
        const score = scoreOf(await matchAt(ctx, fixture.mi))
        if (score !== undefined)
          apply(fixture.t1, fixture.t2, score.home, score.away, 1)
      }
    }

    const ordered = [...rows.values()]
      .map((row, index) => ({ row, index }))
      .sort(
        (x, y) =>
          y.row.cp - x.row.cp || y.row.gd - x.row.gd || x.index - y.index,
      )
      .map(({ row }, index) => ({ ...row, cpl: index + 1 }))
    return { ...raw, it: ordered }
  },
})
