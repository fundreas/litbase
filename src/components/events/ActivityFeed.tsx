import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Beer,
  ChevronRight,
  Crown,
  Flag,
  Gift,
  MessageCircle,
  Newspaper,
  Tag,
  Trophy,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useAchievement } from '@/api/hooks/useAchievements'
import { useActivityTransferDetail } from '@/api/hooks/useActivityDetail'
import { useActivities } from '@/api/hooks/useActivities'
import { useMatchdayStandings } from '@/api/hooks/useDuels'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { usePlayerTransfers } from '@/api/hooks/usePlayer'
import { useRanking } from '@/api/hooks/useRanking'
import { isPointcastCompetition } from '@/api/hooks/usePointcast'
import { hasLigainsider, useSquadNews } from '@/api/hooks/useSquadNews'
import {
  matchdayState,
  mergeFlips,
  mergeNews,
  saleLedger,
  toFeedNews,
  type ActivityFlip,
  type FeedNews,
  type FeedRow,
  type FeedWrapped,
  type LeagueActivity,
  type RankedManager,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import {
  AchievementDialog,
  FlipDialog,
  MatchdayDialog,
  SaleDialog,
  TransferDialog,
} from '@/components/events/ActivityDialogs'
import { NewsCategoryIcon } from '@/components/ligainsider/NewsCategoryIcon'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CHIP_ROW, FilterChip } from '@/components/ui/FilterChip'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { cn } from '@/lib/cn'
import { nowMs } from '@/lib/clock'
import {
  FEED_FILTERS,
  FEED_FILTER_LABEL,
  FEED_FILTER_PARAM,
  toFeedFilter,
  type FeedFilter,
} from '@/lib/feedFilter'
import {
  money,
  moneyDelta,
  placement,
  points,
  relativeTime,
  weekdayDate,
} from '@/lib/format'
import {
  START_ON_ARRIVAL,
  START_WRAPPED_ON_ARRIVAL,
} from '@/lib/story/useStartOnArrival'
import { useHashModal } from '@/lib/useHashModal'
import { wrappedCutoff } from '@/lib/wrapped/cutoff'
import {
  isWrappedOpen,
  WRAPPED_RELEASE,
  wrappedClosesAt,
} from '@/lib/wrapped/release'

/**
 * **The league's event log** — Kickbase's *Aktivitäten* tab, and the whole
 * of the league's landing page.
 *
 * Every entry is one thing that happened in the league: a transfer, a manager
 * arriving or leaving, a matchday scored, an achievement earned. Newest first,
 * and it goes on for as long as the league has — so the list **loads itself**
 * as it is scrolled. A sentinel at the bottom asks for the next page when it
 * comes into view, and a *Mehr laden* button stands in for it where there is
 * no `IntersectionObserver`, or when a load failed and needs a deliberate
 * retry.
 *
 * Players being **listed** on the market are not shown — they are nine entries
 * in ten and the market page is where they belong; the hook asks the API to
 * leave them out.
 *
 * Every row does one thing when tapped, and the thing depends on the kind:
 *
 *  - a **purchase** opens a sheet naming the buyer and, if the reader was
 *    bidding on the same player, what they bid;
 *  - a **sale** opens a sheet with the other end of the deal — what the seller
 *    had paid for him, when, and what the sale made or lost;
 *  - an **achievement** opens a sheet with its description, reward and count;
 *  - a **matchday** opens the matchday's manager ranking as a sheet, in every
 *    league — with a link in its head onwards to the day's duels, or to the
 *    season table where there are none;
 *  - a manager, the bonus and the founding are read, not opened.
 *
 * Rows carry a **comment count** at the right end when Kickbase has one, left
 * of the timestamp.
 *
 * The managers on transfer rows come by **name** — the feed carries no ids or
 * avatars for them — and are matched against the standings for a face. A
 * manager who has since left the league keeps initials.
 *
 * ## One manager's slice of it
 *
 * Pass `manager` and the same feed becomes that manager's history — the
 * [manager page](../../pages/ManagerDetailPage.tsx)'s Verlauf tab. There is
 * **no server-side filter for this**: `userId`, `managerId` and a dozen other
 * spellings all answer the unfiltered feed (see
 * [`activitiesFeed`](../../api/endpoints.ts)), so the rows are picked here, out
 * of the pages that have been loaded.
 *
 * Two consequences the tab lives with:
 *
 *  - **The list pages itself forward.** A page of 25 entries may hold nothing
 *    about this manager, and the sentinel is then still on screen and asks for
 *    the next one — so opening the tab walks the feed until it finds rows, or
 *    reaches the end of the league's history. That is the cost of a filter the
 *    API does not have, and it is bounded by the feed's own length.
 *  - **Transfers are matched by name**, because that is all a transfer entry
 *    carries — `byr`/`slr` are display names, not ids. Two managers with the
 *    same display name in one league would share a history; Kickbase does not
 *    stop that, and nothing here can tell them apart.
 *
 * The **personalised** entries — an achievement, a login bonus, a settled
 * matchday — are the *viewer's* whoever else is on screen, so they appear only
 * on the viewer's own page. Showing them on a rival's would be attributing the
 * reader's own week to somebody else.
 */
