import { useMemo } from 'react'

import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { useMarket } from '@/api/hooks/useMarket'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import {
  useOwnership,
  usePlayerDetail,
  usePlayerMarketValue,
  usePlayerPerformance,
} from '@/api/hooks/usePlayer'
import { usePlayerForecast } from '@/api/hooks/usePlayerForecast'
import { usePointcast } from '@/api/hooks/usePointcast'
import { useRanking } from '@/api/hooks/useRanking'
import {
  seasonStart,
  type MarketListing,
  type PlayerDetail,
  type PlayerOwnership,
  type PointcastPrediction,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import {
  CareerCard,
  LeagueCard,
  SharedCard,
} from '@/components/compare/CompareLeagueCards'
import {
  NextMatchdayCard,
  ThreatCard,
  VenueCard,
} from '@/components/compare/CompareOutlookCards'
import {
  ConsistencyCard,
  FormCard,
  SeasonCard,
  VerdictCard,
} from '@/components/compare/CompareSeasonCards'
import {
  MarketValueCompareCard,
  PriceCard,
} from '@/components/compare/CompareValueCards'
import { PlayerCompareHeader } from '@/components/compare/PlayerCompareHeader'
import { SkeletonList } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/States'
import { careerOf } from '@/lib/playerCompare/career'
import { consistencyOf } from '@/lib/playerCompare/consistency'
import { formOf, recentMatchdays } from '@/lib/playerCompare/form'
import { seasonSummaryOf, venueSplitOf } from '@/lib/playerCompare/season'
import { sharedMatchdaysOf } from '@/lib/playerCompare/shared'
import type { Pair } from '@/lib/playerCompare/types'
import { valueSummaryOf } from '@/lib/playerCompare/value'
import { verdictOf } from '@/lib/playerCompare/verdict'

/**
 * **Two players, side by side** — the second half of
 * `/leagues/:leagueId/compare/:playerId/:otherId`.
 *
 * ## What it costs
 *
 * Per player, and all of them cache entries the
 * [player page](../../pages/PlayerDetailPage.tsx) fills under the same keys,
 * so arriving here from either man's page is largely free:
 *
 * | Request | What it feeds |
 * | ------- | ------------- |
 * | profile | the header, the counters, the fixtures |
 * | performance | Saison, Form, Konstanz, Gemeinsame Spieltage, Karriere |
 * | market values | Preis-Leistung, Marktwertverlauf |
 * | transfer history | the owner and what he paid, via `useOwnership` |
 * | forecast | the predicted move under the chart |
 *
 * Plus **three shared** ones for the pair: the pointcast matchday file, the
 * market (already polling on every page of the league) and the standings. That
 * is the whole budget — there is no fan-out anywhere on this page, and no card
 * may add one. A figure that would need a sixth request per player is a figure
 * this page does without.
 *
 * ## What waits for what
 *
 * The header renders as soon as the **profiles** land, and each card waits
 * only on its own data. Gating the page on the slowest of five requests would
 * mean a blank screen for as long as the heaviest payload takes — and the
 * performance history is the app's largest response.
 *
 * ## The rules every card follows
 *
 * - **A is left, B is right**, on every card, always.
 * - A figure that is not known draws a **dash and no bar**.
 * - A card with nothing to say **for either player** returns `null` rather
 *   than a grid of dashes.
 * - Where **less is better** — euros per point, cards, the spread — the row
 *   marks the smaller figure and scales the bars to match, so the longer bar
 *   is never the worse one.
 */
export function PlayerCompareView({
  playerId,
  otherId,
  leagueId,
  competitionId,
  /** Player A, already loaded by the page. */
  player,
}: {
  playerId: string
  otherId: string
  leagueId: string
  competitionId: string
  player: PlayerDetail
}) {
  const { user } = useAuth()

  /* B's profile. A's is handed down by the page, which has already waited for
     it — the route cannot resolve without knowing who the comparison is
     about. */
  const other = usePlayerDetail(leagueId, otherId)

  const performanceA = usePlayerPerformance(leagueId, playerId)
  const performanceB = usePlayerPerformance(leagueId, otherId)
  const historyA = usePlayerMarketValue(leagueId, playerId)
  const historyB = usePlayerMarketValue(leagueId, otherId)
  const forecastA = usePlayerForecast(competitionId, playerId)
  const forecastB = usePlayerForecast(competitionId, otherId)

  /* Held back for a player nobody owns: the assembly needs a purchase to
     describe, and asking for one is a request that answers nothing. */
  const ownershipA = useOwnership(
    leagueId,
    player.ownerId === undefined ? undefined : playerId,
    historyA.data,
  )
  const ownershipB = useOwnership(
    leagueId,
    other.data?.ownerId === undefined ? undefined : otherId,
    historyB.data,
  )
  const ownerships: Pair<PlayerOwnership | undefined> = [ownershipA, ownershipB]

  const teams = useTeamDirectory(competitionId)
  const schedule = useSeasonSchedule(competitionId)
  const market = useMarket(leagueId)
  /* The owner line's names: `transferHistory` names a manager but carries
     `unm` on only some entries, and the standings always have one — the same
     fill the player page applies. */
  const ranking = useRanking(leagueId)

  /* One file for the whole competition and therefore **one** request for both
     players — the same cache entry every squad, pitch and club roster in the
     app reads. A player missing from it is normal, not an error. */
  const pointcast = usePointcast(competitionId, schedule.data?.currentDay)

  const players: Pair<PlayerDetail | undefined> = [player, other.data]

  /* The running season of each career, which six of the cards are built from.
     Named rather than read inline, so every memo below can depend on the
     **data** instead of on the query object React Query rebuilds each render
     — a memo keyed on those would never hit. */
  const seasonA = performanceA.data?.[0]
  const seasonB = performanceB.data?.[0]

  const seasons = useMemo(
    () =>
      [seasonSummaryOf(seasonA), seasonSummaryOf(seasonB)] as Pair<
        ReturnType<typeof seasonSummaryOf>
      >,
    [seasonA, seasonB],
  )

  const days = useMemo(
    () => recentMatchdays([seasonA, seasonB]),
    [seasonA, seasonB],
  )

  const forms = useMemo(
    () =>
      [
        formOf(seasonA, days, seasons[0].average),
        formOf(seasonB, days, seasons[1].average),
      ] as Pair<ReturnType<typeof formOf>>,
    [seasonA, seasonB, days, seasons],
  )

  const consistencies = useMemo(
    () =>
      [consistencyOf(seasonA), consistencyOf(seasonB)] as Pair<
        ReturnType<typeof consistencyOf>
      >,
    [seasonA, seasonB],
  )

  const venues = useMemo(
    () =>
      [venueSplitOf(seasonA), venueSplitOf(seasonB)] as Pair<
        ReturnType<typeof venueSplitOf>
      >,
    [seasonA, seasonB],
  )

  const shared = useMemo(
    () => sharedMatchdaysOf([seasonA, seasonB]),
    [seasonA, seasonB],
  )

  const careerDataA = performanceA.data
  const careerDataB = performanceB.data
  const careers = useMemo(
    () =>
      [careerOf(careerDataA), careerOf(careerDataB)] as Pair<
        ReturnType<typeof careerOf>
      >,
    [careerDataA, careerDataB],
  )

  const since = seasonStart(schedule.data)

  /* Rebuilt every render, deliberately — the same call the duel's Vergleich
     makes about its own derivations. These are a handful of divisions over
     figures that are themselves rebuilt each render, so a memo would need a
     surrogate key that is harder to trust than the arithmetic it saves. */
  const recentPoints = forms.map((form) =>
    form.appearances === 0
      ? undefined
      : form.points.reduce<number>((sum, value) => sum + (value ?? 0), 0),
  )

  const histories: Pair<typeof historyA.data> = [historyA.data, historyB.data]

  const values = ([0, 1] as const).map((side) =>
    valueSummaryOf({
      marketValue: players[side]?.marketValue,
      changeDay: players[side]?.marketValueChangeDay,
      history: histories[side],
      seasonPoints: seasons[side].totalPoints,
      recentPoints: recentPoints[side],
      since,
    }),
  ) as Pair<ReturnType<typeof valueSummaryOf>>

  const predictions: Pair<PointcastPrediction | undefined> = [
    pointcast.data?.byPlayerId.get(playerId),
    pointcast.data?.byPlayerId.get(otherId),
  ]

  const listings: Pair<MarketListing | undefined> = [
    market.data?.listings.find((listing) => listing.id === playerId),
    market.data?.listings.find((listing) => listing.id === otherId),
  ]

  const sentences =
    other.data === undefined
      ? []
      : verdictOf({
          names: [player.lastName, other.data.lastName],
          positions: [player.position, other.data.position],
          seasons,
          values,
          probabilities: [player.startProbability, other.data.startProbability],
          startChances: [
            predictions[0]?.startChance,
            predictions[1]?.startChance,
          ],
        })

  const basePath = `/leagues/${leagueId}/compare/${playerId}`

  const owners: Pair<string | undefined> = [
    ownerName(ownerships[0], ranking.data?.managers),
    ownerName(ownerships[1], ranking.data?.managers),
  ]

  if (other.isError) {
    return (
      <ErrorState
        error={other.error}
        onRetry={() => {
          void other.refetch()
        }}
      />
    )
  }

  const names: Pair<string> = [
    player.lastName,
    other.data?.lastName ?? 'Spieler B',
  ]

  return (
    <div className="flex flex-col gap-3">
      <PlayerCompareHeader
        players={players}
        owners={owners}
        leagueId={leagueId}
        swapHref={`/leagues/${leagueId}/compare/${otherId}/${playerId}`}
        pickHref={basePath}
      />

      {other.data === undefined ? (
        <SkeletonList rows={6} />
      ) : (
        <>
          <VerdictCard sentences={sentences} />

          {performanceA.isPending || performanceB.isPending ? (
            <SkeletonList rows={3} />
          ) : (
            <>
              <SeasonCard seasons={seasons} />
              <FormCard
                forms={forms}
                days={days}
                seasonAverages={[seasons[0].average, seasons[1].average]}
              />
              <ConsistencyCard summaries={consistencies} />
            </>
          )}

          <PriceCard values={values} />

          <MarketValueCompareCard
            histories={histories}
            forecasts={[forecastA.data, forecastB.data]}
            names={names}
            isPending={historyA.isPending || historyB.isPending}
          />

          <NextMatchdayCard
            players={[player, other.data]}
            predictions={predictions}
            teams={teams.data}
          />

          <ThreatCard players={[player, other.data]} seasons={seasons} />

          <VenueCard splits={venues} />

          <SharedCard summary={shared} names={names} leagueId={leagueId} />

          <CareerCard careers={careers} names={names} />

          <LeagueCard
            players={[player, other.data]}
            ownerships={ownerships}
            listings={listings}
            teams={teams.data}
            viewerId={user?.id}
            leagueId={leagueId}
          />
        </>
      )}
    </div>
  )
}

/**
 * The owning manager's name for the header, with the standings filling the
 * gap the transfer history leaves.
 *
 * A manager who has **left the league** is not in the standings and keeps
 * whatever the history carried, which is the honest answer rather than a
 * blank — the same rule the player page's transfer list follows.
 */
function ownerName(
  ownership: PlayerOwnership | undefined,
  managers: Array<{ id: string; name: string }> | undefined,
): string | undefined {
  if (ownership === undefined) return undefined
  if (ownership.managerName !== undefined) return ownership.managerName
  return managers?.find((manager) => manager.id === ownership.managerId)?.name
}
