import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useTeamDirectory } from '@/api/hooks/useCompetition'
import {
  FOREVER,
  fetchTransferLog,
  limiter,
  readStructural,
} from '@/api/hooks/useDritteHalbzeit'
import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { mapMarketValue, playerMarketValueQuery } from '@/api/hooks/usePlayer'
import {
  toPlayerMatchBreakdown,
  useEventTypeNames,
} from '@/api/hooks/usePlayerMatchEvents'
import {
  pointcastEventsQueryOptions,
  type PointcastMatchdayEvents,
} from '@/api/hooks/usePointcastEvents'
import {
  pointcastRankingQueryOptions,
  type PointcastRanking,
} from '@/api/hooks/usePlayerRanking'
import {
  marketValueAt,
  matchdayState,
  toPosition,
  type PositionKey,
  type SeasonSchedule,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import { TRANSFER_TYPE } from '@/api/types'
import type {
  ManagerSquadResponse,
  ManagerTransferEntry,
  ManagerTransfersResponse,
  PlayerCenterResponse,
  PlayerMarketValueResponse,
  PlayerTransferHistoryResponse,
  RankingResponse,
  RankingUser,
  TeamcenterPlayer,
  TeamcenterResponse,
} from '@/api/types'
import {
  categoriesByTypeId,
  type EventCategory,
} from '@/lib/dritteHalbzeit/events'
import type {
  WrappedDay,
  WrappedDeal,
  WrappedInput,
  WrappedManager,
  WrappedMvp,
  WrappedPlayer,
  WrappedSquad,
  WrappedStanding,
} from '@/lib/wrapped/types'

/**
 * **The whole season up to a closed matchday, fetched only once the reader
 * asks for it** — the data half of the
 * [Saison-Wrapped](../../../docs/pages/saison-wrapped.md).
 *
 * The [report's fan-out](./useDritteHalbzeit.ts), stretched over `X`
 * matchdays: the same keys, the same [limiter](../../lib/limiter.ts), the
 * same `FOREVER` caching of closed matchdays — so a matchday whose report was
 * opened this session costs nothing here, and re-opening the wrapped is
 * instant.
 *
 * ## The fan-out, in the order it unblocks
 *
 * For `X` matchdays and `M` managers:
 *
 * | Stage | Requests | For |
 * | ----- | -------- | --- |
 * | the standings of every matchday `1…X` | `X` | points, the table, duel pairings, who was in the league yet |
 * | one pointcast ranking file per matchday | `X` | minutes played, positions |
 * | one pointcast [events file](./usePointcastEvents.ts) per matchday | `X` | the event counts, who played |
 * | one `teamcenter` per manager per matchday they were in the league | ≤ `M·X` | squads, elevens, points per player |
 * | one `playercenter` per **fielded** player per matchday | ≈ `11·M·X` | what Kickbase corrected after the whistle; on a matchday without an events file, the counts as well |
 * | one transfer log per manager, paged | ≥ `2·M` | every deal with its fee |
 * | one market-value series per player **bought** this season, or sold out of a starting squad | one per player | the value on the day of a purchase, or on the day he was dealt out |
 * | one transfer history per manager who sold a starting-squad player | ≤ `M` | the day the squad was dealt out |
 * | every manager's current squad | `M` | positions the pointcast files missed |
 * | the event catalogue, the clubs | 2, cached | names, crests |
 *
 * ## Where the event counts come from
 *
 * Kickbase serves a player's scoring actions only as `playercenter`: one
 * request per player per matchday, about fifteen hundred for a ten-manager
 * league by matchday fourteen — more than the 1,200 a minute Cloudflare lets
 * through ([the rate limit](../../../docs/api/README.md)), and every cheaper
 * Kickbase source lacks fouls, passes, woodwork and missed chances
 * ([docs](../../../docs/pages/saison-wrapped.md#the-fan-out)).
 *
 * The counts are the same for every league, so pointcast fetches them once a
 * night and publishes one file per finished matchday. **A matchday with a
 * file costs one request** for its counts; `playercenter` supplies them only
 * for a matchday without one — played today and not yet through the nightly
 * run, or a competition pointcast does not cover.
 *
 * ## Why `playercenter` is asked anyway
 *
 * The events files carry counts per event type and no `att`, so they cannot
 * tell what Kickbase decided **after the final whistle**. Since 2026-12-21
 * the season has a card about exactly that (*Das lange Nachspiel*), so every
 * fielded player-day is asked of `playercenter` after all — about
 * `11·M·X` requests, fifteen hundred for a ten-manager league by matchday
 * fourteen, which Andreas accepted. They are paced to fifteen a second
 * (`BREAKDOWNS_PER_SECOND`) — under two minutes for those fifteen hundred —
 * queue behind the shared limiter, and share the report's keys, so a matchday whose report was opened costs
 * nothing. The counts and minutes still come off the files where there are
 * any; off a breakdown only the correction is read.
 *
 * Minutes come off the pointcast ranking files, which carry Kickbase's own
 * figure for the top hundred of every position — everybody who played, in
 * practice. For anybody missing, the events file's own minutes or the
 * substitution entries of the breakdown stand in.
 */

export interface SeasonWrappedData {
  input?: WrappedInput
  progress: { done: number; total: number }
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

/**
 * **How far before the first matchday a deal still belongs to this season.**
 * The pre-season market opens weeks before the first kick-off; the previous
 * season ended about three months before it. Sixty days sits between the
 * two.
 */
const PRESEASON_DAYS = 60

/**
 * **How fast the breakdown stage may ask Kickbase**, in requests a second.
 * Cloudflare blocks for sixty seconds after 1,200 in a rolling minute, and
 * the limiter of six alone runs at about 130 a second — so fifteen hundred
 * breakdowns would hit the wall at twelve hundred and lose the rest. Fifteen
 * a second was probed for two and a half minutes without a `429`
 * ([the rate limit](../../../docs/api/README.md)), and leaves room for the
 * other stages running beside it.
 */
const BREAKDOWNS_PER_SECOND = 15

/** A manager on a matchday is only there once the standings scored them. */
function isPresent(user: RankingUser | undefined): user is RankingUser {
  return user !== undefined && typeof user.sp === 'number' && user.pa !== false
}

export function useSeasonWrappedData({
  leagueId,
  competitionId,
  upToDay,
  viewerId,
  schedule,
  enabled,
}: {
  leagueId: string | undefined
  competitionId: string | undefined
  /** The last closed matchday the season is told up to. */
  upToDay: number | undefined
  viewerId: string | undefined
  schedule: SeasonSchedule | undefined
  /** The wrapped was started. Nothing is fetched before this is true. */
  enabled: boolean
}): SeasonWrappedData {
  const on = enabled && leagueId !== undefined && upToDay !== undefined
  const league = leagueId ?? 'none'
  const queryClient = useQueryClient()

  /** Every closed matchday up to the cutoff. */
  const days = useMemo(
    () =>
      upToDay === undefined
        ? []
        : (schedule?.matchdays ?? [])
            .filter(
              (matchday) =>
                matchday.day <= upToDay &&
                matchdayState(matchday) === 'finished',
            )
            .map((matchday) => matchday.day),
    [schedule, upToDay],
  )

  /* ---------------------------------------------------------- the standings */

  const standings = useQueries({
    queries: days.map((day) => ({
      ...rankingDayQueryOptions(leagueId, day, false),
      ...FOREVER,
      enabled: on,
    })),
  })
  const standingsReady =
    on && standings.length > 0 && standings.every((query) => !query.isPending)

  /** The league at the cutoff, and who was in it on which matchday. */
  const membership = useMemo(() => {
    if (!standingsReady || upToDay === undefined) return undefined
    const last = queryClient.getQueryData<RankingResponse>(
      qk.rankingDay(league, upToDay),
    )
    const managerIds = (last?.us ?? []).map((user) => user.i)
    const present: Array<{ day: number; managerId: string }> = []
    for (const day of days) {
      const data = queryClient.getQueryData<RankingResponse>(
        qk.rankingDay(league, day),
      )
      const byId = new Map((data?.us ?? []).map((user) => [user.i, user]))
      for (const managerId of managerIds) {
        if (isPresent(byId.get(managerId))) present.push({ day, managerId })
      }
    }
    return {
      managerIds,
      present,
      isDuelMode: (last?.us ?? []).some((user) => user.hhpl !== undefined),
    }
  }, [standingsReady, queryClient, league, upToDay, days])

  const managerIds = useMemo(() => membership?.managerIds ?? [], [membership])

  /* -------------------------------------------------------------- the files */

  const files = useQueries({
    queries: days.map((day) => ({
      ...pointcastRankingQueryOptions(competitionId, 'matchday', day),
      ...FOREVER,
      enabled: on && competitionId !== undefined,
    })),
  })

  /**
   * The events files. A matchday that has one needs no `playercenter` at all;
   * a 404 or a failed fetch is `null`/an error and sends that matchday down
   * the old road.
   */
  const eventFiles = useQueries({
    queries: days.map((day) => ({
      ...pointcastEventsQueryOptions(competitionId, day),
      enabled: on && competitionId !== undefined,
    })),
  })
  const eventFilesSettled =
    on && eventFiles.every((query) => !query.isEnabled || !query.isPending)

  /* ------------------------------------------------------------- the squads */

  const squadQueries = useQueries({
    queries: (membership?.present ?? []).map(({ day, managerId }) => ({
      queryKey: qk.matchdaySquad(league, managerId, day),
      enabled: on,
      ...FOREVER,
      queryFn: () =>
        limiter.run(() =>
          get<TeamcenterResponse>(
            endpoints.leagues.managerTeamcenter(league, managerId),
            { params: { dayNumber: day } },
          ),
        ),
    })),
  })
  const squadsReady =
    membership !== undefined && squadQueries.every((query) => !query.isPending)

  /**
   * **Every fielded player-day**, as `[playerId, day]` — each one asked of
   * Kickbase for its after-whistle correction, and for its counts where no
   * events file has them.
   */
  const fieldedPairs = useMemo(() => {
    if (!squadsReady || !eventFilesSettled || membership === undefined) {
      return []
    }
    const pairs: Array<{ playerId: string; day: number }> = []
    const seen = new Set<string>()
    for (const { day, managerId } of membership.present) {
      const data = queryClient.getQueryData<TeamcenterResponse>(
        qk.matchdaySquad(league, managerId, day),
      )
      for (const player of data?.lp ?? []) {
        // Two managers can field the same player in a league that allows it.
        const key = `${player.i}-${String(day)}`
        if (seen.has(key)) continue
        seen.add(key)
        pairs.push({ playerId: player.i, day })
      }
    }
    return pairs
  }, [squadsReady, eventFilesSettled, membership, queryClient, league])

  /* --------------------------------------------------------- the breakdowns */

  /**
   * **One query over the entries, not an observer each.**
   *
   * Every other stage is a `useQueries` list, as in the report. This one is
   * `11·M` long per matchday — fifteen hundred in a ten-manager league by
   * matchday fourteen — and a list that long re-renders
   * the page once per answer and re-reads every observer each time, which is
   * quadratic. So the stage is a
   * single query whose function walks the pairs through `fetchQuery`, under
   * the **same keys and options** the report uses: a breakdown already in the
   * cache is answered from it without a request, and everything fetched here
   * is there for the report afterwards. The count reaches the bar at most four
   * times a second.
   */
  const [breakdownsDone, setBreakdownsDone] = useState(0)
  const breakdowns = useQuery({
    queryKey: [
      ...qk.league(league),
      'seasonWrapped',
      upToDay ?? 0,
      'breakdowns',
      // How many player-days were asked is part of what was fetched.
      fieldedPairs.length,
    ],
    enabled: on && squadsReady && eventFilesSettled,
    ...FOREVER,
    retry: false,
    queryFn: async () => {
      let done = 0
      let lastTick = 0
      // Only a request that goes out waits its turn: a breakdown already in
      // the cache never reaches its queryFn.
      let nextSlot = 0
      const paced = async () => {
        const now = Date.now()
        const at = Math.max(now, nextSlot)
        nextSlot = at + 1000 / BREAKDOWNS_PER_SECOND
        if (at > now) {
          await new Promise((resolve) => setTimeout(resolve, at - now))
        }
      }
      await Promise.all(
        fieldedPairs.map(({ playerId, day }) =>
          queryClient
            .fetchQuery({
              queryKey: qk.playerCenter(league, playerId, day),
              ...FOREVER,
              // A dead breakdown costs that player-day its counts, never the
              // story.
              retry: false,
              // Paced before the limiter, so a wait holds no slot the report
              // could use.
              queryFn: async () => {
                await paced()
                return limiter.run(() =>
                  get<PlayerCenterResponse>(
                    endpoints.leagues.playerCenter(league, playerId),
                    { params: { dayNumber: day } },
                  ),
                )
              },
            })
            .catch(() => undefined)
            .finally(() => {
              done += 1
              // A render every quarter of a second is a moving bar; one per
              // answer would be the quadratic cost this query exists to avoid.
              const now = Date.now()
              if (now - lastTick > 250) {
                lastTick = now
                setBreakdownsDone(done)
              }
            }),
        ),
      )
      return fieldedPairs.length
    },
  })

  /* ---------------------------------------------------------------- deals */

  const transferLogs = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerTransfers(league, managerId),
      enabled: on,
      ...FOREVER,
      retry: false,
      queryFn: () => fetchTransferLog(league, managerId),
    })),
  })
  const logsReady =
    membership !== undefined && transferLogs.every((query) => !query.isPending)

  const firstMatchday = schedule?.matchdays.find(
    (entry) => entry.day === days[0],
  )
  const cutoffMatchday = schedule?.matchdays.find(
    (entry) => entry.day === upToDay,
  )
  const seasonStart =
    firstMatchday === undefined
      ? undefined
      : new Date(
          Date.parse(firstMatchday.start) - PRESEASON_DAYS * 86_400_000,
        ).toISOString()
  const cutoff = cutoffMatchday?.end

  /** Every player bought this season, once each. */
  const boughtIds = useMemo(() => {
    if (!logsReady) return []
    const ids = new Set<string>()
    for (const managerId of managerIds) {
      const log = queryClient.getQueryData<ManagerTransfersResponse>(
        qk.managerTransfers(league, managerId),
      )
      for (const entry of log?.it ?? []) {
        if (entry.tty !== 1) continue
        if (seasonStart !== undefined && entry.dt < seasonStart) continue
        if (cutoff !== undefined && entry.dt > cutoff) continue
        ids.add(entry.pi)
      }
    }
    return [...ids]
  }, [logsReady, managerIds, queryClient, league, seasonStart, cutoff])

  /**
   * **Sales with no purchase before them: the starting squad.** The log holds
   * buys and sales only, so a player dealt out when the manager joined is sold
   * out of nowhere. His market value on the day he was dealt out stands in
   * for a purchase price — which needs that day, and the log does not have
   * it either.
   */
  const grantedSales = useMemo(() => {
    if (!logsReady) return new Map<string, string[]>()
    const byManager = new Map<string, string[]>()
    for (const managerId of managerIds) {
      const log = queryClient.getQueryData<ManagerTransfersResponse>(
        qk.managerTransfers(league, managerId),
      )
      const ids = grantedSaleIds(log, seasonStart, cutoff)
      if (ids.length > 0) byManager.set(managerId, ids)
    }
    return byManager
  }, [logsReady, managerIds, queryClient, league, seasonStart, cutoff])

  /**
   * **Every such player's own ownership history**, since 2026-12-21. One
   * probe per manager used to date the whole squad, on the reasoning that a
   * squad is dealt out in one go — which priced every unexplained sale at
   * the manager's joining day, including a player who reached the squad any
   * other way. Each player now answers for himself: see `acquisitionOf`.
   */
  const grantProbes = useMemo(
    () => [...new Set([...grantedSales.values()].flat())],
    [grantedSales],
  )
  const grantHistories = useQueries({
    queries: grantProbes.map((playerId) => ({
      queryKey: qk.playerTransfers(league, playerId),
      enabled: on,
      staleTime: 30 * 60_000,
      retry: false,
      queryFn: () =>
        limiter.run(() =>
          get<PlayerTransferHistoryResponse>(
            endpoints.leagues.playerTransfers(league, playerId),
          ),
        ),
    })),
  })

  const valuedIds = useMemo(
    () => [...new Set([...boughtIds, ...[...grantedSales.values()].flat()])],
    [boughtIds, grantedSales],
  )

  const values = useQueries({
    queries: valuedIds.map((playerId) => {
      const options = playerMarketValueQuery(leagueId, playerId)
      return {
        ...options,
        ...FOREVER,
        enabled: on && options.enabled,
        retry: false,
        queryFn: () => limiter.run(() => options.queryFn()),
      }
    }),
  })

  /* ------------------------------------------------- positions, names, clubs */

  const currentSquads = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerSquad(league, managerId),
      enabled: on,
      staleTime: 5 * 60_000,
      retry: false,
      queryFn: () =>
        limiter.run(() =>
          get<ManagerSquadResponse>(
            endpoints.leagues.managerSquad(league, managerId),
          ),
        ),
    })),
  })

  const names = useEventTypeNames(on)
  const teams = useTeamDirectory(on ? competitionId : undefined)

  /* ------------------------------------------------------------- assembling */

  const everything = [
    ...standings,
    ...files,
    ...eventFiles,
    ...squadQueries,
    ...transferLogs,
    ...values,
    ...grantHistories,
    ...currentSquads,
    names,
    teams,
  ]

  /* A disabled query never stops being pending — see the same note in the
     report's fan-out. Only what is switched on is waited for. */
  const outstanding = everything.filter(
    (query) => query.isEnabled && query.isPending,
  ).length

  /* Which breakdowns are needed is not known until the squads land. Until
     then they are counted at an estimate — eleven per manager per matchday
     they were in the league, or eight managers before the standings say —
     so the bar does not reach 100 % and then find more to do. A player two
     managers fielded is asked once, so the estimate only ever errs high. */
  const breakdownTotal =
    squadsReady && eventFilesSettled
      ? fieldedPairs.length
      : (membership?.present.length ?? days.length * 8) * 11
  const breakdownDone =
    breakdowns.isSuccess || breakdowns.isError
      ? breakdownTotal
      : Math.min(breakdownsDone, breakdownTotal)
  const progress = {
    done: everything.length - outstanding + breakdownDone,
    total: everything.length + breakdownTotal,
  }

  // Without the standings there is no league to tell; everything else has a
  // card that drops out.
  const fatal = standings.find((query) => query.isError)
  const isPending =
    on &&
    (outstanding > 0 ||
      !squadsReady ||
      !logsReady ||
      !eventFilesSettled ||
      breakdowns.isPending)
  const settled = on && !isPending && membership !== undefined

  const input = useMemo(() => {
    if (!settled || membership === undefined || upToDay === undefined) {
      return undefined
    }
    return assembleWrapped({
      upToDay,
      leagueId: league,
      viewerId,
      isDuelMode: membership.isDuelMode,
      days,
      kickoffs: new Map(
        (schedule?.matchdays ?? []).map((entry) => [entry.day, entry.start]),
      ),
      managerIds: membership.managerIds,
      present: membership.present,
      standing: (day) =>
        queryClient.getQueryData<RankingResponse>(qk.rankingDay(league, day)),
      squad: (managerId, day) =>
        queryClient.getQueryData<TeamcenterResponse>(
          qk.matchdaySquad(league, managerId, day),
        ),
      breakdown: (playerId, day) =>
        queryClient.getQueryData<PlayerCenterResponse>(
          qk.playerCenter(league, playerId, day),
        ),
      events: (day) =>
        competitionId === undefined
          ? undefined
          : (queryClient.getQueryData<PointcastMatchdayEvents | null>(
              qk.pointcastEvents(competitionId, day),
            ) ?? undefined),
      file: (day) =>
        competitionId === undefined
          ? undefined
          : (queryClient.getQueryData<PointcastRanking | null>(
              qk.pointcastRanking(competitionId, 'matchday', day),
            ) ?? undefined),
      transferLog: (managerId) =>
        queryClient.getQueryData<ManagerTransfersResponse>(
          qk.managerTransfers(league, managerId),
        ),
      marketValues: (playerId) => {
        const raw = queryClient.getQueryData<PlayerMarketValueResponse>(
          qk.playerMarketValue(league, playerId),
        )
        return raw === undefined ? undefined : mapMarketValue(raw)
      },
      ownership: (playerId) =>
        queryClient.getQueryData<PlayerTransferHistoryResponse>(
          qk.playerTransfers(league, playerId),
        ),
      currentSquad: (managerId) =>
        queryClient.getQueryData<ManagerSquadResponse>(
          qk.managerSquad(league, managerId),
        ),
      eventNames: names.data,
      teams: teams.data,
      seasonStart,
      cutoff,
    })
  }, [
    settled,
    membership,
    upToDay,
    league,
    viewerId,
    days,
    schedule,
    queryClient,
    competitionId,
    names.data,
    teams.data,
    seasonStart,
    cutoff,
    grantProbes,
  ])

  return {
    input,
    progress,
    isPending,
    isError: fatal !== undefined,
    error: fatal?.error,
    refetch: () => {
      for (const query of everything) void query.refetch()
      void breakdowns.refetch()
    },
  }
}

