import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query'

import { useLigainsider } from '@/api/hooks/useLigainsider'
import { qk } from '@/api/queryKeys'
import {
  parsePlayerNews,
  parseTeamNews,
  type LigainsiderArticle,
  type LigainsiderNewsPage,
} from '@/lib/ligainsider/news'
import { env } from '@/lib/env'

/**
 * How long a page of news is trusted.
 *
 * ligainsider posts through the day and the reader opening this page is
 * usually chasing something that happened an hour ago, so five minutes — long
 * enough that flicking between the tabs of a player costs one request, short
 * enough that coming back after lunch does not show lunchtime's list.
 */
export const NEWS_STALE_MS = 5 * 60_000

/**
 * **One ligainsider page, as a string** — the fetch the whole feature is built
 * on, in one place because two hooks make it.
 *
 * [`api/client.ts`](../client.ts) attaches the reader's Kickbase bearer to
 * every request it makes. **That token has no business on a third party's
 * server**, and the proxy in front of ligainsider strips it on the way out for
 * the same reason — so the app does not send it in the first place. This is a
 * bare `fetch`: no `Authorization`, no cookies, `text/html` in and a string
 * out. Nothing in this module may be routed through the axios instance, and
 * keeping the one call here is what makes that checkable.
 *
 * The caller parses. A page that no longer matches the selectors is an empty
 * list rather than an error — see [the parser](../../lib/ligainsider/news.ts)
 * — and only a *transport* failure throws, which is the thing a query can
 * retry and a page can fall back from.
 */
export async function fetchLigainsiderPage(
  baseUrl: string,
  path: string,
): Promise<string> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { Accept: 'text/html' },
    // Nothing here is per-reader, and a cookie sent to ligainsider would be
    // one more thing this app is responsible for.
    credentials: 'omit',
  })
  if (!response.ok) {
    throw new Error(`LigaInsider antwortete mit ${String(response.status)}.`)
  }
  return response.text()
}

/** Which of the two pages is being read, and so which parser applies. */
export type LigainsiderNewsKind = 'player' | 'team'

const PARSE: Record<
  LigainsiderNewsKind,
  (html: string) => LigainsiderNewsPage
> = {
  player: parsePlayerNews,
  team: parseTeamNews,
}

/**
 * **ligainsider's news, read rather than linked to.**
 *
 * One page of a player's own page, or of a club's `verein/news/`, parsed into
 * [articles](../../lib/ligainsider/news.ts) — an **infinite query** whose page
 * parameter is the *path of the next page*, which is read off ligainsider's
 * own pagination rather than counted up. The two lists number themselves
 * differently and only the page knows when it has run out.
 *
 * ## Not the axios client, on purpose
 *
 * [`api/client.ts`](../client.ts) attaches the reader's Kickbase bearer to
 * every request it makes. **That token has no business on a third party's
 * server**, and the proxy in front of ligainsider strips it on the way out for
 * the same reason — so the app should not be sending it in the first place.
 * This is a bare `fetch`: no `Authorization`, no cookies, `text/html` in and a
 * string out. The same division as
 * [`usePointcast`](./usePointcast.ts) and [`useLigainsider`](./useLigainsider.ts),
 * which are also not Kickbase.
 *
 * ## It is off unless a proxy is configured
 *
 * `VITE_LIGAINSIDER_BASE_URL` is the switch — see [`env`](../../lib/env.ts).
 * Without it there is nothing that can read ligainsider from a browser, so
 * `enabled` is false, nothing is fetched, and the pages fall back to the link
 * out they have always had.
 *
 * ## A page that no longer parses is empty, not broken
 *
 * A request that fails is an error the page can retry and fall back from. A
 * request that *succeeds* and yields no articles — ligainsider redesigned, or
 * answered with something that is not the page asked for — is an **empty
 * list**, which the page says plainly. Neither can throw past this hook: the
 * parser touches nothing but the string it is given.
 */
