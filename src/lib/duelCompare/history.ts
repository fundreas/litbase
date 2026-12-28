import type { DuelResult } from '@/api/models'
import { FORM_LENGTH } from '@/components/ui/formDepth'
import type {
  DuelDay,
  DuelForm,
  DuelHead2Head,
  DuelMeeting,
  Pair,
  SideIndex,
} from '@/lib/duelCompare/types'

/**
 * **The two managers' season, as far as the standings can tell it** — every
 * earlier meeting of this pairing, and each one's recent run.
 *
 * The raw material is one {@link DuelDay} per past matchday, assembled by
 * [`useDuelHistory`](../../api/hooks/useDuelHistory.ts) from the very cache
 * entries the Matchcenter and a manager's season of duels already fill. Nothing
 * here touches the network; what it does is turn a list of matchdays into the
 * three things the cards ask for.
 *
 * **A matchday still being played is not a result.** Level at nought in the
 * third minute is not a draw — the same gate the manager page's duel strip, the
 * standings' outcome line and the manager page's season of duels all apply —
 * so an unfinished matchday carries no `result` and is counted in no record
 * and no average.
 */

/**
 * Every earlier meeting of these two, newest first, with what it adds up to.
 *
 * The record and the aggregate are read **from side 0**, which is the manager
 * on the left of the page header — the one rule the whole tab follows.
 *
 * `biggest` is the widest margin anybody won by, and it carries *whose* it
 * was: in a head-to-head that has gone both ways, the biggest result of the
 * season may well belong to the manager on the right, and a card that printed
 * the margin without the owner would read as a boast by the wrong man. Draws
 * are never it; a margin of nought is not a win.
 */
export function head2head(days: readonly DuelDay[]): DuelHead2Head {
  const meetings: DuelMeeting[] = []

  for (const day of days) {
    if (!day.isMeeting) continue
    const [left, right] = day.sides
    if (left === undefined || right === undefined) continue

    const meeting: DuelMeeting = {
      day: day.day,
      points: [left.points, right.points],
      margin: Math.abs(left.points - right.points),
    }
    if (day.isFinished) meeting.result = left.result
    meetings.push(meeting)
  }

  meetings.sort((a, b) => b.day - a.day)

  const record = { won: 0, drawn: 0, lost: 0 }
  const aggregate: Pair<number> = [0, 0]
  let biggest: DuelHead2Head['biggest']

  for (const meeting of meetings) {
    if (meeting.result === undefined) continue

    if (meeting.result === 'won') record.won += 1
    else if (meeting.result === 'drawn') record.drawn += 1
    else record.lost += 1

    aggregate[0] += meeting.points[0]
    aggregate[1] += meeting.points[1]

    if (meeting.result === 'drawn') continue
    if (biggest === undefined || meeting.margin > biggest.meeting.margin) {
      biggest = { meeting, side: meeting.result === 'won' ? 0 : 1 }
    }
  }

  return biggest === undefined
    ? { meetings, record, aggregate }
    : { meetings, record, aggregate, biggest }
}

/**
 * **One manager's last five duels**, newest first, and what they have averaged
 * per matchday.
 *
 * The run is over *every* duel they played, not only the ones against this
 * opponent: the question the strip answers is whether the man across the table
 * is in form, which the handful of meetings between the two cannot say.
 *
 * The average is taken over the same finished matchdays the marks come from —
 * including the ones they had no opponent for, because a bye still scored them
 * points. It is `undefined` before the first matchday is over rather than `0`,
 * which would claim a season of nothing.
 */
export function formOf(days: readonly DuelDay[], side: SideIndex): DuelForm {
  const played = days
    .filter((day) => day.isFinished && day.sides[side] !== undefined)
    .sort((a, b) => b.day - a.day)

  const results: DuelResult[] = []
  for (const day of played) {
    const result = day.sides[side]?.result
    if (result !== undefined) results.push(result)
    if (results.length === FORM_LENGTH) break
  }

  const total = played.reduce(
    (sum, day) => sum + (day.sides[side]?.points ?? 0),
    0,
  )

  return played.length === 0
    ? { results, count: 0 }
    : {
        results,
        count: played.length,
        averagePoints: Math.round(total / played.length),
      }
}
