import type { DuelPlayer, DuelRoster, PositionKey } from '@/api/models'
import {
  expectedPointsTotal,
  projectedPointsTotal,
  type ExpectedPointsView,
} from '@/lib/expectedPoints'
import type {
  Dependence,
  OverUnder,
  Pair,
  PointsPerMillion,
  PositionLine,
  SideIndex,
  TaleOfTheTape,
  TopAndFlop,
} from '@/lib/duelCompare/types'

/**
 * **The arithmetic behind the [Vergleich](../../components/duels/DuelCompareTab.tsx)**
 * — every figure on that tab, as functions that take two rosters and return
 * numbers.
 *
 * They are pure on purpose and for one reason: the tab is a page of
 * derivations, and a derivation drawn straight inside JSX is a derivation
 * nobody can check. Everything here is tested in `compare.test.ts` against
 * hand-built rosters, which is the only way to pin down what *points left on
 * the bench* or *a side's dependence on one player* actually mean.
 *
 * ## The one points rule
 *
 * Two figures are in play on this page and they are not interchangeable:
 *
 *  - **Kickbase's own matchday total** ({@link DuelRoster.totalPoints}), which
 *    the header's scoreline shows and the duel is decided on. It includes the
 *    hundred-per-empty-slot penalty and is the number that must never be
 *    contradicted.
 *  - **The sum of the eleven's rows** ({@link lineupPoints}), which is what a
 *    ratio has to be built from — *points per million* divides by the value of
 *    those same eleven players, and dividing a penalised total by them would
 *    quietly charge the manager for a slot he left empty.
 *
 * So the tape shows the first and every ratio uses the second, and the two are
 * never mixed inside one figure. See
 * [the docs](../../../docs/pages/duel-detail.md#vergleich).
 */

/** Top-to-bottom, the order a pitch is read in. */
export const POSITION_ORDER: readonly PositionKey[] = [
  'gk',
  'def',
  'mid',
  'fwd',
]

/**
 * **The sum of what the fielded eleven has actually scored.**
 *
 * A player with no points yet contributes nothing — `undefined` is *not
 * known*, not nought, and this is deliberately the only reading that keeps the
 * sum monotonic as the requests land.
 */
export function lineupPoints(roster: DuelRoster): number {
  return roster.lineup.reduce(
    (total, player) => total + (player.points ?? 0),
    0,
  )
}

/** Has anybody on this side a score yet? Gates every card built on points. */
export function hasPoints(roster: DuelRoster): boolean {
  return [...roster.lineup, ...roster.bench].some(
    (player) => player.points !== undefined,
  )
}

/**
 * The four mirrored bars at the top of the tab.
 *
 * `points` is handed in rather than read off the roster, because *whether
 * there is a total to show* is the page's decision and not this file's: before
 * the first whistle the header draws a dash, and a `0` here would be the one
 * figure on the tab disagreeing with the scoreline above it.
 */
export function taleOfTheTape(
  rosters: Pair<DuelRoster>,
  expected: ExpectedPointsView,
  {
    points,
    lineupValue,
    benchValue,
  }: {
    points: Pair<number | undefined>
    lineupValue: Pair<number | undefined>
    benchValue: Pair<number | undefined>
  },
): TaleOfTheTape {
  return {
    points,
    lineupValue,
    benchValue,
    expected: [
      expectedPointsTotal(rosters[0].lineup, expected).total,
      expectedPointsTotal(rosters[1].lineup, expected).total,
    ],
  }
}

/**
 * **Keeper, defence, midfield and attack, line by line.**
 *
 * Each line is measured with {@link projectedPointsTotal} — a real score where
 * one exists, the reader's own guess or the model's prediction where the match
 * is still ahead. That is the one measure that works in all three states of a
 * matchday without the card changing its mind: before kick-off the whole
 * column is a forecast, after the final whistle none of it is, and in between
 * the two are mixed exactly as they are on the pitch's own corner plates.
 *
 * A line nobody fielded counts `0` and is still drawn: *he played without a
 * striker* is a fact about the duel, and dropping the row would hide it.
 */
