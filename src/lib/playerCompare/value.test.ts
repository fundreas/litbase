import { describe, expect, it } from 'vitest'

import type { MarketValueDay, MarketValueHistory } from '@/api/models'
import { perPointOf, valueSummaryOf } from '@/lib/playerCompare/value'

/**
 * The *Preis-Leistung* figures — see [`value.ts`](./value.ts).
 *
 * Two things are pinned down here. **Euros per point refuses a non-positive
 * total**, because a negative price per point reads as a bargain and means the
 * opposite; and the week and month moves are read by **index**, which is what
 * leaves a player three days into the competition without a figure rather than
 * with a wrong one.
 */

const DAY_MS = 24 * 60 * 60_000

/** A daily series of `count` days ending today, at the values given. */
function history(values: number[]): MarketValueHistory {
  const days: MarketValueDay[] = values.map((value, index) => ({
    timestamp: (1000 + index) * DAY_MS,
    date: new Date((1000 + index) * DAY_MS).toISOString().slice(0, 10),
    value,
  }))
  return { days }
}

describe('perPointOf', () => {
  it('divides the value by the points', () => {
    expect(perPointOf(10_000_000, 500)).toBe(20_000)
  })

  it('refuses a total of nought or less', () => {
    expect(perPointOf(10_000_000, 0)).toBeUndefined()
    expect(perPointOf(10_000_000, -40)).toBeUndefined()
  })

  it('refuses a value nobody has handed over', () => {
    expect(perPointOf(undefined, 500)).toBeUndefined()
  })
})

describe('valueSummaryOf', () => {
  const series = history(
    Array.from({ length: 40 }, (_, index) => 1_000_000 + index * 10_000),
  )

  it('measures the week and the month by index', () => {
    const summary = valueSummaryOf({
      marketValue: 1_390_000,
      changeDay: 10_000,
      history: series,
      seasonPoints: 500,
      recentPoints: 100,
      since: undefined,
    })

    expect(summary.changeWeek).toBe(70_000)
    expect(summary.changeMonth).toBe(300_000)
  })

  it('leaves a series shorter than the window without a figure', () => {
    const summary = valueSummaryOf({
      marketValue: 1_000_000,
      changeDay: undefined,
      history: history([900_000, 950_000, 1_000_000]),
      seasonPoints: 100,
      recentPoints: undefined,
      since: undefined,
    })

    expect(summary.changeWeek).toBeUndefined()
    expect(summary.changeMonth).toBeUndefined()
  })

  it('cuts the high and the low to the season when it is known', () => {
    const summary = valueSummaryOf({
      marketValue: 1_390_000,
      changeDay: undefined,
      history: series,
      seasonPoints: 500,
      recentPoints: undefined,
      // Everything from the twenty-first entry on.
      since: 1020 * DAY_MS,
    })

    expect(summary.low?.value).toBe(1_200_000)
    expect(summary.high?.value).toBe(1_390_000)
  })

  it('places the current value between that low and high', () => {
    const summary = valueSummaryOf({
      marketValue: 1_200_000,
      changeDay: undefined,
      history: history([1_000_000, 1_400_000, 1_200_000]),
      seasonPoints: 100,
      recentPoints: undefined,
      since: undefined,
    })

    expect(summary.placeInRange).toBeCloseTo(0.5)
  })

  it('places nothing for a value that has never moved', () => {
    const summary = valueSummaryOf({
      marketValue: 1_000_000,
      changeDay: undefined,
      history: history([1_000_000, 1_000_000]),
      seasonPoints: 100,
      recentPoints: undefined,
      since: undefined,
    })

    expect(summary.placeInRange).toBeUndefined()
  })

  it('survives a history that has not landed', () => {
    const summary = valueSummaryOf({
      marketValue: 4_000_000,
      changeDay: -5_000,
      history: undefined,
      seasonPoints: 400,
      recentPoints: 80,
      since: undefined,
    })

    expect(summary.perPoint).toBe(10_000)
    expect(summary.perPointRecent).toBe(50_000)
    expect(summary.changeDay).toBe(-5_000)
    expect(summary.high).toBeUndefined()
  })
})
