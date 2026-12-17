import { Activity, ListOrdered, Shirt, Trophy } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { useExpectedLineups } from '@/api/hooks/useExpectedLineup'
import { useMatchDetails } from '@/api/hooks/useMatchDetails'
import {
  useMatchdayFixtures,
  useMatchdayMatches,
  useSeasonMatch,
} from '@/api/hooks/useMatchday'
import { useMatchLineup } from '@/api/hooks/useMatchLineup'
import { usePlayerPortraits } from '@/api/hooks/usePlayerPortraits'
import {
  fixtureState,
  type ExpectedLineup,
  type FixtureState,
  type MatchDetail,
  type MatchdayMatch,
  type MatchLineup,
  type MatchPlayerOwner,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { ExpectedMatchLineup } from '@/components/lineup/ExpectedMatchLineup'
import { MatchLineupTab } from '@/components/matchday/MatchLineupTab'
import { MatchLiveTab } from '@/components/matchday/MatchLiveTab'
import { MatchRankingTab } from '@/components/matchday/MatchRankingTab'
import { MatchScoreHeader } from '@/components/matchday/MatchScoreHeader'
import { MatchSwitchBar } from '@/components/matchday/MatchSwitchBar'
import { MatchTimelineTab } from '@/components/matchday/MatchTimelineTab'
import { Avatar } from '@/components/ui/Avatar'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { cn } from '@/lib/cn'
import { kickoff as kickoffLabel, minute as minuteLabel } from '@/lib/format'

/** View value ⇄ route segment, following the squad page's convention. */
const VIEWS = {
  events: 'events',
  lineup: 'lineup',
  ranking: 'ranking',
  live: 'live',
} as const
type ViewValue = (typeof VIEWS)[keyof typeof VIEWS]

/**
 * One match, in detail:
 *
 *   /leagues/:leagueId/matchday/:matchId           → Events (the timeline)
 *   /leagues/:leagueId/matchday/:matchId/lineup    → Aufstellung
 *   /leagues/:leagueId/matchday/:matchId/ranking   → Ranking
 *   /leagues/:leagueId/matchday/:matchId/live      → Live, once kicked off
 *
 * Four routes, one component — the active view is read out of the segment, so
 * each is linkable and survives a refresh, exactly as on the squad and player
 * pages. The scoreline above them belongs to none of them and does not move
 * when the tab changes.
 *
 * The three answer three different questions about the same match: *what
 * happened*, *how were the two teams set up*, and *who actually scored the
 * points*. The last is the [duel detail](../../docs/pages/duel-detail.md) page's
 * combined ranking applied to a fixture instead of a pairing.
 *
 * **The URL carries a match id and nothing else.** The matchday is looked up
 * from the season's fixture list ([`useSeasonMatch`](../api/hooks/useMatchday.ts)),
 * which is already cached, and everything matchday-scoped on the page hangs off
 * that answer: the fixtures the points hook needs, and the matchday its `ph`
 * lookup is for. A link to a match therefore needs no `?day=` and cannot carry
 * a wrong one.
 *
 * **Opening a match from the [list](./MatchdayPage.tsx) costs no request.** The
 * list already fetched every started match's detail for its scores, and this
 * page reads the same cache entry through a fuller mapping — see
 * [`useMatchDetails`](../api/hooks/useMatchDetails.ts). What the lineup tab
 * adds is the per-player fan-out, and only when that tab is on screen.
 */
export function MatchDetailPage() {
  const { leagueId, competitionId } = useActiveLeague()
  const { matchId } = useParams()
  const { user } = useAuth()
  const location = useLocation()

  const match = useSeasonMatch(competitionId, matchId)
  const detail = useMatchDetails(match.data)

  /* The matchday around this fixture, for the
     [switch bar](../components/matchday/MatchSwitchBar.tsx) at the top. The
     fifth `select` on the season payload this page already holds, so it costs
     nothing — and it is `undefined`-safe while the fixture is still being
     resolved, which is what lets it sit above the early returns below. */
  const siblings = useMatchdayMatches(competitionId, match.data?.day)

  const view: ViewValue = location.pathname.endsWith(`/${VIEWS.lineup}`)
    ? VIEWS.lineup
    : location.pathname.endsWith(`/${VIEWS.ranking}`)
      ? VIEWS.ranking
      : location.pathname.endsWith(`/${VIEWS.live}`)
        ? VIEWS.live
        : VIEWS.events

  /* Kicked off, or over — the Live tab has something to tell from then on. */
  const hasKickedOff =
    match.data !== undefined && fixtureState(match.data) !== 'upcoming'

  const base = `/leagues/${leagueId}/matchday`
  const matchBase = `${base}/${matchId ?? ''}`
  const tabs: BottomTab[] = [
    {
      value: VIEWS.events,
      label: 'Events',
      icon: ListOrdered,
      to: matchBase,
    },
    {
      value: VIEWS.lineup,
      label: 'Aufstellung',
      icon: Shirt,
      to: `${matchBase}/${VIEWS.lineup}`,
    },
    {
      value: VIEWS.ranking,
      label: 'Ranking',
      icon: Trophy,
      to: `${matchBase}/${VIEWS.ranking}`,
    },
    /* **Live** — the duel's live log over the two clubs: every Kickbase
       action, newest first, with both clubs' points after it. From kick-off
       on and for good after; see
       [`MatchLiveTab`](../components/matchday/MatchLiveTab.tsx). */
    ...(hasKickedOff || view === VIEWS.live
      ? [
          {
            value: VIEWS.live,
            label: 'Live',
            icon: Activity,
            to: `${matchBase}/${VIEWS.live}`,
          },
        ]
      : []),
  ]

  if (match.isPending) {
    return <SkeletonList rows={8} />
  }

  if (match.isError) {
    return (
      <ErrorState
        error={match.error}
        onRetry={() => {
          void match.refetch()
        }}
      />
    )
  }

  // The id is not in the season's fixture list: a hand-edited URL, or a link
  // from a season the account no longer plays. A 404 for this page rather than
  // an error, and the way back is the fixture list.
  if (match.data === undefined) {
    return (
      <EmptyState
        title="Spiel nicht gefunden"
        description="Zu dieser Begegnung hat Kickbase im Spielplan keinen Eintrag."
        action={
          <Link
            to={base}
            className="text-sm font-medium text-accent hover:underline"
          >
            Zurück zum Spieltag
          </Link>
        }
      />
    )
  }

  const state = fixtureState(match.data)

  return (
    /* `min-h-0` on every level of the chain so the lineup's pitch can claim the
       height the page has left — and so the bottom bar stays *at the bottom*
       on the timeline too, where the content is short. */
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* **The rest of the matchday, one tap away.** The tab rides along: a
          reader comparing two lineups should not be dropped back on the
          events of the next match. A matchday of one — a rescheduled fixture
          on its own — has nothing to switch to and gets no bar. */}
      {siblings.data !== undefined && siblings.data.length > 1 && (
        <MatchSwitchBar
          matches={siblings.data}
          activeMatchId={match.data.matchId}
          detail={detail.data}
          to={(id) => `${base}/${id}${view === VIEWS.events ? '' : `/${view}`}`}
        />
      )}

      {/* No separate live query: `useMatchDetails` reads the very same cache
          entry `useLiveMatches` fills, with the same polling, so `detail` *is*
          the live source here — score, minute and events from one request. */}
      <MatchScoreHeader
        match={match.data}
        detail={detail.data}
        leagueId={leagueId}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        {detail.isPending ? (
          <SkeletonList rows={8} />
        ) : detail.isError ? (
          <ErrorState
            error={detail.error}
            onRetry={() => {
              void detail.refetch()
            }}
          />
        ) : view === VIEWS.live ? (
          /* Keyed by the match: the "seit du weg warst" marker is read on
             mount, and the page does not remount between matches. */
          <MatchLiveTab
            key={match.data.matchId}
            detail={detail.data}
            state={state}
            kickoff={match.data.kickoff}
            matchId={match.data.matchId}
            leagueId={leagueId}
            competitionId={competitionId}
            day={match.data.day}
          />
        ) : view === VIEWS.events ? (
          <MatchTimelineTab
            detail={detail.data}
            state={state}
            kickoff={match.data.kickoff}
          />
        ) : (
          <SquadsView
            view={view}
            matchId={match.data.matchId}
            leagueId={leagueId}
            competitionId={competitionId}
            day={match.data.day}
            detail={detail.data}
            state={state}
            viewerId={user?.id}
            summary={
              <MatchSummary
                match={match.data}
                detail={detail.data}
                state={state}
              />
            }
          />
        )}
      </div>

      <BottomTabBar tabs={tabs} active={view} ariaLabel="Spielansicht" />
    </div>
  )
}

