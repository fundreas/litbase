import type { AnyStoryPage, Face, Figure } from '@/lib/story/types'

/**
 * **The pure half of sharing a card** — see
 * [the docs](../../../docs/pages/dritte-halbzeit.md#teilen).
 *
 * Everything in here is a function of its arguments: the file name, the URL a
 * portrait is fetched from for the export, which page the exporter has to
 * draw, and which of the three ways of handing the image over is open. The
 * impure half — a canvas, a clipboard, a share sheet — lives next to the
 * player in [`components/dritte/`](../../components/dritte/), and this file is
 * what the tests can reach without a browser.
 *
 * It takes an {@link AnyStoryPage} rather than a `ReportPage`, because
 * [Vorglühen](../../../docs/pages/vorgluehen.md) shares its cards through the
 * same path and a page is a page to all of this.
 */

/* -------------------------------------------------------------------------- */
/* The file                                                                   */
/* -------------------------------------------------------------------------- */

/** Everything but letters, digits and a dash becomes one dash. */
function slug(value: string): string {
  return (
    value
      .toLowerCase()
      // The league names in this app are German, and a share sheet's file name
      // is read by a human, not parsed — so the umlauts are spelled out rather
      // than dropped, which would turn "Münster" into "mnster".
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      // NFD then drop the combining marks, so an accent becomes the letter
      // under it rather than a dash.
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  )
}

/**
 * What the image is called when it lands in a chat or a downloads folder.
 *
 * `dritte-halbzeit-sunday-league-11-spieltag-held-und-depp.png`: the feature,
 * the league, the matchday, the page. A reader who shared three cards of the
 * same weekend has three different names, which is the whole requirement — a
 * phone that is handed `image.png` twice silently keeps one of them.
 */
export function shareFileName({
  day,
  leagueName,
  pageTitle,
  story = 'dritte-halbzeit',
  dayPart,
}: {
  day: number
  leagueName?: string
  pageTitle: string
  /**
   * The matchday as the file name spells it. Defaults to `11-spieltag`; the
   * [Saison-Wrapped](../story/identity.ts) hands in `bis-spieltag-11`.
   */
  dayPart?: string
  /**
   * Which story the card came out of, as the file name's first word. Defaults
   * to the report, because it was the only story when this was written and the
   * name it produces is the one already in people's chats.
   */
  story?: string
}): string {
  const parts = [
    story,
    leagueName === undefined ? '' : slug(leagueName),
    dayPart ?? `${String(day)}-spieltag`,
    slug(pageTitle),
  ].filter((part) => part !== '')
  return `${parts.join('-')}.png`
}

/* -------------------------------------------------------------------------- */
/* The images                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * **Where the exporter fetches a portrait from.**
 *
 * On screen every face comes straight off `kickbase.b-cdn.net`, which is the
 * right thing and costs the proxy nothing. For the *export* it cannot: the CDN
 * sends no `Access-Control-Allow-Origin` (verified 2026-12-04), so a `fetch`
 * of it fails and an `<img>` of it taints the canvas — either way the card
 * cannot become a PNG. So the export, and only the export, goes through
 * `/kb-cdn/` on our own proxy; see
 * [infrastructure](../../../docs/infrastructure.md#configuration).
 *
 * Three kinds of value arrive here, because the Kickbase payloads are
 * inconsistent in exactly one way: a CDN-relative path (`content/file/….png`,
 * the common case), an absolute CDN URL, and an absolute URL somewhere else
 * entirely (the login user's `profile`). The first two are rewritten; the
 * third is handed back untouched, and if it turns out to send no CORS headers
 * either the fetch fails and the face falls back to its initials, which is the
 * contract everywhere in here.
 */
export function exportImageUrl(
  src: string,
  {
    cdnBaseUrl,
    cdnExportBaseUrl,
  }: { cdnBaseUrl: string; cdnExportBaseUrl: string },
): string {
  if (src.startsWith(`${cdnBaseUrl}/`)) {
    return `${cdnExportBaseUrl}/${src.slice(cdnBaseUrl.length + 1)}`
  }
  if (src.startsWith('http://') || src.startsWith('https://')) return src
  return `${cdnExportBaseUrl}/${src.replace(/^\/+/, '')}`
}

/** Every face on a page, in the order they are drawn. */
function facesOf(page: AnyStoryPage): Face[] {
  switch (page.shape) {
    case 'stat':
      return [
        ...(page.face === undefined ? [] : [page.face]),
        ...(page.runnersUp?.rows ?? []).map((row) => row.face),
      ]
    case 'duo':
      return [page.left.face, page.right.face]
    case 'rank':
      return page.rows.map((row) => row.face)
    case 'leaderboard':
      return [page.leader.face, ...page.rows.map((row) => row.face)]
    case 'tally':
      return page.worst === undefined ? [] : [page.worst.face]
    case 'finale':
      return page.titles.map((entry) => entry.face)
    // *Alle Karten* is a list of page titles — no faces, and it is never
    // offered for sharing anyway.
    case 'index':
      return []
    case 'lineup':
      return [
        ...page.rows.flatMap((row) => row.slots.map((slot) => slot.face)),
        ...(page.out?.rows ?? []).map((row) => row.face),
      ]
  }
}

