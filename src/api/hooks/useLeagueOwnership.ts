import { useQueries } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useRanking } from '@/api/hooks/useRanking'
import type { TeamSquadOwner } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { ManagerSquadResponse } from '@/api/types'

/**
 * A squad changes when a transfer goes through, which is a few times a day at
 * most — the same five minutes {@link useManagerSquad} holds its own entry
 * for, and deliberately the same number, because these are the *same cache
 * entries*.
 */
const STALE_MS = 5 * 60_000

/** Who owns whom in the league, as the managers' own squads state it. */
export interface LeagueOwnership {
  /** Player id → the manager holding him. Absent means **nobody does**. */
  byPlayerId: Map<string, TeamSquadOwner>
  /**
   * Every manager's squad has arrived, so absence from the map is a *fact*
   * rather than a gap. Until then a caller must not read "unowned" out of it —
   * see the fallback in [`useTeamProfile`](./useTeam.ts).
   */
  isComplete: boolean
  isPending: boolean
  /**
   * The standings or at least one squad failed, so the map will not complete
   * by waiting. A caller that has to have the whole league says so rather
   * than spinning.
   */
  isError: boolean
  /** Asks again for whatever failed. */
  retry: () => void
}

/**
 * **Who in the league owns which player** — read off every manager's squad,
 * not off whatever a club payload claims.
 *
 * ## Why this exists rather than `teamprofile`'s own `oui`
 *
 * `GET /v4/leagues/{leagueId}/teams/{teamId}/teamprofile` carries `oui`/`onm`
 * per player, and that is what the [club Kader](../../components/team/TeamSquadTab.tsx)
 * used to render. It does not agree with the league: players plainly sitting in
 * a manager's Kader came back unowned, and players long since sold still named
 * their old owner. Whatever that field is derived from, it is not the current
 * state — so the page now asks the only source that *is* the current state, the
 * squads themselves.
 *
 * The squad endpoint is the authority by construction: a player is owned iff
 * some manager's `managers/{userId}/squad` lists him. There is no second
 * opinion to reconcile and nothing to go stale between two payloads.
 *
 * ## What it costs
 *
 * One request per manager — ten to twenty in a normal league — against the
 * **same query keys** [`useManagerSquad`](./useManagerRoster.ts) and
 * [`useMatchdayPlayerCounts`](./useMatchdayPlayerCounts.ts) use. So a session
 * that has opened a duel, the manager list or a live matchday has most of them
 * in cache already, and opening a club page afterwards costs the remainder.
 * Held for five minutes, never polled: ownership moves on transfers, not on a
 * clock.
 *
 * There is no bulk spelling of this. `ranking`'s `lp` is the fielded eleven,
 * not the squad, and the market payload only knows about players currently on
 * sale.
 *
 * ## Absence is only meaningful once every squad is in
 *
 * A half-loaded fan-out would say "free agent" about half the league, which is
 * a worse answer than a stale one. {@link LeagueOwnership.isComplete} is how a
 * caller tells the two apart, and the club page keeps showing the payload's own
 * claim until it flips.
 */
export function useLeagueOwnership(
  leagueId: string | undefined,
  /** The signed-in manager, whose own players are marked. */
  viewerId: string | undefined,
  /** `false` switches the whole fan-out off for a page that is not showing it. */
  enabled = true,
): LeagueOwnership {
  const ranking = useRanking(leagueId)
  const managers = ranking.data?.managers ?? []

  const squads = useQueries({
    queries: managers.map((manager) => ({
      queryKey: qk.managerSquad(leagueId ?? 'none', manager.id),
      enabled: enabled && leagueId !== undefined,
      staleTime: STALE_MS,
      queryFn: () =>
        get<ManagerSquadResponse>(
          endpoints.leagues.managerSquad(leagueId as string, manager.id),
        ),
    })),
  })

  /*
   * Rebuilt per render rather than memoised, as everywhere else `useQueries` is
   * read in this codebase: the hook hands back a fresh array every time, so a
   * memo would need a surrogate key harder to trust than the few hundred map
   * writes it saves.
   */
  const byPlayerId = new Map<string, TeamSquadOwner>()
  managers.forEach((manager, index) => {
    for (const player of squads[index]?.data?.it ?? []) {
      byPlayerId.set(player.pi, {
        id: manager.id,
        name: manager.name,
        image: manager.image,
        isViewer: manager.id === viewerId,
        // Always `currentOwner`: this is who holds the player *today* and says
        // nothing about any matchday's lineup, which is what `ownerLabel`
        // words as "Gehört X".
        source: 'currentOwner',
        wasFielded: false,
      })
    }
  })

  return {
    byPlayerId,
    isComplete:
      enabled &&
      ranking.data !== undefined &&
      managers.length > 0 &&
      squads.every((squad) => squad.data !== undefined),
    isPending:
      enabled && (ranking.isPending || squads.some((squad) => squad.isPending)),
    isError:
      enabled && (ranking.isError || squads.some((squad) => squad.isError)),
    retry: () => {
      if (ranking.isError) void ranking.refetch()
      for (const squad of squads) {
        if (squad.isError) void squad.refetch()
      }
    },
  }
}
