/**
 * The shape of one **rewinder**: an endpoint the time machine knows how to
 * take back to an earlier instant.
 *
 * One file per endpoint under [`transforms/`](./transforms), each exporting
 * one {@link Rewinder}; [`transforms/index.ts`](./transforms/index.ts) lists
 * them. The [middleware](./middleware.ts) finds the first whose pattern
 * matches a GET's path and hands it the raw payload.
 */

import type { MatchdaysResponse } from '@/api/types'

/** Query parameters, as strings — the URL's own merged with axios `params`. */
export type QueryParams = Readonly<Record<string, string>>

/** What a rewinder gets besides the payload. */
export interface RewindContext {
  /** The instant to rewind to, epoch ms. Fixed for one transform. */
  instant: number
  /**
   * Read another **raw** payload through the same cache and the same auth as
   * the app's own requests — a total may need the events of eleven players.
   * Concurrent reads of the same resource share one request.
   */
  read<T>(path: string, params?: Record<string, string | number>): Promise<T>
  /**
   * The competition's raw fixture list. `competitionId` defaults to the one
   * the app last asked for, else the Bundesliga (`1`).
   */
  fixtures(competitionId?: string): Promise<MatchdaysResponse>
}

/** The request a payload answered. */
export interface RewindRequest {
  path: string
  /** The pattern's named groups — `leagueId`, `playerId`, … */
  route: Readonly<Record<string, string>>
  query: QueryParams
}

export interface Rewinder<T = never> {
  /** For logs and the panel. */
  name: string
  /** Matched against the path without its query, e.g. `/v4/matches/1/details`. */
  pattern: RegExp
  /**
   * The payload as it stood at `ctx.instant`. Must not mutate `raw`: the raw
   * cache hands the same object to the next transform.
   */
  rewind(raw: T, ctx: RewindContext, request: RewindRequest): T | Promise<T>
}

/** A rewinder with its payload type erased, for the list. */
export type AnyRewinder = Rewinder<never>

/** Helper that keeps `T` checked inside the file and erases it outside. */
export function defineRewinder<T>(rewinder: Rewinder<T>): AnyRewinder {
  return rewinder as unknown as AnyRewinder
}
