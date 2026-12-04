import { DUEL_PAGE_BUILDERS, duelsOf } from '@/lib/dritteHalbzeit/duelPages'
import { INSIGHT_PAGE_BUILDERS } from '@/lib/dritteHalbzeit/insightPages'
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
  siegerehrung,
  type PageBuilder,
} from '@/lib/dritteHalbzeit/pages'
import type {
  PageGroup,
  Report,
  ReportInput,
  ReportPage,
} from '@/lib/dritteHalbzeit/types'
import { placement, points as fmtPoints } from '@/lib/format'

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
 * The catalogue is **far longer than the story on purpose** — around forty
 * builders for about ten slots. Four rules settle it:
 *
 *  1. **The first and last page are fixed.** The report opens on the reader's
 *     own matchday and closes on the honours, because a story needs a way in
 *     and a curtain. Neither competes and neither counts against a group.
 *  2. **Spotlit pages come first.** A builder sets
 *     {@link PageBase.spotlight} when *the reader* is at one end of its
 *     ranking — top or bottom, hero or culprit. A report is theirs, and a
 *     league-wide table they sit in the middle of is the page they tap past.
 *  3. **Then priority**, which each builder raises for itself when its numbers
 *     are striking. A page nobody would read is not merely last, it is out.
 *  4. **At most two pages from any one group.** Without this a league with
 *     busy breakdowns produces five event tallies in a row: the same question
 *     with a different number on it five times. The cap is what makes a report
 *     *a report* rather than a category dump — see {@link PageGroup}.
 *
 * What survives is then replayed in **catalogue order**, not in the order it
 * was picked. Priority decides *whether* a page is in; the catalogue decides
 * *where*, so the story still runs from the reader outwards to the league.
 *
 * ## Why two matchdays do not look the same
 *
 * Three things pull them apart, and only the third is deliberate machinery:
 * the **drop rules** (a weekend with no red card has no card page at all), the
 * **priorities** (which are computed from that weekend's numbers), and a
 * **tie-break seeded by the matchday**. The last one matters more than it
 * sounds: a mid-table reader in a quiet league can leave a dozen pages sitting
 * on identical priorities, and a stable sort would then serve the same ten
 * every week. {@link shuffleKey} breaks those ties differently for each
 * matchday — deterministically, so the same matchday always replays the same
 * story, and purely, so the tests can assert it.
 *
 * ## Duel leagues
 *
 * In a duel league the opening page leads with the reader's own duel, the
 * [six duel pages](./duelPages.ts) join the catalogue, and *Glückspilz und
 * Pechvogel* drops out: the narrowest gap in the matchday table is the
 * question a duel league answers with its pairings instead.
 */

/** How many pages the story aims at. Two of them are the fixed ones. */
export const STORY_LENGTH = 10

/**
 * How many pages one {@link PageGroup} may contribute.
 *
 * Two, which is enough for a group to make its point twice and not enough for
 * it to become the report.
 */
export const GROUP_LIMIT = 2

export function buildReport(input: ReportInput): Report {
  const opening = openingPage(input)
  const closing = siegerehrung(input)

  const catalogue: PageBuilder[] = [
    ...PAGE_BUILDERS,
    ...INSIGHT_PAGE_BUILDERS,
    ...(input.isDuelMode ? DUEL_PAGE_BUILDERS : [glueckspilz]),
  ]

  const built = catalogue
    .map((builder) => builder(input))
    .filter((page): page is ReportPage => page !== null)

  const slots = Math.max(
    0,
    STORY_LENGTH - (opening === null ? 0 : 1) - (closing === null ? 0 : 1),
  )

  const ranked = [...built].sort((left, right) => {
    const spotlight =
      Number(right.spotlight === true) - Number(left.spotlight === true)
    if (spotlight !== 0) return spotlight
    if (right.priority !== left.priority) return right.priority - left.priority
    return shuffleKey(left.id, input.day) - shuffleKey(right.id, input.day)
  })

  const chosen = new Set<string>()
  const perGroup = new Map<PageGroup, number>()
  for (const page of ranked) {
    if (chosen.size >= slots) break
    const used = perGroup.get(page.group) ?? 0
    if (used >= GROUP_LIMIT) continue
    perGroup.set(page.group, used + 1)
    chosen.add(page.id)
  }

  const middle = built.filter((page) => chosen.has(page.id))

  return {
    day: input.day,
    pages: [
      ...(opening === null ? [] : [opening]),
      ...middle,
      ...(closing === null ? [] : [closing]),
    ],
    droppedCount: built.length - middle.length,
  }
}

/**
 * **A deterministic shuffle, seeded by the matchday.**
 *
 * Not randomness: the same page on the same matchday always gets the same
 * number, so a report replays identically and the tests can pin it. What it
 * does is make *different* matchdays order their tied pages differently,
 * which is the whole reason two quiet weekends do not produce the same ten
 * pages.
 *
 * An FNV-style mix over the page id and the day — small, pure, and good
 * enough for breaking ties between a few dozen strings.
 */
export function shuffleKey(id: string, day: number): number {
  let hash = 0x811c9dc5 ^ (day * 0x01000193)
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % 100_000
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
