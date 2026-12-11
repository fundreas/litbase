import { useState } from 'react'

import { useDuelLiveEvents } from '@/api/hooks/useDuelLiveEvents'
import { useMatchdayFixtures } from '@/api/hooks/useMatchday'
import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import type { DuelRoster, MatchdayFixture } from '@/api/models'
import {
  LiveDoubleEdgedRow,
  LiveEventRow,
  LiveLeadChangeRow,
  LiveSinceRow,
  LiveSubstitutionRow,
  LiveWhistleRow,
  type LiveRowContext,
} from '@/components/duels/DuelLiveRows'
import { DuelLiveSparkline } from '@/components/duels/DuelLiveSparkline'
import { useDuelLiveLastSeen } from '@/components/duels/useDuelLiveLastSeen'
import { EventFilterToggle } from '@/components/player/EventFilterToggle'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import { ProjectedPointsFigure } from '@/components/squad/ExpectedPointsBadge'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { buildDuelLog } from '@/lib/duelLive/log'
import { sinceLastVisit } from '@/lib/duelLive/sinceLastVisit'
import type { LiveRow, LiveSide } from '@/lib/duelLive/types'
import { isNotablePoints, NOTABLE_EVENT_POINTS } from '@/lib/eventFilter'
import { isProjection, projectedPointsTotal } from '@/lib/expectedPoints'
import { useHashModal } from '@/lib/useHashModal'

/** Colour per side: the viewer's is the accent, as on the pitch. */
interface Tone {
  bg: string
  fill: string
}
const VIEWER_TONE: Tone = { bg: 'bg-accent', fill: 'fill-accent' }
const OTHER_TONE: Tone = { bg: 'bg-muted', fill: 'fill-muted' }

/**
 * **Live** — the duel as it happens: what both elevens are doing, and what
 * each thing does to the score.
 *
 * A two-sided log around a spine, newest on top, the first manager's rows on
 * the left and the second's on the right — the
 * [match timeline](../matchday/MatchTimelineTab.tsx)'s arrangement, with a
 * duel's two managers where a match has two clubs. Above it, the duel's state
 * in two pictures: a tug-of-war bar of the two totals and a sparkline of the
 * gap across the matchday.
 *
 * Everything with arithmetic in it — the order, the score after each row, the
 * lead changes, the double-edged rows, the whistle sums, the "seit du weg
 * warst" split — is the [pure log](../../lib/duelLive/log.ts). The data is
 * [`useDuelLiveEvents`](../../api/hooks/useDuelLiveEvents.ts), which this tab
 * mounts and nothing else does, so the poll it costs stops when the tab is
 * left. See [docs](../../../docs/pages/duel-detail.md#live).
 */
