/**
 * `GET /v4/leagues/{leagueId}/ranking[?dayNumber=N]` — the league table and
 * one matchday's standings, **as they stood at the instant**.
 *
 * What the payload holds, probed on matchdays 11 and 12:
 *
 *  - `mdp` — the matchday total: the fielded eleven's points (`lp`) less 100
 *    per empty slot, `0` for a manager not taking part (`pa: false`).
 *  - `sp` — the season total **as of matchday N**: `sp(N) = sp(N−1) +
 *    mdp(N)`, exact for every manager. So a season total needs no later
 *    matchdays subtracted; giving back `mdp(N)` and adding the derived one is
 *    enough.
 *  - `lp` — that matchday's eleven (it differs between days), so the derived
 *    total sums the right players.
 *
 * Without `dayNumber` the payload describes the last matchday that had
 * started; if that differs at the instant, the matching day is read instead.
 *
 * **Duel fields are derived but unverified**: no league available for probing
 * plays duels. `hhmp` is 3/1/0 from the two derived totals (3/0 confirmed in
 * live data, 1 for a draw presumed), `hhsp` gives back the raw `hhmp` and
 * adds that, `hhpl` re-sorts by it.
 */

import type { RankingResponse, RankingUser } from '@/api/types'

import {
  lastStartedMatchday,
  managerPointsAt,
  matchdayStatusAt,
} from '../derive'
import { defineRewinder, type RewindContext } from '../registry'

const DUEL_WIN = 3
const DUEL_DRAW = 1
const DUEL_LOSS = 0

export const rankingRewinder = defineRewinder<RankingResponse>({
  name: 'Rangliste',
  pattern: /^\/v4\/leagues\/(?<leagueId>[^/]+)\/ranking$/,
  async rewind(raw, ctx, request) {
    const leagueId = request.route.leagueId ?? ''
    const fixtures = await ctx.fixtures(raw.cpi)
    const asked = request.query.dayNumber
    let data = raw
    if (asked === undefined) {
      const day = lastStartedMatchday(fixtures, ctx.instant)
      if (day !== undefined && day !== raw.day) {
        data = await ctx.read<RankingResponse>(
          `/v4/leagues/${leagueId}/ranking`,
          { dayNumber: day },
        )
      }
    }
    const day = data.day ?? Number(asked)
    const status = matchdayStatusAt(fixtures, day, ctx.instant)
    if (status === undefined || status === 'finished') return data
    return rewindRanking(data, ctx, leagueId, status)
  },
})

export async function rewindRanking(
  data: RankingResponse,
  ctx: RewindContext,
  leagueId: string,
  status: 'upcoming' | 'running',
): Promise<RankingResponse> {
  const day = data.day ?? 0
  const users = data.us ?? []
  const totals = new Map<string, number>(
    await Promise.all(
      users.map(
        async (user) =>
          [
            user.i,
            status === 'upcoming'
              ? 0
              : await managerPointsAt(ctx, leagueId, user, day),
          ] as const,
      ),
    ),
  )

  const isDuelMode = users.some((user) => user.hhpl !== undefined)
  const rewound: RankingUser[] = users.map((user) => {
    const mdp = totals.get(user.i) ?? 0
    const next: RankingUser = {
      ...user,
      mdp,
      sp: user.sp - user.mdp + mdp,
    }
    if (isDuelMode) {
      const opponent =
        user.hhoui === undefined ? undefined : totals.get(user.hhoui)
      const hhmp =
        status === 'upcoming' || opponent === undefined
          ? undefined
          : mdp > opponent
            ? DUEL_WIN
            : mdp === opponent
              ? DUEL_DRAW
              : DUEL_LOSS
      next.hhmp = hhmp
      next.hhsp = (user.hhsp ?? 0) - (user.hhmp ?? 0) + (hhmp ?? 0)
    }
    return next
  })

  // Placements follow the totals. Ties keep the payload's own order, which is
  // the only tiebreak ever observed (user-id order on the battle ranking).
  placeBy(
    rewound,
    (user) => user.mdp,
    (user, place) => {
      user.mdpl = status === 'upcoming' ? 0 : place
    },
  )
  placeBy(
    rewound,
    (user) => user.sp,
    (user, place) => {
      user.spl = place
    },
  )
  if (isDuelMode) {
    placeBy(
      rewound,
      (user) => (user.hhsp ?? 0) * 1e7 + user.sp,
      (user, place) => {
        user.hhpl = place
      },
    )
  }

  return { ...data, us: rewound }
}

function placeBy(
  users: RankingUser[],
  score: (user: RankingUser) => number,
  assign: (user: RankingUser, place: number) => void,
): void {
  const order = users
    .map((user, index) => ({ user, index }))
    .sort((a, b) => score(b.user) - score(a.user) || a.index - b.index)
  order.forEach(({ user }, index) => {
    assign(user, index + 1)
  })
}
