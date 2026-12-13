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
 * The rows of a [live log](./LiveLog.tsx), one component per kind.
 * Everything about *which* rows exist and *what score* each carries is the
 * [pure log](../../lib/duelLive/log.ts)'s; these only draw.
 *
 * **The minutes on a spine down the left, the rows left and right of what
 * remains.** The log used to split around a centre spine — the first side's
 * rows left, the second's right — and that halved the room every row had: a
 * name and "Torschuss aufs Tor (Mittelfeld)" side by side in 170px truncated
 * both. Now the minute sits in its own column on the left and each row gets
 * most of the rest of the width, but **keeps its side**: the first side's rows
 * against the spine, the second's against the right edge and mirrored, the
 * same left-and-right the header and the tug of war above use. A stripe on the
 * row's outer edge in that side's colour, and that side's figure in bold in
 * the score under it, say whose row it is a second and a third time.
 *
 * The spine is drawn once behind the list by the [log](./LiveLog.tsx), through
 * the middle of {@link SPINE_COLUMN}, so every row's minute sits on it by
 * construction.
 */

/** A side's colours: a fill, a bar, a stripe. */
export interface SideTone {
  bg: string
  fill: string
  border: string
}

/** What every row needs to know about the log it belongs to. */
export interface LiveRowContext {
  /** Side names in side order — "du" for the viewer. */
  names: string[]
  /** One tone per side. */
  tones: SideTone[]
  /** The viewer's side, if they are one of them. */
  viewerSide: number | undefined
  /** Opens a player's breakdown. */
  onOpen: (playerId: string) => void
  /** Rows that arrived while the tab was open, for the entrance animation. */
  isFresh: (id: string) => boolean
}

/** The spine's column — also where the [log](./LiveLog.tsx) draws the rule. */
export const SPINE_COLUMN = 'w-11'
/** The left offset of the rule: half of {@link SPINE_COLUMN}. */
export const SPINE_LEFT = 'left-[1.375rem]'

const ROW = 'flex items-start gap-1.5'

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
  mark,
}: {
  minute: number
  isRevised?: boolean
  /** A highlight's glyph, set above the minute. */
  mark?: ReactNode
}) {
  return (
    <span
      className={cn(
        SPINE_COLUMN,
        'nums mt-1.5 flex shrink-0 flex-col items-center gap-0.5 bg-canvas py-0.5 text-xs font-semibold text-faint',
      )}
    >
      {mark}
      <span className="flex items-center gap-0.5">
        {isRevised && (
          <RefreshCcw size={9} aria-hidden="true" className="shrink-0" />
        )}
        {minute}&#39;
      </span>
      {isRevised && <span className="sr-only">, nachträglich</span>}
    </span>
  )
}

/**
 * `834 : 824`, in side order, the score after a row — the side the row
 * belongs to in ink, so it says whose row it is a second time.
 */
