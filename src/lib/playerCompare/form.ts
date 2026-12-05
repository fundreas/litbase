import { didPlay, type PlayerSeason } from '@/api/models'
import type { FormSummary } from '@/lib/playerCompare/types'

/**
 * **The last few matchdays, for both players on the same axis** — the *Form*
 * card of the [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * The whole difficulty is that two players do not share a fixture list. They
 * do share a **matchday number**: the Bundesliga plays them in lockstep, so
 * matchday 12 is the same weekend for everyone. {@link recentMatchdays} picks
 * the numbers once, for both players together, and {@link formOf} answers for
 * one player over exactly those — which is what makes the two strips line up
 * column by column instead of merely being the same length.
 *
 * A matchday a player did not appear on is `undefined`, never nought. The
 * strip draws it as a gap; a nought would say he played and scored nothing,
 * and on a five-column strip that is the difference between an injury and a
 * disaster.
 */

/** How many matchdays the strip covers. */
export const FORM_MATCHDAYS = 5

/**
 * How far the recent average has to be off the season's before the card calls
 * it a direction.
 *
 * Relative rather than absolute, because the same ten points mean something
 * different to a 40-point defender and a 140-point striker. A tenth is roughly
 * where the move stops being noise over five matches.
 */
const FORM_BAND = 0.1

/**
 * **The matchdays the strips cover** — the newest `count` that either player's
 * club has actually finished.
 *
 * The union of the two fixture lists rather than one player's: a club with a
 * match in hand would otherwise shift its column against the other's. Only
 * finished matchdays count — a fixture still to come has no score to show and
 * would spend a column of five on an empty one.
 */
export function recentMatchdays(
  seasons: Array<PlayerSeason | undefined>,
  count: number = FORM_MATCHDAYS,
): number[] {
  const days = new Set<number>()
  for (const season of seasons) {
    for (const match of season?.matches ?? []) {
      if (match.isFinished) days.add(match.day)
    }
  }
  return [...days].sort((a, b) => a - b).slice(-count)
}

/**
 * **One player over those matchdays**, plus what it says about his form.
 *
 * `seasonAverage` is handed in rather than recomputed: the *Saison* card has
 * already worked it out, and the one thing worse than two averages on a page
 * is two averages that disagree.
 */
export function formOf(
  season: PlayerSeason | undefined,
  days: number[],
  seasonAverage: number | undefined,
): FormSummary {
  const byDay = new Map<number, number | undefined>()
  for (const match of season?.matches ?? []) {
    if (didPlay(match.role)) byDay.set(match.day, match.points ?? 0)
  }

  const points = days.map((day) => byDay.get(day))
  const scored = points.filter((value): value is number => value !== undefined)

  const summary: FormSummary = {
    points,
    appearances: scored.length,
    trend: 'unknown',
  }

  if (scored.length === 0) return summary

  const average = scored.reduce((sum, value) => sum + value, 0) / scored.length
  summary.average = average

  if (seasonAverage === undefined || seasonAverage <= 0) return summary

  const ratio = average / seasonAverage - 1
  summary.trend =
    ratio > FORM_BAND ? 'up' : ratio < -FORM_BAND ? 'down' : 'flat'

  return summary
}
