import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  useCompetitionPlayers,
  type RankingScope,
} from '@/api/hooks/useCompetition'
import { usePlayerPortraits } from '@/api/hooks/usePlayerPortraits'
import type {
  CompetitionPlayerSummary,
  MatchdayTopScorers,
  PositionKey,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import { env } from '@/lib/env'

/**
 * The only competition the pointcast run publishes for: Bundesliga.
 *
 * Checked here rather than left to a 404, for the same reason
 * [the prediction](./usePointcast.ts) checks it: a 2. Bundesliga or La Liga
 * league would otherwise ask for a file that cannot exist, once per chip, and
 * fall back to the live list anyway — so ask the live list first.
 */
export const POINTCAST_COMPETITION_ID = '1'

/**
 * How many rows a pointcast list shows.
 *
 * Not a slice taken here: the files are published at exactly this depth,
 * overall *and* per position, so this number is documentation of what arrives
 * rather than a limit applied to it. A tie at the hundredth place is kept
 * whole, so a list can run a row or two over — which is why nothing truncates
 * to it.
 */
export const POINTCAST_LIMIT = 100

/**
 * How long a file is trusted before it is worth asking again.
 *
 * The run is nightly and Pages puts a ten-minute cache in front of it, so an
 * hour is well inside "no point asking". Not `Infinity`, even for a matchday
 * long settled: **a settled matchday's points still move.** Kimmich's matchday
 * 2 read `253` on 2026-09-07 and `254` a day later — Kickbase revising a
 * score, which the next nightly run picks up and a cache held forever would
 * never see.
 */
const RANKING_STALE_MS = 60 * 60_000

/** The positions as the files spell them, to the keys the app uses. */
const POSITION_BY_WIRE: Record<string, PositionKey> = {
  GK: 'gk',
  DEF: 'def',
  MID: 'mid',
  FWD: 'fwd',
}

/** `v1/rankings/index.json`, as the file writes it. */
interface WireIndex {
  latestMatchday?: unknown
  matchdays?: unknown
}

/** Which matchdays can be ranked at all. */
export interface RankingsIndex {
  /** Every matchday with a file, ascending. */
  days: number[]
  /** The newest of them — what `current.json` resolves to. */
  latestMatchday: number | undefined
}

/**
 * **Which matchdays pointcast has published a ranking for.**
 *
 * One small file, and the only honest answer to the question a matchday
 * picker has to ask. The season schedule cannot answer it: the run rebuilds
 * once a night, so between Sunday's last whistle and that night there is a
 * matchday the fixture list calls played and pointcast has no file for.
 * Offering it in a picker would be offering a 404 as a destination.
 *
 * Read **only** by [Saison](../../pages/SeasonPage.tsx), whose picker steps
 * through cumulative totals and therefore needs the list up front.
 * [Spieltag](../../pages/MatchdayPage.tsx) does not: it is driven by the
 * fixture list it already has, and a matchday with no file yet gets a sentence
 * saying so, which is the better answer there — the matchday exists, the
 * ranking is simply not out.
 *
 * A missing file resolves to `null`, like every other file here. That is also
 * what a competition pointcast does not cover looks like, which is why the
 * caller treats "no index" and "no picker" as the same thing.
 */
export function useRankingsIndex(
  competitionId: string | undefined,
): UseQueryResult<RankingsIndex | null> {
  const isCovered = competitionId === POINTCAST_COMPETITION_ID

  return useQuery({
    queryKey: qk.pointcastRankingsIndex(competitionId ?? 'none'),
    enabled: isCovered,
    staleTime: RANKING_STALE_MS,
    retry: false,
    queryFn: async (): Promise<RankingsIndex | null> => {
      const response = await fetch(
        `${env.pointcastBaseUrl}/v1/rankings/index.json`,
      )

      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`Rangliste: HTTP ${String(response.status)}`)
      }
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return null
      }

      const file = (await response.json()) as WireIndex
      if (typeof file !== 'object' || !Array.isArray(file.matchdays)) {
        return null
      }

      const days = (file.matchdays as { matchday?: unknown }[])
        .map((entry) => finite(entry?.matchday))
        .filter((day): day is number => day !== undefined)
      if (days.length === 0) return null

      return {
        days,
        // The file's own `latestMatchday` is null before the season's first
        // kickoff, which the list above has already ruled out — so the last
        // entry is the fallback rather than a guess.
        latestMatchday: finite(file.latestMatchday) ?? days.at(-1),
      }
    },
  })
}

