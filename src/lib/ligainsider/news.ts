/**
 * **ligainsider's news pages, as data.**
 *
 * HTML string in, typed articles out, and nothing else: no fetching, no React,
 * no `document` of the app's own. Everything this module touches comes out of
 * the string it was handed, which is what makes it testable against the saved
 * pages in [`test-data/ligainsider/`](../../../test-data/ligainsider/) and what
 * keeps a markup change a failing test rather than a blank screen.
 *
 * Two pages — and **two layouts each**, because ligainsider redirects a phone
 * to `/mobile/…` and serves it entirely different markup. See
 * [the docs](../../../docs/ligainsider.md#the-two-pages-and-what-is-read-off-them):
 *
 *  - a **player's** page lists `.news_row`s on the desktop template and
 *    `.news_post_row`s on the mobile one, each a title, a category and an
 *    absolute timestamp;
 *  - a **club's** `verein/news/` lists `.feature_column`s on both, but the
 *    title, the player, his portrait and the comment count are read out of
 *    different elements on each.
 *
 * Which arrives is **not this module's business and cannot be chosen**: the
 * redirect is decided upstream from the reader's user agent, and `fetch`
 * follows it. So each parser tries the layouts it knows and takes the first
 * that yields anything — see {@link firstLayout}.
 *
 * **Parsed, never injected.** `DOMParser` builds an inert document — no script
 * runs, no image loads, nothing is fetched — and only text and hrefs are read
 * back out of it. No HTML from ligainsider ever reaches the app's own DOM.
 */

/** One item of either page. */
export interface LigainsiderArticle {
  /**
   * The article's path on ligainsider, leading slash and all:
   * `/michael-olise_37170/olise-fit-…-421579/`. Site-relative, because that is
   * how the page writes it and because the two hosts this app knows — the
   * proxy it reads through and the site it links to — differ only in the part
   * in front of it. Also the list's key: one article appears once per page.
   */
  path: string
  /** Soft hyphens already taken out — see {@link plainText}. */
  title: string
  /**
   * **As the page writes it**, which is not the same thing on both pages:
   * `03.12.2026 - 10:48` on a player's, `Vor 3 Std.` on a club's. Neither is
   * parsed into an instant: the first is German local time with no zone on it
   * and the second is already relative to now, so re-deriving either would be
   * guessing at a number the page has stated.
   */
  time: string | undefined
  /**
   * The icon's `alt`: the article's **category** on a player's page
   * (`Sonstiges / Interview / Persönliches`), the player's **availability** on
   * a club's (`Angeschlagen`).
   */
  tag: string | undefined
  /** Club page only — whom the item is about. */
  playerName: string | undefined
  /** Club page only — his portrait on `cdn.ligainsider.de`. */
  image: string | undefined
  /** Absent rather than zero where the page prints no count. */
  commentCount: number | undefined
}

/** One page of either list, and the way to the next one. */
export interface LigainsiderNewsPage {
  articles: LigainsiderArticle[]
  /**
   * The *Weiter* link's path, or `undefined` on the last page — the pagination
   * writes `javascript:void(0)` there, which is not a path and is dropped.
   *
   * Read off the page rather than counted up from a page number: the two lists
   * number themselves differently (`/michael-olise_37170/2/` against
   * `/fc-bayern-muenchen/1/verein/news/2/`), and following the link the page
   * offers needs to know neither shape.
   */
  nextPath: string | undefined
}

/** Where a path read off the page has to point for the app to follow it. */
export const SITE_ORIGIN = 'https://www.ligainsider.de'

const EMPTY: LigainsiderNewsPage = { articles: [], nextPath: undefined }

/**
 * One layout's reader: a document in, that layout's items out.
 *
 * **An empty list means "this is not that layout"**, which is the same thing
 * it means for a layout that *is* right and simply has no news on it — and
 * that conflation is harmless, because both answers lead to the same place:
 * try the next reader, and say "keine News" when none of them matched.
 */
type ReadLayout = (page: Document) => LigainsiderArticle[]

/**
 * The first layout that yields anything.
 *
 * ligainsider serves a **different template to a phone** — a `302` to
 * `/mobile/…` decided from the user agent — and the app cannot choose which
 * it gets: `fetch` follows the redirect and hands over whatever came back.
 * Sniffing the markup is therefore not a hack here, it is the only question
 * that can be asked. Readers are ordered desktop first for no better reason
 * than that it is the one the fixtures were first saved from; they match
 * disjoint selectors, so the order changes nothing.
 */
function firstLayout(
  page: Document,
  layouts: ReadLayout[],
): LigainsiderArticle[] {
  for (const read of layouts) {
    const articles = read(page)
    if (articles.length > 0) return articles
  }
  return []
}

