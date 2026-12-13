import {
  useLiveEvents,
  type LiveEvents,
  type LiveSubject,
} from '@/api/hooks/useLiveEvents'
import { fixtureState, type DuelRoster } from '@/api/models'
import { MATCH_EVENT } from '@/api/types'

export type DuelLiveEvents = LiveEvents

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
 * leaves nothing for a log of actions. The actions exist only per player, on
 * `/playercenter/{pid}`.
 *
 * So the tab pays for them itself, and **only while it is open** — and only
 * for the fielded players who are on the pitch right now: see
 * [`useLiveEvents`](./useLiveEvents.ts) for the policy. A duel has no team
 * sheet in hand, so "on the pitch" is read off the match feed (a substitute
 * the feed names as coming on) and off each player's own payload (a
 * substituted-off entry); a player neither speaks for is assumed to be on.
 */
export function useDuelLiveEvents(
  leagueId: string | undefined,
  day: number | undefined,
  rosters: readonly DuelRoster[],
): DuelLiveEvents {
  const subjects: LiveSubject[] = rosters.flatMap((roster) =>
    roster.lineup.flatMap((player) => {
      if (player.fixture === undefined) return []
      const isOff = player.live?.events.some(
        (event) =>
          event.playerId === player.id &&
          event.kind === MATCH_EVENT.SUBSTITUTED_OFF,
      )
      return [
        {
          id: player.id,
          matchId: player.fixture.matchId,
          state: fixtureState(player.fixture),
          kickoff: player.fixture.kickoff,
          isOnPitch: isOff !== true,
        },
      ]
    }),
  )

  return useLiveEvents(leagueId, day, subjects)
}
