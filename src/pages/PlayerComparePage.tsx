import { useParams } from 'react-router'

import { usePlayerDetail } from '@/api/hooks/usePlayer'
import { PlayerComparePicker } from '@/components/compare/PlayerComparePicker'
import { PlayerCompareView } from '@/components/compare/PlayerCompareView'
import { SkeletonList } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'

/**
 * **Vergleich** — two players, side by side.
 *
 *   /leagues/:leagueId/compare/:playerId            → pick the other one
 *   /leagues/:leagueId/compare/:playerId/:otherId   → the comparison
 *
 * Two routes, one component, with the view read out of the path — the same
 * arrangement the squad, market and duel pages use, and for the same reason:
 * every state of the screen is linkable and survives a refresh. **Both
 * players are in the path**, so a comparison sent to another manager opens as
 * the comparison rather than as an empty picker.
 *
 * ## Getting here
 *
 * There is no drawer entry, because there is no such thing as *the* comparison
 * — it is always about a player you are already looking at. The two ways in
 * are both on a player:
 *
 *  - the **Vergleichen** chip in the [player header](../components/player/PlayerHeader.tsx),
 *    reachable from all four of that page's tabs;
 *  - the second ghost button in the [bid dialog](../components/market/OfferDialog.tsx)
 *    on Transfermarkt, beside *Durchrechnen* and navigating the same way —
 *    with `replace`, because the page it opens is where the decision is now
 *    being made and the way back out of it should be the market rather than
 *    the sheet.
 *
 * Player A is whoever the reader came from, and he stays A: the picker only
 * ever chooses B, and the comparison's own swap control is the one thing that
 * reverses them.
 *
 * ## A player compared with himself is the picker
 *
 * `:otherId` equal to `:playerId` is not an error and not an empty page — it
 * is a URL that has not finished saying what it wants, which a hand-edited
 * address or a stale link can easily produce. It falls through to the picker
 * with A kept, which is the screen that can do something about it.
 *
 * ## What it costs
 *
 * The profile of player A, and nothing else, before either half renders — the
 * picker needs his position to order its lists and the comparison needs his
 * name for the header. It is the same cache entry his own page fills, so
 * arriving from there costs no request at all. Everything the comparison needs
 * beyond that is listed on
 * [`PlayerCompareView`](../components/compare/PlayerCompareView.tsx).
 */
export function PlayerComparePage() {
  const { leagueId, competitionId } = useActiveLeague()
  const { playerId, otherId } = useParams()

  const player = usePlayerDetail(leagueId, playerId)

  if (player.isPending) return <SkeletonList rows={6} />

  if (player.isError) {
    return (
      <ErrorState
        error={player.error}
        onRetry={() => {
          void player.refetch()
        }}
      />
    )
  }

  const isPicking = otherId === undefined || otherId === playerId

  return isPicking ? (
    <PlayerComparePicker
      player={player.data}
      leagueId={leagueId}
      competitionId={competitionId}
    />
  ) : (
    <PlayerCompareView
      player={player.data}
      playerId={player.data.id}
      otherId={otherId}
      leagueId={leagueId}
      competitionId={competitionId}
    />
  )
}
