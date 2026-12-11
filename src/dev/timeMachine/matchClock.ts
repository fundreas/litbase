/**
 * **One match clock for every transformer.**
 *
 * The fixture list, the match page and the event cut in the player centre all
 * have to agree on whether a match is running and how far it has got, or the
 * matchday page reads "läuft" beside a match page that is already over. So
 * none of them does the arithmetic: they ask {@link matchPhaseAt}.
 *
 * The timing is a model, not the match's own: every replayed match lasts
 * {@link MATCH_MINUTES} from kick-off to whistle, with the second half
 * starting {@link SECOND_HALF_STARTS} minutes in. The payloads' own minute
 * (`mt`) restarts at {@link SECOND_HALF_FIRST_MINUTE} for the second half,
 * which is what maps a replayed instant onto an event's `mt`.
 */

const MINUTE_MS = 60_000

/**
 * Kick-off to final whistle, in replayed minutes: 90 minutes plus a half-time
 * and stoppage — near enough that a matchday one hour in has its early
 * kick-offs running and, three hours in, finished.
 */
export const MATCH_MINUTES = 110

/** When the second half starts: a first half with stoppage, then the break. */
export const SECOND_HALF_STARTS = 63

/** The `mt` the payloads give the second half's first minute. */
export const SECOND_HALF_FIRST_MINUTE = 45

/**
 * When the first half's clock stops, for display only: 45 and three minutes of
 * stoppage, the length the captured match had (`ke` 11 at `mt` 48). The event
 * cut does not use it — first-half events keep arriving at their own minute.
 */
export const FIRST_HALF_SHOWN_UNTIL = 48

export type MatchStatus = 'upcoming' | 'running' | 'finished'

export interface MatchPhase {
  status: MatchStatus
  /** `1`, `'break'` or `2` while running; `undefined` otherwise. */
  half: 1 | 'break' | 2 | undefined
  /**
   * Replayed minutes since kick-off, fractional. Negative before it; at least
   * {@link MATCH_MINUTES} once finished.
   */
  elapsed: number
  /**
   * The minute as the payloads count it (`mt`): 0…48 in the first half, 45
   * onwards in the second. `0` before kick-off; the last running value after.
   */
  minute: number
}

/** Where a match that kicked off at `kickoff` stands at `instant` (epoch ms). */
export function matchPhaseAt(kickoff: number, instant: number): MatchPhase {
  const elapsed = (instant - kickoff) / MINUTE_MS
  if (elapsed < 0) {
    return { status: 'upcoming', half: undefined, elapsed, minute: 0 }
  }
  if (elapsed >= MATCH_MINUTES) {
    return {
      status: 'finished',
      half: undefined,
      elapsed,
      minute: secondHalfMinute(MATCH_MINUTES),
    }
  }
  if (elapsed >= SECOND_HALF_STARTS) {
    return {
      status: 'running',
      half: 2,
      elapsed,
      minute: secondHalfMinute(elapsed),
    }
  }
  if (elapsed >= FIRST_HALF_SHOWN_UNTIL) {
    return {
      status: 'running',
      half: 'break',
      elapsed,
      minute: FIRST_HALF_SHOWN_UNTIL,
    }
  }
  return { status: 'running', half: 1, elapsed, minute: Math.floor(elapsed) }
}

function secondHalfMinute(elapsed: number): number {
  return SECOND_HALF_FIRST_MINUTE + Math.floor(elapsed - SECOND_HALF_STARTS)
}

/** {@link matchPhaseAt} for an ISO kick-off; `undefined` if it does not parse. */
export function matchPhaseOf(
  kickoff: string | undefined,
  instant: number,
): MatchPhase | undefined {
  if (kickoff === undefined) return undefined
  const at = Date.parse(kickoff)
  return Number.isNaN(at) ? undefined : matchPhaseAt(at, instant)
}

/**
 * Has the replayed clock reached an event at `mt` in the given half?
 *
 * First half: the event's minute against the elapsed minutes. Second half:
 * only once the second half has started, and then its minute against 45 plus
 * the time since the restart — the payload's `mt` restarts at 45, while the
 * first half's stoppage runs to 48, so a half has to be told by something
 * other than the minute.
 */
export function hasReached(
  phase: MatchPhase,
  minute: number,
  half: 1 | 2,
): boolean {
  if (phase.status === 'finished') return true
  if (phase.status === 'upcoming') return false
  if (half === 1) return minute <= phase.elapsed
  return (
    phase.elapsed >= SECOND_HALF_STARTS &&
    minute <= SECOND_HALF_FIRST_MINUTE + (phase.elapsed - SECOND_HALF_STARTS)
  )
}
