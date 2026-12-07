import { useMemo } from 'react'
import { Navigate, useLocation, useParams } from 'react-router'

import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { useExpectedLineup } from '@/api/hooks/useExpectedLineup'
import { useLeagueDetails } from '@/api/hooks/useLeague'
import { useLigainsiderTarget } from '@/api/hooks/useLigainsiderNews'
import { useMarket } from '@/api/hooks/useMarket'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import {
  useOwnership,
  usePlayerDetail,
  usePlayerMarketValue,
  usePlayerPerformance,
  usePlayerTransfers,
} from '@/api/hooks/usePlayer'
import { usePlayerOffers } from '@/api/hooks/usePlayerOffers'
import { useRanking } from '@/api/hooks/useRanking'
import {
  matchdayState,
  pointsScaleFor,
  seasonStart,
  type PlayerOfferState,
  type PlayerOwnership,
  type PlayerTransfer,
  type TransferParty,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { LigainsiderNewsTab } from '@/components/ligainsider/LigainsiderNewsTab'
import { PlayerBidActions } from '@/components/player/PlayerBidActions'
import { PlayerDetailsTab } from '@/components/player/PlayerDetailsTab'
import { PlayerHeader } from '@/components/player/PlayerHeader'
import { PlayerMarketTab } from '@/components/player/PlayerMarketTab'
import { PlayerOwnerActions } from '@/components/player/PlayerOwnerActions'
import { PlayerPerformanceTab } from '@/components/player/PlayerPerformanceTab'
import { PlayerTabBar } from '@/components/player/PlayerTabBar'
import { PLAYER_TABS, playerTabFromPath } from '@/components/player/playerTabs'
import { PlayerTransfersTab } from '@/components/player/PlayerTransfersTab'
import { SkeletonList } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { nowMs } from '@/lib/clock'

/**
 * One player, in four views.
 *
 *   /leagues/:leagueId/players/:playerId              → Details
 *   /leagues/:leagueId/players/:playerId/performance  → Leistung
 *   /leagues/:leagueId/players/:playerId/market       → Markt
 *   /leagues/:leagueId/players/:playerId/transfers    → Transfers
 *
 * Four routes, one component, with the active tab read out of the URL — the
 * same arrangement as the squad and duel-detail pages, and for the same
 * reasons: every view is linkable and survives a refresh.
 *
 * Reached by tapping a row on the squad page. There is no in-page back link —
 * the browser's own back, which is a system gesture on a phone, already does
 * it.
 *
 * ## What each tab costs
 *
 * Four requests in total, all cached under `qk.playerDetail`, none of them
 * blocking the others:
 *
 *  - the **profile**, which the squad page has usually already fetched for its
 *    lineup-probability badges, so arriving here is often free;
 *  - the **performance** history on Details and Leistung — Details needs it
 *    for the matchday strip and for the points and minutes on the Spiele rows;
 *  - the **market values** everywhere but Leistung — the owner panel, the
 *    chart, and the value each transfer is measured against;
 *  - the **transfer history**, which pairs with those values to say what the
 *    owner paid, and which the Transfers tab lists in full.
 *
 * The Transfers tab also **reads** two entries it does not pay for: the market
 * payload, which the shell polls on every page of a league, and the league
 * overview. They are what the bid panel is built from — see
 * [`PlayerBidActions`](../components/player/PlayerBidActions.tsx).
 *
 * The header renders as soon as the profile lands, so switching tabs never
 * blanks the page — only the panel below it waits.
 */
export function PlayerDetailPage() {
  const { league, leagueId, competitionId } = useActiveLeague()
  const { playerId } = useParams()
  const location = useLocation()
  const { user } = useAuth()

  const tab = playerTabFromPath(location.pathname)
  const basePath = `/leagues/${leagueId}/players/${playerId ?? ''}`

  const player = usePlayerDetail(leagueId, playerId)
  const teams = useTeamDirectory(competitionId)

  // The career history backs both the Leistung tab and, on Details, the
  // current-matchday strip in the header and the points and minutes on the
  // Spiele rows — so it is fetched for either. It is the page's largest
  // response (a twelve-season career runs to ~110 kB uncompressed), which is
  // why the two tabs that need none of it — Markt and Transfers — do not pull
  // it.
  const performance = usePlayerPerformance(
    leagueId,
    tab === PLAYER_TABS.market ||
      tab === PLAYER_TABS.transfers ||
      tab === PLAYER_TABS.news
      ? undefined
      : playerId,
  )
  // Transfers wants it for the same reason Details does: a fee only means
  // something next to the market value of the day it was paid.
  const marketValue = usePlayerMarketValue(
    leagueId,
    tab === PLAYER_TABS.performance || tab === PLAYER_TABS.news
      ? undefined
      : playerId,
  )

  const ownership = useOwnership(
    leagueId,
    player.data?.ownerId === undefined ? undefined : playerId,
    marketValue.data,
  )
  // The matchday list, for two unrelated jobs: the header's live strip below,
  // and the summer that separates this season's transfers from last season's.
  // It is the same cache entry the squad page fills, so it costs no request.
  const schedule = useSeasonSchedule(competitionId)

  // One cache entry serves the owner panel and the Transfers tab; asking for it
  // here only widens what is mapped out of it, and only on the tab that lists
  // the lot. Cut to the running season — a league that has seen a season change
  // has a history nobody wants to scroll, and the tab says which season it is
  // showing.
  const transfers = usePlayerTransfers(
    leagueId,
    tab === PLAYER_TABS.transfers ? playerId : undefined,
    marketValue.data,
    seasonStart(schedule.data),
  )

  // Whether the viewer may sell him, and at what he is currently offered.
  // Only for his own player, and only on the tab that acts on it: for anybody
  // else's the response says nothing this page shows.
  const isOwnPlayer =
    player.data?.ownerId !== undefined && player.data.ownerId === user?.id
  const market = usePlayerOffers(leagueId, playerId, {
    enabled: isOwnPlayer && tab === PLAYER_TABS.transfers,
    watch: true,
  })

  /* **Whether the reader can bid on him**, and on what terms.

     Both of these are already in cache on every page of a league: the market
     is polled by the shell's [offer notice](../components/layout/OfferNotice.tsx)
     and the league overview — `upe`, whether bids may fall below the market
     value — is held ten minutes and fetched by the events page. So the panel
     below costs this page nothing. */
  const marketQuery = useMarket(leagueId)
  const leagueDetails = useLeagueDetails(
    tab === PLAYER_TABS.transfers ? leagueId : undefined,
  )
  /* His listing, if one stands. Only on the tab that acts on it, and never on
     one's own player — there is no bidding on yourself, and the owner's panel
     above already holds that side. */
  const listing =
    tab === PLAYER_TABS.transfers && !isOwnPlayer
      ? marketQuery.data?.listings.find((one) => one.id === playerId)
      : undefined
  /* What every standing bid of the viewer's would cost together — the figure
     the 33 % debt ceiling is measured against. **This listing's own bid is
     taken back out** where the rules are built: re-bidding on the same player
     replaces the offer rather than adding a second one. */
  const committed = (marketQuery.data?.listings ?? []).reduce(
    (total, one) => total + (one.ownOffer ?? 0),
    0,
  )

  // `transferHistory` names the owner, but a manager who has never renamed
  // themselves arrives without `unm` on some entries — the standings always
  // have a name and an avatar, so they fill the gaps.
  const ranking = useRanking(leagueId)
  const resolved = withManagerFromRanking(ownership, ranking.data?.managers)
  const transferRows = useMemo(
    () => withManagersOnTransfers(transfers.data, ranking.data?.managers),
    [transfers.data, ranking.data],
  )
  // Bidders arrive as bare ids on this endpoint — the market payload names
  // them, this one has only ever been seen carrying the viewer's own offer —
  // so the same standings fill the faces on the offer rows.
  const marketState = useMemo(
    () => withManagersOnOffers(market.data, ranking.data?.managers),
    [market.data, ranking.data],
  )

  // The running season is the first entry — the hook reverses the API's
  // oldest-first order. Its matches are indexed by matchday so the header and
  // the Spiele card can look up the one they need without scanning.
  const currentSeason = performance.data?.[0]
  // The bar under a match row is scaled to the player's own career best, so
  // both tabs measure him against the same number.
  const pointsScale = pointsScaleFor(performance.data ?? [])
  const matchesByDay = useMemo(() => {
    if (currentSeason === undefined) return undefined
    return new Map(currentSeason.matches.map((match) => [match.day, match]))
  }, [currentSeason])

  /**
   * **His club's next match**, which is the one a lineup probability is a
   * statement about — the first fixture on his profile that has not kicked
   * off. The profile lists the season from his club's side, so this needs no
   * extra request.
   */
  const nextFixture = player.data?.fixtures.find(
    (fixture) => !fixture.isFinished && Date.parse(fixture.kickoff) > nowMs(),
  )

  /**
   * **pointcast's expected eleven for that match**, which the probability chip
   * opens — beside Ligainsider's poster where Kickbase serves one, and on its
   * own where it does not. The same small file and the same cache entry the
   * [club page](./TeamDetailPage.tsx) reads, so a reader who has been on
   * either pays for it once.
   *
   * Only on the Details tab, where the chip is, and only while the match is
   * still ahead of us: the run publishes the matchday it is predicting and
   * nothing else.
   */
  const expectedLineup = useExpectedLineup(
    competitionId,
    player.data?.teamId,
    nextFixture?.day,
    tab === PLAYER_TABS.details && nextFixture !== undefined,
  )

  /*
   * **Whether this player has a news page in the app**, which decides both the
   * fifth tab in the bar below and what the LigaInsider row on Details links
   * to. One shared cache entry — the table is fetched once per session and
   * scoped to nothing — so asking here costs no request.
   */
  const ligainsider = useLigainsiderTarget('player', playerId)

  const currentMatchday = schedule.data?.matchdays.find(
    (entry) => entry.day === schedule.data?.currentDay,
  )
  const isMatchdayLive =
    currentMatchday !== undefined && matchdayState(currentMatchday) === 'live'

  const currentFixture = isMatchdayLive
    ? player.data?.fixtures.find((fixture) => fixture.isCurrent)
    : undefined
  const currentMatch =
    currentFixture === undefined
      ? undefined
      : matchesByDay?.get(currentFixture.day)

  if (player.isPending) {
    return <SkeletonList rows={6} />
  }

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

  /* No proxy, or a player ligainsider has no page for: the tab is missing, so
     the URL has to be a dead end too — the same treatment the club page gives
     `live` outside a running match. Only once the table has actually been
     read, or a deep link into the news would bounce in the frame before it
     lands. `replace`, so back leaves the page rather than the redirect. */
  if (
    tab === PLAYER_TABS.news &&
    !ligainsider.isPending &&
    !ligainsider.hasNews
  ) {
    return <Navigate to={basePath} replace />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PlayerHeader
        player={player.data}
        currentFixture={currentFixture}
        currentMatch={currentMatch}
        teams={teams.data}
        showStartProbability={tab === PLAYER_TABS.details}
        expectedLineup={expectedLineup.data ?? undefined}
        leagueId={leagueId}
      />

      {/* Claims the leftover height, so a short tab fills the well rather
          than leaving it half empty. The bottom bar asks nothing of this any
          more — it is fixed to the viewport, see `BottomTabBar`. */}
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === PLAYER_TABS.details && (
          <PlayerDetailsTab
            player={player.data}
            ownership={resolved}
            teams={teams.data}
            matchesByDay={matchesByDay}
            appearances={currentSeason?.appearances}
            pointsScale={pointsScale}
            isLoadingMatches={performance.isPending}
            leagueId={leagueId}
          />
        )}

        {tab === PLAYER_TABS.performance &&
          (performance.isPending ? (
            <SkeletonList rows={8} />
          ) : performance.isError ? (
            <ErrorState
              error={performance.error}
              onRetry={() => {
                void performance.refetch()
              }}
            />
          ) : (
            <PlayerPerformanceTab
              seasons={performance.data}
              teams={teams.data}
              playerId={playerId ?? ''}
              playerName={player.data?.fullName ?? ''}
              playerImage={player.data?.image}
              leagueId={leagueId}
            />
          ))}

        {tab === PLAYER_TABS.market &&
          (marketValue.isPending ? (
            <SkeletonList rows={8} />
          ) : marketValue.isError ? (
            <ErrorState
              error={marketValue.error}
              onRetry={() => {
                void marketValue.refetch()
              }}
            />
          ) : (
            <PlayerMarketTab player={player.data} history={marketValue.data} />
          ))}

        {tab === PLAYER_TABS.transfers && (
          <div className="flex flex-col gap-4">
            {/* Outside the gate below on purpose: what a manager may do with
                his own player must not wait on — or vanish with — a request
                for what other managers did with him in the past. */}
            {isOwnPlayer && leagueId !== undefined && (
              <PlayerOwnerActions
                player={{
                  id: player.data.id,
                  name: player.data.lastName,
                  marketValue: player.data.marketValue,
                }}
                market={marketState}
                isLoading={market.isPending}
                leagueId={leagueId}
              />
            )}

            {/* The other side of the same tab: somebody else's player, and
                the listing the reader can still bid on. Outside the history's
                gate for the reason the owner panel is — what you can do now
                must not wait on a record of what others did before. */}
            {listing !== undefined && leagueId !== undefined && (
              <PlayerBidActions
                listing={listing}
                leagueId={leagueId}
                rules={{
                  allowsUnderpay: leagueDetails.data?.allowsUnderpay,
                  budget: league.budget,
                  teamValue: marketQuery.data?.teamValue,
                  committedElsewhere: committed - (listing.ownOffer ?? 0),
                }}
                marketValueChange={player.data?.marketValueChangeDay}
              />
            )}

            {/* The market values are not waited for: the rows carry their fees
                without them and grow the comparison when they land. Only the
                history itself gates the list. */}
            {transfers.isPending ? (
              <SkeletonList rows={6} />
            ) : transfers.isError ? (
              <ErrorState
                error={transfers.error}
                onRetry={() => {
                  void transfers.refetch()
                }}
              />
            ) : (
              <PlayerTransfersTab
                transfers={transferRows}
                viewerId={user?.id}
              />
            )}
          </div>
        )}
        {tab === PLAYER_TABS.news && (
          <LigainsiderNewsTab
            kind="player"
            path={ligainsider.path}
            siteUrl={ligainsider.siteUrl}
            name={player.data?.fullName}
          />
        )}
      </div>

      <PlayerTabBar
        basePath={basePath}
        active={tab}
        hasNews={ligainsider.hasNews}
      />
    </div>
  )
}

