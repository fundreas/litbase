import { GitCompare } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

/**
 * **Compare this player with another one** — the second control in the
 * [player header](./PlayerHeader.tsx), beside the
 * [scout toggle](./ScoutToggle.tsx).
 *
 * It sits in the chip line above the tabs for the same reason the scout toggle
 * does: wanting to measure a player against another one is a judgement about
 * the whole of him, as readily made off his market chart as off his points,
 * and a control that disappeared when the tab changed would be hunted for.
 *
 * **A link, not a button.** It goes to a URL — the
 * [picker](../../pages/PlayerComparePage.tsx) with this player fixed as A — so
 * middle-click and *open in new tab* work, and the destination shows on hover.
 * An ordinary push, not a replacement: the comparison is a page of its own and
 * a back press should land back on this player.
 *
 * It is styled as the scout toggle's twin rather than as a button: two
 * controls of different weights at the end of one line would say that one of
 * them is the thing to do, and neither is.
 */
export function CompareToggle({
  leagueId,
  playerId,
  playerName,
}: {
  leagueId: string
  playerId: string
  /** For the spoken label — "Lewandowski vergleichen". */
  playerName: string
}) {
  const action = `${playerName} mit einem anderen Spieler vergleichen`

  return (
    <Link
      to={`/leagues/${leagueId}/compare/${playerId}`}
      aria-label={action}
      title={action}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-2.5 py-1.5',
        'text-xs font-medium transition-colors',
        'border-line bg-surface text-muted hover:border-accent/40 hover:text-ink',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
      )}
    >
      <GitCompare size={13} aria-hidden="true" className="shrink-0" />
      Vergleichen
    </Link>
  )
}
