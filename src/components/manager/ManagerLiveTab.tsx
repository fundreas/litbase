import { useDuelLiveEvents } from '@/api/hooks/useDuelLiveEvents'
import { useMatchdayFixtures } from '@/api/hooks/useMatchday'
import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import type { DuelRoster } from '@/api/models'
import { LiveLog } from '@/components/live/LiveLog'
import { matchLabelOf } from '@/components/live/matchLabel'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import { ProjectedPointsFigure } from '@/components/squad/ExpectedPointsBadge'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import type { LiveSide } from '@/lib/duelLive/types'
import { isProjection, projectedPointsTotal } from '@/lib/expectedPoints'
import { useHashModal } from '@/lib/useHashModal'

/**
 * **Live** — one manager's matchday as it happens: what their eleven is doing,
 * and what each thing is worth.
 *
 * The duel's [Live tab](../duels/DuelLiveTab.tsx) with one side instead of
 * two — the same [live log](../live/LiveLog.tsx), the same rows, the same
 * "seit du weg warst" divider and five-point filter. It drops what only a
 * comparison can say: there is no tug of war and no sparkline of a gap, and
 * with one side nobody can take the lead. See
 * [docs](../../../docs/pages/manager-matchday.md#live).
 *
 * **What it costs** is the duel tab's arithmetic halved:
 * [`useDuelLiveEvents`](../../api/hooks/useDuelLiveEvents.ts) over this one
 * roster, mounted by this tab and nothing else, so the poll stops when the tab
 * is left — and while it runs it asks only about the fielded players who are
 * on the pitch. The entries are `qk.playerCenter`, the same ones a duel this
 * manager is in fills, so moving between the two pages costs nothing twice.
 *
 * The status line above the log is the **projected total** alone. The
 * `n laufend · n offen` the duel puts beside it is already in the page's
 * [summary](./ManagerMatchdaySummary.tsx), one row up.
 */
export function ManagerLiveTab({
  roster,
  viewerId,
  leagueId,
  competitionId,
  day,
}: {
  roster: DuelRoster
  viewerId: string | undefined
  leagueId: string | undefined
  competitionId: string | undefined
  day: number | undefined
}) {
  const live = useDuelLiveEvents(leagueId, day, [roster])
  const fixtures = useMatchdayFixtures(competitionId, day)
  const expected = useExpectedPointsView(day)
  const breakdown = useHashModal('player')

  const isViewer = roster.manager.id === viewerId

  const side: LiveSide = {
    id: roster.manager.id,
    total: roster.totalPoints,
    players: roster.lineup.map((player) => ({
      id: player.id,
      name: player.name,
      image: player.image,
      matchId: player.fixture?.matchId,
      events: live.eventsByPlayerId.get(player.id) ?? [],
    })),
  }

  const projected = projectedPointsTotal(roster.lineup, expected)

  /* The fielded eleven only: the log is about the players who count, and a
     benched player has no row in it to tap. */
  const openPlayer = roster.lineup.find((player) => player.id === breakdown.id)

  return (
    <>
      <LiveLog
        sides={[side]}
        live={live}
        names={[isViewer ? 'du' : roster.manager.name]}
        fullNames={[roster.manager.name]}
        viewerSide={isViewer ? 0 : undefined}
        storageKey={`${leagueId ?? ''}:manager:${roster.manager.id}:${String(day ?? '')}`}
        matchLabel={(matchId) => matchLabelOf(fixtures.data, matchId)}
        statusLines={[
          projected !== undefined && isProjection(projected) ? (
            <ProjectedPointsFigure
              key="projected"
              projected={projected}
              iconSize={10}
            />
          ) : undefined,
        ]}
        onOpen={(playerId) => {
          breakdown.open(playerId)
        }}
        idle={{
          title: 'Noch kein Anpfiff',
          description:
            'Sobald ein Spiel mit Spielern aus dieser Aufstellung läuft, steht hier, was passiert — und was es an den Punkten ändert.',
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
