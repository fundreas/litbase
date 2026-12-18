import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import {
  toPosition,
  type PointcastMatchday,
  type PositionKey,
  type PointcastPrediction,
  type PointcastStatus,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import { env } from '@/lib/env'

/**
 * The only competition the pointcast run publishes for: Bundesliga.
 *
 * Checked here rather than left to a 404, for the same reason
 * [the forecast](./usePlayerForecast.ts) checks it: a 2. Bundesliga or La Liga
 * league would otherwise pull a 160 kB file of players it does not own, once
 * per screen, and hit on none of them.
 */
const POINTCAST_COMPETITION_ID = '1'

/**
 * **Does the pointcast publish for this competition?** Exported for the screens
 * that have to decide whether to *offer* something built on it — the market's
 * Lab tab — rather than only whether to fetch.
 */
export function isPointcastCompetition(
  competitionId: string | undefined,
): boolean {
  return competitionId === POINTCAST_COMPETITION_ID
}

/**
 * How long an **unfrozen** file is trusted before it is worth asking again.
 *
 * The run goes four times a day and Pages puts a ten-minute cache in front of
 * it, so an hour misses at most one run by a little — and is short enough
 * that a session left open picks the next run's figures up by itself. A
 * frozen matchday file is never asked for twice; see {@link usePointcast}.
 */
const POINTCAST_STALE_MS = 60 * 60_000

/**
 * One entry of `v1/matchday/{md}.json`, as the file writes it.
 *
 * Twenty-three fields, all of them non-null across the 474 rows probed on
 * 2026-12-04 — see
 * [pointcast](../../../docs/pointcast.md#the-matchday-file-carries-far-more-than-the-app-reads).
 * The `…Raw` twins and `pointsGivenPlay` are deliberately not read: the capped
 * figures are the ones every screen wants, and a second copy of a number
 * nobody renders is a field to get wrong later.
 */
interface PointcastWirePlayer {
  playerId?: unknown
  xP?: unknown
  p20?: unknown
  p50?: unknown
  p80?: unknown
  pStart?: unknown
  pPlay?: unknown
  status?: unknown
  name?: unknown
  teamId?: unknown
  opponentTeamId?: unknown
  isHome?: unknown
  position?: unknown
  marketValue?: unknown
  kickoff?: unknown
}

/** The five words the file's `status` takes. Anything else is dropped. */
const STATUS_WORDS = new Set<string>([
  'fit',
  'questionable',
  'injured',
  'suspended',
  'absent',
])

/** `"MID"` → `'mid'`, via the app's own position codes. */
const POSITION_CODES: Record<string, number> = {
  GK: 1,
  DEF: 2,
  MID: 3,
  FWD: 4,
}

/** The file itself. */
interface PointcastWireMatchday {
  matchday?: unknown
  generatedAt?: unknown
  /** Final since the matchday's first kick-off; never rewritten after. */
  frozen?: unknown
  /** That kick-off, ISO 8601 UTC, or `null`. */
  firstKickoff?: unknown
  /** Recreated after the fact rather than served before kick-off. */
  backfilled?: unknown
  players?: unknown
}

/**
 * Where the files live. `env.pointcastBaseUrl`, so a fork or a local `output/`
 * on another port can be pointed at with `VITE_POINTCAST_BASE_URL` and nothing
 * else.
 */
function pointcastUrl(matchday: number): string {
  return `${env.pointcastBaseUrl}/v1/matchday/${String(matchday)}.json`
}

/** A finite number, or `undefined` for anything else the file might hold. */
function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * One wire entry as a {@link PointcastPrediction}, or `undefined` if it is not
 * one.
 *
 * Only `playerId` and `xP` are load-bearing: the rest of the figures describe
 * the prediction rather than being it, and a file that ever drops one of them
 * should cost the reader the detail line in the sheet, not the default on his
 * row. They fall back to `xP`, which is the one thing every consumer needs to
 * be a number.
 */
function toPrediction(
  entry: PointcastWirePlayer,
): PointcastPrediction | undefined {
  const playerId = entry.playerId
  const expected = finite(entry.xP)
  if (typeof playerId !== 'string' || playerId === '') return undefined
  if (expected === undefined) return undefined

  const round = (value: unknown): number =>
    Math.round(finite(value) ?? expected)
  const chance = (value: unknown): number => {
    const raw = finite(value)
    // Clamped rather than trusted: these are printed as percentages, and the
    // model has no business producing 1.02 — but a file is a file.
    return raw === undefined ? 0 : Math.min(1, Math.max(0, raw))
  }

  const text = (value: unknown): string | undefined =>
    typeof value === 'string' && value !== '' ? value : undefined
  const positionCode =
    typeof entry.position === 'string'
      ? POSITION_CODES[entry.position]
      : undefined

  return {
    playerId,
    expected: Math.round(expected),
    low: round(entry.p20),
    median: round(entry.p50),
    high: round(entry.p80),
    startChance: chance(entry.pStart),
    playChance: chance(entry.pPlay),
    ...(typeof entry.status === 'string' && STATUS_WORDS.has(entry.status)
      ? { status: entry.status as PointcastStatus }
      : {}),
    ...(text(entry.name) === undefined ? {} : { name: entry.name as string }),
    ...(text(entry.teamId) === undefined
      ? {}
      : { teamId: entry.teamId as string }),
    ...(text(entry.opponentTeamId) === undefined
      ? {}
      : { opponentTeamId: entry.opponentTeamId as string }),
    ...(typeof entry.isHome === 'boolean' ? { isHome: entry.isHome } : {}),
    ...(positionCode === undefined
      ? {}
      : { position: toPosition(positionCode) }),
    ...(finite(entry.marketValue) === undefined
      ? {}
      : { marketValue: finite(entry.marketValue) }),
    ...(text(entry.kickoff) === undefined
      ? {}
      : { kickoff: entry.kickoff as string }),
  }
}

/**
 * **Every player's expected points for one matchday, predicted.**
 *
 * Not Kickbase: [litbase-pointcast](https://github.com/fundreas/litbase-pointcast)
 * trains a two-stage LightGBM model on the competition's own points, minutes
 * and market-value history — `P(plays)`, `P(starts)`, points given an
 * appearance, then quantiles — and publishes one static JSON file per matchday
 * on GitHub Pages. No token, no league; CORS is open to anyone, and the axios
 * instance is deliberately not used, because every interceptor on it (bearer
 * token, 401 re-auth, Kickbase error mapping) is wrong for a foreign static
 * host. Same shape of dependency, and same handling, as
 * [`usePlayerForecast`](./usePlayerForecast.ts).
 *
 * ```json
 * { "matchday": 3, "players": [{ "playerId": "1685", "xP": 230.9, … }] }
 * ```
 *
 * **The whole competition in one request, on purpose.** That is how the file
 * is published, and every screen that wants a prediction wants a squad's worth
 * at once — twenty rows would otherwise be twenty requests. One cache entry
 * per matchday serves the Kader, a rival's Kader, a club's roster and the
 * sheet on top of any of them.
 *
 * **A missing file resolves to `null`, not an error.** Asking for a matchday
 * the run has not reached — or, until the frozen archive is deployed, for one
 * it has moved past — is a plain 404, and the reader loses a default he never
 * typed. Nothing here surfaces an error: the expected-points feature is an
 * extra on screens that are complete without it.
 *
 * **A frozen file is fetched once a session.** The run freezes each
 * matchday's forecast at its first kick-off and never rewrites it, so once a
 * file says `frozen` it is stale never and collected never; an unfrozen one
 * keeps the hour of {@link POINTCAST_STALE_MS}.
 */
export function usePointcast(
  competitionId: string | undefined,
  matchday: number | undefined,
): UseQueryResult<PointcastMatchday | null> {
  const isCovered = isPointcastCompetition(competitionId)

  return useQuery({
    queryKey: qk.pointcast(competitionId ?? 'none', matchday ?? 0),
    enabled: isCovered && matchday !== undefined,
    staleTime: (query: { state: { data?: PointcastMatchday | null } }) =>
      query.state.data?.frozen === true ? Infinity : POINTCAST_STALE_MS,
    // Kept for the session: a frozen file would otherwise be fetched again
    // the next time a screen asks after five minutes without one.
    gcTime: Infinity,
    // A file that is not there is not there; three retries only delay the
    // empty answer.
    retry: false,
    queryFn: async () => {
      const day = matchday as number
      const response = await fetch(pointcastUrl(day))

      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`Prognose: HTTP ${String(response.status)}`)
      }
      // The two shapes of "missing" a static host produces: a 404, and a 200
      // of `<!doctype html>` from a dev server or SPA fallback that rewrote
      // the unknown path. Same guard as `usePlayerForecast`.
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return null
      }

      const file = (await response.json()) as PointcastWireMatchday
      if (file === null || typeof file !== 'object') return null
      if (!Array.isArray(file.players)) return null

      const byPlayerId = new Map<string, PointcastPrediction>()
      for (const entry of file.players as PointcastWirePlayer[]) {
        const prediction = toPrediction(entry ?? {})
        if (prediction !== undefined) {
          byPlayerId.set(prediction.playerId, prediction)
        }
      }
      if (byPlayerId.size === 0) return null

      return {
        // The file's own number, falling back to the one asked for: what the
        // sheet prints has to be what the file is about, not what the caller
        // hoped it was.
        matchday: finite(file.matchday) ?? day,
        ...(typeof file.generatedAt === 'string'
          ? { generatedAt: file.generatedAt }
          : {}),
        // Absent on a file from before the run published them, which reads
        // as what such a file was: the live forecast, served at the time.
        frozen: file.frozen === true,
        ...(typeof file.firstKickoff === 'string' && file.firstKickoff !== ''
          ? { firstKickoff: file.firstKickoff }
          : {}),
        backfilled: file.backfilled === true,
        byPlayerId,
      } satisfies PointcastMatchday
    },
  })
}

