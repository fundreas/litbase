import { ChevronRight, ExternalLink, Newspaper } from 'lucide-react'
import { Link } from 'react-router'

import { useLigainsiderTarget } from '@/api/hooks/useLigainsiderNews'

/**
 * The way to ligainsider's news — **into the app where that is possible, out
 * to the site where it is not.**
 *
 * It is one row either way, in the same clothes as a card, last on the page:
 * where to go *next*, after the page has said what it knows. What changes is
 * where it goes.
 *
 * | | |
 * | --- | --- |
 * | A proxy is configured | the app's own [news page](./ligainsider/LigainsiderNewsTab.tsx), one tap away and still in the app |
 * | None is | ligainsider.de itself, in a new tab, exactly as before |
 *
 * The second is not a degraded mode to be ashamed of — it is what this row was
 * for two months, and it lands the reader on the very page the headlines are
 * on. See [the docs](../../docs/ligainsider.md).
 *
 * Renders nothing until the index has loaded, and nothing at all for an id the
 * index does not know — a player the pairing script could not place, or a
 * competition ligainsider does not cover. A row that said "no link" would be a
 * row about the app's shortcomings.
 *
 * The external form opens in a new tab: the reader is leaving the app for
 * another site, and the back gesture should bring them back to this page, not
 * to wherever they went on ligainsider.
 */
export function LigainsiderLink({
  kind,
  id,
  name,
  leagueId,
}: {
  kind: 'player' | 'team'
  /** The Kickbase id of the player or club. */
  id: string
  /** For the line under the title — "Aktuelle News zu Michael Olise". */
  name: string | undefined
  /** The league the news page lives under; every route in the app is in one. */
  leagueId: string | undefined
}) {
  const target = useLigainsiderTarget(kind, id)

  if (target.siteUrl === undefined) return null

  const className =
    'flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 transition-colors hover:bg-surface-2/60'

  const body = (
    <>
      <Newspaper
        size={18}
        aria-hidden="true"
        className="shrink-0 text-accent"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">
          News auf LigaInsider
        </span>
        <span className="block truncate text-xs text-muted">
          {name === undefined
            ? 'Verletzungen, Aufstellungen, Transfers'
            : `Aktuelle News zu ${name}`}
        </span>
      </span>
    </>
  )

  if (target.hasNews && leagueId !== undefined) {
    const segment = kind === 'player' ? 'players' : 'teams'
    return (
      <Link
        to={`/leagues/${leagueId}/${segment}/${id}/news`}
        className={className}
      >
        {body}
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="shrink-0 text-faint"
        />
      </Link>
    )
  }

  return (
    <a
      href={target.siteUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {body}
      <ExternalLink
        size={14}
        aria-hidden="true"
        className="shrink-0 text-faint"
      />
    </a>
  )
}
