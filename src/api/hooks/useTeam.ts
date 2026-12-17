import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import {
  useLeagueOwnership,
  type LeagueOwnership,
} from '@/api/hooks/useLeagueOwnership'
import { matchdayEntry } from '@/api/hooks/useMatchdayPoints'
import {
  pointcastEventsQueryOptions,
  type PointcastMatchdayEvents,
} from '@/api/hooks/usePointcastEvents'
import { useRanking } from '@/api/hooks/useRanking'
import {
  toPosition,
  toStartProbability,
  toTrend,
  type TeamProfile,
  type TeamSquadOwner,
  type TeamSquadPlayer,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import type {
  PlayerDetailResponse,
  TeamProfilePlayer,
  TeamProfileResponse,
} from '@/api/types'

/**
 * Market values move once a night and Ligainsider revises a lineup probability
 * a few times a week, so half an hour is fresher than anything on the payload —
 * the same figure the squad page and the player detail use.
 */
const STALE_MS = 30 * 60_000

/**
 * **A club's entire squad, in one request.**
 *
 * `GET /v4/leagues/{leagueId}/teams/{teamId}/teamprofile` carries every player
 * with his market value, his seven-day change, his lineup-probability tier and
 * his availability, plus the club's own placement, record and total market
 * value, and the projected-XI poster.
 *
 * **Everything but the ownership**, which the payload also claims and gets
 * wrong — see below.
 *
 * ## What this replaced, and why
 *
 * Until 2026-09-05 the club page built its roster from
 * `/v4/competitions/{id}/players`, filtered by `tid`, and then fanned out one
 * request per player for the market value and the owner. Both halves were
 * wrong:
 *
 *  - **The filter matched nothing for seventeen clubs out of eighteen.** That
 *    endpoint is not "every player in a competition" despite its name and its
 *    published documentation: it is the matchday's **twenty-five best
 *    players**, points descending — see
 *    [`useCompetitionPlayers`](./useCompetition.ts). A club with nobody in the
 *    top 25 resolves to nothing at all, which is how it was found.
 *  - **The fan-out was twenty-six requests for what one answers.** Nothing but
 *    the 24-hour change (`tfhmvt`) still needs a per-player response, and that
 *    one column is not worth twenty-six requests — the profile's seven-day
 *    `sdmvt` is served here, and the
 *    [Kader](../../components/team/TeamSquadTab.tsx) labels it as the week it
 *    is.
 *
 * The neighbouring spellings all 404 (`/teams`, `/teams/{tid}`,
 * `/teams/{tid}/players`, `/teams/{tid}/squad`), which is why an earlier round
 * of probing concluded no per-club endpoint existed. Only `teamprofile`
 * resolves — see {@link endpoints.leagues.teamProfile}.
 *
 * ## Ownership does **not** come off this payload
 *
 * It carries `oui`/`onm` per player and they do not agree with the league:
 * players sitting in somebody's Kader came back unowned, and players sold weeks
 * ago still named their old manager. So the owner column is answered by
 * [`useLeagueOwnership`](./useLeagueOwnership.ts) instead, which reads every
 * manager's actual squad and is the current state by construction.
 *
 * `oui`/`onm` survive only as the **stand-in while that fan-out is in
 * flight**: a half-loaded fan-out would call half the league free agents, which
 * is worse than a stale name, so the payload's claim holds the column until
 * every squad is in. After that it is ignored outright — including when it
 * names an owner the squads do not.
 *
 * ## Names and faces for the owners
 *
 * Neither payload carries an avatar, so the standings supply the picture — one
 * cached request the ranking page has usually made already, and the same source
 * every other ownership badge in the app resolves a face from, so a manager
 * looks the same here as on a match lineup. It is also where the *name* comes
 * from once the squads are in, the squad payload naming only players.
 */
export function useTeamProfile(
  leagueId: string | undefined,
  teamId: string | undefined,
  /** The signed-in manager, whose own players are marked. */
  viewerId: string | undefined,
): UseQueryResult<TeamProfile> {
  const ranking = useRanking(leagueId)

  const managerById = new Map(
    (ranking.data?.managers ?? []).map((manager) => [manager.id, manager]),
  )

  /*
   * The authority on who owns whom. Gated on the league being known rather than
   * on the tab: the Kader is this page's main view and the entries are shared
   * with the duel, manager and live screens, so the fan-out is paid once per
   * session and read everywhere.
   */
  const ownership = useLeagueOwnership(leagueId, viewerId)

  return useQuery({
    queryKey: qk.teamProfile(leagueId ?? 'none', teamId ?? 'none'),
    enabled: leagueId !== undefined && teamId !== undefined,
    staleTime: STALE_MS,
    /*
     * `select` rather than mapping in `queryFn`, so the cache holds the wire
     * DTO — the rule the competition table had to learn the hard way, see
     * [API layer](../../../docs/api-layer.md#query-keys). It is load-bearing
     * here for a second reason too: the mapping closes over the standings and
     * the viewer, and both arrive *after* this response does. Mapping in
     * `queryFn` would freeze the owners' faces as whatever was known at fetch
     * time, and a page opened cold would show nameless badges for ever.
     */
    select: (data: TeamProfileResponse): TeamProfile => ({
      teamId: data.tid,
      teamName: data.tn,
      teamImage: data.tim,
      placement: data.pl,
      teamValue: data.tv ?? 0,
      wins: data.tw ?? 0,
      draws: data.td ?? 0,
      losses: data.tl ?? 0,
      players: (data.it ?? []).map((player) =>
        toSquadPlayer(player, managerById, viewerId, ownership),
      ),
      poster:
        data.plpim === undefined
          ? undefined
          : {
              image: data.plpim,
              sourceLogo: data.plpurl,
              updatedAt: data.ts,
            },
    }),
    queryFn: () =>
      get<TeamProfileResponse>(
        endpoints.leagues.teamProfile(leagueId as string, teamId as string),
      ),
  })
}

function toSquadPlayer(
  player: TeamProfilePlayer,
  managerById: Map<string, { id: string; name: string; image?: string }>,
  viewerId: string | undefined,
  ownership: LeagueOwnership,
): TeamSquadPlayer {
  return {
    id: player.i,
    name: player.n,
    position: toPosition(player.pos),
    image: player.pim,
    marketValue: player.mv ?? 0,
    marketValueTrend: toTrend(player.mvt),
    marketValueChangeWeek: weekChange(player),
    averagePoints: player.ap ?? 0,
    availability: player.st,
    startProbability: toStartProbability(player.prob),
    owner: toOwner(player, managerById, viewerId, ownership),
  }
}

/**
 * The seven-day change, unless the player had no value a week ago.
 *
 * Kickbase prices a new arrival up from zero, so `sdmvt` for one is his whole
 * market value rather than a week's movement — and a row reading `+15,0 Mio.`
 * beside a `15,0 Mio.` valuation is not a hot player, it is a player who did
 * not exist here on Monday. The equality is exact, not a heuristic: the change
 * can only equal the value when the value seven days ago was zero.
 *
 * `mv > 0` guards the other direction, where both are zero and nothing has
 * happened at all.
 */
function weekChange(player: TeamProfilePlayer): number | undefined {
  const value = player.mv ?? 0
  const change = player.sdmvt ?? 0
  if (value > 0 && change === value) return undefined
  return change
}

/**
 * The owning manager, or `undefined` for a free agent.
 *
 * **The squads decide**, as soon as all of them are in: a player is owned iff
 * some manager's Kader lists him, so absence from
 * [`useLeagueOwnership`](./useLeagueOwnership.ts)'s map is then the answer
 * rather than a gap — and `oui` is not consulted at all, not even when it
 * names somebody. That is the point: it was naming the wrong people.
 *
 * Until the fan-out completes, the payload's own claim stands in, so a page
 * opened cold shows owners immediately instead of a column of free agents that
 * fills in over a second.
 *
 * **`oui` is a number here and absent when nobody owns the player** — two
 * differences from the player-detail payload, where it is a string and the
 * *string* `"0"` stands in for "unowned". So this deliberately does not go
 * through `toOwnerId`: that function exists to strip the `"0"` placeholder, and
 * applied to a number it would either reject every owner or let a `0` through
 * as a real id. Absence is the whole test here.
 */
function toOwner(
  player: TeamProfilePlayer,
  managerById: Map<string, { id: string; name: string; image?: string }>,
  viewerId: string | undefined,
  ownership: LeagueOwnership,
): TeamSquadOwner | undefined {
  if (ownership.isComplete) return ownership.byPlayerId.get(player.i)

  if (player.oui === undefined) return undefined

  const id = String(player.oui)
  const manager = managerById.get(id)

  return {
    id,
    // The payload's own name first — it is on the same response as the
    // ownership itself, so it can never disagree with it. The standings are
    // consulted for the face, and for the name only if `onm` is missing.
    name: player.onm ?? manager?.name ?? 'Unbekannt',
    image: manager?.image,
    isViewer: id === viewerId,
    // Always `currentOwner`: a roster reads who owns the player *today* and
    // asserts nothing about any matchday's lineup. `ownerLabel` words exactly
    // this claim as "Gehört X".
    source: 'currentOwner',
    wasFielded: false,
  }
}

/* -------------------------------------------------------------------------- */
/* Season points                                                              */
/* -------------------------------------------------------------------------- */

/** What a club's players have scored — by matchday, and per player. */
export interface TeamPoints {
  /**
   * Matchday → the club's total.
   *
   * A matchday nobody scored in is **absent** rather than `0`: before a club
   * kicks off it has not scored nothing, it has not played.
   */
  byDay: Map<number, number>
  /**
   * Player id → his season total (`tp`).
   *
   * Absent for a player who has not featured, because the payload omits `tp`
   * entirely for one — the API's habit of dropping zeroed counters rather than
   * sending them. A consumer ranking on this must therefore treat missing as
   * "no total yet" rather than as nought, or a player whose response has simply
   * not landed sorts level with one who has never played.
   */
  totalByPlayerId: Map<string, number>
  isPending: boolean
}

/** Which club, and which of its matchdays, {@link useTeamPoints} adds up. */
export interface TeamPointsDays {
  competitionId: string | undefined
  teamId: string | undefined
  /** The matchdays the club has kicked off on — the only ones with a total. */
  days: readonly number[]
  /** Whether the per-matchday totals are wanted at all (the Spiele tab). */
  enabled: boolean
}

/**
 * **What the club's players have scored** — per matchday across the season, and
 * per player in total.
 *
 * ## Per matchday: pointcast's event files, Kickbase's `ph` for the gap
 *
 * Kickbase has no per-club, per-matchday figure, and its per-player one — `ph`
 * on `/v4/leagues/{id}/players/{pid}` — is **a five-matchday window**, not the
 * season: probed live on 2026-12-17 at matchday 13, every player carried
 * exactly five entries, 13 back to 9. Reading it as the whole season is what
 * left the Spiele column with figures on matchdays 1–5 (which were really
 * 9–13) and nothing after.
 *
 * The season comes from pointcast instead: `/v1/events/matchday/{md}.json`
 * lists **every player who was on the pitch** that matchday with his club and
 * his points ([pointcast.md](../../../docs/pointcast.md#match-events)), so a
 * club's total is one filter-and-sum over a file — one file per matchday,
 * shared by every club page and by the Saison-Wrapped. It also counts the club
 * as it *was*: a player sold in January still counts for the autumn he played
 * here, which a sum over today's squad cannot do. Checked against `ph` for
 * matchday 12: Ulreich 312, Kane 131 in both.
 *
 * The nightly run leaves a gap — the matchday just finished has no file until
 * that night, and a league outside the Bundesliga has none at all. Those days
 * are filled from the squad's `ph`, which always covers the latest five.
 *
 * ## Per player: `tp`
 *
 * The season total rides on the same player response, and `teamprofile`
 * carries only `ap`, the average per appearance, with no appearance count to
 * recover a total from — so the Übersicht's scorer card pays the fan-out.
 * Both tabs share the cache entries, so between them it is one fan-out;
 * `enabled` keeps the Kader and the Live tab off it.
 *
 * Nothing polls. A settled matchday's points cannot change, and the running
 * one belongs to the [Live tab](../../components/team/TeamLiveTab.tsx).
 */
export function useTeamPoints(
  leagueId: string | undefined,
  players: readonly TeamSquadPlayer[] | undefined,
  enabled: boolean,
  season: TeamPointsDays,
): TeamPoints {
  const roster = players ?? []

  const queries = useQueries({
    queries: roster.map((player) => ({
      queryKey: qk.playerDetail(leagueId ?? 'none', player.id),
      enabled: enabled && leagueId !== undefined,
      staleTime: STALE_MS,
      queryFn: () =>
        get<PlayerDetailResponse>(
          endpoints.leagues.player(leagueId as string, player.id),
        ),
    })),
  })

  const eventFiles = useQueries({
    queries: season.days.map((day) => ({
      ...pointcastEventsQueryOptions(season.competitionId, day),
      enabled: season.enabled && season.competitionId !== undefined,
    })),
  })

  /*
   * Rebuilt per render rather than memoised: `useQueries` hands back a fresh
   * array every time, so a memo would need a surrogate key harder to trust than
   * the arithmetic it saves. The same trade-off as everywhere else `useQueries`
   * is used in this codebase.
   */
  const byDay = new Map<number, number>()
  const covered = new Set<number>()
  for (const query of eventFiles) {
    const file = query.data
    if (file === undefined || file === null) continue
    covered.add(file.day)
    const total = clubTotal(file, season.teamId)
    if (total !== undefined) byDay.set(file.day, total)
  }

  const totalByPlayerId = new Map<string, number>()
  for (const query of queries) {
    const detail = query.data
    if (detail === undefined) continue
    addRecentPoints(byDay, covered, season.days, detail)
    // Omitted rather than `0` for a player who has not featured, so the map
    // stays honest about the difference between "none" and "not yet".
    if (detail.tp !== undefined) totalByPlayerId.set(detail.i, detail.tp)
  }

  return {
    byDay,
    totalByPlayerId,
    isPending:
      (enabled && queries.some((query) => query.isPending)) ||
      (season.enabled &&
        eventFiles.some((query) => query.isEnabled && query.isPending)),
  }
}

/**
 * One club's points in one matchday's event file — `undefined` if none of its
 * players is listed, which on a finished matchday cannot happen and so means
 * the club did not play.
 */
function clubTotal(
  file: PointcastMatchdayEvents,
  teamId: string | undefined,
): number | undefined {
  if (teamId === undefined) return undefined
  let total: number | undefined
  for (const player of file.players.values()) {
    if (player.teamId !== teamId) continue
    total = (total ?? 0) + player.points
  }
  return total
}

/**
 * Fold one player's `ph` window into the matchdays pointcast has no file for.
 *
 * `ph` is **newest first** and anchored on `day` — the trap
 * [`matchdayEntry`](./useMatchdayPoints.ts) exists to hold in one place — so
 * the days are read through that function rather than off the array. A day
 * outside the window comes back `undefined` and contributes nothing, as does
 * one the player missed: there is no `p` to add.
 */
function addRecentPoints(
  totals: Map<number, number>,
  covered: ReadonlySet<number>,
  days: readonly number[],
  detail: PlayerDetailResponse,
): void {
  for (const day of days) {
    if (covered.has(day)) continue
    const points = matchdayEntry(detail, day)?.p
    if (points === undefined) continue
    totals.set(day, (totals.get(day) ?? 0) + points)
  }
}
