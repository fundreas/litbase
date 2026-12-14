import {
  Binoculars,
  Flag,
  FlaskConical,
  Gavel,
  RefreshCw,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useTeamDirectory } from '@/api/hooks/useCompetition'
import { useLeagueDetails } from '@/api/hooks/useLeague'
import { useMarket } from '@/api/hooks/useMarket'
import { useMarketValueChanges } from '@/api/hooks/useMarketValueChanges'
import { isPointcastCompetition } from '@/api/hooks/usePointcast'
import { useRanking } from '@/api/hooks/useRanking'
import { useScoutedPlayers, useScoutedSet } from '@/api/hooks/useScoutedPlayers'
import { useCurrentMatchday, useSeasonFixtures } from '@/api/hooks/useMatchday'
import { useSettledTransfers } from '@/api/hooks/useSettledTransfers'
import { useStartProbabilities } from '@/api/hooks/useStartProbabilities'
import { useStatusReasons } from '@/api/hooks/useStatusReasons'
import {
  fixtureAfter,
  offersReceived,
  ownListingsOf,
  POSITION_LABEL,
  POSITION_NAME,
  type Market,
  type MarketListing,
  type PositionKey,
  type ScheduledMatchday,
  type TeamFixture,
} from '@/api/models'
import { qk } from '@/api/queryKeys'
import {
  listingKey,
  settlementOf,
  purchaseOf,
  type Settlement,
} from '@/api/settlement'
import { useAuth } from '@/auth/useAuth'
import { PageHeading } from '@/components/PageHeading'
import { ManagerListingsTab } from '@/components/market/ManagerListingsTab'
import { MarketRow } from '@/components/market/MarketRow'
import { OfferDialog } from '@/components/market/OfferDialog'
import { OwnListingsTab } from '@/components/market/OwnListingsTab'
import { ScoutedListTab } from '@/components/market/ScoutedListTab'
import { ScoutingLabTab } from '@/components/market/ScoutingLabTab'
import {
  newlyOnMarket,
  onMarketIds,
  scoutedRows,
} from '@/components/market/scoutedList'
import { useScoutedSeen } from '@/components/market/useScoutedSeen'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'
import { Card } from '@/components/ui/Card'
import { CHIP_ROW, FilterChip } from '@/components/ui/FilterChip'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { nowMs } from '@/lib/clock'
import { COUNTDOWN_SECONDS_FROM, kickoff, money } from '@/lib/format'
import { maximumOffer } from '@/lib/offerRules'
import { useHashModal } from '@/lib/useHashModal'
import { useTick } from '@/lib/useTick'

/**
 * How often the countdowns are redrawn, at rest.
 *
 * [`duration()`](../lib/format.ts) shows whole minutes above three, so a
 * per-second tick would re-render twenty rows to change nothing fifty-nine
 * times out of sixty.
 */
const TICK_MS = 10_000

/** …and once a listing is inside its last minutes, when it counts seconds. */
const TICK_FAST_MS = 1_000

/**
 * Switch to the fast tick slightly *before* the seconds appear, so the first
 * one drawn is right. Crossing the boundary on a ten-second tick would
 * otherwise show `2:51` where `3:00` belonged.
 */
const FAST_FROM_SECONDS = COUNTDOWN_SECONDS_FROM + 30

/**
 * **How stale an expired listing may be and still get a reveal.**
 *
 * The page keeps a settling listing on screen because the reader *watched* its
 * clock reach zero. A listing that was already over when the page mounted —
 * opened from a link, come back to after lunch, a response that sat in the
 * cache — was watched by nobody, and resolving it with an animation would be
 * telling a story about something that happened while the screen was dark. So
 * anything more than a minute past zero is simply dropped, which is what the
 * page did with every expired listing before.
 */
const SETTLE_CAPTURE_MS = 60_000

/**
 * One listing the page is holding on screen past its own expiry — a copy of
 * the listing as it stood at zero, under the key that identifies the auction
 * rather than the player.
 *
 * It satisfies [`SettlingListing`](../api/settlement.ts) structurally, so it
 * is handed straight to the matcher.
 */
interface SettlingRow {
  key: string
  /** The player, so the matcher can read it as a `SettlingListing`. */
  id: string
  /** Epoch ms, and definitely a number: nothing without one is captured. */
  expiresAt: number
  listing: MarketListing
}

/**
 * The page's views, as path segments.
 *
 * `market` is the **bare** route (`/leagues/:leagueId/market`), so its value is
 * only ever used to name the view, never appended to a URL.
 */
const VIEWS = {
  market: 'market',
  managers: 'managers',
  scouted: 'scouted',
  lab: 'lab',
  offers: 'offers',
} as const

type View = (typeof VIEWS)[keyof typeof VIEWS]

/**
 * The position chips, left to right. `undefined` is *Alle* — the whole market
 * — and the four that follow are in the order a lineup is read in, which is
 * the order every other list in the app puts them in. The labels come from
 * [`POSITION_LABEL`](../api/models.ts) rather than being spelled out again:
 * *TW ABW MF ANG* is the app's vocabulary, and a market using a second one
 * would be the same four positions under different names.
 */
const POSITION_FILTERS: { key: PositionKey | undefined; label: string }[] = [
  { key: undefined, label: 'Alle' },
  { key: 'gk', label: POSITION_LABEL.gk },
  { key: 'def', label: POSITION_LABEL.def },
  { key: 'mid', label: POSITION_LABEL.mid },
  { key: 'fwd', label: POSITION_LABEL.fwd },
]

