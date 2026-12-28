import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import {
  useCompetitionTable,
  useTeamDirectory,
  type TeamSummary,
} from '@/api/hooks/useCompetition'
import { fetchTransferLog } from '@/api/hooks/useDritteHalbzeit'
import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { toManagerHistory } from '@/api/hooks/useManagerPerformance'
import { useMarket } from '@/api/hooks/useMarket'
import { useMatchdayMatches } from '@/api/hooks/useMatchday'
import { usePointcast } from '@/api/hooks/usePointcast'
import { toRankedManager } from '@/api/hooks/useRanking'
import {
  matchdayState,
  toPosition,
  type Market,
  type MatchdayMatch,
  type PointcastMatchday,
  type PointcastPrediction,
  type SeasonSchedule,
  type TableRow,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import type {
  ManagerPerformanceResponse,
  ManagerSquadResponse,
  ManagerTransfersResponse,
  PlayerPerformanceResponse,
  RankingResponse,
} from '@/api/types'
import { useExpectedPoints } from '@/lib/expectedPoints'
import { Limiter } from '@/lib/limiter'
import type {
  Availability,
  FreeAgent,
  OpponentRecord,
  PlayerForecast,
  PreviewArrival,
  PreviewDeparture,
  PreviewDuelDay,
  PreviewInput,
  PreviewManager,
  PreviewPlayer,
  PreviewTeam,
} from '@/lib/vorgluehen/types'
import { DUEL_HISTORY_WINDOW } from '@/lib/vorgluehen/types'

/**
 * **Everything the coming matchday needs, fetched only once the reader asks
 * for it** — the data half of
 * [Vorglühen](../../../docs/pages/vorgluehen.md).
 *
 * Nothing here runs until `enabled` goes true, which is the button being
 * tapped, for the same reason the
 * [report's fan-out](./useDritteHalbzeit.ts) waits: opening the page must cost
 * one request, starting the story may cost thirty.
 *
 * ## The fan-out
 *
 * | Stage | Requests | For |
 * | ----- | -------- | --- |
 * | `/ranking?dayNumber=N` | 1 | the standings, the squad values, **and every manager's eleven** |
 * | `/managers/{id}/squad` per manager | M | the squads, positions, market values, who is fielded |
 * | `/managers/{id}/performance` per manager | M | form, streaks, the personal best |
 * | `/managers/{id}/transfer` per manager | M (+1 page each) | the buys and sales since the previous matchday |
 * | the pointcast file, the fixtures, the club table, the market | 4 | every forecast, the fixtures, the clubs, what is for sale |
 * | `/players/{id}/performance` for the **viewer's eleven** | ≈ 11 | the record against this weekend's opponent |
 * | `/ranking?dayNumber=N` for the last five matchdays — **duel leagues only** | ≤ 5 | real past pairings, for streaks and form |
 *
 * A ten-manager league is about **56 requests** (61 in a duel league), still
 * far below the report, because nothing here needs a per-player breakdown.
 * They run through the same [concurrency limit of six](../../lib/limiter.ts).
 *
 * ## Three departures from the plan this was built to
 *
 *  - **No likely elevens.** The plan budgeted for guessing a rival's eleven
 *    out of his squad, because `teamcenter` before kick-off
 *    [serves only a squad](../../../docs/api/squad-and-lineup.md#an-unplayed-matchday-has-no-lineup-only-a-squad).
 *    `/ranking?dayNumber=N` turned out to serve **everybody's lineup**
 *    ([probed](../../../docs/api/leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now)),
 *    so there is nothing to guess and no page carries a *wahrscheinliche Elf*
 *    footnote. `lo` on each manager's squad says the same thing and is what is
 *    actually read, because that payload is fetched anyway.
 *  - **Availability comes from the model first, not from Kickbase.** `prob`
 *    is served for the reader's own squad and for nobody else's, so using it
 *    would make the reader's eleven and a rival's two different kinds of
 *    claim. The pointcast file carries `status` and `pStart` for all 474
 *    players at no cost; Kickbase's own `st`, which every squad row carries,
 *    is the fallback for a player the file has no row for — see
 *    [`availabilityOf`](../../lib/vorgluehen/helpers.ts).
 *  - **No suspension warning.** A yellow-card count is on `/players/{id}` and
 *    on no payload already being fetched, which is eleven more requests for
 *    one line — the threshold the plan set, and it failed it.
 *
 * ## Why the staleness is short
 *
 * A closed matchday is history and the report caches it forever. An upcoming
 * one is not: squads and lineups change until kick-off. Every entry here keeps
 * its hook's ordinary `staleTime`, and the story is rebuilt when it is
 * reopened rather than on a timer while it is being read — a story that
 * re-ordered itself under the reader's thumb would be worse than a stale one.
 */

/** How many of the per-manager requests run at once. */
const CONCURRENCY = 6

const limiter = new Limiter(CONCURRENCY)

/**
 * A squad before kick-off changes — somebody buys, somebody re-arranges — but
 * not between two taps of the same button.
 */
const SQUAD_STALE_MS = 2 * 60_000

/** How many of the viewer's players get a career history fetched. */
const OPPONENT_RECORD_LIMIT = 11

export interface VorgluehenProgress {
  done: number
  total: number
}

export interface VorgluehenData {
  /** The finished input, once every stage has answered. */
  input?: PreviewInput
  progress: VorgluehenProgress
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

export function useVorgluehenData({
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
  /** The story was started. Nothing is fetched before this is true. */
  enabled: boolean
}): VorgluehenData {
  const on = enabled && leagueId !== undefined && day !== undefined

  const matchday = schedule?.matchdays.find((entry) => entry.day === day)
  const isLive = matchday !== undefined && matchdayState(matchday) === 'live'

  /* ---------------------------------------------------------------- stage 1 */

  const standings = useQuery({
    ...rankingDayQueryOptions(leagueId, day, isLive),
    enabled: on,
  })

  const managerIds = useMemo(
    () => (standings.data?.us ?? []).map((user) => user.i),
    [standings.data],
  )
  const isDuelMode = (standings.data?.us ?? []).some(
    (user) => user.hhpl !== undefined,
  )

  /* ---------------------------------------------------------------- stage 2 */

  /**
   * **Everything below reads the cache, not the query results**, for the same
   * reason the report's fan-out does: `useQueries` hands back a fresh array on
   * every render, and a memo depending on one would rebuild a league's worth
   * of players every frame and hand the pure builders a new input each time.
   */
  const queryClient = useQueryClient()

  const squadQueries = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerSquad(leagueId ?? 'none', managerId),
      enabled: on,
      staleTime: SQUAD_STALE_MS,
      queryFn: () =>
        limiter.run(() =>
          get<ManagerSquadResponse>(
            endpoints.leagues.managerSquad(leagueId as string, managerId),
          ),
        ),
    })),
  })

  const seasonQueries = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerPerformance(leagueId ?? 'none', managerId),
      enabled: on,
      staleTime: SQUAD_STALE_MS,
      queryFn: () =>
        limiter.run(() =>
          get<ManagerPerformanceResponse>(
            endpoints.leagues.managerPerformance(leagueId as string, managerId),
          ),
        ),
    })),
  })

  const squadsReady =
    squadQueries.length > 0 &&
    squadQueries.every((query) => !query.isEnabled || !query.isPending)

  /* ---------------------------------------------------------------- stage 3 */

  const teams = useTeamDirectory(on ? competitionId : undefined)
  const table = useCompetitionTable(on ? competitionId : undefined)
  const fixtures = useMatchdayMatches(on ? competitionId : undefined, day)
  const pointcast = usePointcast(on ? competitionId : undefined, day)
  const market = useMarket(on ? leagueId : undefined)

  /**
   * **Every manager's own transfer log** — the buys and the sales since the
   * previous matchday's last kick-off.
   *
   * The league's activity feed would be one request instead of `M`, and it was
   * what this read until the counts turned out wrong: it names buyers by
   * display name only and reaches back three hundred entries with no date on
   * the cut, so a player bought five matchdays ago turned up under *Seit dem
   * letzten Spieltag*. The log is the report's own source for *Transferbilanz*
   * and shares its cache entry. A failed log drops that manager's deals; it
   * never fails the story.
   */
  const previousMatchday = schedule?.matchdays.find(
    (entry) => entry.day === (day ?? 0) - 1,
  )
  const transferWindowFrom = previousMatchday?.end

  const transferLogs = useQueries({
    queries: managerIds.map((managerId) => ({
      queryKey: qk.managerTransfers(leagueId ?? 'none', managerId),
      // Matchday 1 has no window, and so nothing to read the logs for.
      enabled: on && transferWindowFrom !== undefined,
      staleTime: SQUAD_STALE_MS,
      retry: false,
      queryFn: () => fetchTransferLog(leagueId as string, managerId),
    })),
  })

  /**
   * **Duel leagues only: the last five finished matchdays' pairings.**
   *
   * The streak and form pages used to replay old scores against *this* week's
   * pairing, which produced runs that never happened. The real pairing of a
   * past matchday is on that matchday's standings, one request each — the same
   * cache entries the report and the Matchcenter fill — so it is fetched for a
   * window of {@link DUEL_HISTORY_WINDOW} and no further, and not at all in a
   * classic league.
   */
  const duelDays = useMemo(() => {
    if (!isDuelMode || day === undefined) return []
    return (schedule?.matchdays ?? [])
      .filter((entry) => entry.day < day && matchdayState(entry) === 'finished')
      .map((entry) => entry.day)
      .sort((left, right) => left - right)
      .slice(-DUEL_HISTORY_WINDOW)
  }, [isDuelMode, day, schedule])

  const duelQueries = useQueries({
    queries: duelDays.map((entry) => ({
      ...rankingDayQueryOptions(leagueId, entry, false),
      enabled: on,
    })),
  })

  /* ---------------------------------------------------------------- stage 4 */

  /**
   * **The viewer's eleven, each with their whole career** — the one page that
   * costs requests of its own.
   *
   * One `/players/{id}/performance` per player, ~100 kB each, which is why it
   * is the *viewer's* eleven and never the league's: eleven is affordable and
   * a hundred and ten is not. It waits for the squads, because until they land
   * nobody knows which eleven that is.
   */
  const viewerPlayerIds = useMemo(() => {
    if (!squadsReady || viewerId === undefined) return []
    const squad = queryClient.getQueryData<ManagerSquadResponse>(
      qk.managerSquad(leagueId ?? 'none', viewerId),
    )
    return (squad?.it ?? [])
      .filter((player) => player.lo !== undefined)
      .slice(0, OPPONENT_RECORD_LIMIT)
      .map((player) => player.pi)
  }, [squadsReady, viewerId, queryClient, leagueId])

  const careers = useQueries({
    queries: viewerPlayerIds.map((playerId) => ({
      queryKey: qk.playerPerformance(leagueId ?? 'none', playerId),
      enabled: on,
      staleTime: SQUAD_STALE_MS,
      // A player the league has never held answers 404; the page he would have
      // fed drops out rather than the whole story failing.
      retry: false,
      queryFn: () =>
        limiter.run(() =>
          get<PlayerPerformanceResponse>(
            endpoints.leagues.playerPerformance(leagueId as string, playerId),
          ),
        ),
    })),
  })

  /* ------------------------------------------------------------- the reader */

  /**
   * The reader's own guesses for this matchday, straight out of
   * `localStorage` — no request, and the one input here that is not an API.
   */
  const ownGuesses = useExpectedPoints(day)

  /* ------------------------------------------------------------- assembling */

  const everything = [
    standings,
    ...squadQueries,
    ...seasonQueries,
    ...careers,
    ...transferLogs,
    ...duelQueries,
    teams,
    table,
    fixtures,
    pointcast,
    market,
  ]

  /**
   * **A disabled query never stops being pending**, so it must not be counted —
   * the same trap the report's progress bar fell into. A competition the
   * pointcast run does not cover switches that query off entirely, and
   * counting it would leave the bar at 90 % for ever.
   */
  const outstanding = everything.filter(
    (query) => query.isEnabled && query.isPending,
  ).length

  const progress = {
    done: everything.length - outstanding,
    total: everything.length,
  }

  // The standings are the only request the story cannot be built without:
  // everything else has a page that drops out.
  const isPending = on && outstanding > 0
  const settled = on && !isPending && standings.data !== undefined

  const kickoff = matchday?.start

  const input = useMemo(() => {
    if (!settled || standings.data === undefined || day === undefined) {
      return undefined
    }

    return assemble({
      day,
      leagueId: leagueId as string,
      viewerId,
      isDuelMode,
      isLive,
      kickoff,
      standings: standings.data,
      managerIds,
      squads: managerIds.map((managerId) =>
        queryClient.getQueryData<ManagerSquadResponse>(
          qk.managerSquad(leagueId ?? 'none', managerId),
        ),
      ),
      seasons: managerIds.map((managerId) =>
        queryClient.getQueryData<ManagerPerformanceResponse>(
          qk.managerPerformance(leagueId ?? 'none', managerId),
        ),
      ),
      careerIds: viewerPlayerIds,
      careers: viewerPlayerIds.map((playerId) =>
        queryClient.getQueryData<PlayerPerformanceResponse>(
          qk.playerPerformance(leagueId ?? 'none', playerId),
        ),
      ),
      teams: teams.data,
      table: table.data,
      fixtures: fixtures.data,
      pointcast: pointcast.data,
      market: market.data,
      transferWindowFrom,
      transferLogs: managerIds.map((managerId) =>
        queryClient.getQueryData<ManagerTransfersResponse>(
          qk.managerTransfers(leagueId ?? 'none', managerId),
        ),
      ),
      duelDays,
      duelData: duelDays.map((entry) =>
        queryClient.getQueryData<RankingResponse>(
          qk.rankingDay(leagueId ?? 'none', entry),
        ),
      ),
      ownGuesses,
    })
  }, [
    settled,
    queryClient,
    leagueId,
    day,
    viewerId,
    isDuelMode,
    isLive,
    kickoff,
    standings.data,
    managerIds,
    viewerPlayerIds,
    teams.data,
    table.data,
    fixtures.data,
    pointcast.data,
    market.data,
    transferWindowFrom,
    duelDays,
    ownGuesses,
  ])

  return {
    input,
    progress,
    isPending,
    isError: standings.isError,
    error: standings.error,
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
  isLive: boolean
  kickoff: string | undefined
  standings: RankingResponse
  managerIds: string[]
  squads: Array<ManagerSquadResponse | undefined>
  seasons: Array<ManagerPerformanceResponse | undefined>
  careerIds: string[]
  careers: Array<PlayerPerformanceResponse | undefined>
  teams: Map<string, TeamSummary> | undefined
  table: TableRow[] | undefined
  fixtures: MatchdayMatch[] | undefined
  pointcast: PointcastMatchday | null | undefined
  market: Market | undefined
  /**
   * The previous matchday's last kick-off, ISO 8601 — where "since the last
   * whistle" starts. Absent on matchday 1.
   */
  transferWindowFrom: string | undefined
  /** Each manager's transfer log, in `managerIds` order. */
  transferLogs: Array<ManagerTransfersResponse | undefined>
  /** Duel leagues only: the past matchdays fetched, and their standings. */
  duelDays: number[]
  duelData: Array<RankingResponse | undefined>
  ownGuesses: Readonly<Record<string, number>>
}

