import { useQueries } from '@tanstack/react-query'

import { mapMarketValue, playerMarketValueQuery } from '@/api/hooks/usePlayer'
import {
  marketValueAt,
  standingDay,
  type DuelPlayer,
  type DuelRoster,
} from '@/api/models'

/** The two figures {@link useRosterMarketValue} resolves, in €. */
export interface RosterMarketValue {
  /** Every player the manager held that matchday, fielded or not. */
  squad: number
  /** The eleven that was fielded. */
  lineup: number
  /**
   * Players this could not value — their series does not reach back that far
   * (the API serves one year) or the request failed. Both totals are short by
   * whatever they were worth, so a caller showing a figure with this above `0`
   * has to say so rather than passing an undercount off as the squad.
   */
  missing: number
  /**
   * **What each player was worth**, by id, in € — the per-player figures the
   * two totals are summed from.
   *
   * The sums answer *what did this eleven cost him*; a pitch set to the
   * [market-value reading](../../components/squad/PitchSubtitle.tsx) asks the
   * same question one portrait at a time, and the lookups behind it are the
   * identical ones. A player the lookups could not reach is simply absent,
   * which is the same thing {@link missing} counts.
   */
  byPlayerId: ReadonlyMap<string, number>
  /** The valuation day the figures are from, ISO — see above. */
  day?: string
  /** True until every player's year of values is in hand. */
  isPending: boolean
}

/**
 * **What a manager's players were worth when the matchday kicked off.**
 *
 * Two figures, because a duel raises two different questions about money: the
 * **squad** is what the manager has built, the **lineup** is what he actually
 * put on the grass against it. A bench worth forty million is a fact about the
 * first and invisible in the second, and reading them side by side is how a
 * blown lineup decision shows up at all.
 *
 * ## Why it is dated, and why that date is not the matchday's
 *
 * Kickbase recalculates every market value nightly at 22:00 German time, so
 * the figure in force while a Friday-evening matchday is being played is the
 * one stamped on **Thursday**. Quoting today's value against a matchday from
 * three weeks ago would be quoting a number nobody could have been deciding
 * on — the whole point of the pair is *what this eleven cost him at the time*.
 *
 * The rule itself is [`standingDay`](../models.ts)'s and is not repeated here;
 * this hook only hands it the first kick-off. Every player resolves through
 * [`marketValueAt`](../models.ts), which walks to the last entry in force at
 * that moment, so a gap in a player's series falls back to his previous
 * valuation rather than contributing nothing.
 *
 * ## What it costs
 *
 * One request per player — around twenty per manager, the same unavoidable
 * fan-out [`useMarketValueChanges`](./useMarketValueChanges.ts) makes, and for
 * the same reason: there is no bulk source for a *historical* value, and the
 * league-scoped `/marketvalue/365` is the only endpoint that carries one at
 * all. They are keyed by {@link playerMarketValueQuery}, the entry the player
 * page's chart fills, and held for half an hour against data that moves once a
 * day — so a reader who has been through a few player pages pays for the
 * overlap once, and switching between the two tabs or the duels of a matchday
 * costs nothing.
 *
 * The caller decides whether to ask at all: pass `at: undefined` and nothing
 * is fetched. The [duel page](../../pages/DuelDetailPage.tsx) does exactly
 * that until the schedule has told it when the matchday started.
 */
export function useRosterMarketValue(
  leagueId: string | undefined,
  roster: DuelRoster | undefined,
  /** The matchday's first kick-off, ISO 8601. */
  at: string | undefined,
): RosterMarketValue {
  /*
   * Rebuilt per render rather than memoised, the arrangement every fan-out in
   * this folder uses: `useQueries` compares by key, so a fresh array of the
   * same ids issues nothing, and the roster above it is rebuilt each render by
   * design — a memo keyed on it would never hit.
   */
  const players: DuelPlayer[] =
    roster === undefined ? [] : [...roster.lineup, ...roster.bench]
  const playerIds = players.map((player) => player.id)

  const queries = useQueries({
    queries: playerIds.map((playerId) => {
      const query = playerMarketValueQuery(leagueId, playerId)
      return {
        ...query,
        enabled: query.enabled && at !== undefined,
        select: mapMarketValue,
      }
    }),
  })

  const valueByPlayerId = new Map<string, number>()
  queries.forEach((query, index) => {
    const playerId = playerIds[index]
    const value = marketValueAt(query.data, at)?.value
    if (playerId !== undefined && value !== undefined) {
      valueByPlayerId.set(playerId, value)
    }
  })

  const sum = (list: DuelPlayer[]) =>
    list.reduce(
      (total, player) => total + (valueByPlayerId.get(player.id) ?? 0),
      0,
    )

  const moment = at === undefined ? Number.NaN : Date.parse(at)

  return {
    squad: sum(players),
    lineup: sum(roster?.lineup ?? []),
    byPlayerId: valueByPlayerId,
    missing: playerIds.length - valueByPlayerId.size,
    day: Number.isNaN(moment) ? undefined : standingDay(moment),
    /* `isLoading`, not `isPending`: a query switched off by `enabled` stays
       pending for ever, and a page with no matchday yet would never leave its
       placeholder. */
    isPending: queries.some((query) => query.isLoading),
  }
}
