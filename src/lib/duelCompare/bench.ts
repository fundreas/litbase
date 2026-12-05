import { duelResultFrom, type DuelPlayer, type DuelRoster } from '@/api/models'
import { lineupPoints } from '@/lib/duelCompare/compare'
import type {
  BenchComparison,
  BenchPotential,
  Pair,
} from '@/lib/duelCompare/types'
import { FORMATIONS, GOALKEEPER_COUNT, type Formation } from '@/lib/lineup'

/**
 * **Points left on the bench** — what the squad could have scored against what
 * the manager actually fielded.
 *
 * The most uncomfortable number a duel can produce, and the one no other view
 * in the app answers: the [pitch](../../components/duels/DuelLineupTab.tsx)
 * draws the bench precisely so a substitute's 215 can be seen, and stops one
 * step short of saying what the whole squad was worth.
 *
 * ## The best eleven is a real eleven
 *
 * It is not "the eleven highest scorers". A lineup has to be one of the ten
 * [formations](../lineup.ts) Kickbase allows — one keeper, and a defence,
 * midfield and attack of legal sizes — so four strikers on the bench cannot
 * all come on. Every formation is tried and the best-scoring selection wins,
 * which is exact rather than approximate: the four lines are independent, so
 * taking the top scorers of each line is optimal *within* a formation, and
 * there are only ten formations to try.
 *
 * **A player without a position cannot be placed.** He is in nobody's line and
 * is simply left out, the same thing the pitch does with him — see
 * [`DuelPlayer.position`](../../api/models.ts).
 *
 * ## It is measured in row sums, both sides
 *
 * `actual` is the sum of the fielded eleven's rows, not Kickbase's own
 * matchday total: the two differ by the hundred-per-empty-slot penalty, and a
 * difference between a penalised total and an unpenalised ideal would charge
 * the manager twice for the same empty slot. The flip test below compares two
 * row sums for the same reason.
 */
export function bestElevenOf(players: readonly DuelPlayer[]): {
  players: DuelPlayer[]
  total: number
  formation?: Formation
} {
  const byPosition = {
    gk: rank(players, 'gk'),
    def: rank(players, 'def'),
    mid: rank(players, 'mid'),
    fwd: rank(players, 'fwd'),
  }

  let best: { players: DuelPlayer[]; total: number; formation?: Formation } = {
    players: [],
    total: 0,
  }

  for (const formation of FORMATIONS) {
    const picked = [
      ...byPosition.gk.slice(0, GOALKEEPER_COUNT),
      ...byPosition.def.slice(0, formation.def),
      ...byPosition.mid.slice(0, formation.mid),
      ...byPosition.fwd.slice(0, formation.fwd),
    ]
    const total = picked.reduce((sum, player) => sum + (player.points ?? 0), 0)

    /*
     * The second test is what keeps a thin squad honest. Two formations that
     * score the same because the players to fill the difference do not exist
     * would otherwise be decided by list order, and the card would name a
     * 5-4-1 for a squad holding two defenders. More players on the sheet for
     * the same points is the better claim about what was fielded.
     */
    if (
      total > best.total ||
      (total === best.total && picked.length > best.players.length)
    ) {
      best = { players: picked, total, formation }
    }
  }

  return best
}

/** One position's players, best first; an unknown score counts as nothing. */
function rank(
  players: readonly DuelPlayer[],
  position: 'gk' | 'def' | 'mid' | 'fwd',
): DuelPlayer[] {
  return players
    .filter((player) => player.position === position)
    .sort(
      (a, b) =>
        (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name),
    )
}

/** One manager's bench, as the card reads it. */
export function benchPotentialOf(roster: DuelRoster): BenchPotential {
  const actual = lineupPoints(roster)
  const best = bestElevenOf([...roster.lineup, ...roster.bench])
  const fielded = new Set(roster.lineup.map((player) => player.id))

  const potential: BenchPotential = {
    actual,
    best: best.total,
    left: Math.max(0, best.total - actual),
    added: best.players.filter((player) => !fielded.has(player.id)),
  }
  if (best.formation !== undefined) potential.formation = best.formation
  return potential
}

/**
 * Both benches, and **whether the better call would have changed the duel.**
 *
 * The test holds the opponent still: *this* manager fields his best eleven,
 * the other fields exactly what he fielded. Anything else would be two
 * counterfactuals at once and could not be read as a sentence. Both figures
 * are row sums — see above.
 *
 * A best eleven is never worse than the one that played, so the outcome can
 * only move in the manager's favour; a change of outcome is therefore always
 * the good kind, and the card can say *hätte das Duell gedreht* without
 * qualifying it.
 */
export function benchComparison(rosters: Pair<DuelRoster>): BenchComparison {
  const sides: Pair<BenchPotential> = [
    benchPotentialOf(rosters[0]),
    benchPotentialOf(rosters[1]),
  ]

  const flip = (own: BenchPotential, other: BenchPotential): boolean =>
    duelResultFrom(own.best, other.actual) !==
    duelResultFrom(own.actual, other.actual)

  return { sides, flips: [flip(sides[0], sides[1]), flip(sides[1], sides[0])] }
}
