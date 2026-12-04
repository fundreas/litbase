import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import {
  duelResultFrom,
  type DuelResult,
  type LeagueRanking,
  type RankedManager,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { RankingResponse, RankingUser } from '@/api/types'

/**
 * One manager out of the standings payload.
 *
 * Exported because the **same payload** is read a second way: with
 * `?dayNumber=` it describes one matchday, which is what
 * [`useMatchdayStandings`](./useDuels.ts) ranks. Only the sort differs between
 * the two, so the mapping is shared rather than written twice — a field added
 * here cannot then be missing on the other page.
 */
export function toRankedManager(user: RankingUser): RankedManager {
  return {
    id: user.i,
    name: user.n,
    image: user.uim,
    seasonPoints: user.sp,
    seasonPlacement: user.spl,
    matchdayPoints: user.mdp,
    matchdayPlacement: user.mdpl,
    teamValue: user.tv,
    placementChange: user.ppc ?? 0,
    // Ids arrive as numbers here and as strings everywhere else.
    lineupPlayerIds: (user.lp ?? []).map((id) =>
      id === null ? null : String(id),
    ),
    isAdmin: user.adm ?? false,
    titles: user.swc ?? 0,
    duelPlacement: user.hhpl,
    duelPoints: user.hhsp,
    duelMatchdayPoints: user.hhmp,
    duelOpponentId: user.hhoui,
  }
}

/**
 * Standings for a league.
 *
 * Two things the raw payload gets wrong for display purposes:
 *
 *  1. **It is not sorted.** `us` arrives in some internal order — a real
 *     response led with the manager sitting 6th — so the placement fields, not
 *     the array order, decide the ranking.
 *  2. **Which placement applies depends on the mode.** In a duel ("Duell")
 *     league the table is head-to-head: `hhpl` is the position and `hhsp` the
 *     running points. A normal league uses `spl` and `sp`.
 *
 * Duel mode is detected from the data rather than from a flag: `hhpl` is
 * present only in duel leagues, while `gpm` on this response distinguishes
 * classic/arena/etc. and says nothing about duels.
 */
function mapRanking(data: RankingResponse): LeagueRanking {
  const users = data.us ?? []
  const isDuelMode = users.some((user) => user.hhpl !== undefined)

  const managers: RankedManager[] = users.map(toRankedManager)

  const placementOf = (manager: RankedManager) =>
    isDuelMode
      ? (manager.duelPlacement ?? Number.MAX_SAFE_INTEGER)
      : manager.seasonPlacement

  managers.sort((a, b) => {
    const byPlacement = placementOf(a) - placementOf(b)
    if (byPlacement !== 0) return byPlacement
    // Equal placements are possible; break the tie on the points that decide
    // the table so the order is at least stable and meaningful.
    return isDuelMode
      ? (b.duelPoints ?? 0) - (a.duelPoints ?? 0)
      : b.seasonPoints - a.seasonPoints
  })

  return { isDuelMode, managers }
}

export function useRanking(
  leagueId: string | undefined,
  /**
   * `enabled: false` holds the request back without changing the key, so a
   * page that only sometimes needs the standings — the market, for the face of
   * a listing's buyer — keeps reading whatever is already cached. Passing
   * `undefined` for the league instead would point at a different entry and
   * lose it.
   */
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<LeagueRanking> {
  return useQuery({
    queryKey: qk.ranking(leagueId ?? 'none'),
    enabled: enabled && leagueId !== undefined,
    queryFn: async () =>
      mapRanking(
        await get<RankingResponse>(
          endpoints.leagues.ranking(leagueId as string),
        ),
      ),
  })
}

/**
 * How a manager's current duel stands.
 *
 * Resolved by **comparing matchday points with the opponent** named in
 * `hhoui`, through [`duelResultFrom`](../models.ts) — the same comparison the
 * [form strip](./useDuelForm.ts) makes about the five matchdays behind this
 * one, so one duel cannot be described two ways on one row.
 *
 * Returns `undefined` when there is no duel to judge — no opponent named, or
 * the opponent is not in this ranking.
 */
export function duelResultOf(
  manager: RankedManager,
  byId: Map<string, RankedManager>,
): DuelResult | undefined {
  if (manager.duelOpponentId === undefined) return undefined
  const opponent = byId.get(manager.duelOpponentId)
  if (opponent === undefined) return undefined

  return duelResultFrom(manager.matchdayPoints, opponent.matchdayPoints)
}