/** One entry of an `overall` or a `byPosition` list, as the file writes it. */
interface WireEntry {
  rank?: unknown
  playerId?: unknown
  name?: unknown
  teamId?: unknown
  position?: unknown
  points?: unknown
  minutes?: unknown
}

/** One `v1/rankings/{matchday|season}/{md|current}.json`. */
interface WireRanking {
  matchday?: unknown
  complete?: unknown
  overall?: unknown
  byPosition?: unknown
}

/**
 * Where the files live. `env.pointcastBaseUrl`, so a fork or a local `output/`
 * on another port can be pointed at with `VITE_POINTCAST_BASE_URL` and nothing
 * else — the same knob [the prediction](./usePointcast.ts) turns.
 */
function rankingUrl(scope: RankingScope, matchday: number | 'current'): string {
  const file = matchday === 'current' ? 'current' : String(matchday)
  return `${env.pointcastBaseUrl}/v1/rankings/${scope}/${file}.json`
}

/** A finite number, or `undefined` for anything else the file might hold. */
function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * One wire entry as a row, or `undefined` if it is not one.
 *
 * Only the id, the name and the points are load-bearing. Everything else
 * describes the row rather than being it, and a file that ever drops one of
 * them should cost the reader a detail, not the row.
 *
 * `goals` and `assists` are **zero, not unknown** — the ranking files do not
 * carry them and nothing on this screen reads them. They are on
 * {@link CompetitionPlayerSummary} because the live list has them; widening
 * the model to `number | undefined` for a field no ranking renders would push
 * the question onto every consumer to answer the same way.
 */
function toRow(entry: WireEntry): CompetitionPlayerSummary | undefined {
  const id = entry.playerId
  const name = entry.name
  const points = finite(entry.points)
  if (typeof id !== 'string' || id === '') return undefined
  if (typeof name !== 'string' || name === '') return undefined
  if (points === undefined) return undefined

  const position =
    typeof entry.position === 'string'
      ? POSITION_BY_WIRE[entry.position]
      : undefined
  const rank = finite(entry.rank)

  return {
    id,
    lastName: name,
    // A player with no club — one who left mid-season — gets an empty id,
    // which the club lookup misses and the row then draws without a crest.
    teamId: typeof entry.teamId === 'string' ? entry.teamId : '',
    position: position ?? 'mid',
    points: Math.round(points),
    minutesPlayed: finite(entry.minutes) ?? 0,
    goals: 0,
    assists: 0,
    // Not knowable after the fact, and nothing on this screen reads it — a
    // past matchday's injury list is not a thing anyone keeps.
    isInjured: false,
    ...(rank === undefined ? {} : { rank }),
    // No `image`, deliberately. The files name players without picturing
    // them, and nothing derives a portrait from an id — the pool path that
    // used to stand in here (`pool/playersbig/{id}.png`) turned out to be
    // frozen in 2024, which is what put old kits on this list. The face is
    // filled in afterwards, off the clubs: see `usePlayerPortraits`.
  }
}

/** One list of the file, mapped — `overall`, or one of the four positions. */
function toRows(value: unknown): CompetitionPlayerSummary[] {
  if (!Array.isArray(value)) return []
  return (value as WireEntry[])
    .map((entry) => toRow(entry ?? {}))
    .filter((row): row is CompetitionPlayerSummary => row !== undefined)
}

/**
 * One file, mapped: the overall list in `players`, and the four position lists
 * beside it.
 *
 * The position lists sit **on the cache entry** rather than being derived at
 * render, because they are not derivable — each is its own top 100 and the
 * overall list does not contain them. That is the whole reason one request can
 * answer five chips.
 */
export interface PointcastRanking extends MatchdayTopScorers {
  byPosition: Record<PositionKey, CompetitionPlayerSummary[]>
}

/**
 * **One matchday's pointcast file, raw and whole** — all four position lists,
 * no portraits, no live fallback.
 *
 * {@link usePlayerRanking} above is the *page's* reading of the same entry:
 * one position at a time, with faces filled in from the clubs' squads. The
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) report wants the
 * opposite — every player who scored anything, because its question is which
 * of them **nobody in the league owned** — and it must not pay for the
 * portrait fan-out to get them. Same cache entry, so a reader who has been on
 * the matchday's ranking has already paid for this.
 *
 * `null` where the file is not published: a matchday that ended this evening
 * is rebuilt at about 22:30 UTC, and the pages that depend on it simply drop
 * out until then.
 */
