import { describe, expect, it } from 'vitest'

import type { MarketValueDay } from '@/api/models'
import { alignSeries, indexSeries } from '@/lib/playerCompare/series'

/**
 * The two-series chart's data — see [`series.ts`](./series.ts).
 *
 * The two rules: a side with no entry on a date keeps the value **still in
 * force** rather than being interpolated, because a market value is a step
 * function; and each side is indexed against **its own** first day, which is
 * what makes a 5 M player and a 40 M one comparable at all.
 */

function days(entries: Array<[string, number]>): MarketValueDay[] {
  return entries.map(([date, value]) => ({
    timestamp: Date.parse(`${date}T00:00:00Z`),
    date,
    value,
  }))
}

describe('alignSeries', () => {
  it('joins the two on every date either of them has', () => {
    const points = alignSeries([
      days([
        ['2026-09-01', 100],
        ['2026-09-03', 120],
      ]),
      days([
        ['2026-09-02', 500],
        ['2026-09-03', 400],
      ]),
    ])

    expect(points.map((point) => point.date)).toEqual([
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
    ])
  })

  it('carries the standing value forward rather than interpolating', () => {
    const points = alignSeries([
      days([
        ['2026-09-01', 100],
        ['2026-09-03', 120],
      ]),
      days([
        ['2026-09-01', 500],
        ['2026-09-02', 400],
        ['2026-09-03', 300],
      ]),
    ])

    expect(points[1]?.values).toEqual([100, 400])
  })

  it('leaves a side that has not started yet empty', () => {
    const points = alignSeries([
      days([['2026-09-02', 100]]),
      days([
        ['2026-09-01', 500],
        ['2026-09-02', 400],
      ]),
    ])

    expect(points[0]?.values).toEqual([undefined, 500])
  })
})

describe('indexSeries', () => {
  it('rebases each side to 100 at its own first value', () => {
    const indexed = indexSeries(
      alignSeries([
        days([
          ['2026-09-01', 10_000_000],
          ['2026-09-02', 11_000_000],
        ]),
        days([
          ['2026-09-01', 40_000_000],
          ['2026-09-02', 38_000_000],
        ]),
      ]),
    )

    expect(indexed[0]?.values).toEqual([100, 100])
    expect(indexed[1]?.values[0]).toBeCloseTo(110)
    expect(indexed[1]?.values[1]).toBeCloseTo(95)
  })

  it('bases a late starter on its own first day, not the chart’s', () => {
    const indexed = indexSeries(
      alignSeries([
        days([
          ['2026-09-01', 100],
          ['2026-09-02', 200],
        ]),
        days([['2026-09-02', 50]]),
      ]),
    )

    expect(indexed[0]?.values).toEqual([100, undefined])
    expect(indexed[1]?.values).toEqual([200, 100])
  })
})