/**
 * **Every predicted player's position**, from `v1/players/index.json` — the
 * coming matchday's compact list, about 475 Bundesliga players with
 * `position` as `GK`/`DEF`/`MID`/`FWD`.
 *
 * For the screens that look back: a past matchday's `teamcenter` carries no
 * `pos`, and the pointcast's ranking files list only the top 100 per position,
 * so a player who did not score had no position at all. Today's position is
 * not necessarily that matchday's, but a player changing line in-season is
 * rare enough that it is a far better guess than none. A competition the
 * pointcast does not publish, or a missing file, resolves to an empty map.
 */
export function pointcastPositionsQueryOptions(
  competitionId: string | undefined,
  enabled = true,
) {
  return {
    queryKey: qk.pointcastPositions(competitionId ?? 'none'),
    enabled: enabled && isPointcastCompetition(competitionId),
    staleTime: POINTCAST_STALE_MS,
    retry: false,
    queryFn: async (): Promise<Map<string, PositionKey>> => {
      const positions = new Map<string, PositionKey>()
      const response = await fetch(
        `${env.pointcastBaseUrl}/v1/players/index.json`,
      )
      if (response.status === 404) return positions
      if (!response.ok) {
        throw new Error(`Spielerindex: HTTP ${String(response.status)}`)
      }
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return positions
      }
      const file = (await response.json()) as { players?: unknown }
      if (!Array.isArray(file?.players)) return positions
      for (const entry of file.players as Array<{
        playerId?: unknown
        position?: unknown
      }>) {
        const code =
          typeof entry?.position === 'string'
            ? POSITION_CODES[entry.position]
            : undefined
        const id =
          typeof entry?.playerId === 'string' ||
          typeof entry?.playerId === 'number'
            ? String(entry.playerId)
            : undefined
        if (code === undefined || id === undefined) continue
        positions.set(id, toPosition(code))
      }
      return positions
    },
  }
}
