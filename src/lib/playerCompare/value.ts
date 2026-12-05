import type { MarketValueDay, MarketValueHistory } from '@/api/models'
import type { ValueSummary } from '@/lib/playerCompare/types'

/**
 * **What a player costs against what he returns** — the *Preis-Leistung* card
 * of the [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * The one figure on the page that puts a 5 M defender next to a 40 M striker
 * and says which is the better **buy**: euros per point. Lower is better,
 * which is why the card marks the row by meaning rather than by magnitude —
 * see `lowerIsBetter` on [`MirrorRow`](../../components/compare/CompareCard.tsx).
 */

/** The windows the card reports a move over, in days. */
const WEEK = 7
const MONTH = 30

/**
 * **Euros per point**, or `undefined` where the division is not a fact.
 *
 * A total of nought or less gets no figure at all. Dividing by it is either
 * infinite or negative, and a negative *price per point* reads as a bargain
 * when it means the opposite.
 */
export function perPointOf(
  marketValue: number | undefined,
  points: number | undefined,
): number | undefined {
  if (marketValue === undefined || points === undefined) return undefined
  return points > 0 ? marketValue / points : undefined
}

/**
 * **One player's money, read five ways**: the value, what a point of his
 * costs, how the value has moved over a day, a week and a month, and where it
 * stands between his own season low and high.
 *
 * `since` cuts the high and the low to the **running season**, which is what
 * makes them a statement about this campaign rather than about a summer
 * eighteen months ago that the 365-day payload still remembers. Without it —
 * a schedule that has not landed yet — the whole year is used, and the card
 * says so in its hint.
 *
 * The week and the month are read by **index**, not by date arithmetic: the
 * payload is one entry per day with the pre-competition placeholders already
 * stripped, so the seventh entry back is a week ago. A player whose series is
 * shorter than the window simply has no figure, which is the honest answer for
 * somebody who arrived three days ago.
 */
export function valueSummaryOf({
  marketValue,
  changeDay,
  history,
  seasonPoints,
  recentPoints,
  since,
}: {
  marketValue: number | undefined
  /** Kickbase's own overnight figure (`tfhmvt`), which no history can give. */
  changeDay: number | undefined
  history: MarketValueHistory | undefined
  /** His season total, for the headline ratio. */
  seasonPoints: number | undefined
  /** His points over the matchdays the form strip covers. */
  recentPoints: number | undefined
  /** Season start as an epoch milli — see `seasonStart` in `models.ts`. */
  since: number | undefined
}): ValueSummary {
  const summary: ValueSummary = {}

  if (marketValue !== undefined) summary.marketValue = marketValue
  if (changeDay !== undefined) summary.changeDay = changeDay

  const perPoint = perPointOf(marketValue, seasonPoints)
  if (perPoint !== undefined) summary.perPoint = perPoint
  const perPointRecent = perPointOf(marketValue, recentPoints)
  if (perPointRecent !== undefined) summary.perPointRecent = perPointRecent

  const days = history?.days ?? []
  const latest = days[days.length - 1]
  if (latest === undefined) return summary

  const changeOver = (window: number) => {
    const earlier = days[days.length - 1 - window]
    return earlier === undefined ? undefined : latest.value - earlier.value
  }

  const week = changeOver(WEEK)
  if (week !== undefined) summary.changeWeek = week
  const month = changeOver(MONTH)
  if (month !== undefined) summary.changeMonth = month

  const window =
    since === undefined ? days : days.filter((day) => day.timestamp >= since)
  const { high, low } = extremesOf(window.length === 0 ? days : window)
  if (high !== undefined) summary.high = high
  if (low !== undefined) summary.low = low

  // Where today sits in that range. A flat series has no range to place it
  // in, and claiming "at his high" for a player who has never moved would be
  // reading a straight line as an achievement.
  const current = marketValue ?? latest.value
  if (high !== undefined && low !== undefined && high.value > low.value) {
    summary.placeInRange = Math.min(
      1,
      Math.max(0, (current - low.value) / (high.value - low.value)),
    )
  }

  return summary
}

/** The highest and the lowest day of a series. */
function extremesOf(days: MarketValueDay[]): {
  high?: MarketValueDay
  low?: MarketValueDay
} {
  let high: MarketValueDay | undefined
  let low: MarketValueDay | undefined
  for (const day of days) {
    if (high === undefined || day.value > high.value) high = day
    if (low === undefined || day.value < low.value) low = day
  }
  return { high, low }
}