/**
 * A player's own page — `<base>/<player path>/`, page *n* at `…/<n>/`.
 *
 * The rows carry no portrait and no name, because the whole page is about one
 * footballer; the column that would hold them holds the category icon instead.
 */
export function parsePlayerNews(html: string): LigainsiderNewsPage {
  const page = parseDocument(html)
  if (page === undefined) return EMPTY

  return {
    articles: firstLayout(page, [playerRows, playerPosts]),
    nextPath: nextPathOf(page),
  }
}

/** The desktop player page: `.news_container` holding `.news_row`s. */
function playerRows(page: Document): LigainsiderArticle[] {
  const articles: LigainsiderArticle[] = []
  for (const row of Array.from(
    page.querySelectorAll('.news_container .news_row'),
  )) {
    const link = row.querySelector('.news_column_left h3 a')
    const path = pathOf(link)
    if (link === null || path === undefined) continue

    articles.push({
      path,
      title: plainText(link),
      time: optionalText(row.querySelector('.news_column_mid span')),
      tag: altOf(row.querySelector('.news_icon img')),
      playerName: undefined,
      image: undefined,
      commentCount: countOf(row.querySelector('.comment_item small')),
    })
  }
  return articles
}

/**
 * The **mobile** player page: `.news_post_row`s under `#newsarea`.
 *
 * Same four facts, three of them somewhere else — and one of them gone: these
 * rows carry **no comment count** at all, where the desktop row prints one.
 * Absent rather than zero, as everywhere else in this module.
 *
 * The time is written as *"Gestern | 08.12.2026 15:17"* — ligainsider's own
 * relative wording, then the stamp. It is carried through whole, the way the
 * desktop's is; [`articleInstant`](#articleInstant) is what finds the moment
 * inside it.
 */
function playerPosts(page: Document): LigainsiderArticle[] {
  const articles: LigainsiderArticle[] = []
  for (const row of Array.from(page.querySelectorAll('.news_post_row'))) {
    const link = row.querySelector('.news_post_info a')
    const path = pathOf(link)
    if (link === null || path === undefined) continue

    articles.push({
      path,
      title: plainText(link),
      time: optionalText(row.querySelector('.news_post_column.float-end span')),
      tag: altOf(row.querySelector('.news_icon img')),
      playerName: undefined,
      image: undefined,
      commentCount: undefined,
    })
  }
  return articles
}

/**
 * A club's news — `<base>/<team path>/verein/news/`.
 *
 * The list is a grid of cards rather than rows, and **not every cell is a
 * card**: the markup carries empty `.feature_column`s where the page puts its
 * advertising. They have no link in them, which is what drops them below.
 *
 * Both templates call the cell `.feature_column`; everything inside it moved.
 */
export function parseTeamNews(html: string): LigainsiderNewsPage {
  const page = parseDocument(html)
  if (page === undefined) return EMPTY

  return {
    articles: firstLayout(page, [teamCards, teamColumns]),
    nextPath: nextPathOf(page),
  }
}

/** The desktop club page: each card an `a.newsboxlink` with an `h3` in it. */
function teamCards(page: Document): LigainsiderArticle[] {
  const articles: LigainsiderArticle[] = []
  for (const column of Array.from(page.querySelectorAll('.feature_column'))) {
    const link = column.querySelector('a.newsboxlink')
    const path = pathOf(link)
    if (link === null || path === undefined) continue

    articles.push({
      path,
      title: plainText(link.querySelector('h3') ?? link),
      time: optionalText(
        column.querySelector('.player_photo_social small.float-start'),
      ),
      tag: altOf(column.querySelector('.social_left_icon img')),
      playerName: optionalText(column.querySelector('a.profile_link_box span')),
      image: imageOf(column.querySelector('.player_photo img')),
      commentCount: countOf(column.querySelector('a.small_comment_top small')),
    })
  }
  return articles
}

/**
 * The **mobile** club page: the same `.feature_column`, rebuilt inside.
 *
 * The title is the `strong` of `.feature_column_info` and the player the
 * `span` above it; the status icon moved to `.plus_icon`, the comment count to
 * `.feature_social_right`, and the portrait is **lazy-loaded** — its real
 * address is in `data-original`, which is why {@link imageOf} reads both.
 *
 * The first card of the list is the **club's own** news rather than a
 * player's, so its "player" is the club. That is the source's arrangement on
 * both templates and the app keeps it.
 */
