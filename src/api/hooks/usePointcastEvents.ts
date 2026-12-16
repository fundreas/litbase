import { POINTCAST_COMPETITION_ID } from '@/api/hooks/usePlayerRanking'
import { qk } from '@/api/queryKeys'
import { env } from '@/lib/env'

/**
 * **Everybody's scoring actions of one finished matchday, in one file** —
 * pointcast's `/v1/events/matchday/{md}.json`, documented in
 * [pointcast.md](../../../docs/pointcast.md#match-events).
 *
 * Kickbase only serves a player's breakdown one player and one matchday at a
 * time (`playercenter`), and its Cloudflare limit is 1,200 requests a minute
 * ([the rate limit](../../../docs/api/README.md)). The breakdown is the same
 * for every league, so the nightly pointcast run fetches it once and publishes
 * the counts; the [Saison-Wrapped](./useSeasonWrapped.ts) reads one file per
 * matchday instead of one request per fielded player per matchday.
 *
 * The file has **already** dropped reversal pairs and zero-point entries, so
 * a count here is what
 * [`toPlayerMatchBreakdown`](./usePlayerMatchEvents.ts) would have counted.
 */

/** One player on one matchday. Only players who were on the pitch are listed. */
export interface PointcastPlayerEvents {
  teamId: string
  points: number
  /** From event minutes: up to a few short of Kickbase's own figure. */
  minutes: number
  started: boolean
  cameOn: boolean
  /** The minute he went off; `undefined` if he saw the final whistle. */
  leftAt?: number
  /** Event type id (`eti`, the big scale) → how often it was credited. */
  counts: Map<number, number>
}

export interface PointcastMatchdayEvents {
  day: number
  /** Kickbase's correction window has closed: the file never changes again. */
  isFinal: boolean
  players: Map<string, PointcastPlayerEvents>
}

interface WirePlayer {
  teamId?: unknown
  points?: unknown
  minutes?: unknown
  started?: unknown
  cameOn?: unknown
  leftAt?: unknown
  events?: unknown
}

interface WireEvents {
  matchday?: unknown
  final?: unknown
  eventFields?: unknown
  players?: unknown
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * The file, mapped — or `null` for anything that is not one. Exported for the
 * test.
 *
 * `events` is `{ "<eti>": [count, points] }`, and the file promises only that
 * fields are **added**: the position of `count` is read off `eventFields`
 * rather than assumed to be the first of two.
 */
export function toMatchdayEvents(
  file: unknown,
  day: number,
): PointcastMatchdayEvents | null {
  if (typeof file !== 'object' || file === null) return null
  const wire = file as WireEvents
  if (typeof wire.players !== 'object' || wire.players === null) return null

  const fields = Array.isArray(wire.eventFields) ? wire.eventFields : ['count']
  const countAt = fields.indexOf('count')
  if (countAt < 0) return null

  const players = new Map<string, PointcastPlayerEvents>()
  for (const [id, raw] of Object.entries(
    wire.players as Record<string, WirePlayer | null>,
  )) {
    if (typeof raw !== 'object' || raw === null) continue
    const counts = new Map<number, number>()
    for (const [eti, tuple] of Object.entries(
      (raw.events ?? {}) as Record<string, unknown>,
    )) {
      const typeId = Number(eti)
      const count = Array.isArray(tuple) ? finite(tuple[countAt]) : undefined
      if (!Number.isFinite(typeId) || count === undefined) continue
      counts.set(typeId, count)
    }
    const leftAt = finite(raw.leftAt)
    players.set(id, {
      teamId: raw.teamId === undefined ? '' : String(raw.teamId),
      points: finite(raw.points) ?? 0,
      minutes: finite(raw.minutes) ?? 0,
      started: raw.started === true,
      cameOn: raw.cameOn === true,
      counts,
      ...(leftAt === undefined ? {} : { leftAt }),
    })
  }
  if (players.size === 0) return null

  return {
    day: finite(wire.matchday) ?? day,
    isFinal: wire.final === true,
    players,
  }
}

/**
 * A file still inside the correction window is rebuilt nightly; a final one
 * never changes.
 */
const OPEN_STALE_MS = 60 * 60_000

/**
 * One matchday's events file, or `null` when pointcast has none — the
 * matchday is not finished, tonight's run has not happened yet, or the
 * competition is not the Bundesliga. `null` is the caller's cue to fall back
 * to `playercenter`.
 *
 * The 404 and the content-type check are
 * [the ranking files'](./usePlayerRanking.ts), for the same reasons.
 */
export function pointcastEventsQueryOptions(
  competitionId: string | undefined,
  day: number,
) {
  return {
    queryKey: qk.pointcastEvents(competitionId ?? 'none', day),
    enabled: competitionId !== undefined,
    gcTime: 60 * 60_000,
    staleTime: (query: {
      state: { data?: PointcastMatchdayEvents | null }
    }): number =>
      query.state.data?.isFinal === true ? Infinity : OPEN_STALE_MS,
    retry: false,
    queryFn: async (): Promise<PointcastMatchdayEvents | null> => {
      if (competitionId !== POINTCAST_COMPETITION_ID) return null
      const response = await fetch(
        `${env.pointcastBaseUrl}/v1/events/matchday/${String(day)}.json`,
      )
      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`Spielereignisse: HTTP ${String(response.status)}`)
      }
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return null
      }
      return toMatchdayEvents(await response.json(), day)
    },
  }
}
