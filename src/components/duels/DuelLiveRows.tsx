import { ArrowUp, Flag, RefreshCcw, Repeat2 } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  EventGlyph,
  PenaltyMissedGlyph,
  SwapMark,
} from '@/components/player/statGlyphs'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { HighlightKind } from '@/lib/duelLive/eventCodes'
import type {
  DoubleEdgedRow,
  EventRow,
  Impact,
  LeadChangeRow,
  SubstitutionRow,
  WhistleRow,
} from '@/lib/duelLive/types'
import { isSuperPoints } from '@/lib/eventFilter'
import { delta, points as formatPoints } from '@/lib/format'

/**
 * The rows of the duel's [live log](./DuelLiveTab.tsx), one component per
 * kind. Everything about *which* rows exist and *what score* each carries is
 * the [pure log](../../lib/duelLive/log.ts)'s; these only draw.
 *
 * **Two columns around a spine**, as the
 * [match timeline](../matchday/MatchTimelineTab.tsx) draws a match: the first
 * manager's rows swing left, the second's right, the minute sits on the spine
 * between them. The spine is drawn once behind the list by the tab, and the
 * grid is `1fr auto 1fr`, so it is centred by construction.
 */

/** What every row needs to know about the duel it belongs to. */
export interface LiveRowContext {
  /** Manager names in side order — "du" for the viewer. */
  names: string[]
  /** The viewer's side, if they are in this duel. */
  viewerSide: number | undefined
  /** Opens a player's breakdown. */
  onOpen: (playerId: string) => void
  /** Rows that arrived while the tab was open, for the entrance animation. */
  isFresh: (id: string) => boolean
}

const ROW_GRID = 'grid grid-cols-[1fr_auto_1fr] items-start gap-1'

/** A highlight's mark, out of the shared set. */
function HighlightMark({
  kind,
  size = 14,
}: {
  kind: HighlightKind
  size?: number
}) {
  return kind === 'penaltyMissed' ? (
    <PenaltyMissedGlyph size={size} />
  ) : (
    <EventGlyph kind={kind} size={size} />
  )
}

/**
 * `72'` on the spine. `bg-canvas` keeps the rule from running through the
 * digits; a revised entry carries the breakdown's ↻ beside its minute.
 */
function Minute({
  minute,
  isRevised = false,
}: {
  minute: number
  isRevised?: boolean
}) {
  return (
    <span className="nums flex w-10 shrink-0 items-center justify-center gap-0.5 bg-canvas py-0.5 text-xs font-semibold text-faint">
      {isRevised && (
        <RefreshCcw size={9} aria-hidden="true" className="shrink-0" />
      )}
      {minute}&#39;
      {isRevised && <span className="sr-only">, nachträglich</span>}
    </span>
  )
}

/** `834 : 824`, in side order, the score after a row. */
function Score({ score }: { score: number[] }) {
  return (
    <span className="nums text-[0.6875rem] text-faint">
      {score.map((value) => formatPoints(value)).join(' : ')}
    </span>
  )
}

/**
 * The face, the name and the line under it, plus whatever sits against the
 * spine. `align="right"` is the left half — the content hugs the spine, the
 * face is outermost — and `align="left"` the same row read the other way.
 */
function PlayerBody({
  align,
  image,
  name,
  line,
  trailing,
  isViewer,
  onClick,
  className,
}: {
  align: 'left' | 'right'
  image?: string
  name: string
  line: ReactNode
  trailing?: ReactNode
  isViewer: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors',
        'hover:bg-surface-2',
        align === 'left' && 'flex-row-reverse text-right',
        className,
      )}
    >
      <Avatar
        src={image}
        name={name}
        size={28}
        // The viewer's own players wear the accent, as on the pitch.
        className={cn(isViewer && 'ring-2 ring-accent')}
      />
      <span
        className={cn(
          'min-w-0 flex-1',
          align === 'right' ? 'text-right' : 'text-left',
        )}
      >
        <span className="block truncate text-sm font-medium text-ink">
          {name}
        </span>
        <span className="block truncate text-xs text-muted">{line}</span>
      </span>
      {trailing}
    </button>
  )
}

function PointsFigure({
  points,
  isStruck = false,
}: {
  points: number
  isStruck?: boolean
}) {
  return (
    <span
      className={cn(
        'nums shrink-0 text-sm',
        isSuperPoints(points) ? 'font-extrabold' : 'font-semibold',
        points > 0 ? 'text-positive' : 'text-negative',
        isStruck && 'line-through opacity-60',
      )}
    >
      {delta(points)}
    </span>
  )
}

