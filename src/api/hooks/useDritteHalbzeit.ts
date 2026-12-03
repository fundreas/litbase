import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { useManagerPerformance } from '@/api/hooks/useManagerPerformance'
import { useMatchdayMatches } from '@/api/hooks/useMatchday'
import { mapMarketValue, playerMarketValueQuery } from '@/api/hooks/usePlayer'
import {
  toPlayerMatchBreakdown,
  useEventTypeNames,
} from '@/api/hooks/usePlayerMatchEvents'
import { usePointcastMatchday } from '@/api/hooks/usePlayerRanking'
import { toRankedManager } from '@/api/hooks/useRanking'
import { useSquad } from '@/api/hooks/useSquad'
import {
  marketValueAt,
  matchdayState,
  toPosition,
  type MatchdayMatch,
  type PositionKey,
  type SeasonSchedule,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import type {
  ActivitiesFeedResponse,
  ActivityTransferData,
  PlayerCenterResponse,
  PlayerMarketValueResponse,
  RankingResponse,
  TeamcenterPlayer,
  TeamcenterResponse,
} from '@/api/types'
import { ACTIVITY_TYPE } from '@/api/types'
import { categoriesByTypeId } from '@/lib/dritteHalbzeit/events'
import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type {
  DuelHistoryDay,
  ReportFixture,
  ReportInput,
  ReportManager,
  ReportPlayer,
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

/** A closed matchday cannot change. */
const FOREVER = { staleTime: Infinity, gcTime: 60 * 60_000 } as const

/** How many of the heavy per-player requests run at once. */
const CONCURRENCY = 6

const limiter = new Limiter(CONCURRENCY)

/** How far back the transfer feed is walked for fees. One call in practice. */
const FEED_MAX = 1000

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
  const ownSquad = useSquad(on ? leagueId : undefined)
  const performance = useManagerPerformance(
    on ? leagueId : undefined,
    on ? viewerId : undefined,
  )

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
   * duels page pays for few of them.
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
    names,
    teams,
    fixtures,
    scorers,
    ownSquad,
    performance,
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

  /** Read out here so the memo below depends on the array, not on its owner. */
  const viewerSeason = performance.data?.current?.matchdays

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
      ownSquadPositions: new Map(
        (ownSquad.data ?? []).map((member) => [member.id, member.position]),
      ),
      viewerMatchdays: (viewerSeason ?? []).map((matchday) => ({
        day: matchday.day,
        points: matchday.points,
      })),
      transfers: transfers.data,
      duelDays,
      duelData,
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
    ownSquad.data,
    viewerSeason,
    transfers.data,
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

interface AssembleArgs {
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
          }>
        >
      }
    | null
    | undefined
  ownSquadPositions: Map<string, PositionKey>
  viewerMatchdays: Array<{ day: number; points: number }>
  transfers: ActivitiesFeedResponse | undefined
  duelDays: number[]
  duelData: Array<RankingResponse | undefined>
}

function assemble(args: AssembleArgs): ReportInput {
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
    transfers,
  } = args

  const previousById = new Map(
    (previous?.us ?? []).map((user) => [user.i, toRankedManager(user)]),
  )

  /* -- positions ---------------------------------------------------------- */

  const positions = new Map<string, PositionKey>(ownSquadPositions)
  for (const list of Object.values(scorers?.byPosition ?? {})) {
    for (const scorer of list) {
      if (!positions.has(scorer.id)) positions.set(scorer.id, scorer.position)
    }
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
        teamValue: before.teamValue,
        points: before.matchdayPoints,
      }
    }
    if (isDuelMode) {
      manager.duel = {
        opponentId: ranked.duelOpponentId,
        duelPoints: ranked.duelMatchdayPoints,
        placement: ranked.duelPlacement,
        previousPlacement: before?.duelPlacement,
      }
    }
    return manager
  })

  /* -- players ------------------------------------------------------------ */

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

    const player: ReportPlayer = {
      id: wire.i,
      name: wire.n,
      teamId: String(wire.tid),
      managerId,
      points: wire.p ?? 0,
      wasFielded,
      events: (mapped?.events ?? []).map((event) => ({
        id: event.id,
        name: event.name,
        points: event.points,
        minute: event.minute,
        ...(event.typeId === undefined
          ? {}
          : categories.has(event.typeId)
            ? { category: categories.get(event.typeId) }
            : {}),
      })),
      hasBreakdown: mapped !== undefined,
    }
    const position =
      wire.pos === undefined ? positions.get(wire.i) : toPosition(wire.pos)
    if (position !== undefined) player.position = position
    if (wire.pim !== undefined) player.image = wire.pim
    if (wire.mi !== undefined) player.matchId = String(wire.mi)
    if (value?.value !== undefined) player.marketValue = value.value
    return player
  }

  const squadsOut = new Map<
    string,
    { fielded: ReportPlayer[]; bench: ReportPlayer[] }
  >()
  const heldNow = new Set<string>()
  const heldBefore = new Set<string>()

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
    fees,
    teams: args.teams ?? new Map(),
    fixtures,
    viewerMatchdays: args.viewerMatchdays,
  }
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
  return input
}
