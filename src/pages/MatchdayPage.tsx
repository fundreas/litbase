import { CalendarDays, ListOrdered, Swords } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { useLiveMatches } from '@/api/hooks/useLiveMatches'
import { useMatchdayMatches, useSeasonSchedule } from '@/api/hooks/useMatchday'
import { usePlayerRanking } from '@/api/hooks/usePlayerRanking'
import {
  matchdayState,
  neighbourMatchday,
  POSITION_LABEL,
  type MatchdayMatch,
  type PositionKey,
  type SeasonSchedule,
} from '@/api/models'
import { MatchCard } from '@/components/matchday/MatchCard'
import { MatchdayCountdown } from '@/components/matchday/MatchdayCountdown'
import { PlayerRankingTab } from '@/components/ranking/PlayerRankingTab'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { Card } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { SwipePager, type SwipePagerHandle } from '@/components/ui/SwipePager'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useAuth } from '@/auth/useAuth'
import { useActiveLeague } from '@/league/useActiveLeague'
import { dayKey, weekdayDate } from '@/lib/format'

/** The page's two views, and the URL segment each one is reached by. */
const VIEWS = { matches: 'matchday', ranking: 'ranking' } as const
type ViewValue = (typeof VIEWS)[keyof typeof VIEWS]

/**
 * `?pos=` → the position the ranking is filtered to, or `undefined` for the
 * unfiltered list. Anything else in the slot — a typo, an old link — falls
 * back to *Alle* rather than erroring, the same rule `?day=` follows.
 */
function toRankingPosition(raw: string | null): PositionKey | undefined {
  return raw !== null && raw in POSITION_LABEL
    ? (raw as PositionKey)
    : undefined
}

/**
 * Every match of one matchday, live while they are being played.
 *
 * The competition's fixtures rather than the league's managers — the one screen
 * in the app that is about football rather than about Kickbase, and the way
 * into [one match in detail](./MatchDetailPage.tsx).
 *
 * The matchday lives in the query string (`?day=`), not in component state, the
 * same as on the [Matchcenter](./MatchcenterPage.tsx) page and for the same reasons: a
 * weekend can be linked to and survives a refresh. An absent or nonsensical
 * `day` falls back to the competition's current matchday rather than erroring,
 * because a hand-edited URL should not be able to produce a broken page.
 *
 * **Grouped by kick-off**, which is how a Bundesliga matchday is actually
 * experienced: a Friday evening, five o'clock on Saturday, the late one, two on
 * Sunday. A flat list of nine sorted by time says the same thing while making
 * the reader work out where the breaks are, and the group heading carries the
 * date so no row has to repeat it.
 *
 * Everything here reads the **season fixture list** — one request, shared with
 * the squad page, the duel picker and the player pages — plus one request per
 * match that has kicked off, for the live score and the minute.
 *
 * ## Two views
 *
 * *Spiele* is the fixtures above. *Rangliste* is the matchday's best players,
 * which answers the other question a matchday raises — not "how did the games
 * go" but "who actually scored". They are siblings rather than one scrolling
 * page because the second is a competition-wide ranking that has nothing to do
 * with the grouping-by-kick-off the first is built around.
 *
 * The view comes from the **path segment**, as on the squad, duel-detail and
 * match-detail pages, so each is linkable and survives a refresh. `?day=` and
 * `?pos=` ride along with it.
 *
 * ## The picker is the page heading
 *
 * Both views are about one selected matchday and nothing else, so a title
 * reading *Spieltag* above a control reading *2. Spieltag* was the same word
 * twice with the useful half in the smaller type. The
 * [picker](../components/MatchdayPicker.tsx) takes the `h1`'s size and weight
 * and a rule under it does the separating, which is what its own doc comment
 * has claimed all along — *the heading of the page is itself the control*.
 *
 * They do not offer the **same** matchdays. The fixtures exist for all 34; a
 * ranking exists from kick-off onwards, so the Rangliste is handed a schedule
 * narrowed to the matchdays that have one, and steps and drawer alike cannot
 * reach past it. The matchday being played comes from Kickbase live, and
 * everything before it from the app's own files — see
 * [`useMatchdayRanking`](../api/hooks/useMatchdayRanking.ts).
 */