/**
 * The two views that need the **team sheets with points and owners**, and the
 * fan-out behind them.
 *
 * Split out from the page for one reason: the fan-out is ~36 per-player
 * requests plus one per manager, and mounting it in the page would have the
 * Events tab pay for data nobody is looking at. The same split the squad page
 * uses to keep its live view's requests off the Kader.
 *
 * Both tabs sit **inside** it, so flicking between the pitch and the ranking
 * costs nothing — they are two readings of one set of queries, exactly as the
 * duel page's two views are.
 */
function SquadsView({
  view,
  matchId,
  leagueId,
  competitionId,
  day,
  detail,
  state,
  viewerId,
  summary,
}: {
  view: ViewValue
  /** The fixture on screen — what the lineup tab's own memory is keyed to. */
  matchId: string
  leagueId: string
  competitionId: string
  day: number
  detail: MatchDetail
  /** From the fixture, not from `detail` — see {@link useMatchLineup}. */
  state: FixtureState
  viewerId?: string
  /** The bar of the pitch's full-screen view — see {@link MatchSummary}. */
  summary?: ReactNode
}) {
  // The matchday's fixtures, which is how the points hook decides whether a
  // player's match can have produced points yet. Same cache entry as the
  // fixture list this page resolved its own match from.
  const fixtures = useMatchdayFixtures(competitionId, day)

  /*
   * Either sheet is enough to prefer the real thing — see the lineup branch
   * below, which draws the prediction on the pitch for the same window.
   */
  const hasOfficial =
    detail.home11.starters.length > 0 || detail.away11.starters.length > 0

  /*
   * **Before the sheets are out, the ranking ranks the predicted squads.**
   *
   * Without them the list had nobody to rank and said so — for the whole week
   * in which the ranking's expected points are most worth reading. pointcast's
   * [expected lineups](../api/hooks/useExpectedLineup.ts) name each club's
   * eleven and bench, the same files the lineup tab draws; they stand in for
   * the sheets here and go through the very same lineup hook, so owners and
   * positions come out exactly as they would for the real thing. The same
   * cache entries as the lineup tab, so switching between the two is free.
   */
  const isPredicting = state === 'upcoming' && !hasOfficial
  const predicted = useExpectedLineups(
    competitionId,
    [detail.home.id, detail.away.id],
    day,
    isPredicting,
  )
  const portraits = usePlayerPortraits(
    leagueId,
    isPredicting ? [detail.home.id, detail.away.id] : [],
  )
  const predictedHome = predicted.byTeamId.get(detail.home.id)
  const predictedAway = predicted.byTeamId.get(detail.away.id)
  const sheets = useMemo(
    () =>
      isPredicting &&
      (predictedHome !== undefined || predictedAway !== undefined)
        ? {
            ...detail,
            home11: predictedSheet(detail.home11, predictedHome, portraits),
            away11: predictedSheet(detail.away11, predictedAway, portraits),
          }
        : detail,
    [detail, isPredicting, predictedHome, predictedAway, portraits],
  )

  const lineup = useMatchLineup(
    leagueId,
    day,
    sheets,
    state,
    fixtures.data,
    viewerId,
  )

  if (lineup === undefined) return <SkeletonList rows={8} />

  if (view === VIEWS.ranking) {
    if (isPredicting && predicted.isPending) {
      return <SkeletonList rows={8} />
    }
    return (
      /* `day` and `state` are what let the list rank the **predictions**
         before kick-off instead of twenty-two dashes in alphabetical order —
         see [`MatchRankingTab`](../components/matchday/MatchRankingTab.tsx).
         Both come from the fixture, this page's one source of truth about
         which matchday it is and whether the match is on. */
      <MatchRankingTab
        home={lineup.home}
        away={lineup.away}
        leagueId={leagueId}
        day={day}
        state={state}
        predicted={
          sheets === detail
            ? undefined
            : [predictedHome, predictedAway].filter(
                (side): side is ExpectedLineup => side !== undefined,
              )
        }
      />
    )
  }

  /*
   * **No team sheets yet — so the pitch shows the predicted ones.**
   *
   * Kickbase names the elevens about an hour before kick-off and the arrays
   * are simply empty until then (see [`useTeamSheets`](../api/hooks/useTeamSheets.ts),
   * which establishes that the sheet itself is the signal and `il` is not).
   * For the week before that, this tab had a sentence and an empty pitch;
   * pointcast's [expected lineup](../components/lineup/ExpectedMatchLineup.tsx)
   * is an answer for exactly that window, and it says on every portrait that
   * it is a guess.
   *
   * **Either sheet is enough to prefer the real thing.** A half-published
   * fixture has never been observed — the gate upstream requires both — but if
   * one club has named a team, that is a fact, and a fact beats a prediction
   * even next to an empty half.
   */
  if (!hasOfficial) {
    return (
      <ExpectedMatchLineup
        key={matchId}
        home={detail.home}
        away={detail.away}
        /* The predicted sheets went through the lineup hook above, so the
           owners are the same badges the real pitch wears — the current
           elevens before the lock included. */
        owners={ownersOf(lineup.home, lineup.away)}
        day={day}
        competitionId={competitionId}
        leagueId={leagueId}
        summary={summary}
      />
    )
  }

  return (
    /* Keyed by the match, so everything this tab remembers is about *this*
       fixture. The page does not remount when the id in the URL changes — same
       route, same component — and the
       [event stream](../components/matchday/useLiveEventTicker.ts) holds the
       ids it has already announced, which are only unique **within** a match.
       Carried over, they would silently swallow the next match's events. */
    <MatchLineupTab
      key={matchId}
      home={lineup.home}
      away={lineup.away}
      leagueId={leagueId}
      isPointsPending={lineup.isPending}
      summary={summary}
      day={day}
      fixtures={fixtures.data}
      liveEvents={lineup.liveEvents}
      isLive={state === 'running'}
    />
  )
}

