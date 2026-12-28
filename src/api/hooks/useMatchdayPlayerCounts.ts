import { useQueries } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useMatchdayFixtures } from '@/api/hooks/useMatchday'
import { fetchTeamcenter, mapMatchdaySquad } from '@/api/hooks/useMatchdaySquad'
import { canUseMatchdaySquad } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { ManagerSquadResponse } from '@/api/types'
import { countLineupProgress, type LineupProgress } from '@/lib/lineupProgress'

/**
 * A squad payload does not change while a matchday runs — Kickbase locks the
 * lineup at the first kick-off — so this is held rather than polled. The same
 * five minutes `useManagerSquad` uses, and the same cache entry.
 */
const STALE_MS = 5 * 60_000

/** Where a manager's fielded eleven stands in a matchday being played. */
export type MatchdayPlayerCount = LineupProgress

/** No positions are needed to count — the snapshot's back-fill stays empty. */
const NO_POSITIONS = new Map<string, never>()

/**
 * **Where each manager's fielded eleven stands in a matchday being played** —
 * how many are on the pitch, and how many have not kicked off.
 *
 * The [Matchcenter](../../../docs/pages/matchcenter.md) asks it of every manager
 * at once, because a score on a live matchday is a half-sentence. Forty points behind with eight players still playing is a
 * different position from forty behind with none, and forty behind with four
 * clubs yet to kick off is a third — the first number says what is *happening*
 * and the second says what is still *coming*, and neither is on the scoreline.
 *
 * The third state, **finished**, is deliberately not counted: it is already in
 * the score. A number for it would be the one figure on the card that says
 * nothing the figure above it does not.
 *
 * ## What it costs, and when
 *
 * Two requests per manager — `managers/{userId}/squad` and that matchday's
 * `teamcenter` snapshot, see below — and **only while the matchday is live**,
 * which the caller decides and passes in.
 *
 * That gate used to be narrower: *any fixture actually running*, on the
 * reasoning that between the Saturday blocks nobody is on a pitch and the
 * answer is zero for everybody. True of `playing` and wrong about `open` — the
 * gap between the 15:30 block and the 18:30 kick-off is exactly when *who has
 * somebody left* is the whole question. So the window is now the matchday's,
 * and a card between blocks reads `0 playing, 4 open` rather than nothing.
 *
 * Before the first whistle the hook is off: every fielded player is open then,
 * which is eleven for everybody and not news — the card shows the standings
 * instead. After the last one it is off too, there being nothing left to say.
 *
 * The requests are the *same query keys* `useManagerSquad` and
 * `useMatchdaySquad` use, so opening a duel from this list finds both its
 * managers' squads already in cache, and the counts here cost nothing on the
 * way back.
 *
 * ## Which players count — the same eleven the duel page draws
 *
 * This used to read `lo` off today's squad and nothing else, while the
 * [duel page](./useManagerRoster.ts) reads the matchday snapshot's `lp` and
 * only falls back to `lo`. Two sources for one eleven is two answers the
 * moment they drift — a fielded player sold since kick-off is gone from the
 * squad and still in `lp` — and the card then disagreed with the page behind
 * it. So the choice is now the page's own, by the page's own rule
 * ({@link canUseMatchdaySquad}), and the count is the page's own function
 * ([`countLineupProgress`](../../lib/lineupProgress.ts)).
 *
 * A player on the manager's bench is in the stadium too, but he cannot move
 * the duel — and these numbers exist to qualify a score. `lo` is 0-based with
 * `0` the goalkeeper, so membership is tested against `undefined`; `lo > 0`
 * would quietly drop every keeper.
 *
 * A fielded player whose club has no fixture at all — a bye, a rescheduled
 * game — counts in neither: he is not playing and he is not going to.
 *
 * Managers whose squad has not arrived yet are **absent from the map**, not
 * zero, so the card shows nothing rather than claiming a manager has nobody
 * left.
 */
export function useMatchdayPlayerCounts(
  leagueId: string | undefined,
  competitionId: string | undefined,
  day: number | undefined,
  userIds: string[],
  /** Is this matchday being played? `false` switches the fan-out off. */
  isLive: boolean,
): Map<string, MatchdayPlayerCount> {
  const fixtures = useMatchdayFixtures(competitionId, day)

  const squads = useQueries({
    queries: userIds.map((userId) => ({
      queryKey: qk.managerSquad(leagueId ?? 'none', userId),
      enabled: leagueId !== undefined && isLive,
      staleTime: STALE_MS,
      queryFn: () =>
        get<ManagerSquadResponse>(
          endpoints.leagues.managerSquad(leagueId as string, userId),
        ),
    })),
  })

  // The matchday's own snapshot — the cache entry the duel page polls, read
  // here without a poll of its own: who is fielded does not move by the tick.
  const snapshots = useQueries({
    queries: userIds.map((userId) => ({
      queryKey: qk.matchdaySquad(leagueId ?? 'none', userId, day ?? 0),
      enabled: leagueId !== undefined && day !== undefined && isLive,
      staleTime: STALE_MS,
      queryFn: () => fetchTeamcenter(leagueId as string, userId, day),
    })),
  })

  const byManagerId = new Map<string, MatchdayPlayerCount>()
  if (!isLive || fixtures.data === undefined || day === undefined) {
    return byManagerId
  }

  userIds.forEach((userId, index) => {
    const squad = squads[index]?.data
    const snapshotQuery = snapshots[index]
    // Wait for both, so a card never shows one source's number and then the
    // other's. A snapshot that failed is not waited for — today's squad is the
    // fallback the duel page uses too.
    if (squad === undefined || snapshotQuery === undefined) return
    if (snapshotQuery.data === undefined && !snapshotQuery.isError) return

    const today = (squad.it ?? [])
      .filter((player) => player.lo !== undefined)
      .map((player) => player.tid)

    const snapshot =
      snapshotQuery.data === undefined
        ? undefined
        : mapMatchdaySquad(snapshotQuery.data, day, NO_POSITIONS)

    // `false` for "settled": this hook only runs while the matchday is live.
    const fielded = canUseMatchdaySquad(snapshot, today.length, false)
      ? (snapshot?.fielded ?? []).map((player) => player.teamId)
      : today

    byManagerId.set(userId, countLineupProgress(fielded, fixtures.data))
  })

  return byManagerId
}