export function ActivityFeed({
  leagueId,
  manager,
}: {
  leagueId: string
  /** Show only what happened to this manager — see above. */
  manager?: ActivityManagerFilter
}) {
  /**
   * The [manager page](../../pages/ManagerDetailPage.tsx)'s variant is one
   * manager's history and nothing else: **no chips and no news**. A chip row
   * there would filter a list that is already a filter, and an article about
   * a player in somebody else's squad is not that manager's history.
   */
  const isNarrowed = manager !== undefined

  const [searchParams, setSearchParams] = useSearchParams()
  const asked = isNarrowed
    ? 'all'
    : toFeedFilter(searchParams.get(FEED_FILTER_PARAM))
  /* A link to `?filter=news` into a build with no proxy configured would
     otherwise show an empty view with no chip to leave it by. */
  const filter: FeedFilter =
    asked === 'news' && !hasLigainsider() ? 'all' : asked

  const setFilter = (next: FeedFilter) => {
    setSearchParams(
      (params) => {
        // *Alle* is the default, and a parameter naming the absence of a
        // choice is noise in a shared link.
        if (next === 'all') params.delete(FEED_FILTER_PARAM)
        else params.set(FEED_FILTER_PARAM, next)
        return params
      },
      // Twenty taps on the chips should leave one entry behind, so `back`
      // means "off the feed" rather than "the previous chip".
      { replace: true },
    )
  }

  const isNewsOnly = filter === 'news'
  const query = useActivities(leagueId, {
    scope: filter === 'transfers' ? 'transfers' : 'all',
    // *News* shows ligainsider's articles and nothing of Kickbase's, so the
    // feed is not paged at all while it is selected.
    enabled: !isNewsOnly,
  })
  const news = useSquadNews(isNarrowed ? undefined : leagueId)
  const ranking = useRanking(leagueId)
  const { user } = useAuth()
  const now = nowMs()

  /**
   * Which entry's sheet is open — `#activity:<id>`, so a refresh reopens it
   * and the back gesture closes it. See
   * [`useHashModal`](../../lib/useHashModal.ts).
   *
   * The id is resolved against the entries **already loaded**. A link to
   * something far enough down the feed to sit on a page nobody has scrolled to
   * yet therefore opens the feed and no sheet, rather than the feed paging
   * itself forward hunting for one entry.
   */
  const sheet = useHashModal('activity')

  const managersByName = useMemo(
    () =>
      new Map(
        (ranking.data?.managers ?? []).map((manager) => [
          manager.name,
          manager,
        ]),
      ),
    [ranking.data],
  )

  /**
   * The rows as drawn: the loaded entries, narrowed, with buy-and-sell-back
   * pairs collapsed into one.
   *
   * **The filter runs first.** A flip is one manager's round trip, so both
   * halves survive a manager filter or neither does, and pairing the narrowed
   * list is the same answer over fewer entries. Memoised on the pages
   * themselves, so a page arriving re-pairs everything — a purchase and its
   * sale can sit on different pages, and the sale is the one that comes
   * first.
   */
  const entries = useMemo(
    () =>
      mergeFlips(
        (query.data ?? []).filter(
          (activity) =>
            activity.kind !== 'unknown' &&
            activity.kind !== 'listed' &&
            (manager === undefined || isAbout(activity, manager)),
        ),
      ),
    [query.data, manager],
  )

  /**
   * ligainsider's articles about the reader's own players, as rows.
   *
   * **An addition, never a dependency.** The merge takes whatever has arrived
   * — nothing while the pages are in flight, nothing if they fail — so the
   * feed draws, scrolls and pages exactly as it did before there was any
   * news at all. Nothing in this component reads `news.isError`.
   */
  const newsRows = useMemo(() => toFeedNews(news.items), [news.items])

  /**
   * **The Saison-Wrapped's release, as an entry** — dated at the moment it
   * opened, there for as long as it is on offer and gone when the season
   * resumes: the same window as the banner on
   * [Dritte Halbzeit](../../pages/DritteHalbzeitPage.tsx), read off the same
   * [rule](../../lib/wrapped/release.ts). Like the news it is the app's own
   * row, so it is merged in time order and never fetched for.
   */
  const { competitionId } = useActiveLeague()
  const schedule = useSeasonSchedule(competitionId)
  const wrappedUpTo =
    schedule.data === undefined ||
    !isPointcastCompetition(competitionId) ||
    !isWrappedOpen(schedule.data, now)
      ? undefined
      : wrappedCutoff(schedule.data)
  const wrappedClose = wrappedClosesAt(schedule.data)
  const wrappedRow = useMemo<FeedWrapped | undefined>(
    () =>
      wrappedUpTo === undefined
        ? undefined
        : {
            kind: 'wrapped',
            id: 'wrapped',
            at: new Date(WRAPPED_RELEASE).toISOString(),
            commentCount: 0,
            upToDay: wrappedUpTo,
            closesAt: new Date(wrappedClose).toISOString(),
          },
    [wrappedUpTo, wrappedClose],
  )

  const rows = useMemo(() => {
    if (isNewsOnly) return newsRows
    if (isNarrowed || filter === 'transfers') return entries
    return mergeNews(
      entries,
      wrappedRow === undefined ? newsRows : [...newsRows, wrappedRow],
      query.hasNextPage !== true,
    )
  }, [
    entries,
    newsRows,
    wrappedRow,
    isNewsOnly,
    isNarrowed,
    filter,
    query.hasNextPage,
  ])

  /* `#activity:<id>` still resolves when the entry it names has been merged
     away: a link to the purchase opens the flip it became. */
  const openRow = rows.find(
    (row) =>
      row.id === sheet.id || (row.kind === 'flip' && row.buy.id === sheet.id),
  )
  const openSheet = (row: FeedRow) => {
    sheet.open(row.id)
  }

  const isPending = isNewsOnly ? news.isPending : query.isPending
  const empty = emptyState(filter, manager)

  const card = (
    <Card>
      {/* No card header: this is the whole page now, and the page's own
          heading already names it. */}
      {isPending ? (
        <div className="flex flex-col gap-2 p-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : !isNewsOnly && query.isError ? (
        <ErrorState
          error={query.error}
          className="py-8"
          onRetry={() => {
            void query.refetch()
          }}
        />
      ) : rows.length === 0 && query.hasNextPage === true ? (
        /* Nothing matched *yet*. With a manager filter that is the normal
           opening state — the first pages of a busy league can be all
           transfers between other people — so the sentinel stays and keeps
           asking rather than the tab claiming there is nothing. */
        <LoadMore
          hasMore
          isLoading={query.isFetchingNextPage}
          isError={query.isFetchNextPageError}
          onLoad={() => {
            void query.fetchNextPage()
          }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          className="py-8"
          title={empty.title}
          description={empty.description}
        />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <ActivityRow
                key={row.id}
                row={row}
                leagueId={leagueId}
                now={now}
                managersByName={managersByName}
                onOpen={openSheet}
              />
            ))}
          </ul>
          <LoadMore
            hasMore={!isNewsOnly && query.hasNextPage}
            isLoading={query.isFetchingNextPage}
            isError={query.isFetchNextPageError}
            onLoad={() => {
              void query.fetchNextPage()
            }}
          />
        </>
      )}

      {openRow?.kind === 'flip' && (
        <FlipDialog
          leagueId={leagueId}
          flip={openRow}
          manager={managersByName.get(openRow.managerName)}
          onClose={sheet.close}
        />
      )}
      {openRow?.kind === 'transfer' &&
        (openRow.direction === 'bought' ? (
          <TransferDialog
            leagueId={leagueId}
            activity={openRow}
            manager={managersByName.get(openRow.managerName)}
            onClose={sheet.close}
          />
        ) : (
          <SaleDialog
            leagueId={leagueId}
            activity={openRow}
            manager={managersByName.get(openRow.managerName)}
            onClose={sheet.close}
          />
        ))}
      {openRow?.kind === 'achievement' && (
        <AchievementDialog
          leagueId={leagueId}
          achievementType={openRow.achievementType}
          title={openRow.title}
          description={openRow.description}
          onClose={sheet.close}
        />
      )}
      {openRow?.kind === 'matchday' && (
        <MatchdayDialog
          leagueId={leagueId}
          day={openRow.day}
          label={openRow.label}
          viewerId={user?.id}
          isDuelMode={ranking.data?.isDuelMode === true}
          onClose={sheet.close}
        />
      )}
    </Card>
  )

  if (isNarrowed) return card

  return (
    <div className="flex flex-col gap-3">
      <div className={CHIP_ROW} role="group" aria-label="Filter">
        {FEED_FILTERS.map((option) =>
          /* No proxy configured means no news anywhere in the app, so the
             chip is not merely disabled — it is not a view this build has. */
          option === 'news' && !hasLigainsider() ? null : (
            <FilterChip
              key={option}
              isActive={filter === option}
              onClick={() => {
                setFilter(option)
              }}
              leading={
                option === 'news' ? (
                  <Newspaper size={12} aria-hidden="true" />
                ) : undefined
              }
            >
              {FEED_FILTER_LABEL[option]}
            </FilterChip>
          ),
        )}
      </div>
      {card}
    </div>
  )
}

