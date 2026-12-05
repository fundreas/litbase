import type { PlayerSeason } from '@/api/models'
import { appearancesOf } from '@/lib/playerCompare/season'
import type { ConsistencySummary } from '@/lib/playerCompare/types'

/**
 * **Is he the same player every week?** — the *Konstanz* card of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * Two players on the same average are not the same signing. One turns in 90
 * every week; the other alternates 300 with a blank, which is a different
 * thing to field and a very different thing to own. The average cannot tell
 * them apart and nothing else on the page was asking.
 */

/** Where a match stops being routine and starts being a result. */
const STRONG_POINTS = 100

/**
 * Below this many appearances the card states the figures and refuses the
 * **word**.
 *
 * A spread over three games is arithmetic about three games. Calling somebody
 * *schwankend* on the strength of it is a claim about a habit, and four is the
 * fewest matches that can show one at all.
 */
const CONSISTENCY_MIN_APPEARANCES = 4

/**
 * How large the spread has to be, relative to the average, before the card
 * says *schwankend* rather than *konstant*.
 *
 * It is the coefficient of variation, which is the only form of this question
 * that survives comparing a defender with a striker: a standard deviation of
 * 60 is half of a 120-point average and a third of a 180-point one, and only
 * the second of those is a steady player. Calibrated by eye against the two
 * shapes the scale is meant to separate — a 90-every-week defender lands well
 * under it, a striker alternating 300 with a blank well over.
 */
const SWING_RATIO = 0.6

/**
 * **The ends, the middle and the spread of one player's season.**
 *
 * Taken over his **appearances** only, which is the rule the whole page
 * follows: a weekend he spent on the bench is not a nought, and counting it as
 * one would make every rotation player look volatile.
 *
 * The median is the plain one — the middle value, or the mean of the two
 * middle values on an even count — and it is on the card beside the average
 * precisely because they part company for the players this card is about.
 */
export function consistencyOf(
  season: PlayerSeason | undefined,
): ConsistencySummary {
  const played = appearancesOf(season)
  const scores = played.map((match) => match.points ?? 0)

  const summary: ConsistencySummary = {
    appearances: played.length,
    strong: 0,
    weak: 0,
  }

  if (played.length === 0) return summary

  const sorted = [...played].sort(
    (a, b) =>
      (b.points ?? 0) - (a.points ?? 0) ||
      // A stable tie-break, so two identical scores always pick the same
      // match as the best one rather than whichever the sort happened to move.
      a.day - b.day,
  )
  summary.best = sorted[0]
  const worst = sorted[sorted.length - 1]
  // One scorer is a best and not also a worst — the same rule the duel's
  // *Top und Flop* follows.
  if (worst !== undefined && worst.matchId !== summary.best?.matchId) {
    summary.worst = worst
  }

  summary.median = medianOf(scores)

  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length
  const variance =
    scores.reduce((sum, value) => sum + (value - average) ** 2, 0) /
    scores.length
  const spread = Math.sqrt(variance)
  summary.spread = spread

  summary.strong = scores.filter((value) => value >= STRONG_POINTS).length
  summary.weak = scores.filter((value) => value <= 0).length
  summary.strongShare = summary.strong / scores.length
  summary.weakShare = summary.weak / scores.length

  if (played.length >= CONSISTENCY_MIN_APPEARANCES && average > 0) {
    summary.kind = spread / average > SWING_RATIO ? 'swingy' : 'steady'
  }

  return summary
}

/** The middle of a list of numbers; the mean of the middle two when even. */
function medianOf(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle]
  const lower = sorted[middle - 1]
  const upper = sorted[middle]
  if (lower === undefined || upper === undefined) return undefined
  return (lower + upper) / 2
}
