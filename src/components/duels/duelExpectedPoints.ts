import { fixtureState, type DuelPlayer, type DuelRoster } from '@/api/models'
import {
  expectedOnlyTotal,
  isProjection,
  type ExpectedPointsView,
  type ProjectedPoints,
} from '@/lib/expectedPoints'

/**
 * **Has his match started?** — the moment the duel ranking stops ranking a
 * player by what he is expected to score and starts drawing it beside what he
 * scored.
 *
 * A figure settles it: Kickbase scores nobody before kick-off. Without one,
 * the fixture's clock does; a player with no fixture has no match to have
 * started.
 */
export function hasKickedOff(
  player: Pick<DuelPlayer, 'points' | 'fixture'>,
): boolean {
  if (player.points !== undefined) return true
  if (player.fixture === undefined) return false
  return fixtureState(player.fixture) !== 'upcoming'
}

/**
 * **What a manager's eleven was expected to score**, beside the
 * `totalPoints` in the [ranking](./DuelRankingTab.tsx)'s heading.
 *
 * Over the **starting eleven and nothing else**, because that is what
 * Kickbase's total counts — the bench scores for nobody, so its expectation
 * would inflate the yardstick by players the real figure cannot contain.
 *
 * `undefined` until one of the eleven has kicked off — before that the
 * heading has nothing to compare, and the rows still carry the pre-match
 * chips — and when none of them has an expectation.
 */
export function rosterExpectedPoints(
  roster: DuelRoster,
  expected: ExpectedPointsView,
): ProjectedPoints | undefined {
  if (!roster.lineup.some(hasKickedOff)) return undefined
  const projected = expectedOnlyTotal(roster.lineup, expected)
  return isProjection(projected) ? projected : undefined
}