/** What each view says when it has nothing to show. */
function emptyState(
  filter: FeedFilter,
  manager: ActivityManagerFilter | undefined,
): { title: string; description: string } {
  if (manager !== undefined) {
    return {
      title: 'Nichts passiert',
      description: `Für ${manager.name} hat die Liga keine Transfers verzeichnet.`,
    }
  }
  switch (filter) {
    case 'news':
      return {
        title: 'Keine News',
        description: 'Zu deinen Spielern hat LigaInsider gerade nichts.',
      }
    case 'transfers':
      return {
        title: 'Keine Transfers',
        description: 'In dieser Liga wurde noch nicht gehandelt.',
      }
    case 'all':
      return {
        title: 'Noch nichts passiert',
        description: 'Transfers, Spieltage und Erfolge erscheinen hier.',
      }
  }
}

/* -------------------------------------------------------------------------- */

/** Which manager a feed is narrowed to — see {@link ActivityFeed}. */
export interface ActivityManagerFilter {
  id: string
  /** Their display name, which is how a transfer entry names them. */
  name: string
  /** Is this the signed-in user? Gates the personalised entries. */
  isViewer: boolean
}

/**
 * Is this entry about the manager the feed is narrowed to?
 *
 * Three of the seven kinds can be attributed to somebody. A **transfer** names
 * the dealing manager, by display name. **Joining and leaving** name them by
 * id, which is the one place the feed does. Everything else is either about the
 * league (its founding) or about the **viewer** (an achievement, the login
 * bonus, a settled matchday's placement) — so those go on the viewer's own page
 * and nobody else's.
 */
function isAbout(
  activity: LeagueActivity,
  manager: ActivityManagerFilter,
): boolean {
  switch (activity.kind) {
    case 'transfer':
      return activity.managerName === manager.name
    case 'joined':
    case 'left':
      return activity.managerId === manager.id
    case 'achievement':
    case 'bonus':
    case 'matchday':
      return manager.isViewer
    case 'founded':
    case 'listed':
    case 'unknown':
      return false
  }
}

/**
 * The bottom of the list: a sentinel that loads the next page as it scrolls
 * into view, a spinner while it does, a button when it cannot.
 *
 * The observer fires **once per intersection**, not once per page: it is
 * re-attached whenever loading finishes, so a sentinel that is *still* on
 * screen after a short page arrives asks again. The button is always in the
 * DOM behind the sentinel for keyboard users and for the failure case — a
 * failed page must not retry itself forever from a sentinel that never left
 * the viewport.
 */
