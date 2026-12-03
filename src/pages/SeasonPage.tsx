import { ListOrdered, Sigma, Table2, Trophy } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'

import {
  useCompetitionTable,
  useTeamDirectory,
} from '@/api/hooks/useCompetition'
import {
  useSeasonForm,
  useSeasonRecords,
  useSeasonSchedule,
  useUpcomingMatchday,
} from '@/api/hooks/useMatchday'
import {
  usePlayerRanking,
  useRankingsIndex,
} from '@/api/hooks/usePlayerRanking'
import {
  clubStandings,
  neighbourMatchday,
  POSITION_LABEL,
  type ClubStanding,
  type PositionKey,
  type StandingsMode,
  type TeamFixture,
  type TeamSeasonFixture,
} from '@/api/models'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { PageHeading } from '@/components/PageHeading'
import {
  PlayerRankingTab,
  type OwnershipFilter,
} from '@/components/ranking/PlayerRankingTab'
import { FixtureBadge } from '@/components/squad/FixtureBadge'
import { ClubFormStrip } from '@/components/team/ClubFormStrip'
import { Avatar } from '@/components/ui/Avatar'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { Card } from '@/components/ui/Card'
import { PairToggle } from '@/components/ui/PairToggle'
import { PlacementChange } from '@/components/ui/PlacementChange'
import { SkeletonList } from '@/components/ui/Skeleton'
import { SwipePager, type SwipePagerHandle } from '@/components/ui/SwipePager'
import { ErrorState } from '@/components/ui/States'
import { useAuth } from '@/auth/useAuth'
import { useActiveLeague } from '@/league/useActiveLeague'
import { cn } from '@/lib/cn'
import { points as formatPoints } from '@/lib/format'

/** The page's two views, and the URL segment each one is reached by. */
const VIEWS = { table: 'teams', ranking: 'ranking' } as const
type ViewValue = (typeof VIEWS)[keyof typeof VIEWS]

/**
 * `?pos=` → the position the ranking is filtered to. The same parameter, the
 * same spelling and the same fallback as on the
 * [matchday page](./MatchdayPage.tsx): the two rankings are the same list of
 * the same kind of thing, and a reader who learns one URL should not find the
 * other spelled differently.
 */
function toRankingPosition(raw: string | null): PositionKey | undefined {
  return raw !== null && raw in POSITION_LABEL
    ? (raw as PositionKey)
    : undefined
}

/**
 * `?owner=` → the ownership cut on the ranking, *vergeben* or *frei*.
 *
 * Anything else — absent, misspelled, hand-edited — is the unfiltered list,
 * which is also why `all` is never written: the default needs no parameter,
 * and a link that carries one saying "no filter" is a link that looks filtered.
 */
function toOwnershipFilter(raw: string | null): OwnershipFilter {
  return raw === 'owned' || raw === 'free' ? raw : 'all'
}

/**
 * **The season so far** — the eighteen clubs, and the players who have scored
 * the most across all of it.
 *
 * Two answers to "how is the season going", which is why they are one page:
 * *Tabelle* is the clubs, *Rangliste* is the players. Neither is about a single
 * matchday, which is the whole distinction from
 * [Spieltag](./MatchdayPage.tsx) — that page is one weekend, this one is
 * everything up to now.
 *
 * > It was called **Teams** and was the table alone. The season ranking briefly
 * > lived on the matchday page as a *Saison* toggle, which was the wrong home:
 * > a screen built around one selected matchday should not also answer a
 * > question that has nothing to do with which matchday you picked. Here it has
 * > a sibling that shares its scope.
 *
 * ## Scope: competition, not league
 *
 * The one page whose data is **not** league-scoped. It reads `competitionId`
 * off `useActiveLeague()`, so the cache keys sit outside the
 * `['league', leagueId]` namespace and switching leagues does not drop them —
 * two leagues in the same competition share one table and one ranking, which is
 * correct.
 *
 * The **owner badges** on the ranking are the exception, and are league-scoped
 * as they must be: who owns Kimmich is a fact about your league, not about the
 * Bundesliga.
 *
 * ## The view is a path segment
 *
 * `/teams` and `/teams/ranking`, as on the squad, duel-detail and matchday
 * pages, so each is linkable and survives a refresh. The path stayed `/teams`
 * when the page was renamed because the **club page lives under it** —
 * `/teams/:teamId`, reached by tapping a row — and moving the parent would have
 * meant either orphaning the child or rewriting every crest link in the app for
 * a word in the drawer.
 */