/**
 * **One action.** Heavy at ten points either way, as in the breakdown.
 *
 * **A highlight** — goal, assist, own goal, a red or second yellow card, a
 * penalty saved or missed — gets a tinted body in the direction of its points
 * and its mark from the shared [glyphs](../player/statGlyphs.tsx), and pops in
 * when it arrives while the tab is open. That is the whole of this page's
 * "notification": no push, no sound, no vibration.
 *
 * A row Kickbase has since **taken back** is struck through rather than
 * removed: its points did arrive, the score under it is the score at that
 * moment, and the takeback moved the score later on.
 */
export function LiveEventRow({
  row,
  context,
}: {
  row: EventRow
  context: LiveRowContext
}) {
  const align = row.side === 0 ? 'right' : 'left'
  const isHighlight = row.highlight !== undefined

  return (
    <li
      className={cn(
        ROW_GRID,
        'py-1',
        isHighlight && context.isFresh(row.id) && 'animate-pop-in',
      )}
    >
      {row.side === 0 ? null : (
        <>
          <span />
          <Minute minute={row.minute} isRevised={row.phase === 'revised'} />
        </>
      )}
      <div
        className={cn(
          'flex min-w-0 flex-col gap-0.5',
          align === 'right' ? 'items-end' : 'items-start',
        )}
      >
        <PlayerBody
          align={align}
          image={row.playerImage}
          name={row.playerName}
          isViewer={row.side === context.viewerSide}
          onClick={() => {
            context.onOpen(row.playerId)
          }}
          className={cn(
            'w-full',
            isHighlight &&
              (row.points >= 0
                ? 'bg-positive/10 hover:bg-positive/15'
                : 'bg-negative/10 hover:bg-negative/15'),
          )}
          line={
            <span
              className={cn(
                'inline-flex max-w-full items-center gap-1',
                align === 'right' && 'flex-row-reverse',
                row.isReversed && 'line-through',
                isSuperPoints(row.points) && 'font-semibold text-ink',
              )}
              title={row.isReversed ? 'Zurückgenommen' : undefined}
            >
              {row.highlight !== undefined && (
                <HighlightMark kind={row.highlight} size={12} />
              )}
              <span className="truncate">{row.name}</span>
            </span>
          }
          trailing={
            <PointsFigure points={row.points} isStruck={row.isReversed} />
          }
        />
        <span className="px-1.5">
          <Score score={row.score} />
        </span>
      </div>
      {row.side === 0 ? (
        <>
          <Minute minute={row.minute} isRevised={row.phase === 'revised'} />
          <span />
        </>
      ) : null}
    </li>
  )
}

/**
 * Who came on and who went off. Worth nothing, and shown whatever the filter:
 * a player leaving the pitch is the end of what he can add to the duel, and
 * the figure he leaves on is the one that counts.
 */
export function LiveSubstitutionRow({
  row,
  context,
}: {
  row: SubstitutionRow
  context: LiveRowContext
}) {
  const align = row.side === 0 ? 'right' : 'left'
  const isOff = row.direction === 'out'

  return (
    <li className={cn(ROW_GRID, 'py-1')}>
      {row.side === 0 ? (
        <>
          <SubBody row={row} align={align} isOff={isOff} context={context} />
          <Minute minute={row.minute} />
          <span />
        </>
      ) : (
        <>
          <span />
          <Minute minute={row.minute} />
          <SubBody row={row} align={align} isOff={isOff} context={context} />
        </>
      )}
    </li>
  )
}

