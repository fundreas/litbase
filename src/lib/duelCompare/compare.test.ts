import { describe, expect, it } from 'vitest'

import {
  dependence,
  hasPoints,
  lineupPoints,
  overUnder,
  pointsPerMillion,
  positionBattle,
  taleOfTheTape,
  topAndFlop,
} from '@/lib/duelCompare/compare'
import { forecast, pair, player, roster } from '@/lib/duelCompare/fixture'

/**
 * The [Vergleich](../../components/duels/DuelCompareTab.tsx)'s arithmetic.
 *
 * What is worth pinning down is the **absences**: a figure that quietly reads
 * `0` where it means *not known* is the failure mode every one of these cards
 * has, and it does not look like a bug on screen — it looks like a manager who
 * scored nothing. So most of what follows hands in a thin roster on purpose.
 */

describe('lineupPoints', () => {
  it('counts only the fielded players, and an unknown score as nothing', () => {
    const side = roster(
      [player({ points: 100 }), player({}), player({ points: -8 })],
      [player({ points: 240, status: 'bench' })],
    )

    expect(lineupPoints(side)).toBe(92)
  })
})

describe('hasPoints', () => {
  it('is false for a matchday nobody has scored in', () => {
    expect(hasPoints(roster([player({}), player({})]))).toBe(false)
  })

  it('is true as soon as a bench player has a score', () => {
    const side = roster([player({})], [player({ points: 0, status: 'bench' })])
    expect(hasPoints(side)).toBe(true)
  })
})

describe('taleOfTheTape', () => {
  it('passes the handed-in totals through and sums the forecast itself', () => {
    const a = player({ id: 'a' })
    const b = player({ id: 'b' })
    const tape = taleOfTheTape(
      pair(roster([a]), roster([b])),
      forecast({ a: 120, b: 80 }),
      {
        points: pair(834, 824),
        lineupValue: pair(98_200_000, 101_400_000),
        benchValue: pair(undefined, undefined),
      },
    )

    expect(tape.points).toEqual([834, 824])
    expect(tape.benchValue).toEqual([undefined, undefined])
    expect(tape.expected).toEqual([120, 80])
  })
})

describe('positionBattle', () => {
  it('reads real points where they exist and the forecast where they do not', () => {
    const left = roster([
      player({ id: 'gk1', position: 'gk', points: 64 }),
      player({ id: 'fw1', position: 'fwd' }),
    ])
    const right = roster([player({ id: 'gk2', position: 'gk', points: 9 })])

    const lines = positionBattle(pair(left, right), forecast({ fw1: 200 }))
    const byPosition = new Map(lines.map((line) => [line.position, line]))

    expect(byPosition.get('gk')?.values).toEqual([64, 9])
    expect(byPosition.get('gk')?.winner).toBe(0)
    expect(byPosition.get('gk')?.isProjected).toBe(false)

    // A line nobody fielded stays on the card at nought.
    expect(byPosition.get('def')?.values).toEqual([0, 0])
    expect(byPosition.get('def')?.winner).toBeUndefined()

    expect(byPosition.get('fwd')?.values).toEqual([200, 0])
    expect(byPosition.get('fwd')?.isProjected).toBe(true)
    expect(byPosition.get('fwd')?.counts).toEqual([1, 0])
  })
})

describe('topAndFlop', () => {
  it('ignores players with no score at all', () => {
    const side = roster([
      player({ name: 'Kane', points: 215 }),
      player({ name: 'Sané' }),
      player({ name: 'Olise', points: -4 }),
    ])

    const { top, flop } = topAndFlop(side)
    expect(top?.name).toBe('Kane')
    expect(flop?.name).toBe('Olise')
  })

  it('names no flop when there is only one scorer', () => {
    const side = roster([player({ name: 'Kane', points: 215 }), player({})])
    const { top, flop } = topAndFlop(side)

    expect(top?.name).toBe('Kane')
    expect(flop).toBeUndefined()
  })

  it('is empty before anybody has scored', () => {
    expect(topAndFlop(roster([player({})]))).toEqual({})
  })
})

describe('pointsPerMillion', () => {
  it('divides the eleven by its value in millions', () => {
    const side = roster([player({ points: 200 }), player({ points: 100 })])
    expect(pointsPerMillion(side, 150_000_000).ratio).toBe(2)
  })

  it('has no ratio without a value — the lookups may still be out', () => {
    const side = roster([player({ points: 200 })])
    expect(pointsPerMillion(side, undefined).ratio).toBeUndefined()
    expect(pointsPerMillion(side, 0).ratio).toBeUndefined()
  })
})

describe('overUnder', () => {
  it('is the eleven against the same eleven forecast', () => {
    const a = player({ id: 'a', points: 150 })
    const b = player({ id: 'b', points: 50 })
    const result = overUnder(roster([a, b]), forecast({ a: 120, b: 60 }))

    expect(result).toEqual({ actual: 200, expected: 180, difference: 20 })
  })
})

describe('dependence', () => {
  it('is the best scorer over the eleven', () => {
    const side = roster([
      player({ name: 'Kane', points: 200 }),
      player({ points: 100 }),
      player({ points: 100 }),
    ])

    const result = dependence(side)
    expect(result.player?.name).toBe('Kane')
    expect(result.share).toBe(0.5)
  })

  it('refuses a share of a total that is nought or negative', () => {
    expect(dependence(roster([player({ points: -8 })])).share).toBeUndefined()
    expect(dependence(roster([player({})])).share).toBeUndefined()
  })
})
