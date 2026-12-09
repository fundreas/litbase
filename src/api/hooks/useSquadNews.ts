import { useQueries } from '@tanstack/react-query'

import { useLigainsider } from '@/api/hooks/useLigainsider'
import {
  fetchLigainsiderPage,
  NEWS_STALE_MS,
} from '@/api/hooks/useLigainsiderNews'
import { useSquad } from '@/api/hooks/useSquad'
import type { SquadNewsItem } from '@/api/models'
import { qk } from '@/api/queryKeys'
import { env } from '@/lib/env'
import { Limiter } from '@/lib/limiter'
import type { NewsFetch } from '@/lib/ligainsider/newArticles'
import { articleInstant, parsePlayerNews } from '@/lib/ligainsider/news'

/**
 * **The one switch.** Set it to `false` and the squad's news stops being
 * polled and stops raising toasts — no interval, no watcher, nothing on
 * screen. News in the feed and the *News* filter keep working exactly as they
 * are, refreshed by {@link NEWS_STALE_MS} the way every other read in the app
 * is.
 *
 * Typed `boolean` rather than left as the literal `true`, so that turning it
 * off is a one-character edit and not a cascade of "this branch is
 * unreachable".
 */
export const SQUAD_NEWS_POLLING: boolean = true

/**
 * How often the squad's news is re-read while the tab is in front — **three
 * minutes**.
 *
 * It is the one thing in this app that polls a *third party*, so the rate is
 * stated in requests rather than in seconds: one page per squad player per
 * tick, so fifteen players is fifteen requests every three minutes, four at a
 * time, and **nothing at all while the tab is in the background** — React
 * Query pauses an interval whose `refetchIntervalInBackground` is off, which
 * is deliberately left off here. A phone in a pocket costs ligainsider
 * nothing.
 */
export const SQUAD_NEWS_POLL_MS = 3 * 60_000

/**
 * How many of the squad's pages are in flight at once.
 *
 * Six is the figure [`Limiter`](../../lib/limiter.ts) was probed at against
 * Kickbase; four here, because the other end is somebody else's web server
 * being read through a proxy of ours, and a fifteen-player squad arriving as
 * one burst every three minutes is a shape worth not having.
 */
const CONCURRENCY = 4

const limiter = new Limiter(CONCURRENCY)

/** One player's page, as the query stores it. */
interface SquadNewsPage {
  /** The ligainsider path it was read from — the fetch's identity. */
  source: string
  items: SquadNewsItem[]
}

/** Everything the feed and the toast watcher read off the squad's news. */
export interface SquadNews {
  /**
   * Every article of every squad player, as they arrived. Not sorted and not
   * de-duplicated — [`toFeedNews`](../models.ts) does both, because both are
   * part of being a feed row rather than part of being an article.
   */
  items: SquadNewsItem[]
  /**
   * The same thing per player, with the **success of each fetch** on it —
   * what [`newArticles`](../../lib/ligainsider/newArticles.ts) needs to tell a
   * baseline from a blink. A page that has not answered yet is not in here at
   * all.
   */
  fetches: Array<NewsFetch<SquadNewsItem>>
  /** Is anything still on its way? */
  isPending: boolean
  /** Is there any news to be had — a proxy configured, and a squad to read? */
  isEnabled: boolean
}

/** Whether this build can read ligainsider at all. See [`env`](../../lib/env.ts). */
export function hasLigainsider(): boolean {
  return env.ligainsiderBaseUrl !== undefined
}

