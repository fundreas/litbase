import { FlaskConical, Target } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Link, useSearchParams } from 'react-router'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import { useLeagueOwnership } from '@/api/hooks/useLeagueOwnership'
import { useMarketHistory } from '@/api/hooks/useMarketHistory'
import {
  useClubStartProbabilities,
  usePlayerPortraits,
} from '@/api/hooks/usePlayerPortraits'
import { isPointcastCompetition, usePointcast } from '@/api/hooks/usePointcast'
import {
  POSITION_LABEL,
  type MarketListing,
  type PointcastStatus,
  type ScheduledMatchday,
  type StartProbability,
  type TeamFixture,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { useExpectedPointsSheet } from '@/components/squad/ExpectedPointsSheet'
import { useExpectedPoints } from '@/lib/expectedPoints'
import { ClubWatermark } from '@/components/player/ClubWatermark'
import { FixtureBadge } from '@/components/squad/FixtureBadge'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import { StartProbabilityBadge } from '@/components/squad/StartProbabilityBadge'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CHIP_ROW, FilterChip } from '@/components/ui/FilterChip'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { date, duration, money, points } from '@/lib/format'

import {
  filterLab,
  labRows,
  LAB_BATCH,
  LISTED_PARAM,
  LISTED_VALUE,
  OWN_PARAM,
  OWN_VALUE,
  labFixture,
  lastOnMarket,
  lastOnMarketLabel,
  entriesByPlayer,
  rowTeamIds,
  type MarketHistory,
  type MarketHistoryEntry,
  type LabRowModel,
} from './scoutingLab'

/**
 * **The Scouting-Lab** — every player no manager in the league owns, ordered
 * by what the pointcast expects him to score on the coming matchday.
 *
 * The question is the one the market cannot answer by itself: the *Markt* view
 * shows what Kickbase has listed today, a dozen players picked by nobody in
 * particular. This shows **the whole pool** that could ever be listed and
 * where the dozen sit in it — so a listing worth chasing stands out by its
 * rank, and a strong free player not on the market yet is one to watch for.
 *
 * ## One join, nothing fetched per row
 *
 * The pointcast is one file per matchday — the whole Bundesliga, the same
 * cache entry the page's matchday marks already read. Ownership is every
 * manager's squad, fanned out by
 * [`useLeagueOwnership`](../../api/hooks/useLeagueOwnership.ts) and only
 * while this view is mounted. The listings are the market payload the page
 * already holds. The only thing that grows with scrolling is **portraits**:
 * the file pictures nobody, so the clubs of the rows on screen are asked for
 * their squads, and the next batch asks for whichever clubs it adds.
 *
 * **Nothing is drawn from a half-loaded ownership map.** Absence from it
 * only means "free" once every squad has arrived; before that, the list would
 * offer half the league's players as free agents.
 *
 * ## The rows
 *
 * The expected points are the row's subject and get the panel at its end —
 * the reader's own guess where he typed one, else the model's, in the
 * badge's colours for each — and the panel opens the expected-points sheet
 * to type one. A **listed**
 * row takes the accent edge and becomes a bid button — the same dialog the
 * *Markt* rows open, at the same `#offer:` hash — while the portrait still
 * opens his page. An unlisted row is one link to his page, the scout list's
 * shape: there is nothing to bid on.
 */
