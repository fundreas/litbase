import { selectStory } from '@/lib/story/order'
import { dasWiegen, favoritensturz, topduell } from '@/lib/vorgluehen/duelPages'
import { orakel, orakelDuelle, prognose } from '@/lib/vorgluehen/fixedPages'
import {
  geisterelf,
  kaderumbau,
  kanonenfutter,
  klumpenrisiko,
  neuInDerElf,
  serienAufDemSpiel,
  teuersteBank,
} from '@/lib/vorgluehen/funPages'
import {
  kriegskasse,
  linienVorschau,
  rekordjagd,
} from '@/lib/vorgluehen/insightPages'
import {
  angstgegner,
  bankDilemma,
  debuetanten,
  deinSpielplan,
  deinTipp,
  eigenbeschuss,
  formbarometer,
  fruehstarter,
  inReichweite,
  lazarett,
  ligaSetztAuf,
  lueckenImKader,
  mauerbluemchen,
  protzUndUnderdog,
  spielDerLiga,
  tabellenrechner,
  vereinsbrilleVorab,
  wackelkandidaten,
} from '@/lib/vorgluehen/pages'
import type {
  Preview,
  PreviewBuilder,
  PreviewInput,
  PreviewPage,
} from '@/lib/vorgluehen/types'

/**
 * **The whole story, from one matchday that has not been played.**
 *
 * Pure: hand it a {@link PreviewInput} and it hands back the pages in the
 * order they are played. No React, no network, no clock — which is what lets
 * [the tests](./preview.test.ts) exercise every drop rule against a
 * hand-written league rather than against a weekend that happens to have the
 * right shape.
 *
 * The running order is [`selectStory`](../story/order.ts), the same five rules
 * the [Dritte Halbzeit](../dritteHalbzeit/report.ts) settles its own catalogue
 * with: fixed first and last page, a floor for the `fun` group, spotlight,
 * then priority, at most three per group, replayed in catalogue order.
 *
 * What it drops is not thrown away: `dropped` is the list *Alle Karten* shows
 * after the Orakel, so a page that lost the competition for a slot is one tap
 * from the story.
 *
 * **In a duel league the table means duel points**, with Kickbase points as
 * the tie-break, so every page here about places, gaps, neighbours, form or
 * favourites goes through [`compareTable`](../story/standings.ts). Pages about
 * the forecast itself stay on Kickbase points: that is what the model
 * predicts.
 *
 * ## What is fixed
 *
 * *Die Prognose* opens and *Das Orakel* closes — in a duel league the Orakel
 * becomes the five predicted results instead of the predicted table, because
 * that is what the weekend actually decides there.
 *
 * ## When there is nothing to forecast
 *
 * A competition the [pointcast](../../../docs/pointcast.md) run does not cover
 * — anything but Bundesliga — has no `xP` for anybody, and nine of the pages
 * drop out on their own. The opening page becomes a plain *Dein Spieltag* and
 * the story runs on what is left. Below {@link MINIMUM_PAGES} the card on the
 * [Dritte Halbzeit page](../../pages/DritteHalbzeitPage.tsx) says so rather
 * than opening a story three pages long.
 */

/**
 * The fewest pages worth calling a story.
 *
 * Four, which is the opening, the closing and two things that are actually
 * about this weekend. Below it the reader has swiped past the whole thing
 * before they have worked out what it was.
 */
export const MINIMUM_PAGES = 4

/**
 * **The running order** — the reader's own weekend first, then the league,
 * with the pub pages mixed in rather than stacked at the end.
 *
 * Membership is decided by priority and spotlight; this list decides
 * position. It is written out by hand, rather than as one file's catalogue
 * after another's, because the old concatenation opened every story on
 * *Lücken im Kader*, *Bank-Dilemma* and *Wackelkandidaten* — three rust
 * coloured problem pages in a row — and closed it on a block of `fun`. So the
 * reader's pages alternate a problem with something to look forward to, and
 * the league's alternate the field colours.
 *
 * In a duel league the duel's three pages come straight after the reader's
 * own: the weigh-in is the reader's weekend there.
 */
export function catalogueFor(input: PreviewInput): PreviewBuilder[] {
  return [
    // The reader.
    lueckenImKader,
    deinSpielplan,
    wackelkandidaten,
    inReichweite,
    angstgegner,
    bankDilemma,
    deinTipp,
    eigenbeschuss,
    // The duel, where there is one.
    ...(input.isDuelMode ? [dasWiegen, topduell, favoritensturz] : []),
    // The league, and the pub.
    tabellenrechner,
    fruehstarter,
    lazarett,
    spielDerLiga,
    rekordjagd,
    formbarometer,
    geisterelf,
    debuetanten,
    linienVorschau,
    kriegskasse,
    kanonenfutter,
    ligaSetztAuf,
    teuersteBank,
    mauerbluemchen,
    klumpenrisiko,
    protzUndUnderdog,
    serienAufDemSpiel,
    kaderumbau,
    vereinsbrilleVorab,
    neuInDerElf,
  ]
}

export function buildPreview(input: PreviewInput): Preview {
  const opening = prognose(input)
  const closing = input.isDuelMode
    ? (orakelDuelle(input) ?? orakel(input))
    : orakel(input)

  const catalogue = catalogueFor(input)

  const built = catalogue
    .map((builder) => builder(input))
    .filter((page): page is PreviewPage => page !== null)

  const { pages, dropped, droppedCount } = selectStory({
    opening,
    closing,
    candidates: built,
    seed: input.day,
  })

  return {
    day: input.day,
    pages: spreadTones(pages),
    dropped,
    droppedCount,
  }
}

/** How far ahead a page may be pulled to break up two of one colour. */
const SPREAD_LOOKAHEAD = 2

/**
 * **No two pages of one colour in a row, where a near neighbour can help.**
 *
 * The catalogue order already alternates, but which pages survive changes
 * every week, and a weekend where the three survivors between two blue pages
 * dropped out puts three rust-coloured ones together. So the selected middle
 * is walked once: when the next page wears the same colour as the last one,
 * the first page within {@link SPREAD_LOOKAHEAD} that does not is pulled
 * forward. The fixed first and last pages never move, and no page moves more
 * than two places — the reader-first order survives.
 */
export function spreadTones<T extends { tone: string }>(pages: T[]): T[] {
  if (pages.length <= 3) return pages
  const first = pages[0] as T
  const last = pages.at(-1) as T
  const pool = pages.slice(1, -1)
  const out: T[] = [first]
  while (pool.length > 0) {
    const previous = out.at(-1)?.tone
    let index = pool.findIndex(
      (page, position) =>
        position <= SPREAD_LOOKAHEAD && page.tone !== previous,
    )
    if (index < 0) index = 0
    out.push(...pool.splice(index, 1))
  }
  out.push(last)
  return out
}

/** Is this story worth opening? See {@link MINIMUM_PAGES}. */
export function isReady(preview: Preview): boolean {
  return preview.pages.length >= MINIMUM_PAGES
}