export function DuelLiveTab({
  rosters,
  viewerId,
  leagueId,
  competitionId,
  day,
  duelId,
}: {
  rosters: [DuelRoster, DuelRoster]
  viewerId: string | undefined
  leagueId: string | undefined
  competitionId: string | undefined
  day: number | undefined
  duelId: string
}) {
  const live = useDuelLiveEvents(leagueId, day, rosters)
  const fixtures = useMatchdayFixtures(competitionId, day)
  const expected = useExpectedPointsView(day)
  const breakdown = useHashModal('player')

  /** **On by default**, exactly as the breakdown's filter is. */
  const [onlyNotable, setOnlyNotable] = useState(true)

  const viewerIndex = rosters.findIndex(
    (roster) => roster.manager.id === viewerId,
  )
  const viewerSide = viewerIndex === -1 ? undefined : viewerIndex
  const names = rosters.map((roster, side) =>
    side === viewerSide ? 'du' : roster.manager.name,
  )
  const tones = rosters.map((_, side) =>
    side === viewerSide ? VIEWER_TONE : OTHER_TONE,
  ) as [Tone, Tone]

  /*
   * Rebuilt every render, deliberately: the events map is new each time (it
   * comes out of `useQueries`), so a memo would need a surrogate key harder to
   * trust than the work it saves — a sort of a few thousand entries, on a page
   * that re-renders on the ten-second poll.
   */
  const sides: LiveSide[] = rosters.map((roster) => ({
    id: roster.manager.id,
    total: roster.totalPoints,
    players: roster.lineup.map((player) => ({
      id: player.id,
      name: player.name,
      image: player.image,
      matchId: player.fixture?.matchId,
      events: live.eventsByPlayerId.get(player.id) ?? [],
    })),
  }))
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

  const lastSeen = useDuelLiveLastSeen(
    `${leagueId ?? ''}:${duelId}:${String(day ?? '')}`,
    log.newestSeq,
  )
  const since = live.isPending ? undefined : sinceLastVisit(log, lastSeen)

  const projected = rosters.map((roster) =>
    projectedPointsTotal(roster.lineup, expected),
  )

  const matchLabel = (matchId: string) => labelOf(fixtures.data, matchId)

  const openPlayer = rosters
    .flatMap((roster) => roster.lineup)
    .find((player) => player.id === breakdown.id)

  const context: LiveRowContext = {
    names,
    viewerSide,
    onOpen: (playerId) => {
      breakdown.open(playerId)
    },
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
    return (
      <EmptyState
        title="Noch kein Anpfiff"
        description="Sobald ein Spiel mit Spielern aus einer der beiden Aufstellungen läuft, steht hier, was passiert — und was es am Duell ändert."
      />
    )
  }

  if (live.isPending && log.rows.length === 0) {
    return <SkeletonList rows={6} />
  }

  return (
    <div className="flex flex-col gap-3">
      <TugOfWar
        totals={rosters.map((roster) => roster.totalPoints)}
        tones={tones}
      />

      <div className="flex items-start justify-between gap-3 text-[0.6875rem] text-muted">
        {rosters.map((roster, side) => (
          <p
            key={roster.manager.id}
            className={cn(
              'nums flex min-w-0 items-center gap-1',
              side === 1 && 'flex-row-reverse text-right',
            )}
          >
            {projected[side] !== undefined && isProjection(projected[side]) && (
              <ProjectedPointsFigure
                projected={projected[side]}
                iconSize={10}
              />
            )}
            <span className="truncate">
              {roster.activeMatches} laufend · {roster.openMatches} offen
            </span>
          </p>
        ))}
      </div>

      <DuelLiveSparkline
        series={log.series}
        names={[rosters[0].manager.name, rosters[1].manager.name]}
        colors={[tones[0].fill, tones[1].fill]}
        labelBySeq={labelBySeq}
      />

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
          description="Die Spieler beider Aufstellungen haben noch keine Punkte gesammelt."
        />
      ) : (
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line"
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

      {openPlayer?.fixture !== undefined && day !== undefined && (
        <PlayerMatchEventsDialog
          key={openPlayer.id}
          fixture={breakdownFixtureFrom(
            openPlayer.fixture,
            day,
            openPlayer.points,
            {
              match: openPlayer.live,
              teamId: openPlayer.teamId,
            },
          )}
          playerId={openPlayer.id}
          playerName={openPlayer.name}
          playerImage={openPlayer.image}
          leagueId={leagueId}
          to={
            leagueId === undefined
              ? undefined
              : `/leagues/${leagueId}/players/${openPlayer.id}`
          }
          onClose={breakdown.close}
        />
      )}
    </div>
  )
}

/**
 * **The duel as a tug of war**: one bar, split by each side's share of the
 * combined total, the split sliding when it moves. A negative total pulls
 * nothing — it counts as zero for the split, since a share of a sum that
 * includes a negative is not a share — and two empty sides sit at the middle.
 */
function TugOfWar({
  totals,
  tones,
}: {
  totals: number[]
  tones: [Tone, Tone]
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

/** `BVB–FCB` for a match, home first, off the matchday's fixtures. */
function labelOf(
  fixtures: Map<string, MatchdayFixture> | undefined,
  matchId: string,
): string | undefined {
  let home: string | undefined
  let away: string | undefined
  for (const fixture of fixtures?.values() ?? []) {
    if (fixture.matchId !== matchId) continue
    // Each team's entry names its *opponent*, so the away entry names home.
    if (fixture.isHome) away = fixture.opponentSymbol
    else home = fixture.opponentSymbol
  }
  return home === undefined || away === undefined
    ? undefined
    : `${home}–${away}`
}
