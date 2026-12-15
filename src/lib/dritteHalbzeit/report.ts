import { ACTIVITY_PAGE_BUILDERS } from '@/lib/dritteHalbzeit/activityPages'
import { DUEL_PAGE_BUILDERS, duelsOf } from '@/lib/dritteHalbzeit/duelPages'
import { INSIGHT_PAGE_BUILDERS } from '@/lib/dritteHalbzeit/insightPages'
import { NONSENSE_PAGE_BUILDERS } from '@/lib/dritteHalbzeit/nonsensePages'
import { RANKING_PAGE_BUILDERS } from '@/lib/dritteHalbzeit/rankingPages'
import { serien } from '@/lib/dritteHalbzeit/streakPages'
import {
  activeManagers,
  average,
  managerFace,
  pointsLabel,
} from '@/lib/dritteHalbzeit/helpers'
import {
  PAGE_BUILDERS,
  anpfiff,
  glueckspilz,
  type PageBuilder,
} from '@/lib/dritteHalbzeit/pages'
import { siegerehrung } from '@/lib/dritteHalbzeit/siegerehrung'
import type {
  Report,
  ReportInput,
  ReportPage,
} from '@/lib/dritteHalbzeit/types'
import { placement, points as fmtPoints } from '@/lib/format'
import {
  GROUP_LIMIT,
  STORY_LENGTH,
  selectStory,
  shuffleKey,
} from '@/lib/story/order'

/**
 * **The whole story, from one matchday.**
 *
 * Pure: hand it a {@link ReportInput} and it hands back the pages in the order
 * they are played. No React, no network, no clock — which is what lets the
 * [tests](./report.test.ts) exercise every drop rule against a fixture instead
 * of against a league that happens to have the right weekend.
 *
 * ## How the running order is decided
 *
 * The catalogue is **far longer than the story on purpose** — around fifty
 * builders for about sixteen slots. The five rules that settle it — fixed
 * first and last page, a floor for the `fun` group, spotlight, then priority,
 * at most three per group, replayed in catalogue order — live in
 * [`selectStory`](../story/order.ts), which the
 * [Vorglühen](../vorgluehen/preview.ts) calls with its own catalogue.
 *
 * What it drops is not thrown away: `dropped` is the list *Alle Karten* shows
 * after the closing page, so every ranking a builder filled is one tap from
 * the story even when it lost the competition for a slot.
 *
 * ## Why two matchdays do not look the same
 *
 * Three things pull them apart, and only the third is deliberate machinery:
 * the **drop rules** (a weekend with no red card has no card page at all), the
 * **priorities** (which are computed from that weekend's numbers), and a
 * **tie-break seeded by the matchday** — {@link shuffleKey}, which is why a
 * quiet league does not get the same ten pages every week.
 *
 * ## Duel leagues
 *
 * In a duel league the opening page leads with the reader's own duel, the
 * [duel pages](./duelPages.ts) join the catalogue, and *Glückspilz und
 * Pechvogel* drops out: the narrowest gap in the matchday table is the
 * question a duel league answers with its pairings instead.
 *
 * **And the table means something else.** A duel league ranks by duel points,
 * with Kickbase points only as the tie-break, so every page about places,
 * gaps, leaders, neighbours or movement goes through
 * [`compareTable`](../story/standings.ts). Winning the matchday means winning
 * *your duel*; the highest score of the round is still an honour and no longer
 * the headline. Pages about scoring itself — points per million, the best
 * player, bench points, the nonsense tallies — stay on Kickbase points in
 * both kinds of league.
 */

/**
 * The length and the group cap, **and the four ordering rules**, now live in
 * [`lib/story/order.ts`](../story/order.ts) — the Vorglühen settles its own
 * running order with the same ones, and a selection rule that drifted between
 * the two stories would be a rule nobody could state. Re-exported here because
 * this is where the report's tests and docs have always looked for them.
 */
export { GROUP_LIMIT, STORY_LENGTH, shuffleKey }

export function buildReport(input: ReportInput): Report {
  const opening = openingPage(input)
  const closing = siegerehrung(input)

  const catalogue: PageBuilder[] = [
    ...PAGE_BUILDERS,
    ...INSIGHT_PAGE_BUILDERS,
    ...RANKING_PAGE_BUILDERS,
    serien,
    ...NONSENSE_PAGE_BUILDERS,
    ...ACTIVITY_PAGE_BUILDERS,
    ...(input.isDuelMode ? DUEL_PAGE_BUILDERS : [glueckspilz]),
  ]

  const built = catalogue
    .map((builder) => builder(input))
    .filter((page): page is ReportPage => page !== null)

  const { pages, dropped, droppedCount } = selectStory({
    opening,
    closing,
    candidates: built,
    seed: input.day,
  })

  return { day: input.day, pages, dropped, droppedCount }
}

/**
 * The reader's own matchday — as a duel where the league plays them.
 *
 * The ordinary opening is [`anpfiff`](./pages.ts). In a duel league the
 * **result** is the thing that happened to the reader that weekend, and the
 * matchday place is a footnote to it, so the two swap round: the duel becomes
 * the page and the place becomes a line on it.
 */
function openingPage(input: ReportInput): ReportPage | null {
  const plain = anpfiff(input)
  if (!input.isDuelMode || input.viewerId === undefined) return plain

  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return plain

  const duel = duelsOf(input).find(
    (pair) => pair.a.id === me.id || pair.b.id === me.id,
  )
  if (duel === undefined) return plain

  const opponent = duel.a.id === me.id ? duel.b : duel.a
  const won = me.points > opponent.points
  const drawn = me.points === opponent.points
  const played = activeManagers(input)
  const mean = average(played.map((manager) => manager.points))

  return {
    id: 'anpfiff',
    shape: 'duo',
    scope: 'me',
    group: 'opening',
    emoji: '⚽️',
    tone: 'grass',
    priority: 100,
    kicker: `${String(input.day)}. Spieltag`,
    title: drawn
      ? 'Unentschieden'
      : won
        ? 'Du hast gewonnen'
        : 'Du hast verloren',
    left: {
      face: managerFace(me),
      figure: { value: me.points, format: 'points', animate: true },
      label: 'Du',
      verdict: drawn ? 'draw' : won ? 'win' : 'loss',
    },
    right: {
      face: managerFace(opponent),
      figure: { value: opponent.points, format: 'points', animate: true },
      label: 'Gegner',
      verdict: drawn ? 'draw' : won ? 'loss' : 'win',
    },
    middle: drawn
      ? 'punktgleich'
      : `${fmtPoints(Math.abs(me.points - opponent.points))} Pkt`,
    lines: [
      ...(me.placement > 0
        ? [
            {
              label: 'Platz am Spieltag',
              value: `${placement(me.placement)} von ${String(played.length)}`,
            },
          ]
        : []),
      ...(mean === undefined
        ? []
        : [
            {
              label: 'Schnitt der Liga',
              value: pointsLabel(mean),
            },
          ]),
      ...(me.duel?.placement === undefined
        ? []
        : [
            {
              label: 'In der Duell-Tabelle',
              value: placement(me.duel.placement),
            },
          ]),
    ],
  }
}