/**
 * The fixture in one line, for the bar of the [full-screen
 * pitch](../components/ui/FullscreenPane.tsx).
 *
 * The page's own {@link MatchScoreHeader} does not fit there and should not:
 * full screen, the whole screen is the pitch, and the bar has a 56px strip to
 * say who is playing whom and where the match stands. So it keeps the crests,
 * the symbols and the score, and the second line is the one thing that differs
 * by state — the kick-off before, the **minute** while it runs, *Beendet*
 * after. Same sources and same precedence as the header above the pitch, so
 * the two cannot disagree: the state from the fixture list, the score and the
 * minute from the match payload.
 */
function MatchSummary({
  match,
  detail,
  state,
}: {
  match: MatchdayMatch
  detail?: MatchDetail
  state: FixtureState
}) {
  const home = detail?.home ?? match.home
  const away = detail?.away ?? match.away
  const goals =
    detail !== undefined
      ? { for: detail.goalsHome, against: detail.goalsAway }
      : { for: match.goalsHome, against: match.goalsAway }

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <Avatar
          src={home.image}
          name={home.symbol}
          size={22}
          square
          className="shrink-0 bg-transparent"
        />
        <span className="truncate text-xs font-semibold text-ink">
          {home.symbol}
        </span>

        <span
          className={cn(
            'nums shrink-0 text-sm font-bold',
            state === 'upcoming'
              ? 'text-faint'
              : state === 'running'
                ? 'text-accent'
                : 'text-ink',
          )}
        >
          {state === 'upcoming'
            ? '–:–'
            : `${String(goals.for ?? '–')}:${String(goals.against ?? '–')}`}
        </span>

        <span className="truncate text-xs font-semibold text-ink">
          {away.symbol}
        </span>
        <Avatar
          src={away.image}
          name={away.symbol}
          size={22}
          square
          className="shrink-0 bg-transparent"
        />
      </div>

      <p className="nums flex items-center gap-1.5 truncate text-[0.6875rem] text-muted">
        {state === 'running' ? (
          <>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent"
            />
            <span className="font-semibold text-accent">
              Live
              {detail === undefined ? '' : ` · ${minuteLabel(detail.minute)}`}
            </span>
          </>
        ) : state === 'finished' ? (
          <span className="font-semibold">Beendet</span>
        ) : (
          <span className="truncate">{kickoffLabel(match.kickoff)}</span>
        )}
      </p>
    </div>
  )
}

