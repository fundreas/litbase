/**
 * **`npm run dev:live` and `VITE_SIMULATE_MATCHDAY` / `VITE_SIMULATE_MINUTE`
 * as shorthand for an instant.**
 *
 * They name a matchday and a minute rather than a time, and the time they
 * mean — that matchday's first kick-off plus the minute — lives in the fixture
 * list. So they are resolved once, by the [fixture-list
 * rewinder](./transforms/matchdays.ts), when it first sees the payload; from
 * then on the clock is simply in the past and the one rule applies.
 *
 * A clock pinned by `VITE_NOW` (or the panel) outranks the shorthand: an
 * explicit instant is the more specific instruction.
 */

import type { MatchdaysResponse } from '@/api/types'
import { isClockPinned, nowMs, shiftClockTo } from '@/lib/clock'
import { env } from '@/lib/env'

import { firstKickoff } from './fixtures'

/** How far into the matchday the shorthand starts, when nothing says. */
const DEFAULT_MINUTE = 60

const MINUTE_MS = 60_000

/** What the shorthand resolved to, for the badge. */
export interface ShorthandResolution {
  day: number
  minute: number
}

let resolution: ShorthandResolution | null = null

/** Does the env ask for the shorthand at all? */
export function isShorthandConfigured(): boolean {
  const profile = env.devProfile
  if (profile === undefined) return false
  return profile.isLiveProfile || present(profile.matchday)
}

/**
 * Configured, and still waiting for the fixture list. The machine counts as
 * on meanwhile, so no write slips through in the first second.
 */
export function isShorthandPending(): boolean {
  return isShorthandConfigured() && resolution === null && !isClockPinned()
}

export function shorthandResolution(): ShorthandResolution | null {
  return resolution
}

/**
 * Resolve the shorthand against the raw fixture list, once. Returns the new
 * instant when it moved the clock, `undefined` otherwise.
 */
export function resolveShorthand(data: MatchdaysResponse): number | undefined {
  if (!isShorthandPending()) return undefined
  const profile = env.devProfile
  if (profile === undefined) return undefined

  // Default: the matchday most recently played. It is the one with a full set
  // of real points, which is the whole reason to replay a past matchday, and
  // it needs no configuration to stay correct as the season moves on.
  const day = number(profile.matchday) ?? Math.max(1, data.day - 1)
  const minute = number(profile.minute) ?? DEFAULT_MINUTE
  const kickoff = firstKickoff(data, day)

  if (kickoff === undefined) {
    console.warn(
      `[time machine] matchday ${String(day)} has no kick-off in the fixture list — running in real time.`,
    )
    resolution = { day, minute: 0 }
    return undefined
  }

  shiftClockTo(kickoff + minute * MINUTE_MS)
  resolution = { day, minute }
  console.info(
    `[time machine] matchday ${String(day)}, minute ${String(minute)} — the clock reads ${new Date(nowMs()).toISOString()}.`,
  )
  return nowMs()
}

function present(value: string | undefined): boolean {
  return value !== undefined && value.trim() !== ''
}

function number(value: string | undefined): number | undefined {
  if (!present(value)) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