export function useLigainsiderNews(
  kind: LigainsiderNewsKind,
  /** The first page's site-relative path, from {@link useLigainsider}. */
  path: string | undefined,
): UseInfiniteQueryResult<LigainsiderNewsArticles> {
  const baseUrl = env.ligainsiderBaseUrl
  const parse = PARSE[kind]

  return useInfiniteQuery({
    queryKey: qk.ligainsiderNews(path ?? 'none'),
    enabled: baseUrl !== undefined && path !== undefined,
    staleTime: NEWS_STALE_MS,
    // One retry, not three. The proxy is either there or it is not, and the
    // page below has a link out to offer the moment it is not.
    retry: 1,
    initialPageParam: path ?? '',
    queryFn: async ({ pageParam }) =>
      parse(await fetchLigainsiderPage(baseUrl ?? '', pageParam)),
    getNextPageParam: (lastPage) => lastPage.nextPath,
    select: selectArticles,
  })
}

/** Which ligainsider page one Kickbase id has, and in what form. */
export interface LigainsiderTarget {
  /**
   * The page's **path**, to be read through the proxy — `undefined` when there
   * is no proxy configured or the table does not know this id, which is the
   * same thing to every caller: no news page.
   */
  path: string | undefined
  /** The same page **on ligainsider.de**, for the link out. */
  siteUrl: string | undefined
  /** Whether the app has a news page for this id. */
  hasNews: boolean
  /** The table is a fetch, so for a moment the answer is "not yet". */
  isPending: boolean
}

/**
 * **What the app can offer for one player or club**, in one answer.
 *
 * Three things decide it and they arrive from two places: whether a proxy is
 * configured (`env`, known at build time), and whether the
 * [table](./useLigainsider.ts) knows the id (a fetch). Every caller — the row
 * that links in, the tab bar that shows the tab, the page that renders it —
 * needs the same combination, so it is made once here.
 *
 * `isPending` matters for exactly one caller: a reader who opens the news URL
 * directly would otherwise be bounced off it in the frame before the table
 * lands.
 */
export function useLigainsiderTarget(
  kind: LigainsiderNewsKind,
  id: string | undefined,
): LigainsiderTarget {
  const index = useLigainsider()

  // `null` is the table's own answer for "the file was not deployed" — see
  // `useLigainsider`. It means the same thing here as an id nobody knows.
  const table = index.data ?? undefined
  const paths = kind === 'player' ? table?.playerPath : table?.teamPath
  const path = id === undefined ? undefined : paths?.get(id)
  const siteUrl =
    path === undefined || table === undefined
      ? undefined
      : `${table.baseUrl}${path}`

  return {
    path,
    siteUrl,
    hasNews: env.ligainsiderBaseUrl !== undefined && path !== undefined,
    isPending: index.isPending,
  }
}

/** Every page fetched so far, flattened, with the end of the list marked. */
export interface LigainsiderNewsArticles {
  articles: LigainsiderArticle[]
  /** How many pages have been fetched — what *Mehr laden* has produced. */
  pages: number
}

/**
 * Module-level, so react-query memoises it on identity rather than re-running
 * for every render — the same arrangement as `useActivities`.
 *
 * **Articles are de-duplicated by path.** ligainsider pages its lists by
 * offset over a feed that is still being written, so an item posted between
 * two requests pushes one down from page *n* to page *n+1* and it arrives
 * twice. Two identical rows under each other is the one failure a reader would
 * read as a bug in this app rather than a quirk of the source.
 */
function selectArticles(
  data: InfiniteData<LigainsiderNewsPage>,
): LigainsiderNewsArticles {
  const seen = new Set<string>()
  const articles: LigainsiderArticle[] = []

  for (const page of data.pages) {
    for (const article of page.articles) {
      if (seen.has(article.path)) continue
      seen.add(article.path)
      articles.push(article)
    }
  }

  return { articles, pages: data.pages.length }
}