/**
 * Fill in the owner's name and avatar from the standings when the transfer
 * history did not carry them.
 *
 * Returns the ownership unchanged when there is nothing to add, so the object
 * identity is stable and the tabs below do not re-render for nothing.
 */
function withManagerFromRanking(
  ownership: PlayerOwnership | undefined,
  managers: Array<{ id: string; name: string; image?: string }> | undefined,
): PlayerOwnership | undefined {
  if (ownership === undefined) return undefined
  if (
    ownership.managerName !== undefined &&
    ownership.managerImage !== undefined
  ) {
    return ownership
  }

  const manager = managers?.find((entry) => entry.id === ownership.managerId)
  if (manager === undefined) return ownership

  return {
    ...ownership,
    managerName: ownership.managerName ?? manager.name,
    managerImage: ownership.managerImage ?? manager.image,
  }
}

/**
 * The same fill again, for the managers bidding on the viewer's own listing.
 *
 * `ofs` on the per-player endpoint carries ids and amounts and — on every
 * response anybody has seen — no names at all, because the only offer it has
 * ever been observed carrying is the viewer's own. The market payload's
 * equivalent does name them, so a name may yet appear here; whichever arrives
 * first wins, and the standings cover the gap.
 */
function withManagersOnOffers(
  market: PlayerOfferState | undefined,
  managers: Array<{ id: string; name: string; image?: string }> | undefined,
): PlayerOfferState | undefined {
  if (market === undefined) return undefined
  if (managers === undefined || market.offers.length === 0) return market

  const byId = new Map(managers.map((manager) => [manager.id, manager]))

  return {
    ...market,
    offers: market.offers.map((offer) => {
      const manager = byId.get(offer.managerId)
      if (manager === undefined) return offer
      return {
        ...offer,
        managerName: offer.managerName ?? manager.name,
        managerImage: offer.managerImage ?? manager.image,
      }
    }),
  }
}

/**
 * The same fill, applied to both parties of every transfer.
 *
 * The history is stingier with faces than the owner panel makes it look: `uim`
 * arrived on one manager in five across the leagues probed, so without this the
 * Transfers tab is a column of initials. A manager who has **left the league**
 * is not in the standings any more and keeps whatever the history carried,
 * which is the honest answer rather than a blank.
 */
function withManagersOnTransfers(
  transfers: PlayerTransfer[] | undefined,
  managers: Array<{ id: string; name: string; image?: string }> | undefined,
): PlayerTransfer[] {
  if (transfers === undefined) return []
  if (managers === undefined) return transfers

  const byId = new Map(managers.map((manager) => [manager.id, manager]))

  const fill = (party: TransferParty | undefined) => {
    if (party?.id === undefined) return party
    const manager = byId.get(party.id)
    if (manager === undefined) return party
    return {
      ...party,
      name: party.name ?? manager.name,
      image: party.image ?? manager.image,
    }
  }

  return transfers.map((transfer) => ({
    ...transfer,
    to: fill(transfer.to),
    from: fill(transfer.from),
  }))
}