/* -------------------------------------------------------------------------- */
/* The wire → the builders' input                                             */
/* -------------------------------------------------------------------------- */

export interface AssembleWrappedArgs {
  upToDay: number
  leagueId: string
  viewerId: string | undefined
  isDuelMode: boolean
  days: number[]
  /** Matchday → first kick-off, ISO 8601. */
  kickoffs: ReadonlyMap<number, string>
  managerIds: string[]
  present: Array<{ day: number; managerId: string }>
  standing: (day: number) => RankingResponse | undefined
  squad: (managerId: string, day: number) => TeamcenterResponse | undefined
  /** The matchday's pointcast events file, where there is one. */
  events: (day: number) => PointcastMatchdayEvents | undefined
  /**
   * `playercenter`, asked for every fielded player-day: the correction after
   * the whistle always, the counts only where there is no events file.
   */
  breakdown: (playerId: string, day: number) => PlayerCenterResponse | undefined
  file: (day: number) => PointcastRanking | undefined
  transferLog: (managerId: string) => ManagerTransfersResponse | undefined
  marketValues: (
    playerId: string,
  ) => ReturnType<typeof mapMarketValue> | undefined
  /** A player's ownership history, asked only for the unexplained sales. */
  ownership: (playerId: string) => PlayerTransferHistoryResponse | undefined
  currentSquad: (managerId: string) => ManagerSquadResponse | undefined
  eventNames: Map<number, string> | undefined
  teams: Map<string, { id: string; name: string; image?: string }> | undefined
  seasonStart: string | undefined
  cutoff: string | undefined
}

