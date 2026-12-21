import type { SeasonSchedule } from '@/api/models'
import { nowMs } from '@/lib/clock'

/**
 * **When the [Saison-Wrapped](../../../docs/pages/saison-wrapped.md) opens**:
 * Monday, 21 December 2026, 18:00 CET — Andreas's date. Before it neither the
 * banner on Dritte Halbzeit nor the row in the activity feed is drawn, so
 * nothing gives the feature away early.
 *
 * The offset is written out, so the moment is the same wherever the reader's
 * phone thinks it is.
 */
export const WRAPPED_RELEASE = Date.parse('2026-12-21T18:00:00+01:00')

/**
 * **The last matchday the wrapped tells** — the first half of the season and
 * nothing after it, whatever has been played since. It is the story of the
 * winter break, not a running total.
 */
export const WRAPPED_LAST_DAY = 14

/**
 * **When it closes, where the schedule cannot say**: Friday, 8 January 2027,
 * the evening the season resumes. The schedule's own kick-off of the matchday
 * after {@link WRAPPED_LAST_DAY} is used where it is known — see
 * {@link wrappedClosesAt}.
 */
export const WRAPPED_CLOSE_FALLBACK = Date.parse('2027-01-08T20:30:00+01:00')

/**
 * **The moment the wrapped goes away again**: the first kick-off after the
 * winter break. Once the second half is being played the first half's story
 * is old news, and the banner and the feed row are both taken down.
 */
export function wrappedClosesAt(schedule?: SeasonSchedule): number {
  const next = schedule?.matchdays.find(
    (entry) => entry.day === WRAPPED_LAST_DAY + 1,
  )
  const start = next === undefined ? Number.NaN : Date.parse(next.start)
  return Number.isNaN(start) ? WRAPPED_CLOSE_FALLBACK : start
}

/**
 * Whether the wrapped is open yet. Read through the app's
 * [clock](../clock.ts), so `VITE_NOW` moves it like everything else.
 */
export function isWrappedReleased(now: number = nowMs()): boolean {
  return now >= WRAPPED_RELEASE
}

/**
 * **Whether the wrapped is on offer right now** — released, and the season
 * not yet resumed.
 */
export function isWrappedOpen(
  schedule?: SeasonSchedule,
  now: number = nowMs(),
): boolean {
  return isWrappedReleased(now) && now < wrappedClosesAt(schedule)
}
