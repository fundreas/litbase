import { describe, expect, it } from 'vitest'

import { outstandingOf, winChance } from '@/lib/duelCompare/outstanding'
import { forecast, pair, player, roster } from '@/lib/duelCompare/fixture'

/**
 * *Noch offen* and the win probability behind it.
 *
 * The model is crude by design — see
 * [`winChance`](./outstanding.ts) — so what is tested is not a number but the
 * **shape**: a settled duel is decided, a level projection is a coin toss, and
 * the same lead is worth less with more football still to play.
 */

describe('outstandingOf', () => {
  it('splits the eleven by what its matches are doing', () => {
    const side = roster([
      player({ status: 'finished', points: 100 }),
      player({ status: 'playing', points: 20 }),
      player({ status: 'open' }),
      player({ status: 'open' }),
    ])

    const result = outstandingOf(side, forecast())
    expect(result).toMatchObject({ finished: 1, playing: 1, open: 2 })
  })

  it('counts only what a player has left to give', () => {
    const side = roster([
      // On 20 at half time against a forecast of 120 — 100 to come.
      player({ id: 'running', status: 'playing', points: 20 }),
      // Not kicked off: the whole forecast is still outstanding.
      player({ id: 'waiting', status: 'open' }),
      // Already past his forecast: he owes the total nothing back.
      player({ id: 'done', status: 'playing', points: 300 }),
      // Over, whatever the forecast said.
      player({ id: 'finished', status: 'finished', points: 5 }),
    ])

    const result = outstandingOf(
      side,
      forecast({ running: 120, waiting: 80, done: 100, finished: 400 }),
    )

    expect(result.points).toBe(180)
  })

  it('ignores a player the forecast has nothing for', () => {
    const side = roster([player({ status: 'open' })])
    expect(outstandingOf(side, forecast()).points).toBe(0)
  })
})

describe('winChance', () => {
  const settled = { finished: 11, playing: 0, open: 0, points: 0 }

  it('is the scoreline once nothing is left to play', () => {
    expect(winChance(pair(834, 824), pair(settled, settled))).toMatchObject({
      probability: 1,
      spread: 0,
    })
    expect(winChance(pair(800, 900), pair(settled, settled)).probability).toBe(
      0,
    )
    expect(winChance(pair(800, 800), pair(settled, settled)).probability).toBe(
      0.5,
    )
  })

  it('is a coin toss when the two projections are level', () => {
    const open = { finished: 0, playing: 0, open: 5, points: 300 }
    const behind = { finished: 0, playing: 0, open: 5, points: 400 }

    // 100 behind with 100 more to come is level on projection.
    const chance = winChance(pair(100, 200), pair(behind, open))
    expect(chance.margin).toBe(0)
    expect(chance.probability).toBeCloseTo(0.5, 10)
  })

  it('values the same lead less the more football is left', () => {
    const few = { finished: 10, playing: 0, open: 1, points: 0 }
    const many = { finished: 0, playing: 0, open: 11, points: 0 }

    const late = winChance(pair(200, 0), pair(few, few)).probability
    const early = winChance(pair(200, 0), pair(many, many)).probability

    expect(late).toBeGreaterThan(early)
    expect(early).toBeGreaterThan(0.5)
  })
})