/**
 * The distinct image references a page needs, so the exporter can fetch each
 * one once. A league's twelve rows routinely name the same crest four times.
 */
export function pageImageSources(page: AnyStoryPage): string[] {
  const seen = new Set<string>()
  for (const face of facesOf(page)) {
    if (face.image !== undefined && face.image !== '') seen.add(face.image)
  }
  return [...seen]
}

/* -------------------------------------------------------------------------- */
/* The page, frozen                                                           */
/* -------------------------------------------------------------------------- */

function freezeFigure(figure: Figure): Figure {
  return figure.animate === true ? { ...figure, animate: false } : figure
}

/**
 * **The page as it looks when it has finished arriving.**
 *
 * The one piece of motion on a page is the big figure counting up to its
 * value, and a snapshot taken mid-count is a picture of a number that was
 * never true. Rather than wait out the animation in the exporter — which would
 * tie the export's timing to a duration constant in a component — the exported
 * copy is built from a page whose figures simply do not animate.
 *
 * Everything else about the page is untouched, so the image is the card.
 */
export function freezePage<TPage extends AnyStoryPage>(page: TPage): TPage {
  switch (page.shape) {
    case 'stat':
    case 'lineup': {
      const figure = freezeFigure(page.figure)
      return figure === page.figure ? page : { ...page, figure }
    }
    // Ten rows at most, so it never needs the cap a ranking does.
    case 'leaderboard': {
      const figure = freezeFigure(page.leader.figure)
      return figure === page.leader.figure
        ? page
        : { ...page, leader: { ...page.leader, figure } }
    }
    case 'rank': {
      const capped = capRows(page)
      if (capped.figure === undefined) return capped as TPage
      const figure = freezeFigure(capped.figure)
      return (
        figure === capped.figure ? capped : { ...capped, figure }
      ) as TPage
    }
    // `duo` draws its two figures as plain text and `tally`, `finale` and
    // `index` have no big figure at all, so there is nothing to freeze.
    case 'duo':
    case 'tally':
    case 'finale':
    case 'index':
      return page
  }
}

/**
 * **How many rows of a ranking reach the shared image.**
 *
 * On screen a long page scrolls, so a league of any size is fine. A picture
 * cannot scroll: it simply grows, and past about twenty rows the card stops
 * being a story image and becomes a screenshot of a spreadsheet — 540 px wide
 * and several thousand tall, which every chat app then shows as a thumbnail
 * nobody can read.
 *
 * Eighteen is the cut. It fits a league of sixteen whole — which is the
 * largest Kickbase sells — and for anything bigger the card keeps the top
 * eighteen and says, in the footnote, how many it left out. The reader's own
 * row is **always** kept: a shared card that silently dropped the person
 * sharing it would be the one failure worth avoiding.
 */
export const EXPORT_MAX_ROWS = 18

function capRows<TPage extends AnyStoryPage & { shape: 'rank' }>(
  page: TPage,
): TPage {
  if (page.rows.length <= EXPORT_MAX_ROWS) return page

  const kept = page.rows.slice(0, EXPORT_MAX_ROWS)
  const viewer = page.rows.find((row) => row.isViewer === true)
  if (viewer !== undefined && !kept.includes(viewer)) {
    kept[kept.length - 1] = viewer
  }
  const hidden = page.rows.length - kept.length

  return {
    ...page,
    rows: kept,
    note:
      page.note === undefined
        ? `${String(hidden)} weitere Plätze sind auf dem Bild nicht zu sehen.`
        : `${page.note} · ${String(hidden)} weitere nicht im Bild`,
  }
}

/* -------------------------------------------------------------------------- */
/* Handing the image over                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The three ways a phone or a desktop will take an image, best first.
 *
 *  - `share` — the native sheet, which is the whole point: a card goes to the
 *    league's group chat in two taps.
 *  - `clipboard` — a desktop browser pasting into the same chat.
 *  - `download` — the floor. Every browser does this.
 */
export type ShareMethod = 'share' | 'clipboard' | 'download'

/**
 * Which of the three to use. A function of two capability checks rather than
 * of `navigator`, so the decision is testable and the feature detection stays
 * in one place at the call site.
 */
export function chooseShareMethod({
  canShareFiles,
  canCopyImage,
}: {
  canShareFiles: boolean
  canCopyImage: boolean
}): ShareMethod {
  if (canShareFiles) return 'share'
  if (canCopyImage) return 'clipboard'
  return 'download'
}

/** What happened, once the chosen method has run. */
export type ShareOutcome =
  'shared' | 'cancelled' | 'copied' | 'downloaded' | 'failed'

/**
 * The line the reader is shown, or nothing.
 *
 * A share sheet and a cancelled share sheet both say what happened by
 * themselves — the sheet opened, or it closed — so a toast there would be the
 * app narrating a gesture the reader just made. The other three are invisible
 * without one: a clipboard gives no feedback at all, and a download on a phone
 * is a line in a tray the reader is not looking at.
 */
export function shareToast(outcome: ShareOutcome): string | undefined {
  switch (outcome) {
    case 'shared':
    case 'cancelled':
      return undefined
    case 'copied':
      return 'Bild in die Zwischenablage kopiert'
    case 'downloaded':
      return 'Bild gespeichert'
    case 'failed':
      return 'Bild konnte nicht erstellt werden'
  }
}
