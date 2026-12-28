import { useState, type ReactNode } from 'react'

import type { LiveEvents } from '@/api/hooks/useLiveEvents'
import {
  LiveDoubleEdgedRow,
  LiveEventRow,
  LiveLeadChangeRow,
  LiveSinceRow,
  LiveSubstitutionRow,
  LiveWhistleRow,
  SPINE_LEFT,
  type LiveRowContext,
  type SideTone,
} from '@/components/live/LiveRows'
import { LiveSparkline } from '@/components/live/LiveSparkline'
import { useLiveLastSeen } from '@/components/live/useLiveLastSeen'
import { EventFilterToggle } from '@/components/player/EventFilterToggle'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { buildDuelLog } from '@/lib/duelLive/log'
import { sinceLastVisit } from '@/lib/duelLive/sinceLastVisit'
import type { DuelLog, LiveRow, LiveSide } from '@/lib/duelLive/types'
import { isNotablePoints, NOTABLE_EVENT_POINTS } from '@/lib/eventFilter'

/** The viewer's side wears the accent, as on the pitch. */
const VIEWER_TONE: SideTone = {
  bg: 'bg-accent',
  fill: 'fill-accent',
  border: 'border-accent',
}
/** Every other side: two that can be told apart when neither is the viewer. */
const SIDE_TONES: [SideTone, SideTone] = [
  { bg: 'bg-muted', fill: 'fill-muted', border: 'border-muted' },
  { bg: 'bg-gold', fill: 'fill-gold', border: 'border-gold' },
]

/**
 * Tones for two sides: the viewer's in the accent, the other muted; with no
 * viewer, muted and gold — two sides drawn in one colour could not be told
 * apart in a log that no longer splits them left and right.
 *
 * A single side has nothing to be told apart from: the accent if it is the
 * viewer's own eleven, muted if it is somebody else's.
 */
function tonesFor(viewerSide: number | undefined, count: number): SideTone[] {
  if (count === 1) return [viewerSide === 0 ? VIEWER_TONE : SIDE_TONES[0]]
  if (viewerSide === 0) return [VIEWER_TONE, SIDE_TONES[0]]
  if (viewerSide === 1) return [SIDE_TONES[0], VIEWER_TONE]
  return SIDE_TONES
}

/**
 * **A live log of two sides** — the duel's two elevens, or a match's two
 * clubs: a tug-of-war bar of the two totals, a line under each side's half of
 * it, a sparkline of the gap, and every action newest first with the score
 * after it.
 *
 * **Or of one** — a single manager's eleven, on the
 * [manager matchday page](../manager/ManagerLiveTab.tsx). The rows need no
 * change for that: the [log](../../lib/duelLive/log.ts) is written over an
 * array of sides, and with one of them nobody can take the lead, so no
 * lead-change row is ever produced. What does not survive is the header — a
 * tug of war and the sparkline of a *gap* are both differences between two
 * sides and mean nothing with one — so a single side gets its status line
 * alone above the events.
 *
 * Everything with arithmetic in it — the order, the score after each row, each
 * player's own total, the lead changes, the double-edged rows, the whistle
 * sums, the "seit du weg warst" split — is the
 * [pure log](../../lib/duelLive/log.ts). The data is the caller's
 * [`useLiveEvents`](../../api/hooks/useLiveEvents.ts) result, mounted by the
 * tab and by nothing else, so its poll stops when the tab is left.
 */
