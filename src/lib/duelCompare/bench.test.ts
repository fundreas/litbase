import { describe, expect, it } from 'vitest'

import {
  benchComparison,
  benchPotentialOf,
  bestElevenOf,
} from '@/lib/duelCompare/bench'
import { pair, player, roster } from '@/lib/duelCompare/fixture'
import { LINEUP_SIZE } from '@/lib/lineup'

/**
 * **Points left on the bench** — the one card on the
 * [Vergleich](../../components/duels/DuelCompareTab.tsx) that makes a claim
 * about a lineup that was never played, so every rule it rests on is pinned
 * down here: the eleven it builds is legal, it never gets worse than the one
 * that actually played, and a player nobody can place stays out of it.
 */

/** Twelve forwards: only three of them can ever be on the pitch at once. */
function strikers(points: number[]) {
  return points.map((value, index) =>
    player({ id: `fw${String(index)}`, position: 'fwd', points: value }),
  )
}

describe('bestElevenOf', () => {
  it('fields a legal formation rather than the eleven best scorers', () => {
    const squad = [
      player({ position: 'gk', points: 10 }),
      ...Array.from({ length: 5 }, (_, i) =>
        player({ id: `d${String(i)}`, position: 'def', points: 20 }),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        player({ id: `m${String(i)}`, position: 'mid', points: 30 }),
      ),
      ...strikers([400, 300, 200, 100]),
    ]

    const best = bestElevenOf(squad)

    expect(best.players).toHaveLength(LINEUP_SIZE)
    // Four forwards exist and 4-2-4 is legal, so all four play — with the two
    // best midfielders and four defenders behind them.
    expect(best.formation).toEqual({ def: 4, mid: 2, fwd: 4 })
    expect(best.total).toBe(10 + 4 * 20 + 2 * 30 + 1000)
  })

  it('leaves out a player with no position — he can be placed nowhere', () => {
    const best = bestElevenOf([
      player({ position: 'gk', points: 10 }),
      player({ position: undefined, points: 999 }),
    ])

    expect(best.total).toBe(10)
    expect(best.players.map((entry) => entry.points)).toEqual([10])
  })

  it('prefers the shape it can actually fill when two score the same', () => {
    // Three defenders and nothing else: every formation scores 30, and the one
    // claiming five defenders would be a lie about what was fielded.
    const best = bestElevenOf(
      Array.from({ length: 3 }, (_, i) =>
        player({ id: `d${String(i)}`, position: 'def', points: 10 }),
      ),
    )

    expect(best.total).toBe(30)
    expect(best.players).toHaveLength(3)
  })

  it('counts an unknown score as nothing rather than dropping the player', () => {
    const best = bestElevenOf([player({ position: 'gk' })])
    expect(best.total).toBe(0)
  })
})

describe('benchPotentialOf', () => {
  it('names what the bench would have added, and never goes negative', () => {
    const fielded = [
      player({ id: 'gk', position: 'gk', points: 50 }),
      ...Array.from({ length: 4 }, (_, i) =>
        player({ id: `d${String(i)}`, position: 'def', points: 40 }),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        player({ id: `m${String(i)}`, position: 'mid', points: 30 }),
      ),
      ...strikers([20, 10]),
    ]
    const bench = [
      player({ id: 'super', position: 'fwd', points: 400, status: 'bench' }),
    ]

    const potential = benchPotentialOf(roster(fielded, bench))

    expect(potential.actual).toBe(50 + 160 + 120 + 30)
    expect(potential.left).toBeGreaterThan(0)
    expect(potential.added.map((entry) => entry.id)).toEqual(['super'])
  })

  it('leaves nothing on the bench when the best eleven is the one played', () => {
    const fielded = [
      player({ position: 'gk', points: 50 }),
      ...Array.from({ length: 3 }, (_, i) =>
        player({ id: `d${String(i)}`, position: 'def', points: 40 }),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        player({ id: `m${String(i)}`, position: 'mid', points: 30 }),
      ),
      ...strikers([20, 10, 5]),
    ]

    const potential = benchPotentialOf(roster(fielded))
    expect(potential.left).toBe(0)
    expect(potential.added).toEqual([])
  })
})

describe('benchComparison', () => {
  it('flags the side whose best eleven would have turned the duel around', () => {
    const loser = roster(
      [player({ position: 'gk', points: 10 })],
      [player({ position: 'fwd', points: 500, status: 'bench' })],
    )
    const winner = roster([player({ position: 'gk', points: 100 })])

    const comparison = benchComparison(pair(loser, winner))

    expect(comparison.flips[0]).toBe(true)
    // The winner was already winning: a better eleven changes nothing.
    expect(comparison.flips[1]).toBe(false)
  })

  it('claims no flip where the bench could not have closed the gap', () => {
    const loser = roster(
      [player({ position: 'gk', points: 10 })],
      [player({ position: 'fwd', points: 20, status: 'bench' })],
    )
    const winner = roster([player({ position: 'gk', points: 500 })])

    expect(benchComparison(pair(loser, winner)).flips[0]).toBe(false)
  })
})
