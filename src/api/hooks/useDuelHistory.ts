import { useQueries } from '@tanstack/react-query'

import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { toRankedManager } from '@/api/hooks/useRanking'
import {
  duelResultFrom,
  matchdayState,
  type SeasonMatchday,
} from '@/api/models'
import type { RankingResponse } from '@/api/types'
import { formOf, head2head } from '@/lib/duelCompare/history'
import type {
  DuelDay,
  DuelDaySide,
  DuelForm,
  DuelHead2Head,
  Pair,
} from '@/lib/duelCompare/types'

/**
 * **What these two have done before this weekend** — every earlier matchday of
 * the season, read for exactly the two managers in the duel.
 *
 * It feeds the three cheap cards on the
 * [Vergleich](../../components/duels/DuelCompareTab.tsx): the head-to-head
 * record, and each manager's recent form. Everything else on that tab comes
 * out of what the page already holds.
 *
 * ## What it costs, and why it is usually nothing
 *
 * **One request per past matchday, and not one more.** There is no endpoint
 * that answers for a season — `ranking?dayNumber=` carries one matchday's
 * standings and the pairing inside it — so a season of meetings is that
 * request fanned out, exactly as a manager's
 * [season of duels](./useManagerDuels.ts) does it.
 *
 * Crucially it is the **same cache entry** that page fills, through the shared
 * [`rankingDayQueryOptions`](./useDuels.ts): a reader who has been through a
 * manager's Duelle tab, or stepped across a few matchdays on the Matchcenter,
 * pays for the overlap once. A matchday already seen costs nothing at all.
 *
 * Only matchdays that have **started** are asked for, and only those *before*
 * the one being read — a matchday nobody has played has no pairing worth
 * drawing, and the cards are about what came before this duel.
 *
 * ## Rows arrive as they land
 *
 * `useQueries` reports per matchday, so the cards fill in rather than waiting
 * for the whole season. A single matchday that fails is one meeting missing;
 * `isError` is reserved for **every** matchday failing, which is the only case
 * where retrying is the reader's move.
 */
export interface DuelHistory {
  /** The pairing's earlier meetings, and what they add up to. */
  head2head: DuelHead2Head
  /** Each manager's recent run, in the duel's own order. */
  form: Pair<DuelForm>
  /** Matchdays still in flight. */
  pendingCount: number
  /** Nothing has landed yet and something is still coming. */
  isPending: boolean
  /** Every matchday failed. */
  isError: boolean
  error: unknown
  refetch: () => void
}

/**
 * One matchday's standings, read as *this pairing's* matchday.
 *
 * A manager the payload does not know — one who joined later, or a matchday
 * from before the league existed — is simply `undefined` on that side, and the
 * day then counts towards neither a meeting nor a form strip.
 */
function toDuelDay(
  data: RankingResponse,
  day: number,
  isFinished: boolean,
  managerIds: Pair<string>,
): DuelDay {
  const users = data.us ?? []
  const byId = new Map(users.map((user) => [user.i, user]))

  const sides = managerIds.map((managerId): DuelDaySide | undefined => {
    const own = byId.get(managerId)
    if (own === undefined) return undefined

    const manager = toRankedManager(own)
    const side: DuelDaySide = { points: manager.matchdayPoints }

    if (manager.duelOpponentId === undefined) return side
    side.opponentId = manager.duelOpponentId

    const opponentUser = byId.get(manager.duelOpponentId)
    if (opponentUser === undefined) return side

    const opponent = toRankedManager(opponentUser)
    side.opponentPoints = opponent.matchdayPoints
    /* Only once the matchday is over, and always by comparing the two `mdp`
       rather than reading 3/1/0 back out of `hhmp` — see `duelResultFrom`. */
    if (isFinished) {
      side.result = duelResultFrom(
        manager.matchdayPoints,
        opponent.matchdayPoints,
      )
    }
    return side
  }) as Pair<DuelDaySide | undefined>

  return {
    day,
    isFinished,
    sides,
    isMeeting:
      sides[0]?.opponentId === managerIds[1] &&
      sides[1]?.opponentId === managerIds[0],
  }
}

export function useDuelHistory(
  leagueId: string | undefined,
  /** The season's matchdays. `undefined` switches the whole hook off. */
  matchdays: SeasonMatchday[] | undefined,
  /** The matchday being read; only the ones before it are fetched. */
  day: number | undefined,
  /** Both managers, in the duel's own order. */
  managerIds: Pair<string> | undefined,
): DuelHistory {
  const isOn =
    leagueId !== undefined &&
    matchdays !== undefined &&
    day !== undefined &&
    managerIds !== undefined

  const past = isOn
    ? matchdays.filter(
        (entry) => entry.day < day && matchdayState(entry) !== 'upcoming',
      )
    : []

  const results = useQueries({
    queries: past.map((entry) =>
      rankingDayQueryOptions(
        leagueId,
        entry.day,
        matchdayState(entry) === 'live',
      ),
    ),
  })

  const days: DuelDay[] = []
  let pendingCount = 0
  let errorCount = 0

  past.forEach((entry, index) => {
    const result = results[index]
    if (result === undefined) return
    if (result.isPending) pendingCount += 1
    if (result.isError) errorCount += 1
    if (result.data === undefined || managerIds === undefined) return

    days.push(
      toDuelDay(
        result.data,
        entry.day,
        matchdayState(entry) === 'finished',
        managerIds,
      ),
    )
  })

  return {
    head2head: head2head(days),
    form: [formOf(days, 0), formOf(days, 1)],
    pendingCount,
    isPending: days.length === 0 && pendingCount > 0,
    isError: results.length > 0 && errorCount === results.length,
    error: results.find((result) => result.isError)?.error,
    refetch: () => {
      for (const result of results) void result.refetch()
    },
  }
}
