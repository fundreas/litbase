import type { MarketValueDay } from '@/api/models'
import type { ComparePoint, Pair } from '@/lib/playerCompare/types'

/**
 * **Two market-value histories on one axis** — the data behind the
 * *Marktwertverlauf* card of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * Two problems, and they are separate:
 *
 *  - **The dates do not line up.** Each series is daily, but one player may
 *    have entered the competition in January and the other two seasons ago,
 *    and the payload drops the days before a player had a value at all. So
 *    the two are joined on the **date**, every date either of them has, with
 *    the last known value carried forward for a side that has no entry that
 *    day. A side that has not started yet stays `undefined` and simply does
 *    not draw.
 *  - **The scales do not line up.** A 5 M defender and a 40 M striker on one
 *    axis is a flat line and a flat line eight times higher, which says
 *    nothing about either. {@link indexSeries} rebases each side to 100 at
 *    its own first day of the window, so what is drawn is *how much each has
 *    moved*, which is the comparison that was wanted. The absolute euros stay
 *    one toggle away, because sometimes the gap itself is the point.
 */

/** Where an indexed series starts. */
export const INDEX_BASE = 100

/**
 * **Both windows on a common date axis.**
 *
 * Forward-filled rather than interpolated: a market value is a step function —
 * it is stamped once a night and holds until the next run — so the honest
 * reading for a missing day is *the value still in force*, not a line drawn
 * through it.
 */
export function alignSeries(series: Pair<MarketValueDay[]>): ComparePoint[] {
  const dates = new Set<string>()
  for (const days of series) {
    for (const day of days) dates.add(day.date)
  }

  const byDate = series.map(
    (days) => new Map(days.map((day) => [day.date, day.value])),
  ) as Pair<Map<string, number>>

  const standing: Pair<number | undefined> = [undefined, undefined]

  return [...dates].sort().map((date) => {
    for (const side of [0, 1] as const) {
      const value = byDate[side].get(date)
      if (value !== undefined) standing[side] = value
    }
    return {
      date,
      values: [standing[0], standing[1]] satisfies Pair<number | undefined>,
    }
  })
}

/**
 * **Each side rebased to 100** at the first day it has a value in the window.
 *
 * Per side rather than per chart: the two are being compared on their *moves*,
 * and a shared base would simply be the absolute chart again with a different
 * unit on it. A side whose first value is nought — which the mapper already
 * filters out of a Kickbase history, but a filtered window could still produce
 * — is left out rather than divided by.
 */
export function indexSeries(points: ComparePoint[]): ComparePoint[] {
  const base: Pair<number | undefined> = [undefined, undefined]
  for (const point of points) {
    for (const side of [0, 1] as const) {
      const value = point.values[side]
      if (base[side] === undefined && value !== undefined && value > 0) {
        base[side] = value
      }
    }
  }

  return points.map((point) => ({
    date: point.date,
    values: [0, 1].map((side) => {
      const value = point.values[side as 0 | 1]
      const start = base[side as 0 | 1]
      if (value === undefined || start === undefined) return undefined
      return (value / start) * INDEX_BASE
    }) as Pair<number | undefined>,
  }))
}
