/**
 * `GET /v4/leagues/{leagueId}/users/{userId}/teamcenter?dayNumber=N` — one
 * manager's squad on one matchday, **each player as his match stood at the
 * instant**.
 *
 * Every row carries its own fixture (`md`, `mi`) and the player's running
 * `p`, minute, match status and event codes. A row whose match had finished
 * is left alone; one not yet kicked off loses all four; a running one takes
 * them from the player's own centre and the match feed, cut at the same
 * instant — so the rows add up to the ranking's `mdp` (less the empty-slot
 * penalty, which this payload does not show).
 *
 * `us` — every manager's current eleven — ignores `dayNumber` in the real
 * payload and is unused; it is left as it is.
 */

import type { TeamcenterPlayer, TeamcenterResponse } from '@/api/types'

import { playerPointsAt } from '../derive'
import { matchPhaseOf } from '../matchClock'
import { defineRewinder, type RewindContext } from '../registry'
import { matchAt } from './matchDetails'

/** `mst` on a teamcenter row while the match runs — observed live. */
const MST_RUNNING = 1
const MST_UPCOMING = 0

export const teamcenterRewinder = defineRewinder<TeamcenterResponse>({
  name: 'Teamcenter',
  pattern:
    /^\/v4\/leagues\/(?<leagueId>[^/]+)\/users\/(?<userId>[^/]+)\/teamcenter$/,
  async rewind(raw, ctx, request) {
    const day = Number(request.query.dayNumber)
    if (!Number.isFinite(day)) return raw
    const leagueId = request.route.leagueId ?? ''
    const row = (player: TeamcenterPlayer) =>
      rewindRow(player, ctx, leagueId, day)
    return {
      ...raw,
      lp: raw.lp === undefined ? undefined : await Promise.all(raw.lp.map(row)),
      nlp:
        raw.nlp === undefined ? undefined : await Promise.all(raw.nlp.map(row)),
    }
  },
})

async function rewindRow(
  player: TeamcenterPlayer & { mt?: number; mtd?: string; k?: number[] },
  ctx: RewindContext,
  leagueId: string,
  day: number,
): Promise<TeamcenterPlayer> {
  const phase = matchPhaseOf(player.md, ctx.instant)
  if (phase === undefined || phase.status === 'finished') return player
  if (phase.status === 'upcoming') {
    return {
      ...player,
      p: undefined,
      mst: MST_UPCOMING,
      mt: undefined,
      mtd: undefined,
      k: [],
    } as TeamcenterPlayer
  }

  const [points, match] = await Promise.all([
    playerPointsAt(ctx, leagueId, player.i, day),
    player.mi === undefined ? undefined : matchAt(ctx, String(player.mi)),
  ])
  return {
    ...player,
    p: points,
    mst: MST_RUNNING,
    mt: phase.minute,
    mtd: String(phase.minute),
    k: (match?.events ?? [])
      .filter((entry) => entry.pi === player.i)
      .map((entry) => entry.ke),
  } as TeamcenterPlayer
}
