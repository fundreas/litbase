import { didPlay, type PlayerMatch, type PlayerSeason } from '@/api/models'
import type { SeasonSummary, VenueSplit } from '@/lib/playerCompare/types'

/**
 * **What one player's season adds up to** — the arithmetic behind the *Saison*
 * and *Heim und Auswärts* cards of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * Pure, and tested in `season.test.ts`, for the reason the duel's own
 * derivations are: a page of comparisons is a page of divisions, and a
 * division written inside JSX is one nobody can check.
 *
 * ## The one rule about appearances
 *
 * Every figure here is taken over the matches the player was **actually on the
 * pitch for** — {@link didPlay} — and never over the club's whole fixture
 * list. Kickbase reports no points at all for a match somebody sat out (the
 * mapper leaves `points` `undefined` rather than writing a nought), so
 * averaging over the fixtures would quietly divide a substitute's season by
 * the number of weekends in it.
 *
 * The one deliberate exception is {@link SeasonSummary.possible}, the
 * denominator of *how often does he start*: that question is about the whole
 * season, and a player who misses six weeks injured should be marked down for
 * it rather than measured only over the games he was fit for.
 */

/** 90 minutes, the unit *Punkte pro 90* is quoted in. */
const FULL_MATCH = 90

/** A season nobody has played a minute of. */
const EMPTY: SeasonSummary = {
  appearances: 0,
  minutes: 0,
  starts: 0,
  possible: 0,
}

/** The appearances of a season, in matchday order. */
export function appearancesOf(season: PlayerSeason | undefined): PlayerMatch[] {
  return (season?.matches ?? []).filter((match) => didPlay(match.role))
}

/**
 * **A season reduced to six figures**: points, appearances, the average,
 * minutes, points per 90 and the share of matchdays started.
 *
 * `totalPoints` is `undefined` for a player with no appearances rather than
 * `0`, which is what makes the card draw a dash — the page's standing rule
 * that an unknown figure is never spelled as a nought.
 *
 * **A start is a start, however it ended.** Both `started` and
 * `substitutedOff` count: he was in the eleven when the whistle went, which is
 * the whole question *wie oft steht er drin* asks. A substitute who came on
 * and was taken off again is not one.
 */
export function seasonSummaryOf(
  season: PlayerSeason | undefined,
): SeasonSummary {
  if (season === undefined) return EMPTY

  const played = appearancesOf(season)
  const minutes = played.reduce((sum, match) => sum + match.minutes, 0)
  const starts = played.filter(
    (match) => match.role === 'started' || match.role === 'substitutedOff',
  ).length
  const possible = season.matches.filter((match) => match.isFinished).length

  const summary: SeasonSummary = {
    appearances: played.length,
    minutes,
    starts,
    possible,
  }

  if (played.length > 0) {
    const total = played.reduce((sum, match) => sum + (match.points ?? 0), 0)
    summary.totalPoints = total
    summary.average = total / played.length
    if (minutes > 0) summary.pointsPer90 = total / (minutes / FULL_MATCH)
  }

  if (possible > 0) summary.startShare = starts / possible

  return summary
}

/**
 * **Home against away**, averaged over the appearances at each.
 *
 * The counts travel with the averages because without them the figures lie by
 * omission: 180 at home off one match is not a fact about anybody, and the
 * card prints *n Spiele* behind each half so the reader can discount it
 * themselves rather than being protected from it by a threshold nobody can
 * see.
 */
export function venueSplitOf(season: PlayerSeason | undefined): VenueSplit {
  const played = appearancesOf(season)

  const half = (isHome: boolean) => {
    const matches = played.filter((match) => match.isHome === isHome)
    if (matches.length === 0) return { appearances: 0 }
    const total = matches.reduce((sum, match) => sum + (match.points ?? 0), 0)
    return { appearances: matches.length, average: total / matches.length }
  }

  return { home: half(true), away: half(false) }
}