function LoadMore({
  hasMore,
  isLoading,
  isError,
  onLoad,
}: {
  hasMore: boolean
  isLoading: boolean
  isError: boolean
  onLoad: () => void
}) {
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (
      sentinel === null ||
      !hasMore ||
      isLoading ||
      isError ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoad()
      },
      { rootMargin: '200px 0px' },
    )
    observer.observe(sentinel)
    return () => {
      observer.disconnect()
    }
  }, [hasMore, isLoading, isError, onLoad])

  if (!hasMore) return null

  return (
    <div
      ref={sentinelRef}
      className="flex items-center justify-center border-t border-line p-3"
    >
      {isLoading ? (
        <Spinner size={18} />
      ) : (
        <Button variant="ghost" size="sm" onClick={onLoad}>
          {isError ? 'Erneut versuchen' : 'Mehr laden'}
        </Button>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

function ActivityRow({
  row,
  leagueId,
  now,
  managersByName,
  onOpen,
}: {
  row: FeedRow
  leagueId: string
  now: number
  managersByName: Map<string, RankedManager>
  onOpen: (row: FeedRow) => void
}) {
  const activity = row
  /**
   * The right-hand end of every row: how many people have commented on the
   * entry, then when it happened. The count is a Kickbase feature the app does
   * not otherwise touch — there is no thread view here — so it is a marker
   * that something is being talked about, not a control, and it is absent
   * entirely at zero, which is what every entry ever probed has read.
   */
  const when = (
    <span className="flex shrink-0 items-center gap-2">
      {activity.commentCount > 0 && (
        <span
          className="flex items-center gap-0.5 text-[0.6875rem] text-faint"
          title={`${String(activity.commentCount)} Kommentare`}
        >
          <MessageCircle size={11} aria-hidden="true" />
          <span className="nums">{activity.commentCount}</span>
        </span>
      )}
      <time dateTime={activity.at} className="text-[0.6875rem] text-faint">
        {relativeTime(activity.at, now)}
      </time>
    </span>
  )

  switch (activity.kind) {
    case 'news':
      return <NewsRow news={activity} leagueId={leagueId} when={when} />
    case 'wrapped':
      return <WrappedRow wrapped={activity} leagueId={leagueId} when={when} />
    case 'flip':
      return (
        <FlipRow
          flip={activity}
          manager={managersByName.get(activity.managerName)}
          when={when}
          onOpen={onOpen}
        />
      )
    case 'transfer':
      return (
        <TransferRow
          activity={activity}
          leagueId={leagueId}
          manager={managersByName.get(activity.managerName)}
          when={when}
          onOpen={onOpen}
        />
      )
    case 'joined':
    case 'left':
      return (
        <Row
          leading={
            activity.managerImage === undefined ? (
              <IconDisc
                icon={activity.kind === 'joined' ? UserPlus : UserMinus}
              />
            ) : (
              <Avatar
                src={activity.managerImage}
                name={activity.managerName}
                size={36}
              />
            )
          }
          title={
            <>
              {/* The **one kind of entry that names a manager by id**, so it
                  is the one that can link them without guessing — and the
                  row itself opens nothing, so a link inside it is free. A
                  manager who has left still has a page: their squad is gone,
                  their season is not. See
                  [the manager page](../../pages/ManagerDetailPage.tsx). */}
              <Link
                to={`/leagues/${leagueId}/managers/${activity.managerId}`}
                className="font-semibold hover:underline"
              >
                {activity.managerName}
              </Link>{' '}
              {activity.kind === 'joined'
                ? 'ist der Liga beigetreten'
                : 'hat die Liga verlassen'}
            </>
          }
          when={when}
        />
      )
    case 'matchday':
      return (
        <MatchdayRow
          activity={activity}
          leagueId={leagueId}
          when={when}
          onOpen={onOpen}
        />
      )
    case 'achievement':
      return (
        <AchievementRow
          activity={activity}
          leagueId={leagueId}
          when={when}
          onOpen={onOpen}
        />
      )
    case 'bonus':
      return (
        <Row
          leading={<IconDisc icon={Gift} accent />}
          title={
            <>
              <span className="font-semibold">Auflaufprämie</span> kassiert
            </>
          }
          detail={`${money(activity.amount)} · Tag ${String(activity.day)}`}
          when={when}
        />
      )
    case 'founded':
      return (
        <Row
          leading={<IconDisc icon={Tag} />}
          title={
            <>
              Liga <span className="font-semibold">{activity.leagueName}</span>{' '}
              gegründet
            </>
          }
          when={when}
        />
      )
    case 'listed':
    case 'unknown':
      return null
  }
}

/* -------------------------------------------------------------------------- */

/**
 * A matchday that has been scored, led by **the manager who won it, wearing a
 * crown**.
 *
 * The feed entry names nobody — it carries the matchday and the reader's own
 * placement and stops there. But the question a settled matchday raises in a
 * league is who took it, so the row answers that with the winner's face.
 *
 * The standings come from `?dayNumber=`, which is **the same cache entry the
 * sheet this row opens reads** — and the same one the
 * [Matchcenter](../../pages/MatchcenterPage.tsx) fills. So the row pays for the
 * request the sheet would have made anyway, and opening it after seeing the
 * crown costs nothing.
 *
 * A flag stands in while it loads. It also stays when **nobody scored** —
 * a matchday every manager sat out sorts alphabetically, and crowning the
 * first name in the alphabet would be inventing a winner.
 *
 * ## Where the reader's own placement comes from
 *
 * `mdpl` in these standings, not `pl` on the feed entry — because the
 * standings are here anyway and `pl` cannot be trusted to a place. It counts
 * **from zero** where every other placement in this API counts from one, which
 * is a difference no payload states and which cost a wrong number on this row
 * until Andreas caught it against his own league.
 *
 * Reading `mdpl` retires the question: it is Kickbase's own placement, it is
 * what the sheet this row opens shows, so the two can no longer disagree. `pl`
 * is the fallback for the moment before the standings land, and is the one
 * place the zero-based reading survives.
 */
function MatchdayRow({
  activity,
  leagueId,
  when,
  onOpen,
}: {
  activity: Extract<LeagueActivity, { kind: 'matchday' }>
  leagueId: string
  when: ReactNode
  onOpen: (row: FeedRow) => void
}) {
  const { user } = useAuth()

  // `mapStandings` sorts on the matchday's points, so the winner is the head
  // of the list. Day `0` is the viewer having sat the matchday out, and
  // `?dayNumber=0` answers a ranking with every per-matchday field stripped —
  // so it is not asked for.
  const standings = useMatchdayStandings(
    leagueId,
    activity.day > 0 ? activity.day : undefined,
  )
  const winner = standings.data?.managers[0]
  const top =
    winner !== undefined && winner.matchdayPoints > 0 ? winner : undefined

  const mine = standings.data?.managers.find(
    (manager) => manager.id === user?.id,
  )
  const myPlacement =
    mine !== undefined && mine.matchdayPlacement > 0
      ? mine.matchdayPlacement
      : activity.placement === undefined
        ? undefined
        : activity.placement + 1

  return (
    <>
      <Row
        leading={
          top === undefined ? (
            <IconDisc icon={Flag} />
          ) : (
            <span className="relative shrink-0">
              <Avatar src={top.image} name={top.name} size={36} />
              {/* The crown sits half off the avatar's top-left rather than
                centred on the corner, which at 36px would cover a face. */}
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-1 -left-1 flex h-4 w-4 items-center justify-center',
                  'rounded-full bg-warning text-canvas ring-2 ring-surface',
                )}
              >
                <Crown size={9} strokeWidth={2.5} />
              </span>
            </span>
          )
        }
        title={
          <>
            <span className="font-semibold">{activity.label}</span> ist beendet
          </>
        }
        detail={
          myPlacement === undefined
            ? top === undefined
              ? undefined
              : `${top.name} · ${points(top.matchdayPoints)} Pkt`
            : `Du wurdest ${placement(myPlacement)}`
        }
        when={when}
        // A matchday the viewer sat out arrives with an empty payload and so no
        // day at all, and `?dayNumber=0` answers a ranking with every
        // per-matchday field stripped — ten managers on nought points. There is
        // nothing to open, so the row is not a button.
        onClick={
          activity.day > 0
            ? () => {
                onOpen(activity)
              }
            : undefined
        }
      />
      <DritteHalbzeitRow leagueId={leagueId} day={activity.day} />
    </>
  )
}

/**
 * **The companion row**: *Dritte Halbzeit · Der Report zu Spieltag 11*,
 * directly under the entry that says the matchday is over.
 *
 * It is not a feed entry and never will be — Kickbase knows nothing about it.
 * It is a **derived row**, which is why it carries no timestamp of its own and
 * opens no detail sheet: both would claim it was something that happened in
 * the league. What it has instead is a chevron, because it is the one row in
 * this feed that leaves the page.
 *
 * It appears only for a matchday that is **closed**, which is the same test
 * the [report page](../../pages/DritteHalbzeitPage.tsx) runs before enabling
 * its button — so the row cannot offer a report the page would then refuse to
 * play. The schedule it asks is the one every page of the app already holds.
 *
 * Starting the report on arrival is the point of the row: somebody tapping
 * *Der Report zu Spieltag 11* has already pressed the button, and making them
 * press it again would be a door that opens onto another door. It goes as
 * one-shot navigation state rather than `&play=1`, so a refresh of the report
 * page lands on its button instead of refetching — see
 * [`useStartOnArrival`](../../lib/story/useStartOnArrival.ts).
 */
function DritteHalbzeitRow({
  leagueId,
  day,
}: {
  leagueId: string
  day: number
}) {
  const { competitionId } = useActiveLeague()
  const schedule = useSeasonSchedule(competitionId)

  const matchday = schedule.data?.matchdays.find((entry) => entry.day === day)
  if (day <= 0 || matchday === undefined) return null
  if (matchdayState(matchday) !== 'finished') return null

  return (
    <li>
      <Link
        to={`/leagues/${leagueId}/dritte-halbzeit?day=${String(day)}`}
        state={START_ON_ARRIVAL}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
          // Tinted rather than bordered: the row belongs to the entry above
          // it, and a border would read as the start of a new one.
          'bg-accent/8 hover:bg-accent/15',
        )}
      >
        <IconDisc icon={Beer} accent />
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug text-ink">
            <span className="font-semibold">Dritte Halbzeit</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            Der Report zu Spieltag {day}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-faint" />
      </Link>
    </li>
  )
}