export function MatchdayPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  /* The heading sits above the pager rather than inside it, so its arrows and
     its drawer reach the slide through this rather than by being dragged. */
  const pager = useRef<SwipePagerHandle>(null)

  const view: ViewValue = location.pathname.endsWith(`/${VIEWS.ranking}`)
    ? VIEWS.ranking
    : VIEWS.matches

  const schedule = useSeasonSchedule(competitionId)

  // Validated against the real schedule: a matchday that is not in the fixture
  // list would select nothing and render as an empty page.
  const requestedDay = Number(searchParams.get('day'))
  const selectedDay =
    schedule.data === undefined
      ? undefined
      : schedule.data.matchdays.some((entry) => entry.day === requestedDay)
        ? requestedDay
        : schedule.data.currentDay

  /*
   * The position filter lives in the query string beside `?day=`, not in
   * component state, for the reason everything else on this page does: a
   * *Torwarte, 2. Spieltag* is a thing worth linking to, and a refresh should
   * land on the list you were reading. Each position is its own request — see
   * `useCompetitionPlayers` — so it is also the query key.
   */
  const rankingPosition = toRankingPosition(searchParams.get('pos'))

  /*
   * **A matchday only has a ranking once it has started.** The Rangliste
   * therefore offers the played matchdays and the one being played, and
   * nothing further ahead: a picker that stepped to an unplayed matchday would
   * be offering an empty list as if it were a result.
   *
   * The narrowed schedule is what the picker is handed, so the steppers and
   * the drawer cannot disagree with each other about what is reachable.
   */
  const rankedDays = useMemo(() => {
    const matchdays = (schedule.data?.matchdays ?? []).filter(
      (entry) => matchdayState(entry) !== 'upcoming',
    )
    return { currentDay: schedule.data?.currentDay ?? 0, matchdays }
  }, [schedule.data])

  /*
   * `?day=` is shared with the fixtures, which *can* be read for a matchday
   * that has not kicked off. Arriving on the Rangliste with one of those
   * selected falls back to the newest matchday that does have a ranking,
   * rather than rendering a picker whose label is not in its own list.
   */
  const latestRankedDay = rankedDays.matchdays.at(-1)?.day
  const rankingDay = rankedDays.matchdays.some(
    (entry) => entry.day === selectedDay,
  )
    ? selectedDay
    : latestRankedDay

  /**
   * Change one parameter and keep the rest — the day picker must not silently
   * clear the position filter, and the chips must not clear the day.
   *
   * `replace` keeps the back button meaning "leave the page" rather than
   * walking back through every matchday and every chip that was tapped.
   */
  const patchParams = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(searchParams)
    if (value === undefined) next.delete(key)
    else next.set(key, value)
    setSearchParams(next, { replace: true })
  }

  /*
   * **What the picker offers, and which of it is selected** — the two views do
   * not agree, and the matchdays either side come out of that pair. They are
   * both the steps the arrows take and the pages the
   * [swipe](../components/ui/SwipePager.tsx) drags in, from one source, so a
   * gesture and an arrow can never disagree about what is reachable.
   */
  const offered = view === VIEWS.ranking ? rankedDays : schedule.data
  const pickerDay = view === VIEWS.ranking ? rankingDay : selectedDay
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
   * heading names the matchday you asked for while the list under it is still
   * on its way. The direction is simply which way the number went, which is
   * what lets the drawer jump four matchdays and still slide.
   *
   * Without a pager to ask — before the schedule has landed, or when the
   * matchday picked is the one already shown — it is a plain write.
   */
  const goToDay = (day: number) => {
    const commit = () => {
      patchParams('day', String(day))
    }
    if (
      pager.current === null ||
      pickerDay === undefined ||
      day === pickerDay
    ) {
      commit()
      return
    }
    pager.current.turn(day > pickerDay ? 'next' : 'previous', commit)
  }

  if (schedule.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {/* The heading is the picker, and the picker cannot be drawn without a
            schedule — so the placeholder is the shape it will take rather than
            a title that is about to be replaced by something else. */}
        <div className="-mx-3 border-b border-line px-3 pb-3">
          <div className="h-11 w-40 animate-pulse rounded-xl bg-surface-2" />
        </div>
        <SkeletonList rows={9} />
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

  /*
   * `?day=` and `?pos=` ride along, so switching views keeps the matchday you
   * were looking at rather than snapping back to the current one, and keeps
   * the Rangliste's position filter across a trip to the fixtures and back.
   */
  const linkQuery = new URLSearchParams()
  if (selectedDay !== undefined) linkQuery.set('day', String(selectedDay))
  if (rankingPosition !== undefined) linkQuery.set('pos', rankingPosition)
  const base = `/leagues/${leagueId}/${VIEWS.matches}`
  const query = linkQuery.toString()
  const suffix = query === '' ? '' : `?${query}`

  const tabs: BottomTab[] = [
    {
      value: VIEWS.matches,
      label: 'Spiele',
      icon: Swords,
      to: `${base}${suffix}`,
    },
    {
      value: VIEWS.ranking,
      label: 'Rangliste',
      icon: ListOrdered,
      to: `${base}/${VIEWS.ranking}${suffix}`,
    },
  ]

  /** The matchday the heading names, for the countdown under it. */
  const headedMatchday = schedule.data.matchdays.find(
    (entry) => entry.day === pickerDay,
  )

  const pane = (day: number | undefined, isPeek: boolean) => (
    <MatchdayPane
      view={view}
      day={day}
      offered={offered ?? schedule.data}
      schedule={schedule.data}
      position={rankingPosition}
      isPeek={isPeek}
      onSelectDay={goToDay}
      onPositionChange={(next) => {
        patchParams('pos', next)
      }}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      {/* **The picker is the page heading**, on both views and on the one
          `?day=`. Everything either view shows is about one selected matchday,
          so a title reading *Spieltag* above a control reading *2. Spieltag*
          was the same word twice with the useful half in the smaller type. The
          rule under it does the separating a heading's whitespace used to.

          It sits **outside the pager**, so a drag turns the content and
          leaves the heading where it is. The title used to slide off with the
          list, which read as the whole app moving rather than as one page
          turning, and took with it the one thing on screen naming where you
          were headed. Its arrows and its drawer run the same slide the gesture
          does, through `goToDay`.

          The two views hand it **different matchdays to offer**: the fixtures
          exist for all 34, a ranking only from kick-off onwards. */}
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
              kick-off** — on the fixtures only; the Rangliste does not offer
              upcoming matchdays. The strip removes itself at zero; see
              [`MatchdayCountdown`](../components/matchday/MatchdayCountdown.tsx). */}
          {view === VIEWS.matches &&
            headedMatchday !== undefined &&
            matchdayState(headedMatchday) === 'upcoming' && (
              <MatchdayCountdown start={headedMatchday.start} />
            )}
        </div>
      )}

      {/* **Drag the page sideways to the matchday either side of it** — the
          picker's two arrows, reachable from where a thumb actually is. The
          neighbour comes in under the finger as a real page: its own skeleton
          while it loads, and the matchday itself the moment it is cached. See
          [`SwipePager`](../components/ui/SwipePager.tsx), which hands the
          gesture back to anything that already scrolls sideways — the position
          chips below, above all. */}
      <SwipePager
        ref={pager}
        previous={
          previousDay === undefined ? undefined : pane(previousDay.day, true)
        }
        next={nextDay === undefined ? undefined : pane(nextDay.day, true)}
        onCommit={(direction) => {
          const target = direction === 'previous' ? previousDay : nextDay
          if (target !== undefined) patchParams('day', String(target.day))
        }}
      >
        {pane(pickerDay, false)}
      </SwipePager>

      {/* Outside the pager: the bar is `fixed`, and a transformed ancestor
          would make it a containing block and drag the bar along with the
          page. It belongs to neither matchday anyway. */}
      <BottomTabBar tabs={tabs} active={view} ariaLabel="Spieltagsansicht" />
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
 * It owns its own data, so a peek is a real page rather than a mock of one:
 * the fixtures' skeleton while they load, the fixtures themselves the moment
 * they are in cache — and the season fixture list is one request shared with
 * every other page, so a neighbouring matchday's *Spiele* view is usually
 * already there.
 *
 * `isPeek` is what a page sliding past is not allowed to do: poll for live
 * scores. That is for the matchday you have landed on, and the swipe may well
 * carry on past this one.
 */
