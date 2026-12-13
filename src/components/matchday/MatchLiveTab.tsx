import { useLiveEvents, type LiveSubject } from '@/api/hooks/useLiveEvents'
import { useMatchdayFixtures } from '@/api/hooks/useMatchday'
import { resolveSwaps } from '@/api/hooks/useMatchLineup'
import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import type {
  FixtureState,
  MatchDetail,
  MatchLineup,
  MatchPlayer,
} from '@/api/models'
import { LiveLog } from '@/components/live/LiveLog'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import { Avatar } from '@/components/ui/Avatar'
import type { LivePlayer, LiveSide } from '@/lib/duelLive/types'
import { useHashModal } from '@/lib/useHashModal'

/** A player who has been on the pitch, and whether he still is. */
interface Appearance {
  player: MatchPlayer
  isOnPitch: boolean
}

/**
 * **Live** — the match as the duel's [Live tab](../duels/DuelLiveTab.tsx)
 * reads a duel: the same [log](../live/LiveLog.tsx), with the two clubs where
 * the duel has two managers. Every Kickbase action of every player who has
 * been on the pitch, newest first, with each club's Kickbase total after it
 * and each player's own; a goal and the goals conceded it cost the other
 * club's keeper and defenders drawn as one row.
 *
 * **Who is asked about** comes off the team sheets and the match feed: the
 * eleven who started, plus every substitute the feed has brought on. The
 * bench that never came on is not asked at all, and of the rest only those on
 * the pitch right now are polled — a player taken off is read once more and
 * left alone until the whistle's awards are in. See
 * [`useLiveEvents`](../../api/hooks/useLiveEvents.ts).
 *
 * The clubs' totals are the sums of their players' actions — there is no
 * Kickbase figure for a club to derive backwards from, as the duel does from
 * the header, and a player's payload is the whole of his match.
 */
export function MatchLiveTab({
  detail,
  state,
  kickoff,
  matchId,
  leagueId,
  competitionId,
  day,
}: {
  detail: MatchDetail
  /** From the fixture list, the page's authority on it. */
  state: FixtureState
  kickoff: string
  matchId: string
  leagueId: string
  competitionId: string
  day: number
}) {
  const breakdown = useHashModal('player')
  const fixtures = useMatchdayFixtures(competitionId, day)

  const swaps = resolveSwaps(detail)
  const appearancesOf = (lineup: MatchLineup): Appearance[] => {
    const left = (player: MatchPlayer) => {
      const role = swaps.get(player.id)?.role
      return role === 'substitutedOff' || role === 'substitutedInAndOff'
    }
    return [
      ...lineup.starters.map((player) => ({
        player,
        isOnPitch: !left(player),
      })),
      ...lineup.substitutes
        .filter((player) => swaps.has(player.id))
        .map((player) => ({ player, isOnPitch: !left(player) })),
    ]
  }
  const clubs = [appearancesOf(detail.home11), appearancesOf(detail.away11)]

  const subjects: LiveSubject[] = clubs.flat().map(({ player, isOnPitch }) => ({
    id: player.id,
    matchId,
    state,
    kickoff,
    isOnPitch,
  }))
  const live = useLiveEvents(leagueId, day, subjects)

  const sides: LiveSide[] = clubs.map((appearances, side) => {
    const players: LivePlayer[] = appearances.map(({ player }) => ({
      id: player.id,
      name: player.name,
      image: player.image,
      matchId,
      events: live.eventsByPlayerId.get(player.id) ?? [],
    }))
    return {
      id: side === 0 ? detail.home.id : detail.away.id,
      total: players.reduce((sum, player) => sum + totalOf(player), 0),
      players,
    }
  })

  const openPlayer = clubs
    .flat()
    .map(({ player }) => player)
    .find((player) => player.id === breakdown.id)
  const openFixture =
    openPlayer === undefined ? undefined : fixtures.data?.get(openPlayer.teamId)
  const openEvents =
    openPlayer === undefined
      ? undefined
      : live.eventsByPlayerId.get(openPlayer.id)

  const statusLine = (side: number) => {
    const team = side === 0 ? detail.home : detail.away
    const onPitch = clubs[side]?.filter((entry) => entry.isOnPitch).length ?? 0
    return (
      <>
        <Avatar
          src={team.image}
          name={team.symbol}
          size={14}
          square
          className="bg-transparent"
        />
        <span className="truncate">
          {team.symbol}
          {state === 'running' && ` · ${String(onPitch)} auf dem Platz`}
        </span>
      </>
    )
  }

  return (
    <>
      <LiveLog
        sides={sides}
        live={live}
        names={[detail.home.symbol, detail.away.symbol]}
        fullNames={[
          detail.home.name ?? detail.home.symbol,
          detail.away.name ?? detail.away.symbol,
        ]}
        viewerSide={undefined}
        storageKey={`${leagueId}:match:${matchId}`}
        matchLabel={() => `${detail.home.symbol}–${detail.away.symbol}`}
        statusLines={[statusLine(0), statusLine(1)]}
        onOpen={(playerId) => {
          breakdown.open(playerId)
        }}
        idle={{
          title: 'Noch kein Anpfiff',
          description:
            'Sobald das Spiel läuft, steht hier jede Aktion, die Kickbase-Punkte bringt — und was sie für beide Teams bedeutet.',
        }}
      />

      {openPlayer !== undefined && openFixture !== undefined && (
        <PlayerMatchEventsDialog
          key={openPlayer.id}
          fixture={breakdownFixtureFrom(
            openFixture,
            day,
            openEvents === undefined
              ? undefined
              : openEvents.reduce((sum, event) => sum + (event.p ?? 0), 0),
          )}
          playerId={openPlayer.id}
          playerName={openPlayer.name}
          playerImage={openPlayer.image}
          leagueId={leagueId}
          to={`/leagues/${leagueId}/players/${openPlayer.id}`}
          onClose={breakdown.close}
        />
      )}
    </>
  )
}

/** A player's points for the match: every entry, as the payload's `p` is. */
function totalOf(player: LivePlayer): number {
  return player.events.reduce((sum, event) => sum + (event.p ?? 0), 0)
}
