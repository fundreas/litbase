import type { ReactNode } from 'react'
import { Link } from 'react-router'

import type { DuelPlayer, DuelRoster } from '@/api/models'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { Pair } from '@/lib/duelCompare/types'
import { points as formatPoints } from '@/lib/format'

/**
 * **The pieces every card on the [Vergleich](./DuelCompareTab.tsx) is built
 * out of** — the card itself, a mirrored bar, a two-column split and a player
 * chip.
 *
 * They are here rather than inside the tab for one reason: the tab is a dozen
 * cards that all have to look like one page. Manager A is always on the left
 * and manager B on the right, matching the header's scoreline; a figure is
 * always in the app's `nums` face; a leading side is always the full accent
 * and a trailing one the faded version of it. Every one of those is a decision
 * that would have drifted if each card made it for itself.
 */

/** A section of the tab: a quiet heading over a block of its own. */
export function CompareCard({
  title,
  hint,
  children,
  className,
}: {
  title: string
  /** One line under the heading, for a formula or a caveat. */
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn('rounded-card border border-line bg-surface', className)}
    >
      <div className="flex flex-col gap-0.5 px-3 pt-2.5">
        <h3 className="text-[0.625rem] font-semibold tracking-wider text-faint uppercase">
          {title}
        </h3>
        {hint !== undefined && (
          <p className="text-[0.6875rem] text-muted">{hint}</p>
        )}
      </div>
      <div className="px-3 pt-2 pb-3">{children}</div>
    </section>
  )
}

/**
 * **One figure against its opposite number**, as two bars growing out of a
 * shared centre line.
 *
 * A mirrored pair rather than two bars side by side: the question is never
 * *how big* but *which of the two is bigger and by how much*, and a common
 * baseline in the middle answers it without the reader comparing two lengths
 * at opposite ends of a card. Both bars are scaled against the larger of the
 * two, so the leader's is always full width and the gap is the thing being
 * read.
 *
 * A figure that is not known yet draws a dash and no bar at all — the page
 * header does the same with the scoreline before kick-off, and a bar at zero
 * would claim a manager scored nothing rather than that nobody has yet.
 *
 * Negative points draw no bar either. A bar growing leftwards out of the
 * centre of a mirrored pair is indistinguishable from the opponent's, and an
 * axis is more than one row of a card can earn.
 */
export function MirrorRow({
  label,
  values,
  format = formatPoints,
  note,
}: {
  label: string
  values: Pair<number | undefined>
  /** How the two figures are spelled; points by default. */
  format?: (value: number | undefined) => string
  /** A quieter second line under each figure. */
  note?: Pair<string | undefined>
}) {
  const scale = Math.max(values[0] ?? 0, values[1] ?? 0, 0)
  const share = (value: number | undefined) =>
    value === undefined || value <= 0 || scale <= 0 ? 0 : value / scale

  const leader =
    values[0] === undefined || values[1] === undefined
      ? undefined
      : values[0] > values[1]
        ? 0
        : values[1] > values[0]
          ? 1
          : undefined

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <Figure
          value={format(values[0])}
          note={note?.[0]}
          align="left"
          isLeader={leader === 0}
        />
        <span className="shrink-0 text-center text-[0.625rem] tracking-wide text-faint uppercase">
          {label}
        </span>
        <Figure
          value={format(values[1])}
          note={note?.[1]}
          align="right"
          isLeader={leader === 1}
        />
      </div>

      <div aria-hidden="true" className="flex items-center gap-0.5">
        <span className="flex h-1.5 min-w-0 flex-1 justify-end overflow-hidden rounded-l-full bg-surface-2">
          <span
            style={{ width: `${String(share(values[0]) * 100)}%` }}
            className={cn(
              'h-full rounded-l-full transition-[width]',
              leader === 0 ? 'bg-accent' : 'bg-accent/35',
            )}
          />
        </span>
        <span className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-r-full bg-surface-2">
          <span
            style={{ width: `${String(share(values[1]) * 100)}%` }}
            className={cn(
              'h-full rounded-r-full transition-[width]',
              leader === 1 ? 'bg-accent' : 'bg-accent/35',
            )}
          />
        </span>
      </div>
    </div>
  )
}

function Figure({
  value,
  note,
  align,
  isLeader,
}: {
  value: string
  note?: string
  align: 'left' | 'right'
  isLeader: boolean
}) {
  return (
    <span
      className={cn(
        'min-w-0 flex-1 truncate',
        align === 'right' && 'text-right',
      )}
    >
      <span
        className={cn(
          'nums block truncate text-sm font-semibold',
          isLeader ? 'text-ink' : 'text-muted',
        )}
      >
        {value}
      </span>
      {note !== undefined && (
        <span className="nums block truncate text-[0.625rem] text-faint">
          {note}
        </span>
      )}
    </span>
  )
}

/**
 * **Two columns, manager A left and manager B right** — the arrangement the
 * page header establishes and every card on this tab keeps.
 *
 * It is a grid rather than a flex row so the two halves are the same width
 * whatever is in them: a card where one manager's column is wider because his
 * best player has a longer name would read as a card about him.
 */
export function SplitColumns({
  left,
  right,
  className,
}: {
  left: ReactNode
  right: ReactNode
  className?: string
}) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      <div className="flex min-w-0 flex-col gap-1.5">{left}</div>
      <div className="flex min-w-0 flex-col gap-1.5">{right}</div>
    </div>
  )
}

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