/**
 * `?pos=` → the position both buying lists are cut to, or `undefined` for the
 * whole market. Anything else in the slot — a typo, an old link — falls back
 * to *Alle* rather than erroring, the rule every other `?pos=` on the app
 * follows.
 */
function toPositionFilter(raw: string | null): PositionKey | undefined {
  return raw !== null && raw in POSITION_LABEL
    ? (raw as PositionKey)
    : undefined
}

/**
 * The transfer market — **Kickbase's listings, soonest to expire first.**
 *
 * The ordering is the page's argument. A listing settles the moment its
 * countdown reaches zero — to the highest bid standing at that instant, with
 * no second round — so the ones about to close are the only ones you can still
 * do anything about.
 *
 * Every row is two targets: the portrait opens the player, everything else
 * opens the bid dialog. See [`MarketRow`](../components/market/MarketRow.tsx).
 *
 * ## One payload, up to three views
 *
 * The market response holds three different things in one array, and only the
 * first of them belongs in a list ordered by urgency:
 *
 * | View | Segment | What is in it |
 * | ---- | ------- | ------------- |
 * | *Markt* | `market` | Kickbase's own listings — the ones with a clock |
 * | *Manager* | `market/managers` | what the rest of the league is selling, cheapest against the market value first — [`ManagerListingsTab`](../components/market/ManagerListingsTab.tsx) |
 * | *Scouting* | `market/scouted` | your scout list — [`ScoutedListTab`](../components/market/ScoutedListTab.tsx) |
 * | *Lab* | `market/lab` | every player no manager owns, best predicted first — [`ScoutingLabTab`](../components/market/ScoutingLabTab.tsx) |
 * | *Gebote* | `market/offers` | your listings, and the league's bids on them — [`OwnListingsTab`](../components/market/OwnListingsTab.tsx) |
 *
 * A manager's listing has **no expiry at all**: it stands until he withdraws
 * it or takes a bid. Mixed into the market list it could only sort last, a
 * heap at the bottom under rows counting down — the same page telling you to
 * hurry about one listing and nothing at all about the next. Split off, each
 * list gets the ordering its own kind of listing deserves.
 *
 * ## The view is a path segment
 *
 * Switched by a [`BottomTabBar`](../components/ui/BottomTabBar.tsx) like every
 * other multi-view page in the app — the thumb is already down there, and each
 * view is then linkable and survives a refresh. Its *Gebote* tab carries a
 * **badge** counting the bids standing on your listings, which is the one
 * thing on this page that arrives while you are not looking at it and is worth
 * a mark that says so. *Manager* carries none: a listing appearing there is
 * news about the league, not a thing waiting for an answer from you, and a
 * badge that counts everything counts for nothing.
 *
 * **Each tab appears only when its side is inhabited**, and the bar only when
 * two of them are: a tab that opens an empty view is a question with one
 * answer, and a one-tab bar spends a row of screen height offering no choice.
 * A view reached by URL keeps the bar whatever the data says, so a bookmark to
 * a side that has since emptied still has its way back rather than being a
 * dead end.
 */
