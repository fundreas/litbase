import { Fragment, type ReactNode } from 'react'

import { useDuelLiveEvents } from '@/api/hooks/useDuelLiveEvents'
import { useMatchdayFixtures } from '@/api/hooks/useMatchday'
import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import type { DuelRoster, MatchdayFixture } from '@/api/models'
import { LiveLog } from '@/components/live/LiveLog'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import { ProjectedPointsFigure } from '@/components/squad/ExpectedPointsBadge'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import type { LiveSide } from '@/lib/duelLive/types'
import { isProjection, projectedPointsTotal } from '@/lib/expectedPoints'
import { lineupProgressLabel } from '@/lib/lineupProgress'
import { useHashModal } from '@/lib/useHashModal'

/**
 * **Live** — the duel as it happens: what both elevens are doing, and what
 * each thing does to the score.
 *
 * The [live log](../live/LiveLog.tsx) over the two elevens: a tug-of-war bar
 * of the two totals, a sparkline of the gap across the matchday, and every
 * action newest first, the minutes on a spine down the left and each row
 * striped in its manager's colour. The match detail draws the same log over
 * its two clubs.
 *
 * The data is [`useDuelLiveEvents`](../../api/hooks/useDuelLiveEvents.ts),
 * which this tab mounts and nothing else does, so the poll it costs stops
 * when the tab is left — and while it runs, it asks only about the players on
 * the pitch. See [docs](../../../docs/pages/duel-detail.md#live).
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

  const viewerIndex = rosters.findIndex(
    (roster) => roster.manager.id === viewerId,
  )
  const viewerSide = viewerIndex === -1 ? undefined : viewerIndex
  const names = rosters.map((roster, side) =>
    side === viewerSide ? 'du' : roster.manager.name,
  ) as [string, string]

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

  const projected = rosters.map((roster) =>
    projectedPointsTotal(roster.lineup, expected),
  )

  const statusLines = rosters.map((roster, side) => (
    <Fragment key={roster.manager.id}>
      {projected[side] !== undefined && isProjection(projected[side]) && (
        <ProjectedPointsFigure projected={projected[side]} iconSize={10} />
      )}
      <span className="truncate">
        {lineupProgressLabel({
          playing: roster.activeMatches,
          open: roster.openMatches,
        })}
      </span>
    </Fragment>
  )) as [ReactNode, ReactNode]

  const openPlayer = rosters
    .flatMap((roster) => roster.lineup)
    .find((player) => player.id === breakdown.id)

  return (
    <>
      <LiveLog
        sides={sides}
        live={live}
        names={names}
        fullNames={[rosters[0].manager.name, rosters[1].manager.name]}
        viewerSide={viewerSide}
        storageKey={`${leagueId ?? ''}:${duelId}:${String(day ?? '')}`}
        matchLabel={(matchId) => labelOf(fixtures.data, matchId)}
        statusLines={statusLines}
        onOpen={(playerId) => {
          breakdown.open(playerId)
        }}
        idle={{
          title: 'Noch kein Anpfiff',
          description:
            'Sobald ein Spiel mit Spielern aus einer der beiden Aufstellungen läuft, steht hier, was passiert — und was es am Duell ändert.',
        }}
      />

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
    </>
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