export function positionBattle(
  rosters: Pair<DuelRoster>,
  expected: ExpectedPointsView,
): PositionLine[] {
  return POSITION_ORDER.map((position) => {
    const lines = rosters.map((roster) =>
      roster.lineup.filter((player) => player.position === position),
    ) as Pair<DuelPlayer[]>

    const projected = lines.map((players) =>
      projectedPointsTotal(players, expected),
    ) as Pair<ReturnType<typeof projectedPointsTotal>>

    const values: Pair<number> = [projected[0].total, projected[1].total]

    const line: PositionLine = {
      position,
      values,
      counts: [lines[0].length, lines[1].length],
      isProjected:
        projected[0].own +
          projected[0].forecast +
          projected[1].own +
          projected[1].forecast >
        0,
    }

    const winner = leaderOf(values)
    if (winner !== undefined) line.winner = winner

    return line
  })
}

/** Which of two figures is ahead, or `undefined` when they are level. */
export function leaderOf(values: Pair<number>): SideIndex | undefined {
  if (values[0] > values[1]) return 0
  if (values[1] > values[0]) return 1
  return undefined
}

/**
 * **The best and the worst of one eleven.**
 *
 * Only the fielded players: the bench has its own card, and a substitute's
 * score is interesting for what it did *not* do. Players without a score are
 * skipped rather than sorted to the bottom — a striker whose match is on
 * Sunday is not this weekend's flop.
 *
 * The flop is dropped when it would be the same player as the top, which is
 * the case with exactly one scorer on the sheet: one number cannot be both
 * ends of a range.
 */
export function topAndFlop(roster: DuelRoster): TopAndFlop {
  const scored = roster.lineup.filter((player) => player.points !== undefined)
  if (scored.length === 0) return {}

  const sorted = [...scored].sort(
    (a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name),
  )

  const top = sorted[0]
  const flop = sorted[sorted.length - 1]
  if (top === undefined) return {}

  return flop === undefined || flop.id === top.id ? { top } : { top, flop }
}

/** A million euros, the unit *Punkte pro Million* is quoted in. */
const MILLION = 1_000_000

/**
 * **What the eleven returned per million it was worth.**
 *
 * The points of the fielded eleven over its kick-off value — the one figure on
 * the tab that puts a cheap team's weekend next to an expensive one's and says
 * which was the better *buy*. The value is the dated one the pitch's plates
 * carry, so this is a question about the money that was actually in force.
 *
 * `ratio` is absent for a value of nought or less, which is the state before
 * the per-player lookups land as well as the honest answer for a squad none of
 * them could reach.
 */
export function pointsPerMillion(
  roster: DuelRoster,
  value: number | undefined,
): PointsPerMillion {
  const points = lineupPoints(roster)
  const resolved = value ?? 0
  const result: PointsPerMillion = { points, value: resolved }
  if (resolved > 0) result.ratio = points / (resolved / MILLION)
  return result
}

/**
 * **What the eleven scored against what was expected of it.**
 *
 * The expectation is the same one the pitch draws — the reader's guesses with
 * the model behind them — taken over the whole fielded eleven rather than only
 * over the players who have a figure, so the comparison is between two sums
 * over the same set of players.
 */
export function overUnder(
  roster: DuelRoster,
  expected: ExpectedPointsView,
): OverUnder {
  const actual = lineupPoints(roster)
  const forecast = expectedPointsTotal(roster.lineup, expected).total
  return { actual, expected: forecast, difference: actual - forecast }
}

/**
 * **How much of a side's return is one man.**
 *
 * The best scorer's points over the eleven's — a 40 % share says the duel is
 * being carried, and the figure is at its most interesting beside the other
 * manager's.
 *
 * `share` is absent where the total is nought or negative: a share of nothing
 * is not a number, and a share of a negative total would read as a percentage
 * pointing the wrong way.
 */
export function dependence(roster: DuelRoster): Dependence {
  const total = lineupPoints(roster)
  const { top } = topAndFlop(roster)
  const points = top?.points ?? 0

  const result: Dependence = { points, total }
  if (top !== undefined) result.player = top
  if (total > 0) result.share = points / total
  return result
}
