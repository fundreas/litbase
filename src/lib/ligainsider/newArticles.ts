/**
 * **What is new since the tab was opened** — the whole of the squad-news
 * toast's judgement, as a pure function.
 *
 * The watcher around it is three lines of React; everything that can be wrong
 * is here, and every way it can be wrong is a thing the reader would see: a
 * toast for an article they have already read, a silent miss, or — the worst
 * of them — nine toasts at once because a baseline was dropped and rebuilt.
 *
 * See [the docs](../../../docs/ligainsider.md#polling-and-toasts).
 */

/** One player's fetch, as the watcher hands it over. */
export interface NewsFetch<T> {
  /**
   * The player's ligainsider path, which is what the baseline is kept per.
   * Not the Kickbase id: the path is what was fetched, and two players never
   * share one.
   */
  source: string
  /** Did this fetch succeed? A failure is not a baseline — see below. */
  isSuccess: boolean
  /** What it parsed, in the page's own order. */
  articles: readonly T[]
}

/** The seen-set, one set of article paths per player path. */
export type SeenArticles = ReadonlyMap<string, ReadonlySet<string>>

/**
 * **The articles that have appeared since the last look**, and the seen-set to
 * carry into the next one.
 *
 * Three rules, and each of them is a bug that was easier to reason about than
 * to notice:
 *
 *  - **The first successful result per player is the baseline and emits
 *    nothing.** Otherwise opening the app would toast a page of news per
 *    squad player, which is a notification for everything that has ever
 *    happened rather than for what just did. A player bought mid-session is
 *    new to the set and gets his own silent baseline on his first fetch — he
 *    must not arrive with nine toasts attached.
 *  - **A failed fetch is not a baseline, and does not clear one.** The proxy
 *    being down for a minute is not news, and a cleared baseline would make
 *    the next good fetch toast the whole page.
 *  - **Neither is a success that parsed to nothing.** ligainsider redesigning,
 *    or answering with a page that is not the one asked for, yields an empty
 *    list rather than an error — see [the parser](./news.ts). Treating that as
 *    a baseline would arm exactly the same nine toasts for the next good
 *    fetch.
 *
 * The set only ever **grows**. An article that scrolls off the first page and
 * comes back — ligainsider pages a list that is still being written — is not
 * new the second time.
 *
 * Nothing here is persisted and nothing here reads a clock: a session's first
 * look establishes what "already there" means, and the comparison is by
 * `path`, which is the article's identity everywhere else in this feature too.
 */
export function newArticles<T extends { path: string }>(
  seen: SeenArticles,
  fetches: readonly NewsFetch<T>[],
): { seen: Map<string, Set<string>>; fresh: T[] } {
  const next = new Map<string, Set<string>>(
    Array.from(seen, ([source, paths]) => [source, new Set(paths)]),
  )
  const fresh: T[] = []

  for (const fetch of fetches) {
    if (!fetch.isSuccess || fetch.articles.length === 0) continue

    const baseline = next.get(fetch.source)
    if (baseline === undefined) {
      next.set(fetch.source, new Set(fetch.articles.map((a) => a.path)))
      continue
    }

    for (const article of fetch.articles) {
      if (baseline.has(article.path)) continue
      baseline.add(article.path)
      fresh.push(article)
    }
  }

  return { seen: next, fresh }
}
