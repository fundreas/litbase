import type { PlayerSeason } from '@/api/models'
import { appearancesOf } from '@/lib/playerCompare/season'
import type {
  Meeting,
  Pair,
  SharedMatchday,
  SharedSummary,
} from '@/lib/playerCompare/types'

/**
 * **The weekends they both played** — the *Gemeinsame Spieltage* card of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * Two season averages are two sums over two different sets of matches, and
 * comparing them quietly compares a player who missed the three easiest
 * fixtures of the autumn with one who did not. This card throws both of those
 * away and keeps only the matchdays **both** of them appeared on: same
 * weekend, same conditions, head to head, `7 : 4`.
 *
 * Where the two were in the *same fixture* — one defending against the other
 * — that is a genuine meeting and is listed separately. It is found on the
 * match id, which both players' histories carry, so there is no fixture list
 * to join against and no chance of pairing two different matches that happen
 * to share a matchday.
 */

/**
 * **Both seasons, intersected by matchday.**
 *
 * Only appearances count on either side, by the rule the rest of the page
 * follows: a matchday one of them spent on the bench is not a comparison, it
 * is one score and a blank.
 */
export function sharedMatchdaysOf(
  seasons: Pair<PlayerSeason | undefined>,
): SharedSummary {
  const byDay = seasons.map((season) => {
    const map = new Map<number, { points: number; matchId: string }>()
    for (const match of appearancesOf(season)) {
      map.set(match.day, { points: match.points ?? 0, matchId: match.matchId })
    }
    return map
  }) as Pair<Map<number, { points: number; matchId: string }>>

  const days: SharedMatchday[] = []
  const meetings: Meeting[] = []
  const wins: Pair<number> = [0, 0]
  let draws = 0
  let gap = 0

  for (const [day, left] of [...byDay[0].entries()].sort(
    (a, b) => a[0] - b[0],
  )) {
    const right = byDay[1].get(day)
    if (right === undefined) continue

    const points: Pair<number> = [left.points, right.points]
    days.push({ day, points })

    if (left.points > right.points) wins[0] += 1
    else if (right.points > left.points) wins[1] += 1
    else draws += 1

    gap += Math.abs(left.points - right.points)

    if (left.matchId === right.matchId) {
      meetings.push({ day, points, matchId: left.matchId })
    }
  }

  const summary: SharedSummary = { days, wins, draws, meetings }
  if (days.length > 0) summary.averageGap = gap / days.length
  return summary
}