export function usePointcastMatchday(
  competitionId: string | undefined,
  day: number | undefined,
): UseQueryResult<PointcastRanking | null> {
  return usePointcastRanking(competitionId, 'matchday', day)
}

/**
 * **A points ranking from pointcast** — one matchday's, or the season's.
 *
 * Not Kickbase. [litbase-pointcast](https://github.com/fundreas/litbase-pointcast)
 * folds the competition's own matchday points into a top 100 per scope and
 * publishes it as static JSON on GitHub Pages, rebuilt nightly. No token, no
 * league; CORS is open to anyone, and the axios instance is deliberately not
 * used, because every interceptor on it — bearer token, 401 re-auth, Kickbase
 * error mapping — is wrong for a foreign static host. Same shape of
 * dependency, and same handling, as [`usePointcast`](./usePointcast.ts).
 *
 * ```json
 * { "matchday": 4, "complete": true,
 *   "overall":    [{ "rank": 1, "playerId": "8329", "points": 663, … }],
 *   "byPosition": { "GK": [ … ], "DEF": [ … ], "MID": [ … ], "FWD": [ … ] } }
 * ```
 *
 * **One request answers all five chips.** The file carries the overall list
 * *and* a real top 100 per position — *ABW* is the hundred best defenders,
 * not the defenders among the hundred best players — so the chips are five
 * readings of one cache entry rather than five requests. That is the mirror
 * image of the live list, where the position **is** the request because it is
 * the only way past Kickbase's 25-row cap.
 *
 * **A missing file resolves to `null`, not an error.** Before the season's
 * first kickoff there is nothing to rank, and a matchday the run has not
 * reached yet is an ordinary state — it deserves a sentence on screen, not a
 * red box with a retry button that cannot help.
 *
 * Two ways a file can be missing, and both have to be caught:
 *
 *  - **404**, which is what a static host answers. Straightforward.
 *  - **200 with HTML**, which is what a dev server or an SPA fallback answers
 *    when it rewrites an unknown path to `index.html`. Trusting the status
 *    alone means `JSON.parse` throwing on `<!doctype html>` and a parse error
 *    standing in for "not published" — so the content type is checked too.
 */
function usePointcastRanking(
  competitionId: string | undefined,
  scope: RankingScope,
  matchday: number | 'current' | undefined,
): UseQueryResult<PointcastRanking | null> {
  return useQuery(pointcastRankingQueryOptions(competitionId, scope, matchday))
}

/**
 * The options behind {@link usePointcastRanking}, for a caller that needs a
 * whole season of files in one `useQueries` — the
 * [Saison-Wrapped](./useSeasonWrapped.ts) reads every matchday's minutes off
 * them. Same key, so a file the Rangliste already loaded costs nothing.
 */
export function pointcastRankingQueryOptions(
  competitionId: string | undefined,
  scope: RankingScope,
  matchday: number | 'current' | undefined,
) {
  return {
    queryKey: qk.pointcastRanking(
      competitionId ?? 'none',
      scope,
      matchday ?? 0,
    ),
    enabled: competitionId !== undefined && matchday !== undefined,
    staleTime: RANKING_STALE_MS,
    // A file that is not there is not there; three retries only delay the
    // empty answer.
    retry: false,
    queryFn: async (): Promise<PointcastRanking | null> => {
      const key = matchday as number | 'current'
      const response = await fetch(rankingUrl(scope, key))

      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`Rangliste: HTTP ${String(response.status)}`)
      }
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return null
      }

      const file = (await response.json()) as WireRanking
      if (typeof file !== 'object') return null

      const overall = toRows(file.overall)
      if (overall.length === 0) return null

      const byPosition = (file.byPosition ?? {}) as Record<string, unknown>

      return {
        /*
         * The file's own matchday, falling back to the one asked for. For
         * `current` there is nothing to fall back to — that URL is a
         * redirect in file form and only the payload knows where it lands —
         * so `0` stands for "the file did not say", which the footnote reads
         * as "do not print a matchday".
         */
        day: finite(file.matchday) ?? (key === 'current' ? 0 : key),
        players: overall,
        ...(typeof file.complete === 'boolean'
          ? { isComplete: file.complete }
          : {}),
        /*
         * Mapped eagerly, all four, rather than on the chip that is tapped:
         * the whole file is already in memory and parsed, and doing it in the
         * `queryFn` means one cache entry holds every answer the chips can
         * ask for. Four lists of a hundred rows is nothing beside the file
         * that was just downloaded to produce them.
         */
        byPosition: {
          gk: toRows(byPosition.GK),
          def: toRows(byPosition.DEF),
          mid: toRows(byPosition.MID),
          fwd: toRows(byPosition.FWD),
        },
      }
    },
  }
}

