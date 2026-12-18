import type { MatchLineup } from '@/api/models'
import {
  expectedOnlyTotal,
  isProjection,
  type ExpectedPointsView,
  type ProjectedPoints,
} from '@/lib/expectedPoints'

/**
 * What a club's players scored in this match, or `undefined` when not one of
 * them has a figure yet.
 *
 * **Substitutes included**: a player who came on and scored did so for this
 * club, and one who never left the bench contributes nothing because his points
 * are `undefined` rather than `0`. So the figure climbs as the per-player
 * fan-out lands and settles at the club's real Kickbase yield for the match —
 * the number that says *where in this fixture the points were*, which the score
 * cannot.
 *
 * `undefined` rather than `0` for the same reason `MatchPlayer.points` is
 * optional: before kick-off nobody has scored *nothing*, they have scored *not
 * yet*, and a total reading `0` over a team about to play would be a claim.
 *
 * Shared by the [pitch](./MatchLineupTab.tsx)'s corner labels and the
 * [ranking](./MatchRankingTab.tsx)'s per-club headings, so the two cannot
 * disagree about the same club in the same match.
 */
export function teamPoints(lineup: MatchLineup): number | undefined {
  let total: number | undefined

  for (const player of [...lineup.starters, ...lineup.substitutes]) {
    if (player.points === undefined) continue
    total = (total ?? 0) + player.points
  }

  return total
}

/**
 * **What the same players were expected to score** — the yardstick the
 * [ranking](./MatchRankingTab.tsx) draws beside {@link teamPoints} once the
 * match has kicked off.
 *
 * Summed over **exactly the players {@link teamPoints} counts**: those with a
 * figure, starters and substitutes alike. A substitute who never came on has
 * none and adds nothing to either side, and a starter whose points are still
 * in flight joins both sums together when they land — so the two numbers
 * always describe the same men and can be compared.
 *
 * `undefined` when there is nothing to compare: no figure yet, or not one of
 * those players with an expectation.
 */
export function teamExpectedPoints(
  lineup: MatchLineup,
  expected: ExpectedPointsView,
): ProjectedPoints | undefined {
  const counted = [...lineup.starters, ...lineup.substitutes].filter(
    (player) => player.points !== undefined,
  )
  const projected = expectedOnlyTotal(counted, expected)
  return isProjection(projected) ? projected : undefined
}
