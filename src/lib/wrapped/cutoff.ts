import { matchdayState, type SeasonSchedule } from '@/api/models'

/**
 * **The matchday the wrapped is told up to**: the selected one if it is
 * closed, otherwise the latest closed one before it. `undefined` before the
 * season's first final whistle.
 */
export function wrappedCutoff(
  schedule: SeasonSchedule,
  selectedDay: number,
): number | undefined {
  let cutoff: number | undefined
  for (const entry of schedule.matchdays) {
    if (entry.day > selectedDay) break
    if (matchdayState(entry) === 'finished') cutoff = entry.day
  }
  return cutoff
}