/**
 * **The Saison-Wrapped is out** — the app's own event, dated at its release.
 *
 * A link that **starts the story on arrival**, for the reason the report's
 * companion row does: tapping *Saison-Wrapped* already is the button. It goes
 * as one-shot navigation state, so a refresh of the page lands on the banner
 * instead of refetching a season. Tinted like the companion row, because it
 * is the other row in this feed that leaves the page.
 */
function WrappedRow({
  wrapped,
  leagueId,
  when,
}: {
  wrapped: FeedWrapped
  leagueId: string
  when: ReactNode
}) {
  return (
    <li>
      <Link
        to={`/leagues/${leagueId}/dritte-halbzeit`}
        state={START_WRAPPED_ON_ARRIVAL}
        className="flex w-full items-center gap-3 bg-accent/8 px-4 py-3 text-left transition-colors hover:bg-accent/15"
      >
        <IconDisc icon={Trophy} accent />
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug text-ink">
            <span className="font-semibold">Saison-Wrapped</span> ist da
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            Die Liga bis Spieltag {wrapped.upToDay} · nur bis{' '}
            {weekdayDate(wrapped.closesAt)}
          </span>
        </span>
        {when}
        <ChevronRight size={16} className="shrink-0 text-faint" />
      </Link>
    </li>
  )
}