function teamColumns(page: Document): LigainsiderArticle[] {
  const articles: LigainsiderArticle[] = []
  for (const column of Array.from(page.querySelectorAll('.feature_column'))) {
    const info = column.querySelector('.feature_column_info')
    const link = info?.querySelector('strong a') ?? null
    const path = pathOf(link)
    if (link === null || path === undefined) continue

    articles.push({
      path,
      title: plainText(link),
      time: optionalText(
        column.querySelector('.player_photo_social small.float-start'),
      ),
      tag: altOf(column.querySelector('.plus_icon img')),
      playerName: optionalText(info?.querySelector('span a') ?? null),
      image: imageOf(column.querySelector('.player_photo img')),
      commentCount: countOf(
        column.querySelector('.feature_social_right a small'),
      ),
    })
  }
  return articles
}

/* -------------------------------------------------------------------------- */
/* Reading one element                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The page as an inert document, or `undefined` if it is not one.
 *
 * `DOMParser` answers *something* for any string — a document holding a
 * `parsererror` for the hopeless cases and an empty `<body>` for a truncated
 * one — so this is only the first of two gates. The second is every selector
 * below: a page whose markup has moved on simply matches nothing, and the
 * caller gets an empty list rather than an exception.
 */
function parseDocument(html: string): Document | undefined {
  if (html === '') return undefined

  try {
    const page = new DOMParser().parseFromString(html, 'text/html')
    if (page.querySelector('parsererror') !== null) return undefined
    return page
  } catch {
    return undefined
  }
}

/**
 * Soft hyphens are the one thing that has to come out.
 *
 * ligainsider hyphenates its headlines in the markup — `Star&shy;telfein&shy;satz`
 * — which a browser renders as "Startelfeinsatz" and hides the breaks in. The
 * app's own rows are narrower and wrap by themselves, and the character
 * survives a copy-paste and a search, so it is stripped rather than rendered.
 * The surrounding whitespace is the page's indentation, collapsed to single
 * spaces.
 */
