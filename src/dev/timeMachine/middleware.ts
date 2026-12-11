/**
 * **The one place every request passes through** while the time machine is
 * installed: a wrapper around the axios adapter of [`api`](../../api/client.ts).
 *
 * The adapter is the last step before the network and the first after it —
 * the request interceptors (auth) have already run, the response interceptors
 * (re-authentication, {@link ApiError}) have not. So a wrapper here sees every
 * request before it leaves and every response before any hook does, and a
 * hook cannot forget to apply it.
 *
 * While the machine is **off** the wrapper hands the config straight to the
 * real adapter and touches nothing. While it is **on**:
 *
 *  - **Writes are refused** — every non-GET except the login re-authentication
 *    uses — with an {@link ApiError} that says why. A bid placed on a replayed
 *    Saturday must not reach the real account.
 *  - **GETs are answered raw-first.** {@link fetchRaw} is the single seam
 *    between this module and Kickbase: it reads the untransformed payload, from
 *    the raw cache when it may. A recorder for live matchdays would hook in
 *    there and nowhere else.
 *  - **The payload is rewound** by the first {@link Rewinder} whose pattern
 *    matches, against a fresh copy, so the cached raw payload stays raw.
 */

import axios, {
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'

import { ApiError } from '@/api/errors'
import type { MatchdaysResponse } from '@/api/types'
import { Limiter } from '@/lib/limiter'

import type {
  AnyRewinder,
  QueryParams,
  RewindContext,
  RewindRequest,
} from './registry'

/**
 * The writes that go through regardless: logging in. Re-authentication after
 * an expired token is the same call ([`AuthProvider`](../../auth/AuthProvider.tsx)
 * logs in again with the stored credentials), so without it a replay would
 * end the session the first time the token lapsed.
 */
const ALLOWED_WRITES = [/^\/v4\/user\/login$/]

/**
 * GETs that are never answered from the raw cache: they *do* something.
 * Collecting the daily bonus is a GET, and a cached answer would claim a
 * collection that never happened.
 */
const NEVER_CACHED = [/^\/v4\/bonus\/collect$/]

const MATCHDAYS_PATH =
  /^\/v4\/competitions\/(?<competitionId>[^/]+)\/matchdays$/

/** Bundesliga. The competition to fall back on before the app named one. */
const DEFAULT_COMPETITION_ID = '1'

/**
 * Reads made **by the rewinders**, at most this many at once. A league's
 * matchday totals fan out to eleven player centres per manager; without a cap
 * the first load of the ranking would fire a hundred requests at once.
 */
const RAW_READ_CONCURRENCY = 6

export const REFUSAL_MESSAGE =
  'Die App spielt gerade einen vergangenen Zeitpunkt nach (Zeitmaschine) — Änderungen werden nicht an Kickbase geschickt.'

export interface MiddlewareOptions {
  rewinders: readonly AnyRewinder[]
  /** Is the machine on? Checked per request. */
  isOn(): boolean
  /** May a raw GET be kept for the session? Checked per response. */
  mayCache(): boolean
  /** The instant to rewind to — read once per transform. */
  instant(): number
  /** Told about every raw fixture list read, for the cache rule and badge. */
  onFixtures?(competitionId: string, data: MatchdaysResponse): void
}

export interface Middleware {
  /** Forget every cached payload — the panel's reset, and tests. */
  clear(): void
  /** How many payloads the cache holds, and how many came from the network. */
  stats(): { cached: number; fetched: number; served: number }
  /** Put the original adapter back. */
  uninstall(): void
}

interface RawEntry {
  data: unknown
  status: number
  statusText: string
  headers: AxiosResponse['headers']
}

interface Described {
  method: string
  path: string
  query: QueryParams
  key: string
}

export function installMiddleware(
  api: AxiosInstance,
  options: MiddlewareOptions,
): Middleware {
  const original = api.defaults.adapter
  const base: AxiosAdapter = axios.getAdapter(original)
  const cache = new Map<string, RawEntry>()
  const inflight = new Map<string, Promise<RawEntry>>()
  const limiter = new Limiter(RAW_READ_CONCURRENCY)
  let lastCompetitionId = DEFAULT_COMPETITION_ID
  let fetched = 0
  let served = 0

  /** The raw payload for a GET: cache, a request in flight, or the network. */
  const fetchRaw = (
    config: InternalAxiosRequestConfig,
    request: Described,
  ): Promise<RawEntry> => {
    const cached = cache.get(request.key)
    if (cached !== undefined) {
      served += 1
      return Promise.resolve(cached)
    }
    const pending = inflight.get(request.key)
    if (pending !== undefined) return pending

    const promise = base(config)
      .then((response): RawEntry => {
        fetched += 1
        const entry: RawEntry = {
          data: parseBody(response.data),
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        }
        const competition = MATCHDAYS_PATH.exec(request.path)?.groups
        if (competition?.competitionId !== undefined && isObject(entry.data)) {
          lastCompetitionId = competition.competitionId
          options.onFixtures?.(
            competition.competitionId,
            entry.data as unknown as MatchdaysResponse,
          )
        }
        if (
          options.mayCache() &&
          !NEVER_CACHED.some((pattern) => pattern.test(request.path))
        ) {
          cache.set(request.key, entry)
        }
        return entry
      })
      .finally(() => {
        inflight.delete(request.key)
      })
    inflight.set(request.key, promise)
    return promise
  }

  const context = (): RewindContext => {
    const read = <T>(
      path: string,
      params?: Record<string, string | number>,
    ): Promise<T> =>
      limiter.run(() =>
        api
          .get<T>(path, { params, meta: { raw: true } })
          .then((response) => response.data),
      )
    return {
      instant: options.instant(),
      read,
      fixtures: (competitionId = lastCompetitionId) =>
        read<MatchdaysResponse>(`/v4/competitions/${competitionId}/matchdays`),
    }
  }

  const adapter: AxiosAdapter = async (config) => {
    if (!options.isOn()) return base(config)

    const request = describe(config)

    if (request.method !== 'get') {
      if (ALLOWED_WRITES.some((pattern) => pattern.test(request.path))) {
        return base(config)
      }
      console.warn(
        `[time machine] refused ${request.method.toUpperCase()} ${request.path}`,
      )
      throw new ApiError(REFUSAL_MESSAGE, { code: 'time_machine' })
    }

    const entry = await fetchRaw(config, request)
    if (config.meta?.raw === true) return respond(config, entry, entry.data)

    const rewinder = options.rewinders.find((candidate) =>
      candidate.pattern.test(request.path),
    )
    if (rewinder === undefined || !isObject(entry.data)) {
      return respond(config, entry, structuredClone(entry.data))
    }

    const rewindRequest: RewindRequest = {
      path: request.path,
      route: rewinder.pattern.exec(request.path)?.groups ?? {},
      query: request.query,
    }
    try {
      const data = await rewinder.rewind(
        structuredClone(entry.data) as never,
        context(),
        rewindRequest,
      )
      return respond(config, entry, data)
    } catch (error) {
      if (error instanceof ApiError) throw error
      console.error(`[time machine] ${rewinder.name} failed`, error)
      // Never fall back to the raw payload: that would show the future.
      throw new ApiError(
        `Zeitmaschine: ${rewinder.name} ließ sich nicht zurückspulen.`,
        { code: 'time_machine' },
      )
    }
  }

  api.defaults.adapter = adapter

  return {
    clear() {
      cache.clear()
    },
    stats() {
      return { cached: cache.size, fetched, served }
    },
    uninstall() {
      api.defaults.adapter = original
    },
  }
}

function respond(
  config: InternalAxiosRequestConfig,
  entry: RawEntry,
  data: unknown,
): AxiosResponse {
  return {
    data,
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
    config,
    request: undefined,
  }
}

/**
 * The adapter hands back the body as text — axios parses JSON *after* the
 * adapter, in `transformResponse`, which leaves an object alone. So the
 * wrapper parses, and returns an object either way.
 */
function parseBody(data: unknown): unknown {
  if (typeof data !== 'string' || data === '') return data
  try {
    return JSON.parse(data) as unknown
  } catch {
    return data
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Method, path and query of a request, and the key the raw cache files it
 * under. The path is the config's own, relative to the base URL; the query
 * merges what is in the URL with axios `params`, sorted, so the same request
 * spelled two ways is one cache entry.
 */
export function describe(config: {
  method?: string
  url?: string
  params?: unknown
}): Described {
  const method = (config.method ?? 'get').toLowerCase()
  const url = new URL(config.url ?? '', 'http://relative.invalid')
  const query: Record<string, string> = {}
  url.searchParams.forEach((value, key) => {
    query[key] = value
  })
  if (isObject(config.params)) {
    for (const [key, value] of Object.entries(config.params)) {
      if (value === undefined || value === null) continue
      query[key] = String(value as string | number | boolean)
    }
  }
  const sorted = Object.keys(query)
    .sort()
    .map((key) => `${key}=${query[key] ?? ''}`)
    .join('&')
  return {
    method,
    path: url.pathname,
    query,
    key: `${method} ${url.pathname}${sorted === '' ? '' : `?${sorted}`}`,
  }
}