/**
 * **An article about one of your own players**, from
 * [ligainsider](../../../docs/ligainsider.md) — the one row in this feed that
 * Kickbase knows nothing about.
 *
 * It is a **link**, not a sheet: the article itself is on somebody else's
 * site, and the app's own answer to "show me this" is that player's
 * [News tab](../../pages/PlayerDetailPage.tsx), where the headline sits with
 * the rest of his news and with the way out to the article. A sheet here would
 * be a dialog whose only content is a second way to leave it.
 *
 * ## The mark on the portrait
 *
 * A news row and a transfer row about the same player are the same face in the
 * same place, and at a glance that is one thing twice. So the portrait carries
 * a **mark in its corner** that says what sort of news it is: the article's
 * [category](../ligainsider/NewsCategoryIcon.tsx) as an icon, coloured by
 * whether it is good or bad for whoever owns him — a bandage for
 * *Angeschlagen*, a pulse for *Fit* — and a plain newspaper for a category the
 * app has never seen. It is the row's only ornament: a *lineup-probability*
 * badge on an avatar was tried elsewhere and rejected, and this is
 * deliberately not that — it says what kind of row this is and what the
 * article is about, not how likely the player is to play.
 *
 * The headline leads and the player's name sits under it, because the
 * headline is what is being offered; the face has already said whom it is
 * about. The **category** — *Angeschlagen*, *Fit* — rides at the end of that
 * second line from `sm` up, and is dropped on a phone, where the line is
 * needed for the name and the mark on the portrait already says it.
 */
function NewsRow({
  news,
  leagueId,
  when,
}: {
  news: FeedNews
  leagueId: string
  when: ReactNode
}) {
  return (
    <li>
      <Link
        to={`/leagues/${leagueId}/players/${news.playerId}/news`}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3 text-left',
          'transition-colors hover:bg-surface-2',
        )}
      >
        <span className="relative shrink-0">
          <Avatar src={news.playerImage} name={news.playerName} size={36} />
          <NewsCategoryIcon
            tag={news.tag}
            variant="badge"
            className="absolute -right-1 -bottom-1"
          />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm leading-snug text-ink">
            {news.title}
          </span>
          <span className="mt-0.5 flex items-baseline gap-1.5 text-xs">
            <span className="truncate text-muted">{news.playerName}</span>
            {news.tag !== undefined && (
              <span className="hidden shrink-0 truncate text-faint sm:inline">
                · {news.tag}
              </span>
            )}
          </span>
        </span>

        {when}
      </Link>
    </li>
  )
}

/**
 * **A flip**: one manager bought a player from Kickbase and sold him straight
 * back, and the two feed entries that says are drawn as the one move they
 * were — see [`mergeFlips`](../../api/models.ts).
 *
 * It is the transfer row's shape, because it *is* a transfer row, with three
 * things changed:
 *
 *  - the arrow goes **both ways** and is drawn in the margin's colour rather
 *    than the direction's, since a flip has no direction — what it has is an
 *    outcome;
 *  - the fee line becomes the **round trip**, `2,4 Mio. € → 2,9 Mio. €`, so
 *    both prices are on the row and neither needs the sheet;
 *  - the margin itself sits where it is read with them, signed, green on a
 *    gain and red on a loss, the way every other gain and loss in the app is
 *    coloured.
 *
 * The row says *gehandelt* rather than *gekauft* or *verkauft* — to a screen
 * reader too, which is the only place the whole sentence is spelled out.
 *
 * Tapping opens [the flip sheet](./ActivityDialogs.tsx): the two halves dated,
 * what he made, and both entries' comments in one thread.
 */
function FlipRow({
  flip,
  manager,
  when,
  onOpen,
}: {
  flip: ActivityFlip
  /** The dealing manager from the standings, when the name still resolves. */
  manager: RankedManager | undefined
  when: ReactNode
  onOpen: (row: FeedRow) => void
}) {
  const isGain = flip.margin > 0
  const dealt = `${flip.managerName} hat ${flip.playerName} gehandelt`

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onOpen(flip)
        }}
        className="flex w-full items-stretch text-left transition-colors hover:bg-surface-2"
      >
        {/* The transfer row's flush portrait, unchanged — a flip is a transfer
            to look at, and a second treatment for it would read as a second
            kind of thing. */}
        <span className="flex w-14 shrink-0 self-stretch">
          <Avatar
            src={flip.playerImage}
            name={flip.playerName}
            fill
            className={cn(
              'w-full self-stretch bg-transparent',
              'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
              '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
            )}
          />
        </span>

        <span className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 pl-1">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">
              {flip.playerName}
            </span>
            <span className="nums mt-0.5 flex items-baseline gap-1.5 text-xs">
              <span className="truncate text-muted">
                {money(flip.buyPrice)} → {money(flip.sellPrice)}
              </span>
              <span
                className={cn(
                  'shrink-0 font-semibold',
                  flip.margin === 0 && 'text-faint',
                  flip.margin !== 0 &&
                    (isGain ? 'text-positive' : 'text-negative'),
                )}
              >
                {moneyDelta(flip.margin)}
              </span>
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1" title={dealt}>
            <ArrowRightLeft
              size={16}
              aria-hidden="true"
              className={cn(
                flip.margin === 0 && 'text-faint',
                flip.margin !== 0 &&
                  (isGain ? 'text-positive' : 'text-negative'),
              )}
            />
            <Avatar src={manager?.image} name={flip.managerName} size={28} />
            <span className="sr-only">{dealt}</span>
          </span>

          {when}
        </span>
      </button>
    </li>
  )
}