/**
 * **The wire → the builders' input.** Exported so a throwaway harness can drive
 * it against a live league, as the report's own `assemble` is.
 */
export function assemble(args: AssembleArgs): PreviewInput {
  const predictions = args.pointcast?.byPlayerId

  /* -- managers ----------------------------------------------------------- */

  const seasonByManagerId = new Map<
    string,
    Array<{ day: number; points: number }>
  >()
  args.managerIds.forEach((managerId, index) => {
    const raw = args.seasons[index]
    if (raw === undefined) return
    seasonByManagerId.set(
      managerId,
      (toManagerHistory(raw).current?.matchdays ?? []).map((entry) => ({
        day: entry.day,
        points: entry.points,
      })),
    )
  })

  const managers: PreviewManager[] = (args.standings.us ?? []).map((user) => {
    const ranked = toRankedManager(user)
    const manager: PreviewManager = {
      id: ranked.id,
      name: ranked.name,
      isViewer: ranked.id === args.viewerId,
      seasonPoints: ranked.seasonPoints,
      seasonPlacement: ranked.seasonPlacement,
      teamValue: ranked.teamValue,
      // `lp` carries `null` for an empty slot, so the eleven is what is left
      // after those — not the array's length.
      fieldedCount: ranked.lineupPlayerIds.filter((id) => id !== null).length,
      season: seasonByManagerId.get(ranked.id) ?? [],
    }
    if (ranked.image !== undefined) manager.image = ranked.image
    if (args.isDuelMode) {
      manager.duel = {
        ...(ranked.duelOpponentId === undefined
          ? {}
          : { opponentId: ranked.duelOpponentId }),
        ...(ranked.duelPlacement === undefined
          ? {}
          : { placement: ranked.duelPlacement }),
        ...(ranked.duelPoints === undefined
          ? {}
          : { points: ranked.duelPoints }),
      }
    }
    return manager
  })

  /* -- squads ------------------------------------------------------------- */

  const squads = new Map<string, PreviewPlayer[]>()
  const ownedIds = new Set<string>()

  args.managerIds.forEach((managerId, index) => {
    const payload = args.squads[index]
    const players = (payload?.it ?? []).map((wire): PreviewPlayer => {
      ownedIds.add(wire.pi)
      const prediction = predictions?.get(wire.pi)
      const player: PreviewPlayer = {
        id: wire.pi,
        name: wire.pn,
        teamId: String(wire.tid),
        position: toPosition(wire.pos),
        managerId,
        // `0` is a valid slot, so membership is the `undefined` test — the
        // same trap `ManagerSquadMember.isFielded` documents.
        isFielded: wire.lo !== undefined,
        marketValue: wire.mv,
        status: wire.st,
        averagePoints: wire.ap ?? 0,
      }
      if (wire.pim !== undefined) player.image = wire.pim
      const forecast = toForecast(prediction)
      if (forecast !== undefined) player.forecast = forecast
      /* **The reader's guesses reach the reader's players and no others.**
         Enforced here rather than in the builders, so a page comparing two
         managers cannot weigh a private guess against the model and present
         the result as the model's opinion. */
      if (managerId === args.viewerId) {
        const guess = args.ownGuesses[wire.pi]
        if (guess !== undefined) player.ownGuess = guess
      }
      return player
    })
    squads.set(managerId, players)
  })

  /* -- clubs -------------------------------------------------------------- */

  const tableByTeamId = new Map(
    (args.table ?? []).map((row) => [row.teamId, row]),
  )
  const teams = new Map<string, PreviewTeam>()
  for (const [teamId, summary] of args.teams ?? []) {
    const row = tableByTeamId.get(teamId)
    const team: PreviewTeam = { id: teamId, name: summary.name }
    if (summary.image !== undefined) team.image = summary.image
    if (row !== undefined) {
      team.tablePlace = row.placement
      team.goalDifference = row.goalDifference
    }
    teams.set(teamId, team)
  }

  /* -- free agents -------------------------------------------------------- */

  /**
   * The best-rated players nobody in the league holds.
   *
   * Capped at a shortlist rather than the whole competition: the page shows
   * six and the only other reader of this is the market flag, so carrying four
   * hundred rows into a pure builder would be four hundred objects per rebuild
   * for six rows of output.
   */
  let freeAgents: FreeAgent[] | undefined
  if (predictions !== undefined) {
    freeAgents = [...predictions.values()]
      .filter(
        (prediction) =>
          !ownedIds.has(prediction.playerId) && prediction.expected > 0,
      )
      .sort((left, right) => right.expected - left.expected)
      .slice(0, FREE_AGENT_LIMIT)
      .flatMap((prediction) => {
        const forecast = toForecast(prediction)
        if (forecast === undefined || prediction.position === undefined) {
          return []
        }
        return [
          {
            id: prediction.playerId,
            name: prediction.name ?? prediction.playerId,
            teamId: prediction.teamId ?? '',
            position: prediction.position,
            marketValue: prediction.marketValue ?? 0,
            forecast,
          },
        ]
      })
  }

  /* -- the market and the feed -------------------------------------------- */

  const onMarket = new Set(
    (args.market?.listings ?? []).map((listing) => listing.id),
  )

  /**
   * **Signings and sales since the previous matchday's last kick-off**, off
   * each manager's own log — so the manager is known by id, and the cut-off
   * is a date rather than "the last three hundred items".
   *
   * A sale is closed against that manager's **own last purchase** of the same
   * player, as the report's *Transferbilanz* does; a player dealt out at
   * league start was never bought and carries no `boughtFor`.
   */
  const arrivals: PreviewArrival[] = []
  const departures: PreviewDeparture[] = []
  const windowFrom = args.transferWindowFrom
  if (windowFrom !== undefined) {
    args.managerIds.forEach((managerId, index) => {
      const log = args.transferLogs[index]?.it
      if (log === undefined) return
      const newestFirst = [...log].sort((left, right) =>
        right.dt.localeCompare(left.dt),
      )
      newestFirst.forEach((entry, position) => {
        if (entry.dt <= windowFrom) return
        if (entry.tty === 1) {
          arrivals.push({
            playerId: entry.pi,
            playerName: entry.pn,
            managerId,
            price: entry.trp,
            at: entry.dt,
          })
        } else if (entry.tty === 2) {
          const purchase = newestFirst
            .slice(position + 1)
            .find((older) => older.tty === 1 && older.pi === entry.pi)
          departures.push({
            playerId: entry.pi,
            playerName: entry.pn,
            managerId,
            price: entry.trp,
            at: entry.dt,
            ...(purchase === undefined ? {} : { boughtFor: purchase.trp }),
          })
        }
      })
    })
  }
  arrivals.sort((left, right) => right.at.localeCompare(left.at))
  departures.sort((left, right) => right.at.localeCompare(left.at))

  /* -- duel history ------------------------------------------------------- */

  const duelHistory: PreviewDuelDay[] | undefined =
    args.isDuelMode && args.duelDays.length > 0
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

  /* -- the viewer's record against this weekend --------------------------- */

  const fixtures = (args.fixtures ?? []).map((match) => ({
    matchId: match.matchId,
    homeTeamId: match.home.id,
    awayTeamId: match.away.id,
    kickoff: match.kickoff,
  }))

  const viewerSquad =
    args.viewerId === undefined ? [] : (squads.get(args.viewerId) ?? [])
  const opponentRecords: OpponentRecord[] = []
  args.careerIds.forEach((playerId, index) => {
    const history = args.careers[index]
    const player = viewerSquad.find((entry) => entry.id === playerId)
    if (history === undefined || player === undefined) return
    const opponentTeamId =
      player.forecast?.opponentTeamId ?? opponentOf(player.teamId, fixtures)
    if (opponentTeamId === undefined) return
    const record = recordAgainst(history, playerId, opponentTeamId)
    if (record !== undefined) opponentRecords.push(record)
  })

  const input: PreviewInput = {
    day: args.day,
    leagueId: args.leagueId,
    isDuelMode: args.isDuelMode,
    isLive: args.isLive,
    managers,
    squads,
    teams,
    fixtures,
    onMarket,
    arrivals,
    departures,
    opponentRecords,
  }
  if (args.viewerId !== undefined) input.viewerId = args.viewerId
  if (args.kickoff !== undefined) input.kickoff = args.kickoff
  if (freeAgents !== undefined) input.freeAgents = freeAgents
  if (windowFrom !== undefined) input.transferWindowFrom = windowFrom
  if (duelHistory !== undefined && duelHistory.length > 0) {
    input.duelHistory = duelHistory
  }
  return input
}

