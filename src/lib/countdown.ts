/**
 * **What is left until a moment, split into the units a person reads.**
 *
 * For the [matchday page's countdown](../components/matchday/MatchdayCountdown.tsx)
 * to the first kick-off. Unlike [`duration`](./format.ts), which rounds a
 * market listing to its largest unit, this keeps every unit: the banner is a
 * clock, and a clock that reads `3 Tage` for a whole day is not one.
 */
export interface CountdownParts {
  days: number
  /** 0–23. */
  hours: number
  /** 0–59. */
  minutes: number
  /** 0–59. */
  seconds: number
}

/**
 * The parts of `remainingMs`, or `null` once there is nothing left to count —
 * zero, negative, or not a number, which is what an unparseable kick-off
 * yields. Whole seconds, rounded **up**: the display reaches `0 Sek.` only at
 * the moment itself, the way a spoken countdown does, instead of sitting on
 * zero for its last second.
 */
export function countdownParts(remainingMs: number): CountdownParts | null {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null
  const total = Math.ceil(remainingMs / 1000)
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  }
}
