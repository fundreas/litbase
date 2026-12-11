/**
 * `GET /v4/leagues/{leagueId}/playercenter/{playerId}?dayNumber=N` — one
 * player's match, **cut at the instant**.
 *
 * Without this a replayed match hands over its whole event list from the
 * first poll — kick-off and final whistle at once — which tests the layout of
 * the [duel's live log](../../../components/duels/DuelLiveTab.tsx) and nothing
 * that moves: no arrivals, no lead changing hands, no "seit du weg warst".
 *
 * The cut is made on `ei`, which is the order Kickbase wrote things in (see
 * [the log](../../../lib/duelLive/log.ts)): the newest in-play entry whose
 * minute the clock has reached sets the cut-off, and everything written up to
 * it stays — the structural markers and the revisions in between included. A
 * half is told by the `ke` 12 marker rather than by `mt`, because the first
 * half's stoppage runs to 48 while the second restarts at 45. The awards and
 * the whistle arrive when the replayed match ends, and `p` is recomputed from
 * what is left, so the total and its events agree as they do live.
 */

import type { PlayerCenterEvent, PlayerCenterResponse } from '@/api/types'

import { hasReached, matchPhaseOf, type MatchPhase } from '../matchClock'
import { defineRewinder } from '../registry'
import { matchAt, scoreOf } from './matchDetails'

/** `ke` 12 — the second half starts; see Codes. */
const KE_SECOND_HALF = 12

/** `mst` on a player centre while his match runs — the payload's own value. */
const MST_RUNNING = 8
const MST_UPCOMING = 0

/** The events kept at `phase`, in the payload's own order. */
export function cutEvents(
  events: readonly PlayerCenterEvent[],
  phase: MatchPhase,
): PlayerCenterEvent[] {
  if (phase.status === 'finished') return [...events]
  if (phase.status === 'upcoming') return []

  const secondHalfFrom = events.find((event) => event.ke === KE_SECOND_HALF)
  const halfOf = (ei: number): 1 | 2 =>
    secondHalfFrom?.ei !== undefined && ei >= Number(secondHalfFrom.ei) ? 2 : 1

  let cutoff = -1
  for (const event of events) {
    const ei = Number(event.ei)
    // In play, or the match's own structure — the entries whose minute is a
    // real minute. Revisions and awards follow the cut, they do not set it.
    const isClock = event.att === undefined || event.att === 0
    if (!isClock || !Number.isFinite(ei)) continue
    if (hasReached(phase, event.mt ?? 0, halfOf(ei))) {
      cutoff = Math.max(cutoff, ei)
    }
  }

  return events.filter((event) => Number(event.ei) <= cutoff)
}

/** A player's points from his kept events — `undefined` if none score. */
export function pointsOf(
  events: readonly PlayerCenterEvent[],
): number | undefined {
  if (!events.some((event) => (event.p ?? 0) !== 0)) return undefined
  return events.reduce((sum, event) => sum + (event.p ?? 0), 0)
}

/**
 * The player centre at `instant`, without the match score — the pure part,
 * testable against a captured payload.
 */
export function rewindPlayerCenter(
  data: PlayerCenterResponse,
  instant: number,
): PlayerCenterResponse {
  const phase = matchPhaseOf(data.md, instant)
  if (phase === undefined || phase.status === 'finished') return data
  if (phase.status === 'upcoming') {
    return {
      ...data,
      mst: MST_UPCOMING,
      p: undefined,
      mt: undefined,
      mtd: undefined,
      t1g: undefined,
      t2g: undefined,
      events: [],
    }
  }

  const kept = cutEvents(data.events ?? [], phase)
  return {
    ...data,
    mst: MST_RUNNING,
    mt: phase.minute,
    mtd: String(phase.minute),
    p: pointsOf(kept),
    events: kept,
  }
}

export const playerCenterRewinder = defineRewinder<PlayerCenterResponse>({
  name: 'Spielerzentrale',
  pattern:
    /^\/v4\/leagues\/(?<leagueId>[^/]+)\/playercenter\/(?<playerId>[^/]+)$/,
  async rewind(raw, ctx, request) {
    const rewound = rewindPlayerCenter(raw, ctx.instant)
    if (rewound === raw || raw.mi === undefined) return rewound
    if (rewound.mst !== MST_RUNNING) return { ...rewound, k: [] }
    // The score in the header of a player's match, and the codes of what he
    // did in it, come from the match's own feed cut at the same instant — so
    // they agree with the match page.
    const match = await matchAt(ctx, String(raw.mi))
    const score = scoreOf(match)
    const playerId = request.route.playerId ?? raw.i
    return {
      ...rewound,
      t1g: score?.home,
      t2g: score?.away,
      k: (match?.events ?? [])
        .filter((entry) => entry.pi === playerId)
        .map((entry) => entry.ke),
    }
  },
})