/** How many unowned players are carried into the builders. */
const FREE_AGENT_LIMIT = 20

/**
 * One pointcast row as the builders want it.
 *
 * `status` falls back to `unknown` rather than to `fit`: a row the file has no
 * word for is a row nobody has assessed, and claiming a player is fine is a
 * different and worse mistake than admitting nothing is known.
 */
function toForecast(
  prediction: PointcastPrediction | undefined,
): PlayerForecast | undefined {
  if (prediction === undefined) return undefined
  const forecast: PlayerForecast = {
    expected: prediction.expected,
    low: prediction.low,
    high: prediction.high,
    startChance: prediction.startChance,
    playChance: prediction.playChance,
    status: (prediction.status ?? 'unknown') as Availability,
  }
  if (prediction.opponentTeamId !== undefined) {
    forecast.opponentTeamId = prediction.opponentTeamId
  }
  if (prediction.isHome !== undefined) forecast.isHome = prediction.isHome
  if (prediction.kickoff !== undefined) forecast.kickoff = prediction.kickoff
  return forecast
}

/** Which club a player's club faces this matchday, off the fixture list. */
function opponentOf(
  teamId: string,
  fixtures: Array<{ homeTeamId: string; awayTeamId: string }>,
): string | undefined {
  const fixture = fixtures.find(
    (entry) => entry.homeTeamId === teamId || entry.awayTeamId === teamId,
  )
  if (fixture === undefined) return undefined
  return fixture.homeTeamId === teamId ? fixture.awayTeamId : fixture.homeTeamId
}

/**
 * **What this player has done against this club**, over every season Kickbase
 * holds for him.
 *
 * `pt` names the side he was on and is **absent for a match he sat out**, so
 * those entries carry no opponent and are skipped — as are the ones with no
 * `p`, which is the same set. The club id is the club as it was that season,
 * which is why the page that reads this needs three meetings before it will
 * say anything; see
 * [players.md](../../../docs/api/players.md#points-by-opponent-across-seasons-from-one-request).
 */
function recordAgainst(
  history: PlayerPerformanceResponse,
  playerId: string,
  opponentTeamId: string,
): OpponentRecord | undefined {
  const against: number[] = []
  const all: number[] = []

  for (const season of history.it ?? []) {
    for (const match of season.ph ?? []) {
      const own = match.pt
      const points = match.p
      if (own === undefined || points === undefined) continue
      all.push(points)
      const other = own === match.t1 ? match.t2 : match.t1
      if (other === opponentTeamId) against.push(points)
    }
  }

  if (against.length === 0 || all.length === 0) return undefined

  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length

  return {
    playerId,
    opponentTeamId,
    meetings: against.length,
    average: mean(against),
    overall: mean(all),
    best: Math.max(...against),
    worst: Math.min(...against),
  }
}