export function ScoutingLabTab({
  leagueId,
  competitionId,
  day,
  isDayPending,
  listings,
  isMarketPending,
  marketError,
  onMarketRetry,
  teams,
  matchdays,
  now,
  onOffer,
}: {
  leagueId: string
  competitionId: string | undefined
  /** The matchday the prediction is asked for — the page's current one. */
  day: number | undefined
  isDayPending: boolean
  /** Kickbase's live listings — the page's `houseListings`. */
  listings: MarketListing[]
  /** The market query's own state, read only while the filter needs it. */
  isMarketPending: boolean
  marketError: Error | null
  onMarketRetry: () => void
  /** The season's clubs, for the crest behind each name. */
  teams: Map<string, TeamSummary> | undefined
  /** The season's schedule, for each row's opponent. */
  matchdays: ScheduledMatchday[] | undefined
  /** The page's clock, for the countdowns. */
  now: number
  onOffer: (playerId: string) => void
}) {
  const isCovered = isPointcastCompetition(competitionId)
  /* **The page's matchday, and the next one when its file is gone.** The run
     publishes one file, for the coming matchday, and drops the last: from the
     morning after a matchday's first kick-off the page's `day` still names
     the one being played while only the next has a prediction. Asking for
     the page's day alone would leave the Lab empty every weekend. The second
     query only runs once the first has said 404, and both are cache entries
     the rest of the app shares. */
  const current = usePointcast(competitionId, day)
  const isCurrentMissing = current.data === null && day !== undefined
  const next = usePointcast(
    competitionId,
    isCurrentMissing ? day + 1 : undefined,
  )
  const pointcast = isCurrentMissing ? next : current
  const predictionDay = isCurrentMissing ? day + 1 : day
  /* The viewer id marks his own players in the map, which is what lets
   *Mein Kader* put them back in while every other owner's stay out. */
  const { user } = useAuth()
  const ownership = useLeagueOwnership(leagueId, user?.id, isCovered)

  /* `?on=market`, the scout list's own spelling of the same question. Absent
     is *off* and is not written: a parameter naming the absence of a filter is
     noise in a link. Replace, not push — a toggle is not a destination. */
  const [searchParams, setSearchParams] = useSearchParams()
  const onlyListed = searchParams.get(LISTED_PARAM) === LISTED_VALUE
  /* `?own=mine` — the viewer's own players, in the list as a yardstick. */
  const includeOwn = searchParams.get(OWN_PARAM) === OWN_VALUE
  const toggle = (param: string, value: string, isOn: boolean) => {
    setSearchParams(
      (params) => {
        if (isOn) params.delete(param)
        else params.set(param, value)
        return params
      },
      { replace: true },
    )
  }
  /* How many of his own players the file has a figure for — the count on the
     chip, so it says what it would add. Only once the squads are in: before
     that the map cannot say whose anybody is. */
  const ownCount = ownership.isComplete
    ? [...(pointcast.data?.byPlayerId.keys() ?? [])].filter(
        (id) => ownership.byPlayerId.get(id)?.isViewer === true,
      ).length
    : undefined

  /* **The reader's own figures win.** Filed per matchday, under the one the
     prediction is about, so a guess typed in the sheet below lands on this
     list — and re-sorts it — the moment it is saved. */
  const prediction = pointcast.data ?? undefined
  const guesses = useExpectedPoints(prediction?.matchday)
  /* Built once the squads are in — never from a half-loaded ownership map —
     and empty until then. At top level rather than in the branches below,
     because the sheet resolves its `#expected:` hash against it. */
  const rows =
    prediction !== undefined && ownership.isComplete
      ? labRows(
          prediction.byPlayerId.values(),
          ownership.byPlayerId,
          listings,
          {
            includeOwn,
            guesses,
          },
        )
      : []
  /* **The expected-points sheet**, at `#expected:<playerId>` — the same
     dialog the Kader and a rival's squad open, so a figure typed here is the
     figure there. It resolves against every row, not just the batch drawn,
     so a refreshed link to a player fifty rows down still opens. */
  const expectedSheet = useExpectedPointsSheet({
    matchday: prediction?.matchday,
    resolve: (playerId) => {
      const row = rows.find((one) => one.prediction.playerId === playerId)
      if (row === undefined || prediction === undefined) return undefined
      return {
        id: playerId,
        name: row.name,
        fixture: labFixture(matchdays, prediction.matchday, row.teamId),
      }
    },
  })

  /* **When each player was last on the market** — six weeks of the league
     feed, fetched only while the Lab is open and held for an hour. Never
     waited on and never reported: the rows are complete without it, and a
     failure simply draws no line. */
  const history = useMarketHistory(leagueId, isCovered).data

  const chip = (
    <div className={CHIP_ROW} role="group" aria-label="Filter">
      <FilterChip
        isActive={onlyListed}
        onClick={() => {
          toggle(LISTED_PARAM, LISTED_VALUE, onlyListed)
        }}
        leading={
          // How many of the free players are listed right now, so the chip
          // says what it would leave before it is tapped. Not while the
          // market is still on its way: a zero there would be a guess.
          isMarketPending ? undefined : (
            <span className="nums">{listings.length}</span>
          )
        }
      >
        Auf dem Markt
      </FilterChip>
      {/* **Mein Kader**, a second toggle and not a filter: it adds rather
          than cuts. A free player's figure means most against the ones you
          would drop for him, so the squad can be laid into the list, marked,
          wherever its predictions put it. */}
      <FilterChip
        isActive={includeOwn}
        onClick={() => {
          toggle(OWN_PARAM, OWN_VALUE, includeOwn)
        }}
        leading={
          ownCount === undefined ? undefined : (
            <span className="nums">{ownCount}</span>
          )
        }
      >
        Mein Kader
      </FilterChip>
    </div>
  )

  const body = ((): ReactNode => {
    if (!isCovered) {
      return (
        <EmptyState
          icon={<FlaskConical size={22} />}
          title="Das Lab gibt es nur in der Bundesliga"
          description="Es sortiert nach der Punkteprognose, und die wird nur für die Bundesliga berechnet."
        />
      )
    }
    if (isDayPending || (predictionDay !== undefined && pointcast.isPending)) {
      return <Waiting />
    }
    if (pointcast.isError) {
      return (
        <ErrorState
          error={pointcast.error}
          onRetry={() => {
            void pointcast.refetch()
          }}
        />
      )
    }
    if (
      predictionDay === undefined ||
      pointcast.data === null ||
      pointcast.data === undefined
    ) {
      return (
        <EmptyState
          icon={<FlaskConical size={22} />}
          title={
            predictionDay === undefined
              ? 'Noch keine Prognose'
              : `Noch keine Prognose für den ${String(predictionDay)}. Spieltag`
          }
          description="Die Punkteprognose erscheint nachts für den kommenden Spieltag — schau morgen wieder vorbei."
        />
      )
    }
    if (ownership.isError && !ownership.isComplete) {
      return (
        <ErrorState
          error={
            new Error(
              'Die Kader der Liga konnten nicht geladen werden — ohne sie ist nicht klar, wer noch frei ist.',
            )
          }
          onRetry={ownership.retry}
        />
      )
    }
    if (!ownership.isComplete) return <Waiting />
    // The filter is the one reading that depends on the market: without it,
    // "nobody is listed" would be said before the listings had a chance to
    // arrive. Unfiltered, a market still on its way only means rows that
    // light up a moment later.
    if (onlyListed && isMarketPending) return <Waiting />
    if (onlyListed && marketError !== null) {
      return <ErrorState error={marketError} onRetry={onMarketRetry} />
    }

    const shown = filterLab(rows, onlyListed)
    const shownOwn = shown.filter((row) => row.isOwn === true).length
    const shownFree = shown.length - shownOwn

    if (rows.every((row) => row.isOwn === true)) {
      return (
        <EmptyState
          icon={<FlaskConical size={22} />}
          title="Kein freier Spieler mit Prognose"
          description="Jeder Spieler, für den eine Prognose vorliegt, gehört schon einem Manager."
        />
      )
    }
    // The own players never make this list empty on their own: with nobody
    // listed, a list of only his squad would be an answer to a question
    // nobody asked.
    if (shownFree === 0) {
      return (
        <EmptyState
          icon={<FlaskConical size={22} />}
          title="Gerade steht keiner davon auf dem Markt"
          description="Kickbase stellt laufend neue Spieler ein — tippe auf den Filter, um wieder alle freien Spieler zu sehen."
        />
      )
    }

    return (
      <>
        {/* Which matchday the figures are about — the file's own number, so
            the weekend fallback above is never a silent one — and how many
            players the list holds, since only a batch of them is drawn. */}
        <p className="px-1 text-xs text-muted">
          Prognose für den{' '}
          <span className="nums">{pointcast.data.matchday}</span>. Spieltag ·{' '}
          <span className="nums">{shownFree}</span>{' '}
          {onlyListed ? 'auf dem Markt' : 'freie Spieler'}
          {includeOwn && (
            <>
              {' '}
              + <span className="nums">{shownOwn}</span> aus deinem Kader
            </>
          )}
        </p>
        {/* Keyed by the filter, so toggling it starts a fresh list at its
            first batch: a reader forty rows deep who cuts to the listed
            players wants the best of those, not the fortieth. */}
        <LabList
          key={`${onlyListed ? 'listed' : 'all'}-${includeOwn ? 'own' : ''}`}
          rows={shown}
          leagueId={leagueId}
          teams={teams}
          matchdays={matchdays}
          day={pointcast.data.matchday}
          now={now}
          onOffer={onOffer}
          onExpected={expectedSheet.open}
          history={history}
        />
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-3">
      {isCovered && chip}
      {body}
      {expectedSheet.sheet}
    </div>
  )
}

/** The skeleton, inside the card the rows will land in. */
function Waiting() {
  return (
    <Card className="p-3">
      <SkeletonList rows={8} />
    </Card>
  )
}

/**
 * **The rows, a batch at a time.** Everything is already in memory; only the
 * number drawn grows, by {@link LAB_BATCH} each time the end comes into view.
 * The batch is what decides which clubs are asked for portraits, so scrolling
 * is what pulls the next ones in.
 */
function LabList({
  rows,
  leagueId,
  teams,
  matchdays,
  day,
  now,
  onOffer,
  onExpected,
  history,
}: {
  rows: LabRowModel[]
  leagueId: string
  teams: Map<string, TeamSummary> | undefined
  matchdays: ScheduledMatchday[] | undefined
  /** The matchday the prediction is about, and so the one the fixture is. */
  day: number
  now: number
  onOffer: (playerId: string) => void
  onExpected: (playerId: string) => void
  /** The market's last six weeks; `undefined` while loading or failed. */
  history: MarketHistory | undefined
}) {
  const [count, setCount] = useState(LAB_BATCH)
  // Stable, because the sentinel's observer is re-armed whenever it changes —
  // and the page re-renders every ten seconds for its clock.
  const more = useCallback(() => {
    setCount((current) => current + LAB_BATCH)
  }, [])
  const shown = rows.slice(0, count)
  // Each player's entries, grouped once per history rather than per row.
  const byPlayer = useMemo(
    () =>
      history === undefined ? undefined : entriesByPlayer(history.entries),
    [history],
  )
  /* One club squad per club on screen, read twice: a portrait for the rows
     the pointcast names without picturing, and Kickbase's lineup tier for
     every row — the market payload carries `prob` only now and then, and the
     club squad always does. Same query keys, so each club is one request. */
  const clubs = rowTeamIds(shown)
  const portraits = usePlayerPortraits(leagueId, clubs)
  const tiers = useClubStartProbabilities(leagueId, clubs)

  return (
    <Card className="overflow-hidden">
      <ol className="divide-y divide-line">
        {shown.map((row, index) => (
          <LabRow
            key={row.prediction.playerId}
            row={row}
            rank={index + 1}
            leagueId={leagueId}
            team={row.teamId === undefined ? undefined : teams?.get(row.teamId)}
            image={row.listing?.image ?? portraits.get(row.prediction.playerId)}
            startProbability={
              row.listing?.startProbability ??
              tiers.get(row.prediction.playerId)
            }
            fixture={labFixture(matchdays, day, row.teamId)}
            marketHistory={marketHistoryLine(row, byPlayer, history, now)}
            day={day}
            now={now}
            onOffer={() => {
              onOffer(row.prediction.playerId)
            }}
            onExpected={() => {
              onExpected(row.prediction.playerId)
            }}
          />
        ))}
      </ol>
      <MoreRows
        // Re-armed on every batch: an observer only reports a *change*, so a
        // sentinel still in view after the rows grew would never fire again.
        count={shown.length}
        hasMore={count < rows.length}
        onMore={more}
      />
    </Card>
  )
}

/**
 * The end of the list: an `IntersectionObserver` sentinel that draws the next
 * batch a little before it is reached, and a button for whatever has no
 * observer. The [feed's](../events/ActivityFeed.tsx) `LoadMore`, minus the
 * request — there is nothing to wait for here.
 */
function MoreRows({
  count,
  hasMore,
  onMore,
}: {
  count: number
  hasMore: boolean
  onMore: () => void
}) {
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (
      sentinel === null ||
      !hasMore ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onMore()
      },
      { rootMargin: '400px 0px' },
    )
    observer.observe(sentinel)
    return () => {
      observer.disconnect()
    }
  }, [count, hasMore, onMore])

  if (!hasMore) return null

  return (
    <div
      ref={sentinelRef}
      className="flex items-center justify-center border-t border-line p-3"
    >
      <Button variant="ghost" size="sm" onClick={onMore}>
        Weitere Spieler
      </Button>
    </div>
  )
}

