import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { SQUAD_NEWS_POLLING, useSquadNews } from '@/api/hooks/useSquadNews'
import type { SquadNewsItem } from '@/api/models'
import { Toast } from '@/components/ui/Toast'
import { useActiveLeague } from '@/league/useActiveLeague'
import { newArticles, type SeenArticles } from '@/lib/ligainsider/newArticles'
import { FEED_FILTER_PARAM } from '@/lib/feedFilter'

/**
 * A headline is longer than *"Spieler entfernt"*, so it gets a little more
 * room and a little more time — ten seconds and a second line.
 */
const NEWS_TOAST_MS = 10_000

/**
 * Above this many articles in one tick, the toasts become **one** toast.
 *
 * Four is a transfer window afternoon or a squad that has not been looked at
 * since lunch, and four headlines one after another is forty seconds of the
 * bottom of the screen being somebody else's. One line and a way to the list
 * says the same thing and gets out of the way.
 */
const BURST_LIMIT = 3

/** One toast in the queue: what it says, and where it goes. */
interface NewsToast {
  /** Stable, so re-rendering does not restart the timer. */
  id: string
  message: string
  to: string
}

/**
 * **ligainsider's news about your own players, wherever you are in the app.**
 *
 * Mounted once by the [shell](./AppShell.tsx), so the
 * [queries](../../api/hooks/useSquadNews.ts) it observes are polled on *every*
 * page rather than only on the feed — the whole point of a notification being
 * that it finds you somewhere else. See
 * [the docs](../../../docs/ligainsider.md#polling-and-toasts).
 *
 * The entire feature is behind {@link SQUAD_NEWS_POLLING}: with it off this
 * renders nothing, mounts no query and starts no interval, and the news in the
 * feed goes on working on its ordinary staleness.
 */
export function SquadNewsToasts() {
  if (!SQUAD_NEWS_POLLING) return null
  return <SquadNewsWatcher />
}

/**
 * The watcher proper — split out so that the switch above can keep its queries
 * unmounted rather than merely idle.
 *
 * ## What counts as new
 *
 * [`newArticles`](../../lib/ligainsider/newArticles.ts) decides, and it is a
 * pure function with its own tests because every way it can be wrong is a way
 * the reader would see: the **first successful page per player is the
 * baseline and says nothing**, a failed fetch is not a baseline and does not
 * clear one, and neither is a page that parsed to nothing.
 *
 * **Nothing is persisted.** The seen-set is a ref and dies with the tab, which
 * is the honest reading of what these toasts are: *"this arrived while you
 * were here"*, not *"you have not read this"*. The app has no notion of read
 * and no place to keep one that would survive a second device.
 *
 * **Switching leagues starts over.** The squad is a different squad, so the
 * set is dropped and the new squad's first fetch is its own silent baseline —
 * adjusted against the ref during the effect rather than by remounting,
 * because the shell outlives a league switch.
 *
 * ## One at a time
 *
 * Several articles in one tick queue up and show one after another; the
 * timer belongs to the [`Toast`](../ui/Toast.tsx) and the next one takes its
 * place as it goes. Above {@link BURST_LIMIT} the queue is replaced by a
 * single line with a count, linking to the feed's *News* filter — which is
 * why that filter lives in the URL.
 */
function SquadNewsWatcher() {
  const { leagueId } = useActiveLeague()
  const navigate = useNavigate()
  const news = useSquadNews(leagueId)

  /** The seen-set, and the league it was built in. */
  const state = useRef<{ leagueId: string; seen: SeenArticles }>({
    leagueId,
    seen: new Map(),
  })
  const [queue, setQueue] = useState<NewsToast[]>([])

  useEffect(() => {
    const previous = state.current
    const isSameLeague = previous.leagueId === leagueId
    const run = newArticles(
      isSameLeague ? previous.seen : new Map(),
      news.fetches,
    )
    state.current = { leagueId, seen: run.seen }

    if (!isSameLeague) {
      // A toast raised in the league just left would navigate into it.
      setQueue([])
      return
    }
    if (run.fresh.length === 0) return
    setQueue((current) => [...current, ...toToasts(run.fresh, leagueId)])
  }, [leagueId, news.fetches])

  const dismiss = useCallback(() => {
    setQueue((current) => current.slice(1))
  }, [])

  const current = queue[0]
  if (current === undefined) return null

  return (
    <Toast
      key={current.id}
      message={current.message}
      lines={2}
      durationMs={NEWS_TOAST_MS}
      // A page's own toast sits in the lane below this one; both can be up.
      raised
      onClick={() => {
        // Navigating and closing are one action, so they are written as one:
        // a toast left standing over the page it just opened is the thing it
        // was pointing at, covered up.
        void navigate(current.to)
        dismiss()
      }}
      onDismiss={dismiss}
    />
  )
}

/**
 * The fresh articles as toasts, **newest first** — or, past
 * {@link BURST_LIMIT}, as the one toast that stands for all of them.
 */
function toToasts(
  fresh: readonly SquadNewsItem[],
  leagueId: string,
): NewsToast[] {
  const sorted = [...fresh].sort((a, b) => (b.atMs ?? 0) - (a.atMs ?? 0))
  const first = sorted[0]
  if (first === undefined) return []

  if (sorted.length > BURST_LIMIT) {
    return [
      {
        id: `burst:${first.path}:${String(sorted.length)}`,
        message: `${String(sorted.length)} neue News zu deinem Kader`,
        to: `/leagues/${leagueId}/events?${FEED_FILTER_PARAM}=news`,
      },
    ]
  }

  return sorted.map((item) => ({
    id: `news:${item.path}`,
    message: `${item.playerName}: ${item.title}`,
    // The article itself is on ligainsider; the app's own News tab for that
    // player is where it is *in* the app, and is one tap from the article.
    to: `/leagues/${leagueId}/players/${item.playerId}/news`,
  }))
}
