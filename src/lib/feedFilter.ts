/**
 * **Which slice of the activity feed is on screen**, as it travels in the URL.
 *
 * In the query string rather than in component state, for the reason every
 * other view in this app keeps its chips there (the
 * [ranking](../pages/RankingPage.tsx)'s battle, the
 * [scout list](../components/market/useScoutedView.ts)'s ordering): a filtered
 * list survives a refresh and can be linked to. Here there is a second reason
 * and it is the deciding one — the
 * [news toast](../components/layout/SquadNewsToasts.tsx) raised on some other
 * page has to be able to point at *the feed, showing news*, and a link is the
 * only thing it can point with.
 */

/** The query-string key. `?filter=news`. */
export const FEED_FILTER_PARAM = 'filter'

/** The three chips, in the order they are drawn. */
export const FEED_FILTERS = ['all', 'news', 'transfers'] as const

export type FeedFilter = (typeof FEED_FILTERS)[number]

/** What each chip says. *Alle* is the default and writes no parameter. */
export const FEED_FILTER_LABEL: Record<FeedFilter, string> = {
  all: 'Alle',
  news: 'News',
  transfers: 'Transfers',
}

/**
 * `?filter=` as a selection. Anything unknown — and the absent parameter — is
 * the whole feed, which is what a reader following a mangled link should get.
 */
export function toFeedFilter(raw: string | null): FeedFilter {
  return FEED_FILTERS.includes(raw as FeedFilter) ? (raw as FeedFilter) : 'all'
}
