import { Link } from 'react-router'

import type { DuelPlayer, DuelRoster } from '@/api/models'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import { points as formatPoints } from '@/lib/format'

/**
 * **The two duel-specific pieces of the [Vergleich](./DuelCompareTab.tsx)** —
 * a manager's name over their half of a card, and a player chip small enough
 * to sit in one.
 *
 * The card, the mirrored bar and the two-column split used to live here too.
 * They moved to [`CompareCard`](../compare/CompareCard.tsx) when the
 * [player comparison](../compare/PlayerCompareView.tsx) was built on the same
 * layout: those three know nothing about a duel, and two copies of a mirrored
 * bar is how the two pages would have stopped looking like one idea.
 */

/**
 * A manager's name over their half of a split card — **and the way to them.**
 *
 * The same link every other half of this page offers, matchday and all, so a
 * name is a name wherever it appears on the duel. The avatar is the plain one
 * rather than the [starred](../manager/ManagerAvatar.tsx) version: at 16px a
 * crown of stars is a smudge, which is the reason the switch bar gives too.
 */
export function SideHeading({
  roster,
  leagueId,
  day,
  align = 'left',
}: {
  roster: DuelRoster
  leagueId: string | undefined
  day: number | undefined
  align?: 'left' | 'right'
}) {
  const body = (
    <>
      <Avatar src={roster.manager.image} name={roster.manager.name} size={16} />
      <span className="truncate text-[0.625rem] font-semibold tracking-wide text-muted uppercase">
        {roster.manager.name}
      </span>
    </>
  )

  const className = cn(
    '-mx-1 flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5',
    align === 'right' && 'flex-row-reverse',
  )

  if (leagueId === undefined) {
    return <span className={className}>{body}</span>
  }

  return (
    <Link
      to={`/leagues/${leagueId}/managers/${roster.manager.id}?day=${String(day ?? '')}`}
      title={`${roster.manager.name} ansehen`}
      className={cn(className, 'transition-colors hover:bg-surface-2')}
    >
      {body}
    </Link>
  )
}

/**
 * **One player, small** — a portrait, a name and his figure, linking to his
 * page.
 *
 * The [row](./DuelPlayerRow.tsx) the other two tabs draw carries a fixture, a
 * scoreline and a team sheet, and is the right thing in a list of twenty-two.
 * Inside a half-width card it is too much furniture for one name, so this is
 * the reduced form — the same portrait and the same destination, nothing else.
 */
export function ComparePlayerChip({
  player,
  leagueId,
  value,
  tone = 'neutral',
  caption,
}: {
  player: DuelPlayer
  leagueId: string | undefined
  /** What is written on the right; the player's points by default. */
  value?: string
  tone?: 'neutral' | 'positive' | 'negative'
  /** A quieter line under the name. */
  caption?: string
}) {
  const body = (
    <>
      <Avatar
        src={player.image}
        name={player.name}
        size={24}
        className="shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-ink">{player.name}</span>
        {caption !== undefined && (
          <span className="block truncate text-[0.625rem] text-faint">
            {caption}
          </span>
        )}
      </span>
      <span
        className={cn(
          'nums shrink-0 text-xs font-semibold',
          tone === 'positive' && 'text-positive',
          tone === 'negative' && 'text-negative',
          tone === 'neutral' && 'text-ink',
        )}
      >
        {value ?? formatPoints(player.points)}
      </span>
    </>
  )

  const className =
    'flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface-2/40 px-1.5 py-1'

  if (leagueId === undefined) {
    return <span className={className}>{body}</span>
  }

  return (
    <Link
      to={`/leagues/${leagueId}/players/${player.id}`}
      title={`${player.name} ansehen`}
      className={cn(className, 'transition-colors hover:bg-surface-2')}
    >
      {body}
    </Link>
  )
}
