import {
  BarChart3,
  ChartLine,
  History,
  Shirt,
  Swords,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'

import { useBudgetEstimate } from '@/api/hooks/useBudgetEstimate'
import { useMatchdayStandings } from '@/api/hooks/useDuels'
import { useLeagueManager } from '@/api/hooks/useLeague'
import { useManagerSeasonDuels } from '@/api/hooks/useManagerDuels'
import { useManagerDashboard } from '@/api/hooks/useManagerDashboard'
import { useManagerPerformance } from '@/api/hooks/useManagerPerformance'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import {
  useManagerRoster,
  useManagerSquadMembers,
} from '@/api/hooks/useManagerRoster'
import { useManagerStatistics } from '@/api/hooks/useManagerStatistics'
import { useRanking } from '@/api/hooks/useRanking'
import { useRosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import { duelSideOf, matchdayState } from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { ActivityFeed } from '@/components/events/ActivityFeed'
import { DuelStrip, ManagerHeader } from '@/components/manager/ManagerHeader'
import { ManagerInsightsDrawer } from '@/components/manager/ManagerInsightsDrawer'
import { ManagerLineupTab } from '@/components/manager/ManagerLineupTab'
import { ManagerPerformanceTab } from '@/components/manager/ManagerPerformanceTab'
import { ManagerSquadTab } from '@/components/manager/ManagerSquadTab'
import { ManagerStatisticsTab } from '@/components/manager/ManagerStatisticsTab'
import {
  MANAGER_TABS,
  managerTabFromPath,
} from '@/components/manager/managerTabs'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { managerDuelOn } from '@/lib/managerMatchday'
import { squadTotals } from '@/lib/managerSquadTotals'
import { useHashModal } from '@/lib/useHashModal'
import { usePreferences } from '@/preferences/usePreferences'

/**
 * One manager of the league, in five views and a drawer of figures.
 *
 *   /leagues/:leagueId/managers/:managerId              → Aufstellung, `?day=N`
 *   /leagues/:leagueId/managers/:managerId/squad        → Kader
 *   /leagues/:leagueId/managers/:managerId/performance  → Duelle / Leistung
 *   /leagues/:leagueId/managers/:managerId/statistics   → Statistik
 *   /leagues/:leagueId/managers/:managerId/events       → Verlauf
 *
 * Five routes, one component, with the active tab read out of the URL — the
 * arrangement the squad, player, duel, match and club pages all use, and for
 * the same reasons: every view is linkable and survives a refresh.
 *
 * **Reached by tapping a manager**, anywhere one is named: a row of the
 * season standings, the summary of a [manager's matchday](./ManagerMatchdayPage.tsx)
 * (which is where a row of the *matchday* ranking goes now), either side of a
 * duel's scoreline, the roster labels on a duel's
 * pitch and ranking, the owner of a player, and the manager who joined, left or
 * dealt in the [event feed](../components/events/ActivityFeed.tsx). There is no
 * drawer entry — a manager is a detail page, like a player or a club, and its
 * way in is the name that identifies them. It does **light** *Rangliste*, which
 * is the list every manager on this page came out of; see
 * [`navigation.ts`](../components/layout/navigation.ts).
 *
 * ## Why this page is the answer to a name
 *
 * Before it, a rival manager was a face and two numbers in a table. Their
 * eleven was visible only if you happened to be drawn against them, only on
 * that matchday, and only on the [duel page](./DuelDetailPage.tsx)'s half
 * pitch. Their squad was not visible anywhere, and neither was what they had
 * bought and sold — although the API had all three the whole time.
 *
 * ## What each view costs
 *
 *  - **The page — two requests**, both shared: the season standings (the same
 *    entry the [Rangliste](./RankingPage.tsx), the events page and the drawer
 *    read) and the season's fixture list, an hour-long entry most pages have
 *    already filled. Plus the selected matchday's standings, which the
 *    [Matchcenter](./MatchcenterPage.tsx) fills for the same `?day=`.
 *  - **Aufstellung — a [manager roster](../api/hooks/useManagerRoster.ts)**:
 *    the matchday snapshot, and the per-player points fan-out under the rules
 *    that hook documents. While a matchday runs it costs **one request a tick**,
 *    because the snapshot carries the running scores for the whole squad.
 *  - **Kader — one request**, and the *same cache entry* the roster's squad
 *    lookup fills, so whichever of the two tabs is opened second is free.
 *  - **Duelle — one request per matchday the manager has played**, because no
 *    endpoint answers for a season of them; see
 *    [`useManagerSeasonDuels`](../api/hooks/useManagerDuels.ts). Every one is a
 *    cache entry the Matchcenter shares for that `?day=`, and the matchdays it
 *    asks about come from the manager's performance history.
 *    **In a league without duels the same tab is *Leistung*** and costs
 *    nothing beyond that history: a matchday with no opponent is a number the
 *    payload already carries, so there is nothing to fan out over.
 *  - **Statistik — one request per matchday the manager has played**, plus
 *    the current one: the very entries the Duelle tab fills, read for the
 *    team value and the league position; see
 *    [`useManagerStatistics`](../api/hooks/useManagerStatistics.ts).
 *  - **Verlauf — the league's event feed**, paged, which the events page has
 *    usually already loaded the first page of.
 *  - **The figures drawer — the squad and one `/dashboard` request.** The
 *    squad is asked for on every tab, because the header's *Teamwert* is
 *    summed from it; the dashboard only while the drawer is open. See [`ManagerInsightsDrawer`](../components/manager/ManagerInsightsDrawer.tsx).
 *
 * The gate is the tab on screen: the roster hook is handed `undefined` for the
 * side while another tab is showing, which switches its queries off — the same
 * split the [club page](./TeamDetailPage.tsx) uses to keep its scorer card off
 * the Kader's bill.
 *
 * ## The viewer's own page is not special-cased
 *
 * Tapping your own row opens your own manager page, marked *du*, rather than
 * redirecting to *Mannschaft*. Two reasons: a link that goes somewhere else for
 * one row of a table is a surprise, and the two pages answer different
 * questions — this one is the read-only portrait every manager gets, that one is
 * where a lineup is *edited*.
 */
export function ManagerDetailPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const { managerId } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const tab = managerTabFromPath(location.pathname)
  const base = `/leagues/${leagueId}/managers/${managerId ?? ''}`

  /*
   * The season standings are this page's identity: who this manager is, where
   * they stand, and their whole per-matchday history. One shared cache entry,
   * and the reason most of the tabs cost little.
   */
  const ranking = useRanking(leagueId)
  const schedule = useSeasonSchedule(competitionId)

  /*
   * The matchday in view, `?day=` if it names a real one and the current
   * matchday otherwise — the arrangement the duels and matchday pages use, so a
   * hand-edited or stale day lands on something rather than erroring.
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

  /*
   * That matchday's standings — where the manager's points *for the day* come
   * from, and the only source of the duel they were in on it. The season
   * ranking's `mdp` is the **current** matchday's, so it cannot answer for any
   * other; see `duelSideOf`.
   */
  const standings = useMatchdayStandings(leagueId, selectedDay, {
    isLive: state === 'live',
  })

  const manager = ranking.data?.managers.find((entry) => entry.id === managerId)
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
   * The manager as a roster subject, which is the matchday's own row rather
   * than the season's — the points on it are what the pitch's total shows.
   * `undefined` while the standings are in flight, and on every tab but the
   * lineup, which is what keeps the points fan-out off the others.
   */
  const side =
    onTheDay === undefined || tab !== MANAGER_TABS.lineup
      ? undefined
      : duelSideOf(onTheDay)

  const roster = useManagerRoster(leagueId, competitionId, selectedDay, side)

  /*
   * **What this manager's players were worth when the matchday kicked off** —
   * only for the plates, and only when the pitch is actually set to show them.
   *
   * It is a request per player, around twenty, which is why it is not paid for
   * by every reader of every lineup: passing `at: undefined` fetches nothing,
   * so the chip is what switches the fan-out on. They are the same cache
   * entries the [duel page](./DuelDetailPage.tsx) and every player page fill,
   * held for half an hour against figures that move once a day.
   */
  const { preferences } = usePreferences()
  const marketValue = useRosterMarketValue(
    leagueId,
    roster.data,
    preferences.pitchSubtitle === 'marketValue' ? matchday?.start : undefined,
  )

  /*
   * The figures drawer — `#insights`, so the back gesture closes it rather
   * than leaving the page. See [`useHashModal`](../lib/useHashModal.ts).
   */
  const insights = useHashModal('insights')

  /*
   * Today's squad. **On every tab**, since 2026-12-28: the header's *Teamwert*
   * is summed from it, because the standings' `tv` is the value at the last
   * matchday's kick-off and was days out of date. One request, and the same
   * cache entry the roster's squad lookup fills.
   */
  const squad = useManagerSquadMembers(leagueId, managerId)
  const totals = useMemo(
    () => (squad.data === undefined ? undefined : squadTotals(squad.data)),
    [squad.data],
  )

  // Transfers, their profit, average and matchday wins — one request, and
  // only while the drawer is open.
  const dashboard = useManagerDashboard(
    leagueId,
    insights.isOpen ? managerId : undefined,
  )

  const [estimatedFor, setEstimatedFor] = useState<string>()
  const budget = useBudgetEstimate(
    leagueId,
    estimatedFor === managerId ? managerId : undefined,
    schedule.data?.matchdays,
  )
  const me = useLeagueManager(leagueId)

  /*
   * The matchday-by-matchday history, for the Leistung tab's list in a league
   * without duels. Gated to that tab.
   *
   * The duel fan-out below reads the very same entry to decide which matchdays
   * to ask about, which is why a duel league does not need it named here.
   */
  const history = useManagerPerformance(
    leagueId,
    tab === MANAGER_TABS.performance ? managerId : undefined,
  )

  const isDuelMode = ranking.data?.isDuelMode === true

  /*
   * The season of duels the Duelle tab lists. Gated to that tab *and* to a
   * league that plays duels, which is what keeps a fan-out the size of a
   * season off every other view — and off every league that has no duels to
   * fan out over. See the hook for what it costs and what it shares.
   */
  const seasonDuels = useManagerSeasonDuels(
    leagueId,
    managerId,
    tab === MANAGER_TABS.performance && isDuelMode
      ? schedule.data?.matchdays
      : undefined,
  )

  // Team value and placement by matchday, gated to the one tab that draws them.
  const statistics = useManagerStatistics(
    leagueId,
    managerId,
    tab === MANAGER_TABS.statistics ? schedule.data : undefined,
  )

  /*
   * The duel the manager was in on the matchday in view. Only in a duel league,
   * and only when the day actually paired them with somebody — an odd-sized
   * league leaves one manager out, and a strip about a duel that does not exist
   * would be a row saying nothing.
   */
  const duel = managerDuelOn({
    manager: onTheDay,
    standingsById,
    day: selectedDay,
    state,
    isDuelMode,
  })

  const day = `?day=${String(selectedDay ?? '')}`
  /*
   * Kader, Aufstellung, Duelle, Statistik, Verlauf — the squad, then one
   * matchday of it, then the season that
   * matchday is one of, then what the squad was worth over it, then what they
   * did over it. The bare route stays the Aufstellung: the
   * order is how the bar reads, not where a tapped name lands.
   *
   * **The fourth tab is named after what it shows.** In a duel league that is
   * the season of duels, *Duelle*, crossed swords. Elsewhere there are no
   * duels and the same route lists the matchdays themselves, so it is
   * *Leistung* under the bars the [player page](./PlayerDetailPage.tsx) gives
   * its own season tab — the two are the same kind of list, and naming this
   * one *Duelle* in a league that has none would promise a view that cannot
   * exist.
   */
  const tabs: BottomTab[] = [
    {
      value: MANAGER_TABS.squad,
      label: 'Kader',
      icon: Users,
      to: `${base}/${MANAGER_TABS.squad}${day}`,
    },
    {
      value: MANAGER_TABS.lineup,
      label: 'Aufstellung',
      icon: Shirt,
      to: `${base}${day}`,
    },
    {
      value: MANAGER_TABS.performance,
      label: isDuelMode ? 'Duelle' : 'Leistung',
      icon: isDuelMode ? Swords : BarChart3,
      to: `${base}/${MANAGER_TABS.performance}${day}`,
    },
    {
      value: MANAGER_TABS.statistics,
      label: 'Statistik',
      icon: ChartLine,
      to: `${base}/${MANAGER_TABS.statistics}${day}`,
    },
    {
      value: MANAGER_TABS.events,
      label: 'Verlauf',
      icon: History,
      to: `${base}/${MANAGER_TABS.events}${day}`,
    },
  ]

  if (ranking.isPending || schedule.isPending) {
    return <SkeletonList rows={6} />
  }

  if (ranking.isError || schedule.isError) {
    return (
      <ErrorState
        error={ranking.error ?? schedule.error}
        onRetry={() => {
          void ranking.refetch()
          void schedule.refetch()
        }}
      />
    )
  }

  /*
   * A manager id the standings do not know: a hand-edited URL, a link shared
   * from another league, or somebody who has since left this one. A 404 for
   * this page rather than an error, and the way back is the list they would
   * have come from — the same treatment the club and duel pages give an id
   * they cannot resolve.
   */
  if (manager === undefined) {
    return (
      <EmptyState
        title="Manager nicht gefunden"
        description="Zu dieser Kennung führt die Liga kein Mitglied — vielleicht hat der Manager die Liga verlassen."
        action={
          <Link
            to={`/leagues/${leagueId}/ranking`}
            className="text-sm font-medium text-accent hover:underline"
          >
            Zur Rangliste
          </Link>
        }
      />
    )
  }

  const isViewer = manager.id === user?.id

  return (
    /* `min-h-0` down the whole chain so the pitch on the Aufstellung tab can
       claim the height the page has left. The bottom bar looks after itself —
       it is fixed to the viewport, see `BottomTabBar`. */
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <ManagerHeader
        manager={manager}
        isViewer={isViewer}
        isDuelMode={isDuelMode}
        squadValue={totals?.value}
        onOpenInsights={() => {
          insights.open()
        }}
      />

      <ManagerInsightsDrawer
        open={insights.isOpen}
        onOpenChange={insights.setOpen}
        manager={manager}
        isDuelMode={isDuelMode}
        squad={totals}
        dashboard={dashboard}
        budget={budget}
        onEstimateBudget={() => {
          if (estimatedFor === manager.id) void budget.refetch()
          else setEstimatedFor(manager.id)
        }}
        actualBudget={isViewer ? me.data?.budget : undefined}
      />

      {/* The picker belongs to the one tab whose subject is a matchday. It
          stays out of the others rather than being disabled on them: a
          control that does nothing where it stands is worse than one that is
          not there, and the day still rides along in `?day=` on every tab link
          so coming back lands on the matchday you left. */}
      {tab === MANAGER_TABS.lineup &&
        schedule.data !== undefined &&
        selectedDay !== undefined && (
          /* No gap between the two: the duel is a strip **on** the picker,
             flush under its rule and as wide as it — the arrangement the
             Spieltag page gives its countdown. The duel was in the header
             over all five tabs until 2026-12-28, where it cost every other
             tab a row for a matchday they are not showing. */
          <div className="flex flex-col">
            <MatchdayPicker
              variant="heading"
              headingLevel={2}
              schedule={schedule.data}
              selectedDay={selectedDay}
              onSelect={(next) => {
                void navigate(`${base}?day=${String(next)}`)
              }}
            />
            {duel !== undefined && (
              <DuelStrip
                variant="flush"
                duel={duel}
                manager={manager}
                leagueId={leagueId}
              />
            )}
          </div>
        )}

      <div className="flex min-h-0 flex-1 flex-col">
        {tab === MANAGER_TABS.lineup &&
          (roster.isPending || standings.isPending ? (
            <SkeletonList rows={8} />
          ) : roster.isError ? (
            <ErrorState error={roster.error} onRetry={roster.refetch} />
          ) : roster.isEmpty ? (
            /* The snapshot endpoint answers 200 with empty lists for a matchday
               it has nothing for — one before the league existed, or before
               this manager joined it. Not an error and not an empty team, so it
               gets its own message rather than a blank pitch. */
            <EmptyState
              title="Keine Aufstellung für diesen Spieltag"
              description="Für diesen Spieltag hat Kickbase keinen Kader dieses Managers — vermutlich lag er vor seinem Beitritt."
            />
          ) : roster.data === undefined ? null : (
            <ManagerLineupTab
              roster={roster.data}
              day={selectedDay}
              leagueId={leagueId}
              isPointsPending={roster.isPointsPending}
              marketValue={marketValue}
            />
          ))}

        {tab === MANAGER_TABS.squad &&
          (squad.isPending ? (
            <SkeletonList rows={8} />
          ) : squad.isError ? (
            <ErrorState
              error={squad.error}
              onRetry={() => {
                void squad.refetch()
              }}
            />
          ) : (
            <ManagerSquadTab
              squad={squad.data}
              leagueId={leagueId}
              competitionId={competitionId}
            />
          ))}

        {tab === MANAGER_TABS.performance && (
          <ManagerPerformanceTab
            season={seasonDuels}
            history={history}
            matchdays={schedule.data?.matchdays}
            managerId={manager.id}
            leagueId={leagueId}
            isDuelMode={isDuelMode}
          />
        )}

        {tab === MANAGER_TABS.statistics && (
          <ManagerStatisticsTab statistics={statistics} />
        )}

        {tab === MANAGER_TABS.events && (
          <ActivityFeed
            leagueId={leagueId}
            manager={{ id: manager.id, name: manager.name, isViewer }}
          />
        )}
      </div>

      <BottomTabBar tabs={tabs} active={tab} ariaLabel="Manageransicht" />
    </div>
  )
}