/**
 * The row's look back, in words — or `undefined` for no line: history still
 * loading or failed, or a feed that contradicts the squads. A listed player is
 * counted from before his running listing. See
 * [`lastOnMarket`](./scoutingLab.ts).
 */
function marketHistoryLine(
  row: LabRowModel,
  byPlayer: ReadonlyMap<string, readonly MarketHistoryEntry[]> | undefined,
  history: MarketHistory | undefined,
  now: number,
): { text: string; title: string } | undefined {
  if (byPlayer === undefined || history === undefined) return undefined
  // Only the reader's own players are owned among the rows, and the look
  // back is a question about players he could buy — not his own.
  if (row.isOwn === true) return undefined
  const listedAt =
    row.listing?.listedAt === undefined
      ? undefined
      : Date.parse(row.listing.listedAt)
  const verdict = lastOnMarket(
    byPlayer,
    history.coveredFrom,
    row.prediction.playerId,
    {
      now,
      isListedNow: row.listing !== undefined,
      ...(listedAt === undefined || Number.isNaN(listedAt) ? {} : { listedAt }),
    },
  )
  if (verdict === undefined) return undefined
  return {
    text: lastOnMarketLabel(verdict, now),
    title:
      verdict.kind === 'none'
        ? 'Rückblick auf den Ligafeed — keine Vorhersage, wann er wieder gelistet wird'
        : `Zuletzt im Ligafeed am ${date(new Date(verdict.at).toISOString())}, gelistet oder an Kickbase verkauft — ein Rückblick, keine Vorhersage`,
  }
}