/** A sale the manager's log has no purchase for. */
export interface UnexplainedSale {
  sale: ManagerTransferEntry
  /** The manager's previous sale of the same player, where there was one. */
  previousSaleAt?: string
}

/**
 * **The sales a manager's log cannot explain** — a player sold while the log
 * does not have the manager holding him. Oldest first.
 *
 * **The log is walked as a timeline**: a purchase puts the player in the
 * squad and the next sale takes him out again, so one purchase explains one
 * sale and no more. The starting squad is the plain case — sold without ever
 * being bought — but so is a player sold a *second* time whose re-purchase
 * the log does not carry. Until 2026-12-21 only the first was looked for,
 * and the second sale was then priced against whatever purchase came before
 * it, however many owners ago: Andreas found a starting-squad player, sold,
 * traded round the league, bought back and sold again, booked as a
 * twelve-million loss against the value of the day he was dealt out.
 */
export function grantedSaleEntries(
  log: ManagerTransfersResponse | undefined,
  seasonStart: string | undefined,
  cutoff: string | undefined,
): UnexplainedSale[] {
  const entries = [...(log?.it ?? [])].sort((left, right) =>
    left.dt.localeCompare(right.dt),
  )
  const held = new Set<string>()
  const lastSale = new Map<string, string>()
  const sales: UnexplainedSale[] = []
  for (const entry of entries) {
    if (cutoff !== undefined && entry.dt > cutoff) continue
    if (entry.tty === 1) held.add(entry.pi)
    if (entry.tty !== 2) continue
    const explained = held.delete(entry.pi)
    const previousSaleAt = lastSale.get(entry.pi)
    lastSale.set(entry.pi, entry.dt)
    if (explained) continue
    if (seasonStart !== undefined && entry.dt < seasonStart) continue
    sales.push({
      sale: entry,
      ...(previousSaleAt === undefined ? {} : { previousSaleAt }),
    })
  }
  return sales
}

