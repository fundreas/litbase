import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { toManagerHistory } from '@/api/hooks/useManagerPerformance'
import { useMatchdayMatches } from '@/api/hooks/useMatchday'
import { mapMarketValue, playerMarketValueQuery } from '@/api/hooks/usePlayer'
import {
  toPlayerMatchBreakdown,
  useEventTypeNames,
} from '@/api/hooks/usePlayerMatchEvents'
import { usePointcastMatchday } from '@/api/hooks/usePlayerRanking'
import {
  pointcastPositionsQueryOptions,
  usePointcast,
} from '@/api/hooks/usePointcast'
import { toRankedManager } from '@/api/hooks/useRanking'
import { useSquad } from '@/api/hooks/useSquad'
import {
  marketValueAt,
  matchdayState,
  toPosition,
  type MatchdayMatch,
  type PointcastMatchday,
  type PositionKey,
  type SeasonSchedule,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import type {
  ActivitiesFeedResponse,
  ActivityTransferData,
  ManagerPerformanceResponse,
  ManagerTransferEntry,
  ManagerTransfersResponse,
  PlayerCenterResponse,
  PlayerMarketValueResponse,
  RankingResponse,
  TeamcenterPlayer,
  TeamcenterResponse,
} from '@/api/types'
import { ACTIVITY_TYPE } from '@/api/types'
import { categoriesByTypeId, structuralOf } from '@/lib/dritteHalbzeit/events'
import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type {
  DuelHistoryDay,
  ReportFixture,
  ReportInput,
  ReportManager,
  ReportPlayer,
  ReportSale,
  ReportTransfer,
} from '@/lib/dritteHalbzeit/types'
import { Limiter } from '@/lib/limiter'

/**
 * **Everything one closed matchday needs, fetched only once the reader asks
 * for it** — the data half of
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md).
 *
 * Nothing here runs until `enabled` goes true, which is the button being
 * tapped. That is the whole reason this is a hook of its own rather than part
 * of the page: opening the page must cost one request (the schedule it already
 * had), and starting the report may cost two hundred.
 *
 * ## The fan-out, in the order it unblocks
 *
 * | Stage | Requests | For |
 * | ----- | -------- | --- |
 * | the standings of `N` and `N-1` | 2 | points, placements, team value at kick-off, duel pairings |
 * | one `teamcenter` per manager per day | 2·M | who had whom, who was fielded, points per player |
 * | one `playercenter` per **fielded** and per departed player | ≈ 11·M | every scoring action |
 * | one market-value series per fielded player | ≈ 11·M | his value at kick-off |
 * | the transfer feed, the fixtures, the club list, the event catalogue, the pointcast file, the viewer's season | 6 | fees, clubs, names, positions, the viewer's own form |
 * | one standings call per earlier matchday | `N` | duel streaks — **duel leagues only** |
 * | one transfer log per manager, paged | ≥ 2·M | realised transfer profit — *Transferbilanz* |
 *
 * The last four stages depend on the squads, so they start when those land.
 * Every stage is an ordinary React Query entry under the app's existing keys,
 * so a manager whose squad has already been looked at this session, or a
 * player whose chart has, costs nothing.
 *
 * ## Two departures from the plan, both to save requests
 *
 *  - **Breakdowns only for the eleven.** The report counts only fielded
 *    players towards a manager, so a benched player's actions are never read —
 *    the bench's *points* are on the `teamcenter` payload already. That halves
 *    the heaviest stage.
 *  - **The fixture a player played comes off `teamcenter`'s `mi`**, not out of
 *    the breakdowns, so *Spiel des Spieltags* costs nothing.
 *
 * ## Why a limiter
 *
 * Six at a time through [`Limiter`](../../lib/limiter.ts) — probed as safe,
 * and the one thing standing between a twenty-manager league and three hundred
 * simultaneous connections. See that file for why the slot is released in a
 * `finally`.
 */

/** A closed matchday cannot change. Shared with the
 * [Saison-Wrapped](./useSeasonWrapped.ts), which reads the same entries. */
export const FOREVER = { staleTime: Infinity, gcTime: 60 * 60_000 } as const

/** How many of the heavy per-player requests run at once. */
const CONCURRENCY = 6

/**
 * **One limiter for every story fan-out**, exported so the
 * [Saison-Wrapped](./useSeasonWrapped.ts) queues behind the same six slots
 * rather than opening six more of its own.
 */
export const limiter = new Limiter(CONCURRENCY)

/** How far back the transfer feed is walked for fees. One call in practice. */
const FEED_MAX = 1000

/**
 * A guard against a log that never answers an empty page, not a budget: the
 * walk ends at the first empty page. It was 8 until 2026-12-16, which could
 * cut a busy trader's oldest deals — the pre-season ones — out of the
 * [Saison-Wrapped](./useSeasonWrapped.ts).
 */
const TRANSFER_LOG_PAGES = 100

/**
 * **One manager's whole transfer log**, every page of it.
 *
 * The page size is not documented and the one log probed fitted in a single
 * page, so this walks `?start=` until a page comes back empty — one extra
 * request per manager in the usual case, which is what tells "the end" from
 * "a full page". A sale and the purchase it closes can be months apart, so the
 * first page alone is not enough for a manager who trades a lot.
 */
export async function fetchTransferLog(
  leagueId: string,
  managerId: string,
): Promise<ManagerTransfersResponse> {
  const entries: ManagerTransferEntry[] = []
  for (let page = 0; page < TRANSFER_LOG_PAGES; page += 1) {
    const data = await limiter.run(() =>
      get<ManagerTransfersResponse>(
        endpoints.leagues.managerTransfers(leagueId, managerId),
        { params: { start: entries.length } },
      ),
    )
    const items = data.it ?? []
    if (items.length === 0) break
    entries.push(...items)
  }
  return { u: managerId, it: entries }
}

export interface DritteHalbzeitProgress {
  done: number
  total: number
}

export interface DritteHalbzeitData {
  /** The finished input, once every stage has answered. */
  input?: ReportInput
  progress: DritteHalbzeitProgress
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

export function useDritteHalbzeitData({
  leagueId,
  competitionId,
  day,
  viewerId,
  schedule,
  enabled,
}: {
  leagueId: string | undefined
  competitionId: string | undefined
  day: number | undefined
  viewerId: string | undefined
  schedule: SeasonSchedule | undefined
  /** The report was started. Nothing is fetched before this is true. */
  enabled: boolean
}): DritteHalbzeitData {
  const on = enabled && leagueId !== undefined && day !== undefined

  /* ---------------------------------------------------------------- stage 1 */

  const standings = useQueries({
    queries: [day, day === undefined ? undefined : day - 1].map((entry) => {
      const options = rankingDayQueryOptions(
        leagueId,
        entry !== undefined && entry >= 1 ? entry : undefined,
        false,
      )
      return { ...options, ...FOREVER, enabled: on && options.enabled }
    }),
  })

  const current = standings[0]?.data
  const previous = standings[1]?.data

  const managerIds = useMemo(
    () => (current?.us ?? []).map((user) => user.i),
    [current],
  )
  const isDuelMode = (current?.us ?? []).some((user) => user.hhpl !== undefined)

  /* ---------------------------------------------------------------- stage 2 */

  const squadQueries = useQueries({
    queries: managerIds.flatMap((managerId) =>
      [day, day === undefined ? undefined : day - 1].map((entry) => ({
        queryKey: qk.matchdaySquad(leagueId ?? 'none', managerId, entry ?? 0),
        enabled: on && entry !== undefined && entry >= 1,
        ...FOREVER,
        queryFn: () =>
          get<TeamcenterResponse>(
            endpoints.leagues.managerTeamcenter(leagueId as string, managerId),
            { params: { dayNumber: entry } },
          ),
      })),
    ),
  })

  /**
   * **Everything below reads the cache, not the query results.**
   *
   * `useQueries` hands back a fresh array on every render, so a memo that
   * depended on one would rebuild two hundred players' worth of objects every
   * frame — and hand the pure builders a new input each time, which would in
   * turn rebuild the whole story. Reading the same entries through
   * `queryClient.getQueryData` keeps the dependency lists down to the ids and
   * one "has it landed" flag, both of which are stable, and it is the *same*
   * data: the results above are what put it there, and a closed matchday's
   * entries never move again.
   */
  const queryClient = useQueryClient()

  /* Same rule as the progress count below: a disabled entry — every `N-1`
     request on matchday 1 — is not something to wait for. */
  const squadsReady =
    squadQueries.length > 0 &&
    squadQueries.every((query) => !query.isEnabled || !query.isPending)

  /** The two squads of every manager, zipped back onto the ids. */
  const squads = useMemo(() => {
    const byManagerId = new Map<
      string,
      { now?: TeamcenterResponse; before?: TeamcenterResponse }
    >()
    if (!squadsReady || day === undefined) return byManagerId
    for (const managerId of managerIds) {
      byManagerId.set(managerId, {
        now: queryClient.getQueryData<TeamcenterResponse>(
          qk.matchdaySquad(leagueId ?? 'none', managerId, day),
        ),
        before: queryClient.getQueryData<TeamcenterResponse>(
          qk.matchdaySquad(leagueId ?? 'none', managerId, day - 1),
        ),
      })
    }
    return byManagerId
  }, [squadsReady, managerIds, queryClient, leagueId, day])

  /** Fielded on `N`, by player id → the manager who fielded him. */
  const fieldedIds = useMemo(() => {
    const ids: string[] = []
    for (const entry of squads.values()) {
      for (const player of entry.now?.lp ?? []) ids.push(player.i)
    }
    return ids
  }, [squads])

  /** Held on `N-1` and gone on `N`. */
  const departedIds = useMemo(() => {
    const held = new Set<string>()
    for (const entry of squads.values()) {
      for (const player of [
        ...(entry.now?.lp ?? []),
        ...(entry.now?.nlp ?? []),
      ]) {
        held.add(player.i)
      }
    }
    const gone: string[] = []
    for (const entry of squads.values()) {
      for (const player of [
        ...(entry.before?.lp ?? []),
        ...(entry.before?.nlp ?? []),
      ]) {
        if (!held.has(player.i)) gone.push(player.i)
      }
    }
    return [...new Set(gone)]
  }, [squads])

  /* ---------------------------------------------------------------- stage 3 */

  const breakdownIds = useMemo(
    () => [...new Set([...fieldedIds, ...departedIds])],
    [fieldedIds, departedIds],
  )

  const breakdowns = useQueries({
    queries: breakdownIds.map((playerId) => ({
      queryKey: qk.playerCenter(leagueId ?? 'none', playerId, day ?? 0),
      enabled: on,
      ...FOREVER,
      // A player who never appeared in this league's squad answers 404; the
      // page it would have fed drops out rather than the whole report failing.
      retry: false,
      queryFn: () =>
        limiter.run(() =>
          get<PlayerCenterResponse>(
            endpoints.leagues.playerCenter(leagueId as string, playerId),
            { params: { dayNumber: day } },
          ),
        ),
    })),
  })

  /* ---------------------------------------------------------------- stage 4 */

  const values = useQueries({
    queries: fieldedIds.map((playerId) => {
      const options = playerMarketValueQuery(leagueId, playerId)
      return {
        ...options,
        ...FOREVER,
        enabled: on && options.enabled,
        retry: false,
        select: mapMarketValue,
        queryFn: () => limiter.run(() => options.queryFn()),
      }
    }),
  })

  /* ---------------------------------------------------------------- stage 5 */

  const names = useEventTypeNames(on)
  const teams = useTeamDirectory(on ? competitionId : undefined)
  const fixtures = useMatchdayMatches(on ? competitionId : undefined, day)
  const scorers = usePointcastMatchday(on ? competitionId : undefined, day)
  /* The matchday's frozen forecast, for *Plansoll*. Disabled — and so not
     waited for — in a competition pointcast does not cover; a 404 is `null`. */
  const forecast = usePointcast(on ? competitionId : undefined, day)
  const indexPositions = useQuery(
    pointcastPositionsQueryOptions(competitionId, on),
  )
  const ownSquad = useSquad(on ? leagueId : undefined)

  /**
   * **Every manager's season, one request each.**
   *
   * The season pages — a personal best, the league's record score, a run of
   * matchday wins — need per-matchday points for the whole league, and the
   * standings carry none: `sp` is cumulative and `mdp` is one matchday.
   *
   * Two routes were available. One `/ranking?dayNumber=` per matchday played
   * is `N` requests and grows all season; one `/managers/{id}/performance` per
   * manager is `M` and does not. By matchday 11 a ten-manager league is
   * already ahead on the second, it is the same entry the
   * [manager page](../../pages/ManagerDetailPage.tsx) fills, and it carries
   * `tw` — Kickbase's own "won the matchday" flag — which the ranking route
   * would have made the report derive. So: one per manager.
   */
  const seasons = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerPerformance(leagueId ?? 'none', managerId),
      enabled: on,
      ...FOREVER,
      queryFn: () =>
        limiter.run(() =>
          get<ManagerPerformanceResponse>(
            endpoints.leagues.managerPerformance(leagueId as string, managerId),
          ),
        ),
    })),
  })

  /**
   * **Every manager's transfer log** — what *Transferbilanz* is built on.
   *
   * The activity feed below would be one request instead of `M`, but it names
   * the two ends of a deal by display name and holds no purchase older than
   * its window, so a sale could not be matched to what the player once cost.
   * A failed log drops that manager off the page; it never fails the report.
   */
  const transferLogs = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerTransfers(leagueId ?? 'none', managerId),
      enabled: on,
      ...FOREVER,
      retry: false,
      queryFn: () => fetchTransferLog(leagueId as string, managerId),
    })),
  })

  const transfers = useQuery({
    queryKey: [...qk.activities(leagueId ?? 'none'), 'transfers', FEED_MAX],
    enabled: on,
    ...FOREVER,
    queryFn: () =>
      get<ActivitiesFeedResponse>(
        endpoints.leagues.activitiesFeed(leagueId as string),
        {
          params: { start: 0, max: FEED_MAX, filter: ACTIVITY_TYPE.TRANSFER },
        },
      ),
  })

  /* ---------------------------------------------------------------- stage 6 */

  /**
   * Duel leagues only: every finished matchday up to this one, for the
   * streaks. The same cache entries the
   * [form strip](./useDuelForm.ts) fills, so a reader who has been on the
   * Matchcenter pays for few of them.
   */
  const duelDays = useMemo(() => {
    if (!isDuelMode || day === undefined) return []
    return (schedule?.matchdays ?? [])
      .filter(
        (matchday) =>
          matchday.day <= day && matchdayState(matchday) === 'finished',
      )
      .map((matchday) => matchday.day)
  }, [isDuelMode, day, schedule])

  const duelQueries = useQueries({
    queries: duelDays.map((entry) => ({
      ...rankingDayQueryOptions(leagueId, entry, false),
      ...FOREVER,
      enabled: on,
    })),
  })

  /* ------------------------------------------------------------- assembling */

  const everything = [
    ...standings,
    ...squadQueries,
    ...breakdowns,
    ...values,
    ...duelQueries,
    ...seasons,
    ...transferLogs,
    names,
    teams,
    fixtures,
    scorers,
    forecast,
    indexPositions,
    ownSquad,
    transfers,
  ]

  /**
   * **A disabled query never stops being pending**, so it must not be counted.
   *
   * React Query reports `status: 'pending'` for an entry that is switched off,
   * which is right — it has no data — and fatal here, because this hook is a
   * progress bar over a list of queries that is *deliberately* part-disabled:
   * on matchday 1 every `N-1` request is off, a viewer who is not a member of
   * the league has no season to fetch, and a competition pointcast does not
   * cover has no file. Counting those as outstanding would leave the bar at
   * 96% for ever and the report would never play.
   *
   * `isEnabled` is the observer's own answer to "is this switched on", so it
   * tracks the `enabled` flags above without this needing to restate any of
   * them.
   */
  const outstanding = everything.filter(
    (query) => query.isEnabled && query.isPending,
  ).length

  const progress = {
    done: everything.length - outstanding,
    total: everything.length,
  }

  // The two standings calls are the only ones the report cannot be built
  // without: everything else has a page that drops out. So they alone decide
  // failure, and a single dead breakdown does not throw the story away.
  const fatal = standings.find((query) => query.isError)

  const isPending = on && outstanding > 0

  const settled = on && !isPending && current !== undefined && day !== undefined

  /** The ids the season fan-out was asked for, in the order it answered. */
  const seasonIds = managerIds

  /**
   * The matchday itself and the one before it, out of the schedule — the
   * window a transfer had to fall in to have shaped this weekend, and the
   * last kick-off, which is where "after the matchday" starts for a market
   * value.
   */
  const matchday = schedule?.matchdays.find((entry) => entry.day === day)
  const beforeMatchday = schedule?.matchdays.find(
    (entry) => entry.day === (day ?? 0) - 1,
  )
  const windowFrom = beforeMatchday?.end
  const windowTo = matchday?.start
  const previousKickoff = beforeMatchday?.start
  const lastKickoff = matchday?.end

  /**
   * The builders' input, assembled **once**, in the render where the last
   * request lands.
   *
   * Every heavy array is read out of the cache rather than off the query
   * results, for the reason given at `squads` above — so this memo's
   * dependencies are ids, flags and query data whose identities are stable,
   * and the list below is the real one rather than a trimmed one with a
   * suppression on top.
   */
  const input = useMemo(() => {
    if (!settled || current === undefined || day === undefined) return undefined

    const breakdownData = breakdownIds.map((playerId) =>
      queryClient.getQueryData<PlayerCenterResponse>(
        qk.playerCenter(leagueId ?? 'none', playerId, day),
      ),
    )
    const valueData = fieldedIds.map((playerId) => {
      const raw = queryClient.getQueryData<PlayerMarketValueResponse>(
        qk.playerMarketValue(leagueId ?? 'none', playerId),
      )
      return raw === undefined ? undefined : mapMarketValue(raw)
    })
    const duelData = duelDays.map((entry) =>
      queryClient.getQueryData<RankingResponse>(
        qk.rankingDay(leagueId ?? 'none', entry),
      ),
    )

    return assemble({
      day,
      leagueId: leagueId as string,
      viewerId,
      isDuelMode,
      current,
      previous,
      managerIds,
      squads,
      breakdownIds,
      breakdownData,
      fieldedIds,
      valueData,
      categories: categoriesByTypeId(names.data),
      eventNames: names.data,
      teams: teams.data,
      fixtures: fixtures.data,
      scorers: scorers.data,
      forecast: forecast.data,
      ownSquadPositions: new Map(
        (ownSquad.data ?? []).map((member) => [member.id, member.position]),
      ),
      indexPositions: indexPositions.data,
      transfers: transfers.data,
      duelDays,
      duelData,
      seasonData: seasonIds.map((managerId) =>
        queryClient.getQueryData<ManagerPerformanceResponse>(
          qk.managerPerformance(leagueId ?? 'none', managerId),
        ),
      ),
      seasonIds,
      transferLogData: seasonIds.map((managerId) =>
        queryClient.getQueryData<ManagerTransfersResponse>(
          qk.managerTransfers(leagueId ?? 'none', managerId),
        ),
      ),
      windowFrom,
      windowTo,
      previousKickoff,
      lastKickoff,
    })
  }, [
    settled,
    queryClient,
    leagueId,
    day,
    viewerId,
    isDuelMode,
    current,
    previous,
    managerIds,
    squads,
    breakdownIds,
    fieldedIds,
    duelDays,
    names.data,
    teams.data,
    fixtures.data,
    scorers.data,
    forecast.data,
    indexPositions.data,
    ownSquad.data,
    transfers.data,
    seasonIds,
    windowFrom,
    windowTo,
    previousKickoff,
    lastKickoff,
  ])

  return {
    input,
    progress,
    isPending,
    isError: fatal !== undefined,
    error: fatal?.error,
    refetch: () => {
      for (const query of everything) void query.refetch()
    },
  }
}

