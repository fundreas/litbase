import { useQueries } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { toStartProbability, type StartProbability } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { TeamProfileResponse } from '@/api/types'

/**
 * A portrait changes when a player changes club or the club changes kit — so
 * once a transfer window, twice a season. Held for the same half hour as
 * [`useTeamProfile`](./useTeam.ts) because these are the *same cache entries*,
 * and a second figure on the same key would only mean whichever hook asked
 * first decided it.
 */
const STALE_MS = 30 * 60_000

/**
 * **Current portraits for players a payload names without picturing** —
 * player id → the CDN path, from the clubs' own squads.
 *
 * ## Why the clubs and not the player
 *
 * The one source of a face that is keyed by the id alone is the CDN pool,
 * `pool/playersbig/{id}.png`, and it is **frozen**: every file in it probed on
 * 2026-12-02 was last modified in 2024 — a handful in 2022, four in 2025, none
 * since — and 21 of the hundred best players of this season have no file there
 * at all. It answers kits two and three seasons old, which is exactly the
 * complaint the [Rangliste](./usePlayerRanking.ts) arrived with. Nothing
 * derives the live path from an id: `pim` is content-hashed and only a payload
 * can hand it over.
 *
 * `GET /v4/competitions/{id}/players/{id}` *is* public and *does* carry a
 * current `pim` — every one of that hundred, each file re-cut in July–September
 * 2026 — but it is **one request per player**, and a ranking is 25 to 100 rows
 * per list with five lists behind the chips.
 *
 * So the faces come from the clubs instead:
 * `GET /v4/leagues/{leagueId}/teams/{teamId}/teamprofile` is every player of
 * one club in one response, and **eighteen of them cover the entire
 * Bundesliga** — the whole top 100 of a season ranking spans all eighteen, so
 * there is no cheaper complete answer. These are the same cache entries the
 * [club page](./useTeam.ts) fills, so a session that has opened a Kader pays
 * less, and a second ranking pays nothing.
 *
 * ## It is asked for the clubs that need it, not for the league
 *
 * The caller passes the clubs whose rows are actually missing a face. A live
 * Kickbase ranking carries its own `pim` and asks for nothing; a pointcast
 * ranking names players without picturing them and asks for the clubs on
 * screen. That is what keeps the cost of this proportional to the problem
 * rather than to the league.
 *
 * A player no club lists — one who left the Bundesliga mid-season, and whose
 * `teamId` is empty for that reason — stays unpictured and falls back to
 * initials in [`Avatar`](../../components/ui/Avatar.tsx), which is the honest
 * answer and the one the pool used to fake with a four-year-old photograph.
 */
export function usePlayerPortraits(
  leagueId: string | undefined,
  /** The clubs to ask. Empty asks nothing. */
  teamIds: readonly string[],
): Map<string, string> {
  return useQueries({
    queries: teamIds.map((teamId) => clubQuery(leagueId, teamId)),
    /*
     * `combine`, where [`useLeagueOwnership`](./useLeagueOwnership.ts) rebuilds
     * its map per render instead. The difference is that this map needs a
     * **stable identity** and that one does not: the ranking maps a hundred
     * rows against it, so a new Map every render would mean a new array of
     * rows every render, for a result that did not change. React Query re-runs
     * this only when a query actually answers; a `useMemo` would need the
     * surrogate key over a fresh results array that the ownership fan-out's
     * own comment calls harder to trust than the work it saves.
     *
     * Module-level, so it is the same function on every render and React
     * Query can memoise on it.
     */
    combine: combinePortraits,
  })
}

/**
 * One club's squad, as both hooks here ask for it.
 *
 * Byte-for-byte what `useTeamProfile` caches — the wire DTO, with the mapping
 * left to its `select`. Sharing a query key means sharing the entry, and an
 * entry holding two different shapes depending on who fetched it would break
 * whichever hook read it second.
 */
function clubQuery(leagueId: string | undefined, teamId: string) {
  return {
    queryKey: qk.teamProfile(leagueId ?? 'none', teamId),
    enabled: leagueId !== undefined,
    staleTime: STALE_MS,
    queryFn: () =>
      get<TeamProfileResponse>(
        endpoints.leagues.teamProfile(leagueId as string, teamId),
      ),
  }
}

/**
 * **Kickbase's lineup-probability tier (`prob`) for every player of the given
 * clubs** — off the very club squads {@link usePlayerPortraits} reads, so a
 * screen that asks both for the same clubs pays for each club once.
 *
 * The club squad is the cheap source for players nobody in the league owns:
 * `teamprofile` carries `prob` on every player (probed 2026-12-14, all 25 of
 * one club), where the player detail would be one request per player.
 */
export function useClubStartProbabilities(
  leagueId: string | undefined,
  /** The clubs to ask. Empty asks nothing. */
  teamIds: readonly string[],
): Map<string, StartProbability> {
  return useQueries({
    queries: teamIds.map((teamId) => clubQuery(leagueId, teamId)),
    // Module-level for the same reason as `combinePortraits`.
    combine: combineStartProbabilities,
  })
}

/** Every club's players folded into one id → tier map. */
function combineStartProbabilities(
  profiles: { data: TeamProfileResponse | undefined }[],
): Map<string, StartProbability> {
  const byPlayerId = new Map<string, StartProbability>()
  for (const profile of profiles) {
    for (const player of profile.data?.it ?? []) {
      const tier = toStartProbability(player.prob)
      if (tier !== undefined) byPlayerId.set(player.i, tier)
    }
  }
  return byPlayerId
}

/** Every club's players folded into one id → portrait map. */
function combinePortraits(
  profiles: { data: TeamProfileResponse | undefined }[],
): Map<string, string> {
  const byPlayerId = new Map<string, string>()
  for (const profile of profiles) {
    for (const player of profile.data?.it ?? []) {
      if (player.pim !== undefined && player.pim !== '') {
        byPlayerId.set(player.i, player.pim)
      }
    }
  }
  return byPlayerId
}