/**
 * A club's **predicted** squad as a team sheet: the expected eleven as the
 * starters, the expected bench as the substitutes. Players pointcast expects
 * to miss the squad are left out, as a real sheet leaves them out.
 *
 * The file names players without picturing them, so the faces come from the
 * club's own squad, as on the predicted pitch. A club without a file keeps the
 * empty sheet it had.
 */
function predictedSheet(
  sheet: MatchLineup,
  predicted: ExpectedLineup | undefined,
  portraits: Map<string, string>,
): MatchLineup {
  if (predicted === undefined) return sheet
  const toPlayer = (player: ExpectedLineup['starters'][number]) => ({
    id: player.id,
    name: player.name,
    teamId: sheet.team.id,
    position: player.position,
    image: portraits.get(player.id),
  })
  return {
    team: sheet.team,
    starters: predicted.starters.map(toPlayer),
    substitutes: predicted.bench.map(toPlayer),
  }
}

/** Player id → his owning manager, across both sheets. */
function ownersOf(...lineups: MatchLineup[]): Map<string, MatchPlayerOwner> {
  const owners = new Map<string, MatchPlayerOwner>()
  for (const lineup of lineups) {
    for (const player of [...lineup.starters, ...lineup.substitutes]) {
      if (player.owner !== undefined) owners.set(player.id, player.owner)
    }
  }
  return owners
}