/* -------------------------------------------------------------------------- */
/* The wire → the builders' input                                             */
/* -------------------------------------------------------------------------- */

export interface AssembleArgs {
  day: number
  leagueId: string
  viewerId: string | undefined
  isDuelMode: boolean
  current: RankingResponse
  previous: RankingResponse | undefined
  managerIds: string[]
  squads: Map<string, { now?: TeamcenterResponse; before?: TeamcenterResponse }>
  breakdownIds: string[]
  breakdownData: Array<PlayerCenterResponse | undefined>
  fieldedIds: string[]
  valueData: Array<ReturnType<typeof mapMarketValue> | undefined>
  categories: Map<number, EventCategory>
  eventNames: Map<number, string> | undefined
  teams: Map<string, { id: string; name: string; image?: string }> | undefined
  fixtures: MatchdayMatch[] | undefined
  scorers:
    | {
        byPosition: Record<
          PositionKey,
          Array<{
            id: string
            lastName: string
            teamId: string
            position: PositionKey
            points: number
            minutesPlayed?: number
          }>
        >
      }
    | null
    | undefined
  /**
   * pointcast's forecast file for the matchday — used only once it is
   * **frozen**, since a file still being rewritten may already know the
   * result it is meant to be measured against.
   */
  forecast?: PointcastMatchday | null
  ownSquadPositions: Map<string, PositionKey>
  /**
   * The pointcast's [player index](./usePointcast.ts): today's position of
   * every Bundesliga player it predicts, for the men the matchday's ranking
   * file does not list because they did not score.
   */
  indexPositions?: ReadonlyMap<string, PositionKey>
  transfers: ActivitiesFeedResponse | undefined
  duelDays: number[]
  duelData: Array<RankingResponse | undefined>
  seasonIds: string[]
  seasonData: Array<ManagerPerformanceResponse | undefined>
  /** One transfer log per entry of `seasonIds`, where it answered. */
  transferLogData: Array<ManagerTransfersResponse | undefined>
  /** The previous matchday's first kick-off — where last week's values stood. */
  previousKickoff: string | undefined
  /** The transfer window: previous matchday's last kick-off → this one's first. */
  windowFrom: string | undefined
  windowTo: string | undefined
  /** This matchday's last kick-off, where "after the matchday" begins. */
  lastKickoff: string | undefined
}

