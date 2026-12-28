import {
  duelResultFrom,
  type DuelResult,
  type MatchdayState,
  type MatchdayStandings,
  type RankedManager,
} from '@/api/models'

/**
 * **One manager's matchday, read off that matchday's standings** — the two
 * facts more than one page needs and which used to be worked out in place.
 *
 * The [matchday ranking](../components/ranking/ManagerRankingTab.tsx) numbers
 * its rows, the [manager matchday page](../pages/ManagerMatchdayPage.tsx)
 * prints the same number in its summary, and both it and the
 * [full manager page](../pages/ManagerDetailPage.tsx) show the duel the
 * manager was in on the day. One function each, so a summary can never name a
 * different place than the row it was opened from.
 */

/** The duel this manager is in on the matchday being looked at. */
export interface ManagerDuel {
  day: number
  opponent: RankedManager
  /** This manager's points on that matchday. */
  ownPoints: number
  /** The opponent's, so the strip can print a scoreline rather than a total. */
  opponentPoints: number
  /**
   * How it went — `undefined` while the matchday is still being played, where
   * "won" is a claim nobody can make yet.
   */
  result: DuelResult | undefined
  /** Is the matchday under way? Tints the scoreline, as everywhere else. */
  isLive: boolean
}

/**
 * **Where a manager finished on one matchday.**
 *
 * `mdpl` is Kickbase's own placement and wins where it is set, so two managers
 * level on points share a place rather than being told apart by the sort. It
 * reads `0` for a matchday nobody has scored in yet — early in a live one most
 * of all — and the manager's position in the sorted list stands in then, which
 * keeps a ranking of zeroes numbered `1…10` rather than `0…0`.
 *
 * `undefined` for a manager the standings do not list.
 */
export function matchdayPlacementOf(
  standings: MatchdayStandings | undefined,
  managerId: string | undefined,
): number | undefined {
  const index =
    standings?.managers.findIndex((manager) => manager.id === managerId) ?? -1
  if (index === -1 || standings === undefined) return undefined
  return matchdayPlacementAt(standings.managers[index] as RankedManager, index)
}

/** {@link matchdayPlacementOf} for a row already in hand, at its list index. */
export function matchdayPlacementAt(
  manager: RankedManager,
  index: number,
): number {
  return manager.matchdayPlacement > 0 ? manager.matchdayPlacement : index + 1
}

/**
 * **The duel a manager was in on one matchday**, or `undefined` where there
 * was none to show.
 *
 * Only in a duel league, and only when the day actually paired them with
 * somebody — an odd-sized league leaves one manager out, and a strip about a
 * duel that does not exist would be a row saying nothing.
 *
 * *Gewonnen* is past tense: a duel level at 0 in the third minute would read
 * as *Remis*, which is the one thing it is not. So the result is only claimed
 * once the matchday is `finished` — the same gate the matchday ranking puts on
 * its own outcome line.
 */
export function managerDuelOn({
  manager,
  standingsById,
  day,
  state,
  isDuelMode,
}: {
  /** The manager's row on that matchday's standings. */
  manager: RankedManager | undefined
  /** Every row of the same standings, by manager id. */
  standingsById: ReadonlyMap<string, RankedManager>
  day: number | undefined
  state: MatchdayState | undefined
  isDuelMode: boolean
}): ManagerDuel | undefined {
  if (!isDuelMode || manager === undefined || day === undefined) {
    return undefined
  }
  const opponent =
    manager.duelOpponentId === undefined
      ? undefined
      : standingsById.get(manager.duelOpponentId)
  if (opponent === undefined || opponent.id === manager.id) return undefined

  return {
    day,
    opponent,
    ownPoints: manager.matchdayPoints,
    opponentPoints: opponent.matchdayPoints,
    // The comparison `duelResultOf` makes on the ranking, on the two rows
    // already in hand.
    result:
      state === 'finished'
        ? duelResultFrom(manager.matchdayPoints, opponent.matchdayPoints)
        : undefined,
    isLive: state === 'live',
  }
}