/**
 * A transfer, drawn like a market listing: the player's cutout flush on the
 * left, his name over the fee, and on the right the manager who dealt — with
 * an arrow that says which way the player went. **Green and rightwards** into
 * the manager's squad on a buy, **red and leftwards** out of it on a sale.
 *
 * ## The fee is not left to speak for itself
 *
 * A price alone says nothing: three million is a steal for one player and a
 * ruinous overpay for another. So the fee line carries **the judgement next to
 * the figure**, the way a [flip](#FlipRow) always has —
 *
 *  - a **purchase** shows what the buyer paid **over or under the market
 *    value standing that day**, red on an *Aufpreis* because it is an instant
 *    paper loss on the squad it lands in, green on a bargain;
 *  - a **sale** shows **what the manager made on the player in the end** —
 *    measured against the purchase price dug out of the league's transfer
 *    history, green on a profit and red on a loss. Only the difference: a
 *    flip row can afford both ends of the round trip because it has no other
 *    fee to print, a sale row cannot.
 *
 * Each costs **one small request per row**, which is a cost the feed used to
 * refuse: both figures lived in the sheet, and a reader had to open every row
 * to learn which of the day's deals were any good. The whole point of a feed
 * is to be read down, so the number that makes a row worth reading belongs on
 * it. See [`PurchaseFee`](#PurchaseFee) and [`SaleFee`](#SaleFee) for what
 * each one asks and what it does when the answer does not come.
 *
 * **Either direction still opens a sheet**, and the two sheets answer the two
 * different questions a transfer raises at length. A purchase was a contest:
 * somebody won the player, and the reader may have been bidding against them.
 * A sale is to Kickbase, so there was no contest — what it raises instead is
 * the spell: the day he was bought, the days he was held, the basis a squad
 * player was dealt out on.
 */
function TransferRow({
  activity,
  leagueId,
  manager,
  when,
  onOpen,
}: {
  activity: Extract<LeagueActivity, { kind: 'transfer' }>
  leagueId: string
  /** The dealing manager from the standings, when the name still resolves. */
  manager: RankedManager | undefined
  when: ReactNode
  onOpen: (row: FeedRow) => void
}) {
  const isBuy = activity.direction === 'bought'
  const Arrow = isBuy ? ArrowRight : ArrowLeft

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onOpen(activity)
        }}
        className="flex w-full items-stretch text-left transition-colors hover:bg-surface-2"
      >
        {/* Flush portrait, the market row's arrangement: the Kickbase cutouts
            are transparent PNGs, so a wash grounds the figure and the inner
            edge is masked to dissolve into the row rather than end on a
            line. */}
        <span className="flex w-14 shrink-0 self-stretch">
          <Avatar
            src={activity.playerImage}
            name={activity.playerName}
            fill
            className={cn(
              'w-full self-stretch bg-transparent',
              'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
              '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
            )}
          />
        </span>

        <span className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 pl-1">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">
              {activity.playerName}
            </span>
            <span className="nums mt-0.5 flex items-baseline gap-1.5 text-xs">
              {isBuy ? (
                <PurchaseFee leagueId={leagueId} activity={activity} />
              ) : (
                <SaleFee
                  leagueId={leagueId}
                  activity={activity}
                  sellerId={manager?.id}
                />
              )}
            </span>
          </span>

          <span
            className="flex shrink-0 items-center gap-1"
            title={`${activity.managerName} ${isBuy ? 'kauft' : 'verkauft'}`}
          >
            <Arrow
              size={16}
              aria-hidden="true"
              className={isBuy ? 'text-positive' : 'text-negative'}
            />
            <Avatar
              src={manager?.image}
              name={activity.managerName}
              size={28}
            />
            <span className="sr-only">
              {activity.managerName} {isBuy ? 'kauft' : 'verkauft'}
            </span>
          </span>

          {when}
        </span>
      </button>
    </li>
  )
}

/**
 * **What a purchase cost over the odds** — the fee, and beside it the distance
 * to the market value that was standing when the deal went through.
 *
 * The figure is Kickbase's own `data.mv` on the single-entry read of the
 * transfer, not one looked up in the player's series: it is exact, it is a
 * small response rather than a year of daily values, and it survives for a
 * transfer older than the year that endpoint serves. See
 * [`useActivityTransferDetail`](../../api/hooks/useActivityDetail.ts).
 *
 * **Colour reads from the buyer's side**, as everywhere else in the app: an
 * *Aufpreis* is red, because paying over the market value is a paper loss the
 * moment the player lands in the squad, and a discount is green. The exact
 * market value is on the row's title, for a reader who wants to check the
 * subtraction.
 *
 * While the request is out, and if it never answers, the row carries the fee
 * alone. Nothing is guessed and no space is reserved — a skeleton the width of
 * a number would make every feed flicker on every load for a line that is an
 * addition to the row, not the row itself.
 */
