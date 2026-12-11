/**
 * The app's notion of *now*.
 *
 * Everything that decides whether a match has kicked off, whether a matchday
 * is running, or whether a player can still score reads the clock through
 * {@link nowMs} — never `Date.now()` directly. That single seam is what lets
 * the [time machine](../dev/timeMachine/index.ts) put the app inside a moment
 * of the season that is not the present, which is otherwise only testable for
 * a few hours a week.
 *
 * ## An anchor, a speed and a pause
 *
 * The clock is an **anchor pair** — a simulated instant and the real instant
 * it was taken at — plus a speed and a paused flag. Now is the simulated
 * anchor plus the real time elapsed since, times the speed; frozen at the
 * anchor while paused. Every change of speed or pause re-anchors at the
 * current reading first, so the clock never jumps when only its rate changes.
 *
 * A **jump** ({@link setClock}) moves the anchor and tells every
 * {@link subscribe}r. The time machine is one of them: it invalidates every
 * query, so each payload is re-read and rewound for the new instant.
 *
 * ## Football time only
 *
 * Session expiry, token refresh and anything else in [`auth`](../auth)
 * deliberately keep using `Date.now()`, as does the daily-bonus timer in
 * [`useDailyBonus`](../api/hooks/useDailyBonus.ts): a clock moved a week back
 * would make a perfectly good token look expired, and one moved forward would
 * fire the refresh timer immediately. The two notions of time are genuinely
 * different here, and conflating them wastes an afternoon.
 *
 * ## Production
 *
 * In a build {@link env.devProfile} is `undefined`, so the clock is created
 * disabled: every setter is a no-op and {@link nowMs} is `Date.now()`.
 */

import { env } from '@/lib/env'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/** `+36h`, `-90m`, `2d` — a signed offset from the real clock. */
const OFFSET_PATTERN = /^([+-]?)(\d+(?:\.\d+)?)(m|h|d)$/

const UNIT_MS: Record<string, number> = {
  m: MINUTE_MS,
  h: HOUR_MS,
  d: DAY_MS,
}

/**
 * How far behind the real present the clock must sit before it counts as
 * **rewound** — see {@link isClockRewound}. A second, so that a clock started
 * at the present and immediately paused does not flicker the time machine on
 * and off on rounding.
 */
const REWOUND_TOLERANCE_MS = 1000

/** What a {@link subscribe}r is told. */
export type ClockChange =
  /** The simulated instant moved: payloads are stale. */
  | 'jump'
  /** Only speed or pause changed: the instant did not move. */
  | 'rate'

export type ClockListener = (change: ClockChange) => void

/** The clock's settings, as the time machine's panel shows them. */
export interface ClockSnapshot {
  now: number
  speed: number
  paused: boolean
}

export interface Clock {
  now(): number
  /** Jump to `instant`. */
  set(instant: number): void
  setSpeed(speed: number): void
  pause(): void
  resume(): void
  subscribe(listener: ClockListener): () => void
  snapshot(): ClockSnapshot
  /** True unless this clock is real time at speed 1, running. */
  isShifted(): boolean
}

export interface ClockOptions {
  /** Where real time comes from. `Date.now`; a counter in tests. */
  realNow?: () => number
  /** Where the clock starts, as an offset from the real present. */
  offsetMs?: number
  speed?: number
  paused?: boolean
  /**
   * `false` makes every setter a no-op and `now()` the real clock — what a
   * production build gets.
   */
  enabled?: boolean
}

/**
 * A clock, separate from the app's singleton so the arithmetic can be tested
 * against a fake real time.
 */
export function createClock({
  realNow = Date.now,
  offsetMs = 0,
  speed: initialSpeed = 1,
  paused: initiallyPaused = false,
  enabled = true,
}: ClockOptions = {}): Clock {
  let anchorReal = realNow()
  let anchorSim = anchorReal + (enabled ? offsetMs : 0)
  let speed = enabled ? sanitiseSpeed(initialSpeed) : 1
  let paused = enabled && initiallyPaused
  const listeners = new Set<ClockListener>()

  const now = (): number => {
    if (!enabled) return realNow()
    if (paused) return anchorSim
    return anchorSim + (realNow() - anchorReal) * speed
  }

  /** Re-anchor at the current reading, so a change of rate does not jump. */
  const reanchor = () => {
    anchorSim = now()
    anchorReal = realNow()
  }

  const notify = (change: ClockChange) => {
    for (const listener of listeners) listener(change)
  }

  return {
    now,
    set(instant) {
      if (!enabled || !Number.isFinite(instant)) return
      anchorSim = instant
      anchorReal = realNow()
      notify('jump')
    },
    setSpeed(next) {
      if (!enabled) return
      const sanitised = sanitiseSpeed(next)
      if (sanitised === speed) return
      reanchor()
      speed = sanitised
      notify('rate')
    },
    pause() {
      if (!enabled || paused) return
      reanchor()
      paused = true
      notify('rate')
    },
    resume() {
      if (!enabled || !paused) return
      // The anchor's simulated half is where the clock stopped; only the real
      // half moves, so it resumes from exactly there.
      anchorReal = realNow()
      paused = false
      notify('rate')
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    snapshot() {
      return { now: now(), speed, paused }
    },
    isShifted() {
      return enabled && (paused || speed !== 1 || anchorSim !== anchorReal)
    },
  }
}

function sanitiseSpeed(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1
}

/**
 * `VITE_NOW` as an offset from the real clock, or `undefined` when it is not
 * set (or is not readable).
 *
 * Accepts an absolute instant or a relative offset; anything unparseable is
 * ignored with a warning rather than throwing, because a typo in a dev
 * variable should not take the app down. The `undefined` matters beyond
 * "nothing to do": it is what tells {@link isClockPinned} apart from a
 * deliberate `VITE_NOW=+0h`.
 */
export function parseOffset(
  value: string | undefined,
  realNow: number = Date.now(),
): number | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const raw = value.trim()

  const relative = OFFSET_PATTERN.exec(raw)
  if (relative !== null) {
    const [, sign, amount, unit] = relative
    const unitMs = UNIT_MS[unit ?? '']
    if (unitMs !== undefined) {
      return Number(amount) * unitMs * (sign === '-' ? -1 : 1)
    }
  }

  const absolute = Date.parse(raw)
  if (!Number.isNaN(absolute)) return absolute - realNow

  console.warn(
    `[clock] VITE_NOW="${raw}" is neither an instant nor an offset like "+36h" — ignored.`,
  )
  return undefined
}