export function assemble(args: AssembleArgs): ReportInput {
  const {
    day,
    leagueId,
    viewerId,
    isDuelMode,
    current,
    previous,
    managerIds,
    squads,
    breakdownIds,
    breakdownData,
    fieldedIds,
    valueData,
    categories,
    eventNames,
    scorers,
    ownSquadPositions,
    indexPositions,
    transfers,
  } = args

  const previousById = new Map(
    (previous?.us ?? []).map((user) => [user.i, toRankedManager(user)]),
  )

  /* -- positions ---------------------------------------------------------- */

  const positions = new Map<string, PositionKey>(ownSquadPositions)
  // The same file carries Kickbase's own minutes for the men it lists.
  const fileMinutes = new Map<string, number>()
  for (const list of Object.values(scorers?.byPosition ?? {})) {
    for (const scorer of list) {
      if (!positions.has(scorer.id)) positions.set(scorer.id, scorer.position)
      if (scorer.minutesPlayed !== undefined) {
        fileMinutes.set(scorer.id, scorer.minutesPlayed)
      }
    }
  }
  for (const [playerId, position] of indexPositions ?? []) {
    if (!positions.has(playerId)) positions.set(playerId, position)
  }

  /* -- breakdowns --------------------------------------------------------- */

  const breakdownByPlayerId = new Map(
    breakdownIds.map((playerId, index) => [playerId, breakdownData[index]]),
  )
  const valueByPlayerId = new Map(
    fieldedIds.map((playerId, index) => [playerId, valueData[index]]),
  )

  /**
   * **The moment the matchday's values were in force.**
   *
   * A market value stamped `D` comes into force at `D` 20:00 UTC, so the
   * figure standing at a Friday 19:30 kick-off is the one stamped the day
   * before. [`marketValueAt`](../models.ts) already walks a series to the last
   * entry at or before a moment, so it is handed the kick-off itself: the
   * player's own fixture where `teamcenter` named one (`md`), the matchday's
   * first kick-off otherwise.
   */
  const firstKickoff = (args.fixtures ?? [])
    .map((match) => match.kickoff)
    .sort((left, right) => left.localeCompare(right))[0]

  /* -- managers ----------------------------------------------------------- */

  const managers: ReportManager[] = (current.us ?? []).map((user) => {
    const ranked = toRankedManager(user)
    const before = previousById.get(user.i)
    const squad = squads.get(user.i)
    const manager: ReportManager = {
      id: ranked.id,
      name: ranked.name,
      image: ranked.image,
      isViewer: ranked.id === viewerId,
      points: ranked.matchdayPoints,
      placement: ranked.matchdayPlacement,
      seasonPoints: ranked.seasonPoints,
      seasonPlacement: ranked.seasonPlacement,
      teamValue: ranked.teamValue,
      fieldedCount: (squad?.now?.lp ?? []).length,
    }
    if (before !== undefined) {
      manager.previous = {
        seasonPlacement: before.seasonPlacement,
        seasonPoints: before.seasonPoints,
        teamValue: before.teamValue,
        points: before.matchdayPoints,
      }
    }
    if (isDuelMode) {
      manager.duel = {
        opponentId: ranked.duelOpponentId,
        duelPoints: ranked.duelMatchdayPoints,
        /* `hhsp` is the running duel total, and it is what the duel table is
           ranked on — Kickbase points are only its tie-break. The stories
           compare managers through
           [`compareTable`](../../lib/story/standings.ts), which needs it. */
        seasonPoints: ranked.duelPoints,
        previousSeasonPoints: before?.duelPoints,
        placement: ranked.duelPlacement,
        previousPlacement: before?.duelPlacement,
      }
    }
    return manager
  })

  /* -- players ------------------------------------------------------------ */

  /** Filled as the players are mapped — see {@link readStructural}. */
  const halfTimeByMatchId = new Map<string, number>()

  const toPlayer = (
    wire: TeamcenterPlayer,
    managerId: string,
    wasFielded: boolean,
    withBreakdown: boolean,
  ): ReportPlayer => {
    const breakdown = withBreakdown
      ? breakdownByPlayerId.get(wire.i)
      : undefined
    const mapped =
      breakdown === undefined
        ? undefined
        : toPlayerMatchBreakdown(breakdown, eventNames)
    const history = valueByPlayerId.get(wire.i)
    const value = marketValueAt(history, wire.md ?? firstKickoff)

    const structural = readStructural(breakdown, eventNames)
    if (structural.halfTime !== undefined && wire.mi !== undefined) {
      halfTimeByMatchId.set(String(wire.mi), structural.halfTime)
    }

    const events = (mapped?.events ?? []).map((event) => ({
      id: event.id,
      name: event.name,
      points: event.points,
      minute: event.minute,
      isFullTime: event.kind === 'fulltime',
      ...(event.typeId === undefined
        ? {}
        : categories.has(event.typeId)
          ? { category: categories.get(event.typeId) }
          : {}),
    }))

    /* Sent off counts as leaving the pitch, and it may be earlier than any
       substitution entry — a red card in the 20th minute is the one the
       [Früh geduscht](../../lib/dritteHalbzeit/insightPages.ts) page is
       actually about. */
    const sentOff = events
      .filter(
        (event) =>
          event.category === 'red' || event.category === 'secondYellow',
      )
      .map((event) => event.minute)
    const leftAt = [
      ...(structural.offMinute === undefined ? [] : [structural.offMinute]),
      ...sentOff,
    ]

    const player: ReportPlayer = {
      id: wire.i,
      name: wire.n,
      teamId: String(wire.tid),
      managerId,
      points: wire.p ?? 0,
      wasFielded,
      events,
      hasBreakdown: mapped !== undefined,
      didPlay: structural.started || structural.cameOn,
      didStart: structural.started,
      cameOnAsSub: structural.cameOn,
      ...(leftAt.length === 0 ? {} : { leftAtMinute: Math.min(...leftAt) }),
    }
    const minutes = wasFielded ? fileMinutes.get(wire.i) : undefined
    if (minutes !== undefined) player.minutes = minutes
    if (mapped?.correction !== undefined) {
      player.correction = mapped.correction.points
    }
    const after = valueAfterMatchday(history, args.lastKickoff)
    if (after !== undefined) player.valueAfter = after
    const position =
      wire.pos === undefined ? positions.get(wire.i) : toPosition(wire.pos)
    if (position !== undefined) player.position = position
    if (wire.pim !== undefined) player.image = wire.pim
    if (wire.mi !== undefined) player.matchId = String(wire.mi)
    if (value?.value !== undefined) player.marketValue = value.value
    const valueBefore =
      args.previousKickoff === undefined
        ? undefined
        : marketValueAt(history, args.previousKickoff)
    if (valueBefore?.value !== undefined) {
      player.previousMarketValue = valueBefore.value
    }
    return player
  }

  const squadsOut = new Map<
    string,
    { fielded: ReportPlayer[]; bench: ReportPlayer[] }
  >()
  const heldNow = new Set<string>()
  const heldBefore = new Set<string>()
  /** The eleven each manager fielded on `N-1` — the week's rebuilding, free. */
  const previousLineups = new Map<string, Set<string>>()

  for (const managerId of managerIds) {
    const entry = squads.get(managerId)
    const fielded = (entry?.now?.lp ?? []).map((wire) =>
      toPlayer(wire, managerId, true, true),
    )
    const bench = (entry?.now?.nlp ?? []).map((wire) =>
      toPlayer(wire, managerId, false, false),
    )
    squadsOut.set(managerId, { fielded, bench })
    for (const player of [...fielded, ...bench]) heldNow.add(player.id)
    const before = new Set((entry?.before?.lp ?? []).map((wire) => wire.i))
    if (before.size > 0) previousLineups.set(managerId, before)
    for (const wire of [
      ...(entry?.before?.lp ?? []),
      ...(entry?.before?.nlp ?? []),
    ]) {
      heldBefore.add(wire.i)
    }
  }

  /** Gone since `N-1`, carrying what they scored on `N` — from the breakdown,
   * since no squad on `N` holds them any more. */
  const departed: ReportPlayer[] = []
  for (const managerId of managerIds) {
    const entry = squads.get(managerId)
    for (const wire of [
      ...(entry?.before?.lp ?? []),
      ...(entry?.before?.nlp ?? []),
    ]) {
      if (heldNow.has(wire.i)) continue
      if (departed.some((player) => player.id === wire.i)) continue
      const breakdown = breakdownByPlayerId.get(wire.i)
      const mapped =
        breakdown === undefined
          ? undefined
          : toPlayerMatchBreakdown(breakdown, eventNames)
      const player: ReportPlayer = {
        id: wire.i,
        name: wire.n,
        teamId: String(wire.tid),
        managerId,
        points: mapped?.total ?? 0,
        wasFielded: false,
        events: [],
        hasBreakdown: mapped !== undefined,
        didPlay: (breakdown?.events ?? []).length > 0,
        didStart: false,
        cameOnAsSub: false,
      }
      const position = positions.get(wire.i)
      if (position !== undefined) player.position = position
      if (wire.pim !== undefined) player.image = wire.pim
      departed.push(player)
    }
  }

  const arrivedPlayerIds = new Set(
    [...heldNow].filter((playerId) => !heldBefore.has(playerId)),
  )

  /* -- fees --------------------------------------------------------------- */

  const fees = new Map<string, number>()
  for (const item of transfers?.af ?? []) {
    if (item.t !== ACTIVITY_TYPE.TRANSFER) continue
    const data = item.data as unknown as ActivityTransferData | undefined
    // `t: 2` is a sale back to Kickbase; a signing is anything else.
    if (data === undefined || data.t === 2) continue
    if (!arrivedPlayerIds.has(data.pi)) continue
    // The feed is newest first, so the first entry for a player is the deal
    // that brought him in.
    if (!fees.has(data.pi)) fees.set(data.pi, data.trp)
  }

  /* -- the transfers of the window ---------------------------------------- */

  /**
   * Every deal between the previous matchday and this one's first kick-off.
   *
   * The feed names the two ends of a transfer by **display name only** — it
   * carries no manager ids — so each is matched against the standings the same
   * way the [events page](../../components/events/ActivityFeed.tsx) does. A
   * manager who has since left the league keeps their name and loses their id,
   * which is what `managerId` being optional is for.
   */
  const managerIdByName = new Map(
    (current.us ?? []).map((user) => [user.n, user.i]),
  )
  const windowTransfers: ReportTransfer[] = []
  for (const item of transfers?.af ?? []) {
    if (item.t !== ACTIVITY_TYPE.TRANSFER) continue
    const data = item.data as unknown as ActivityTransferData | undefined
    if (data === undefined) continue
    if (args.windowFrom !== undefined && item.dt <= args.windowFrom) continue
    if (args.windowTo !== undefined && item.dt > args.windowTo) continue
    const isSale = data.t === 2
    const managerName = (isSale ? data.slr : data.byr) ?? ''
    if (managerName === '') continue
    const managerId = managerIdByName.get(managerName)
    windowTransfers.push({
      playerId: data.pi,
      playerName: data.pn,
      managerName,
      direction: isSale ? 'sold' : 'bought',
      price: data.trp,
      at: item.dt,
      ...(managerId === undefined ? {} : { managerId }),
    })
  }
  // Oldest first, so a buy always precedes the sale it may be flipped into.
  windowTransfers.sort((left, right) => left.at.localeCompare(right.at))

  /* -- what the window's sales made --------------------------------------- */

  /**
   * Every sale of the window, closed against **that manager's own last
   * purchase of the same player** — the log is newest first, so the purchase
   * is the first buy found after the sale's position in it.
   *
   * A player dealt out at league start was never bought, so his sale has no
   * purchase to stand against. It is counted, not guessed at: the page says
   * how many sales it could not price.
   */
  const sales: ReportSale[] = []
  let salesWithoutPrice = 0
  let anyLog = false
  args.seasonIds.forEach((managerId, index) => {
    const log = args.transferLogData[index]?.it
    if (log === undefined) return
    anyLog = true
    const newestFirst = [...log].sort((left, right) =>
      right.dt.localeCompare(left.dt),
    )
    newestFirst.forEach((entry, position) => {
      if (entry.tty !== 2) return
      if (args.windowFrom !== undefined && entry.dt <= args.windowFrom) return
      if (args.windowTo !== undefined && entry.dt > args.windowTo) return
      const purchase = newestFirst
        .slice(position + 1)
        .find((older) => older.tty === 1 && older.pi === entry.pi)
      if (purchase === undefined) {
        salesWithoutPrice += 1
        return
      }
      sales.push({
        managerId,
        playerId: entry.pi,
        playerName: entry.pn,
        bought: purchase.trp,
        sold: entry.trp,
        profit: entry.trp - purchase.trp,
        at: entry.dt,
      })
    })
  })

  /* -- every manager's season --------------------------------------------- */

  const seasonByManagerId = new Map<
    string,
    Array<{ day: number; points: number }>
  >()
  args.seasonIds.forEach((managerId, index) => {
    const raw = args.seasonData[index]
    if (raw === undefined) return
    const history = toManagerHistory(raw)
    seasonByManagerId.set(
      managerId,
      (history.current?.matchdays ?? []).map((entry) => ({
        day: entry.day,
        points: entry.points,
      })),
    )
  })

  /* -- fixtures ----------------------------------------------------------- */

  const fixtures: ReportFixture[] = (args.fixtures ?? []).map((match) => ({
    matchId: match.matchId,
    home: {
      id: match.home.id,
      name: match.home.name ?? match.home.symbol,
      ...(match.home.image === undefined ? {} : { image: match.home.image }),
    },
    away: {
      id: match.away.id,
      name: match.away.name ?? match.away.symbol,
      ...(match.away.image === undefined ? {} : { image: match.away.image }),
    },
    ...(match.goalsHome === undefined ? {} : { goalsHome: match.goalsHome }),
    ...(match.goalsAway === undefined ? {} : { goalsAway: match.goalsAway }),
  }))

  /* -- duel history ------------------------------------------------------- */

  const duelHistory: DuelHistoryDay[] | undefined = isDuelMode
    ? args.duelDays.flatMap((entry, index) => {
        const data = args.duelData[index]
        if (data === undefined) return []
        const byManagerId = new Map<
          string,
          { points: number; opponentId?: string }
        >()
        for (const user of data.us ?? []) {
          byManagerId.set(user.i, {
            points: user.mdp,
            ...(user.hhoui === undefined ? {} : { opponentId: user.hhoui }),
          })
        }
        return [{ day: entry, byManagerId }]
      })
    : undefined

  /* -- the result --------------------------------------------------------- */

  const input: ReportInput = {
    day,
    leagueId,
    isDuelMode,
    managers,
    squads: squadsOut,
    departed,
    arrivedPlayerIds,
    previousLineups,
    fees,
    teams: args.teams ?? new Map(),
    fixtures,
    seasonByManagerId,
    halfTimeByMatchId,
    transfers: windowTransfers,
  }
  if (args.windowFrom !== undefined && args.windowTo !== undefined) {
    input.transferWindow = { from: args.windowFrom, to: args.windowTo }
    // Without the window every sale of the season would count as this week's.
    if (anyLog) {
      input.sales = sales
      input.salesWithoutPrice = salesWithoutPrice
    }
  }
  const viewerSeason =
    viewerId === undefined ? undefined : seasonByManagerId.get(viewerId)
  if (viewerSeason !== undefined) input.viewerMatchdays = viewerSeason
  if (viewerId !== undefined) input.viewerId = viewerId
  if (scorers != null) {
    input.scorers = Object.values(scorers.byPosition)
      .flat()
      .map((scorer) => ({
        id: scorer.id,
        name: scorer.lastName,
        teamId: scorer.teamId,
        position: scorer.position,
        points: scorer.points,
      }))
  }
  if (duelHistory !== undefined) input.duelHistory = duelHistory
  if (args.forecast?.frozen === true) {
    input.forecast = {
      byPlayerId: new Map(
        [...args.forecast.byPlayerId].map(([playerId, prediction]) => [
          playerId,
          prediction.expected,
        ]),
      ),
      backfilled: args.forecast.backfilled,
    }
  }
  return input
}

