import { ListOrdered, Swords } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useMatchdayPlayerCounts } from '@/api/hooks/useMatchdayPlayerCounts'
import { useDuels, useMatchdayStandings } from '@/api/hooks/useDuels'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { useRanking } from '@/api/hooks/useRanking'
import {
  matchdayState,
  neighbourMatchday,
  type Duel,
  type SeasonSchedule,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { DuelCard } from '@/components/duels/DuelCard'
import { ManagerAvatar } from '@/components/manager/ManagerAvatar'
import { MatchdayCountdown } from '@/components/matchday/MatchdayCountdown'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { ManagerRankingTab } from '@/components/ranking/ManagerRankingTab'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { SkeletonList } from '@/components/ui/Skeleton'
import { SwipePager, type SwipePagerHandle } from '@/components/ui/SwipePager'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { placement } from '@/lib/format'
import {
  matchcenterPath,
  matchcenterView,
  MATCHCENTER_VIEWS as VIEWS,
  type MatchcenterView as ViewValue,
} from '@/lib/matchcenter'

/**
 * **Matchcenter** — one matchday of the league: how every manager is doing on
 * it, live while it runs.
 *
 *   /leagues/:leagueId/matchcenter?day=N          → Duelle (duel league)
 *                                                   Rangliste (otherwise)
 *   /leagues/:leagueId/matchcenter/ranking?day=N  → Rangliste
 *
 * *Rangliste* is every manager ranked by what they scored that day, and it is
 * the page in **every** league. *Duelle* is every manager's head-to-head, and
 * exists only where the league plays duels — so a duel league gets both views
 * on a bottom tab bar, and any other league gets the ranking alone, with no
 * bar: a tab bar with one tab is a label pretending to be a control. They are
 * siblings rather than one scrolling page because the ranking re-orders the
 * whole field, which is exactly what the pairings do not do.
 *
 * The page was *Duelle*, at `/duels`, in duel leagues only, until it occurred
 * that the matchday ranking and the live view answer the same question in a
 * league without duels. The old URLs redirect here with their `?day=`; the
 * duel detail pages stayed where they were.
 *
 * Tapping a manager in the ranking opens
 * [their matchday](./ManagerMatchdayPage.tsx) — in both kinds of league.
 *
 * ## Which view a URL means
 *
 * In a duel league the bare URL is the pairings; everywhere else it is the
 * ranking, and so is `/ranking` — see [`matchcenterView`](../lib/matchcenter.ts).
 * Which kind of league this is comes from the **season standings**
 * (`useRanking().isDuelMode`), not from this page's own matchday response: the
 * matchday the page asks for depends on the view (an upcoming one for the
 * pairings, the newest kicked-off one for the ranking), so reading the mode
 * off the matchday response would mean asking for the wrong day first. Until
 * the standings are in, the page draws the skeleton both views share, so it
 * never flashes the wrong one. They are usually in already: the events page,
 * the Rangliste and every manager page read the same entry.
 *
 * ## One request serves both
 *
 * There is no duel endpoint: `/leagues/{id}/ranking?dayNumber=` is the source
 * of the pairings *and* of the points. So the response is cached raw and read
 * twice through `select` —
 * [`useDuels`](../api/hooks/useDuels.ts) for the pairings,
 * `useMatchdayStandings` for the ranking — and switching tabs issues no
 * request at all.
 *
 * ## The picker is the page heading
 *
 * Both views are about one selected matchday and nothing else, so a title
 * reading *Duelle* above a control reading *2. Spieltag* spent a row of a
 * phone screen on the word already in the drawer. The
 * [picker](../components/MatchdayPicker.tsx) takes the `h1`'s size and weight
 * on both views, exactly as on [Spieltag](./MatchdayPage.tsx), and the state
 * that used to be the page's subtitle — live, finished, not yet kicked off —
 * is the caption under the picker's own label.
 *
 * The matchday lives in the query string (`?day=`), not in component state, so
 * a duel weekend can be linked to and survives a refresh — the same reason the
 * league id is in the path. An absent or nonsensical `day` falls back to the
 * competition's current matchday rather than erroring, because a hand-edited
 * URL should not be able to produce a broken page: the ranking endpoint answers
 * 200 for `dayNumber=0` or `99` with every per-matchday field quietly missing,
 * which would render as a page of empty duels.
 *
 * The two views do not offer the **same** matchdays. Pairings are drawn for the
 * whole season, but a *ranking* of a matchday nobody has played is ten zeroes
 * presented as a result — so the Rangliste is handed a schedule narrowed to the
 * matchdays that have kicked off, and steps and drawer alike cannot reach past
 * it. Same rule, same reasoning as the matchday page's own Rangliste.
 */
export function MatchcenterPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  /* The heading sits above the pager rather than inside it, so its arrows and
     its drawer reach the slide through this rather than by being dragged. */
  const pager = useRef<SwipePagerHandle>(null)

  /*
   * **The league's mode**, from the season standings — see the header. Until it
   * is known the page renders only its skeleton, so `view` is never acted on
   * while it still reads `false`.
   */
  const ranking = useRanking(leagueId)
  const isDuelMode = ranking.data?.isDuelMode === true
  const view: ViewValue = matchcenterView(location.pathname, isDuelMode)

  const schedule = useSeasonSchedule(competitionId)

  // The day has to be validated against the real schedule: the ranking
  // endpoint answers 200 for `dayNumber=0` or `99` with every per-matchday
  // field quietly missing, which would render as a page of empty duels.
  const requestedDay = Number(searchParams.get('day'))
  const selectedDay =
    schedule.data === undefined
      ? undefined
      : schedule.data.matchdays.some((entry) => entry.day === requestedDay)
        ? requestedDay
        : schedule.data.currentDay

  /*
   * **A matchday only has a ranking once it has started.** The Rangliste
   * therefore offers the played matchdays and the one being played, and
   * nothing further ahead. The narrowed schedule is what the picker is handed,
   * so the steppers and the drawer cannot disagree about what is reachable.
   */
  const rankedDays = useMemo(() => {
    const matchdays = (schedule.data?.matchdays ?? []).filter(
      (entry) => matchdayState(entry) !== 'upcoming',
    )
    return { currentDay: schedule.data?.currentDay ?? 0, matchdays }
  }, [schedule.data])

  /*
   * `?day=` is shared with the duels, which exist for a matchday that has not
   * kicked off. Arriving on the Rangliste with one of those selected falls
   * back to the newest matchday that does have a ranking, rather than
   * rendering a picker whose label is not in its own list.
   */
  const latestRankedDay = rankedDays.matchdays.at(-1)?.day
  const rankingDay = rankedDays.matchdays.some(
    (entry) => entry.day === selectedDay,
  )
    ? selectedDay
    : latestRankedDay

  const selectDay = (day: number) => {
    // `replace` keeps the back button meaning "leave the page" rather than
    // walking back through every matchday that was looked at.
    setSearchParams({ day: String(day) }, { replace: true })
  }

  /*
   * **What the picker offers, and which of it is selected** — the two views do
   * not agree, and everything about the gesture below is derived from this
   * pair rather than from `?day=` directly.
   */
  const offered = view === VIEWS.ranking ? rankedDays : schedule.data
  const pickerDay = view === VIEWS.ranking ? rankingDay : selectedDay

  /*
   * The matchdays either side, which are both the steps the arrows take and
   * the pages the [swipe](../components/ui/SwipePager.tsx) drags in. One
   * source for both, so a gesture and an arrow can never disagree about what
   * is reachable.
   */
  const step = (direction: 'previous' | 'next') =>
    offered === undefined || pickerDay === undefined
      ? undefined
      : neighbourMatchday(offered, pickerDay, direction)
  const previousDay = step('previous')
  const nextDay = step('next')

  /**
   * **Go to a matchday the way a finished swipe does** — the heading's two
   * arrows, and every row of its drawer.
   *
   * The pager slides the content and the `?day=` write happens at once, so the
   * heading names the matchday you asked for while the duels under it are
   * still on their way. The direction is simply which way the number went,
   * which is what lets the drawer jump four matchdays and still slide. The
   * same arrangement [Spieltag](./MatchdayPage.tsx) has.
   */
  const goToDay = (day: number) => {
    if (
      pager.current === null ||
      pickerDay === undefined ||
      day === pickerDay
    ) {
      selectDay(day)
      return
    }
    pager.current.turn(day > pickerDay ? 'next' : 'previous', () => {
      selectDay(day)
    })
  }

  if (schedule.isPending || ranking.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {/* The heading is the picker, and the picker cannot be drawn without a
            schedule — so the placeholder is the shape it will take rather than
            a title that is about to be replaced by something else. */}
        <div className="-mx-3 border-b border-line px-3 pb-3">
          <div className="h-11 w-40 animate-pulse rounded-xl bg-surface-2" />
        </div>
        <SkeletonList rows={6} />
      </div>
    )
  }

  if (schedule.isError) {
    return (
      <ErrorState
        error={schedule.error}
        onRetry={() => {
          void schedule.refetch()
        }}
      />
    )
  }

  if (ranking.isError) {
    return (
      <ErrorState
        error={ranking.error}
        onRetry={() => {
          void ranking.refetch()
        }}
      />
    )
  }

  /*
   * **Two views in a duel league, one everywhere else** — and one view gets no
   * bar at all. `?day=` rides along, so switching views keeps the matchday you
   * were looking at rather than snapping back to the current one.
   */
  const tabs: BottomTab[] = isDuelMode
    ? [
        {
          value: VIEWS.duels,
          label: 'Duelle',
          icon: Swords,
          to: matchcenterPath(leagueId, VIEWS.duels, true, selectedDay),
        },
        {
          value: VIEWS.ranking,
          label: 'Rangliste',
          icon: ListOrdered,
          to: matchcenterPath(leagueId, VIEWS.ranking, true, selectedDay),
        },
      ]
    : []

  /** The matchday the heading names, for the countdown under it. */
  const headedMatchday = schedule.data.matchdays.find(
    (entry) => entry.day === pickerDay,
  )

  const pane = (day: number | undefined, isPeek: boolean) => (
    <MatchcenterPane
      view={view}
      day={day}
      schedule={schedule.data}
      isPeek={isPeek}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      {/* **The picker is the page heading**, on both views and on the one
          `?day=` — everything either view shows is about the one selected
          matchday. The two hand it different matchdays to offer: pairings
          exist for the whole season, a ranking only from kick-off onwards.

          It sits **outside the pager**, so a drag turns the duels and leaves
          the heading where it is — the title sliding off with the content read
          as the whole app moving rather than as one list turning a page. Its
          arrows and its drawer run the same slide through `goToDay`. */}
      {pickerDay === undefined ? (
        // Before the season's first kick-off there is no matchday to pick and
        // no ranking to show. A picker over an empty range would be a heading
        // reading "undefined. Spieltag".
        <h1 className="text-xl font-bold tracking-tight text-ink">Rangliste</h1>
      ) : (
        /* No gap between the two: the countdown is a strip **on** the
           picker, flush under its rule and as wide as it. */
        <div className="flex flex-col">
          <MatchdayPicker
            variant="heading"
            schedule={offered ?? schedule.data}
            selectedDay={pickerDay}
            onSelect={goToDay}
          />
          {/* **A matchday that has not begun counts down to its first
              kick-off**, as on the [matchday page](./MatchdayPage.tsx). Only
              the pairings can name one: the Rangliste does not offer upcoming
              matchdays. The strip removes itself at zero. */}
          {headedMatchday !== undefined &&
            matchdayState(headedMatchday) === 'upcoming' && (
              <MatchdayCountdown start={headedMatchday.start} />
            )}
        </div>
      )}

      {/* **Drag the page sideways to the matchday either side of it** — the
          picker's two arrows, reachable from where a thumb actually is. The
          neighbour comes in under the finger as a real page: its own skeleton
          while it loads, and the matchday itself the moment it is cached. See
          [`SwipePager`](../components/ui/SwipePager.tsx). */}
      <SwipePager
        ref={pager}
        previous={
          previousDay === undefined ? undefined : pane(previousDay.day, true)
        }
        next={nextDay === undefined ? undefined : pane(nextDay.day, true)}
        onCommit={(direction) => {
          const target = direction === 'previous' ? previousDay : nextDay
          if (target !== undefined) selectDay(target.day)
        }}
      >
        {pane(pickerDay, false)}
      </SwipePager>

      {/* Outside the pager: the bar is `fixed`, and a transformed ancestor
          would make it a containing block and drag the bar along with the
          page. It belongs to neither matchday anyway. Duel leagues only — the
          other kind has one view and nothing to switch to. */}
      {tabs.length > 0 && (
        <BottomTabBar
          tabs={tabs}
          active={view}
          ariaLabel="Matchcenter-Ansicht"
        />
      )}
    </div>
  )
}