/** `VITE_CLOCK_SPEED` — a positive number, `1` when unset or unreadable. */
export function parseSpeed(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return 1
  const parsed = Number(value.trim().replace(/x$/i, ''))
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  console.warn(
    `[clock] VITE_CLOCK_SPEED="${value}" is not a positive number — running at 1×.`,
  )
  return 1
}

/** `VITE_CLOCK_PAUSED` — `true`/`1`/`yes` pause, anything else runs. */
export function parseFlag(value: string | undefined): boolean {
  return /^(true|1|yes|on)$/i.test((value ?? '').trim())
}

const profile = env.devProfile

/**
 * `VITE_NOW` as an offset. Module state rather than context, because
 * {@link nowMs} is called from pure functions in
 * [`models`](../api/models.ts) that have no business taking a React
 * dependency — and because there is exactly one clock.
 */
const configuredOffsetMs = parseOffset(profile?.now)

const clock = createClock({
  enabled: profile !== undefined,
  offsetMs: configuredOffsetMs ?? 0,
  speed: parseSpeed(profile?.clockSpeed),
  paused: parseFlag(profile?.clockPaused),
})

/** Set once anything other than the `dev:live` shorthand anchored the clock. */
let pinned = configuredOffsetMs !== undefined

/**
 * Now, as the app should understand it. Real time unless a dev profile has
 * moved it; it **keeps ticking** unless paused, at the configured speed, so a
 * replayed matchday progresses while you watch it.
 */
export function nowMs(): number {
  return clock.now()
}

/** Jump to `instant`. Dev only; a no-op in a build. Pins the clock. */
export function setClock(instant: number): void {
  if (profile === undefined) return
  pinned = true
  clock.set(instant)
}

/** Run the clock `speed` times faster than real time. Dev only. */
export function setSpeed(speed: number): void {
  clock.setSpeed(speed)
}

/** Freeze the clock where it stands. Dev only. */
export function pause(): void {
  clock.pause()
}

/** Let a paused clock run on from where it stopped. Dev only. */
export function resume(): void {
  clock.resume()
}

/** Hear about jumps (`'jump'`) and changes of rate (`'rate'`). */
export function subscribe(listener: ClockListener): () => void {
  return clock.subscribe(listener)
}

/** Speed, pause and the current reading, for the panel. */
export function clockSnapshot(): ClockSnapshot {
  return clock.snapshot()
}

/**
 * Put the clock at `timestamp` **unless something already pinned it**.
 *
 * Called once by the time machine for the `dev:live` shorthand, from the
 * moment it first sees the fixture list — the anchor it needs (a matchday's
 * first kick-off) lives in that payload, so the instant cannot be known from
 * the env alone. An explicit `VITE_NOW`, or a jump from the panel, is a more
 * specific instruction than "an hour into the matchday" and wins.
 */
export function shiftClockTo(timestamp: number): void {
  if (profile === undefined || pinned) return
  clock.set(timestamp)
}

/** True when the app is not living in real time. Drives the dev badge. */
export function isClockShifted(): boolean {
  return clock.isShifted()
}

/**
 * True when `VITE_NOW` or the panel set the clock, rather than the `dev:live`
 * shorthand anchoring it. The distinction is only about **who wins**.
 */
export function isClockPinned(): boolean {
  return pinned
}

/**
 * True when the clock sits **before the real present** — the one rule that
 * turns the [time machine](../dev/timeMachine/index.ts) on. A clock in the
 * future has nothing to cut: no payload holds events that have not happened.
 */
export function isClockRewound(): boolean {
  return (
    profile !== undefined && clock.now() < Date.now() - REWOUND_TOLERANCE_MS
  )
}
