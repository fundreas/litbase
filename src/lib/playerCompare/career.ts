import type { PlayerSeason } from '@/api/models'
import type { CareerSeason, CareerSummary } from '@/lib/playerCompare/types'

/**
 * **Everything before this season** — the *Karriere* card of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * The performance payload is the app's largest, and it carries a decade: a
 * twelve-season career runs to about 110 kB. The page is fetching it anyway
 * for the form strip and the consistency card, so the career costs nothing
 * extra — which is the only reason a card this far down the page exists at
 * all.
 *
 * **Seasons he did not play are dropped.** A `0` average against a season
 * label reads as a terrible year rather than as a year spent somewhere
 * Kickbase does not cover, and the second is far more often the truth.
 */

/**
 * The career, newest first, with the average across all of it and the best
 * season by that measure.
 *
 * `seasons` arrives newest-first from
 * [`usePlayerPerformance`](../../api/hooks/usePlayer.ts), and the order is
 * kept: a career is read from where somebody is now backwards.
 */
export function careerOf(seasons: PlayerSeason[] | undefined): CareerSummary {
  const played: CareerSeason[] = (seasons ?? [])
    .filter((season) => season.appearances > 0)
    .map((season) => ({
      id: season.id,
      label: season.label,
      appearances: season.appearances,
      totalPoints: season.totalPoints,
      average: season.totalPoints / season.appearances,
    }))

  const summary: CareerSummary = { seasons: played }
  if (played.length === 0) return summary

  const appearances = played.reduce(
    (sum, season) => sum + season.appearances,
    0,
  )
  const points = played.reduce((sum, season) => sum + season.totalPoints, 0)
  summary.average = points / appearances

  summary.best = played.reduce((best, season) =>
    season.average > best.average ? season : best,
  )

  return summary
}