/**
 * **One matchday of the page** — whichever view is open, and nothing above it
 * — rendered the same whether it is the matchday you are looking at or the
 * one being dragged in from the side.
 *
 * The picker that heads the page is **not** part of this: it belongs to the
 * page, outside the [pager](../components/ui/SwipePager.tsx), so a drag turns
 * the content and leaves the heading standing. What is left here is only what
 * is allowed to move sideways.
 *
 * It owns its own data, so a peek is a real page rather than a mock of one: a
 * skeleton while the ranking loads, the duels themselves the moment they are
 * in cache. Both views read the **same** cache entry — there is no duel
 * endpoint, only `/leagues/{id}/ranking?dayNumber=`, mapped two ways — so a
 * matchday costs one request however it is looked at.
 *
 * `isPeek` is what a page sliding past is not allowed to do: poll for live
 * scores, or fan out one request per manager for the players-on-the-pitch
 * line. Both are for the matchday you have landed on, and the swipe may well
 * carry on past this one.
 */
function MatchcenterPane({
  view,
  day,
  schedule,
  isPeek,
}: {
  view: ViewValue
  /** The matchday this pane is about; `undefined` only before kick-off one. */
  day: number | undefined
  /** The full fixture list, for this matchday's state. */
  schedule: SeasonSchedule
  /** Is this the page being dragged in, rather than the one on screen? */
  isPeek: boolean
}) {
  const { leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()

  const matchday = schedule.matchdays.find((entry) => entry.day === day)
  const state = matchday === undefined ? undefined : matchdayState(matchday)
  const isLive = !isPeek && state === 'live'

  /*
   * **One cache entry, two readings**, each left idle on the view that does not
   * draw it — the way every hook in the app waits: the mapping is not free.
   * Switching views therefore issues no request, and in a league without duels
   * the pairings are never mapped at all.
   */
  const duels = useDuels(view === VIEWS.duels ? leagueId : undefined, day, {
    isLive,
  })
  const standings = useMatchdayStandings(
    view === VIEWS.ranking ? leagueId : undefined,
    day,
    { isLive },
  )

  // The viewer's own duel goes first — it is the one they opened the page for.
  // Everything else keeps the hook's table order.
  const ordered = useMemo(() => {
    const list = duels.data?.duels ?? []
    if (user === null) return list
    const isMine = (duel: Duel) =>
      duel.sides.some((side) => side.id === user.id)
    const mine = list.filter(isMine)
    return mine.length === 0
      ? list
      : [...mine, ...list.filter((duel) => !isMine(duel))]
  }, [duels.data, user])

  /**
   * How many players each manager has **on the pitch**, and how many have
   * **not kicked off**.
   *
   * Asked for every manager on the page at once, and only while the matchday
   * is being played — see
   * [`useMatchdayPlayerCounts`](../api/hooks/useMatchdayPlayerCounts.ts),
   * which is where the cost of that is reasoned about. `ordered` is memoised,
   * so the id list is stable between the once-a-minute polls.
   *
   * **The Rangliste asks for nobody**, and neither does a pane sliding past.
   * The line it would feed is on the duel card, so a fan-out of one request
   * per manager for a view that is not on screen is paying for a row nobody
   * is reading.
   */
  const managerIds = useMemo(
    () =>
      view === VIEWS.duels && !isPeek
        ? ordered.flatMap((duel) => duel.sides.map((side) => side.id))
        : [],
    [ordered, view, isPeek],
  )
  const playerCounts = useMatchdayPlayerCounts(
    leagueId,
    competitionId,
    day,
    managerIds,
    isLive,
  )

  const hasStarted = state === 'live' || state === 'finished'

  return (
    <>
      {day === undefined ? (
        <EmptyState
          icon={<ListOrdered size={22} />}
          title="Noch kein Spieltag gespielt"
          description="Sobald der erste Spieltag angepfiffen ist, steht hier die Wertung."
        />
      ) : view === VIEWS.ranking ? (
        standings.isError ? (
          <ErrorState
            error={standings.error}
            onRetry={() => {
              void standings.refetch()
            }}
          />
        ) : (
          // The tab draws its own loading rows, which are the shape of a
          // ranking rather than of a list of duels.
          <ManagerRankingTab
            standings={standings.data}
            leagueId={leagueId}
            viewerId={user?.id}
            isFinished={state === 'finished'}
            isPending={standings.isPending}
          />
        )
      ) : duels.isError ? (
        <ErrorState
          error={duels.error}
          onRetry={() => {
            void duels.refetch()
          }}
        />
      ) : duels.isPending ? (
        /* What a matchday looks like while it is arriving — which, on a pane
           being dragged in, is most of what anybody sees of it. */
        <SkeletonList rows={6} />
      ) : (
        <>
          {ordered.length === 0 ? (
            <EmptyState
              icon={<Swords size={22} />}
              title="Keine Duelle"
              description="Für diesen Spieltag sind noch keine Paarungen ausgelost."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {ordered.map((duel) => (
                <DuelCard
                  key={duel.id}
                  duel={duel}
                  to={`/leagues/${leagueId}/duels/${duel.id}?day=${String(day)}`}
                  hasStarted={hasStarted}
                  isFinished={state === 'finished'}
                  viewerId={user?.id}
                  playerCounts={playerCounts}
                />
              ))}
            </ul>
          )}

          {duels.data.byes.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="text-xs font-medium tracking-wide text-faint uppercase">
                Ohne Gegner
              </h2>
              <ul className="flex flex-col gap-2">
                {duels.data.byes.map((side) => (
                  <li
                    key={side.id}
                    className="flex items-center gap-2.5 rounded-card border border-line bg-surface px-3 py-3"
                  >
                    <ManagerAvatar manager={side} size={44} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {side.name}
                      </p>
                      <p className="nums truncate text-xs text-muted">
                        {placement(side.duelPlacement ?? side.seasonPlacement)}{' '}
                        Platz
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  )
}
