import { matchdayState, type SeasonSchedule } from '@/api/models'
import { WRAPPED_LAST_DAY } from '@/lib/wrapped/release'

/**
 * **The matchday the wrapped is told up to**: the latest closed one, and
 * never past [`WRAPPED_LAST_DAY`](./release.ts) — the wrapped is the first
 * half of the season, whichever matchday the picker is on. `undefined` before
 * the season's first final whistle.
 */
export function wrappedCutoff(schedule: SeasonSchedule): number | undefined {
  let cutoff: number | undefined
  for (const entry of schedule.matchdays) {
    if (entry.day > WRAPPED_LAST_DAY) break
    if (matchdayState(entry) === 'finished') cutoff = entry.day
  }
  return cutoff
}
