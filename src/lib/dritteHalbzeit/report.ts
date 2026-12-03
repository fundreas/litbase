import { DUEL_PAGE_BUILDERS, duelsOf } from '@/lib/dritteHalbzeit/duelPages'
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
 * The catalogue is **longer than the story on purpose** — around thirty
 * builders for about ten slots. Three rules settle it:
 *
 *  1. **The first and last page are fixed.** The report opens on the reader's
 *     own matchday and closes on the honours, because a story needs a way in
 *     and a curtain.
 *  2. **Everything else competes on `priority`**, which each builder raises
 *     for itself when its numbers are striking or when the reader is at one
 *     end of its ranking. A page nobody would read is not merely last, it is
 *     out.
 *  3. **What survives is replayed in catalogue order**, not in priority order.
 *     Priority decides *whether* a page is in; the catalogue decides *where*,
 *     so the story still runs from the reader outwards to the league and the
 *     sequence does not reshuffle itself from one matchday to the next.
 *
 * A builder that cannot fill its page returns `null` and never reaches the
 * competition at all — see [pages.ts](./pages.ts).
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

export function buildReport(input: ReportInput): Report {
  const opening = openingPage(input)
  const closing = siegerehrung(input)

  const catalogue: PageBuilder[] = input.isDuelMode
    ? [...PAGE_BUILDERS, ...DUEL_PAGE_BUILDERS]
    : [...PAGE_BUILDERS, glueckspilz]

  const built = catalogue
    .map((builder) => builder(input))
    .filter((page): page is ReportPage => page !== null)

  const slots = Math.max(
    0,
    STORY_LENGTH - (opening === null ? 0 : 1) - (closing === null ? 0 : 1),
  )

  const chosen = new Set(
    [...built]
      .sort((left, right) => right.priority - left.priority)
      .slice(0, slots)
      .map((page) => page.id),
  )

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
