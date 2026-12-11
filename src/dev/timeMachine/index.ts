/**
 * # The time machine — replay any past moment of the season (dev only)
 *
 * Makes a dev build behave as if it were a given instant in the past: matches
 * that were running then are running, events after it do not exist yet, and
 * every total agrees with the events that are left.
 *
 *     VITE_NOW=2026-12-05T16:30:00+01:00 VITE_CLOCK_SPEED=10 npm run dev
 *
 * ## On and off
 *
 * **One rule: it is on while the [clock](../../lib/clock.ts) sits before the
 * real present.** `VITE_NOW` in the past is enough; the matchday follows from
 * the instant. `npm run dev:live` and `VITE_SIMULATE_MATCHDAY` /
 * `VITE_SIMULATE_MINUTE` are [shorthand](./shorthand.ts) for an instant and
 * count as on until they are resolved. A clock in the future only moves the
 * clock. Plain `npm run dev` sets none of the variables, and then nothing is
 * installed at all.
 *
 * ## How
 *
 * [`main.tsx`](../../main.tsx) awaits {@link installTimeMachine} before the
 * first render, behind `import.meta.env.DEV`, so no request can leave before
 * the [middleware](./middleware.ts) is in place and a production build does
 * not contain this directory. The middleware wraps the axios adapter: it
 * refuses writes, answers GETs from a raw cache, and hands each payload to the
 * [rewinder](./registry.ts) for its endpoint — the list is in
 * [`transforms/`](./transforms/index.ts), next to the endpoints that are
 * deliberately left alone ({@link NOT_REWOUND}).
 *
 * A jump of the clock invalidates every query, so each payload is re-read
 * (from the cache) and rewound for the new instant.
 */

import { api } from '@/api/client'
import { setLivePollDivisor } from '@/api/polling'
import { latestQueryClient } from '@/api/queryClient'
import type { MatchdaysResponse } from '@/api/types'
import { clockSnapshot, isClockRewound, nowMs, subscribe } from '@/lib/clock'
import { env } from '@/lib/env'

import { isAnyMatchReallyLive, matchdayAt } from './fixtures'
import { installMiddleware, type Middleware } from './middleware'
import { restorePanelState } from './panelState'
import { isShorthandConfigured, isShorthandPending } from './shorthand'
import { REWINDERS } from './transforms'

export { NOT_REWOUND } from './transforms'

let middleware: Middleware | null = null
let fixtures: MatchdaysResponse | undefined

/** Is the machine rewinding right now? */
export function isTimeMachineOn(): boolean {
  return middleware !== null && (isClockRewound() || isShorthandPending())
}

/** Was it installed at all (some time-machine variable is set)? */
export function isTimeMachineInstalled(): boolean {
  return middleware !== null
}

/**
 * May raw GETs be kept for the session? Only while the machine is on and no
 * match is **really** being played — a matchday in progress changes under
 * the app's feet, and its payloads must keep coming from Kickbase.
 */
export function isRawCacheOn(): boolean {
  return (
    isTimeMachineOn() &&
    fixtures !== undefined &&
    !isAnyMatchReallyLive(fixtures, Date.now())
  )
}

/** The real fixture list as last read, for the badge and the panel. */
export function rawFixtures(): MatchdaysResponse | undefined {
  return fixtures
}

/** The matchday the clock stands in, once the fixture list is known. */
export function replayedMatchday(): number | undefined {
  return fixtures === undefined ? undefined : matchdayAt(fixtures, nowMs())
}

export function middlewareStats() {
  return middleware?.stats()
}

/** Drop every cached raw payload. */
export function clearRawCache(): void {
  middleware?.clear()
}

/** Does the env ask for the time machine at all? */
function isConfigured(): boolean {
  const profile = env.devProfile
  if (profile === undefined) return false
  return (
    isShorthandConfigured() ||
    [profile.now, profile.clockSpeed, profile.clockPaused].some(
      (value) => value !== undefined && value.trim() !== '',
    )
  )
}

/**
 * Install the machine if the env asks for it. Awaited before the first render.
 * Idempotent, so a hot reload of `main.tsx` does not wrap the adapter twice.
 */
export function installTimeMachine(): Promise<void> {
  if (middleware !== null || !isConfigured()) return Promise.resolve()

  restorePanelState()

  middleware = installMiddleware(api, {
    rewinders: REWINDERS,
    isOn: isTimeMachineOn,
    mayCache: isRawCacheOn,
    instant: nowMs,
    onFixtures(_competitionId, data) {
      fixtures = data
    },
  })

  // A jump makes every payload stale; a change of speed changes the poll
  // rate, which only a re-render picks up — invalidating does both, and with
  // the raw cache on it costs no traffic.
  subscribe(() => {
    void latestQueryClient()?.invalidateQueries()
  })

  setLivePollDivisor(() => (isRawCacheOn() ? clockSnapshot().speed : 1))

  console.info(
    `[time machine] installed — the clock reads ${new Date(nowMs()).toISOString()}, ${
      isTimeMachineOn()
        ? 'rewinding'
        : 'not rewinding (clock is not in the past)'
    }.`,
  )
  return Promise.resolve()
}