function Score({ score, side }: { score: number[]; side?: number }) {
  return (
    <span className="nums text-[0.6875rem] text-faint">
      {score.map((value, index) => (
        <span key={index}>
          {index > 0 && ' : '}
          <span className={cn(index === side && 'font-semibold text-muted')}>
            {formatPoints(value)}
          </span>
        </span>
      ))}
    </span>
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
        'nums text-sm leading-tight',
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
 * **What the player stands on after this action** — his own match total,
 * under the figure that moved it. The question every row raises ("+12 — and
 * where is he now?") answered where it is asked.
 */
function PlayerTotal({ total }: { total: number }) {
  return (
    <span
      title="Punkte des Spielers nach dieser Aktion"
      className="nums text-[0.6875rem] leading-tight text-muted"
    >
      <span aria-hidden="true">Σ </span>
      <span className="sr-only">danach </span>
      {formatPoints(total)}
    </span>
  )
}

/**
 * One player's line: face, name, what he did (in full — it wraps rather than
 * truncates), and against the right edge the points and his total after.
 */
function PlayerLine({
  image,
  name,
  line,
  points,
  total,
  isStruck,
  isViewer,
  isRight = false,
  avatarSize = 30,
}: {
  image?: string
  name: string
  line: ReactNode
  points?: number
  total?: number
  isStruck?: boolean
  isViewer: boolean
  /** The second side's row: mirrored, the face against the right edge. */
  isRight?: boolean
  avatarSize?: number
}) {
  return (
    <span
      className={cn(
        'flex min-w-0 items-start gap-2',
        isRight && 'flex-row-reverse text-right',
      )}
    >
      <Avatar
        src={image}
        name={name}
        size={avatarSize}
        // The viewer's own players wear the accent, as on the pitch.
        className={cn('mt-0.5', isViewer && 'ring-2 ring-accent')}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">
          {name}
        </span>
        <span className="block text-xs break-words text-muted">{line}</span>
      </span>
      {points !== undefined && (
        <span
          className={cn(
            'flex shrink-0 flex-col pt-0.5',
            isRight ? 'items-start' : 'items-end',
          )}
        >
          <PointsFigure points={points} isStruck={isStruck} />
          {total !== undefined && <PlayerTotal total={total} />}
        </span>
      )}
    </span>
  )
}

/** The tappable, side-striped body every player row sits in. */
function Body({
  side,
  context,
  onClick,
  className,
  children,
}: {
  side: number
  context: LiveRowContext
  onClick?: () => void
  className?: string
  children: ReactNode
}) {
  const stripe = context.tones[side]?.border
  const isRight = isRightSide(side)
  const classes = cn(
    'w-[88%] min-w-0 rounded-lg px-2 py-1.5',
    isRight ? 'border-r-2 text-right' : 'border-l-2 text-left',
    stripe,
    className,
  )
  return (
    <div className={cn('flex min-w-0 flex-1', isRight && 'justify-end')}>
      {onClick === undefined ? (
        <div className={classes}>{children}</div>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className={cn(classes, 'block transition-colors hover:bg-surface-2')}
        >
          {children}
        </button>
      )}
    </div>
  )
}

/**
 * **The second side's rows sit against the right edge**, mirrored, the first
 * side's against the spine — the left-and-right of the header above, kept,
 * with the minutes moved out of the middle so neither half is squeezed.
 */
function isRightSide(side: number): boolean {
  return side % 2 === 1
}

/**
 * **One action.** Heavy at ten points either way, as in the breakdown.
 *
 * **A highlight** — goal, assist, own goal, a red or second yellow card, a
 * penalty saved or missed — gets a tinted body in the direction of its points
 * and its mark on the spine and in the line, and pops in when it arrives while
 * the tab is open. That is the whole of this page's "notification": no push,
 * no sound, no vibration.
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
  const isHighlight = row.highlight !== undefined

  return (
    <li
      className={cn(
        ROW,
        'py-0.5',
        isHighlight && context.isFresh(row.id) && 'animate-pop-in',
      )}
    >
      <Minute
        minute={row.minute}
        isRevised={row.phase === 'revised'}
        mark={
          row.highlight === undefined ? undefined : (
            <HighlightMark kind={row.highlight} size={12} />
          )
        }
      />
      <Body
        side={row.side}
        context={context}
        onClick={() => {
          context.onOpen(row.playerId)
        }}
        className={cn(
          isHighlight &&
            (row.points >= 0
              ? 'bg-positive/10 hover:bg-positive/15'
              : 'bg-negative/10 hover:bg-negative/15'),
        )}
      >
        <PlayerLine
          image={row.playerImage}
          name={row.playerName}
          isViewer={row.side === context.viewerSide}
          isRight={isRightSide(row.side)}
          points={row.points}
          total={row.playerTotal}
          isStruck={row.isReversed}
          line={
            <span
              className={cn(
                row.isReversed && 'line-through',
                isSuperPoints(row.points) && 'font-semibold text-ink',
              )}
              title={row.isReversed ? 'Zurückgenommen' : undefined}
            >
              {row.name}
            </span>
          }
        />
        <span
          className={cn(
            'mt-0.5 block',
            isRightSide(row.side) ? 'pr-[38px]' : 'pl-[38px]',
          )}
        >
          <Score score={row.score} side={row.side} />
        </span>
      </Body>
    </li>
  )
}

/**
 * Who came on and who went off. Worth nothing, and shown whatever the filter:
 * a player leaving the pitch is the end of what he can add, and the figure he
 * leaves on is the one that counts.
 */
export function LiveSubstitutionRow({
  row,
  context,
}: {
  row: SubstitutionRow
  context: LiveRowContext
}) {
  const isOff = row.direction === 'out'

  return (
    <li className={cn(ROW, 'py-0.5')}>
      <Minute minute={row.minute} />
      <Body
        side={row.side}
        context={context}
        onClick={() => {
          context.onOpen(row.playerId)
        }}
        className="py-1 opacity-80"
      >
        <PlayerLine
          image={row.playerImage}
          name={row.playerName}
          avatarSize={24}
          isViewer={row.side === context.viewerSide}
          isRight={isRightSide(row.side)}
          line={
            <span className="inline-flex items-center gap-1">
              <SwapMark direction={isOff ? 'out' : 'in'} size={11} />
              {isOff
                ? `ausgewechselt · endet bei ${formatPoints(row.points)}`
                : 'eingewechselt'}
            </span>
          }
        />
      </Body>
    </li>
  )
}

/**
 * **One goal, both sides.** The scorer first, then every goal conceded it
 * cost the other side — the keeper, the back four — each striped in its own
 * side's colour, inside one card. One row, because it was one thing that
 * happened, and unrelated rows a line apart would make the reader do the
 * pairing.
 */
export function LiveDoubleEdgedRow({
  row,
  context,
}: {
  row: DoubleEdgedRow
  context: LiveRowContext
}) {
  const scorer = row.impacts[0]

  return (
    <li
      className={cn(ROW, 'py-1', context.isFresh(row.id) && 'animate-pop-in')}
    >
      <Minute
        minute={row.minute}
        mark={
          scorer?.highlight === undefined ? undefined : (
            <HighlightMark kind={scorer.highlight} size={14} />
          )
        }
      />
      <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface p-1">
        {row.impacts.map((impact) => (
          <ImpactLine key={impact.eventId} impact={impact} context={context} />
        ))}
        <p className="py-0.5 text-center">
          <Score score={row.score} side={scorer?.side} />
        </p>
      </div>
    </li>
  )
}

function ImpactLine({
  impact,
  context,
}: {
  impact: Impact
  context: LiveRowContext
}) {
  return (
    <Body
      side={impact.side}
      context={context}
      onClick={() => {
        context.onOpen(impact.playerId)
      }}
      className="py-1"
    >
      <PlayerLine
        image={impact.playerImage}
        name={impact.playerName}
        isViewer={impact.side === context.viewerSide}
        isRight={isRightSide(impact.side)}
        points={impact.points}
        total={impact.playerTotal}
        line={impact.name}
      />
    </Body>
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
    // `bg-canvas` so the spine stops at a divider instead of running through
    // its pill — a divider is the whole log's, not one minute's.
    <li className="relative flex items-center gap-2 bg-canvas py-2">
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
 * side when they are one of them. Accent when the reader has just gone ahead.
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

/** A match over, and what each side took out of it. */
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
