import { ArrowLeftRight, Repeat } from 'lucide-react'
import { Link } from 'react-router'

import { POSITION_LABEL, POSITION_NAME, type PlayerDetail } from '@/api/models'
import { SIDE_DOT } from '@/components/compare/sides'
import { Avatar } from '@/components/ui/Avatar'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/cn'
import { moneyShort } from '@/lib/format'
import type { Pair } from '@/lib/pair'

/**
 * **Who is being compared, pinned to the top of the page.**
 *
 * It sticks under the app header for one reason: the cards below are a dozen
 * mirrored rows with no portraits on them, and a reader who has scrolled four
 * cards down has nothing on screen saying which half is whose. Position alone
 * carries that only while both names are visible — so the names stay visible,
 * and each carries the colour its bars and its chart line use.
 *
 * **Both names are links to their own pages**, which is the rule everywhere in
 * this app: a player's name and face are the way to the player. They are
 * ordinary pushes, not replacements — the comparison is a page in its own
 * right, and coming back to it from a player is what the back gesture is for.
 *
 * **The two controls are deliberately small and at the ends.** Swapping sides
 * and changing the opponent are adjustments to a comparison that is already on
 * screen, not the point of the screen; sized like the page's buttons they
 * would compete with the Fazit directly beneath them.
 *
 * The right-hand half renders a skeleton until B's profile lands, rather than
 * the whole header waiting: A is known from the moment the route resolves, and
 * holding his name back until a second request returns would blank a header
 * that has nothing to wait for.
 */
export function PlayerCompareHeader({
  players,
  owners,
  leagueId,
  swapHref,
  pickHref,
}: {
  /** A then B. B is `undefined` until his profile lands. */
  players: Pair<PlayerDetail | undefined>
  /** Who holds each in this league — the name, or `undefined` for *frei*. */
  owners: Pair<string | undefined>
  leagueId: string
  /** The same comparison with the sides reversed. */
  swapHref: string
  /** Back to the picker, player A kept. */
  pickHref: string
}) {
  return (
    <div className="sticky top-[var(--header-total)] z-10 -mx-3 border-b border-line bg-canvas/95 px-3 py-2 backdrop-blur">
      <div className="flex items-start gap-2">
        <Side
          player={players[0]}
          owner={owners[0]}
          leagueId={leagueId}
          side={0}
        />

        {/* The two controls live between the portraits, where the axis of the
            comparison already is: swapping is about the pair rather than
            about either half of it. */}
        <div className="flex shrink-0 flex-col items-center gap-1 pt-1">
          <Link
            to={swapHref}
            replace
            title="Seiten tauschen"
            aria-label="Seiten tauschen"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:border-accent/40 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <ArrowLeftRight size={15} aria-hidden="true" />
          </Link>
          <Link
            to={pickHref}
            title="Anderen Spieler wählen"
            aria-label="Anderen Spieler wählen"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:border-accent/40 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <Repeat size={15} aria-hidden="true" />
          </Link>
        </div>

        <Side
          player={players[1]}
          owner={owners[1]}
          leagueId={leagueId}
          side={1}
          align="right"
        />
      </div>
    </div>
  )
}

function Side({
  player,
  owner,
  leagueId,
  side,
  align = 'left',
}: {
  player: PlayerDetail | undefined
  owner: string | undefined
  leagueId: string
  side: 0 | 1
  align?: 'left' | 'right'
}) {
  if (player === undefined) {
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    )
  }

  return (
    <Link
      to={`/leagues/${leagueId}/players/${player.id}`}
      title={`${player.lastName} ansehen`}
      className={cn(
        '-mx-1 flex min-w-0 flex-1 gap-2 rounded-lg px-1 py-0.5 transition-colors hover:bg-surface-2',
        align === 'right' && 'flex-row-reverse',
      )}
    >
      <Avatar
        src={player.image}
        name={player.lastName}
        size={40}
        square
        className="shrink-0 bg-surface-2"
      />

      <span className={cn('min-w-0 flex-1', align === 'right' && 'text-right')}>
        <span
          className={cn(
            'flex min-w-0 items-center gap-1.5',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          <span
            aria-hidden="true"
            className={cn('h-2 w-2 shrink-0 rounded-full', SIDE_DOT[side])}
          />
          <span className="min-w-0 truncate text-sm font-semibold text-ink">
            {player.lastName}
          </span>
        </span>

        <span
          className={cn(
            'mt-0.5 flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          <Avatar
            src={player.teamImage}
            name={player.teamName}
            size={13}
            square
            className="bg-transparent"
          />
          <span title={POSITION_NAME[player.position]}>
            {POSITION_LABEL[player.position]}
          </span>
          <span className="nums truncate">
            {moneyShort(player.marketValue)}
          </span>
        </span>

        {/* Whose he is, in this league. "frei" is drawn rather than left out:
            on a page about two players it is half the answer to *can I even
            have him*, and a missing line reads as a figure that failed to
            load. */}
        <span
          className={cn(
            'mt-0.5 block truncate text-[0.625rem] text-faint',
            align === 'right' && 'text-right',
          )}
        >
          {owner ?? 'frei'}
        </span>
      </span>
    </Link>
  )
}