/**
 * Whether a row's `image` is something worth keeping.
 *
 * Two things fail it, and the second is the one worth naming: a row with no
 * image at all — every pointcast row — and a row whose image is a **pool
 * path**. `pool/playersbig/{id}.png` is served to some rows as their own `pim`,
 * and it is the frozen folder {@link usePlayerPortraits} documents: 2024 at
 * best, 2022 for a few. A path the API handed over is normally the authority,
 * but not this one.
 */
function isCurrentPortrait(image: string | undefined): boolean {
  return image !== undefined && image !== '' && !image.startsWith('pool/')
}

/**
 * The clubs that have to be asked for faces — those with at least one row the
 * list cannot picture, de-duplicated and sorted.
 *
 * Sorted so the array is stable across renders of the same list: it becomes
 * `useQueries`' set of queries, and an order that moved with the row order
 * would churn the fan-out for nothing.
 *
 * A row with no club (`teamId: ''`, a player who left mid-season) is left out
 * — there is no squad to find him in, and he keeps initials.
 */
function unpicturedTeamIds(
  data: MatchdayTopScorers | undefined,
): readonly string[] {
  if (data === undefined) return EMPTY_TEAM_IDS
  const teamIds = new Set<string>()
  for (const player of data.players) {
    if (player.teamId !== '' && !isCurrentPortrait(player.image)) {
      teamIds.add(player.teamId)
    }
  }
  if (teamIds.size === 0) return EMPTY_TEAM_IDS
  return [...teamIds].sort()
}

/**
 * One stable empty array, so a list that needs no faces hands `useQueries` the
 * *same* empty set of queries every render rather than a new one.
 */
const EMPTY_TEAM_IDS: readonly string[] = []

/**
 * The rows with their faces filled in from the clubs.
 *
 * **The rows are returned untouched when nothing is filled in** — the common
 * case, a live list that pictured itself, and the case while the fan-out is in
 * flight. That identity matters: the consumer holds `data` across renders and
 * fans out over it again to find who owns whom.
 *
 * A player the clubs do not list keeps whatever he arrived with, which for a
 * pointcast row is nothing and therefore initials.
 */
function withPortraits(
  data: MatchdayTopScorers | undefined,
  portraits: Map<string, string>,
): MatchdayTopScorers | undefined {
  if (data === undefined || portraits.size === 0) return data
  let changed = false
  const players = data.players.map((player) => {
    const image = portraits.get(player.id)
    if (image === undefined || image === player.image) return player
    changed = true
    return { ...player, image }
  })
  return changed ? { ...data, players } : data
}

/** Where a ranking on screen came from. */
export type RankingSource = 'live' | 'pointcast'

export interface PlayerRankingResult {
  data: MatchdayTopScorers | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  /** Pointcast has no file for this scope yet. Not an error. */
  isMissing: boolean
  source: RankingSource
  refetch: () => void
}

/**
 * **The competition's best players**, from whichever of the two sources can
 * answer for the scope on screen.
 *
 * | Selection | Source | Rows | Position filter |
 * | --------- | ------ | ---- | --------------- |
 * | The matchday being played | Kickbase, live | 25 | a request per position |
 * | Any earlier matchday | pointcast | 100 | a reading of one file |
 * | The season, to any matchday | pointcast | 100 | a reading of one file |
 *
 * This is the **one place in the app that knows there are two sources**. Both
 * pages hand it a scope and take back a single shape;
 * [`PlayerRankingTab`](../../components/ranking/PlayerRankingTab.tsx) renders
 * it without branching on where it came from, bar the footnote that says so.
 *
 * ## Why the current matchday is still Kickbase's
 *
 * Kickbase serves exactly one ranking and it is always the **current**
 * matchday's — every matchday parameter it was offered is swallowed in
 * silence, which is why everything earlier needs another source at all. But
 * it is also the only source that **moves while matches are running**:
 * pointcast rebuilds once a night, so during a matchday its file is last
 * night's and would show a live list that never changes.
 *
 * So the split is by *time*, not by preference: the matchday in play comes
 * from the API, everything settled from the files. Season totals are the one
 * place that is a judgement rather than a rule — they move during a matchday
 * too, but nobody watches a season total move, and a hundred rows with real
 * placements beats twenty-five rows that are current to the minute.
 *
 * ## Two queries, one of them always idle
 *
 * Hooks cannot be called conditionally, so both are mounted and the one not
 * answering is passed `undefined` for its id — which is how every hook in
 * this app waits. Switching matchday or scope therefore costs exactly one
 * request, and neither source ever fetches for the other's turn.
 *
 * ## A competition pointcast does not cover
 *
 * It publishes for the Bundesliga and nothing else. A 2. Bundesliga or La Liga
 * league falls back to the live list for **every** matchday, not just the
 * current one, which is the same 25 rows those leagues have always had.
 */
