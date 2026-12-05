import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { points as formatPoints } from '@/lib/format'
import type { Pair } from '@/lib/pair'

/**
 * **The pieces every side-by-side card in the app is built out of** — the card
 * itself, a mirrored bar and a two-column split.
 *
 * They were written for the [duel's Vergleich](../duels/DuelCompareTab.tsx)
 * and now serve the [player comparison](./PlayerCompareView.tsx) as well,
 * which is why they live here rather than inside either feature. The reason
 * they are shared is the reason they existed in the first place: a page of a
 * dozen comparisons has to look like *one* page. Side A is always on the left
 * and side B on the right, matching whatever header the page carries; a figure
 * is always in the app's `nums` face; a leading side is always the full colour
 * and a trailing one the faded version of it. Every one of those is a decision
 * that would have drifted if each card made it for itself.
 */

/** A section of a comparison: a quiet heading over a block of its own. */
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
 * A figure that is not known yet draws a dash and no bar at all — the duel
 * header does the same with the scoreline before kick-off, and a bar at zero
 * would claim a side scored nothing rather than that nobody has yet.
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
  lowerIsBetter = false,
  tone,
}: {
  label: string
  values: Pair<number | undefined>
  /** How the two figures are spelled; points by default. */
  format?: (value: number | undefined) => string
  /** A quieter second line under each figure. */
  note?: Pair<string | undefined>
  /**
   * **The smaller figure wins this row** — euros per point, yellow cards,
   * anything where more is worse.
   *
   * Both halves of the row follow the meaning rather than the magnitude: the
   * smaller side is the one marked as leading, *and* the bars are scaled
   * against the best figure rather than the largest, so the longer bar is
   * still the better one. Scaling by magnitude here would draw a full-width
   * bar for the player who costs twice as much per point, which is exactly
   * backwards and reads as a win however the figure beside it is coloured.
   */
  lowerIsBetter?: boolean
  /**
   * The two sides' own colours, as CSS values — for a page that gives each
   * subject a colour and keeps it on every card and every chart.
   *
   * Left out, the bars use the app's accent for the leader and a faded accent
   * for the trailer, which is what a duel wants: there the colour says *who is
   * ahead*, not *who is who*.
   */
  tone?: Pair<string>
}) {
  const share = shareOf(values, lowerIsBetter)
  const leader = leaderOf(values, lowerIsBetter)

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
            style={{
              width: `${String(share[0] * 100)}%`,
              backgroundColor: tone?.[0],
            }}
            className={cn(
              'h-full rounded-l-full transition-[width]',
              tone === undefined
                ? leader === 0
                  ? 'bg-accent'
                  : 'bg-accent/35'
                : leader === 0
                  ? undefined
                  : 'opacity-35',
            )}
          />
        </span>
        <span className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-r-full bg-surface-2">
          <span
            style={{
              width: `${String(share[1] * 100)}%`,
              backgroundColor: tone?.[1],
            }}
            className={cn(
              'h-full rounded-r-full transition-[width]',
              tone === undefined
                ? leader === 1
                  ? 'bg-accent'
                  : 'bg-accent/35'
                : leader === 1
                  ? undefined
                  : 'opacity-35',
            )}
          />
        </span>
      </div>
    </div>
  )
}

/**
 * How full each bar is drawn, `0…1`.
 *
 * Higher-is-better scales against the larger figure, so the leader fills the
 * track. Lower-is-better scales the *best* figure against each one — 2 against
 * 3 draws a full bar and a two-thirds bar — so the longer bar still means the
 * better figure. A best of nought has no ratio to give, and then only the
 * nought is drawn.
 */
function shareOf(
  values: Pair<number | undefined>,
  lowerIsBetter: boolean,
): Pair<number> {
  const known: number[] = values.filter(
    (value): value is number => value !== undefined && value >= 0,
  )

  if (!lowerIsBetter) {
    const scale = Math.max(...known, 0)
    const of = (value: number | undefined) =>
      value === undefined || value <= 0 || scale <= 0 ? 0 : value / scale
    return [of(values[0]), of(values[1])]
  }

  const best = known.length === 0 ? undefined : Math.min(...known)
  const of = (value: number | undefined) => {
    if (value === undefined || value < 0 || best === undefined) return 0
    if (best === 0) return value === 0 ? 1 : 0
    return best / value
  }
  return [of(values[0]), of(values[1])]
}

/** Which side the row marks, or `undefined` when the two are level. */
function leaderOf(
  values: Pair<number | undefined>,
  lowerIsBetter: boolean,
): 0 | 1 | undefined {
  const [a, b] = values
  if (a === undefined || b === undefined || a === b) return undefined
  const isFirst = lowerIsBetter ? a < b : a > b
  return isFirst ? 0 : 1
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
 * **Two columns, side A left and side B right** — the arrangement the page
 * header establishes and every card keeps.
 *
 * It is a grid rather than a flex row so the two halves are the same width
 * whatever is in them: a card where one side's column is wider because its
 * subject has a longer name would read as a card about that subject.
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