/** The same, as player ids. Exported for the test. */
export function grantedSaleIds(
  log: ManagerTransfersResponse | undefined,
  seasonStart: string | undefined,
  cutoff: string | undefined,
): string[] {
  return [
    ...new Set(
      grantedSaleEntries(log, seasonStart, cutoff).map(({ sale }) => sale.pi),
    ),
  ]
}

/** How a player reached a manager's squad, off his own ownership history. */
export type Acquisition =
  /** Dealt out without a fee — the starting squad. */
  | { kind: 'granted'; at: string }
  /** Paid for, in a deal the manager's own log did not carry. */
  | { kind: 'bought'; at: string; price: number }

/**
 * **How this manager came by the player he then sold at `soldAt`**: the last
 * entry of the player's own history, before the sale, that names the manager
 * as the one who received him.
 *
 * Read per player rather than once per manager, because *sold without a
 * purchase in the log* is not proof of a starting-squad player and one
 * player's date is not another's. `undefined` where the history does not
 * name the manager at all — the sale is then left out rather than priced
 * against a guess.
 *
 * `after` is the manager's previous sale of him: what was received before
 * that was sold with it, and cannot stand against this sale as well.
 */
export function acquisitionOf(
  history: PlayerTransferHistoryResponse | undefined,
  managerId: string,
  soldAt: string,
  after?: string,
): Acquisition | undefined {
  const received = (history?.it ?? [])
    .filter(
      (entry) =>
        entry.u === managerId &&
        entry.dt <= soldAt &&
        (after === undefined || entry.dt > after),
    )
    .sort((left, right) => left.dt.localeCompare(right.dt))
    .at(-1)
  if (received === undefined) return undefined
  if (received.t === TRANSFER_TYPE.GRANTED) {
    return { kind: 'granted', at: received.dt }
  }
  return received.t === TRANSFER_TYPE.TRADED && received.trp > 0
    ? { kind: 'bought', at: received.dt, price: received.trp }
    : undefined
}