function MatchdayPane({
  view,
  day,
  offered,
  schedule,
  position,
  isPeek,
  onSelectDay,
  onPositionChange,
}: {
  view: ViewValue
  /** The matchday this pane is about; `undefined` only before kick-off one. */
  day: number | undefined
  /** The matchdays the picker offers, which the Rangliste narrows. */
  offered: SeasonSchedule
  /** The full fixture list, for this matchday's state and the current day. */
  schedule: SeasonSchedule
  position: PositionKey | undefined
  /** Is this the page being dragged in, rather than the one on screen? */
  isPeek: boolean
  onSelectDay: (day: number) => void
  onPositionChange: (position: PositionKey | undefined) => void
}) {
  const { leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()

  const matches = useMatchdayMatches(competitionId, day)

  /** Fresh score and minute per match — nothing for one that has not started. */
  const liveByMatchId = useLiveMatches(isPeek ? undefined : matches.data)

  /*
   * Polling follows the matchday this pane is showing — which on the Rangliste
   * is not always the one `?day=` names, arriving from an unplayed fixture
   * list having fallen back to the newest played one.
   */
  const matchday = schedule.matchdays.find((entry) => entry.day === day)
  const isLive =
    !isPeek && matchday !== undefined && matchdayState(matchday) === 'live'

  /*
   * Kickbase's ranking is the *current* matchday's and can be nothing else —
   * every matchday parameter probed is swallowed. So the matchday being played
   * comes from the API, live, and everything before it from the
   * [pointcast](../api/hooks/usePlayerRanking.ts) ranking files.
   * `usePlayerRanking` is the seam, and the only thing on this page that knows
   * there are two sources at all.
   *
   * Gating on the view matters: the Spiele view is the page's front door and
   * should not pay for a request it never renders. Passing `undefined` leaves
   * both queries idle, the same way every hook in the app waits for its id.
   */
  const rankingId = view === VIEWS.ranking ? competitionId : undefined

  const ranking = usePlayerRanking({
    competitionId: rankingId,
    leagueId,
    scope: 'matchday',
    day,
    currentDay: schedule.currentDay,
    position,
    isLive,
  })
  const teams = useTeamDirectory(rankingId)

  /*
   * One group per **calendar day**, not per kick-off.
   *
   * A Bundesliga Saturday is 15:30 and 18:30 and that is one afternoon to
   * anybody looking at it — three separate headings said the afternoon was
   * three things, and on a normal matchday it turned nine fixtures into five
   * groups of one or two. The day is what a reader plans around; the exact
   * time is on the row, where it belongs to the fixture rather than to the
   * heading.
   *
   * Grouped in the reader's own timezone — see
   * [`dayKey`](../lib/format.ts). The list arrives sorted by kick-off, so
   * insertion order is already the order to render, within a day and between
   * days: no second sort, and the groups cannot disagree with the rows about
   * the sequence.
   */
  const days = useMemo(() => {
    const byDay = new Map<string, MatchdayMatch[]>()
    for (const match of matches.data ?? []) {
      const key = dayKey(match.kickoff)
      const group = byDay.get(key) ?? []
      group.push(match)
      byDay.set(key, group)
    }
    return [...byDay]
  }, [matches.data])

  /** The newest matchday that has a ranking, for the "nothing yet" way out. */
  const latestRankedDay = offered.matchdays.at(-1)?.day

  return (
    <div className="flex flex-col">
      {view === VIEWS.ranking ? (
        day === undefined ? (
          <EmptyState
            icon={<ListOrdered size={22} />}
            title="Noch kein Spieltag gespielt"
            description="Sobald der erste Spieltag angepfiffen ist, steht hier die Wertung."
          />
        ) : ranking.isError ? (
          <ErrorState error={ranking.error} onRetry={ranking.refetch} />
        ) : ranking.isMissing ? (
          /* Not an error and not an empty list: pointcast simply has no
               file for this matchday. It publishes nightly, so the matchday
               that has just finished can be in this state for a few hours —
               and a competition it does not cover never leaves it. Either way
               the sentence says what is missing rather than offering a retry
               that cannot help. */
          <EmptyState
            icon={<ListOrdered size={22} />}
            title="Noch keine Rangliste"
            description={`Für Spieltag ${String(day)} ist noch keine Rangliste veröffentlicht. Kickbase liefert nur Spieltag ${String(schedule.currentDay)}; ältere kommen von litbase-pointcast, das einmal pro Nacht neu rechnet.`}
            action={
              latestRankedDay === undefined ? undefined : (
                <button
                  type="button"
                  className="mt-1 rounded-lg px-3 py-1.5 text-sm font-medium text-accent hover:bg-surface-2"
                  onClick={() => {
                    onSelectDay(latestRankedDay)
                  }}
                >
                  Zu Spieltag {latestRankedDay}
                </button>
              )
            }
          />
        ) : (
          <PlayerRankingTab
            data={ranking.data}
            teams={teams.data}
            leagueId={leagueId}
            viewerId={user?.id}
            isPending={ranking.isPending}
            scope="matchday"
            source={ranking.source}
            position={position}
            onPositionChange={onPositionChange}
          />
        )
      ) : matches.isPending ? (
        // Inside a card, the shape the fixtures will land in.
        <Card className="p-3">
          <SkeletonList rows={9} />
        </Card>
      ) : days.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={22} />}
          title="Keine Spiele"
          description="Für diesen Spieltag hat Kickbase keine Begegnungen."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {days.map(([key, group]) => (
            /* A card per day, fixtures flush inside it — the
                 [list idiom](../../docs/infrastructure.md#the-list-idiom). The
                 heading names the day and sits outside the card, so a day is
                 an independent block that opens and closes rather than a
                 section of one long list. */
            <section key={key} className="flex flex-col gap-2">
              <h2 className="nums px-0.5 text-xs font-medium tracking-wide text-faint uppercase">
                {weekdayDate(group[0]?.kickoff)}
              </h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {group.map((match) => (
                    <MatchCard
                      key={match.matchId}
                      match={match}
                      live={liveByMatchId.get(match.matchId)}
                      to={`/leagues/${leagueId}/matchday/${match.matchId}`}
                    />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