/* -------------------------------------------------------------------------- */
/* The structural entries, read before they are filtered away                 */
/* -------------------------------------------------------------------------- */

/** What the zero-point entries of one breakdown say about the afternoon. */
export interface Structural {
  started: boolean
  cameOn: boolean
  /** The minute he came on, where he did. */
  onMinute?: number
  /** The minute he was substituted off. */
  offMinute?: number
  /** When the first half ended for this fixture, added time included. */
  halfTime?: number
}

/**
 * **Who started, who came on, who went off, and when half-time was.**
 *
 * [`toPlayerMatchBreakdown`](./usePlayerMatchEvents.ts) drops every `p: 0`
 * entry, which is right for a score breakdown and throws all of this away —
 * so it is read here off the raw payload, before that mapper runs. See
 * [`structuralOf`](../../lib/dritteHalbzeit/events.ts) for the titles, which
 * were taken out of the catalogue captured in `test-data/eventtypes/`.
 */
export function readStructural(
  data: PlayerCenterResponse | undefined,
  names: Map<number, string> | undefined,
): Structural {
  const result: Structural = { started: false, cameOn: false }
  if (data === undefined) return result

  for (const event of data.events ?? []) {
    const title = event.eti === undefined ? undefined : names?.get(event.eti)
    if (title === undefined) continue
    switch (structuralOf(title)) {
      case 'started':
        result.started = true
        break
      case 'cameOn':
        result.cameOn = true
        if (event.mt !== undefined) result.onMinute = event.mt
        break
      case 'cameOff':
        if (event.mt !== undefined) result.offMinute = event.mt
        break
      case 'firstHalfEnd':
        // The latest such stamp wins: added time only ever runs the clock on.
        if (event.mt !== undefined && event.mt > (result.halfTime ?? 0)) {
          result.halfTime = event.mt
        }
        break
      default:
        break
    }
  }
  return result
}

/**
 * **What a player's market value did after the final whistle.**
 *
 * Kickbase stamps a value a day, in force from 20:00 UTC — so "after the
 * matchday" is every stamp dated after the day of its last kick-off. Returns
 * the move from the first of those to the last, and how many there were, so
 * the page can drop out when the matchday is too fresh to have any.
 */
function valueAfterMatchday(
  history: ReturnType<typeof mapMarketValue> | undefined,
  lastKickoff: string | undefined,
): { change: number; days: number } | undefined {
  if (history === undefined || lastKickoff === undefined) return undefined
  const cutoff = lastKickoff.slice(0, 10)
  const after = history.days.filter(
    (entry) => entry.date > cutoff && entry.isForecast !== true,
  )
  const first = after[0]
  const last = after.at(-1)
  if (first === undefined || last === undefined) return undefined
  return { change: last.value - first.value, days: after.length }
}