function SubBody({
  row,
  align,
  isOff,
  context,
}: {
  row: SubstitutionRow
  align: 'left' | 'right'
  isOff: boolean
  context: LiveRowContext
}) {
  return (
    <PlayerBody
      align={align}
      image={row.playerImage}
      name={row.playerName}
      isViewer={row.side === context.viewerSide}
      onClick={() => {
        context.onOpen(row.playerId)
      }}
      className="opacity-80"
      line={
        <span
          className={cn(
            'inline-flex items-center gap-1',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          <SwapMark direction={isOff ? 'out' : 'in'} size={11} />
          {isOff
            ? `ausgewechselt · endet bei ${formatPoints(row.points)}`
            : 'eingewechselt'}
        </span>
      }
    />
  )
}

/**
 * **One goal, both sides.** The scorer on his manager's half, every goal
 * conceded it cost on the other — the keeper, the back four — and the minute
 * on the spine between them, under the ball. One row, because it was one
 * thing that happened, and two unrelated rows a line apart would make the
 * reader do the pairing.
 */
export function LiveDoubleEdgedRow({
  row,
  context,
}: {
  row: DoubleEdgedRow
  context: LiveRowContext
}) {
  const bySide = (side: number) =>
    row.impacts.filter((impact) => impact.side === side)
  const scorer = row.impacts[0]

  return (
    <li
      className={cn(
        'my-1 rounded-xl border border-line bg-surface py-1',
        context.isFresh(row.id) && 'animate-pop-in',
      )}
    >
      <div className={ROW_GRID}>
        <ImpactColumn impacts={bySide(0)} align="right" context={context} />
        <span className="flex w-10 flex-col items-center gap-1 pt-1.5">
          {scorer?.highlight !== undefined && (
            <HighlightMark kind={scorer.highlight} size={14} />
          )}
          <span className="nums text-xs font-semibold text-faint">
            {row.minute}&#39;
          </span>
        </span>
        <ImpactColumn impacts={bySide(1)} align="left" context={context} />
      </div>
      <p className="text-center">
        <Score score={row.score} />
      </p>
    </li>
  )
}

function ImpactColumn({
  impacts,
  align,
  context,
}: {
  impacts: Impact[]
  align: 'left' | 'right'
  context: LiveRowContext
}) {
  return (
    <div className="flex min-w-0 flex-col">
      {impacts.map((impact) => (
        <PlayerBody
          key={impact.eventId}
          align={align}
          image={impact.playerImage}
          name={impact.playerName}
          isViewer={impact.side === context.viewerSide}
          onClick={() => {
            context.onOpen(impact.playerId)
          }}
          line={impact.name}
          trailing={<PointsFigure points={impact.points} />}
        />
      ))}
    </div>
  )
}

/** A full-width rule with a pill on it — the shape every divider shares. */
function Divider({
  icon,
  children,
  tone = 'neutral',
  isDashed = false,
}: {
  icon?: ReactNode
  children: ReactNode
  tone?: 'neutral' | 'accent'
  isDashed?: boolean
}) {
  const rule = cn(
    'h-px flex-1',
    isDashed
      ? 'border-t border-dashed border-accent/60'
      : tone === 'accent'
        ? 'bg-accent/50'
        : 'bg-line',
  )

  return (
    <li className="flex items-center gap-2 py-2">
      <span aria-hidden="true" className={rule} />
      <span
        className={cn(
          'flex min-w-0 shrink items-center gap-1.5 rounded-full border px-2.5 py-0.5',
          'text-[0.6875rem] font-semibold',
          tone === 'accent'
            ? 'border-accent/50 bg-accent/10 text-accent'
            : 'border-line bg-surface text-muted',
        )}
      >
        {icon}
        <span className="nums truncate">{children}</span>
      </span>
      <span aria-hidden="true" className={rule} />
    </li>
  )
}

/** `834:824`, as a divider spells it. */
function scoreText(score: number[]): string {
  return score.map((value) => formatPoints(value)).join(':')
}

/** "du +84 · GOATstaller +31", skipping sides with nothing to report. */
function perSide(names: string[], values: (number | undefined)[]): string {
  return values
    .flatMap((value, side) =>
      value === undefined ? [] : [`${names[side] ?? ''} ${delta(value)}`],
    )
    .join(' · ')
}

/**
 * The lead changed hands, or the sides drew level — worded from the reader's
 * side when they are in the duel. Accent when the reader has just gone ahead.
 */
export function LiveLeadChangeRow({
  row,
  context,
}: {
  row: LeadChangeRow
  context: LiveRowContext
}) {
  const score = scoreText(row.score)
  const isViewer = row.leader !== undefined && row.leader === context.viewerSide

  return (
    <Divider
      tone={isViewer ? 'accent' : 'neutral'}
      icon={<Repeat2 size={12} aria-hidden="true" className="shrink-0" />}
    >
      {row.leader === undefined
        ? `Ausgleich — ${score}`
        : isViewer
          ? `Führungswechsel — du führst ${score}`
          : `Führungswechsel — ${context.names[row.leader] ?? ''} führt ${score}`}
    </Divider>
  )
}

/** A match over, and what each manager took out of it. */
export function LiveWhistleRow({
  row,
  label,
  context,
}: {
  row: WhistleRow
  /** `BVB–FCB`, or nothing if the fixture list has not landed. */
  label: string | undefined
  context: LiveRowContext
}) {
  return (
    <Divider icon={<Flag size={12} aria-hidden="true" className="shrink-0" />}>
      {`Abpfiff${label === undefined ? '' : ` ${label}`}: ${perSide(context.names, row.taken)}`}
    </Divider>
  )
}

/**
 * **Where the reader left off.** Everything above it arrived while they were
 * away, and the pill says what it did to each side.
 */
export function LiveSinceRow({
  swing,
  context,
}: {
  swing: number[]
  context: LiveRowContext
}) {
  return (
    <Divider
      tone="accent"
      isDashed
      icon={<ArrowUp size={12} aria-hidden="true" className="shrink-0" />}
    >
      {`seit du weg warst: ${perSide(context.names, swing)}`}
    </Divider>
  )
}