/** The pointcast's availability words, as the row prints them. */
const STATUS_LABEL: Record<Exclude<PointcastStatus, 'fit'>, string> = {
  questionable: 'Fraglich',
  injured: 'Verletzt',
  suspended: 'Gesperrt',
  absent: 'Fehlt',
}

/**
 * The last column, which holds the figure the list is sorted by. Fixed width,
 * so the numbers stop in the same place all the way down.
 */
/**
 * The opponent's crest with its home-or-away chip — the market row's panel,
 * at the market row's width, so a player met in either list reads the same.
 */
const FIXTURE_PANEL =
  'flex w-11 shrink-0 items-center justify-center self-stretch border-l border-line bg-canvas/40 px-1'

const PANEL =
  'flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 self-stretch border-l border-line bg-canvas/40 px-1 text-center'

/**
 * One free player.
 *
 * ```
 * ┌──────┬─────────────────────────┬─────┬──────┐
 * │      │ 3 Kleindienst ANG 3 Std.│     │ ◎    │
 * │  👤  │                8,21 M € │ FCB │ 182  │
 * │      │ ★ Startelf 82 %  Gebot  │ 🏠  │ Pkt. │
 * └──────┴─────────────────────────┴─────┴──────┘
 *   him     who · what he costs    gegen expects
 * ```
 *
 * The third line is **will he play**, in two voices side by side: Kickbase's
 * own lineup tier as its icon (star, check, question mark, exclamation mark,
 * cross — the same badge as on the Kader and the market), then the model's
 * start chance, or its reason he will not.
 *
 * The rank leads the name, because on a list this long "where is he in it" is
 * half of what the figure means. On a listed row the time left rides at the
 * end of the name's line and the money is the asking price, in the accent.
 */