export function SeasonPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  /* The Rangliste's heading sits above the pager rather than inside it, so
     its arrows and its drawer reach the slide through this. */
  const pager = useRef<SwipePagerHandle>(null)

  const view: ViewValue = location.pathname.endsWith(`/${VIEWS.ranking}`)
    ? VIEWS.ranking
    : VIEWS.table

  const [mode, setMode] = useState<StandingsMode>('league')

  const table = useCompetitionTable(competitionId)
  // Deliberately not gating the page: the table alone is a complete league
  // table bar one column, and blocking eighteen rows on a second query to
  // print `5:1` instead of `–:–` is the wrong trade. Its error is ignored for
  // the same reason — see `goalsFor` on `ClubStanding`.
  const records = useSeasonRecords(competitionId)
  /* Two more readings of that very same cache entry, for the second line of
     every row: what each club has just done, and who it plays next. Neither
     costs a request, and neither gates the page — a table whose form strips
     and fixture badges land a beat after the placements is a table, not a
     half-drawn one. */
  const form = useSeasonForm(competitionId)
  const upcoming = useUpcomingMatchday(competitionId)

  const standings = useMemo(
    () => clubStandings(table.data, records.data, mode),
    [table.data, records.data, mode],
  )

  /*
   * The ranking is requested only on the view that shows it — the Tabelle is
   * the page's front door and should not pay for a list it never renders.
   * Passing `undefined` leaves the hook idle, the same way every hook in the
   * app waits for its id.
   *
   * `isLive` is not passed: a season total does move while a matchday runs, but
   * this is not the screen anyone watches it move on. Polling here would be a
   * request every ten seconds for a number nobody is staring at — and it is
   * the same reasoning that lets this list come from
   * [pointcast](../api/hooks/usePlayerRanking.ts) rather than Kickbase. That
   * file is rebuilt once a night, so during a matchday it is behind; what it
   * buys is a hundred rows with real placements instead of twenty-five, which
   * on the season's own page is the better trade. The picker above the list
   * names the matchday it runs through, so "behind" is visible rather than
   * silent.
   */
  const rankingPosition = toRankingPosition(searchParams.get('pos'))
  const rankingOwnership = toOwnershipFilter(searchParams.get('owner'))
  const rankingId = view === VIEWS.ranking ? competitionId : undefined

  /*
   * **The season is cumulative, so the matchday is a stopping point.**
   * `rankings/season/{n}.json` holds the totals through matchday `n`, which
   * is what lets this page answer *who was top after the second matchday* —
   * and the fixture list cannot say which of those files exist, because the
   * run that writes them is nightly. So the index says, and the picker offers
   * exactly what it lists.
   *
   * No index — a competition pointcast does not cover, or a season before its
   * first kickoff — means no picker and no `day`, and the hook falls back to
   * `current`. One condition, so the control cannot appear without something
   * behind it.
   */
  const rankedDays = useRankingsIndex(rankingId)
  const schedule = useSeasonSchedule(rankingId)

  /*
   * **Only an explicit `?day=` becomes a request for a numbered file.**
   * Without one the hook asks for `current.json` and this stays `undefined`,
   * which matters on a cold load: resolving the default to `latestMatchday`
   * as soon as the index lands would fetch `current.json` first and then
   * `season/4.json` for the identical list.
   *
   * Validated against the index rather than the fixture list, so a
   * hand-edited `?day=99` falls back to the default instead of rendering
   * "not published yet" for a matchday nobody could have reached.
   */
  const requestedDay = Number(searchParams.get('day'))
  const rankingDay = rankedDays.data?.days.includes(requestedDay)
    ? requestedDay
    : undefined

  /*
   * What the picker shows as chosen. The default is the newest matchday with
   * a file, which is exactly what `current.json` resolved to — the same run
   * writes both, so the control cannot name a matchday the list is not of.
   */
  const pickerDay = rankingDay ?? rankedDays.data?.latestMatchday

  /*
   * The schedule narrowed to the matchdays that have a file, which is what
   * the picker steps through. It keeps the schedule's dates — the picker's
   * caption is a span of real kick-offs, and the index carries none.
   */
  const pickerSchedule = useMemo(() => {
    if (rankedDays.data === null || rankedDays.data === undefined) {
      return undefined
    }
    if (schedule.data === undefined) return undefined

    const days = new Set(rankedDays.data.days)
    const matchdays = schedule.data.matchdays.filter((entry) =>
      days.has(entry.day),
    )
    return matchdays.length === 0
      ? undefined
      : { currentDay: schedule.data.currentDay, matchdays }
  }, [rankedDays.data, schedule.data])

  /*
   * The matchdays either side of the one on screen — the steps the picker's
   * arrows take and the panes the swipe drags in, from the one narrowed
   * schedule, so a gesture and an arrow can never disagree about what is
   * reachable.
   */
  const step = (direction: 'previous' | 'next') =>
    pickerSchedule === undefined || pickerDay === undefined
      ? undefined
      : neighbourMatchday(pickerSchedule, pickerDay, direction)
  const previousDay = step('previous')
  const nextDay = step('next')

  /*
   * One writer for both of the ranking's query parameters, so neither can
   * drop the other on the way through. `replace` keeps the back button
   * meaning "leave the page" rather than walking back through every chip and
   * every matchday that was tapped.
   */
  const patchParams = (
    key: 'pos' | 'day' | 'owner',
    value: string | undefined,
  ) => {
    const params = new URLSearchParams(searchParams)
    if (value === undefined) params.delete(key)
    else params.set(key, value)
    setSearchParams(params, { replace: true })
  }

  /**
   * **Go to a matchday the way a finished swipe does** — the heading's two
   * arrows, and every row of its drawer.
   *
   * The pager slides the list and the `?day=` write happens at once, so the
   * heading names the matchday you asked for while the totals under it are
   * still on their way. The direction is simply which way the number went,
   * which is what lets the drawer jump four matchdays and still slide.
   *
   * The newest matchday is written out like any other. It is the same list
   * either way, and a URL that names the matchday it is showing can be shared
   * — where dropping the parameter would quietly re-point at *now* the next
   * time it is opened.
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

  const base = `/leagues/${leagueId}/${VIEWS.table}`
  // `?pos=` and `?day=` ride along, so a trip to the table and back comes
  // home to the list you were reading rather than to the default one.
  const rankingParams = new URLSearchParams()
  if (rankingPosition !== undefined) rankingParams.set('pos', rankingPosition)
  const selectedDayParam = searchParams.get('day')
  if (selectedDayParam !== null) rankingParams.set('day', selectedDayParam)
  if (rankingOwnership !== 'all') rankingParams.set('owner', rankingOwnership)
  const suffix = rankingParams.size === 0 ? '' : `?${rankingParams.toString()}`
  const tabs: BottomTab[] = [
    { value: VIEWS.table, label: 'Tabelle', icon: Table2, to: base },
    {
      value: VIEWS.ranking,
      label: 'Rangliste',
      icon: ListOrdered,
      to: `${base}/${VIEWS.ranking}${suffix}`,
    },
  ]

  /**
   * One matchday of the ranking — the list alone, the picker that heads it
   * being the page's rather than the pane's — rendered the same whether it is
   * the pane you are looking at or one being dragged in from the side. It owns
   * its own query, so a peek is a real page rather than a mock of one.
   *
   * `queryDay` is what the list is fetched for, and `undefined` is not "no
   * matchday" but `current.json`: on a cold load that is the right request,
   * where resolving the default to the index's newest matchday would fetch
   * `current.json` and then `season/{n}.json` for the identical list.
   */
  const rankingPane = (queryDay: number | undefined) => (
    <RankingPane
      competitionId={rankingId}
      queryDay={queryDay}
      leagueId={leagueId}
      viewerId={user?.id}
      position={rankingPosition}
      ownership={rankingOwnership}
      onPositionChange={(next) => {
        patchParams('pos', next)
      }}
      /* The cut lives in the URL beside `?pos=` and `?day=`, for the same
         reasons: it survives a refresh, it comes back when you go to the
         Tabelle and return, and a shortlist of the free players can be sent to
         somebody as a link. */
      onOwnershipChange={(next) => {
        patchParams('owner', next === 'all' ? undefined : next)
      }}
    />
  )

  /*
   * The table's own states gate the **table view only**. The ranking reads the
   * same query for its club names, but degrades to a name-less second line if
   * it fails — so letting a table error take the ranking down with it would
   * cost a whole working list to avoid one missing word per row.
   */
  if (view === VIEWS.table && table.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title="Saison" />
        <SkeletonList rows={10} />
        <BottomTabBar tabs={tabs} active={view} ariaLabel="Saisonansicht" />
      </div>
    )
  }

  if (view === VIEWS.table && table.isError) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title="Saison" />
        <ErrorState
          error={table.error}
          onRetry={() => {
            void table.refetch()
          }}
        />
        <BottomTabBar tabs={tabs} active={view} ariaLabel="Saisonansicht" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The ranking's heading is the picker itself, so the page's own title
          belongs to the table alone. Both stay put: the heading is outside the
          pager and only the list below it slides. */}
      {view === VIEWS.table ? (
        <PageHeading
          title="Saison"
          subtitle={
            mode === 'league'
              ? `${String(standings.length)} Klubs · Ligatabelle`
              : `${String(standings.length)} Klubs · nach Kickbase-Punkten`
          }
          action={
            <PairToggle
              value={mode}
              onChange={setMode}
              options={MODE_OPTIONS}
            />
          }
        />
      ) : pickerSchedule === undefined || pickerDay === undefined ? (
        /* **Absent until there is something to pick from** — a competition
           pointcast does not publish for, or a season before its first file.
           A control with one option and no dates would be furniture. */
        <h1 className="text-xl font-bold tracking-tight text-ink">Rangliste</h1>
      ) : (
        /* **The picker is this view's heading**, the same arrangement
           [Spieltag](./MatchdayPage.tsx) has and for the reason that page
           gives: a title reading *Saison* above a control reading *bis 4.
           Spieltag* is the smaller type carrying the useful half.

           It keeps `through`: this list is a cumulative total, so the
           selection means *up to and including*, and the label says *bis* so
           the control is not naming the wrong thing. */
        <MatchdayPicker
          variant="heading"
          schedule={pickerSchedule}
          selectedDay={pickerDay}
          through
          onSelect={goToDay}
        />
      )}

      {view === VIEWS.ranking ? (
        /* **Drag the list sideways to the matchday either side of it** — the
           picker's two arrows, reachable from where a thumb actually is, and
           the same gesture [Spieltag](./MatchdayPage.tsx) has. The neighbour
           comes in under the finger as a real pane: its own skeleton while it
           loads, the totals themselves the moment they are cached. See
           [`SwipePager`](../components/ui/SwipePager.tsx), which hands the
           gesture back to anything that already scrolls sideways — the
           position chips below, above all. */
        <SwipePager
          ref={pager}
          previous={
            previousDay === undefined ? undefined : rankingPane(previousDay.day)
          }
          next={nextDay === undefined ? undefined : rankingPane(nextDay.day)}
          onCommit={(direction) => {
            const target = direction === 'previous' ? previousDay : nextDay
            if (target !== undefined) patchParams('day', String(target.day))
          }}
        >
          {/* The centre pane keeps `rankingDay` — `undefined` until a `?day=`
              is written — so a cold load still asks for `current.json` rather
              than for the numbered file holding the identical list. */}
          {rankingPane(rankingDay)}
        </SwipePager>
      ) : (
        <div className="flex flex-col gap-1">
          <ColumnHeader mode={mode} />

          {/* One card, rows flush inside it — the shape every list in the app
              has now, and the one a table wanted from the start: eighteen
              clubs are a single ranked sequence, and 4px of page between two
              placements said they were eighteen separate things. The column
              header stays outside it, over the columns it names.

              The rows carry **no left edge of their own**, unlike the ranked
              lists of managers: nothing in a league table is ever marked as
              yours, so there is no 2px rail to reserve — and reserving one
              would push every row out of line with the header above. */}
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {standings.map((club) => (
                <li key={club.teamId}>
                  <ClubRow
                    club={club}
                    mode={mode}
                    leagueId={leagueId}
                    form={form.data?.get(club.teamId) ?? []}
                    nextFixture={upcoming?.fixtureByTeamId.get(club.teamId)}
                    nextDay={upcoming?.day}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <BottomTabBar tabs={tabs} active={view} ariaLabel="Saisonansicht" />
    </div>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * **One matchday of the Rangliste** — the list alone.
 *
 * Its own component, and its own queries, because it is rendered three times
 * over: the pane on screen, and the two the [swipe](../components/ui/SwipePager.tsx)
 * can drag in. A peek that merely drew a skeleton would be a promise the
 * gesture then has to keep; one that runs the real query shows the totals the
 * moment they are cached, and has the request in flight by the time the
 * gesture lands otherwise.
 *
 * The picker that heads the view is **not** part of this. It used to be, and
 * a drag then carried the heading off the screen with the list — which read
 * as the whole app sliding rather than as one list turning a page. It belongs
 * to the page now, outside the pager, and what is left here is only what is
 * allowed to move sideways.
 */
function RankingPane({
  competitionId,
  queryDay,
  leagueId,
  viewerId,
  position,
  ownership,
  onPositionChange,
  onOwnershipChange,
}: {
  competitionId: string | undefined
  /** The matchday the totals are counted through, or `undefined` for *now*. */
  queryDay: number | undefined
  leagueId: string
  viewerId: string | undefined
  position: PositionKey | undefined
  ownership: OwnershipFilter
  onPositionChange: (position: PositionKey | undefined) => void
  onOwnershipChange: (ownership: OwnershipFilter) => void
}) {
  const ranking = usePlayerRanking({
    competitionId,
    leagueId,
    scope: 'season',
    day: queryDay,
    position,
  })
  // Club names for the ranking's second line. The same cache entry the table
  // on the other view reads, so it costs nothing on a page that has it.
  const teams = useTeamDirectory(competitionId)

  return (
    <>
      {ranking.isError ? (
        <ErrorState
          error={ranking.error}
          onRetry={() => {
            void ranking.refetch()
          }}
        />
      ) : (
        <PlayerRankingTab
          data={ranking.data}
          teams={teams.data}
          leagueId={leagueId}
          viewerId={viewerId}
          isPending={ranking.isPending}
          scope="season"
          source={ranking.source}
          position={position}
          onPositionChange={onPositionChange}
          ownership={ownership}
          onOwnershipChange={onOwnershipChange}
        />
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * The next opponent's crest on a table row, in px.
 *
 * Small for a [fixture badge](../components/squad/FixtureBadge.tsx) — the
 * squad's strip draws 24 and its panel 38 — because here it rides on a 10px
 * line under a club name rather than in a column of its own. Its home/away
 * chip clamps at 10px, which is most of what sets the floor.
 */
const NEXT_FIXTURE_CREST = 20

const MODE_OPTIONS = [
  // A trophy for the competition anyone means by "the table", a summation sign
  // for the points total — the same glyph the Rangliste already uses for
  // Kickbase points, so the notation is learned once for the whole app.
  { value: 'league', icon: Trophy, label: 'Ligatabelle' },
  { value: 'kickbase', icon: Sigma, label: 'Kickbase-Punkte' },
] as const satisfies readonly [
  { value: StandingsMode; icon: typeof Trophy; label: string },
  { value: StandingsMode; icon: typeof Trophy; label: string },
]

/**
 * The grid every row and the header share, so the columns cannot drift apart.
 *
 * One declaration per mode rather than a shared prefix plus extras: the whole
 * point is that the header and the rows are laid out by the *same* string, and
 * a template assembled from fragments is one edit away from being two
 * templates again.
 *
 * `minmax(0,1fr)` on the name column — not `1fr` — is what actually lets it
 * truncate. A bare `1fr` floors at the content's min-width, so a long club name
 * pushes the numbers off a narrow phone instead of ellipsing.
 */
const GRID: Record<StandingsMode, string> = {
  league:
    'grid grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_1.5rem_2.75rem_2rem] items-center gap-x-2',
  kickbase:
    'grid grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_1.5rem_3.25rem] items-center gap-x-2',
}

/**
 * What the numbers mean, once, above the list.
 *
 * Three unlabelled numeric columns on a phone are a puzzle, and repeating the
 * label in every row is the other, noisier way to solve it. Abbreviated the way
 * a printed table does it — `Sp`, `Tore`, `Pkt` — with the long form on
 * `title`, since the short forms are conventional in German football but not
 * universal.
 */
function ColumnHeader({ mode }: { mode: StandingsMode }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        GRID[mode],
        'px-3 pb-0.5 text-[0.625rem] font-medium tracking-wide text-faint uppercase',
      )}
    >
      <span className="text-center">#</span>
      <span />
      <span>Klub</span>
      <span className="text-right" title="Spiele">
        Sp
      </span>
      {mode === 'league' ? (
        <>
          <span className="text-right" title="Tore : Gegentore">
            Tore
          </span>
          <span className="text-right" title="Punkte">
            Pkt
          </span>
        </>
      ) : (
        <span className="text-right" title="Kickbase-Punkte">
          Punkte
        </span>
      )}
    </div>
  )
}

/**
 * One club — the whole row is the link to its page.
 *
 * A link around the row rather than around the name: the row is what a reader
 * aims at, and on a phone a tap target the width of a club name is a target
 * you miss. It also means the crest, the rank and the numbers all lead
 * somewhere, which is what tapping a table row is expected to do.
 */
function ClubRow({
  club,
  mode,
  leagueId,
  form,
  nextFixture,
  nextDay,
}: {
  club: ClubStanding
  mode: StandingsMode
  leagueId: string
  /** The last five results, newest first — see `useSeasonForm`. */
  form: TeamSeasonFixture[]
  /**
   * The club's fixture on the **next** matchday, or `undefined` on a bye and
   * past the last matchday of the season.
   */
  nextFixture: TeamFixture | undefined
  /** Which matchday that is, for the badge's label. */
  nextDay: number | undefined
}) {
  return (
    <Link
      to={`/leagues/${leagueId}/teams/${club.teamId}`}
      className={cn(
        GRID[mode],
        // No card of its own: flush in one, divided by hairlines.
        'bg-surface px-3 py-2 transition-colors hover:bg-surface-2',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none focus-visible:ring-inset',
      )}
    >
      {/* Rank, and how far it moved. In Kickbase mode there is no movement to
          draw — `pcpl` is a previous *league* placement — so the mark is simply
          absent rather than borrowed from the other table. */}
      <span className="text-center">
        <span className="nums block text-sm font-bold text-faint">
          {club.rank}
        </span>
        {club.movement !== undefined && (
          <PlacementChange value={club.movement} size={10} />
        )}
      </span>

      <Avatar
        src={club.teamImage}
        name={club.teamName}
        size={26}
        square
        className="bg-transparent"
      />

      {/* **Name over its own second line**, which is where both of the row's
          new facts went. Neither would fit as a column: the table already
          spends two thirds of a phone's width on six fixed ones, and the name
          cell is the only `1fr` there is — taking 60px out of it left
          *Mönchengladbach* as four letters and an ellipsis.

          The line reads *what they have just done, and who is next*: the form
          strip, then the crest of the coming fixture. Past and future of the
          same club, which is what a table position cannot say either way. */}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">
          {club.teamName}
        </span>
        {(form.length > 0 || nextFixture !== undefined) && (
          <span className="mt-0.5 flex items-center gap-1.5">
            <ClubFormStrip form={form} />
            {nextFixture !== undefined && (
              <>
                {/* Only as a separator between the two, and only when both
                    are there — a lone dot in front of a crest would be a mark
                    standing for nothing. */}
                {form.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="text-[0.625rem] text-faint"
                  >
                    ·
                  </span>
                )}
                <FixtureBadge
                  fixture={nextFixture}
                  size={NEXT_FIXTURE_CREST}
                  day={nextDay}
                />
              </>
            )}
          </span>
        )}
      </span>

      <span className="nums text-right text-xs text-muted">
        {club.matchesPlayed}
      </span>

      {mode === 'league' ? (
        <>
          {/* The split, not the difference — which is the column the API's own
              table cannot serve, and the reason this page reads the fixture
              list at all. `–:–` while that query is in flight; never `0:0`,
              which would be a scoreline rather than an absence. */}
          <span
            className="nums text-right text-xs text-muted"
            title={`Tordifferenz ${club.goalDifference > 0 ? '+' : ''}${String(club.goalDifference)}`}
          >
            {club.goalsFor ?? '–'}:{club.goalsAgainst ?? '–'}
          </span>
          <span className="nums text-right text-sm font-bold text-ink">
            {club.points}
          </span>
        </>
      ) : (
        <span className="nums text-right text-sm font-bold text-ink">
          {formatPoints(club.kickbasePoints)}
        </span>
      )}
    </Link>
  )
}