/**
 * **The news of every player in your own squad**, as one flat list.
 *
 * The [activity feed](../../components/events/ActivityFeed.tsx) shows it as
 * rows among the transfers and the matchdays, and the
 * [watcher](../../components/layout/SquadNewsToasts.tsx) in the shell toasts
 * whatever appears while you are looking at something else.
 *
 * ## One page per player, and only the first
 *
 * A player's own page carries his news, newest first, and that is all this
 * reads — no pagination, ever. The second page is yesterday's and the feed is
 * not a news archive; the player's own
 * [News tab](../../components/ligainsider/LigainsiderNewsTab.tsx) is, and it
 * is one tap from every row this produces.
 *
 * **Fetched the same way as that tab** — [`fetchLigainsiderPage`](./useLigainsiderNews.ts),
 * a bare `fetch` with no `Authorization` and no cookies. The axios client
 * attaches the reader's Kickbase bearer to everything it sends, and that token
 * has no business on a third party's server.
 *
 * **Under a key of its own**, `qk.squadNewsPage`, and deliberately not the news
 * tab's: that one holds an infinite query, and a single page written under it
 * would corrupt the shape the tab reads back.
 *
 * ## It is off unless there is something to read
 *
 * Three conditions, and all of them fail quietly:
 *
 *  - **no `VITE_LIGAINSIDER_BASE_URL`** — nothing can read ligainsider from a
 *    browser, so nothing is fetched and the feed is the feed it always was;
 *  - **no squad yet** — the league's own payload has not landed;
 *  - **a player the table does not know** — a youth promotion, a player
 *    ligainsider spells differently. He is **skipped silently**: there is no
 *    row to apologise in, and the squad's other fourteen are unaffected.
 *
 * ## Polling
 *
 * Every query carries {@link SQUAD_NEWS_POLL_MS} as its `refetchInterval`, so
 * the poll runs wherever the queries are mounted — which is the shell, on
 * every page, not only on the feed. {@link SQUAD_NEWS_POLLING} turns it off.
 */
export function useSquadNews(leagueId: string | undefined): SquadNews {
  const baseUrl = env.ligainsiderBaseUrl
  const squad = useSquad(leagueId)
  const index = useLigainsider()

  // `null` is the table's own answer for "the file was not deployed".
  const paths = index.data?.playerPath

  const targets =
    baseUrl === undefined || paths === undefined
      ? []
      : (squad.data ?? []).flatMap((player) => {
          const path = paths.get(player.id)
          return path === undefined
            ? []
            : [
                {
                  path,
                  playerId: player.id,
                  // `firstName` is optional and the squad endpoint leaves it out —
                  // interpolated, a missing one reads "undefined Anton".
                  playerName: [player.firstName, player.lastName]
                    .filter(Boolean)
                    .join(' '),
                  playerImage: player.image,
                },
              ]
        })

  const combined = useQueries({
    queries: targets.map((target) => ({
      queryKey: qk.squadNewsPage(target.path),
      staleTime: NEWS_STALE_MS,
      // Paused with the tab, which is the point of leaving
      // `refetchIntervalInBackground` at its default.
      refetchInterval: SQUAD_NEWS_POLLING ? SQUAD_NEWS_POLL_MS : false,
      // One retry, as the news tab has: the proxy is either there or it is
      // not, and a squad's worth of retries is a squad's worth of requests.
      retry: 1,
      queryFn: async (): Promise<SquadNewsPage> => {
        const html = await limiter.run(() =>
          fetchLigainsiderPage(baseUrl as string, target.path),
        )
        return {
          source: target.path,
          items: parsePlayerNews(html).articles.map((article) => ({
            playerId: target.playerId,
            playerName: target.playerName,
            playerImage: target.playerImage,
            path: article.path,
            title: article.title,
            tag: article.tag,
            // The page writes German wall-clock time; the feed sorts on
            // instants. See `articleInstant`.
            atMs: articleInstant(article.time),
          })),
        }
      },
    })),
    /**
     * **`combine` rather than a `useMemo` over the results**, because
     * `useQueries` hands back a fresh array on every render and the watcher's
     * effect depends on what comes out of here. React Query runs the combined
     * value through `replaceEqualDeep`, so an identical list keeps its
     * identity — which is what keeps the toast watcher from re-diffing the
     * whole squad on every keystroke elsewhere in the app. Everything in here
     * is therefore plain data: no `Map`, no `Set`, nothing structural sharing
     * cannot see through.
     */
    combine: (results) => {
      const items: SquadNewsItem[] = []
      const fetches: Array<NewsFetch<SquadNewsItem>> = []

      for (const result of results) {
        const page = result.data
        if (page === undefined) continue
        items.push(...page.items)
        // `data` survives a failed *refetch*, which is the case `isSuccess`
        // is here to tell apart: the feed goes on showing what it has, and
        // the watcher treats the tick as the non-event it was.
        fetches.push({
          source: page.source,
          isSuccess: result.isSuccess,
          articles: page.items,
        })
      }

      return {
        items,
        fetches,
        isPending: results.some((result) => result.isPending),
      }
    },
  })

  return {
    items: combined.items,
    fetches: combined.fetches,
    // The squad and the table are fetches too, and both come before the first
    // request this hook makes — a feed that said "keine News" in the second
    // before they landed would be answering a question nobody had asked yet.
    isPending: squad.isPending || index.isPending || combined.isPending,
    isEnabled: baseUrl !== undefined,
  }
}