function PurchaseFee({
  leagueId,
  activity,
}: {
  leagueId: string
  activity: Extract<LeagueActivity, { kind: 'transfer' }>
}) {
  const detail = useActivityTransferDetail(leagueId, activity.id)
  const marketValue = detail.data?.marketValue

  const fee = (
    <span className="truncate text-muted">{money(activity.price)}</span>
  )
  if (marketValue === undefined) return fee

  const premium = activity.price - marketValue

  return (
    <>
      {fee}
      <span
        className={cn(
          'shrink-0 font-semibold',
          premium === 0 && 'text-faint',
          // Inverted against a sale's: over the market value is the bad end of
          // a purchase and the good end of a sale.
          premium > 0 && 'text-negative',
          premium < 0 && 'text-positive',
        )}
        title={`Marktwert ${money(marketValue)} · ${
          premium > 0 ? 'Aufpreis' : premium < 0 ? 'Abschlag' : 'zum Marktwert'
        }`}
      >
        {moneyDelta(premium)}
      </span>
    </>
  )
}

/**
 * **What the manager made on the player in the end** — the sale fee, and the
 * difference beside it.
 *
 * The purchase price is *not* on the row, though it is what the difference is
 * measured from. A row is one line of a list read on a phone: the fee, the
 * verdict, the player's name and the manager all have to fit, and
 * `2,4 Mio. € → 2,9 Mio. €` ahead of the verdict pushes the name into an
 * ellipsis. The number a reader wants at a glance is what the deal *made*; the
 * price he paid is on the row's `title` and spelled out in the sheet.
 *
 * The feed's sale entry names the fee and stops, so the other end comes from
 * the league's transfer history for that player — one request, shared with
 * the player page's Transfers tab and with [the sale
 * sheet](./ActivityDialogs.tsx), paired to the right spell by
 * [`saleLedger`](../../api/models.ts).
 *
 * **Only a player who was actually bought gets a line.** A squad dealt out at
 * league start has no purchase price; Kickbase books the market value of that
 * day as the basis, and reading it needs the player's year of values — a
 * request this row deliberately does not make. So a `granted` spell shows the
 * sale fee alone here, and the sheet, which does fetch the values, is where
 * that profit is stated. The same silence covers a history that has not
 * arrived, or one that holds no purchase by this manager at all.
 */
function SaleFee({
  leagueId,
  activity,
  sellerId,
}: {
  leagueId: string
  activity: Extract<LeagueActivity, { kind: 'transfer' }>
  /** The seller's id where the standings still resolve the name. */
  sellerId: string | undefined
}) {
  // No market-value history passed: see the note above — a granted basis is
  // the sheet's to state, not the row's.
  const transfers = usePlayerTransfers(leagueId, activity.playerId)
  const ledger = saleLedger(
    transfers.data,
    undefined,
    { id: sellerId, name: activity.managerName },
    activity.at,
    activity.price,
  )
  const cost = ledger?.basis === 'paid' ? ledger.cost : undefined
  const profit = cost === undefined ? undefined : ledger?.profit

  if (cost === undefined || profit === undefined) {
    return <span className="truncate text-muted">{money(activity.price)}</span>
  }

  return (
    <>
      <span className="truncate text-muted">{money(activity.price)}</span>
      <span
        className={cn(
          'shrink-0 font-semibold',
          profit === 0 && 'text-faint',
          profit > 0 && 'text-positive',
          profit < 0 && 'text-negative',
        )}
        title={`Gekauft für ${money(cost)} · ${
          profit > 0 ? 'Gewinn' : profit < 0 ? 'Verlust' : 'null auf null'
        }`}
      >
        {moneyDelta(profit)}
      </span>
    </>
  )
}

/**
 * An achievement: the trophy, the name, and — once the detail has answered —
 * what it paid, in green with a plus, because that is the part of an
 * achievement a manager cares about. Nothing is shown while the reward is
 * unknown or zero, rather than a placeholder.
 */
function AchievementRow({
  activity,
  leagueId,
  when,
  onOpen,
}: {
  activity: Extract<LeagueActivity, { kind: 'achievement' }>
  leagueId: string
  when: ReactNode
  onOpen: (row: FeedRow) => void
}) {
  const detail = useAchievement(leagueId, activity.achievementType)
  const reward = detail.data?.reward ?? 0

  return (
    <Row
      leading={<IconDisc icon={Trophy} accent />}
      title={<span className="font-semibold">{activity.title}</span>}
      detail={reward > 0 ? moneyDelta(reward) : undefined}
      tone={reward > 0 ? 'positive' : undefined}
      when={when}
      onClick={() => {
        onOpen(activity)
      }}
    />
  )
}

/* -------------------------------------------------------------------------- */

/**
 * The plain row. With `onClick` it is a button that fills the row — a phone
 * row is a big target and every part of it means the same thing — and without
 * one it is just a row.
 */
function Row({
  leading,
  title,
  detail,
  tone,
  when,
  onClick,
}: {
  leading: ReactNode
  title: ReactNode
  detail?: ReactNode
  tone?: 'positive' | 'negative'
  when: ReactNode
  onClick?: () => void
}) {
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug text-ink">{title}</span>
        {detail !== undefined && (
          <span
            className={cn(
              'nums mt-0.5 block truncate text-xs text-muted',
              tone === 'positive' && 'text-positive',
              tone === 'negative' && 'text-negative',
            )}
          >
            {detail}
          </span>
        )}
      </span>
      {when}
    </>
  )

  const className = 'flex w-full items-center gap-3 px-4 py-3 text-left'

  return (
    <li>
      {onClick === undefined ? (
        <div className={className}>{body}</div>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className={cn(className, 'transition-colors hover:bg-surface-2')}
        >
          {body}
        </button>
      )}
    </li>
  )
}

function IconDisc({
  icon: Icon,
  accent = false,
}: {
  icon: LucideIcon
  accent?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
        accent ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted',
      )}
    >
      <Icon size={16} />
    </span>
  )
}
