import { describe, expect, it } from 'vitest'

import type {
  SeasonSummary,
  ValueSummary,
  VerdictInput,
} from '@/lib/playerCompare/types'
import { verdictOf } from '@/lib/playerCompare/verdict'

/**
 * The *Fazit* sentences — see [`verdict.ts`](./verdict.ts).
 *
 * The one thing a generated sentence must not do is turn a two-point
 * difference into a verdict, so every comparison here is tested twice: once
 * well apart, once inside the band.
 */

function summary(overrides: Partial<SeasonSummary> = {}): SeasonSummary {
  return {
    appearances: 10,
    minutes: 900,
    starts: 8,
    possible: 10,
    totalPoints: 1000,
    average: 100,
    startShare: 0.8,
    ...overrides,
  }
}

function input(overrides: Partial<VerdictInput> = {}): VerdictInput {
  return {
    names: ['Kane', 'Musiala'],
    positions: ['fwd', 'fwd'],
    seasons: [summary(), summary()],
    values: [{}, {}] as [ValueSummary, ValueSummary],
    probabilities: [undefined, undefined],
    startChances: [undefined, undefined],
    ...overrides,
  }
}

describe('verdictOf', () => {
  it('names who scores more when the gap is real', () => {
    const [first] = verdictOf(
      input({
        seasons: [summary({ average: 140 }), summary({ average: 90 })],
      }),
    )

    expect(first).toContain('Kane')
    expect(first).toContain('pro Einsatz mehr')
  })

  it('says gleichauf inside the band rather than declaring a winner', () => {
    const [first] = verdictOf(
      input({
        seasons: [summary({ average: 101 }), summary({ average: 99 })],
      }),
    )

    expect(first).toContain('gleichauf')
  })

  it('calls the cheaper point the smaller figure, not the larger', () => {
    const sentences = verdictOf(
      input({
        values: [{ perPoint: 40_000 }, { perPoint: 90_000 }],
      }),
    )

    expect(
      sentences.some((line) => line.includes('Kane ist der günstigere')),
    ).toBe(true)
  })

  it('leaves the price out when only one of them has a ratio', () => {
    const sentences = verdictOf(input({ values: [{ perPoint: 40_000 }, {}] }))

    expect(sentences.some((line) => line.includes('je Punkt'))).toBe(false)
  })

  it('leads with the positions when they differ', () => {
    const [first] = verdictOf(input({ positions: ['gk', 'fwd'] }))

    expect(first).toContain('Torwart')
    expect(first).toContain('Stürmer')
  })

  it('keeps at most three sentences', () => {
    const sentences = verdictOf(
      input({
        positions: ['def', 'fwd'],
        seasons: [summary({ average: 140 }), summary({ average: 90 })],
        values: [{ perPoint: 40_000 }, { perPoint: 90_000 }],
        startChances: [0.9, 0.3],
      }),
    )

    expect(sentences).toHaveLength(3)
  })

  it('prefers the matchday start chance over the season share', () => {
    const sentences = verdictOf(input({ startChances: [0.9, 0.2] }))

    expect(sentences.some((line) => line.includes('Startelf-Kandidat'))).toBe(
      true,
    )
  })

  it('reads the Kickbase tier as counting down, not up', () => {
    const sentences = verdictOf(input({ probabilities: [4, 1] }))

    expect(
      sentences.some((line) =>
        line.includes('Kickbase traut Musiala den Startelf-Platz'),
      ),
    ).toBe(true)
  })

  it('falls back to the season share when nobody has a chance', () => {
    const sentences = verdictOf(
      input({
        seasons: [summary({ startShare: 0.9 }), summary({ startShare: 0.3 })],
      }),
    )

    expect(
      sentences.some((line) => line.includes('häufiger in der Startelf')),
    ).toBe(true)
  })

  it('says so when one of them has not played at all', () => {
    const [first] = verdictOf(
      input({
        seasons: [
          summary(),
          { appearances: 0, minutes: 0, starts: 0, possible: 0 },
        ],
      }),
    )

    expect(first).toContain('noch keinen Einsatz')
  })

  it('returns nothing at all when there is nothing to say', () => {
    const blank: SeasonSummary = {
      appearances: 0,
      minutes: 0,
      starts: 0,
      possible: 0,
    }

    expect(verdictOf(input({ seasons: [blank, blank] }))).toEqual([])
  })
})