export function MarketPage() {
  const { league, leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()
  const location = useLocation()
  const view: View = location.pathname.endsWith(`/${VIEWS.offers}`)
    ? VIEWS.offers
    : location.pathname.endsWith(`/${VIEWS.managers}`)
      ? VIEWS.managers
      : location.pathname.endsWith(`/${VIEWS.scouted}`)
        ? VIEWS.scouted
        : location.pathname.endsWith(`/${VIEWS.lab}`)
          ? VIEWS.lab
          : VIEWS.market
  const { data, isPending, isError, error, refetch } = useMarket(leagueId)
  const matchday = useCurrentMatchday(competitionId)
  /* The season's fixtures, keyed by matchday — **not** just the current one.
     Every listing settles at an instant of its own, and the match a buyer
     actually gets is the first one that has not kicked off by then, so each
     row resolves its own opponent against this. Same cache entry as the
     current matchday above: no second request. See {@link fixtureFor}. */
  const seasonFixtures = useSeasonFixtures(competitionId)
  // For `upe` — whether this league lets a bid fall below the market value.
  // Cached ten minutes and already fetched by the events page, so arriving from
  // there costs nothing.
  const details = useLeagueDetails(leagueId)
  const listings = data?.listings
  const marketValueChanges = useMarketValueChanges(leagueId, listings)
  /* The two marks about the coming matchday, for every row of both buying
     views — see [`MarketRow`](../components/market/MarketRow.tsx).

     Neither costs this page a request. The market payload carries `prob`
     itself, and the gaps in it are filled out of `qk.playerDetail`, which the
     24-hour move above has already fetched for every listing. The expected
     points are one static file per competition and matchday, shared with the
     Kader — a manager arriving from his own squad pays for none of it twice. */
  const startProbabilities = useStartProbabilities(leagueId, listings)
  const expected = useExpectedPointsView(matchday.data?.day)
  /* His own club's crest, for the end of each row's name line. The market
     payload names the club (`tid`) and does not picture it, so the crest comes
     from the season's table — one request, cached ten minutes, and the same
     cache entry the league table, the club pages and the Spieltag already
     read. A club the current table does not hold simply has no crest, which is
     how every other consumer of the directory treats it. */
  const teams = useTeamDirectory(competitionId)
  /* The viewer's scout list, for the mark beside a marked player's name —
     one request for the page, cached ten minutes and written straight by the
     toggle on a player's own page, so coming back from marking somebody finds
     the list already right. A failure draws no marks and says nothing: the
     page is about what is for sale, not about this. */
  const scouted = useScoutedSet(leagueId)
  /* **The scout list as rows**, for the view of its own below — the same
     query the marks above read, so the tab costs the page nothing it was not
     already fetching. The listings are joined onto it here because this is
     where both halves are: the scout payload says *that* a marked player is
     listed and never on what terms. */
  const scoutedList = useScoutedPlayers(leagueId)
  const hasScoutList = scoutedList.data !== undefined
  /* **Why an unavailable player is unavailable**, in Kickbase's own words —
     the tooltip on the red mark the rows now carry. The market payload says
     *that* someone is out (`st`) and never why, so the reason comes off the
     player detail, and only for the listings that are actually marked: a
     market of twenty fit players costs zero requests, and the handful it does
     fetch are the very cache entries the 24-hour move has already asked for. */
  const statusReasons = useStatusReasons(leagueId, listings)

  /* **Which position the two buying lists are cut to**, in the query string
     rather than in component state — the rule the ranking, the season list
     and the matchday all follow. *Stürmer auf dem Markt* is a thing worth
     linking to, it survives a refresh, and it rides along when the bottom bar
     switches between *Markt* and *Manager*: the question "who is available at
     the back" does not change because the seller does. */
  const [searchParams, setSearchParams] = useSearchParams()
  const position = toPositionFilter(searchParams.get('pos'))

  /**
   * **Listings whose clock has run out and whose row has not left yet.**
   *
   * A snapshot, not a filter over the payload, and that is the whole trick.
   * Kickbase settles a listing at zero and the market is re-read every thirty
   * seconds, so the settled listing is simply **absent** from the next
   * response — a row driven by the payload would vanish in the middle of its
   * own reveal. The page therefore copies the listing out the moment its
   * countdown reaches zero and renders *that* until the row says it has gone.
   *
   * Keyed by player **and expiry** ({@link listingKey}): a player Kickbase
   * lists again while his last auction is still resolving arrives with a new
   * expiry, and that is a new listing, shown as a live row beside the
   * departing one.
   */
  const [settling, setSettling] = useState<SettlingRow[]>([])

  // The list is sorted by expiry, so the first listing that has one is the
  // soonest — no scan needed. Everything speeds up together: one interval
  // serves the page, and only the closing row is changing anyway.
  const soonestExpiry = listings?.find(
    (listing) => listing.expiresAt !== undefined,
  )?.expiresAt
  const isClosing =
    (soonestExpiry !== undefined &&
      soonestExpiry - nowMs() < FAST_FROM_SECONDS * 1000) ||
    // A row that has reached zero is on the second hand too: the capture
    // below and the settlement timeout are both measured against this clock,
    // and at ten seconds a reveal would arrive whenever it felt like it.
    settling.length > 0
  // Only the views that show Kickbase's listings count down: the other two
  // hold listings with no expiry at all, and a clock nothing reads is a
  // re-render a second.
  const now = useTick(
    view !== VIEWS.market && view !== VIEWS.scouted && view !== VIEWS.lab
      ? null
      : isClosing
        ? TICK_FAST_MS
        : TICK_MS,
  )

  /**
   * Which listing's bid dialog is open — `#offer:<playerId>`, so the back
   * gesture closes it and a refresh under it reopens it on the same player.
   * See [`useHashModal`](../lib/useHashModal.ts).
   *
   * The hash carries the id, not the listing: the market refetches every half
   * minute, and the dialog has to keep showing the *current* offer state of
   * the player it was opened for rather than a snapshot from whenever it was
   * tapped. A player whose listing has since expired is no longer in the list,
   * and the dialog then stays shut rather than bidding into a closed auction.
   */
  const offer = useHashModal('offer')

  /**
   * **Auctions whose row has already left.** Keys, never pruned — a departed
   * listing may still be in the payload for up to half a minute, and without
   * this it would be captured straight back into {@link settling}. A
   * relisting is a different key and is unaffected.
   */
  const [departed, setDeparted] = useState<ReadonlySet<string>>(new Set())

  /**
   * **The live market**: everything whose clock is still running, plus every
   * listing that has no clock at all.
   *
   * The cut is at **zero, not at the row's departure**. From the instant a
   * countdown reaches zero the listing is settled — no bid, no change of bid
   * and no second look is possible — so it stops counting towards the
   * position counts, the tab bar and the "nach Geboten" total immediately,
   * while its row is still on screen resolving.
   */
  const live = (listings ?? []).filter(
    (listing) => listing.expiresAt === undefined || listing.expiresAt > now,
  )

  /* **The scout list, with each player's listing joined on.** Built from the
     live listings rather than the raw payload, so a marked player whose
     auction has just closed stops carrying a price and a clock that have
     stopped meaning anything.

     Rebuilt every render and deliberately not memoised: a scout list is a
     handful of entries by construction — it is the players one manager has
     picked out by hand — and a Map over twenty listings is cheaper than the
     dependency array that would keep it. */
  const scoutRows = scoutedRows(scoutedList.data ?? [], live)
  /* **Who has turned up on the market since this list was last opened** —
     measured against what was listed then, kept in this browser because
     nothing on Kickbase's side records when anybody last looked at anything.
     See [`useScoutedSeen`](../components/market/useScoutedSeen.ts). */
  const { seen, remember } = useScoutedSeen(leagueId)
  const newIds = new Set(newlyOnMarket(scoutRows, seen))
  const isOnScoutList = view === VIEWS.scouted
  /* Looking *is* the acknowledgement, and it happens on arrival rather than
     on leaving: a reader who opens the list and closes the app has been told,
     and a badge still standing next time would be telling them again. The
     gold edges on the rows do not move — `seen` is read once, when the page
     mounts, and `remember` writes past it. */
  const listedNow = onMarketIds(scoutRows).join(',')
  useEffect(() => {
    if (!isOnScoutList || !hasScoutList) return
    remember(listedNow === '' ? [] : listedNow.split(','))
  }, [isOnScoutList, hasScoutList, listedNow, remember])

  /* **The capture**, and it happens during the render that first sees the
     clock at zero rather than in an effect afterwards. The listing is only
     *in* this render's payload — the next poll will not carry it — so copying
     it here is what makes the snapshot possible at all, and React's own
     adjust-state-while-rendering is the shape for exactly this: a value
     derived from props that has to outlive them. It settles in one extra
     render, because the keys it just took are what the guard reads.

     Nothing is removed here — a row leaves by saying so, below — and nothing
     is captured twice, nor captured back after it has left. */
  const captured = (listings ?? []).filter(
    (listing) =>
      listing.seller === undefined &&
      listing.expiresAt !== undefined &&
      listing.expiresAt <= now &&
      now - listing.expiresAt < SETTLE_CAPTURE_MS &&
      !departed.has(listingKey(listing)) &&
      !settling.some((row) => row.key === listingKey(listing)),
  )
  if (captured.length > 0) {
    setSettling([
      ...settling,
      ...captured.map((listing) => ({
        key: listingKey(listing),
        id: listing.id,
        expiresAt: listing.expiresAt as number,
        listing,
      })),
    ])
  }

  /* **Who won them.** One query for the whole page, polled every three seconds
     and only while something is actually settling — see
     [`useSettledTransfers`](../api/hooks/useSettledTransfers.ts). Every row
     reads the same answer, so four listings closing together cost one
     request. */
  const settled = useSettledTransfers(leagueId, {
    enabled: settling.length > 0,
  })
  const transfers = settled.data

  /* The standings, for the buyer's face and for the viewer's own name — the
     feed names managers by display name and carries no picture, exactly as on
     the [activity feed](../components/events/ActivityFeed.tsx), which resolves
     them the same way. Held back until something is about to settle: the
     market page has no other use for the table, and `enabled` leaves whatever
     is already cached in place. Warming it from `isClosing` rather than from
     the first expiry means the faces are there when the reveal needs them. */
  /* …and on the scout list, where a row's owner arrives as a **name** and
     nothing else — the scout payload carries no owner id — so the standings
     are the only way to put a face to it. */
  const ranking = useRanking(leagueId, {
    enabled: isClosing || view === VIEWS.scouted,
  })
  const managersByName = useMemo(
    () => new Map((ranking.data?.managers ?? []).map((m) => [m.name, m])),
    [ranking.data],
  )
  const viewerName = ranking.data?.managers.find((m) => m.id === user?.id)?.name

  const settlements = new Map<string, Settlement>(
    settling.map((row) => [row.key, settlementOf(row, transfers ?? [], now)]),
  )

  const depart = (key: string) => {
    setDeparted((gone) => (gone.has(key) ? gone : new Set(gone).add(key)))
    setSettling((rows) => rows.filter((row) => row.key !== key))
  }

  /* **A settled transfer is news the rest of the app has not heard.** The feed
     has just gained an entry nobody asked it to refetch, and if the winner was
     the viewer, their budget is lighter and their squad a player heavier —
     both read from queries that would otherwise sit on a two-minute
     staleTime. Keyed on the winners themselves, so each one is announced once;
     `transfers` is structurally shared by React Query, so an unchanged poll
     does not re-run this. */
  const winners = useMemo(
    () =>
      settling
        .map((row) => ({
          key: row.key,
          purchase: purchaseOf(row, transfers ?? []),
        }))
        .filter((won) => won.purchase !== undefined),
    [settling, transfers],
  )
  const queryClient = useQueryClient()
  const announced = useRef<Set<string>>(new Set())
  useEffect(() => {
    for (const won of winners) {
      if (announced.current.has(won.key)) continue
      announced.current.add(won.key)
      void queryClient.invalidateQueries({ queryKey: qk.activities(leagueId) })
      if (won.purchase?.buyerName === viewerName && viewerName !== undefined) {
        void queryClient.invalidateQueries({ queryKey: qk.leagueMe(leagueId) })
        void queryClient.invalidateQueries({ queryKey: qk.squad(leagueId) })
      }
    }
  }, [winners, queryClient, leagueId, viewerName])

  // What every standing bid would cost together, if every one of them won.
  const committed = live.reduce(
    (total, listing) => total + (listing.ownOffer ?? 0),
    0,
  )
  // …and how far the sum of them is allowed to go: budget plus 33 % of team
  // value. Kickbase enforces this on the *total*, not per bid.
  const ceiling = maximumOffer({
    allowsUnderpay: details.data?.allowsUnderpay,
    budget: league.budget,
    teamValue: data?.teamValue,
    committedElsewhere: 0,
  })
  const afterOffers = league.budget - committed

  /**
   * The payload cut three ways: **Kickbase's**, **another manager's**, and
   * **yours**.
   *
   * A listing names its seller (`u`) or has none at all, and the signed-in
   * manager's id is on the session, so all three need nothing fetched. Each
   * one is a view, and an empty one is a tab that does not appear.
   */
  const houseListings = live.filter((listing) => listing.seller === undefined)
  const managerListings = live.filter(
    (listing) => listing.seller !== undefined && listing.seller.id !== user?.id,
  )
  const ownListings = ownListingsOf(live, user?.id)
  /* The cut itself, applied **after** the three-way split and never to the
     hooks above: those are keyed by the whole payload, so narrowing to one
     position changes what is drawn and not what is fetched — switching chips
     costs no request and nothing on screen reloads. The tabs keep counting
     the unfiltered lists, so a filter that empties a side does not take its
     tab away under the thumb that is about to use it. */
  /* **The rows the Markt view draws**: what is still running, and above it
     what is settling. The list is ordered by expiry and a settled listing's
     expiry is in the past, so sorting is all it takes to put each resolving
     row back where its reader last saw it — at the top of the first group,
     which is where the soonest listing has always been. The position filter
     applies to both, or a chip would make a row disappear mid-reveal. */
  const shownHouse = atPosition(
    [...settling.map((row) => row.listing), ...houseListings].sort(
      (a, b) =>
        (a.expiresAt ?? Number.POSITIVE_INFINITY) -
        (b.expiresAt ?? Number.POSITIVE_INFINITY),
    ),
    position,
  )
  const shownManager = atPosition(managerListings, position)
  /* The same count the [shell's notice](../components/layout/OfferNotice.tsx)
     announces, from the same function — the badge on this bar and the row
     under the header are two views of one figure and must not disagree. */
  const received = offersReceived(live, user?.id).length

  /* What the `#offer:` hash names, resolved against the listings you can
     actually bid on — Kickbase's and the league's. A stale URL naming a player
     of your own opens nothing rather than a bid dialog for a bid Kickbase
     would refuse. */
  const selected =
    [...houseListings, ...managerListings].find(
      (listing) => listing.id === offer.id,
    ) ?? null

  const base = `/leagues/${leagueId}/${VIEWS.market}`
  /* Each side of the payload earns its tab by having something in it — or by
     being the view you are on, so a link to a side that has since emptied
     keeps its way back instead of becoming a dead end. The order is fixed and
     the optional tabs are inserted in it rather than appended, because it is
     the order of the market itself: the house, the league, then you. */
  const tabs: BottomTab[] = [
    { value: VIEWS.market, label: 'Markt', icon: Store, to: base },
    ...(managerListings.length > 0 || view === VIEWS.managers
      ? [
          {
            value: VIEWS.managers,
            label: 'Manager',
            icon: Users,
            to: `${base}/${VIEWS.managers}`,
          },
        ]
      : []),
    /* **The scout list earns its tab by not being empty**, and by nothing
       else: an empty one is not an empty state here but no tab at all, which
       is the rule the other two optional tabs already follow. A manager who
       has never scouted anybody is shown a market with three views, as
       before. */
    ...(scoutRows.length > 0 || view === VIEWS.scouted
      ? [
          {
            value: VIEWS.scouted,
            label: 'Scouting',
            icon: Binoculars,
            to: `${base}/${VIEWS.scouted}`,
            // The one thing on this list that happens while you are not
            // looking: a player you are watching has gone up for sale. It is
            // cleared by opening the list, which is the only acknowledgement
            // a watchlist needs.
            badge: newIds.size,
          },
        ]
      : []),
    /* **The Lab is there wherever the pointcast is** — the Bundesliga — and
       not on the strength of a payload: the pool of free players is never
       empty, so there is no "inhabited" to wait for. Elsewhere it is not
       drawn, since the one thing it sorts by does not exist there; a URL that
       reaches it anyway keeps the tab and gets told why. */
    ...(isPointcastCompetition(competitionId) || view === VIEWS.lab
      ? [
          {
            value: VIEWS.lab,
            label: 'Lab',
            icon: FlaskConical,
            to: `${base}/${VIEWS.lab}`,
          },
        ]
      : []),
    ...(ownListings.length > 0 || view === VIEWS.offers
      ? [
          {
            value: VIEWS.offers,
            label: 'Gebote',
            icon: Gavel,
            to: `${base}/${VIEWS.offers}`,
            // Bids from other managers, on players of yours. The count is the
            // whole reason to go and look, and it lands without anything on
            // screen moving.
            badge: received,
          },
        ]
      : []),
  ]
  /**
   * **The position chips**, over whichever buying list is on screen.
   *
   * The market is the one list in the app you read looking for a *slot* — the
   * question is almost never "who is cheap" but "who is cheap **at the
   * back**", and twenty rows of mixed positions make that a scan rather than
   * a glance. One row of five chips answers it, and it is the same control,
   * in the same place, as the [player
   * ranking's](../components/ranking/PlayerRankingTab.tsx).
   *
   * **Not on *Gebote***: those are your own players, you already know what
   * they play, and the tab is about the bids standing on them rather than
   * about finding somebody.
   *
   * It scrolls sideways with [`CHIP_ROW`](../components/ui/FilterChip.tsx) —
   * five short labels fit a phone, but the class list is what keeps the
   * gesture off the app's back-navigation if they ever do not.
   */
  const chips =
    view === VIEWS.offers ||
    view === VIEWS.scouted ||
    view === VIEWS.lab ? null : (
      <div className={CHIP_ROW} role="group" aria-label="Position">
        {POSITION_FILTERS.map((filter) => (
          <FilterChip
            key={filter.key ?? 'all'}
            isActive={position === filter.key}
            onClick={() => {
              setSearchParams(
                (params) => {
                  // *Alle* is the page's own state and is **not** written to
                  // the URL: a parameter naming the absence of a filter is
                  // noise in a link somebody shares.
                  if (filter.key === undefined) params.delete('pos')
                  else params.set('pos', filter.key)
                  return params
                },
                // The chips are a filter, not a destination: twenty taps
                // through them should leave one entry behind, so that `back`
                // means "off the market" rather than "the previous chip".
                { replace: true },
              )
            }}
          >
            {filter.label}
          </FilterChip>
        ))}
      </div>
    )

  const bar =
    tabs.length > 1 ? (
      <BottomTabBar tabs={tabs} active={view} ariaLabel="Marktansicht" />
    ) : null

  const heading = (
    <PageHeading
      title="Transfermarkt"
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2">
          <span>
            Budget <span className="nums">{money(league.budget)}</span>
          </span>
          {/* What is left **if every standing bid wins**, and nothing else on
              the page adds them up. Kickbase counts them all against one
              ceiling — budget plus 33 % of team value — so the three colours
              are three different situations: inside the budget (accent),
              borrowing, which is allowed (amber), and past the ceiling, where
              the next bid is refused outright (red). The last is reachable
              without doing anything: the nightly recalculation moves both team
              value and the ceiling under bids already standing. */}
          {committed > 0 && (
            <span
              className={
                ceiling !== undefined && committed > ceiling
                  ? 'text-negative'
                  : afterOffers < 0
                    ? 'text-warning'
                    : 'text-accent'
              }
              title="Budget, wenn alle offenen Gebote angenommen werden"
            >
              nach Geboten <span className="nums">{money(afterOffers)}</span>
            </span>
          )}
        </span>
      }
    />
  )

  /* The bid dialog, for both views that open one — the buying lists and the
     Lab. Built here, ahead of the branches, because the Lab returns before
     the market has landed: `selected` is resolved against listings that only
     exist once it has, so `teamValue` is never read from a market in flight. */
  const dialog =
    selected === null ? null : (
      // Keyed by player: the dialog seeds its amount once, at mount, so a
      // fresh component per listing is what keeps a background refetch from
      // overwriting a half-typed figure.
      <OfferDialog
        key={selected.id}
        listing={selected}
        leagueId={leagueId}
        rules={{
          allowsUnderpay: details.data?.allowsUnderpay,
          budget: league.budget,
          teamValue: data?.teamValue,
          // This listing's own bid is **not** committed: re-bidding on the
          // same player replaces the standing offer rather than adding a
          // second one.
          committedElsewhere: committed - (selected.ownOffer ?? 0),
        }}
        marketValueChange={marketValueChanges.get(selected.id)}
        onClose={offer.close}
      />
    )

  /* **The scout list is the one view that returns before the market has
     landed** — and before it has failed. Its own query is what it is built
     from; the listings are a **join** that fills in a price and a clock where
     there is one. A market still in flight is therefore a scout list with
     three figures missing rather than a skeleton, and a market that 404s is a
     scout list that still says who owns whom. */
  if (view === VIEWS.scouted) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <ScoutedListTab
          rows={scoutRows}
          leagueId={leagueId}
          teams={teams.data}
          managersByName={managersByName}
          newIds={newIds}
          now={now}
          isPending={scoutedList.isPending}
          error={scoutedList.error}
          onRetry={() => {
            void scoutedList.refetch()
          }}
        />
        {bar}
      </div>
    )
  }

  /* **The Lab returns early too**, for the scout list's reason: what it is
     built from is the pointcast and the league's squads, and the market is a
     join that lights up the rows Kickbase has listed. A market in flight is a
     Lab whose highlights arrive a moment later. */
  if (view === VIEWS.lab) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <ScoutingLabTab
          leagueId={leagueId}
          competitionId={competitionId}
          day={matchday.data?.day}
          isDayPending={matchday.isPending}
          listings={houseListings}
          isMarketPending={isPending}
          marketError={error}
          onMarketRetry={() => {
            void refetch()
          }}
          teams={teams.data}
          matchdays={seasonFixtures.data}
          now={now}
          onOffer={offer.open}
        />
        {dialog}
        {bar}
      </div>
    )
  }

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        {/* Inside the card the rows will land in, the way the
            [feed](../components/events/ActivityFeed.tsx) waits: the shape on
            screen does not change when the listings arrive, only its
            contents. */}
        <Card className="p-3">
          <SkeletonList rows={8} />
        </Card>
        {bar}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <ErrorState
          error={error}
          onRetry={() => {
            void refetch()
          }}
        />
        {bar}
      </div>
    )
  }

  /* The seller's view is the whole page, so it returns before the buying side
     is built: no list of twenty rows to make, and the `#offer:` dialog — which
     is a bid of one's own, opened from a market row — has no business here. */
  if (view === VIEWS.offers) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <OwnListingsTab listings={ownListings} leagueId={leagueId} />
        {bar}
      </div>
    )
  }

  /* The list this view is: the league's, or Kickbase's — and the one you are
     not on is never built, since an unchosen branch of a ternary is never
     evaluated. Both are the buying side and both hand their rows to the
     `#offer:` dialog below: a bid on a manager's listing is the same bid,
     seeded the same way and counted against the same ceiling. */
  const emptied =
    position !== undefined &&
    (view === VIEWS.managers
      ? managerListings.length > 0 && shownManager.length === 0
      : houseListings.length + settling.length > 0 && shownHouse.length === 0)

  const buying = emptied ? (
    /* **The filter emptied the list, and the list was not empty.** Said in
       its own words rather than with the "Kickbase stellt laufend neue Spieler
       ein" below it, which would be an answer to a question nobody asked: the
       market is full, it simply holds nobody at this position, and the way
       out is the chip row directly above. */
    <EmptyState
      icon={<Store size={22} />}
      title={`Kein ${POSITION_NAME[position]} im Angebot`}
      description="Auf dieser Position steht gerade niemand zum Verkauf — tippe auf Alle, um den ganzen Markt zu sehen."
    />
  ) : view === VIEWS.managers ? (
    <ManagerListingsTab
      listings={shownManager}
      leagueId={leagueId}
      matchdays={seasonFixtures.data}
      teams={teams.data}
      startProbabilities={startProbabilities}
      expected={expected}
      scouted={scouted}
      statusReasons={statusReasons}
      onOffer={offer.open}
    />
  ) : shownHouse.length === 0 ? (
    <EmptyState
      icon={<Store size={22} />}
      title="Keine Spieler auf dem Markt"
      description="Kickbase stellt laufend neue Spieler ein — schau später wieder vorbei."
    />
  ) : (
    /* **A card per group, rows flush inside it** — the shape the
         [activity feed](../components/events/ActivityFeed.tsx) has, cut where
         the clock cuts the market. Inside a card a hairline between neighbours
         replaces the 8px of page that used to show through; between two cards
         the moment that divides them is named on a rule of its own, outside
         either of them.

         **The card is what makes a group a group.** It opens *and closes* — a
         rounded bottom edge under the last listing before the kick-off — so a
         set is seen as a set rather than inferred from a band drawn across a
         list that never ends. A separator that ran wall to wall inside one
         card read as a table's section row, which is a different thing
         entirely: these are independent blocks with a line between them.

         `overflow-hidden` on the card, not the rows: the first and last rows
         are clipped to its corners, which is what lets a row carry a
         full-bleed portrait and no rounding of its own. */
    <div className="flex flex-col gap-2">
      {groupByMilestone(data, shownHouse, now).map((group) => (
        <Fragment
          key={
            group.milestone === undefined
              ? 'open'
              : `${group.milestone.label}-${String(group.milestone.at)}`
          }
        >
          {group.milestone !== undefined && (
            <Milestone milestone={group.milestone} />
          )}
          {group.listings.length > 0 && (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {group.listings.map((listing) => {
                  /* Keyed by the auction rather than the player, so the row
                     resolving a settled listing and a fresh listing of the
                     same man can stand side by side without React reusing
                     one for the other. */
                  const key = listingKey(listing)
                  const settlement = settlements.get(key)
                  const buyerName =
                    settlement?.status === 'bought'
                      ? settlement.buyerName
                      : undefined
                  return (
                    <MarketRow
                      key={key}
                      listing={listing}
                      leagueId={leagueId}
                      {...fixtureFor(seasonFixtures.data, listing, now)}
                      team={teams.data?.get(listing.teamId)}
                      marketValueChange={marketValueChanges.get(listing.id)}
                      startProbability={startProbabilities.get(listing.id)}
                      expectedPoints={expected.entry(listing.id)}
                      isScouted={scouted.has(listing.id)}
                      statusReason={statusReasons.get(listing.id)}
                      now={now}
                      settlement={settlement}
                      buyer={
                        buyerName === undefined
                          ? undefined
                          : managersByName.get(buyerName)
                      }
                      isViewerBuyer={
                        buyerName !== undefined && buyerName === viewerName
                      }
                      onOffer={() => {
                        offer.open(listing.id)
                      }}
                      onLeft={() => {
                        depart(key)
                      }}
                    />
                  )
                })}
              </ul>
            </Card>
          )}
        </Fragment>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {heading}

      {chips}

      {buying}

      {dialog}

      {bar}
    </div>
  )
}

/**
 * **The fixture a listing is bought for**, and which matchday that is.
 *
 * Not the current matchday: a listing settles at its own instant, and from the
 * matchday's first kick-off onwards a transfer no longer delivers into it — a
 * bid won on Saturday evening hands you a player whose match this weekend has
 * already been played without him. So the opponent a row shows is the first
 * matchday's that has **not** started when the listing expires, which on a
 * matchday afternoon means the rows below the *Anpfiff* rule name a different
 * club from the rows above it. That split is the point, and the rule is where
 * it becomes visible.
 *
 * A listing with no expiry on the wire is measured against the clock instead —
 * the same reading a manager's listing gets, since "whenever it settles" is
 * the best that can be said of it.
 *
 * Spread straight into the row, which is why the keys are its prop names.
 */
function fixtureFor(
  matchdays: ScheduledMatchday[] | undefined,
  listing: MarketListing,
  now: number,
): { fixture: TeamFixture | undefined; fixtureDay: number | undefined } {
  const upcoming = fixtureAfter(
    matchdays,
    listing.teamId,
    listing.expiresAt ?? now,
  )
  return { fixture: upcoming?.fixture, fixtureDay: upcoming?.matchday.day }
}

/** A moment the list is cut at, and what happens then. */
interface Milestone {
  kind: 'milestone'
  at: number
  label: string
  icon: LucideIcon
}

/**
 * One group of listings: everything that settles before the next thing to
 * happen, and the moment that opened the group.
 *
 * `milestone` is `undefined` on the **first** group only — the listings
 * settling before anything at all changes. A group with a milestone and no
 * listings is a moment that falls after every listing on the page, and draws
 * as a separator with nothing under it.
 */
interface ListingGroup {
  /** What happened just before these listings. `undefined` for the first. */
  milestone?: Milestone
  listings: MarketListing[]
}

/**
 * Cut the list where the two things that change a listing's worth happen.
 *
 * The list is ordered by expiry, which makes it a timeline — so the nightly
 * market-value recalculation and the matchday's first kick-off cut it into
 * groups, and every row's group says whether it settles before or after them.
 * Both matter to a bid: a listing closing after the recalculation is settled
 * against a value nobody knows yet, and one closing after kick-off is a player
 * who may already have played the matchday you were buying him for.
 *
 * **Groups rather than one list with rules in it.** Each group is drawn as its
 * own card, so it opens and *closes* — the last listing before a kick-off has
 * a rounded bottom edge, which is what makes the set read as a set. See
 * {@link Milestone} for the separator between two of them.
 *
 * A milestone already past is dropped rather than drawn at the top, where it
 * would be a line about nothing. Only the *Markt* view's listings are cut this
 * way, and every one of them has an expiry; the `Infinity` fallback stands for
 * the wire sending a listing without one, which lands it below every rule —
 * correct, since nothing is known to settle it.
 */
function groupByMilestone(
  market: Market,
  /** The listings to cut — the *Markt* view's, not the whole payload. */
  listings: MarketListing[],
  now: number,
): ListingGroup[] {
  // How far out the rules are worth drawing: the last listing that has an
  // expiry at all. Beyond it there is nothing left to divide.
  const horizon = listings.reduce(
    (latest, listing) => Math.max(latest, listing.expiresAt ?? 0),
    0,
  )

  const pending: Milestone[] = [
    ...marketValueMilestones(market.marketValueUpdateAt, horizon),
    market.matchdayStartAt === undefined
      ? undefined
      : {
          kind: 'milestone' as const,
          at: market.matchdayStartAt,
          label:
            market.day === undefined
              ? 'Anpfiff'
              : `Anpfiff ${String(market.day)}. Spieltag`,
          icon: Flag,
        },
  ]
    .filter((milestone) => milestone !== undefined)
    .filter((milestone) => milestone.at > now)
    .sort((a, b) => a.at - b.at)

  const groups: ListingGroup[] = []
  // The listings before anything happens. Dropped at the end if the first
  // milestone is already due — which is the market at five to eight in the
  // evening, every listing on the page settling after tonight's recalculation.
  let current: ListingGroup = { listings: [] }
  let next = pending.shift()

  for (const listing of listings) {
    const expiry = listing.expiresAt ?? Number.POSITIVE_INFINITY
    while (next !== undefined && next.at <= expiry) {
      groups.push(current)
      current = { milestone: next, listings: [] }
      next = pending.shift()
    }
    current.listings.push(listing)
  }
  groups.push(current)

  // Anything left falls after every listing on the page: a separator, and
  // nothing under it. Worth drawing — "nothing here survives tonight" is a
  // thing to know before bidding.
  while (next !== undefined) {
    groups.push({ milestone: next, listings: [] })
    next = pending.shift()
  }

  return groups.filter(
    (group) => group.milestone !== undefined || group.listings.length > 0,
  )
}

/** The recalculation runs **nightly**; the response names only the next one. */
const MARKET_VALUE_PERIOD_MS = 24 * 60 * 60_000

/** Enough for any listing the market holds, and a stop against a bad `mvud`. */
const MAX_MARKET_VALUE_MILESTONES = 7

/**
 * Every recalculation between now and the last listing's expiry — not just the
 * one the response names.
 *
 * A listing can run two and a half days, which is **three** recalculations, and
 * a row sitting after the second is worth a different amount of caution than
 * one sitting after the first. `mvud` gives only the next; the rest follow at a
 * day's spacing, which is what the field has been observed to do (20:00 UTC,
 * every night).
 */
function marketValueMilestones(
  first: number | undefined,
  horizon: number,
): Milestone[] {
  if (first === undefined) return []

  const milestones: Milestone[] = []
  for (
    let at = first;
    at <= horizon && milestones.length < MAX_MARKET_VALUE_MILESTONES;
    at += MARKET_VALUE_PERIOD_MS
  ) {
    milestones.push({
      kind: 'milestone',
      at,
      label: 'Neue Marktwerte',
      icon: RefreshCw,
    })
  }
  // The first one always earns its line, even when every listing settles
  // before it: "nothing here survives tonight" is worth saying too.
  return milestones.length > 0
    ? milestones
    : [
        {
          kind: 'milestone',
          at: first,
          label: 'Neue Marktwerte',
          icon: RefreshCw,
        },
      ]
}

/**
 * The cut itself: a **rule between two cards**, with the moment named in its
 * gap.
 *
 * It sits *outside* the groups, on the page rather than in a card, and that is
 * the whole of the reasoning. Drawn inside one long card it became a band
 * running from one border to the other — a table's section heading, which says
 * "the list continues, in a new section". What happens here is stronger than
 * that: the listings above it settle under one set of facts and the ones below
 * under another, so they are separate blocks, and the line between them belongs
 * to neither.
 *
 * The time rides in the label, not at the right edge: there is no card here to
 * give it a column, and a figure floated to the far side of an empty rule reads
 * as unrelated to the words at the middle of it.
 */
function Milestone({ milestone }: { milestone: Milestone }) {
  const Icon = milestone.icon

  return (
    <div className="flex items-center gap-2 px-1 py-1">
      <span className="h-px flex-1 bg-line" />
      <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">
        <Icon size={12} aria-hidden="true" className="shrink-0" />
        {milestone.label}
        <span className="nums font-normal text-faint">
          {kickoff(new Date(milestone.at).toISOString())}
        </span>
      </span>
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

/**
 * One position's worth of a list, or the whole of it when nothing is
 * selected.
 *
 * Applied to the already-split lists rather than to the payload, so the three
 * sides of the market keep counting themselves honestly: a filter is about
 * what is *drawn*, and a tab that vanished because no goalkeeper happened to
 * be on the market would be the page losing a view over a chip.
 */
function atPosition(
  listings: MarketListing[],
  position: PositionKey | undefined,
): MarketListing[] {
  if (position === undefined) return listings
  return listings.filter((listing) => listing.position === position)
}