export function usePlayerRanking({
  competitionId,
  leagueId,
  scope,
  day,
  currentDay,
  position,
  isLive = false,
}: {
  competitionId: string | undefined
  /**
   * The league being viewed — only ever read to fetch **faces**, never rows.
   * A ranking is the competition's and says the same thing in every league;
   * the clubs' squads, which are the one affordable source of a current
   * portrait, happen to be league-scoped. See {@link usePlayerPortraits}.
   */
  leagueId: string | undefined
  scope: RankingScope
  /**
   * Which matchday to rank — or, on `scope: 'season'`, the matchday to count
   * **up to**. Left out, a season list runs to wherever the season has got to.
   */
  day?: number | undefined
  /** The matchday being played, from the schedule. */
  currentDay?: number | undefined
  position: PositionKey | undefined
  isLive?: boolean
}): PlayerRankingResult {
  const isCovered = competitionId === POINTCAST_COMPETITION_ID

  /*
   * `currentDay === undefined` means the schedule has not landed. Reading that
   * as "an earlier matchday" would fire a pointcast fetch for the current one
   * and flash a "not published yet" message — so an unknown day counts as
   * live, which is the source that can always answer.
   */
  const isCurrentMatchday =
    scope === 'matchday' &&
    (day === undefined || currentDay === undefined || day === currentDay)

  const source: RankingSource =
    isCovered && !isCurrentMatchday ? 'pointcast' : 'live'

  const live = useCompetitionPlayers(
    source === 'live' ? competitionId : undefined,
    { isLive, position, scope },
  )
  const pointcast = usePointcastRanking(
    source === 'pointcast' ? competitionId : undefined,
    scope,
    /*
     * A season file is published per matchday and holds the totals **through**
     * it, so `day` means something different on each scope: which matchday to
     * rank, or where to stop adding them up.
     *
     * No `day` falls back to `current`, and that is not the same as asking for
     * the newest matchday by number. `current.json` is the only season file
     * guaranteed to exist — between a matchday's last whistle and that night's
     * run, the newest matchday the fixture list knows about has no file at
     * all, and a page that defaulted to its number would greet the reader with
     * "not published yet" on the one view that always has an answer.
     */
    scope === 'season' ? (day ?? 'current') : day,
  )

  /*
   * One `useMemo` over the whole result rather than one per field: the
   * consumer holds `data` across renders, and a fresh object every time would
   * re-run the ownership fan-out's dependency arrays for nothing.
   */
  const file = pointcast.data
  const filtered = useMemo(() => {
    if (file === null || file === undefined) return undefined
    if (position === undefined) return file
    return { ...file, players: file.byPosition[position] }
  }, [file, position])

  /*
   * The rows as the source handed them over, before the faces are filled in.
   * Both branches go through the same two steps below, so neither source gets
   * to be the one with current portraits.
   */
  const rows = source === 'live' ? live.data : filtered

  /*
   * Only the clubs whose rows are actually missing a face. A live Kickbase
   * list carries a current `pim` on every row and this is empty, so the
   * matchday being played costs not one extra request; a pointcast list names
   * players without picturing them and this is the clubs on screen — all
   * eighteen for a season top 100, fewer for a position chip.
   */
  const unpictured = useMemo(() => unpicturedTeamIds(rows), [rows])
  const portraits = usePlayerPortraits(leagueId, unpictured)
  const data = useMemo(() => withPortraits(rows, portraits), [rows, portraits])

  if (source === 'live') {
    return {
      data,
      isPending: live.isPending,
      isError: live.isError,
      error: live.error,
      isMissing: false,
      source,
      refetch: () => {
        void live.refetch()
      },
    }
  }

  return {
    data,
    isPending: pointcast.isPending,
    isError: pointcast.isError,
    error: pointcast.error,
    isMissing: pointcast.data === null,
    source,
    refetch: () => {
      void pointcast.refetch()
    },
  }
}