export function LiveLog({
  sides,
  live,
  names,
  fullNames,
  viewerSide,
  storageKey,
  matchLabel,
  statusLines,
  onOpen,
  idle,
}: {
  /** The sides — two, or one — totals and players, in side order. */
  sides: readonly LiveSide[]
  live: LiveEvents
  /** Side names in side order — "du" for the viewer. */
  names: readonly string[]
  /** For the sparkline's labels: the names without the "du". */
  fullNames: readonly string[]
  viewerSide: number | undefined
  /** Keys the "seit du weg warst" marker; one per log. */
  storageKey: string
  /** `BVB–FCB` for a match id, for the whistle rows. */
  matchLabel: (matchId: string) => string | undefined
  /** A line under each side's half of the bar; one line for a single side. */
  statusLines?: readonly ReactNode[]
  onOpen: (playerId: string) => void
  /** What to say before anything has kicked off. */
  idle: { title: string; description: string }
}) {
  /** **On by default**, exactly as the breakdown's filter is. */
  const [onlyNotable, setOnlyNotable] = useState(true)

  const isSingle = sides.length === 1
  const tones = tonesFor(viewerSide, sides.length)

  /*
   * Rebuilt every render, deliberately: the events map is new each time (it
   * comes out of `useQueries`), so a memo would need a surrogate key harder to
   * trust than the work it saves — a sort of a few thousand entries, on a page
   * that re-renders on the ten-second poll.
   */
  const log = buildDuelLog(sides, live.names)

  /*
   * What was already there when the tab opened does not animate in; what
   * arrives afterwards does. Captured on the first render that has rows —
   * during render, as the ticker does it, so no frame paints the whole log
   * popping in.
   */
  const [initialIds, setInitialIds] = useState<Set<string> | undefined>(
    undefined,
  )
  if (initialIds === undefined && !live.isPending && log.rows.length > 0) {
    setInitialIds(new Set(log.rows.map((row) => row.id)))
  }

  const lastSeen = useLiveLastSeen(storageKey, log.newestSeq)
  const since = live.isPending ? undefined : sinceLastVisit(log, lastSeen)

  const context: LiveRowContext = {
    names: [...names],
    tones,
    viewerSide,
    onOpen,
    isFresh: (id) => initialIds !== undefined && !initialIds.has(id),
  }

  /*
   * The filter: an action worth five either way, as in the breakdown —
   * except the highlights, which are the point of the page at any setting.
   * Every other kind of row is structure, not texture, and always stays.
   */
  const isShown = (row: LiveRow) =>
    !onlyNotable ||
    row.kind !== 'event' ||
    row.highlight !== undefined ||
    isNotablePoints(row.points)
  const hiddenCount = log.rows.filter((row) => !isShown(row)).length
  const canFilter = log.rows.some(
    (row) =>
      row.kind === 'event' &&
      row.highlight === undefined &&
      !isNotablePoints(row.points),
  )

  /* The rows to draw, with the "seit du weg warst" divider spliced in. */
  const drawn: (LiveRow | { kind: 'since' })[] = []
  for (const [index, row] of log.rows.entries()) {
    if (since !== undefined && index === since.index)
      drawn.push({ kind: 'since' })
    if (isShown(row)) drawn.push(row)
  }
  if (since !== undefined && since.index === log.rows.length) {
    drawn.push({ kind: 'since' })
  }
  const hasVisibleRows = drawn.some(
    (row) => row.kind !== 'since' && row.kind !== 'leadChange',
  )

  const labelBySeq = new Map<number, string>()
  for (const row of log.rows) {
    if (row.kind === 'event' && row.highlight !== undefined) {
      labelBySeq.set(
        row.seq,
        `${String(row.minute)}' ${row.playerName}: ${row.name}`,
      )
    } else if (row.kind === 'doubleEdged') {
      const scorer = row.impacts[0]
      labelBySeq.set(
        row.seq,
        `${String(row.minute)}' ${scorer?.playerName ?? ''}: ${scorer?.name ?? ''}`,
      )
    }
  }

  if (live.asked === 0) {
    return <EmptyState title={idle.title} description={idle.description} />
  }

  if (live.isPending && log.rows.length === 0) {
    return <SkeletonList rows={6} />
  }

  return (
    <div className="flex flex-col gap-3">
      {isSingle ? (
        /* One side: no bar to split and no gap to chart — just what the
           caller has to say about the eleven, when it has anything. */
        statusLines?.[0] !== undefined && (
          <div className="nums flex min-w-0 items-center gap-1 text-[0.6875rem] text-muted">
            {statusLines[0]}
          </div>
        )
      ) : (
        <TwoSidedHeader
          sides={sides}
          log={log}
          fullNames={fullNames}
          tones={tones}
          statusLines={statusLines}
          labelBySeq={labelBySeq}
        />
      )}

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wider text-faint uppercase">
          Ereignisse
        </h2>
        {canFilter && (
          <EventFilterToggle
            isActive={onlyNotable}
            hiddenCount={hiddenCount}
            onToggle={() => {
              setOnlyNotable((current) => !current)
            }}
          />
        )}
      </div>

      {log.rows.length === 0 ? (
        <EmptyState
          title="Noch nichts passiert"
          description="Noch hat keiner der Spieler Punkte gesammelt."
        />
      ) : (
        <div className="relative">
          <span
            aria-hidden="true"
            className={cn('absolute inset-y-0 w-px bg-line', SPINE_LEFT)}
          />
          <ol className="relative flex flex-col">
            {drawn.map((row) => {
              switch (row.kind) {
                case 'since':
                  return (
                    <LiveSinceRow
                      key="since"
                      swing={since?.swing ?? []}
                      context={context}
                    />
                  )
                case 'event':
                  return (
                    <LiveEventRow key={row.id} row={row} context={context} />
                  )
                case 'substitution':
                  return (
                    <LiveSubstitutionRow
                      key={row.id}
                      row={row}
                      context={context}
                    />
                  )
                case 'doubleEdged':
                  return (
                    <LiveDoubleEdgedRow
                      key={row.id}
                      row={row}
                      context={context}
                    />
                  )
                case 'whistle':
                  return (
                    <LiveWhistleRow
                      key={row.id}
                      row={row}
                      label={matchLabel(row.matchId)}
                      context={context}
                    />
                  )
                case 'leadChange':
                  return (
                    <LiveLeadChangeRow
                      key={row.id}
                      row={row}
                      context={context}
                    />
                  )
              }
            })}
          </ol>
          {!hasVisibleRows && hiddenCount > 0 && (
            <p className="relative bg-canvas py-3 text-center text-sm text-muted">
              {`Keine Aktion ab ${String(NOTABLE_EVENT_POINTS)} Punkten — ${String(hiddenCount)} kleinere ausgeblendet. `}
              <button
                type="button"
                onClick={() => {
                  setOnlyNotable(false)
                }}
                className="font-medium text-accent hover:underline"
              >
                Alle zeigen
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * **The header of a two-sided log**: the tug of war, a line under each side's
 * half of it, and the sparkline of the gap — everything above the events that
 * only means something when there are two sides to compare.
 */
function TwoSidedHeader({
  sides,
  log,
  fullNames,
  tones,
  statusLines,
  labelBySeq,
}: {
  sides: readonly LiveSide[]
  log: DuelLog
  fullNames: readonly string[]
  tones: SideTone[]
  statusLines: readonly ReactNode[] | undefined
  labelBySeq: Map<number, string>
}) {
  const [first, second] = tones as [SideTone, SideTone]

  return (
    <>
      <TugOfWar
        totals={sides.map((side) => side.total)}
        tones={[first, second]}
      />

      {statusLines !== undefined && (
        <div className="flex items-start justify-between gap-3 text-[0.6875rem] text-muted">
          {statusLines.map((line, side) => (
            <div
              key={side}
              className={cn(
                'nums flex min-w-0 items-center gap-1',
                side === 1 && 'flex-row-reverse text-right',
              )}
            >
              {line}
            </div>
          ))}
        </div>
      )}

      <LiveSparkline
        series={log.series}
        names={[fullNames[0] ?? '', fullNames[1] ?? '']}
        colors={[first.fill, second.fill]}
        labelBySeq={labelBySeq}
      />
    </>
  )
}

/**
 * **The two sides as a tug of war**: one bar, split by each side's share of
 * the combined total, the split sliding when it moves. A negative total pulls
 * nothing — it counts as zero for the split, since a share of a sum that
 * includes a negative is not a share — and two empty sides sit at the middle.
 */
function TugOfWar({
  totals,
  tones,
}: {
  totals: number[]
  tones: [SideTone, SideTone]
}) {
  const [a, b] = totals.map((value) => Math.max(0, value))
  const sum = (a ?? 0) + (b ?? 0)
  const share = sum === 0 ? 50 : ((a ?? 0) / sum) * 100

  return (
    <div
      role="img"
      aria-label={`Anteil an den Punkten: ${String(Math.round(share))} zu ${String(Math.round(100 - share))} Prozent`}
      className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
    >
      <span
        className={cn(
          'h-full rounded-l-full transition-[width] duration-700 ease-out',
          tones[0].bg,
        )}
        style={{ width: `${String(share)}%` }}
      />
      <span className={cn('h-full flex-1 rounded-r-full', tones[1].bg)} />
    </div>
  )
}
