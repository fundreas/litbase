import type { DuelPlayer, DuelRoster } from '@/api/models'
import type { ExpectedPointsView } from '@/lib/expectedPoints'
import type { Outstanding, Pair, WinChance } from '@/lib/duelCompare/types'

/**
 * **What is still to come, and what it is worth** — the half of a live duel
 * the scoreline cannot say.
 *
 * Forty points behind with four matches to play is winning; forty ahead with
 * none to play is over. The header already counts `n laufend · n offen`, and
 * this is the next question: *how many points are those matches worth*, and
 * what do the two answers together say about who takes the duel.
 */

/**
 * One manager's eleven, split by what its matches are doing — and the expected
 * points still outstanding.
 *
 * **Outstanding is what a player has left to give**, not what he is worth in
 * total: `max(0, expected − already scored)`, summed over the fielded players
 * whose match is not over. A striker expected to take 120 who is on 90 at half
 * time has 30 left, and counting his whole 120 again would add points already
 * standing in the scoreline. The floor at nought is the other half of that —
 * a player who has beaten his forecast does not owe the total anything back.
 *
 * A player the forecast has nothing for contributes nothing, which is the
 * same thing the pitch's projection does with him.
 */
export function outstandingOf(
  roster: DuelRoster,
  expected: ExpectedPointsView,
): Outstanding {
  const result: Outstanding = { finished: 0, playing: 0, open: 0, points: 0 }

  for (const player of roster.lineup) {
    if (player.status === 'finished') {
      result.finished += 1
      continue
    }
    if (player.status === 'playing') result.playing += 1
    else result.open += 1

    result.points += remaining(player, expected)
  }

  return result
}

function remaining(player: DuelPlayer, expected: ExpectedPointsView): number {
  const entry = expected.entry(player.id)
  if (entry === undefined) return 0
  return Math.max(0, entry.value - (player.points ?? 0))
}

/**
 * **How wide one unfinished player's score can swing**, in points.
 *
 * A deliberately round figure rather than a fitted one: Kickbase matchday
 * scores for a fielded player spread over roughly a 0–250 range, and 80 is the
 * order of magnitude of one player's standard deviation around his forecast.
 * The model is a comparison aid, not a betting line — what it has to get right
 * is the *shape*: a 300-point gap with one match left is all but settled, the
 * same gap with eleven to play is not.
 */
const SPREAD_PER_PLAYER = 80

/**
 * **A simple win probability**, from the gap and what is still to come.
 *
 * ```
 *   margin = (points₀ + outstanding₀) − (points₁ + outstanding₁)
 *   spread = SPREAD_PER_PLAYER × √(open players on both sides)
 *   P(side 0 wins) = 1 / (1 + e^(−1.702 · margin / spread))
 * ```
 *
 * Three decisions, all of them deliberately crude:
 *
 *  - **The projection is the midpoint.** Each side's expected final score is
 *    what it has plus what {@link outstandingOf} says is left, so a duel level
 *    on projection is a coin toss whatever the two current scores are.
 *  - **The spread grows with the square root of the unfinished players**, the
 *    way independent errors add. One match left is a narrow window; twenty-two
 *    is a wide one.
 *  - **The curve is logistic.** `1.702` is the constant that makes it track
 *    the normal distribution to within a percentage point, which is far closer
 *    than the inputs deserve — and it avoids an error-function approximation
 *    nobody could check by eye.
 *
 * With nothing left to play the spread is nought, and the answer is the
 * scoreline: 1, 0, or ½ for a dead heat. That is also the honest reading of a
 * matchday whose matches are all over.
 */
export function winChance(
  points: Pair<number>,
  outstanding: Pair<Outstanding>,
): WinChance {
  const margin =
    points[0] + outstanding[0].points - (points[1] + outstanding[1].points)

  const unfinished =
    outstanding[0].playing +
    outstanding[0].open +
    outstanding[1].playing +
    outstanding[1].open

  const spread = SPREAD_PER_PLAYER * Math.sqrt(unfinished)

  if (spread <= 0) {
    return {
      margin,
      spread: 0,
      probability: margin > 0 ? 1 : margin < 0 ? 0 : 0.5,
    }
  }

  return {
    margin,
    spread,
    probability: 1 / (1 + Math.exp((-1.702 * margin) / spread)),
  }
}