/**
 * **The matchday's MVP**: the highest scorer in the pointcast ranking file,
 * everybody level with him included. Nobody where there is no file, or
 * where nobody scored above nought.
 */
export function mvpsOf(file: PointcastRanking | undefined): WrappedMvp[] {
  if (file === undefined) return []
  const best = new Map<string, WrappedMvp>()
  let top = 0
  for (const row of [
    ...file.players,
    ...Object.values(file.byPosition).flat(),
  ]) {
    if (row.points < top || row.points <= 0) continue
    if (row.points > top) {
      top = row.points
      best.clear()
    }
    best.set(row.id, { id: row.id, name: row.lastName, points: row.points })
  }
  return [...best.values()]
}

/**
 * **The season, mapped** — pure apart from the lookups it is handed, which
 * read the cache. Exported so the mapping can be run against captured
 * payloads.
 */
export function assembleWrapped(args: AssembleWrappedArgs): WrappedInput {
  const categories = categoriesByTypeId(args.eventNames)

  /* -- positions and minutes ---------------------------------------------- */

  const positions = new Map<string, PositionKey>()
  const minutesByDay = new Map<number, Map<string, number>>()
  for (const day of args.days) {
    const file = args.file(day)
    if (file === undefined) continue
    const minutes = new Map<string, number>()
    for (const list of Object.values(file.byPosition)) {
      for (const row of list) {
        if (!positions.has(row.id)) positions.set(row.id, row.position)
        minutes.set(row.id, row.minutesPlayed)
      }
    }
    minutesByDay.set(day, minutes)
  }
  for (const managerId of args.managerIds) {
    for (const player of args.currentSquad(managerId)?.it ?? []) {
      const position = toPosition(player.pos)
      if (position !== undefined && !positions.has(player.pi)) {
        positions.set(player.pi, position)
      }
    }
  }
  for (const { day, managerId } of args.present) {
    for (const player of args.squad(managerId, day)?.lp ?? []) {
      if (player.pos === undefined) continue
      const position = toPosition(player.pos)
      if (position !== undefined) positions.set(player.i, position)
    }
  }

  /* -- managers ------------------------------------------------------------ */

  const last = args.standing(args.upToDay)
  const managers: WrappedManager[] = (last?.us ?? []).map((user) => ({
    id: user.i,
    name: user.n,
    ...(user.uim === undefined ? {} : { image: user.uim }),
    isViewer: user.i === args.viewerId,
  }))

  /* -- the matchdays ------------------------------------------------------- */

  const toPlayer = (
    wire: TeamcenterPlayer,
    day: number,
    wasFielded: boolean,
  ): WrappedPlayer => {
    const position =
      (wire.pos === undefined ? undefined : toPosition(wire.pos)) ??
      positions.get(wire.i)
    const player: WrappedPlayer = {
      id: wire.i,
      name: wire.n,
      teamId: String(wire.tid),
      points: wire.p ?? 0,
      wasFielded,
      counts: {},
      hasBreakdown: false,
      didPlay: false,
      ...(wire.pim === undefined ? {} : { image: wire.pim }),
      ...(position === undefined ? {} : { position }),
    }
    if (!wasFielded) return player

    const raw = args.breakdown(wire.i, day)
    const correction =
      raw === undefined
        ? undefined
        : toPlayerMatchBreakdown(raw, args.eventNames).correction
    if (correction !== undefined) player.correction = correction.points

    const fileMinutes = minutesByDay.get(day)?.get(wire.i)
    const events = args.events(day)
    if (events !== undefined) {
      // The file lists everybody who was on the pitch: not in it, not played.
      player.hasBreakdown = true
      const own = events.players.get(wire.i)
      if (own === undefined) {
        player.minutes = 0
        return player
      }
      const counts: Partial<Record<EventCategory, number>> = {}
      for (const [typeId, count] of own.counts) {
        const category = categories.get(typeId)
        if (category === undefined) continue
        counts[category] = (counts[category] ?? 0) + count
      }
      player.counts = counts
      player.didPlay = true
      // The ranking file's figure is Kickbase's own; the events file's is
      // computed from event minutes and runs a few short.
      player.minutes = fileMinutes ?? own.minutes
      return player
    }

    if (raw !== undefined) {
      player.hasBreakdown = true
      const counts: Partial<Record<EventCategory, number>> = {}
      for (const event of toPlayerMatchBreakdown(raw, args.eventNames).events) {
        const category =
          event.typeId === undefined ? undefined : categories.get(event.typeId)
        if (category === undefined) continue
        counts[category] = (counts[category] ?? 0) + 1
      }
      player.counts = counts
      const structural = readStructural(raw, args.eventNames)
      player.didPlay = structural.started || structural.cameOn
      player.minutes =
        fileMinutes ??
        (structural.started
          ? (structural.offMinute ?? 90)
          : structural.cameOn
            ? Math.max(0, 90 - (structural.onMinute ?? 90))
            : 0)
    } else if (fileMinutes !== undefined) {
      player.minutes = fileMinutes
      player.didPlay = fileMinutes > 0
    }
    return player
  }

  const presentOn = new Map<number, Set<string>>()
  for (const { day, managerId } of args.present) {
    const set = presentOn.get(day) ?? new Set<string>()
    set.add(managerId)
    presentOn.set(day, set)
  }

  const days: WrappedDay[] = []
  for (const day of args.days) {
    const here = presentOn.get(day)
    if (here === undefined || here.size === 0) continue
    const data = args.standing(day)
    const table: WrappedStanding[] = []
    for (const user of data?.us ?? []) {
      if (!here.has(user.i) || !isPresent(user)) continue
      table.push({
        managerId: user.i,
        seasonPoints: user.sp,
        points: user.mdp ?? 0,
        ...(args.isDuelMode && user.hhsp !== undefined
          ? { duelPoints: user.hhsp }
          : {}),
        ...(args.isDuelMode && user.hhoui !== undefined
          ? { opponentId: user.hhoui }
          : {}),
      })
    }
    const pointsById = new Map(
      table.map((line) => [line.managerId, line.points]),
    )
    const squads = new Map<string, WrappedSquad>()
    for (const managerId of here) {
      const wire = args.squad(managerId, day)
      const fielded = (wire?.lp ?? []).map((player) =>
        toPlayer(player, day, true),
      )
      const bench = (wire?.nlp ?? []).map((player) =>
        toPlayer(player, day, false),
      )
      // A squad of nobody is a manager not yet in the league: an absence.
      if (fielded.length === 0 && bench.length === 0) continue
      squads.set(managerId, {
        fielded,
        bench,
        points: pointsById.get(managerId) ?? 0,
      })
    }
    const kickoff = args.kickoffs.get(day)
    const mvps = mvpsOf(args.file(day))
    days.push({
      day,
      table,
      squads,
      ...(kickoff === undefined ? {} : { kickoff }),
      ...(mvps.length === 0 ? {} : { mvps }),
    })
  }

  /* -- deals --------------------------------------------------------------- */

  const deals: WrappedDeal[] = []
  let anyLog = false
  for (const managerId of args.managerIds) {
    const log = args.transferLog(managerId)
    if (log === undefined) continue
    anyLog = true

    /* The sales the log cannot explain: one stand-in purchase each, off the
       player's own history — the market value of the day he was dealt out
       for a starting-squad player, the fee for a purchase the log missed. */
    for (const { sale, previousSaleAt } of grantedSaleEntries(
      log,
      args.seasonStart,
      args.cutoff,
    )) {
      const origin = acquisitionOf(
        args.ownership(sale.pi),
        managerId,
        sale.dt,
        previousSaleAt,
      )
      if (origin === undefined) continue
      const value = marketValueAt(args.marketValues(sale.pi), origin.at)
      const shared = {
        managerId,
        playerId: sale.pi,
        playerName: sale.pn,
        direction: 'bought' as const,
        at: origin.at,
        ...(sale.tid === undefined ? {} : { teamId: sale.tid }),
        ...(sale.pim === undefined ? {} : { image: sale.pim }),
      }
      if (origin.kind === 'bought') {
        deals.push({
          ...shared,
          price: origin.price,
          ...(value === undefined ? {} : { marketValue: value.value }),
        })
      } else if (value !== undefined) {
        deals.push({ ...shared, price: value.value, isGranted: true })
      }
    }

    for (const entry of log.it ?? []) {
      if (entry.tty !== 1 && entry.tty !== 2) continue
      if (args.cutoff !== undefined && entry.dt > args.cutoff) continue
      const deal: WrappedDeal = {
        managerId,
        playerId: entry.pi,
        playerName: entry.pn,
        direction: entry.tty === 1 ? 'bought' : 'sold',
        price: entry.trp,
        at: entry.dt,
        ...(entry.tid === undefined ? {} : { teamId: entry.tid }),
        ...(entry.pim === undefined ? {} : { image: entry.pim }),
      }
      if (deal.direction === 'bought') {
        const value = marketValueAt(args.marketValues(entry.pi), entry.dt)
        if (value !== undefined) deal.marketValue = value.value
      }
      deals.push(deal)
    }
  }
  deals.sort((left, right) => left.at.localeCompare(right.at))

  const input: WrappedInput = {
    upToDay: args.upToDay,
    leagueId: args.leagueId,
    isDuelMode: args.isDuelMode,
    managers,
    days,
    deals,
    hasDeals: anyLog,
    teams: args.teams ?? new Map(),
  }
  if (args.viewerId !== undefined) input.viewerId = args.viewerId
  if (args.seasonStart !== undefined) input.seasonStart = args.seasonStart
  return input
}
