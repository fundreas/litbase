import { ExternalLink, Newspaper } from 'lucide-react'

import { useLigainsiderTarget } from '@/api/hooks/useLigainsiderNews'

/**
 * The way out to ligainsider.de — **only where the app has no news of its
 * own.**
 *
 * A full-width row in the same clothes as a card, last on the page: where to go
 * *next*, after the page has said what it knows. It opens in a new tab,
 * because the reader is leaving the app for another site and the back gesture
 * should bring them back to this page rather than to wherever they went on
 * ligainsider.
 *
 * **It disappears the moment there is a [news
 * view](./ligainsider/LigainsiderNewsTab.tsx).** With a proxy configured the
 * news is a tab of this very page, the bar carries it, and the news view's own
 * heading links on to ligainsider.de — so a row here pointing at the same
 * place would be the third copy of one idea on one screen. It is the fallback
 * and nothing else now: no proxy, no news tab, this row.
 *
 * Renders nothing until the index has loaded, and nothing at all for an id the
 * index does not know — a player the pairing script could not place, or a
 * competition ligainsider does not cover. A row that said "no link" would be a
 * row about the app's shortcomings.
 */
export function LigainsiderLink({
  kind,
  id,
  name,
}: {
  kind: 'player' | 'team'
  /** The Kickbase id of the player or club. */
  id: string
  /** For the line under the title — "Aktuelle News zu Michael Olise". */
  name: string | undefined
}) {
  const target = useLigainsiderTarget(kind, id)

  if (target.siteUrl === undefined || target.hasNews) return null

  return (
    <a
      href={target.siteUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 transition-colors hover:bg-surface-2/60"
    >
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
      <ExternalLink
        size={14}
        aria-hidden="true"
        className="shrink-0 text-faint"
      />
    </a>
  )
}
