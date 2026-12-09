import { ExternalLink, MessageSquare, Newspaper } from 'lucide-react'

import {
  useLigainsiderNews,
  type LigainsiderNewsKind,
} from '@/api/hooks/useLigainsiderNews'
import { NewsCategoryIcon } from '@/components/ligainsider/NewsCategoryIcon'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import type { LigainsiderArticle } from '@/lib/ligainsider/news'

/**
 * **LigaInsider's news, inside the app** — one view, two sources.
 *
 * A player's page and a club's news list are different markup and carry
 * different things (a club's items name the player and show his face; a
 * player's carry an exact timestamp and a category), but they are the same
 * *thing* to a reader: a list of headlines about availability, with a date and
 * a comment count, each opening the piece on ligainsider.de. So they are one
 * component with a `kind`, rather than two that would drift.
 *
 * ## Every tap leaves the app
 *
 * The rows are links to **ligainsider.de itself**, not to the proxy the list
 * was read through. The proxy exists so the browser may read the HTML at all;
 * it serves no stylesheet, no pictures and no comments, and landing a reader
 * on it would be handing them a worse copy of the page they asked for. New
 * tab, for the reason [`LigainsiderLink`](../LigainsiderLink.tsx) has always
 * opened in one: the back gesture should return to this page.
 *
 * ## Nothing here is rendered as markup
 *
 * The list is built from strings the [parser](../../lib/ligainsider/news.ts)
 * extracted — text and hrefs — and every one of them goes through React as a
 * child or an attribute. No `dangerouslySetInnerHTML`, nowhere, however
 * tempting the hyphenated headlines make it.
 *
 * ## The way out is the heading
 *
 * *News zu Michael Olise* is itself a link to his page on ligainsider.de, in a
 * new tab — see {@link NewsHeading}. The card's header is the one part of this
 * view that is on screen whatever the list is doing, so the fallback the whole
 * feature degrades to survives the loading, the empty and the error state
 * without a second row underneath repeating it: if the proxy is down, if the
 * markup moved on, if the club simply has no news today, the reader is still
 * one tap from the thing they came for.
 */
export function LigainsiderNewsTab({
  kind,
  path,
  siteUrl,
  name,
}: {
  kind: LigainsiderNewsKind
  /** The first page's site-relative path, or `undefined` if there is none. */
  path: string | undefined
  /** The same page on ligainsider.de, for the way out. */
  siteUrl: string | undefined
  /** The player's or the club's name, for the headings. */
  name: string | undefined
}) {
  const news = useLigainsiderNews(kind, path)
  const articles = news.data?.articles ?? []

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={<NewsHeading name={name} siteUrl={siteUrl} />}
          action={
            articles.length > 0 ? (
              <span className="shrink-0 text-xs text-faint">
                {`${String(articles.length)} Meldungen`}
              </span>
            ) : undefined
          }
        />

        {news.isPending ? (
          <div className="p-2">
            <SkeletonList rows={6} />
          </div>
        ) : news.isError ? (
          <ErrorState
            error={news.error}
            onRetry={() => {
              void news.refetch()
            }}
          />
        ) : articles.length === 0 ? (
          <EmptyState
            icon={<Newspaper size={22} />}
            title="Keine News"
            description={
              name === undefined
                ? 'LigaInsider hat hier gerade nichts stehen.'
                : `Zu ${name} steht bei LigaInsider gerade nichts.`
            }
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {articles.map((article) => (
              <li key={article.path}>
                <ArticleRow article={article} siteUrl={siteUrl} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {news.hasNextPage && (
        <Button
          variant="secondary"
          fullWidth
          isLoading={news.isFetchingNextPage}
          onClick={() => {
            void news.fetchNextPage()
          }}
        >
          Ältere News laden
        </Button>
      )}
    </div>
  )
}

/**
 * The card's heading, and **the way out** — one thing, not two.
 *
 * *News zu Michael Olise* is itself the link to his page on ligainsider.de,
 * with the app's `ExternalLink` arrow after it, opening in a new tab. The
 * heading of a list of somebody else's headlines is exactly the place to say
 * whose they are and let the reader go there, and it is the one part of this
 * card that is on screen whatever the list is doing — so the way out survives
 * the loading, the empty and the error state without a row of its own
 * underneath repeating it.
 *
 * Without a URL it stays plain text rather than becoming a dead link.
 */
function NewsHeading({
  name,
  siteUrl,
}: {
  name: string | undefined
  siteUrl: string | undefined
}) {
  const label = name === undefined ? 'News auf LigaInsider' : `News zu ${name}`

  if (siteUrl === undefined) return <>{label}</>

  return (
    <a
      href={siteUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-w-0 items-center gap-1.5 text-ink transition-colors hover:text-accent"
      title="Auf LigaInsider öffnen"
    >
      <span className="truncate">{label}</span>
      <ExternalLink
        size={13}
        aria-hidden="true"
        className="shrink-0 text-faint"
      />
    </a>
  )
}

/**
 * One headline.
 *
 * The face is the club page's — a player's own page shows twenty rows about
 * one man and a column of the same portrait would say nothing. Everything
 * else is shared: the title, then a quiet meta line of whatever the page gave
 * us, in the order a reader scans it (who, what sort of news, when).
 *
 * **The time is printed as ligainsider wrote it.** `Vor 3 Std.` on a club's
 * page and `03.12.2026 - 10:48` on a player's: the first is already relative
 * to the moment the page was fetched and the second is German local time with
 * no zone on it, so turning either into an instant would be inventing
 * precision the source did not offer.
 */
function ArticleRow({
  article,
  siteUrl,
}: {
  article: LigainsiderArticle
  siteUrl: string | undefined
}) {
  // The site, not the proxy — and if we somehow have no site, no link.
  const origin = originOf(siteUrl)
  const href = origin === undefined ? undefined : `${origin}${article.path}`

  const meta = [article.playerName, article.tag, article.time].filter(
    (part): part is string => part !== undefined,
  )

  const body = (
    <>
      {article.image !== undefined && (
        <Avatar src={article.image} name={article.playerName} size={40} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">
          {article.title}
        </span>
        {meta.length > 0 && (
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            <NewsCategoryIcon tag={article.tag} />
            <span className="truncate">{meta.join(' · ')}</span>
          </span>
        )}
      </span>
      {article.commentCount !== undefined && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-faint">
          <MessageSquare size={13} aria-hidden="true" />
          <span className="nums">{article.commentCount}</span>
        </span>
      )}
    </>
  )

  const className = 'flex w-full items-center gap-3 px-4 py-3 text-left'

  if (href === undefined) return <div className={className}>{body}</div>

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className} transition-colors hover:bg-surface-2/60`}
    >
      {body}
    </a>
  )
}

/**
 * `https://www.ligainsider.de/michael-olise_37170/` → `https://www.ligainsider.de`.
 *
 * The article paths are site-relative, so they need the site in front of them,
 * and the one URL this component is handed is a page of it. Anything that is
 * not a URL yields nothing and the rows render without links rather than with
 * broken ones.
 */
function originOf(url: string | undefined): string | undefined {
  if (url === undefined) return undefined
  try {
    return new URL(url).origin
  } catch {
    return undefined
  }
}
