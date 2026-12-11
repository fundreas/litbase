import { useQueries } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useEventTypeNames } from '@/api/hooks/usePlayerMatchEvents'
import { fixtureState, type DuelRoster } from '@/api/models'
import { LIVE_POLL_MS } from '@/api/polling'
import { qk } from '@/api/queryKeys'
import type { PlayerCenterEvent, PlayerCenterResponse } from '@/api/types'
import { simulatePlayerCenter } from '@/dev/simulation'

export interface DuelLiveEvents {
  /** Raw player-centre entries per fielded player whose match has begun. */
  eventsByPlayerId: Map<string, PlayerCenterEvent[]>
  /** The catalogue that names them. */
  names: Map<number, string> | undefined
  /** True until every asked-for payload has landed once. */
  isPending: boolean
  /** How many players are being asked about — `0` before any kick-off. */
  asked: number
}

/**
 * **Every scoring action of both elevens**, for the duel's
 * [Live tab](../../components/duels/DuelLiveTab.tsx).
 *
 * ## Why this is its own poll
 *
 * The rest of the duel page does not read the player centre at all. Its points
 * come from the matchday snapshot — one request per manager, see
 * [`useManagerRoster`](./useManagerRoster.ts) — and handing those over as
 * `livePoints` switches [`useMatchdayPoints`](./useMatchdayPoints.ts)' own
 * per-player poll off. That is the right trade for a pitch of numbers and
 * leaves nothing for a log of actions: `eventsByPlayerId` is empty on this
 * page. The actions exist only per player, on `/playercenter/{pid}`.
 *
 * So the tab pays for them itself, and **only while it is open**: the hook is
 * mounted by the tab, nothing else on the page calls it, and leaving the tab
 * stops it. Andreas chose that on 2026-12-11 over a slower poll and over a log
 * built from the match feed alone, which has the goals and cards but no points.
 *
 * ## What it costs
 *
 *  - **One request per fielded player whose match is running, per
 *    [tick](../polling.ts)** — at most twenty-two, usually far fewer, since a
 *    matchday spreads its kick-offs over three days. Paused with the window
 *    (React Query does not poll a hidden document), stopped dead at each
 *    player's final whistle.
 *  - **One read per player whose match is over**, never repeated: a finished
 *    match's actions are history, and without them the log would lose a match
 *    at its whistle.
 *  - **Nothing for a match that has not kicked off.**
 *
 * The key is `qk.playerCenter` — the entry the
 * [breakdown dialog](../../components/player/PlayerMatchEventsDialog.tsx) and
 * `useMatchdayPoints` read — so tapping a row opens the sheet on data already
 * in hand, and no payload is ever fetched twice.
 */
export function useDuelLiveEvents(
  leagueId: string | undefined,
  day: number | undefined,
  rosters: readonly DuelRoster[],
): DuelLiveEvents {
  const wanted = rosters.flatMap((roster) =>
    roster.lineup.flatMap((player) => {
      if (player.fixture === undefined) return []
      const state = fixtureState(player.fixture)
      if (state === 'upcoming') return []
      return [
        {
          id: player.id,
          matchId: player.fixture.matchId,
          isRunning: state === 'running',
        },
      ]
    }),
  )

  const names = useEventTypeNames(wanted.length > 0)

  const queries = useQueries({
    queries: wanted.map(({ id, isRunning }) => ({
      queryKey: qk.playerCenter(leagueId ?? 'none', id, day ?? 0),
      enabled: leagueId !== undefined && day !== undefined,
      staleTime: isRunning ? 0 : Infinity,
      refetchInterval: isRunning ? LIVE_POLL_MS : (false as const),
      queryFn: () =>
        get<PlayerCenterResponse>(
          endpoints.leagues.playerCenter(leagueId as string, id),
          { params: { dayNumber: day } },
        ).then(simulatePlayerCenter),
    })),
  })

  // Rebuilt per render, as everywhere `useQueries` is used here.
  const eventsByPlayerId = new Map<string, PlayerCenterEvent[]>()
  for (const [index, query] of queries.entries()) {
    const entry = wanted[index]
    const center = query.data
    if (entry === undefined || center === undefined) continue
    // The same `mi` guard as the points fan-out: `dayNumber` selects the
    // fixture, and a silently ignored parameter would put another match's
    // actions into this one's log.
    if (center.mi !== undefined && String(center.mi) !== entry.matchId) {
      continue
    }
    eventsByPlayerId.set(entry.id, center.events ?? [])
  }

  return {
    eventsByPlayerId,
    names: names.data,
    isPending: queries.some((query) => query.isPending) || names.isPending,
    asked: wanted.length,
  }
}