function plainText(node: Element | null): string {
  return (node?.textContent ?? '')
    .replace(/\u00AD/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** {@link plainText}, with an empty result reported as nothing at all. */
function optionalText(node: Element | null): string | undefined {
  const text = plainText(node)
  return text === '' ? undefined : text
}

/** The `alt` of a category or status icon — a label, not a picture. */
function altOf(image: Element | null): string | undefined {
  const alt = image?.getAttribute('alt')?.replace(/\s+/g, ' ').trim()
  return alt === undefined || alt === '' ? undefined : alt
}

/**
 * A portrait, only ever over `https:` and never a `data:` payload.
 *
 * `data-original` is the mobile template's doing: its portraits are
 * lazy-loaded, so `src` is a placeholder or absent entirely and the real
 * address sits in the attribute the loader reads. Both are vetted the same
 * way, and anything that is not an `https:` URL is nothing.
 */
function imageOf(image: Element | null): string | undefined {
  const src = (
    image?.getAttribute('src') ??
    image?.getAttribute('data-original') ??
    undefined
  )?.trim()
  if (src === undefined || !src.startsWith('https://')) return undefined
  return src
}

/** `<small>41</small>` → `41`. Anything that is not a count is nothing. */
function countOf(node: Element | null): number | undefined {
  const digits = /\d+/.exec(plainText(node))?.[0]
  if (digits === undefined) return undefined
  return Number(digits)
}

/**
 * The prefix the **mobile** template writes in front of every one of its own
 * links, and which {@link pathOf} takes back off again.
 */
const MOBILE_PREFIX = '/mobile/'

/**
 * An `href` as a path of ligainsider's own, or `undefined`.
 *
 * Four things are dealt with here, and each of them is a thing the app must
 * not carry around: the pagination's `javascript:void(0)`, anything pointing
 * at another host, the fragment the page hangs off its own links (`#news` on
 * the desktop template, `#newsarea` on the mobile one) — a scroll target on
 * *their* page that would otherwise ride into this app's URLs — and the
 * `/mobile/` prefix.
 *
 * **The prefix is dropped on purpose.** It is a rendering variant, not an
 * identity: the mobile page's own `<link rel="canonical">` names the plain
 * path, and this app uses the path as the article's identity — the
 * de-duplication key, the feed row's id, the seen-set the news toasts are
 * diffed against. Two devices reading the same article must agree on what it
 * is called. Nothing is lost by it either: ligainsider decides from the user
 * agent which template to serve, so the plain path answers with the mobile
 * page on a phone, whether the app follows it or a reader opens it.
 */
function pathOf(link: Element | null): string | undefined {
  const href = link?.getAttribute('href')?.trim()
  if (href === undefined || href === '') return undefined

  const absolute = href.startsWith(`${SITE_ORIGIN}/`)
    ? href.slice(SITE_ORIGIN.length)
    : href
  // A protocol-relative `//host/…` is another host, not a path of ours.
  if (!absolute.startsWith('/') || absolute.startsWith('//')) return undefined

  const path = absolute.split('#')[0] ?? absolute
  return path.startsWith(MOBILE_PREFIX)
    ? path.slice(MOBILE_PREFIX.length - 1)
    : path
}

/**
 * The *Weiter* link, which is the first of the two in the right-hand block
 * (*Weiter* then *Ende*). On the last page both are `javascript:void(0)`, so
 * the filter leaves nothing and the list ends.
 */
function nextPathOf(page: Document): string | undefined {
  for (const link of Array.from(
    page.querySelectorAll('.news_pagination_right a'),
  )) {
    const path = pathOf(link)
    if (path !== undefined) return path
  }
  return undefined
}

/* -------------------------------------------------------------------------- */
/* The player page's stamp, as an instant                                     */
/* -------------------------------------------------------------------------- */

/**
 * `03.12.2026 - 10:48` on the desktop template, `08.12.2026 15:17` on the
 * mobile one — **found anywhere in the string**, because the mobile row writes
 * its own relative wording in front of the stamp: *"Gestern | 08.12.2026
 * 15:17"*.
 *
 * Deliberately not anchored, and deliberately specific enough that it does not
 * have to be: a day, a month, a four-digit year and a time is not a shape
 * another part of these pages prints by accident. `(?!\d)` is what keeps a
 * three-digit minute from being read as a two-digit one.
 */
const STAMP =
  /(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s*[-–]\s*|\s+)(\d{1,2}):(\d{2})(?!\d)/

/** The zone a player page's timestamps are written in. */
const SITE_ZONE = 'Europe/Berlin'

/**
 * The parts of an instant **as Berlin reads them**, which is the only way to
 * learn what the zone's offset was at a given moment without a table of its
 * own. `Intl` ships that table; this is how it is asked.
 */
const IN_SITE_ZONE = new Intl.DateTimeFormat('en-GB', {
  timeZone: SITE_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

/**
 * **A player page's timestamp as an instant**, or `undefined`.
 *
 * {@link LigainsiderArticle.time} is kept as the page wrote it, because that is
 * what the news tab shows and re-deriving it there would be inventing
 * precision. The **feed** needs the opposite: a news row has to sort against
 * transfers and matchdays, and *"03.12.2026 - 10:48"* does not sort against
 * anything. So this is the one place the string is read as a moment, and it is
 * a function of its own rather than a field on the article — the tab must keep
 * seeing the string.
 *
 * The stamp is **German local time with no zone on it**, which is an hour off
 * the truth for half the year unless the zone's own rules are applied. There
 * is no date library here and there is not going to be one, so `Intl` supplies
 * the rules: format a guess *back* into Berlin, read how far it moved, and
 * correct by that much.
 *
 * **Twice**, because the first correction can cross a DST boundary and change
 * which offset applies. Two passes settle every case the calendar has:
 *
 *  - an ordinary winter or summer date converges on the first pass and the
 *    second changes nothing;
 *  - the hour that **does not exist** (02:30 on the last Sunday in March) has
 *    no honest answer, and comes out as 03:30 — the same instant the clock
 *    would have been showing, shifted forward by the change;
 *  - the hour that happens **twice** (02:30 on the last Sunday in October)
 *    comes out as the **second** of the two, which is the one that is still
 *    running when the page is written.
 *
 * Anything that does not **contain** that shape is `undefined`, and so is a
 * date the calendar does not have (`31.02.2026`) — `Date.UTC` would roll it
 * silently into March. A club page's *"Vor 3 Std."* holds no stamp either,
 * which is correct: it is relative to a fetch, not to a clock.
 */
export function articleInstant(time: string | undefined): number | undefined {
  const match = STAMP.exec((time ?? '').trim())
  if (match === null) return undefined

  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return undefined

  // Read first as if the wall clock were UTC; the offset correction follows.
  const naive = Date.UTC(year, month - 1, day, hour, minute)
  const rolled = new Date(naive)
  if (
    rolled.getUTCFullYear() !== year ||
    rolled.getUTCMonth() !== month - 1 ||
    rolled.getUTCDate() !== day
  ) {
    return undefined
  }

  const once = naive - zoneOffsetAt(naive)
  return naive - zoneOffsetAt(once)
}

/**
 * How far ahead of UTC Berlin was at `instant`, in milliseconds — `+1h` on a
 * winter day, `+2h` on a summer one.
 */
function zoneOffsetAt(instant: number): number {
  const parts = new Map(
    IN_SITE_ZONE.formatToParts(new Date(instant)).map((part) => [
      part.type,
      Number(part.value),
    ]),
  )
  const local = Date.UTC(
    parts.get('year') ?? 0,
    (parts.get('month') ?? 1) - 1,
    parts.get('day') ?? 1,
    parts.get('hour') ?? 0,
    parts.get('minute') ?? 0,
    parts.get('second') ?? 0,
  )
  return local - instant
}