function LabRow({
  row,
  rank,
  leagueId,
  team,
  image,
  startProbability,
  fixture,
  marketHistory,
  day,
  now,
  onOffer,
  onExpected,
}: {
  row: LabRowModel
  rank: number
  leagueId: string
  team: TeamSummary | undefined
  image: string | undefined
  /** Kickbase's lineup tier; `undefined` draws nothing. */
  startProbability: StartProbability | undefined
  /** His club's match on the prediction's matchday. */
  fixture: TeamFixture | undefined
  /** When he was last on the market, in words; `undefined` draws nothing. */
  marketHistory: { text: string; title: string } | undefined
  day: number
  now: number
  onOffer: () => void
  /** Opens the expected-points sheet on him. */
  onExpected: () => void
}) {
  const { prediction, listing } = row
  const isListed = listing !== undefined
  const status = prediction.status
  const playerLink = `/leagues/${leagueId}/players/${prediction.playerId}`

  const portrait = (
    <Avatar
      src={image}
      name={row.name}
      fill
      className={cn(
        'w-16 shrink-0 self-stretch bg-transparent',
        'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
        '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
      )}
    />
  )

  const lane = (
    <span
      title={team?.name}
      className="relative isolate flex min-w-0 flex-1 flex-col justify-center gap-0.5 overflow-hidden px-2.5 py-2"
    >
      <ClubWatermark team={team} />

      <span className="flex items-center gap-1.5">
        <span className="nums w-5 shrink-0 text-[0.6875rem] text-faint">
          {rank}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold text-ink">
          {row.name}
        </span>
        {/* The position rides right behind the name, in the small muted caps
            it had on the line below: it is part of *who* he is, and the
            money line is then the money alone. It never truncates — the name
            gives way first. */}
        {row.position !== undefined && (
          <span className="shrink-0 text-xs tracking-wide text-muted uppercase">
            {POSITION_LABEL[row.position]}
          </span>
        )}
        {row.isOwn === true && (
          <span className="shrink-0 rounded-full border border-ink/40 px-1.5 py-0.5 text-[0.625rem] leading-none font-semibold text-ink">
            Kader
          </span>
        )}
        {listing !== undefined && (
          <PlayerStatusBadge status={listing.status} size={13} />
        )}
        {listing?.expiresAt !== undefined && (
          <span
            className="nums ml-auto shrink-0 text-[0.6875rem] font-semibold text-accent"
            title="Restlaufzeit des Angebots"
          >
            {duration(Math.round((listing.expiresAt - now) / 1000))}
          </span>
        )}
      </span>

      <span className="flex items-baseline justify-between gap-2">
        {/* **The look back** — when he was last listed, or went back to
            Kickbase — in the room the position left on this line. Small and
            faint: it is context for the money beside it, and the one line on
            the row that is about the past rather than the coming matchday.
            Its tooltip says it is not a forecast, because "seit: 40 Tagen"
            next to a price reads easily as "due any day now". */}
        <span
          className="min-w-0 truncate text-[0.625rem] text-faint"
          title={marketHistory?.title}
        >
          {marketHistory?.text}
        </span>
        {/* Listed: what Kickbase asks, in the accent, because it is a figure
            that can be acted on today. Otherwise the market value, which is
            what he would cost the day he is listed. */}
        <span
          className={cn(
            'nums shrink-0 text-sm leading-tight font-semibold',
            isListed ? 'text-accent' : 'text-ink',
          )}
          title={isListed ? 'Preis auf dem Markt' : 'Marktwert'}
        >
          {money(listing?.price ?? row.marketValue)}
        </span>
      </span>

      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          {startProbability !== undefined && (
            <StartProbabilityBadge tier={startProbability} size={13} />
          )}
          {/* The model's reading of him: out, doubtful — or, when he is fit,
            how likely he is to start, which is what the figure in the panel
            already prices in and the reader wants to see separately. */}
          {status !== undefined && status !== 'fit' ? (
            <span
              className={cn(
                'min-w-0 truncate text-[0.6875rem] font-semibold',
                status === 'questionable' ? 'text-warning' : 'text-negative',
              )}
            >
              {STATUS_LABEL[status]}
            </span>
          ) : (
            <span
              className="nums min-w-0 truncate text-[0.6875rem] text-muted"
              title="Wahrscheinlichkeit, dass er in der Startelf steht"
            >
              Startelf {Math.round(prediction.startChance * 100)} %
            </span>
          )}
        </span>
        {listing?.ownOffer !== undefined && (
          <span className="nums shrink-0 text-[0.6875rem] font-semibold text-accent">
            Dein Gebot {money(listing.ownOffer)}
          </span>
        )}
      </span>
    </span>
  )

  const fixturePanel = (
    <span className={FIXTURE_PANEL}>
      <FixtureBadge fixture={fixture} size="md" day={day} />
    </span>
  )

  /* **The figure is a button of its own** — a sibling of the row's link or
     bid button, never inside it, because a control inside a control is
     neither. It opens the expected-points sheet, which is where a guess is
     typed; the colour then says whose figure it is, in the vocabulary of the
     [badge](../squad/ExpectedPointsBadge.tsx) everywhere else: accent for the
     reader's own, the forecast amber for the model's. */
  const forecast = `Prognose ${points(prediction.expected)} (${points(prediction.low)}–${points(prediction.high)})`
  const figureLabel = row.isGuess
    ? `Deine Schätzung: ${points(row.expected)} Punkte · ${forecast}`
    : `${forecast} Punkte`
  const panel = (
    <button
      type="button"
      onClick={onExpected}
      aria-label={`${figureLabel} — für ${row.name} ändern`}
      title={figureLabel}
      className={cn(
        PANEL,
        'transition-colors hover:bg-surface-2',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none focus-visible:ring-inset',
        row.isGuess ? 'text-accent' : 'text-warning',
      )}
    >
      <Target size={11} aria-hidden="true" />
      <span className="nums text-base leading-none font-bold">
        {points(row.expected)}
      </span>
      <span className="text-[0.625rem] leading-none text-faint">
        {row.isGuess ? 'deine' : 'Pkt.'}
      </span>
    </button>
  )

  return (
    <li
      className={cn(
        'flex min-h-19 items-stretch bg-surface',
        // The edge every row carries, transparent where there is nothing to
        // say, so a listed row does not shift its contents against the rest.
        'border-l-2',
        // **His own players in ink, not a colour.** Accent already means
        // "listed, you can bid", gold the scout list and green a win; a
        // player of his is none of those, and the one thing left that reads
        // as "set apart" without claiming a meaning is the text colour
        // itself, on the raised ground.
        isListed
          ? 'border-l-accent bg-accent/5'
          : row.isOwn === true
            ? 'border-l-ink bg-surface-2'
            : 'border-l-transparent',
      )}
    >
      {isListed ? (
        <>
          <Link
            to={playerLink}
            aria-label={`${row.name} öffnen`}
            className="flex shrink-0 self-stretch transition-opacity hover:opacity-80"
          >
            {portrait}
          </Link>
          <button
            type="button"
            onClick={onOffer}
            aria-label={`Für ${row.name} bieten`}
            className="flex min-w-0 flex-1 items-stretch text-left transition-colors hover:bg-surface-2"
          >
            {lane}
            {fixturePanel}
          </button>
          {panel}
        </>
      ) : (
        <>
          <Link
            to={playerLink}
            aria-label={`${row.name} öffnen`}
            className="flex min-w-0 flex-1 items-stretch transition-colors hover:bg-surface-2"
          >
            {portrait}
            {lane}
            {fixturePanel}
          </Link>
          {panel}
        </>
      )}
    </li>
  )
}
