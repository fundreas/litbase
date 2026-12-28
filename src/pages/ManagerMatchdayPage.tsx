import { Activity, Shirt } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'

import { useMatchdayStandings } from '@/api/hooks/useDuels'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { useManagerRoster } from '@/api/hooks/useManagerRoster'
import { useRanking } from '@/api/hooks/useRanking'
import { useRosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import { duelSideOf, matchdayState } from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { ManagerLineupTab } from '@/components/manager/ManagerLineupTab'
import { ManagerLiveTab } from '@/components/manager/ManagerLiveTab'
import { ManagerMatchdaySummary } from '@/components/manager/ManagerMatchdaySummary'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { managerDuelOn, matchdayPlacementOf } from '@/lib/managerMatchday'
import {
  MANAGER_MATCHDAY_TABS as TABS,
  managerMatchdayPath,
  managerMatchdayTab,
  matchcenterPath,
  MATCHCENTER_VIEWS,
} from '@/lib/matchcenter'
import { usePreferences } from '@/preferences/usePreferences'

/**
 * **One manager's matchday, and nothing else.**
 *
 *   /leagues/:leagueId/matchcenter/managers/:managerId?day=N       → Aufstellung
 *   /leagues/:leagueId/matchcenter/managers/:managerId/live?day=N  → Live
 *
 * Opened by tapping a manager in the [Matchcenter](./MatchcenterPage.tsx)'s
 * ranking, in every league. It answers the question that row raises — *how did
 * they get those points, and what is still coming* — with a
 * [summary](../components/manager/ManagerMatchdaySummary.tsx) on top, their
 * eleven on the pitch with the bench under it, and a live log of that eleven.
 * The tab comes from the path segment and the matchday from `?day=`, on every
 * tab link, so each view survives a refresh and a shared link — the
 * arrangement of the [duel page](./DuelDetailPage.tsx) this one is modelled
 * on, which is the same matchday seen from two managers rather than one.
 *
 * **Not the [manager page](./ManagerDetailPage.tsx).** That one is the manager
 * across the season — six tabs, a picker over every matchday, the squad, the
 * transfers. This one is a single matchday and deliberately has no picker: it
 * is reached from one matchday's ranking, and stepping through others is what
 * that page's Aufstellung tab is for. The summary is the link across, with the
 * day riding along.
 *
 * ## What it costs
 *
 * Arriving from the Matchcenter's ranking is nearly free, because every query
 * here is one that ranking, the duel page or the manager page already keys the
 * same way:
 *
 *  - **The matchday's standings** — `qk.rankingDay`, the entry the ranking you
 *    came from is drawn from; polled while the matchday is live.
 *  - **The league's mode** — the season standings, for whether to show the
 *    duel strip. The events page, the Rangliste and every manager page read
 *    the same entry.
 *  - **The [roster](../api/hooks/useManagerRoster.ts)** — the manager's squad
 *    and their matchday snapshot (`qk.managerSquad`, `qk.matchdaySquad`, the
 *    keys the duel page and the Matchcenter's player counts use), then the
 *    per-player points under that hook's rules. One request a tick while the
 *    matchday runs.
 *  - **Live only** — the fielded players' action feeds, while the tab is open
 *    and only for those on the pitch; see
 *    [`ManagerLiveTab`](../components/manager/ManagerLiveTab.tsx).
 *
 * The plates' market values follow the full manager page's rule: fetched only
 * while the pitch is set to show them, and only on the Aufstellung.
 */
export function ManagerMatchdayPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const { managerId } = useParams()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const location = useLocation()

  const tab = managerMatchdayTab(location.pathname)

  const schedule = useSeasonSchedule(competitionId)
  const ranking = useRanking(leagueId)
  const isDuelMode = ranking.data?.isDuelMode === true

  /*
   * `?day=` if it names a real matchday, the competition's current one
   * otherwise — the rule of every matchday page here. The ranking endpoint
   * answers 200 for a nonsense day with every per-matchday field missing, so
   * an unchecked day would render as a manager who scored nothing.
   */
  const requestedDay = Number(searchParams.get('day'))
  const selectedDay =
    schedule.data === undefined
      ? undefined
      : schedule.data.matchdays.some((entry) => entry.day === requestedDay)
        ? requestedDay
        : schedule.data.currentDay

  const matchday = schedule.data?.matchdays.find(
    (entry) => entry.day === selectedDay,
  )
  const state = matchday === undefined ? undefined : matchdayState(matchday)
  const hasStarted = state === 'live' || state === 'finished'

  const standings = useMatchdayStandings(leagueId, selectedDay, {
    isLive: state === 'live',
  })

  const onTheDay = standings.data?.managers.find(
    (entry) => entry.id === managerId,
  )
  const standingsById = useMemo(
    () =>
      new Map(
        (standings.data?.managers ?? []).map((entry) => [entry.id, entry]),
      ),
    [standings.data],
  )

  /*
   * The manager as a roster subject — the matchday's own row, whose points are
   * what the pitch's plate and the live log's scores are derived from. Both
   * views need it: the log is built over the fielded eleven.
   */
  const side = onTheDay === undefined ? undefined : duelSideOf(onTheDay)
  const roster = useManagerRoster(leagueId, competitionId, selectedDay, side)

  const { preferences } = usePreferences()
  const marketValue = useRosterMarketValue(
    leagueId,
    tab === TABS.lineup ? roster.data : undefined,
    preferences.pitchSubtitle === 'marketValue' ? matchday?.start : undefined,
  )

  const duel = managerDuelOn({
    manager: onTheDay,
    standingsById,
    day: selectedDay,
    state,
    isDuelMode,
  })

  /*
   * **Aufstellung, then Live** — and Live only from the matchday's first
   * kick-off on, for good after it: the duel page's rule, for the duel page's
   * reasons. Before kick-off there is nothing to tell; the URL stays valid
   * and says so itself.
   */
  const tabs: BottomTab[] = [
    {
      value: TABS.lineup,
      label: 'Aufstellung',
      icon: Shirt,
      to: managerMatchdayPath(leagueId, managerId ?? '', selectedDay),
    },
    ...(hasStarted || tab === TABS.live
      ? [
          {
            value: TABS.live,
            label: 'Live',
            icon: Activity,
            to: managerMatchdayPath(
              leagueId,
              managerId ?? '',
              selectedDay,
              TABS.live,
            ),
          },
        ]
      : []),
  ]

  if (schedule.isPending || ranking.isPending || standings.isPending) {
    return <SkeletonList rows={8} />
  }

  if (schedule.isError || ranking.isError || standings.isError) {
    return (
      <ErrorState
        error={schedule.error ?? ranking.error ?? standings.error}
        onRetry={() => {
          void schedule.refetch()
          void ranking.refetch()
          void standings.refetch()
        }}
      />
    )
  }

  /*
   * An id the matchday's standings do not list: a hand-edited URL, a link from
   * another league, or a manager who has since left. The way back is the
   * ranking they would have come from.
   */
  if (onTheDay === undefined || selectedDay === undefined) {
    return (
      <EmptyState
        title="Manager nicht gefunden"
        description="Zu dieser Kennung führt die Liga an diesem Spieltag kein Mitglied — vielleicht hat der Manager die Liga verlassen."
        action={
          <Link
            to={matchcenterPath(
              leagueId,
              MATCHCENTER_VIEWS.ranking,
              isDuelMode,
              selectedDay,
            )}
            className="text-sm font-medium text-accent hover:underline"
          >
            Zur Rangliste
          </Link>
        }
      />
    )
  }

  return (
    /* `min-h-0` down the chain so the pitch can claim the height the page has
       left, as on the full manager page. */
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ManagerMatchdaySummary
        manager={onTheDay}
        rank={matchdayPlacementOf(standings.data, onTheDay.id)}
        day={selectedDay}
        state={state}
        roster={roster.data}
        duel={duel}
        isViewer={onTheDay.id === user?.id}
        leagueId={leagueId}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        {roster.isPending ? (
          <SkeletonList rows={8} />
        ) : roster.isError ? (
          <ErrorState error={roster.error} onRetry={roster.refetch} />
        ) : roster.isEmpty ? (
          /* The snapshot endpoint answers 200 with empty lists for a matchday
             it has nothing for — one before this manager joined the league,
             most often. Not an error and not an empty team. */
          <EmptyState
            title="Keine Aufstellung für diesen Spieltag"
            description="Für diesen Spieltag hat Kickbase keinen Kader dieses Managers — vermutlich lag er vor seinem Beitritt."
          />
        ) : roster.data === undefined ? null : tab === TABS.live ? (
          /* Keyed on the manager and the matchday: the log's "seit du weg
             warst" marker is per log, read on mount and saved on unmount. */
          <ManagerLiveTab
            key={`${onTheDay.id}:${String(selectedDay)}`}
            roster={roster.data}
            viewerId={user?.id}
            leagueId={leagueId}
            competitionId={competitionId}
            day={selectedDay}
          />
        ) : (
          <ManagerLineupTab
            roster={roster.data}
            day={selectedDay}
            leagueId={leagueId}
            isPointsPending={roster.isPointsPending}
            marketValue={marketValue}
          />
        )}
      </div>

      <BottomTabBar
        tabs={tabs}
        active={tab}
        ariaLabel="Spieltag-Ansicht des Managers"
      />
    </div>
  )
}
