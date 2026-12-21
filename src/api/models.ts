/**
 * Readable domain models.
 *
 * The query hooks map the abbreviated wire DTOs from `types.ts` into these, so
 * components only ever see spelled-out names. When you add an endpoint, add its
 * model here and map it in the hook — don't leak raw keys into the UI.
 *
 * The four predicates that ask *what time is it* — {@link matchdayState},
 * {@link liveMatchday}, {@link fixtureState} and {@link duelPlayerStatus} —
 * read [`nowMs()`](../lib/clock.ts) rather than `Date.now()`, and each still
 * takes `now` as a parameter. That is what lets the
 * [live development profile](../dev/simulation.ts) put the whole app inside a
 * matchday, and what will let tests pin it there without mocking globals.
 */

import {
  ACTIVITY_TYPE,
  GAME_PLAY_MODE,
  MARKET_VALUE_TREND,
  MATCH_EVENT,
  PLAYER_AVAILABILITY,
  PLAYER_POSITION,
  TRANSFER_TYPE,
  type ActivityDetailResponse,
  type ActivityTransferDetailData,
  type PlayerTransferItem,
  type ScoutedPlayersResponse,
} from '@/api/types'
import { nowMs } from '@/lib/clock'

export type MarketValueTrend = 'up' | 'down' | 'flat'

export function toTrend(value: number | undefined): MarketValueTrend {
  switch (value) {
    case MARKET_VALUE_TREND.UP:
      return 'up'
    case MARKET_VALUE_TREND.DOWN:
      return 'down'
    default:
      return 'flat'
  }
}

export type PositionKey = 'gk' | 'def' | 'mid' | 'fwd'

const POSITION_BY_CODE: Record<number, PositionKey> = {
  [PLAYER_POSITION.GOALKEEPER]: 'gk',
  [PLAYER_POSITION.DEFENDER]: 'def',
  [PLAYER_POSITION.MIDFIELDER]: 'mid',
  [PLAYER_POSITION.FORWARD]: 'fwd',
}

export const POSITION_LABEL: Record<PositionKey, string> = {
  gk: 'TW',
  def: 'ABW',
  mid: 'MF',
  fwd: 'ANG',
}

/** Spelled-out position names, for tooltips and screen readers. */
export const POSITION_NAME: Record<PositionKey, string> = {
  gk: 'Torwart',
  def: 'Verteidiger',
  mid: 'Mittelfeldspieler',
  fwd: 'Stürmer',
}

export function toPosition(code: number): PositionKey {
  return POSITION_BY_CODE[code] ?? 'mid'
}

/**
 * The other direction — for the handful of endpoints that take a position as a
 * query parameter rather than returning one.
 *
 * Derived from {@link POSITION_BY_CODE} rather than written out a second time,
 * so the two cannot drift apart.
 */
export const POSITION_CODE = Object.fromEntries(
  Object.entries(POSITION_BY_CODE).map(([code, key]) => [key, Number(code)]),
) as Record<PositionKey, number>

/* -------------------------------------------------------------------------- */

/** A league the signed-in user belongs to. */
export interface League {
  id: string
  name: string
  competitionId: string
  /** CDN-relative image path, if the league has one. */
  image?: string
  budget: number
  teamValue: number
  placement?: number
  unreadCount: number
}

/**
 * One team's fixture in a given matchday, seen from that team's perspective —
 * so `isHome` and `opponent*` are already resolved and no component has to
 * work out which of `t1`/`t2` it is looking at.
 */
export interface TeamFixture {
  matchId: string
  /** Kick-off, ISO 8601. */
  kickoff: string
  /** True when this team is `t1`. */
  isHome: boolean
  opponentId: string
  /** Short symbol, e.g. `"FCB"`. Falls back to the id when absent. */
  opponentSymbol: string
  /** Opponent crest, CDN-relative. */
  opponentImage?: string
}

/**
 * One matchday of the season, reduced to what a picker needs: when it runs and
 * whether it is done.
 *
 * `isFinished` comes from the fixtures (`st === 2` on every one of them) and so
 * refreshes with the query. Whether it has *started* deliberately does not live
 * here — it is a comparison against the clock, and the matchday list is cached
 * for an hour, so a stored flag would go stale mid-cache. Use
 * {@link matchdayState} instead.
 */
export interface SeasonMatchday {
  day: number
  /** Earliest kick-off of the matchday, ISO 8601. */
  start: string
  /** Latest kick-off of the matchday, ISO 8601. */
  end: string
  /** Every fixture reports finished. */
  isFinished: boolean
}

/** The season's matchdays plus the one the competition considers current. */
export interface SeasonSchedule {
  /**
   * The competition's current matchday — the upcoming one once the previous
   * has been played, which is what a matchday picker should default to.
   */
  currentDay: number
  /** Every matchday, ascending. */
  matchdays: SeasonMatchday[]
}

export type MatchdayState = 'upcoming' | 'live' | 'finished'

/**
 * Where a matchday stands right now.
 *
 * "Started" is the first kick-off having passed, not a flag from the API:
 * fixtures carry `st` but only `0` (upcoming) and `2` (finished) have been
 * observed, so a matchday in progress is not distinguishable from `st` alone.
 */
export function matchdayState(
  matchday: SeasonMatchday,
  now: number = nowMs(),
): MatchdayState {
  if (matchday.isFinished) return 'finished'
  const start = Date.parse(matchday.start)
  if (!Number.isNaN(start) && now >= start) return 'live'
  return 'upcoming'
}

/**
 * The matchday one step either side of the selected one, or `undefined` at the
 * ends of what the schedule offers.
 *
 * Taken from the schedule rather than `selectedDay ± 1`, so a gap in the
 * fixture list — or a schedule narrowed to the matchdays that have a ranking —
 * can never step onto a matchday that is not in its own list. The list is
 * sorted ascending by `useSeasonSchedule`.
 *
 * Exported because the pages reach for the same two matchdays from the other
 * end of the gesture: a [swipe](../components/ui/SwipePager.tsx) across the page turns to
 * the same neighbour the arrow does, and the two must not be able to disagree
 * about which one that is.
 */
export function neighbourMatchday(
  schedule: SeasonSchedule,
  selectedDay: number,
  direction: 'previous' | 'next',
): SeasonMatchday | undefined {
  const index = schedule.matchdays.findIndex(
    (entry) => entry.day === selectedDay,
  )
  if (index < 0) return undefined
  return schedule.matchdays[direction === 'previous' ? index - 1 : index + 1]
}

/**
 * The competition's current matchday, but **only while it is being played**.
 *
 * "Being played" is `matchdayState` reading `live`: the first kick-off has
 * passed and not every fixture reports finished — which is exactly the window
 * in which a live view of one's own team has anything to show. Outside it this
 * returns `undefined`, and the squad page's Live tab does not exist.
 *
 * The current day is the competition's own `day`, which becomes the *next*
 * matchday as soon as the previous one is over. So between matchdays the
 * upcoming day is what gets tested, it is not live, and there is nothing to
 * show — correct, and the reason no search over the season is needed here.
 */
export function liveMatchday(
  schedule: SeasonSchedule | undefined,
  now: number = nowMs(),
): SeasonMatchday | undefined {
  const current = schedule?.matchdays.find(
    (entry) => entry.day === schedule.currentDay,
  )
  if (current === undefined) return undefined
  return matchdayState(current, now) === 'live' ? current : undefined
}

/**
 * One matchday's fixtures indexed by team, plus **when the matchday begins**.
 *
 * {@link SeasonMatchday} says when a matchday runs and {@link TeamFixture} says
 * who a club plays; this pairs the two, because there is one question that
 * needs both at once: *which* matchday is a player being bought for. See
 * {@link fixtureAfter}.
 */
export interface ScheduledMatchday {
  day: number
  /** Earliest kick-off of the matchday, epoch millis. */
  startAt: number
  /** Team id → that team's fixture on this matchday. */
  fixtureByTeamId: Map<string, TeamFixture>
}

/**
 * **The fixture a player bought at `at` would actually be bought for**: his
 * club's match on the first matchday that has not started by then.
 *
 * The competition's "current" matchday stays current until its last final
 * whistle, so from the Friday kick-off onwards it is a matchday you can no
 * longer buy into — a transfer settling on Saturday evening delivers a player
 * whose match this weekend has been played, or is being played, without him.
 * The matchday that transfer is *for* is the next one, and this is the rule
 * that says so: the first matchday whose earliest kick-off is still ahead of
 * the moment the deal closes.
 *
 * A club with no fixture on that matchday — a bye, a postponement — yields
 * `undefined`, the same as a lookup before the schedule has loaded; every
 * consumer draws the badge's "no match" dash for both.
 *
 * `matchdays` is expected ascending by day, which is how
 * [`useSeasonFixtures`](./hooks/useMatchday.ts) builds it: the first match is
 * the answer, so the scan stops there.
 */
export function fixtureAfter(
  matchdays: ScheduledMatchday[] | undefined,
  teamId: string,
  /** When the deal closes, epoch millis. */
  at: number,
):
  | { matchday: ScheduledMatchday; fixture: TeamFixture | undefined }
  | undefined {
  const matchday = matchdays?.find((entry) => entry.startAt > at)
  if (matchday === undefined) return undefined
  return { matchday, fixture: matchday.fixtureByTeamId.get(teamId) }
}

/**
 * A team's fixture on a specific matchday, with enough state to say whether it
 * is over. {@link TeamFixture} plus the result, for views that care about a
 * past or running matchday rather than the next one.
 */
export interface MatchdayFixture extends TeamFixture {
  /** The API reports the match played to the end. */
  isFinished: boolean
  /** Goals, once they exist. */
  goalsFor?: number
  goalsAgainst?: number
}

export type FixtureState = 'upcoming' | 'running' | 'finished'

/**
 * Where a single match stands.
 *
 * `isFinished` is the API's own word (`st === 2`); "running" is inferred from
 * the clock, because no observed status code distinguishes a match in progress
 * from one that has not kicked off — only `0` and `2` have ever been seen.
 */
export function fixtureState(
  // Structural rather than `MatchdayFixture`, so a `PlayerMatch` — which
  // carries the same two fields and asks the same question — can use it
  // without a near-identical copy of the four lines below.
  fixture: { isFinished: boolean; kickoff: string },
  now: number = nowMs(),
): FixtureState {
  if (fixture.isFinished) return 'finished'
  const kickoff = Date.parse(fixture.kickoff)
  if (!Number.isNaN(kickoff) && now >= kickoff) return 'running'
  return 'upcoming'
}

/** A competition the app can filter leagues by. */
export interface Competition {
  id: string
  name: string
  /** CDN-relative icon path. */
  image?: string
}

/**
 * A league the user could join, normalised from either
 * `/v4/leagues/recommended` or `/v4/leagues/list` — the two endpoints return
 * different shapes, and this is where that difference stops.
 *
 * `competitionName` arrives directly from `recommended`; for `list` results
 * only `competitionId` is present and the name has to be resolved against
 * {@link Competition} data.
 */
export interface JoinableLeague {
  id: string
  name: string
  /** CDN-relative league image. */
  image?: string
  competitionId?: string
  competitionName?: string
  /** CDN-relative competition icon — `list` results only. */
  competitionImage?: string
  /** Current manager count. */
  managerCount?: number
  /** Manager cap — `list` results only. */
  managerLimit?: number
  /** Verified/featured league. */
  isFeatured: boolean
  /** Game mode — `list` results only. */
  gameMode?: number
  /** Member avatars — `recommended` results only. */
  memberImages: string[]
}

/** Filters accepted by `/v4/leagues/list`. All optional, all combinable. */
export interface JoinableLeagueFilters {
  query?: string
  competitionId?: string
  gameMode?: number
}

export const GAME_MODE_LABEL: Record<number, string> = {
  [GAME_PLAY_MODE.CLASSIC]: 'Klassisch',
  [GAME_PLAY_MODE.BEGINNER]: 'Anfänger',
  [GAME_PLAY_MODE.HIGH_MANAGEMENT]: 'High-Management',
  [GAME_PLAY_MODE.ARENA]: 'Arena',
}

/** Filter chips, in the order they are offered. */
export const GAME_MODE_OPTIONS = [
  GAME_PLAY_MODE.CLASSIC,
  GAME_PLAY_MODE.ARENA,
  GAME_PLAY_MODE.HIGH_MANAGEMENT,
  GAME_PLAY_MODE.BEGINNER,
] as const

/** The signed-in manager's standing inside one league. */
export interface LeagueManager {
  leagueName: string
  competitionId: string
  budget: number
  squadSize: number
  unreadCount: number
  isAdmin: boolean
}

export interface LeagueDetails {
  id: string
  name: string
  /** CDN-relative league image, if the league has one (`lim`). */
  image?: string
  competitionId: string
  competitionName: string
  createdAt: string
  /** The league's blurb, as its admin wrote it. Absent when nobody wrote one. */
  description?: string
  memberCount: number
  /** Manager cap (`mgm`) — how many the league takes in total. */
  managerLimit?: number
  /**
   * The members. **Named** whenever the response carried `us`, which it does
   * with `?includeManagersAndBattles=true` — the thin `m` list has ids and
   * avatars only, and a face with no name under it is not a member list.
   */
  members: Array<{ id: string; name?: string; image?: string }>
  /** Starting budget every manager began with, in € (`b`). */
  startingBudget?: number
  /** Game mode — see {@link GAME_MODE_LABEL}. */
  gameMode?: number
  /** Max players one manager may hold. `0` = no limit. */
  maxPlayers?: number
  /** Max players from one real club. `0` = no limit. */
  maxPlayersPerClub?: number
  /** Whether the signed-in manager administers this league. */
  isAdmin: boolean
  /**
   * Whether a bid may fall below the player's market value — the league's
   * `upe`. Drives the bid dialog; see [`offerRules.ts`](../lib/offerRules.ts).
   */
  allowsUnderpay: boolean
  /** The league's side competitions, in the order the API lists them. */
  battles: LeagueBattle[]
}

/**
 * **One side competition of the league, and who is winning it.**
 *
 * Kickbase calls them *battles* (`btls`): *Spieltagssieger*, *Transferkönig*,
 * one per position. Each is a season-long superlative — most matchday wins,
 * most points scored with defenders — and the payload names **only the
 * manager currently ahead**, with no figure and no runners-up. That is the
 * whole shape of the data, not a slice of it the app chose to keep.
 *
 * `title` and `description` come **from the API**, already in German. The
 * app's own {@link BATTLE_LABEL} is only a fallback for a battle whose
 * wording is missing, so an unrecognised `type` still reads as something.
 */
export interface LeagueBattle {
  /** Type code (`t`) — see {@link BATTLE_LABEL}. */
  type: number
  title: string
  description?: string
  /** The manager leading it. Absent before anyone has done anything to lead. */
  leader?: { id: string; name: string; image?: string }
}

/**
 * Battle type codes, with the wording to fall back on.
 *
 * The codes are the published spec's example, whose battles read `1`, `2`,
 * `4`, `5`, `6`, `7` and `8` — **`3` has never been seen**, so the map is
 * knowingly incomplete and every lookup has to survive a miss. The API's own
 * `n` is preferred wherever it arrives, which is everywhere observed; these
 * strings exist so that a battle Kickbase adds next season is drawn as a
 * battle rather than as a blank line.
 */
export const BATTLE_LABEL: Record<number, string> = {
  1: 'Spieltagssieger',
  2: 'Transferkönig',
  4: 'Torwart-Wertung',
  5: 'Abwehr-Wertung',
  6: 'Mittelfeld-Wertung',
  7: 'Sturm-Wertung',
  8: 'Punkte-Rekord',
}

/**
 * **What a battle's figure is counted in**, per type code.
 *
 * The standings carry `v` as a bare string and nothing that says what it
 * measures — `"12"` is twelve transfers, `"543"` is 543 points, `"1"` is one
 * matchday won — so the unit is the app's, like the icon. It is the *only*
 * copy this codebase writes about a battle: the name and the one-line
 * description both arrive worded by the API and are printed as they come.
 *
 * The four position battles and the single-matchday record are all points,
 * which is what makes a per-code map worth having rather than a branch. A
 * code that is not in here (`3`, or whatever Kickbase adds next) prints the
 * number alone — a wrong unit would be worse than none.
 */
export const BATTLE_UNIT: Record<number, string> = {
  1: 'Siege',
  2: 'Transfers',
  4: 'Pkt',
  5: 'Pkt',
  6: 'Pkt',
  7: 'Pkt',
  8: 'Pkt',
}

/**
 * **One battle's standings** — the table behind a {@link LeagueBattle}.
 *
 * Every manager in the league appears, **including those on zero**: this is
 * the whole league re-sorted by one figure, not the set of managers who have
 * scored in it. So a battle nobody leads yet still has a full ranking.
 *
 * `title` is absent when the battle does not exist — the endpoint answers 200
 * for any `type` at all and only omits the name — which is the one check a
 * caller has to make before believing the rest.
 */
export interface BattleRanking {
  /** Type code the standings were asked for — see {@link BATTLE_LABEL}. */
  type: number
  /** The API's own wording. **Absent means the battle does not exist.** */
  title?: string
  /** What it rewards, one line, also the API's. */
  description?: string
  /** Managers in the battle (`tc`) — the league's member count. */
  managerCount: number
  /** In placement order, as the endpoint returns them. */
  managers: BattleRankedManager[]
}

/** One row of a {@link BattleRanking}. */
export interface BattleRankedManager {
  id: string
  name: string
  image?: string
  /** Place, 1-based. Ties are **not** shared — see the wire type. */
  placement: number
  /**
   * The figure that placed them, parsed out of the string `v` — transfers,
   * points or matchday wins depending on the battle, and **possibly
   * negative**. Absent only for a battle that does not exist.
   */
  value?: number
}

export interface RankedManager {
  id: string
  name: string
  image?: string
  seasonPoints: number
  seasonPlacement: number
  matchdayPoints: number
  matchdayPlacement: number
  teamValue: number
  /** Placement change since the previous matchday. */
  placementChange: number
  /**
   * The fielded eleven's player ids by lineup slot, `null` for an empty slot
   * (`lp`). **Not matchday points** — see the wire type. Per-matchday points
   * are {@link ManagerHistory}.
   */
  lineupPlayerIds: Array<string | null>
  isAdmin: boolean
  /**
   * How often the manager has **won this league** (`swc`, omitted at zero).
   * One gold star each on the [avatar](../components/manager/ManagerAvatar.tsx).
   */
  titles: number

  /** Duel table position (`hhpl`). Only set in duel leagues. */
  duelPlacement?: number
  /** Duel points for the season (`hhsp`). */
  duelPoints?: number
  /** Duel points from this matchday (`hhmp`). */
  duelMatchdayPoints?: number
  /** The manager faced in the current duel (`hhoui`). */
  duelOpponentId?: string
}

/** How a manager's current duel is going. */
export type DuelResult = 'won' | 'drawn' | 'lost'

/**
 * A league's standings, plus how to read them.
 *
 * Duel ("Duell") leagues are ranked by head-to-head results rather than raw
 * points, so which number is the headline depends on the mode.
 */
export interface LeagueRanking {
  /** True when the league is played as duels. */
  isDuelMode: boolean
  /** Managers, **sorted by the placement that applies to this mode**. */
  managers: RankedManager[]
}

/* -------------------------------------------------------------------------- */
/* Activities                                                                 */
/* -------------------------------------------------------------------------- */

interface ActivityBase {
  id: string
  /** ISO 8601. */
  at: string
  /**
   * Comments on this entry. `0` on every entry ever observed — Kickbase's
   * feed carries chat threads the app does not write to, and nobody in the
   * probed leagues has used one.
   */
  commentCount: number
}

/**
 * One entry of the league's event log — the *Aktivitäten* feed.
 *
 * A discriminated union rather than one shape with optional fields, because
 * the seven kinds have almost nothing in common beyond a time and an id, and a
 * component that renders a transfer should not have to check whether a
 * matchday placement is set. `unknown` is the catch-all for codes the app has
 * not decoded; the feed component skips those.
 */
export type LeagueActivity =
  | (ActivityBase & {
      kind: 'listed'
      playerId: string
      playerName: string
      teamId: string
      marketValue: number
      playerImage?: string
      teamImage?: string
    })
  | (ActivityBase & {
      kind: 'transfer'
      playerId: string
      playerName: string
      teamId: string
      /** `'bought'` off the market, `'sold'` back to Kickbase. */
      direction: 'bought' | 'sold'
      /** Whoever acted — the buyer or the seller. */
      managerName: string
      /**
       * The two ends of the deal, by display name, each **absent when that
       * side was Kickbase** — which is the only way the feed says so. A buy
       * off the market carries `byr` and no `slr`, a sale back to it `slr` and
       * no `byr`; a manager-to-manager deal has never been observed and would
       * presumably carry both. {@link mergeFlips} is the one reader that needs
       * the distinction, because a flip is a round trip through *Kickbase*.
       */
      buyerName?: string
      sellerName?: string
      price: number
      playerImage?: string
      teamImage?: string
    })
  | (ActivityBase & {
      kind: 'joined' | 'left'
      managerId: string
      managerName: string
      managerImage?: string
    })
  | (ActivityBase & {
      kind: 'matchday'
      day: number
      /** `"Spieltag 2"`, from the API. */
      label: string
      /** The viewer's placement, when they took part. */
      placement?: number
    })
  | (ActivityBase & {
      kind: 'achievement'
      /** On the achievement scale — what {@link Achievement} is looked up by. */
      achievementType: number
      title: string
      description: string
    })
  | (ActivityBase & { kind: 'bonus'; amount: number; day: number })
  | (ActivityBase & { kind: 'founded'; leagueName: string })
  | (ActivityBase & { kind: 'unknown'; type: number })

/** One transfer entry of the feed — the half of {@link LeagueActivity} a
 * flip is made of. */
export type TransferActivity = Extract<LeagueActivity, { kind: 'transfer' }>

/**
 * **A player bought from Kickbase and sold straight back** — two feed entries
 * that are really one move, shown as one row.
 *
 * Not a {@link LeagueActivity}: nothing like it comes off the wire, and the
 * API is never told about it. It exists from the moment the feed is drawn to
 * the moment it is thrown away, which is why the two entries it was made of
 * are kept whole on it — the sheet, the thread and the comment count all read
 * them back.
 */
export interface ActivityFlip {
  kind: 'flip'
  /**
   * **The sale's id**, because the sale is where the row sits and where a new
   * comment belongs. The purchase's id survives on {@link buy}, which is what
   * lets a link to the vanished purchase row still open this one.
   */
  id: string
  /** The sale's moment, ISO 8601 — a flip is logged when it closes. */
  at: string
  /** Both entries' threads, added up, because the row shows both. */
  commentCount: number
  managerName: string
  playerId: string
  playerName: string
  teamId: string
  playerImage?: string
  teamImage?: string
  buyPrice: number
  sellPrice: number
  /** {@link sellPrice} less {@link buyPrice}: what the round trip made. */
  margin: number
  /** Milliseconds between the two, always `0 … FLIP_WINDOW_MS`. */
  heldMs: number
  buy: TransferActivity
  sell: TransferActivity
}

/**
 * A row of the drawn feed: an entry, two entries merged into a
 * {@link ActivityFlip}, or a {@link FeedNews} item that never was an entry at
 * all.
 */
export type FeedRow = LeagueActivity | ActivityFlip | FeedNews | FeedWrapped

/**
 * **The Saison-Wrapped, as a row of the feed** — an event the app announces
 * itself: *the wrapped is out*, dated at its release. Like {@link FeedNews}
 * it never was a Kickbase entry; unlike the report's companion row it has a
 * time of its own, because it has a release date and that is when it
 * happened. Tapping it starts the story — see
 * [the feed](../components/events/ActivityFeed.tsx).
 */
export interface FeedWrapped {
  kind: 'wrapped'
  id: 'wrapped'
  /** The release, ISO 8601. */
  at: string
  commentCount: 0
  /** The last matchday it tells. */
  upToDay: number
  /** When it is taken down again, ISO 8601. */
  closesAt: string
}

/**
 * How long after the purchase a sale still counts as a flip — **24 hours**.
 *
 * Which is the rule as it is stated, not a measurement: Kickbase imposes no
 * holding period, so the window is a reading of intent — a player bought and
 * let go inside a day was never meant for the squad.
 */
export const FLIP_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * **Collapse buy-then-sell-back pairs into single rows.**
 *
 * Managers trade against Kickbase for the margin: buy a player the market has
 * underpriced, sell him back within the day, keep the difference. The feed logs
 * that as two rows the length of the list apart, and a reader has to hold the
 * purchase in their head until the sale scrolls past. One row says it better.
 *
 * A pair is a flip when **the same manager** moved **the same player**, the
 * purchase was **off the market and the sale back to it** — neither entry
 * naming a second manager — and the sale came **no more than
 * {@link FLIP_WINDOW_MS}** after the purchase.
 *
 * ## How the two are paired
 *
 * Sales are walked **oldest first** and each takes **the nearest purchase
 * before it that is still free**. That is what makes a player flipped twice
 * inside a day come out as two flips rather than one flip and two strays: the
 * earlier sale claims the earlier purchase before the later sale can reach
 * past its own.
 *
 * ## It runs over everything loaded, every time
 *
 * The feed is paged, so **a purchase and its sale can land on different
 * pages** — and the sale, being newer, arrives first. This takes the whole
 * loaded list and re-pairs it from scratch whenever a page is added, which
 * costs one pass and spares any notion of incremental state. A sale whose
 * purchase has not been fetched yet simply stays a sale; it becomes a flip the
 * moment the page carrying its purchase arrives. **Nothing here fetches** — a
 * feed that paged itself forward hunting for partners would walk to the
 * league's founding on a single unmatched sale.
 *
 * Order is the feed's own, newest first: each sale becomes the flip row in
 * place, each paired purchase drops out.
 */
export function mergeFlips(activities: readonly LeagueActivity[]): FeedRow[] {
  // A purchase off the market, or a sale back to it: one manager on the entry
  // and Kickbase, unnamed, on the other end. A manager-to-manager deal — which
  // the API has never shown, but which would name both — is neither.
  const isFlippable = (activity: LeagueActivity, side: 'bought' | 'sold') =>
    activity.kind === 'transfer' &&
    activity.direction === side &&
    (side === 'bought'
      ? activity.sellerName === undefined
      : activity.buyerName === undefined)

  const at = (activity: LeagueActivity) => Date.parse(activity.at)

  // Keyed by manager and player, because that is what a pair has in common;
  // oldest first within each key, so "the nearest free purchase before this
  // sale" is a backwards walk from the end.
  const buys = new Map<string, TransferActivity[]>()
  const key = (transfer: TransferActivity) =>
    `${transfer.managerName} ${transfer.playerId}`

  for (const activity of activities) {
    if (!isFlippable(activity, 'bought') || Number.isNaN(at(activity))) continue
    const transfer = activity as TransferActivity
    const group = buys.get(key(transfer))
    if (group === undefined) buys.set(key(transfer), [transfer])
    else group.push(transfer)
  }
  for (const group of buys.values()) {
    group.sort((a, b) => at(a) - at(b))
  }

  const sells = activities
    .filter(
      (activity): activity is TransferActivity =>
        isFlippable(activity, 'sold') && !Number.isNaN(at(activity)),
    )
    .sort((a, b) => at(a) - at(b))

  /** Sale id → the purchase it took. */
  const paired = new Map<string, TransferActivity>()
  const taken = new Set<string>()

  for (const sell of sells) {
    const group = buys.get(key(sell)) ?? []
    const sold = at(sell)
    // Backwards from the newest purchase: the first free one inside the window
    // is the nearest, and anything older than the window is older still, so the
    // walk can stop there.
    for (let index = group.length - 1; index >= 0; index -= 1) {
      const buy = group[index] as TransferActivity
      const gap = sold - at(buy)
      if (gap < 0) continue
      if (gap > FLIP_WINDOW_MS) break
      if (taken.has(buy.id)) continue
      taken.add(buy.id)
      paired.set(sell.id, buy)
      break
    }
  }

  if (paired.size === 0) return [...activities]

  return activities.flatMap<FeedRow>((activity) => {
    if (taken.has(activity.id)) return []
    const buy = paired.get(activity.id)
    if (buy === undefined || activity.kind !== 'transfer') return [activity]
    return [toFlip(buy, activity)]
  })
}

function toFlip(buy: TransferActivity, sell: TransferActivity): ActivityFlip {
  return {
    kind: 'flip',
    id: sell.id,
    at: sell.at,
    commentCount: buy.commentCount + sell.commentCount,
    managerName: sell.managerName,
    playerId: sell.playerId,
    playerName: sell.playerName,
    teamId: sell.teamId,
    // The two entries carry the same pictures, but a sale has been seen
    // without a crest where the purchase had one — so either may supply it.
    playerImage: sell.playerImage ?? buy.playerImage,
    teamImage: sell.teamImage ?? buy.teamImage,
    buyPrice: buy.price,
    sellPrice: sell.price,
    margin: sell.price - buy.price,
    heldMs: Date.parse(sell.at) - Date.parse(buy.at),
    buy,
    sell,
  }
}

/* -------------------------------------------------------------------------- */
/* News in the feed                                                           */
/* -------------------------------------------------------------------------- */

/**
 * **One ligainsider article about one squad player**, as
 * [`useSquadNews`](./hooks/useSquadNews.ts) reads it off the player's page.
 *
 * Not a feed row yet: an article whose stamp did not parse has no place in a
 * list sorted by time, and it is {@link toFeedNews} that drops it. It is still
 * a perfectly good article for a toast, which is why the undated ones survive
 * this far.
 */
export interface SquadNewsItem {
  /** The Kickbase id, which is what the row links by. */
  playerId: string
  playerName: string
  playerImage?: string
  /**
   * The article's path on ligainsider — **its identity**, here as everywhere
   * else in this feature: the lists are paged over a feed still being written,
   * so the same item arrives more than once.
   */
  path: string
  title: string
  /** The category icon's label — *Angeschlagen*, *Fit*. */
  tag?: string
  /**
   * When it was published, or `undefined` where the page's stamp did not read
   * as one — see [`articleInstant`](../lib/ligainsider/news.ts).
   */
  atMs: number | undefined
}

/**
 * **A news item as a feed row.**
 *
 * It is the one row in this feed that Kickbase knows nothing about, so it
 * carries no comment thread and opens no sheet: it is a link to the player's
 * own [News tab](../pages/PlayerDetailPage.tsx), where the article is.
 *
 * `commentCount` is `0` rather than absent so that the row renders through the
 * same right-hand end as every other — ligainsider's own comment count is a
 * count on *their* page, and printing it beside Kickbase's would be two
 * different conversations under one icon.
 */
export interface FeedNews {
  kind: 'news'
  /** `news:<path>` — unique across the feed, and stable across refetches. */
  id: string
  /** ISO 8601, as every other row's time is. */
  at: string
  commentCount: number
  playerId: string
  playerName: string
  playerImage?: string
  title: string
  tag?: string
  /** The article on ligainsider, site-relative. Not linked to — see above. */
  path: string
}

/**
 * The dated articles, as rows, **newest first and one row per article**.
 *
 * Two things happen here and both are deliberate:
 *
 *  - **An article with no instant is left out.** The feed is a list in time
 *    order; a row with no time would have to be put somewhere, and putting it
 *    anywhere is a claim about when it happened. The player's News tab shows
 *    it with the stamp the page wrote, which is the honest place for it.
 *  - **Articles are de-duplicated by path**, because a player page carries
 *    other players' articles where he is mentioned in them — so one article
 *    about a transfer can be on both squad players' pages, and would
 *    otherwise be two rows saying the same thing.
 */
export function toFeedNews(items: readonly SquadNewsItem[]): FeedNews[] {
  const seen = new Set<string>()
  const rows: FeedNews[] = []

  for (const item of items) {
    if (item.atMs === undefined || seen.has(item.path)) continue
    seen.add(item.path)
    rows.push({
      kind: 'news',
      id: `news:${item.path}`,
      at: new Date(item.atMs).toISOString(),
      commentCount: 0,
      playerId: item.playerId,
      playerName: item.playerName,
      playerImage: item.playerImage,
      title: item.title,
      tag: item.tag,
      path: item.path,
    })
  }

  rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return rows
}

/**
 * **News folded into the loaded feed, in time order.**
 *
 * The two lists are paged on entirely different terms: Kickbase's feed runs
 * back to the league's founding twenty-five entries at a time, and the news is
 * one page per squad player and that is all there is. So the honest ordering
 * depends on how much of the feed has been loaded:
 *
 *  - **While the feed has more pages**, only news **newer than the oldest
 *    loaded entry** is shown. Older news would otherwise pile up at the bottom
 *    of the list and then *jump upwards* when the next page arrived and
 *    overtook it — a list that re-orders itself under the thumb is worse than
 *    one that is incomplete.
 *  - **Once the feed is exhausted** there is nothing left to overtake
 *    anything, so every remaining article is shown.
 *
 * The merge itself is a **stable two-pointer walk**, not a sort: the feed's
 * own order is Kickbase's and is left exactly as it arrived, with news
 * inserted between entries. An entry whose timestamp does not parse keeps its
 * place and news sorts ahead of it rather than around it.
 */
export function mergeNews(
  rows: readonly FeedRow[],
  /** The app's own dated rows — articles, and the wrapped's release. */
  news: readonly (FeedNews | FeedWrapped)[],
  /** Has the Kickbase feed run out of pages? */
  isFeedComplete: boolean,
): FeedRow[] {
  if (news.length === 0) return [...rows]

  const at = (row: FeedRow) => {
    const parsed = Date.parse(row.at)
    return Number.isNaN(parsed) ? -Infinity : parsed
  }

  const oldest = rows.reduce(
    (low, row) => Math.min(low, at(row)),
    Number.POSITIVE_INFINITY,
  )
  const shown = isFeedComplete
    ? [...news]
    : news.filter((item) => at(item) > oldest)
  if (shown.length === 0) return [...rows]

  shown.sort((a, b) => at(b) - at(a))

  const merged: FeedRow[] = []
  let next = 0
  for (const row of rows) {
    while (next < shown.length && at(shown[next] as FeedRow) > at(row)) {
      merged.push(shown[next] as FeedRow)
      next += 1
    }
    merged.push(row)
  }
  merged.push(...shown.slice(next))

  return merged
}

/**
 * A player's market state as it concerns the viewer — above all **what they
 * bid on him**, which is exposed nowhere else.
 */
export interface PlayerOfferState {
  /** Listing price, in €, while he is on the market. */
  price?: number
  /** Is he on the transfer market right now. */
  isListed: boolean
  /** What the viewer offered, in €. Absent when they did not bid. */
  ownOffer?: number
  /**
   * The bids standing on the listing, **highest first** — the viewer's own on
   * somebody else's listing, and the other managers' on the viewer's own.
   *
   * Empty is the normal case and means "none this account may see", which on a
   * listing that is not the viewer's is not the same as "none".
   */
  offers: PlayerListingOffer[]
  /** Who owns him, or `undefined` when nobody does. */
  ownerId?: string
  /** The owner's name — served only while he is listed. */
  ownerName?: string
}

/** One bid standing on a listing. */
export interface PlayerListingOffer {
  /** The offer's own id — what accepting or withdrawing it needs. */
  id: string
  /** The bidding manager. Equals {@link id} for one's own offer. */
  managerId: string
  /** Their name, when the payload carried one; filled from the standings. */
  managerName?: string
  /** Their avatar, CDN-relative. Same caveat. */
  managerImage?: string
  /** What they bid, in €. */
  amount: number
}

/** One of Kickbase's achievements, as it stands for the viewer. */
export interface Achievement {
  type: number
  name: string
  description: string
  /** What earning it pays, in €. `0` for the ones that pay nothing. */
  reward: number
  isEarned: boolean
  /** How often the viewer has earned it. */
  timesEarned: number
  /** When it was last earned, ISO 8601. */
  earnedAt?: string
}

/** One matchday of a manager's season, **played** — unplayed ones are dropped. */
export interface ManagerMatchday {
  day: number
  /** Points scored; `0` for a matchday sat out. */
  points: number
  /** Won the matchday outright. */
  isMatchdayWin: boolean
}

/** One season of a manager's time in the league. */
export interface ManagerSeason {
  /** Kickbase's season id — `"42"`; steps by five and is not a year. */
  id: string
  /** The long label, `"2026/2027"`. */
  label: string
  /**
   * Final placement, 1-based. `undefined` while the season is running — the
   * wire says `0` for every manager of an unfinished season, leader included.
   */
  placement?: number
  totalPoints: number
  /** Truncated average over the matchdays scored, sat-out ones counting as 0. */
  averagePoints: number
  matchdayWins: number
  /** Oldest first, played matchdays only. */
  matchdays: ManagerMatchday[]
}

/**
 * A manager's whole history in one league — the per-matchday points the
 * [Details tab](../components/manager/ManagerDetailsTab.tsx) draws, which the
 * standings do not carry (their `lp` is the lineup, not points).
 */
export interface ManagerHistory {
  id: string
  name: string
  /** Oldest first. */
  seasons: ManagerSeason[]
  /** The season under way — the last one, or `undefined` for a manager with no season yet. */
  current?: ManagerSeason
}

/**
 * The standings **of one matchday** — who scored what on that day, rather than
 * where the season stands.
 *
 * The same payload {@link LeagueRanking} is mapped from, read under
 * `?dayNumber=` and sorted by that matchday's points. Every per-matchday field
 * on {@link RankedManager} (`matchdayPoints`, `matchdayPlacement`,
 * `duelMatchdayPoints`, `duelOpponentId`) describes *this* matchday; the
 * season fields describe the table as it stands now, whatever day is asked
 * for.
 */
export interface MatchdayStandings {
  /** The matchday the points belong to. */
  day: number
  /** False when the league does not play duels at all. */
  isDuelMode: boolean
  /** Sorted by that matchday's points, best first. */
  managers: RankedManager[]
}

/* -------------------------------------------------------------------------- */
/* Duels                                                                      */
/* -------------------------------------------------------------------------- */

/** One manager as they appear in a duel. */
export interface DuelSide {
  id: string
  name: string
  image?: string
  /**
   * Points scored on the duel's matchday — live while it is being played, `0`
   * before it kicks off.
   */
  matchdayPoints: number
  /** Position in the league's duel table (`hhpl`). */
  duelPlacement?: number
  /** Running duel-point total (`hhsp`). */
  duelPoints?: number
  /** Position in the Kickbase points table (`spl`). */
  seasonPlacement: number
  /** Duel points from this matchday — 3 for a win, 0 for a loss. */
  duelMatchdayPoints?: number
  /** League titles (`swc`) — the stars on the avatar. */
  titles: number
}

/**
 * A ranked manager as a duel side.
 *
 * The same manager, read for what a roster needs: who they are and what they
 * scored on the matchday in question. One function rather than a field list
 * repeated per caller, because there are now two — the
 * [pairings](../api/hooks/useDuels.ts) build both sides of a duel from the
 * standings, and the [manager page](../pages/ManagerDetailPage.tsx) builds a
 * single side for the same [roster hook](../api/hooks/useManagerRoster.ts).
 *
 * **The matchday points are whichever matchday the manager was read for.**
 * `mdp` comes from `/ranking?dayNumber=`, so a manager mapped out of the
 * *season* standings carries the current matchday's points — which is right for
 * the current matchday and wrong for any other. Callers wanting a past matchday
 * read [`useMatchdayStandings`](../api/hooks/useDuels.ts) for that day and map
 * from there.
 */
export function duelSideOf(manager: RankedManager): DuelSide {
  return {
    id: manager.id,
    name: manager.name,
    image: manager.image,
    matchdayPoints: manager.matchdayPoints,
    duelPlacement: manager.duelPlacement,
    duelPoints: manager.duelPoints,
    seasonPlacement: manager.seasonPlacement,
    duelMatchdayPoints: manager.duelMatchdayPoints,
    titles: manager.titles,
  }
}

/** Two managers drawn against each other on one matchday. */
export interface Duel {
  /**
   * Both manager ids, sorted and joined with `-` — stable across re-fetches,
   * and used verbatim as the detail route's path segment.
   */
  id: string
  sides: [DuelSide, DuelSide]
}

/**
 * A duel's id from the two managers in it — sorted, so the same pair yields
 * the same string whichever side you start from.
 *
 * Both a React key and the detail route's path segment, which is why it is one
 * function rather than a `join` in each of its callers: the
 * [pairing mapper](../api/hooks/useDuels.ts) builds it from the standings, and
 * the [matchday standings](../components/ranking/ManagerRankingTab.tsx) rebuild
 * it from one manager plus their `hhoui` to link a row at its duel.
 */
export function duelIdOf(a: string, b: string): string {
  return [a, b].sort((x, y) => x.localeCompare(y)).join('-')
}

/** Every duel of one matchday. */
export interface MatchdayDuels {
  /** The matchday the pairings belong to. */
  day: number
  /** False when the league does not play duels at all. */
  isDuelMode: boolean
  /** Sorted by the better-placed of the two managers. */
  duels: Duel[]
  /**
   * Managers left without an opponent — an odd league, or an opponent the
   * response does not contain. Normally empty.
   */
  byes: DuelSide[]
}

/**
 * Which side is ahead, or `undefined` for level.
 *
 * Decided on the matchday points both managers actually scored, the same way
 * {@link duelResultOf} does it, rather than on `hhmp` — see
 * [Ranking](../../docs/pages/ranking.md#duel-outcome). Before kick-off both
 * are `0` and this returns `undefined`, so callers must gate on the matchday
 * having started before reading "level" as a draw.
 */
export function duelLeader(duel: Duel): DuelSide | undefined {
  const [a, b] = duel.sides
  if (a.matchdayPoints > b.matchdayPoints) return a
  if (b.matchdayPoints > a.matchdayPoints) return b
  return undefined
}

/**
 * **One matchday's duel, read from one manager's side.**
 *
 * The row the manager page's
 * [Duelle tab](../components/manager/ManagerPerformanceTab.tsx) draws, and the
 * reason it is a *side* rather than a {@link Duel}: a season of duels is about
 * one manager, so "their points" and "the opponent's" are the two columns, and
 * a pair of symmetrical sides would make every row ask which half is yours.
 *
 * Built per matchday from `ranking?dayNumber=`, the only payload that carries
 * a pairing — see [`useManagerDuels`](./hooks/useManagerDuels.ts).
 */
export interface ManagerSeasonDuel {
  day: number
  /** What this manager scored on the matchday. */
  points: number
  /**
   * Who they were drawn against. **Absent for a bye** — an odd-sized league
   * leaves one manager out each matchday, and that is a row with a score and
   * no duel rather than a row to drop.
   */
  opponent?: DuelSide
  /** What the opponent scored, `0` before kick-off and for a bye. */
  opponentPoints: number
  /** Duel points earned on the day (`hhmp`) — 3 for a win, 0 for a loss. */
  duelPoints?: number
  /**
   * How it went. `undefined` until the matchday is **over**: level at `0` in
   * the third minute is not a draw, which is the same gate the header's duel
   * strip and the standings' outcome line apply.
   */
  result?: DuelResult
  /** Is the matchday being played right now? Tints the scoreline. */
  isLive: boolean
}

/** Won, drawn and lost over a run of duels. */
export interface DuelRecord {
  won: number
  drawn: number
  lost: number
}

/**
 * A manager's record over the duels they have **finished**.
 *
 * A duel still being played has no result yet ({@link ManagerSeasonDuel.result}
 * is `undefined`) and is counted in none of the three — a tally that moved
 * while a matchday ran would claim a win nobody has.
 */
export function duelRecordOf(duels: ManagerSeasonDuel[]): DuelRecord {
  const record: DuelRecord = { won: 0, drawn: 0, lost: 0 }
  for (const duel of duels) {
    if (duel.result === 'won') record.won += 1
    else if (duel.result === 'drawn') record.drawn += 1
    else if (duel.result === 'lost') record.lost += 1
  }
  return record
}

/**
 * **Chicago scoring: the winner takes the margin, the loser takes nothing.**
 *
 * An alternative way of scoring the very same duels Kickbase awards 3/1/0 for
 * — a win is worth *how much* it was won by, so a 410:120 is worth 290 and a
 * 410:409 is worth 1. Nothing is awarded for a draw (the margin is nought
 * anyway) and nothing for a loss; a manager's Chicago total is therefore never
 * negative, whatever their points did.
 *
 * It is **the app's own scoring, not Kickbase's** — there is no field for it on
 * any payload, so it is computed from the two matchday totals the same way the
 * [outcome](../api/hooks/useRanking.ts) is. One function because two screens
 * add it up: the standings'
 * [Chicago table](../pages/RankingPage.tsx) over a whole league, and a
 * manager's [season of duels](../components/manager/ManagerPerformanceTab.tsx)
 * over one manager. Written twice, the two could disagree about what a draw is
 * worth. See [Ranking](../../docs/pages/ranking.md#chicago-mode).
 */
export function chicagoPointsOf(own: number, opponent: number): number {
  return own > opponent ? own - opponent : 0
}

/**
 * **How a duel went, from the two matchday totals** — the one comparison the
 * whole app reads a duel through.
 *
 * Never from `hhmp`. That field is the duel points Kickbase awarded, and
 * reading 3/1/0 back out of it would be an inference about a scale the API
 * never states — a league that scored duels differently would silently
 * mislabel every row. Both managers' `mdp` are in the same payload, so the
 * comparison is ground truth.
 *
 * It says nothing about *whether* a result may be claimed yet: a duel under
 * way is level at `0` in the third minute, and `drawn` is the one thing that
 * is not. Callers gate on the matchday being over —
 * [`duelResultOf`](../api/hooks/useRanking.ts) for the current duel, the
 * [form strip](./hooks/useDuelForm.ts) for the five behind it.
 */
export function duelResultFrom(own: number, opponent: number): DuelResult {
  if (own > opponent) return 'won'
  if (own < opponent) return 'lost'
  return 'drawn'
}

/* -------------------------------------------------------------------------- */
/* One matchday's rosters — duel detail, and the squad's live view             */
/* -------------------------------------------------------------------------- */

/**
 * What a player is doing on the duel's matchday.
 *
 * `bench` is about the *manager's* choice; the other four are about the
 * player's real-world match. Kept as one union because that is how the row
 * reads to a user — one word saying whether this player can still score.
 */
export type DuelPlayerStatus =
  'bench' | 'open' | 'playing' | 'substituted' | 'finished'

export const DUEL_PLAYER_STATUS_LABEL: Record<DuelPlayerStatus, string> = {
  bench: 'Bank',
  open: 'Offen',
  playing: 'Läuft',
  substituted: 'Ausgewechselt',
  finished: 'Beendet',
}

/**
 * Where the **club** has put a player, once it has named its team.
 *
 * A different speaker from {@link DuelPlayerStatus}, and the distinction is the
 * whole point: `bench` there is the *manager's* decision, made in Kickbase and
 * known all week, while `bench` here is the *club's*, published about an hour
 * before kick-off and the single most valuable thing anybody can learn in that
 * hour. A player can easily be in one and not the other — fielded by his
 * manager, left out by his club, which is precisely the case worth spotting.
 *
 * Only ever set from an **official** sheet — see
 * [`useTeamSheets`](./hooks/useTeamSheets.ts). A predicted lineup is a
 * different claim and does not get to wear this.
 */
export type TeamSheetRole = 'starting' | 'bench' | 'out'

export const TEAM_SHEET_ROLE_LABEL: Record<TeamSheetRole, string> = {
  starting: 'Startelf',
  bench: 'Ersatzbank',
  out: 'Nicht im Kader',
}

/**
 * One player on one matchday: who they are, what their match is doing, what
 * they scored.
 *
 * Named for the duel page it was written for, and **also what the squad
 * page's live view renders** — a manager's own team on the running matchday is
 * one side of a duel with the opponent left out, right down to the bench rows
 * and the unknown-versus-zero distinction on `points`. Rather than a
 * near-identical second model, that view builds these from its own squad; the
 * only field it has no use for is `managerId`, which is why that one is
 * optional.
 */
export interface DuelPlayer {
  id: string
  name: string
  teamId: string
  /**
   * `undefined` when nothing on hand knows it.
   *
   * Optional since the matchday snapshot became the source of who was in a
   * squad: that payload does not reliably carry `pos`, and a player
   * transferred away since is in no current squad either. A row renders `–`
   * for the label; the pitch cannot place him and says how many it left out,
   * which is the honest option — `toPosition()`'s midfield default would put
   * a stranger in the middle of the park and look deliberate.
   */
  position?: PositionKey
  /** Lineup slot (0-based), or `undefined` when benched. */
  lineupOrder?: number
  status: DuelPlayerStatus
  /**
   * Points for the duel's matchday.
   *
   * `undefined` means *not known* — the request is still in flight, or the
   * matchday has not been played. It is deliberately not `0`, which would
   * claim the player featured and scored nothing.
   */
  points?: number
  /** 0 = fit; anything else is injured / suspended / away. */
  availability: number
  image?: string
  /** The player's club fixture that matchday. */
  fixture?: MatchdayFixture
  /**
   * That match as it stands right now — score, minute, events.
   *
   * `undefined` before kick-off (there is nothing to fetch) and while the
   * request is in flight. Rows fall back to the fixture's own goals, which are
   * correct for a settled matchday and stale for a running one.
   */
  live?: LiveMatch
  /** What this player did in that match, one tally per kind. */
  events?: MatchEventTally[]
  /**
   * What his **club** has named him as, when the sheet is out and the match has
   * not kicked off.
   *
   * `undefined` for all but the last hour or so before a kick-off: until the
   * clubs publish, nobody knows, and once the match is running the points and
   * the scoreline say more than a team sheet can. See
   * [`useTeamSheets`](./hooks/useTeamSheets.ts).
   */
  sheet?: TeamSheetRole
  /**
   * Which side of the duel they belong to.
   *
   * Absent when there are no sides to tell apart — the live view of one's own
   * squad, where every row belongs to the same manager.
   */
  managerId?: string
}

/* -------------------------------------------------------------------------- */
/* One match, live                                                            */
/* -------------------------------------------------------------------------- */

/** Something that happened in a match, attributed to a player. */
export interface LiveMatchEvent {
  playerId: string
  playerName?: string
  teamId?: string
  /** Event code, on the {@link MATCH_EVENT} scale. */
  kind: number
  /** Minute it happened. */
  minute: number
}

/**
 * **What part a player took in a match that has kicked off** — the fact the
 * team sheet was a forecast of.
 *
 *  - `started` — in the eleven, and not (known to be) taken off;
 *  - `substitutedOff` — started, and went off;
 *  - `substitutedIn` — came off the bench;
 *  - `substitutedInAndOff` — came on and went off again;
 *  - `benched` — in the squad, on the club's bench, never used (so far);
 *  - `notInSquad` — named in neither list.
 *
 * Out of the match's own lineups and substitution events — see
 * [`useLiveMatches`](./hooks/useLiveMatches.ts).
 */
export type MatchPart =
  | 'started'
  | 'substitutedOff'
  | 'substitutedIn'
  | 'substitutedInAndOff'
  | 'benched'
  | 'notInSquad'

/**
 * A player's {@link MatchPart} with the two things a mark needs beside it.
 *
 * `minutes` is **how long he was on the pitch**, out of the substitution
 * minutes and capped at ninety: a starter who stayed on has 90, one taken off
 * in the 67th has 67, a substitute who came on then has 23. Stoppage time is
 * not counted — the feed stamps a 93rd-minute change as `93`, and "played 93
 * of 90" helps nobody. Absent for a player who never came on.
 *
 * `isOver` is whether the match has finished, which is what decides how the
 * part is drawn: while it runs the question is *is he on the pitch now*, and
 * afterwards *how much of it did he play*.
 */
export interface MatchInvolvement {
  part: MatchPart
  minutes?: number
  isOver: boolean
}

export const MATCH_PART_LABEL: Record<MatchPart, string> = {
  started: 'Startelf',
  substitutedOff: 'Startelf, ausgewechselt',
  substitutedIn: 'eingewechselt',
  substitutedInAndOff: 'ein- und wieder ausgewechselt',
  benched: 'auf der Vereinsbank, nicht eingesetzt',
  notInSquad: 'nicht im Kader',
}

/**
 * Where one match stands right now, from
 * `/v4/matches/{matchId}/details`.
 *
 * The score here is the **only fresh one**: the fixture list carries goals too
 * but is cached for an hour, being the whole season, so a page watching a
 * match cannot use it. This also brings the two things nothing else had — the
 * minute, and the events.
 */
export interface LiveMatch {
  matchId: string
  /** The minute, past 90 in stoppage time. */
  minute: number
  /** The API reports it played to the end (`mst === 2`). */
  isFinished: boolean
  goalsHome?: number
  goalsAway?: number
  /** Which side is home, so a score can be read from either team's view. */
  homeTeamId?: string
  /** Everything attributable to a player, newest first. */
  events: LiveMatchEvent[]
  /** Those events per player, collapsed to one tally per kind. */
  eventsByPlayerId: Map<string, MatchEventTally[]>
  /**
   * Each player's {@link MatchPart}, for both clubs' whole squads. **Empty**
   * where the payload carried no lineups; a player it does not hold while it
   * is non-empty was in neither list — see `matchPartOf`.
   */
  partByPlayerId: Map<string, MatchInvolvement>
}

/**
 * The score as **this** team's players would read it: theirs first.
 *
 * The payload is home-and-away; a row belongs to one club, and "2:1" has to
 * mean that club is winning or the colour of the row lies.
 */
export function liveScoreFor(
  live: LiveMatch,
  teamId: string,
): { for?: number; against?: number } {
  const isHome = live.homeTeamId === teamId
  return isHome
    ? { for: live.goalsHome, against: live.goalsAway }
    : { for: live.goalsAway, against: live.goalsHome }
}

/* -------------------------------------------------------------------------- */
/* A matchday's fixtures, and one match in full                               */
/* -------------------------------------------------------------------------- */

/** One club, as a fixture names it. */
export interface MatchTeam {
  id: string
  /** Full club name, when the payload carries one. */
  name?: string
  /** Short symbol, e.g. `"FCB"`. Falls back to the id. */
  symbol: string
  /** Crest, CDN-relative. */
  image?: string
}

/**
 * One match of a matchday, **as a match** rather than from a team's side.
 *
 * {@link MatchdayFixture} answers "what is this player's club doing", which is
 * why it is keyed by team and resolves an `opponent`. A fixture *list* answers
 * "who plays whom", so here home and away stay where they are and neither side
 * is privileged. Both are selected out of the same season payload — see
 * [`useMatchday`](./hooks/useMatchday.ts).
 *
 * It carries the two fields {@link fixtureState} needs, so a match's state is
 * read the same way a player's fixture is.
 */
export interface MatchdayMatch {
  matchId: string
  day: number
  /** Kick-off, ISO 8601. */
  kickoff: string
  /** The API reports the match played to the end (`st === 2`). */
  isFinished: boolean
  home: MatchTeam
  away: MatchTeam
  /** Goals, once they exist. */
  goalsHome?: number
  goalsAway?: number
}

/**
 * One player in a match's **real-world** lineup, plus everything the app can
 * find out about him.
 *
 * The first four fields are all `/matches/{id}/details` carries — it has no
 * points and no notion of a Kickbase league. The rest is layered on from the
 * per-player fan-out and the league standings: see
 * [`useMatchLineup`](./hooks/useMatchLineup.ts).
 */
export interface MatchPlayer {
  id: string
  /** Last name, as the match payload spells it. */
  name: string
  teamId: string
  /**
   * `undefined` when the match payload omits `pos` and the player's own detail
   * has not arrived. The pitch cannot place him and says how many it left out
   * rather than defaulting him into midfield.
   */
  position?: PositionKey
  image?: string
  /**
   * Kickbase points for this matchday.
   *
   * `undefined` means *not known* — before kick-off there is nothing to read,
   * and during the match the request may still be in flight. Deliberately not
   * `0`, which would claim he played and scored nothing.
   */
  points?: number
  /** The league manager who owns him, when anybody does. */
  owner?: MatchPlayerOwner
  /** What he did in this match, one tally per kind. */
  events?: MatchEventTally[]
  /** Whether he was swapped, from the match's own event feed. */
  role?: 'substitutedIn' | 'substitutedOff' | 'substitutedInAndOff'
  /**
   * What part he took and for how long, once the match has kicked off — the
   * tab behind his portrait. See {@link MatchInvolvement}.
   */
  involvement?: MatchInvolvement
}

/** Nobody owns the player. The API sends the string, not an absent field. */
const NO_OWNER = '0'

/**
 * The wire's `oui`, narrowed to an owning manager's id.
 *
 * Unowned players carry the *string* `"0"` rather than an absent field, which
 * is a trap worth having in exactly one place: read naively it is a truthy id
 * that matches no manager, so every free agent would show as owned by a
 * manager the app cannot find.
 */
export function toOwnerId(oui: string | undefined): string | undefined {
  return oui === undefined || oui === NO_OWNER ? undefined : oui
}

/**
 * Where an ownership badge's claim comes from — and therefore what it means.
 *
 *  - **`matchdayLineup`** — the manager had this player *on this matchday*, from
 *    that manager's own snapshot (`lp`/`nlp` under `?dayNumber=`). The
 *    historical truth, and the only correct answer for a matchday that has been
 *    played. {@link MatchPlayerOwner.wasFielded} then says whether he was in
 *    the eleven or only in the squad.
 *  - **`currentOwner`** — the manager owns him *now*, from `oui` on the player
 *    detail. The last-resort fallback, for a matchday the snapshot has nothing
 *    at all for.
 *
 * The distinction is not cosmetic, and both wrong answers have been shipped
 * once. Reading `oui` for a past matchday badges every player transferred since
 * with his **new** manager. Reading `us` on the snapshot — which looks like a
 * league-wide gift — reports the lineups as they stand **now**, because it
 * ignores `dayNumber`. Only the per-manager `lp`/`nlp` honours the parameter.
 */
export type OwnerSource = 'matchdayLineup' | 'currentOwner'

/** A manager in the viewer's league, against a player in this match. */
export interface MatchPlayerOwner {
  id: string
  name: string
  image?: string
  /** True when the signed-in user is the manager. */
  isViewer: boolean
  /** What the badge is actually asserting — see {@link OwnerSource}. */
  source: OwnerSource
  /**
   * He was in that manager's **lineup**, not merely in his squad.
   *
   * Only meaningful for `matchdayLineup`; a `currentOwner` badge says nothing
   * about any lineup and leaves this `false`. It is the difference between "he
   * played for me" and "I owned him and left him out", which is exactly the
   * question a manager brings to a match he lost points on.
   */
  wasFielded: boolean
}

/** One manager's claim on one player, on one matchday. */
export interface MatchdayOwnership {
  managerId: string
  /** In his lineup (`lp`), rather than merely in his squad (`nlp`). */
  wasFielded: boolean
}

/**
 * Who had which player, across the whole league, on one matchday.
 *
 * Assembled from each manager's own `lp`/`nlp` — one request per manager, which
 * is the only shape of this question the API answers honestly. See
 * [`useMatchdayLineups`](./hooks/useMatchdaySquad.ts) for why `us` on the same
 * payload is not it.
 */
export interface MatchdayLineups {
  /** Player id → the manager who had him, and whether he was fielded. */
  byPlayerId: Map<string, MatchdayOwnership>
  /**
   * Not one manager's squad came back with anything.
   *
   * A matchday out of range, or one from before the league existed. **Not**
   * "nobody owned anybody" — the caller has to tell those apart and fall back
   * rather than drop every badge.
   */
  isEmpty: boolean
  /** True while any manager's snapshot is still in flight. */
  isPending: boolean
}

/**
 * One club's team sheet for a match.
 *
 * **No formation, and the payload has none either.** `ts1`/`ts2` were taken for
 * formation strings and drawn in the pitch's corner labels for exactly as long
 * as it took to see that a dashed run of digits at 10px reads as a date. It
 * read as a date because it **is** one: they are each club's team-sheet
 * publication time — 57 and 56 minutes before kick-off when this was finally
 * watched live. The corner carries the team's points total instead, which
 * nothing else on the screen added up.
 */
export interface MatchLineup {
  team: MatchTeam
  /** The starting eleven, in the order the payload lists it. */
  starters: MatchPlayer[]
  /** The rest of the match-day squad. */
  substitutes: MatchPlayer[]
}

/**
 * One match in full, from `/v4/matches/{matchId}/details`.
 *
 * The richer sibling of {@link LiveMatch}, which reduces the same payload to
 * what a *player row* needs. Both map the one cached response, so opening a
 * match from a matchday list costs no request — see
 * [`useMatchDetails`](./hooks/useMatchDetails.ts).
 *
 * **No `matchId`.** The response does not echo the id it was asked for, and
 * inventing one here would mean either a lie or a per-match `select`. Every
 * caller already holds the {@link MatchdayMatch} it navigated by, which is
 * where the id, the matchday and the authoritative state all come from.
 */
export interface MatchDetail {
  home: MatchTeam
  away: MatchTeam
  goalsHome?: number
  goalsAway?: number
  /** The minute, past 90 in stoppage time. */
  minute: number
  /** The API reports it played to the end (`mst === 2`). */
  isFinished: boolean
  /** Kick-off, ISO 8601, when the payload names one. */
  kickoff?: string
  /**
   * **Both clubs have named their teams.**
   *
   * Read from the sheets themselves — a match outside the publication window
   * answers with empty lineup arrays, and Kickbase serves no prediction here to
   * confuse with the real thing. It used to be `il`, which sounded like exactly
   * this field and is `false` in every state ever observed, including twenty
   * minutes before kick-off with both sheets out; see
   * [the API notes](../../docs/api/matches.md#il-means-nothing-here-the-sheet-itself-is-the-signal).
   */
  isLineupOfficial: boolean
  home11: MatchLineup
  away11: MatchLineup
  /** Everything that happened, newest first. */
  events: MatchTimelineEvent[]
  /** Those events per player, collapsed to one tally per kind. */
  eventsByPlayerId: Map<string, MatchEventTally[]>
}

/* --- The timeline --------------------------------------------------------- */

/**
 * What a timeline entry can be.
 *
 * {@link MatchEventKind} plus `substitution`, which the badge scale
 * deliberately leaves out: on a player's row a swap says where he was rather
 * than what he did, but on a *match* timeline it is one of the events the
 * viewer came for.
 *
 * The two wire codes for a swap (`SUBSTITUTED_IN` and `SUBSTITUTED_OFF`) both
 * collapse to this one kind. A real feed was observed to carry only the
 * incoming one, with the outgoing player folded in as `rev` — see
 * {@link MatchTimelineEvent.relatedName}.
 */
export type TimelineEventKind = MatchEventKind | 'substitution'

/** Spelled-out name for a timeline entry's kind. */
export function timelineEventLabel(kind: TimelineEventKind): string {
  return kind === 'substitution' ? 'Wechsel' : MATCH_EVENT_LABEL[kind]
}

/**
 * The wire's `ke`, narrowed for a timeline.
 *
 * A code that maps to nothing degrades to `undefined` and the entry is dropped:
 * Kickbase can add an event kind, and a match timeline is not the place to find
 * out about it via an unlabelled marker.
 */
export function toTimelineKind(code: number): TimelineEventKind | undefined {
  if (
    code === MATCH_EVENT.SUBSTITUTED_IN ||
    code === MATCH_EVENT.SUBSTITUTED_OFF
  ) {
    return 'substitution'
  }
  return toMatchEventKind(code)
}

/** Something that happened in a match, as a timeline reads it. */
export interface MatchTimelineEvent {
  kind: TimelineEventKind
  /** Minute it happened, as the API counts it. */
  minute: number
  /** `undefined` when the feed names no club — it has not been seen. */
  teamId?: string
  playerId?: string
  playerName?: string
  /**
   * The **other** player the feed folds into the entry: the assist on a goal,
   * the player coming off in a substitution.
   *
   * A name and nothing else, on purpose — the nested `rev` entry carries
   * `pi: "0"` even when `pn` names somebody, so the related player cannot be
   * identified by id and cannot be linked to.
   */
  relatedName?: string
  /**
   * For a substitution, which way it went — `undefined` for every other kind.
   *
   * Both wire codes collapse to the `substitution` kind, but the direction is
   * worth keeping: it is an arrow on the timeline row and it is how the
   * [match lineup](./hooks/useMatchLineup.ts) works out who came on.
   *
   * A real feed was observed to carry only `SUBSTITUTED_IN` — ten of them for
   * a match's ten substitutions, none of the outgoing code — so `off` is
   * declared and may never appear. The player going the other way is named in
   * {@link relatedName}.
   */
  swap?: 'in' | 'off'
}

/**
 * The three structural moments of a match.
 *
 * **Derived from the match's state, not read from the feed.** The feed does
 * carry match-level entries — they are the ones with `pi: "0"` — but their `ke`
 * codes are not on the player scale and have not been identified, so believing
 * a guess would put a mislabelled marker in the middle of a real timeline.
 * Kick-off, half-time and the final whistle are all implied by data the app
 * already trusts (the kick-off time, the minute, `st`), which is why they are
 * computed here instead. See
 * [Match detail](../../docs/pages/match-detail.md#the-structural-markers).
 */
export type TimelineMarker = 'kickoff' | 'halfTime' | 'fullTime'

export const TIMELINE_MARKER_LABEL: Record<TimelineMarker, string> = {
  kickoff: 'Anpfiff',
  halfTime: 'Halbzeit',
  fullTime: 'Abpfiff',
}

/** One row of a match timeline: an event, or one of the three whistles. */
export type MatchTimelineItem =
  | { kind: 'event'; id: string; event: MatchTimelineEvent }
  | { kind: 'marker'; id: string; marker: TimelineMarker }

/** The minute the first half is taken to end at. */
const HALF_TIME_MINUTE = 45

/**
 * The match's events with the whistles woven in, **newest first**.
 *
 * Newest first because the timeline's live case is the one that matters: what
 * just happened belongs where the eye lands, not at the end of a list that
 * grows downwards for two hours. So the final whistle heads the list once it
 * has blown and the kick-off closes it.
 *
 * Half-time goes in between the last event of the first half and the first of
 * the second — it is a divider derived from the minutes, and it appears only
 * once the match has actually reached it.
 *
 * `state` is passed in rather than read off `detail` because the two can
 * legitimately disagree: `mst` on the match payload is what the *server* says,
 * while the fixture list's `st` is what the app (and
 * [the live development profile](../dev/simulation.ts)) treats as the truth
 * about a matchday.
 */
export function matchTimeline(
  detail: MatchDetail,
  state: FixtureState,
): MatchTimelineItem[] {
  if (state === 'upcoming') return []

  const items: MatchTimelineItem[] = []
  if (state === 'finished') {
    items.push({ kind: 'marker', id: 'fullTime', marker: 'fullTime' })
  }

  // Descending by minute, with the feed's own order breaking ties — two goals
  // in the same minute should stay in the order Kickbase reported them.
  const ordered = detail.events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => b.event.minute - a.event.minute || a.index - b.index)

  const reachedHalfTime =
    state === 'finished' || detail.minute > HALF_TIME_MINUTE
  let halfTimeDone = !reachedHalfTime

  for (const { event, index } of ordered) {
    if (!halfTimeDone && event.minute <= HALF_TIME_MINUTE) {
      items.push({ kind: 'marker', id: 'halfTime', marker: 'halfTime' })
      halfTimeDone = true
    }
    items.push({
      kind: 'event',
      id: `${String(index)}:${event.playerId ?? ''}`,
      event,
    })
  }

  // A second half under way in which nothing has happened yet: the divider
  // still belongs, above the kick-off and below the first-half events.
  if (!halfTimeDone) {
    items.push({ kind: 'marker', id: 'halfTime', marker: 'halfTime' })
  }

  items.push({ kind: 'marker', id: 'kickoff', marker: 'kickoff' })
  return items
}

/**
 * Which side of the match an event belongs to, or `undefined` when the feed
 * names no club.
 */
export function eventSide(
  event: MatchTimelineEvent,
  detail: MatchDetail,
): 'home' | 'away' | undefined {
  if (event.teamId === undefined) return undefined
  if (event.teamId === detail.home.id) return 'home'
  if (event.teamId === detail.away.id) return 'away'
  return undefined
}

/** One player in a {@link MatchdaySquad}. */
export interface MatchdaySquadPlayer {
  id: string
  name: string
  teamId: string
  /**
   * `undefined` when neither the snapshot nor the caller's squad knows it —
   * which in practice means a player transferred away since that matchday.
   * Deliberately not defaulted: inventing a position would place a stranger
   * in midfield on the pitch and look like a fact.
   */
  position?: PositionKey
  /** 0 = fit; anything else is injured / suspended / away. */
  availability: number
  image?: string
  /** In the lineup that matchday, as the snapshot's `lp`/`nlp` split says. */
  wasFielded: boolean
  /**
   * The **running** tally for that matchday, straight out of the snapshot.
   *
   * The one live source of a per-player score that is not a request per player:
   * one team-centre response carries it for a whole squad, and the figures sum
   * exactly to the manager's own matchday total in the standings — verified on
   * 2026-09-05 mid-matchday, 291 against a published `mdp` of 291.
   *
   * **It is not the settled score.** It is frozen when the match ends and never
   * reconciled: a finished match read `-8` here against `-14` from `ph`,
   * `tp` and `/performance` alike. So it is handed to
   * [`useMatchdayPoints`](../hooks/useMatchdayPoints.ts) as
   * `livePoints`, which ranks it *below* the settled score and above nothing —
   * exactly where it belongs.
   *
   * Absent rather than `0` for a player accruing nothing, as everywhere else.
   */
  livePoints?: number
}

/**
 * One manager's squad **as it stood on one matchday**.
 *
 * The historical truth, from `users/{uid}/teamcenter?dayNumber=` — not today's
 * squad with an old matchday's points beside it, which is what every view had
 * to settle for before that endpoint was found.
 */
export interface MatchdaySquad {
  day: number
  /** The manager's display name, as the snapshot reports it. */
  managerName?: string
  /** The eleven that was fielded, in the order the payload lists them. */
  fielded: MatchdaySquadPlayer[]
  /** Everyone else in the squad that matchday. */
  bench: MatchdaySquadPlayer[]
  /**
   * The API had nothing for this matchday — out of range, or before the league
   * existed. **Not** "fielded nobody": it answers 200 with empty lists, so a
   * caller has to tell the two apart and fall back rather than render a blank
   * team as fact.
   */
  isEmpty: boolean
}

/**
 * Is the matchday snapshot usable, or does the caller have to fall back to
 * today's squad and its `lo`?
 *
 * The snapshot is the only source that knows a squad *as it stood*, so the
 * answer should be "always". It is not, for one measured reason: **`lp` is
 * empty until the matchday starts.** Probed six hours before kick-off, the
 * snapshot returned `lp: []` with all fifteen players in `nlp`, while `/squad`
 * plainly had eleven fielded with `lo` `0…10`. So it fills at or after the
 * first kick-off.
 *
 * An earlier version of this gated on the matchday being **finished**, which
 * was safe and too crude by half: a live matchday fell back to today's squad,
 * and so did every matchday under `dev:live`, since the simulation marks the
 * replayed one unfinished on purpose. The data was there and the app refused
 * it.
 *
 * So the test is completeness, not the clock:
 *
 *  - **No lineup at all** → fall back. This is the pre-kick-off case, and also
 *    a matchday before the league existed.
 *  - **Matchday settled** → trust it, whatever the count. A manager who
 *    fielded nine that day really did field nine, and `lo` cannot tell you
 *    that any more.
 *  - **Matchday running** → trust it only once it holds at least as many
 *    players as are fielded today. If `lp` turns out to fill per match rather
 *    than all at once, this is what stops a half-filled lineup being drawn as
 *    the whole team, with the rest wrongly on the bench and an empty-slot
 *    penalty to match.
 *
 * `todaysFieldedCount` is the count from the manager's current squad — the
 * lineup Kickbase locked at kick-off, and therefore the number the snapshot
 * has to reach before it can be believed mid-matchday.
 */
export function canUseMatchdaySquad(
  snapshot: MatchdaySquad | undefined,
  todaysFieldedCount: number,
  isSettled: boolean,
): boolean {
  if (snapshot === undefined || snapshot.isEmpty) return false
  if (snapshot.fielded.length === 0) return false
  if (isSettled) return true
  return snapshot.fielded.length >= todaysFieldedCount
}

/**
 * Has every match of a matchday been played to the end?
 *
 * The API's own `st === 2` on all of them, which is what
 * {@link SeasonMatchday.isFinished} means too — deliberately not a clock
 * comparison, so a simulated clock cannot make a matchday look settled when it
 * is not.
 */
export function areFixturesSettled(
  fixtureByTeamId: Map<string, MatchdayFixture> | undefined,
): boolean {
  if (fixtureByTeamId === undefined || fixtureByTeamId.size === 0) return false
  return [...fixtureByTeamId.values()].every((fixture) => fixture.isFinished)
}

/**
 * What to put in a player's one figure slot — the plate under a portrait, or
 * the number at the end of a row.
 *
 * `points` was the only case for a long time, and `–` stood in for all the
 * others. That dash is the least informative thing that could go there: on a
 * Friday evening most of a lineup has not kicked off, so a pitch of eleven
 * dashes said nothing at all.
 */
export type PlayerFigure =
  | { kind: 'points'; points: number }
  | { kind: 'bench' }
  | { kind: 'kickoff'; kickoff: string }
  | { kind: 'unknown' }

/**
 * Which of the four applies, in priority order.
 *
 *  1. **Points, whenever they are known.** Even for a benched player: they are
 *     the most informative thing available, and a bench that outscored the
 *     eleven is the whole reason benches are on screen.
 *  2. **`bench` otherwise.** For a player who did not play, a kick-off time
 *     would be actively misleading — his match starting changes nothing,
 *     because his points will never count.
 *  3. **The kick-off**, for a fielded player whose match is still to come.
 *     "18:30" answers the question the dash left hanging.
 *  4. **`unknown`** only when there is genuinely nothing to say: no fixture
 *     that matchday, or a match under way whose points have not arrived.
 *
 * The decision lives here and the wording lives in the components, so the two
 * pitches and the two lists cannot drift apart on the rule while differing on
 * the styling, which they must.
 */
export function playerFigure(
  player: Pick<DuelPlayer, 'points' | 'status' | 'fixture'>,
  now: number = nowMs(),
): PlayerFigure {
  if (player.points !== undefined) {
    return { kind: 'points', points: player.points }
  }
  if (player.status === 'bench') return { kind: 'bench' }
  if (
    player.fixture !== undefined &&
    fixtureState(player.fixture, now) === 'upcoming'
  ) {
    return { kind: 'kickoff', kickoff: player.fixture.kickoff }
  }
  return { kind: 'unknown' }
}

/**
 * **Is his match still to come?** — which is the window in which a figure
 * about what he *will* score is worth anything at all.
 *
 * Deliberately not the same question as {@link playerFigure} answering
 * `kickoff`. That case is a *fielded* player before kick-off; this is also
 * true of a benched one, whose expected points are the counterfactual the
 * bench is on screen for — *him, instead of the one I picked*. Both want the
 * prediction; only the fielded one has a kick-off time in his figure slot.
 *
 * `points !== undefined` is the disqualifier rather than the fixture's clock
 * alone: once Kickbase has scored him the guess is settled, and an expectation
 * next to a real figure would be an invitation to argue with the past.
 */
export function isBeforeKickoff(
  player: Pick<DuelPlayer, 'points' | 'fixture'>,
  now: number = nowMs(),
): boolean {
  if (player.points !== undefined) return false
  if (player.fixture === undefined) return false
  return fixtureState(player.fixture, now) === 'upcoming'
}

/**
 * **Is his match over and his score in?** — the window in which a prediction
 * about him stops being a forecast and becomes something that can be marked.
 *
 * The exact complement of {@link isBeforeKickoff} at the other end of the
 * match: that one asks whether a figure about the future is still worth
 * drawing, this one whether the past is settled enough to hold the model to
 * it. Everything between the two — a running match, a half-arrived score — is
 * neither: the prediction is for ninety minutes, so putting it beside a figure
 * that is still climbing would compare two different things and flatter or
 * damn the model by the clock.
 *
 * Both halves are required. `isFinished` without points is a match the API has
 * closed and not yet scored, and points without `isFinished` is a running
 * tally.
 *
 * True for a **benched** player too, for the reason the bench is on screen at
 * all: *the model said 240 and he got 60, on my bench* is the same question as
 * on the grass, asked about a choice that was already made.
 */
export function isSettled(
  player: Pick<DuelPlayer, 'points' | 'fixture'>,
  now: number = nowMs(),
): boolean {
  if (player.points === undefined) return false
  if (player.fixture === undefined) return false
  return fixtureState(player.fixture, now) === 'finished'
}

/**
 * Sort comparator: **best first**, and a player with no points yet sorts
 * **last** rather than as zero — not knowing is not the same as nothing.
 *
 * Ties, including the tie between two unknowns, fall back to the name so the
 * order is stable while points arrive one request at a time.
 */
export function byMatchdayPoints(a: DuelPlayer, b: DuelPlayer): number {
  if (a.points === undefined && b.points === undefined) {
    return a.name.localeCompare(b.name)
  }
  if (a.points === undefined) return 1
  if (b.points === undefined) return -1
  return b.points - a.points || a.name.localeCompare(b.name)
}

/** One manager's team as it stands in a duel. */
export interface DuelRoster {
  manager: DuelSide
  /** Fielded players, in lineup-slot order. */
  lineup: DuelPlayer[]
  /** Everyone else. */
  bench: DuelPlayer[]
  /**
   * Kickbase's own total for the matchday — **not** the sum of the rows.
   *
   * The two can differ: the totals come straight from the standings, while the
   * rows are assembled from separate requests that may still be loading. The
   * authoritative figure is the one shown.
   */
  totalPoints: number
  /** Fielded players whose match is under way. */
  activeMatches: number
  /** Fielded players whose match has not kicked off. */
  openMatches: number
}

/**
 * What a fielded player's row should say.
 *
 * **`substituted` is never returned yet.** Nothing in any observed payload
 * distinguishes a player taken off from one still on the pitch: the manager
 * squad carries only availability (`st`: 0 fit, 2 out), and the live per-player
 * fields are absent outside a running matchday. It is in the union, labelled
 * and styled, so that wiring it up when the field is identified during a live
 * matchday is a change to this one function — see
 * [docs/pages/duel-detail.md](../../docs/pages/duel-detail.md#unverified-ausgewechselt).
 */
export function duelPlayerStatus(
  player: { lineupOrder?: number; fixture?: MatchdayFixture },
  now: number = nowMs(),
): DuelPlayerStatus {
  if (player.lineupOrder === undefined) return 'bench'
  if (player.fixture === undefined) return 'open'

  switch (fixtureState(player.fixture, now)) {
    case 'finished':
      return 'finished'
    case 'running':
      return 'playing'
    default:
      return 'open'
  }
}

/* -------------------------------------------------------------------------- */
/* Lineup probability                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Ligainsider's Startelf-Wahrscheinlichkeit, as the wire's `prob` — **1..5,
 * and lower is more likely.** The scale runs the intuitive way round only if
 * you read it as a ranking rather than a score, which is why it is narrowed to
 * a union here instead of being passed around as a bare number.
 *
 * The tiers were verified against the badges Ligainsider draws inside the
 * team poster (`plpim`), not guessed from the ordering — see
 * [docs/pages/squad.md](../../docs/pages/squad.md#lineup-probability-prob).
 */
export type StartProbability = 1 | 2 | 3 | 4 | 5

/**
 * Everything a tier needs to render, in one place.
 *
 * `label` is the tooltip and the legend's heading; `description` is the line
 * under it in the legend, and exists because the labels alone do not say where
 * the boundaries sit — "fraglich" and "unrealistisch" are not self-evidently
 * different until someone spells out that one might still start.
 */
export const START_PROBABILITY: Record<
  StartProbability,
  { label: string; description: string }
> = {
  1: {
    label: 'Sicher dabei',
    description: 'Steht so gut wie sicher in der Startelf.',
  },
  2: {
    label: 'Wahrscheinlich',
    description: 'Startet voraussichtlich, garantiert ist es nicht.',
  },
  3: {
    label: 'Fraglich',
    description: 'Kann starten oder auf der Bank bleiben — offen.',
  },
  4: {
    label: 'Unrealistisch',
    description: 'Ein Startelf-Einsatz wäre eine Überraschung.',
  },
  5: {
    label: 'Ausgeschlossen',
    description: 'Fällt aus oder sitzt sicher auf der Bank.',
  },
}

/** The tiers in order, for anything that renders all five. */
export const START_PROBABILITY_TIERS: StartProbability[] = [1, 2, 3, 4, 5]

/**
 * Narrow the wire's `prob` to a tier.
 *
 * An unknown value degrades to `undefined` — "no assessment" — rather than
 * throwing or rendering a sixth, unstyled badge. Ligainsider could add a tier
 * and a squad page is not the place to find out.
 */
export function toStartProbability(
  prob: number | undefined,
): StartProbability | undefined {
  if (prob === undefined) return undefined
  return prob >= 1 && prob <= 5 && Number.isInteger(prob)
    ? (prob as StartProbability)
    : undefined
}

export interface SquadMember {
  id: string
  firstName?: string
  lastName: string
  teamId: string
  position: PositionKey
  marketValue: number
  marketValueTrend: MarketValueTrend
  /** Profit/loss versus purchase price, in €. */
  profitLoss: number
  /**
   * Change over the last 24 hours, in €, signed.
   *
   * `undefined` when the squad payload omits `tfhmvt` — it is not a documented
   * field on that endpoint, so absence is treated as "unknown" rather than as
   * a flat 0.
   */
  marketValueChangeDay?: number
  totalPoints: number
  averagePoints: number
  /** 0 means available; anything else is injured / suspended / away. */
  status: number
  /** Lineup-probability tier, or `undefined` when unassessed. */
  startProbability?: StartProbability
  image?: string
  offerCount: number
  /**
   * Lineup slot (`lo` on the wire), **0-based**, or `undefined` when the
   * player is not fielded.
   *
   * Confirmed against real squad payloads: a fielded eleven carries `lo`
   * `0…10` and benched players carry no `lo` at all. Slot `0` is the
   * goalkeeper, then defenders, midfielders and forwards in order — so the
   * slot index alone encodes the formation:
   *
   * ```
   * lo:  0   1  2  3  4   5  6  7  8   9 10
   *     GK  DEF DEF DEF DEF MID MID MID MID FWD FWD   → 4-4-2
   * ```
   *
   * Because `0` is a *valid* slot, membership must be tested with
   * `lineupOrder !== undefined`. Testing `lineupOrder > 0` silently drops the
   * goalkeeper — see `LineupTab`'s seeding.
   */
  lineupOrder?: number
}

/**
 * One player in **another** manager's squad.
 *
 * A smaller shape than {@link SquadMember}, because
 * `/managers/{uid}/squad` is a smaller payload: no offer count, and no `prob`
 * — the lineup probability is fetched per player, as the squad page does for
 * its own gaps. The 24-hour change **is** on it (this comment said otherwise
 * until 2026-09-08, and the Kader drew an arrow with no amount).
 *
 * Deliberately not `SquadMember` with zeros in the gaps: a profit of `0 €` is a
 * claim, and it would be drawn as one — a grey `±0` under every player on the
 * [manager page](../components/manager/ManagerSquadTab.tsx).
 */
export interface ManagerSquadMember {
  id: string
  /** The payload carries the last name only — there is no `fn` on it. */
  lastName: string
  teamId: string
  position: PositionKey
  marketValue: number
  marketValueTrend: MarketValueTrend
  /** Change over the last 24 hours, in € (`tfhmvt`). */
  marketValueChangeDay?: number
  /**
   * **What he has made his owner since he was bought**, in € (`mvgl`).
   *
   * Kickbase gives a rival's purchase price away this far and no further: the
   * gain, not the price it is measured from. That is enough for the figure the
   * [squad lists](../components/squad/ValueMode.tsx) offer beside the
   * overnight change, and it is why this is optional where
   * {@link SquadMember.profitLoss} is not — a payload that omits it leaves a
   * `–`, not a confident nought.
   */
  profitLoss?: number
  /**
   * Lineup-probability tier, when the payload carries `prob`. It has not so
   * far; the Kader fills the gap per player with `useStartProbabilities`.
   */
  startProbability?: StartProbability
  /** Season total. `undefined` when the payload omits `p` entirely. */
  totalPoints?: number
  /** Per matchday. `undefined` for the same reason. */
  averagePoints?: number
  /** 0 means available; anything else is injured / suspended / away. */
  status: number
  image?: string
  /**
   * Is the player in the manager's lineup **as it stands now**?
   *
   * From `lo`, which is 0-based, so this is the `!== undefined` test spelled
   * out once — `lo > 0` silently benches the goalkeeper, the trap
   * {@link SquadMember.lineupOrder} documents at length. The lineup itself is
   * locked at the first kick-off of a matchday, so during one this is what the
   * manager fielded; between matchdays it is what they intend to.
   */
  isFielded: boolean
}

export interface MarketListing {
  id: string
  firstName?: string
  lastName: string
  teamId: string
  position: PositionKey
  marketValue: number
  marketValueTrend: MarketValueTrend
  /** What the seller is asking, in €. */
  price: number
  /**
   * When the listing is settled, as an epoch milli — **`undefined` on a
   * manager's listing**, which has no expiry at all and stands until they
   * withdraw it or accept an offer.
   *
   * Resolved from the wire's `exs` (a live countdown in seconds) against the
   * clock at fetch time, so it survives sitting in the cache: seconds-left
   * read straight off a cached response would be as stale as the response,
   * while an instant stays true.
   */
  expiresAt?: number
  /** When the listing went up, ISO 8601. */
  listedAt?: string
  /** Absent for listings from the computer-run market. */
  seller?: { id: string; name: string; image?: string }
  status: number
  /**
   * Offers **this account can see** — its own, and on a manager's listing the
   * ones made to it. Never a count of what other managers have bid on a
   * computer listing; those are invisible. See `MarketPlayer.ofc`.
   */
  offerCount: number
  /**
   * Those same offers, **highest first** — the ones {@link offerCount} counts.
   *
   * On a computer listing this is one's own bid or nothing at all. On **one's
   * own listing** it is what the league has bid, which is what the market
   * page's [Gebote tab](../components/market/OwnListingsTab.tsx) is built
   * from: the whole seller's side arrives on the market response, so it costs
   * no request of its own.
   *
   * Named managers, **faceless**: `ofs` carries `unm` and no `uim`, so the
   * pictures are filled from the standings where the tab wants one.
   *
   * That bids from *other* managers show up here at all is the documented
   * reading of the visibility rule and is **unproven** (**?**) — probed
   * 2026-09-08 against three own listings, all of which had no bids to carry.
   * The same doubt sits on the per-player endpoint, which is the only other
   * place to ask.
   */
  offers: PlayerListingOffer[]
  /** This account's own standing offer, in €, if it has one. */
  ownOffer?: number
  /** Id of that offer, needed to withdraw it. */
  ownOfferId?: string
  image?: string
  /**
   * Lineup-probability tier, when the market payload carries `prob`.
   *
   * Documented on this endpoint, unlike the squad's, but treated the same way:
   * absent is the normal case — no Membership, off-season, nobody has assessed
   * him — and the row simply draws no badge. The gaps are filled from the
   * player detail by
   * [`useStartProbabilities`](../api/hooks/useStartProbabilities.ts), which
   * costs the market page nothing: it reads the very cache entries the
   * 24-hour move already fetches for every listing.
   */
  startProbability?: StartProbability
}

/**
 * The market, and the two instants the listings are read against.
 *
 * Both arrive on the market response itself rather than having to be found:
 * `mvud` names the nightly market-value recalculation, and `dt` — verified
 * against the fixture list — is the **first kick-off of the current matchday**.
 * They are the two moments that change what a listing is worth, which is why
 * they are worth drawing into a list ordered by expiry.
 */
export interface Market {
  /** Soonest to expire first; manager listings, which never expire, last. */
  listings: MarketListing[]
  /** When market values are next recalculated, epoch ms. */
  marketValueUpdateAt?: number
  /** The current matchday's first kick-off, epoch ms. */
  matchdayStartAt?: number
  /** The matchday {@link matchdayStartAt} belongs to. */
  day?: number
  /**
   * The manager's own team value, in € — the response's `tv`.
   *
   * It is here because it is what the **33 % debt ceiling** is measured
   * against, and the market response is the one place the market page can read
   * it without a second request. See [`offerRules.ts`](../lib/offerRules.ts).
   */
  teamValue?: number
}

/**
 * What a manager pays to buy a listing outright, before haggling.
 *
 * The asking price, unless an offer of one's own already stands — then it is
 * that offer, because the question the market page answers changes once you
 * have bid: not "what would this cost" but "what did I say I would pay".
 */
export function offerBaseline(listing: MarketListing): number {
  return listing.ownOffer ?? listing.price
}

/**
 * **The literal owner name a scout-list entry carries when nobody owns the
 * player** — Kickbase's own name for its own market.
 *
 * It is a *name*, not a flag, which is the one soft spot in this reading: a
 * manager who called himself `Kickbase` would be read as the house. Nothing
 * else on the payload distinguishes the two — there is no owner id on it — and
 * the mis-reading costs a row the wrong owner label rather than anything
 * worse, so the string is taken at face value and named here once.
 */
const HOUSE_OWNER = 'Kickbase'

/**
 * **One player on the viewer's scout list** — Kickbase's own *Scoutliste*, the
 * wishlist marked from a player's page.
 *
 * Richer than the mark the market rows draw: the list answers with a small
 * player row each, so the [scout list](../components/market/ScoutedListTab.tsx)
 * is a page that costs **one request** rather than one per marked player.
 *
 * What it does **not** carry is a date. There is no "marked at" anywhere on
 * the wire — the list's *order* is the only record of when, and it is reliably
 * newest-first (see {@link ScoutedPlayersResponse}). That is why this model
 * has no `scoutedAt`: the app will not invent one, and it is also why the
 * market-value move *since* a player was marked is not drawn anywhere. There
 * is no instant to measure it from.
 */
export interface ScoutedPlayer {
  id: string
  lastName: string
  teamId: string
  position: PositionKey
  marketValue: number
  /** 0 means available; anything else is injured / suspended / away. */
  status: number
  /**
   * **The manager who owns him**, by display name — `undefined` when nobody
   * does, which is what the wire spells `Kickbase`.
   *
   * A name and no id, because the payload has no id on it. The
   * [scout list](../components/market/ScoutedListTab.tsx) matches it against
   * the standings to put a face on the row, exactly as the
   * [feed](../components/events/ActivityFeed.tsx) does with the names it is
   * given.
   */
  ownerName?: string
  /**
   * **He is on the transfer market right now.**
   *
   * True of a Kickbase listing and of a manager's alike — it says *listed*,
   * not *unowned*. The price and the expiry are not on this payload; the
   * market page joins them from the market response it has already fetched.
   */
  isOnMarket: boolean
  image?: string
}

/**
 * The scout list as the app reads it — **in the order the API answered**,
 * which is newest mark first and is the only date the list has.
 */
export function toScoutedPlayers(
  response: ScoutedPlayersResponse | undefined,
): ScoutedPlayer[] {
  return (response?.it ?? []).map((entry) => ({
    id: entry.pi,
    lastName: entry.n ?? '',
    teamId: entry.tid ?? '',
    position: toPosition(entry.pos ?? 0),
    marketValue: entry.mv ?? 0,
    status: entry.st ?? 0,
    // The house is not a manager, and a row that said "Kickbase" under
    // *Besitzer* would be reporting the absence of one as the presence of one.
    ownerName:
      entry.onm === undefined || entry.onm === HOUSE_OWNER
        ? undefined
        : entry.onm,
    isOnMarket: entry.iotm === true,
    image: entry.pim,
  }))
}

/**
 * The signed-in manager's **own** listings, out of the market's mixed array.
 *
 * A listing names its seller (`u`) or has none at all — Kickbase's own — so
 * "mine" is a filter over the one payload and costs no request. Here rather
 * than inline in the two callers because they must agree: the
 * [market page](../pages/MarketPage.tsx) builds the *Gebote* view out of these
 * and the [shell's notice](../components/layout/OfferNotice.tsx) counts the
 * bids on them, and a notice that announced two bids over a view listing three
 * would be worse than no notice.
 *
 * `undefined` for `userId` — the session not read yet — is nobody's listing
 * rather than everybody's.
 */
export function ownListingsOf(
  listings: MarketListing[] | undefined,
  userId: string | undefined,
): MarketListing[] {
  if (listings === undefined || userId === undefined) return []
  return listings.filter((listing) => listing.seller?.id === userId)
}

/**
 * Every bid standing on those listings, flattened — what the seller has to
 * answer.
 *
 * Each listing's own `offers` is already highest-first; across listings the
 * order is the market's, which is the order the *Gebote* cards are in. The
 * result is only ever counted and keyed by {@link PlayerListingOffer.id}, so
 * no further sort would mean anything.
 */
export function offersReceived(
  listings: MarketListing[] | undefined,
  userId: string | undefined,
): PlayerListingOffer[] {
  return ownListingsOf(listings, userId).flatMap((listing) => listing.offers)
}

export interface CompetitionPlayerSummary {
  id: string
  lastName: string
  teamId: string
  position: PositionKey
  points: number
  minutesPlayed: number
  goals: number
  assists: number
  isInjured: boolean
  image?: string
  /** The fixture these points were scored in. */
  matchId?: string
  /**
   * The row's placement, when the source computed one.
   *
   * [pointcast](../api/hooks/usePlayerRanking.ts) ranks with **ties sharing a
   * place** — 1, 1, 3 — which is what a ranking means and what counting the
   * rows cannot produce. Kickbase sends no rank at all, so a live list leaves
   * this `undefined` and the position in the array is the best available
   * answer.
   */
  rank?: number
}

/**
 * The matchday's best players, best first.
 *
 * `day` travels with the list rather than being read off the season schedule,
 * because it is the *endpoint's* notion of "current matchday" and only it can
 * say which matchday these points belong to. The two agree in practice and the
 * page shows the number, so a disagreement would be visible rather than silent.
 *
 * On a season list `day` is the matchday the totals run **through**, which is
 * the same question asked of a running total.
 */
export interface MatchdayTopScorers {
  day: number
  players: CompetitionPlayerSummary[]
  /**
   * Every match of `day` has been played. `undefined` from a source that does
   * not say — Kickbase never does, and the page it feeds knows from the
   * schedule anyway.
   */
  isComplete?: boolean
}

/**
 * One hit from the [player search](../api/hooks/usePlayerSearch.ts).
 *
 * Thinner than every other player model in this file, and deliberately not
 * widened with lookups: a search row's job is to identify the right player and
 * hand him over to [his own page](../pages/PlayerDetailPage.tsx), where the
 * history, the chart and the ownership detail already live.
 *
 * `owner` is a **name and nothing else** — the endpoint serves no manager id
 * and no avatar, so the row can say whose he is but cannot link to them or
 * draw an [`OwnerBadge`](../components/matchday/OwnerBadge.tsx). `undefined`
 * means nobody in the league holds him, which is how the wire's `"Kickbase"`
 * is read.
 */
export interface PlayerSearchResult {
  id: string
  /** Last name — all the endpoint serves. */
  name: string
  teamId?: string
  position?: PositionKey
  image?: string
  /** Market value, in €. */
  marketValue?: number
  /** Availability code (`st`); `0` is fit. See {@link availabilityLabel}. */
  availability: number
  /** The manager in this league who owns him, by name only. */
  owner?: string
  /** He is on the transfer market right now. */
  isListed: boolean
}

export interface TableRow {
  teamId: string
  teamName: string
  teamImage?: string
  placement: number
  previousPlacement?: number
  points: number
  matchesPlayed: number
  goalDifference: number
  kickbasePoints: number
}

/* -------------------------------------------------------------------------- */
/* The whole table, in either currency                                        */
/* -------------------------------------------------------------------------- */

/**
 * Which points the [Saison page](../../docs/pages/season.md) is ranking by.
 *
 * `league` is the real Bundesliga table — three for a win. `kickbase` reorders
 * the same eighteen clubs by what their players have scored in the game, which
 * is a genuinely different table: a side that grinds out 1:0s sits high in one
 * and low in the other.
 */
export type StandingsMode = 'league' | 'kickbase'

/**
 * One club's row, in whichever currency the page is showing.
 *
 * {@link TableRow} plus the two things the API's table cannot answer — the
 * goals **split** and a Kickbase-points rank — so a row carries everything
 * either mode needs and the component picks columns rather than data.
 */
export interface ClubStanding {
  teamId: string
  teamName: string
  teamImage?: string
  /** Rank in the **active** mode. See {@link clubStandings}. */
  rank: number
  /** Places gained since the previous matchday. `league` mode only — see below. */
  movement?: number
  matchesPlayed: number
  /**
   * Goals scored and conceded, derived from the fixture list.
   *
   * `undefined` while that query is still in flight — deliberately not `0:0`,
   * which is a scoreline rather than an absence, and would be indistinguishable
   * from a club that has genuinely played out goalless draws.
   */
  goalsFor?: number
  goalsAgainst?: number
  goalDifference: number
  points: number
  kickbasePoints: number
}

/**
 * The table, ranked by one currency or the other.
 *
 * **League mode does not compute a rank — it uses the API's own `cpl`.**
 * Re-deriving it would mean reimplementing the Bundesliga's tiebreakers (goal
 * difference, then goals scored, then the head-to-head record), and getting
 * that subtly wrong would show a table that disagrees with every other place
 * the reader has seen it. The server has already decided; this sorts by its
 * answer.
 *
 * **Kickbase mode has to compute one**, because no field carries it. Clubs
 * level on Kickbase points *share* a rank — the count of clubs strictly ahead,
 * plus one — rather than being split by whatever order the payload happened to
 * arrive in. Same rule as {@link teamStanding}, which ranks a single club the
 * same way, so the two can never contradict each other.
 *
 * `movement` is only meaningful in league mode: `pcpl` is the club's previous
 * *league* placement, and hanging it off a row that is currently ranked by
 * Kickbase points would draw a green arrow for movement in a different table.
 *
 * Returns `[]` for a missing table rather than throwing — the page renders its
 * pending state off the query, not off this.
 */
export function clubStandings(
  table: readonly TableRow[] | undefined,
  /** Per-club records off the fixture list; absent until that query resolves. */
  recordsByTeam: ReadonlyMap<string, TeamRecord> | undefined,
  mode: StandingsMode,
): ClubStanding[] {
  if (table === undefined) return []

  const rows = table.map((row) => {
    const record = recordsByTeam?.get(row.teamId)

    return {
      teamId: row.teamId,
      teamName: row.teamName,
      teamImage: row.teamImage,
      rank:
        mode === 'league'
          ? row.placement
          : // Strictly greater, so a tie shares a rank.
            table.filter((other) => other.kickbasePoints > row.kickbasePoints)
              .length + 1,
      movement:
        mode === 'league' && row.previousPlacement !== undefined
          ? // `pcpl − cpl`: every movement mark in this app speaks in *places
            // gained*, so 5th → 3rd is `+2`. See `PlacementChange`.
            row.previousPlacement - row.placement
          : undefined,
      matchesPlayed: row.matchesPlayed,
      goalsFor: record?.goalsFor,
      goalsAgainst: record?.goalsAgainst,
      goalDifference: row.goalDifference,
      points: row.points,
      kickbasePoints: row.kickbasePoints,
    } satisfies ClubStanding
  })

  // The club name breaks ties so the order is total: two clubs sharing a rank
  // must not swap places between renders just because the payload did.
  return rows.sort(
    (a, b) => a.rank - b.rank || a.teamName.localeCompare(b.teamName, 'de'),
  )
}

/* -------------------------------------------------------------------------- */
/* One club's season                                                          */
/* -------------------------------------------------------------------------- */

/**
 * One fixture of a club's season, from that club's side.
 *
 * {@link MatchdayFixture} plus the matchday it belongs to — which the
 * matchday-scoped hooks can leave out, because there the day is the question
 * being asked, and a whole season cannot.
 *
 * Everything the [team page](../../docs/pages/team.md) derives about a club —
 * its form, its record, its home/away split, its streak — comes out of a list
 * of these, and therefore out of the one season payload every other page
 * already caches. See [`useTeamSeason`](./hooks/useMatchday.ts).
 */
export interface TeamSeasonFixture extends MatchdayFixture {
  day: number
}

/** How a finished fixture went, from the club's own side. */
export type TeamResult = 'win' | 'draw' | 'loss'

/** German for a result, as the form strip and its tooltips spell it. */
export const TEAM_RESULT_LABEL: Record<TeamResult, string> = {
  win: 'Sieg',
  draw: 'Unentschieden',
  loss: 'Niederlage',
}

/** One letter, as a form strip draws it. */
export const TEAM_RESULT_LETTER: Record<TeamResult, string> = {
  win: 'S',
  draw: 'U',
  loss: 'N',
}

/**
 * How a fixture went for the club, or `undefined` while it cannot be known.
 *
 * A fixture the API has not marked finished has no result even if it carries
 * goals: a 1:0 in the 30th minute is not a win, and the fixture list is cached
 * for an hour besides. Everything that counts results therefore counts only
 * settled ones.
 */
export function teamResult(fixture: TeamSeasonFixture): TeamResult | undefined {
  if (!fixture.isFinished) return undefined
  const scored = fixture.goalsFor ?? 0
  const conceded = fixture.goalsAgainst ?? 0
  if (scored > conceded) return 'win'
  if (scored < conceded) return 'loss'
  return 'draw'
}

/** League points for one result — three, one, none, as the Bundesliga pays. */
function resultPoints(result: TeamResult): number {
  return result === 'win' ? 3 : result === 'draw' ? 1 : 0
}

/**
 * What a set of fixtures adds up to.
 *
 * Deliberately computed rather than read off the table: the table has the
 * season total and nothing else, so it cannot answer "how has this club done
 * *at home*" or "in its last five" — and those are the questions a club page
 * is opened with. Handed the whole season it reproduces the table's own row,
 * which is the check that the arithmetic is right.
 *
 * **Goals for and against are the point.** The table carries only the
 * difference (`gd`), so a club that has scored fourteen and conceded eleven is
 * indistinguishable there from one that has scored five and conceded two.
 */
export interface TeamRecord {
  played: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  /** Three for a win, one for a draw — the real table's currency. */
  points: number
  /** Fixtures the club kept a clean sheet in. */
  cleanSheets: number
}

/** The record over whichever fixtures are handed in. Unplayed ones are ignored. */
export function teamRecord(fixtures: readonly TeamSeasonFixture[]): TeamRecord {
  const record: TeamRecord = {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    cleanSheets: 0,
  }

  for (const fixture of fixtures) {
    const result = teamResult(fixture)
    if (result === undefined) continue

    const scored = fixture.goalsFor ?? 0
    const conceded = fixture.goalsAgainst ?? 0

    record.played += 1
    record.goalsFor += scored
    record.goalsAgainst += conceded
    record.points += resultPoints(result)
    if (conceded === 0) record.cleanSheets += 1
    if (result === 'win') record.wins += 1
    else if (result === 'draw') record.draws += 1
    else record.losses += 1
  }

  return record
}

/**
 * The club's current run, as a count and what it is a run *of*.
 *
 * Counted back from the most recent finished fixture, and only over
 * consecutive equal results — so a club that has won three then drawn is on a
 * one-match draw streak, not a four-match unbeaten one. "Unbeaten" is the
 * softer, more flattering framing and it hides the difference between winning
 * and not losing, which is the thing worth knowing in September.
 *
 * `undefined` before a club has played at all.
 */
export interface TeamStreak {
  result: TeamResult
  length: number
}

export function teamStreak(
  fixtures: readonly TeamSeasonFixture[],
): TeamStreak | undefined {
  const played = fixtures
    .filter((fixture) => teamResult(fixture) !== undefined)
    .sort((a, b) => a.day - b.day)

  const latest = played.at(-1)
  if (latest === undefined) return undefined

  const result = teamResult(latest) as TeamResult
  let length = 0
  for (let index = played.length - 1; index >= 0; index -= 1) {
    if (teamResult(played[index] as TeamSeasonFixture) !== result) break
    length += 1
  }

  return { result, length }
}

/**
 * The club's fixture **right now**, in the order a header wants it.
 *
 * A running match first — it is the only state that changes while somebody is
 * looking — then the next one to be played, and only if the season is over,
 * the last one that was. So the strip under a club's name always has something
 * to say, and what it says is the most immediate thing there is.
 */
export function teamCurrentFixture(
  fixtures: readonly TeamSeasonFixture[],
  now: number = nowMs(),
): TeamSeasonFixture | undefined {
  const byDay = [...fixtures].sort((a, b) => a.day - b.day)

  return (
    byDay.find((fixture) => fixtureState(fixture, now) === 'running') ??
    byDay.find((fixture) => fixtureState(fixture, now) === 'upcoming') ??
    byDay.at(-1)
  )
}

/**
 * How hard the opponent is, as its position in the real table.
 *
 * The whole reason a fixture ticker beats a list of crests: "Heidenheim (H)"
 * and "Bayern (A)" are the same three words and completely different weeks, and
 * a club page in a fantasy app is read to decide whether to buy. The table
 * position is a crude measure and an honest one — it is the only strength
 * signal the API serves, and everybody already reads it that way.
 *
 * Three bands rather than eighteen shades: the top third, the bottom third and
 * the middle. Finer gradations would claim a precision a league table six
 * matchdays old does not have.
 */
export type FixtureDifficulty = 'hard' | 'even' | 'easy'

export function fixtureDifficulty(
  opponentPlacement: number | undefined,
  tableSize: number,
): FixtureDifficulty | undefined {
  if (opponentPlacement === undefined || tableSize <= 0) return undefined
  if (opponentPlacement <= tableSize / 3) return 'hard'
  if (opponentPlacement > (tableSize * 2) / 3) return 'easy'
  return 'even'
}

/**
 * Where a club sits, on **both** of the table's two orderings.
 *
 * The real table ranks by league points; `sp` on the very same row ranks by the
 * Kickbase points that club's players have produced. They routinely disagree,
 * and the disagreement is the one thing a fantasy app can say about a
 * Bundesliga table that a newspaper cannot — a mid-table side with two prolific
 * attackers outproduces a grinding 1:0 machine above it, and that is exactly
 * who is worth buying.
 */
export interface TeamStanding {
  row: TableRow
  /** Position among all clubs by {@link TableRow.kickbasePoints}, best first. */
  kickbasePointsRank: number
  /** Clubs in the table, so a rank can be spoken as "3 von 18". */
  size: number
}

export function teamStanding(
  table: readonly TableRow[] | undefined,
  teamId: string | undefined,
): TeamStanding | undefined {
  const row = table?.find((entry) => entry.teamId === teamId)
  if (row === undefined || table === undefined) return undefined

  // Strictly greater, so clubs level on Kickbase points share a rank rather
  // than being ordered by whatever the payload happened to list first.
  const ahead = table.filter(
    (entry) => entry.kickbasePoints > row.kickbasePoints,
  ).length

  return { row, kickbasePointsRank: ahead + 1, size: table.length }
}

/**
 * One player of a club, with everything the league knows about him.
 *
 * **All of it arrives in one response** — `teamprofile`, see
 * [`useTeamProfile`](./hooks/useTeam.ts) — which is why almost nothing here is
 * optional. It was very nearly all optional, back when this was assembled from
 * the competition's player list plus a request per player; that arrangement was
 * both twenty-six times more expensive and, as it turned out, broken, because
 * the list it started from is the matchday's twenty-five best players rather
 * than a competition's.
 */
export interface TeamSquadPlayer {
  id: string
  name: string
  position: PositionKey
  image?: string
  /** Market value, in €. */
  marketValue: number
  marketValueTrend: MarketValueTrend
  /**
   * Change over the **last seven days**, in €, signed (`sdmvt`).
   *
   * Seven and not twenty-four hours, and the distinction is not academic: the
   * one-day figure is `tfhmvt`, it is **not on this payload**, and fetching it
   * would cost one request per player for a single column. Measured on the same
   * player the same afternoon, the week read `+349.459` and the day `+6.799` —
   * so a column labelled for the wrong window would be wrong by fifty times.
   * The label says *7 Tage*.
   *
   * **`undefined` for a player who had no value a week ago.** Kickbase prices a
   * new arrival from zero, so `sdmvt` comes back as his *entire* market value —
   * El Aynaoui, two days at Leipzig, read `+14.999.789` on a value of exactly
   * that. Eleven players across the league carried it the day it was checked,
   * so it is a normal state and not an edge case: transfer deadlines produce a
   * batch of them. The test is exact rather than a heuristic — a week-ago value
   * of zero is the only way the change can equal the value — and the row draws
   * a dash, because "no comparable value" is not the same claim as "+15 Mio.
   * this week". The same trap `mapMarketValue` filters out of the chart.
   */
  marketValueChangeWeek?: number
  /** Average points per appearance. `0` for a player who has not featured. */
  averagePoints: number
  /** Availability code (`st`); `0` is fit. See {@link availabilityLabel}. */
  availability: number
  /**
   * Lineup-probability tier, or `undefined` when nobody has assessed him.
   *
   * The one genuinely optional field, and it is optional for a reason that has
   * nothing to do with loading: no Membership, the off-season, and an
   * unassessed player are indistinguishable on the wire and all normal.
   */
  startProbability?: StartProbability
  /** The manager in the viewer's league who owns him **today**. */
  owner?: TeamSquadOwner
}

/**
 * The manager holding a club's player — **the match lineup's own badge model**.
 *
 * Deliberately the same type rather than a roster-shaped copy of it, so a
 * club's Kader can render [`OwnerBadge`](../components/matchday/OwnerBadge.tsx)
 * and word it with [`ownerLabel`](../components/matchday/ownerLabel.ts)
 * verbatim. Both already say the right thing here: the source is always
 * `currentOwner`, because a roster reads `oui` — who owns him *today* — and
 * that is the claim "Gehört X" makes and the one a club page is asking.
 *
 * `wasFielded` is consequently always `false`, which is what
 * {@link OwnerSource} says it means for this source: a `currentOwner` badge
 * asserts nothing about anybody's lineup.
 */
export type TeamSquadOwner = MatchPlayerOwner

/**
 * A club and its whole squad, from one `teamprofile` response.
 *
 * The club half is not redundant with {@link TableRow}: `teamValue` exists
 * nowhere else, and having the placement and the record on the same response as
 * the players means the Kader can stand on its own if the table is slow.
 */
export interface TeamProfile {
  teamId: string
  teamName: string
  teamImage?: string
  /** Placement in the real table. */
  placement?: number
  /** The club's total market value, in € — `tv`, served, not summed. */
  teamValue: number
  wins: number
  draws: number
  losses: number
  /** Every player, in the order the payload lists them. */
  players: TeamSquadPlayer[]
  /** The projected starting eleven, when anybody has assessed one. */
  poster?: TeamPoster
}

/**
 * The club's projected starting eleven, as one poster.
 *
 * A shape of its own rather than three loose fields, because the three only
 * ever travel together and are all present or all absent: Ligainsider supplies
 * them as one assessment, and without Membership, in the off-season, or for a
 * club nobody has looked at, none of them arrives. Modelling it as an optional
 * object means a consumer tests once rather than three times and cannot end up
 * with a source logo and no picture.
 */
export interface TeamPoster {
  /** `plpim` — the poster itself, CDN-relative. */
  image: string
  /** `plpurl` — the source's logo, CDN-relative. */
  sourceLogo?: string
  /** `ts` — when the assessment was last revised, ISO 8601. */
  updatedAt?: string
}

/* -------------------------------------------------------------------------- */
/* Player detail                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Availability, spelled out. Keyed by the wire's `st` — see
 * {@link PLAYER_AVAILABILITY} for how each was established.
 *
 * `stxt` on the payload carries the *reason* in German and is always present
 * for a player who is not fit, so these labels are the headline and the text
 * is the detail beneath it. An unrecognised code falls back to a neutral
 * "Nicht einsatzbereit" rather than inventing a category.
 */
export const AVAILABILITY_LABEL: Record<number, string> = {
  [PLAYER_AVAILABILITY.FIT]: 'Fit',
  [PLAYER_AVAILABILITY.INJURED]: 'Verletzt',
  [PLAYER_AVAILABILITY.DOUBTFUL]: 'Angeschlagen',
  [PLAYER_AVAILABILITY.BUILDING_UP]: 'Aufbautraining',
  [PLAYER_AVAILABILITY.SUSPENDED]: 'Gesperrt',
}

export function availabilityLabel(status: number): string {
  return AVAILABILITY_LABEL[status] ?? 'Nicht einsatzbereit'
}

/** One of the club's fixtures around the current matchday. */
export interface PlayerFixture {
  day: number
  /** Kick-off, ISO 8601. */
  kickoff: string
  isHome: boolean
  opponentId: string
  opponentImage?: string
  /** The API reports the match played to the end. */
  isFinished: boolean
  /** Only meaningful once `isFinished` — both read `0` beforehand. */
  goalsFor: number
  goalsAgainst: number
  /** True on the competition's current matchday. */
  isCurrent: boolean
}

/** A player's full profile. */
export interface PlayerDetail {
  id: string
  firstName?: string
  lastName: string
  /** Both names, or just the last one when the API has no first name. */
  fullName: string
  shirtNumber?: number
  teamId: string
  teamName?: string
  teamImage?: string
  position: PositionKey
  image?: string
  /** 0 means available; see {@link availabilityLabel}. */
  status: number
  /** Why they are unavailable, in German. Absent for a fit player. */
  statusText?: string
  startProbability?: StartProbability
  /** Who assessed {@link startProbability} — "Ligainsider" in practice. */
  probabilitySource?: string
  /** That source's logo, CDN-relative. */
  probabilitySourceLogo?: string
  /** When that assessment was last revised, ISO 8601. */
  probabilityUpdatedAt?: string
  /**
   * The **whole team's** projected starting eleven, as one poster image
   * (CDN-relative, 1280×1809).
   *
   * Not a per-player graphic despite living on a player: every player at a
   * club carries the identical hash, and `prob` above is the tier drawn on
   * this poster next to *this* player. It is worth showing at full size and
   * worthless shrunk — see
   * [docs/pages/player-detail.md](../../docs/pages/player-detail.md#the-lineup-poster).
   */
  lineupPoster?: string
  /** Owning manager's user id, or `undefined` when nobody owns them. */
  ownerId?: string

  marketValue: number
  marketValueTrend: MarketValueTrend
  /** Change over the last 24 hours, in €, signed. */
  marketValueChangeDay: number

  totalPoints: number
  averagePoints: number
  /** Minutes played this season, converted from the wire's seconds. */
  minutesPlayed: number
  goals: number
  assists: number
  yellowCards: number
  redCards: number
  cleanSheets: number

  /** The club's fixtures around the current matchday, ascending. */
  fixtures: PlayerFixture[]
}

/* --- Per-match performance ------------------------------------------------ */

/**
 * The events worth drawing a badge for.
 *
 * Substitutions are deliberately **not** in here: they say where a player was,
 * not what they did, and they are already carried by {@link PlayerMatchRole}.
 * Drawing them as badges too would put an arrow next to every second row.
 */
export type MatchEventKind =
  | 'goal'
  | 'ownGoal'
  | 'assist'
  | 'yellowCard'
  | 'secondYellow'
  | 'redCard'
  | 'penaltySaved'
  | 'cleanSheet'

const EVENT_BY_CODE: Record<number, MatchEventKind> = {
  [MATCH_EVENT.GOAL]: 'goal',
  [MATCH_EVENT.OWN_GOAL]: 'ownGoal',
  [MATCH_EVENT.ASSIST]: 'assist',
  [MATCH_EVENT.YELLOW_CARD]: 'yellowCard',
  [MATCH_EVENT.SECOND_YELLOW]: 'secondYellow',
  [MATCH_EVENT.RED_CARD]: 'redCard',
  [MATCH_EVENT.PENALTY_SAVED]: 'penaltySaved',
  [MATCH_EVENT.CLEAN_SHEET]: 'cleanSheet',
}

/**
 * One wire code, narrowed to a kind — `undefined` for anything not in the
 * table above, which includes the substitution codes and whatever Kickbase
 * adds next.
 *
 * The lookup itself has been module-private since `toEventTallies` was the only
 * caller. The [match timeline](#toTimelineKind) needs the same table plus the
 * substitutions, so it goes through this rather than duplicating the mapping.
 */
export function toMatchEventKind(code: number): MatchEventKind | undefined {
  return EVENT_BY_CODE[code]
}

export const MATCH_EVENT_LABEL: Record<MatchEventKind, string> = {
  goal: 'Tor',
  ownGoal: 'Eigentor',
  assist: 'Vorlage',
  yellowCard: 'Gelbe Karte',
  secondYellow: 'Gelb-Rot',
  redCard: 'Rote Karte',
  penaltySaved: 'Elfmeter gehalten',
  cleanSheet: 'Zu null',
}

/** One kind of event and how often it happened in a single match. */
export interface MatchEventTally {
  kind: MatchEventKind
  count: number
}

/**
 * The wire's repeated event codes, collapsed to one tally per kind.
 *
 * `[3, 3]` — a two-assist match — becomes a single "Vorlage ×2" rather than
 * two identical badges. Order follows {@link MATCH_EVENT_ORDER} so a row of
 * badges reads the same way every time; unknown codes are dropped, because a
 * code Kickbase adds later should not surface as an unlabelled marker.
 */
export function toEventTallies(codes: number[] | undefined): MatchEventTally[] {
  const counts = new Map<MatchEventKind, number>()

  for (const code of codes ?? []) {
    const kind = EVENT_BY_CODE[code]
    if (kind !== undefined) counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }

  return MATCH_EVENT_ORDER.filter((kind) => counts.has(kind)).map((kind) => ({
    kind,
    count: counts.get(kind) ?? 0,
  }))
}

/** Badge order: what a player did, then what was done to them. */
const MATCH_EVENT_ORDER: MatchEventKind[] = [
  'goal',
  'assist',
  'penaltySaved',
  'cleanSheet',
  'ownGoal',
  'yellowCard',
  'secondYellow',
  'redCard',
]

/**
 * Where a player was during one match.
 *
 * Richer than the wire's `st` by one state: a starter who was taken off is
 * `substitutedOff`, which `st` does not distinguish — it stays `STARTED` and
 * only the `SUBSTITUTED_OFF` event in `k` gives it away. That state is the
 * point of the whole column, so it is resolved here rather than left to each
 * caller to spot.
 */
export type PlayerMatchRole =
  | 'started'
  | 'substitutedOff'
  | 'substitutedIn'
  | 'substitutedInAndOff'
  | 'didNotPlay'
  | 'injured'
  | 'upcoming'

export const MATCH_ROLE_LABEL: Record<PlayerMatchRole, string> = {
  started: 'Startelf',
  substitutedOff: 'Ausgewechselt',
  substitutedIn: 'Eingewechselt',
  substitutedInAndOff: 'Ein- & ausgewechselt',
  didNotPlay: 'Nicht im Einsatz',
  injured: 'Verletzt',
  upcoming: 'Ausstehend',
}

/** True for the roles that mean the player was actually on the pitch. */
export function didPlay(role: PlayerMatchRole): boolean {
  return (
    role === 'started' ||
    role === 'substitutedOff' ||
    role === 'substitutedIn' ||
    role === 'substitutedInAndOff'
  )
}

/** How one of the club's matches went, from this player's point of view. */
export type MatchOutcome = 'win' | 'draw' | 'loss'

/**
 * Win, draw or loss from the goals **already resolved to this side** — which
 * every fixture model in the app does for its own club, so there is never a
 * `t1`/`t2` question to get wrong here.
 *
 * `undefined` when either figure is missing, which is a match that has not
 * kicked off rather than a goalless draw.
 */
export function matchOutcome(
  goalsFor: number | undefined,
  goalsAgainst: number | undefined,
): MatchOutcome | undefined {
  if (goalsFor === undefined || goalsAgainst === undefined) return undefined
  if (goalsFor > goalsAgainst) return 'win'
  if (goalsFor < goalsAgainst) return 'loss'
  return 'draw'
}

export interface PlayerMatch {
  matchId: string
  day: number
  /** Kick-off, ISO 8601. */
  kickoff: string
  /** The API reports the match played to the end. */
  isFinished: boolean
  isHome: boolean
  opponentId: string
  opponentImage?: string
  goalsFor?: number
  goalsAgainst?: number
  /** `undefined` until the match has been played. */
  outcome?: MatchOutcome
  role: PlayerMatchRole
  /** `undefined` means the player did not feature — deliberately not `0`. */
  points?: number
  /** Minutes on the pitch. `0` for a non-appearance. */
  minutes: number
  /** Goals, cards and the rest, collapsed to one entry per kind. */
  events: MatchEventTally[]
}

/** One season of a player's career, as the performance tab lists it. */
export interface PlayerSeason {
  /** Season id — unique, and what the picker keys on. */
  id: string
  /** Season label, e.g. `"2026/2027"`. */
  label: string
  /** Competition name, e.g. `"Bundesliga"`. */
  competition: string
  /** Every fixture of the club that season, ascending by matchday. */
  matches: PlayerMatch[]
  /** Matches the player featured in. */
  appearances: number
  /** Points across those appearances. */
  totalPoints: number
  goals: number
  assists: number
}

/**
 * The top of the scale for the bar under a match row.
 *
 * **The player's own best game, or 150, whichever is larger.** A shared scale
 * across all players would flatten most of them into a stub — a defender who
 * tops out at 120 would never fill a bar sized for a striker's 400 — so each
 * player is measured against himself. The 150 floor stops the reverse problem:
 * a player whose season best is 40 would otherwise have that 40 draw a full
 * bar and read as a triumph.
 *
 * Taken across **every season**, not the one on screen, so switching seasons
 * does not silently rescale the bars underneath you.
 */
export function pointsScaleFor(seasons: PlayerSeason[]): number {
  let best = 0
  for (const season of seasons) {
    for (const match of season.matches) {
      if (match.points !== undefined && match.points > best) best = match.points
    }
  }
  return Math.max(150, best)
}

/* --- Market value --------------------------------------------------------- */

/** One day's market value. */
export interface MarketValueDay {
  /** Midnight UTC of that day, as an epoch millisecond count. */
  timestamp: number
  /** ISO date, `YYYY-MM-DD` — a stable React key and axis label source. */
  date: string
  value: number
  /**
   * Change against the previous day, in €.
   *
   * `undefined` on the first day of the series and on any day whose
   * predecessor is one of the `0` placeholders, where a "change" would be the
   * player's whole value appearing out of nowhere.
   */
  change?: number
  /**
   * This day is a **forecast**, not a value Kickbase has stamped — see
   * {@link MarketValueForecast}. Absent on every real day, so a row that does
   * not know about forecasts renders one as an ordinary day rather than
   * passing a prediction off as a fact by omission.
   */
  isForecast?: boolean
}

/** The windows the market tab offers, and how densely each one lists days. */
export const MARKET_VALUE_WINDOWS = [
  { days: 30, label: '1M', step: 1 },
  { days: 90, label: '3M', step: 3 },
  { days: 180, label: '6M', step: 5 },
  { days: 365, label: '12M', step: 10 },
] as const

export type MarketValueWindow = (typeof MARKET_VALUE_WINDOWS)[number]

/** A player's market value over the last year, plus what it says about it. */
export interface MarketValueHistory {
  /**
   * Daily values, oldest first, with the leading `mv: 0` placeholders
   * stripped — those are days before the player entered the competition, not
   * a valuation of zero.
   */
  days: MarketValueDay[]
  /** Highest value in the year, and when. `undefined` for an empty series. */
  high?: MarketValueDay
  /** Lowest **real** value — the `0` days do not count. */
  low?: MarketValueDay
  /** Ownership, when somebody owns the player. */
  ownership?: PlayerOwnership
}

/**
 * What owning this player has been worth.
 *
 * `purchasePrice` is a price somebody actually paid only when
 * {@link wasGranted} is false. For a player dealt out at league start
 * Kickbase still books a basis — the market value of that day — and reports
 * it in the same field, so quoting it as "paid" would be wrong.
 */
export interface PlayerOwnership {
  managerId: string
  managerName?: string
  managerImage?: string
  /** In €. See the caveat above. */
  purchasePrice: number
  /** Profit or loss at today's market value, in €. */
  profitLoss: number
  /** Handed out at league start rather than bought. */
  wasGranted: boolean
  /** True when the signed-in user is the owner. */
  isViewer: boolean
  /** When they took the player on, ISO 8601. */
  since?: string
  /**
   * The market value on the day of purchase, looked up in the history.
   *
   * `undefined` when the purchase predates the year the API serves, which is
   * the normal case for a long-held player.
   */
  marketValueAtPurchase?: number
}

/**
 * How much over the market value the owner paid, in €.
 *
 * Positive means they overpaid. `undefined` when the purchase day is outside
 * the year of history, or when the player was granted rather than bought —
 * in both cases there is no pair of numbers to compare.
 */
export function purchasePremium(
  ownership: PlayerOwnership | undefined,
): number | undefined {
  if (ownership === undefined || ownership.wasGranted) return undefined
  if (ownership.marketValueAtPurchase === undefined) return undefined
  return ownership.purchasePrice - ownership.marketValueAtPurchase
}

/* --- The nightly recalculation -------------------------------------------- */

/** The hour Kickbase moves every market value, on the German wall clock. */
const MARKET_VALUE_HOUR = 22

/**
 * The zone that hour is read in.
 *
 * `mvud` on the market response has been observed at 20:00 UTC in summer,
 * which is 22:00 in Germany — the hour Kickbase's own app names. It is a
 * **local** hour, so it sits at 21:00 UTC once the clocks go back, which is
 * why this is a zone and an hour rather than a fixed offset.
 */
const MARKET_VALUE_ZONE = 'Europe/Berlin'

const DAY_MS = 24 * 60 * 60_000

/** The German wall clock, for reading a moment's date and hour off it. */
const germanClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: MARKET_VALUE_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
})

/**
 * Which day's valuation was standing at `moment`, as the ISO date of the
 * series entry — which is **not** the date the moment itself falls on.
 *
 * Values move at {@link MARKET_VALUE_HOUR} German time, so a day's entry comes
 * into force at ten in the evening *of its own date* and holds until ten the
 * next evening. A transfer at two in the afternoon therefore settles against
 * **yesterday's** entry: tonight's recalculation had not run when the money
 * changed hands, and the figure it went on to produce is not one anybody could
 * have been judging the deal against.
 *
 * The date arithmetic runs in UTC on purpose — the German date has already
 * been read off the clock above, and `Date.UTC` is then the one way to step a
 * day back without a second zone getting an opinion.
 */
function standingDayOf(moment: number): string {
  const parts = germanClock.formatToParts(moment)
  const field = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value)

  const year = field('year')
  const month = field('month')
  const day = field('day')
  const hour = field('hour')
  // A moment outside the range `Intl` will format. The caller has already
  // parsed it, so this is close to unreachable — answering the UTC date is
  // still better than arithmetic on NaN.
  if (Number.isNaN(year + month + day + hour)) {
    return new Date(moment).toISOString().slice(0, 10)
  }

  const midnight = Date.UTC(year, month - 1, day)
  const standing = hour < MARKET_VALUE_HOUR ? midnight - DAY_MS : midnight
  return new Date(standing).toISOString().slice(0, 10)
}

/**
 * The valuation that **stood** at `at` — the newest entry whose recalculation
 * had already run by that moment.
 *
 * For dating a **transfer** against the market: what a manager paid only means
 * something next to what the player was worth *that day*, not next to today's
 * value, which has moved since.
 *
 * ## The standing day is not the calendar day
 *
 * Kickbase moves every value nightly at {@link MARKET_VALUE_HOUR} German time,
 * so for anything settled before ten in the evening the figure in force is the
 * **previous** day's — see {@link standingDayOf}. That is the number the
 * manager was looking at while deciding, which is the only one the comparison
 * is worth making against, and it is why the label beside it names a day
 * rather than saying *am Transfertag*.
 *
 * Walks to the last entry at or before that day rather than indexing by its
 * date, so a day missing from the series (the `mv: 0` placeholders are
 * stripped, and `dt` does have gaps) falls back to the last real valuation
 * instead of answering nothing.
 *
 * `undefined` when the moment predates the year of history the API serves, or
 * the player's first valuation in the competition.
 */
export function marketValueAt(
  history: MarketValueHistory | undefined,
  at: string | undefined,
): MarketValueDay | undefined {
  if (history === undefined || at === undefined) return undefined
  const moment = Date.parse(at)
  if (Number.isNaN(moment)) return undefined

  const until = standingDayOf(moment)

  // Oldest first, so the last entry in force at that moment wins.
  let standing: MarketValueDay | undefined
  for (const day of history.days) {
    if (day.date > until) break
    standing = day
  }
  return standing
}

/* -------------------------------------------------------------------------- */
/* Transfer history                                                           */
/* -------------------------------------------------------------------------- */

/**
 * What happened to the player, in words the UI can render.
 *
 * The wire has three types and the direction of a deal is not one of them —
 * see {@link TRANSFER_TYPE}. This is the resolved reading:
 *
 *  - `granted` — dealt out when a manager joined the league. No fee.
 *  - `bought` — a manager took them on for a fee, from `from` or, when that is
 *    absent, from Kickbase itself.
 *  - `sold` — the owner sold them back to Kickbase for a fee.
 *  - `released` — given up for nothing, which is what a manager leaving the
 *    league does to their squad.
 *  - `unknown` — a type the API has not shown us. Rendered neutrally.
 */
export type TransferKind =
  'granted' | 'bought' | 'sold' | 'released' | 'unknown'

/** One ownership event, with both parties named where the API names either. */
export interface PlayerTransfer {
  kind: TransferKind
  /** When it happened, ISO 8601. Also the key — no two entries share one. */
  date: string
  /** The fee, in €. `0` on a `granted` or `released` entry. */
  fee: number
  /** The manager who received the player. Absent on `sold` and `released`. */
  to?: TransferParty
  /**
   * The manager who gave them up — **derived, never sent**. It is whoever the
   * earlier entries left holding the player, so it is absent when that was
   * Kickbase: a `bought` with no `from` came off the computer's market.
   */
  from?: TransferParty
  /**
   * What the player was worth that day, in €, when the year of market values
   * reaches back that far.
   */
  marketValue?: number
  /**
   * Fee minus market value, in €, on a deal that had a fee. Positive means the
   * buyer paid over the odds — or, on a sale, that Kickbase paid over them.
   */
  premium?: number
}

export interface TransferParty {
  id?: string
  name?: string
  /** CDN-relative. Usually absent on the wire; filled in from the standings. */
  image?: string
}

/**
 * The wire's chain of ownership events, read into {@link PlayerTransfer}s —
 * **newest first**, the opposite of the wire's order.
 *
 * ## Why this needs a fold rather than a `map`
 *
 * An entry says who *received* the player and never who gave them up, so the
 * seller only exists as the state the earlier entries leave behind. Walking
 * oldest-first with a `holder` and handing each entry the holder it found is
 * the whole of it — and it is also what tells a purchase off Kickbase's market
 * from one out of a manager's squad, which the payload does not distinguish
 * either.
 *
 * It settles the one case nothing has been able to probe, too: whether a
 * manager-to-manager sale arrives as a single entry naming the buyer or as a
 * sale followed by a purchase. Either way the fold names the right seller,
 * because either way the holder before the buy is the manager who had them.
 *
 * ## `since` cuts the list, never the fold
 *
 * The fold runs over **everything the API sent** and the cut happens after it,
 * which is the whole reason the two are separate steps: a player bought last
 * season and sold in this one is a sale *by the manager who bought him then*,
 * and a filter applied to the wire's entries first would have thrown away the
 * only record of who that was. Dropped entries still shape the rows that
 * survive them.
 *
 * `history` is optional and only adds the market value of the day to each row;
 * `since` is optional and unfiltered without it — a boundary nobody has worked
 * out yet is not a reason to hide a transfer.
 */
export function toTransferHistory(
  items: PlayerTransferItem[] | undefined,
  history?: MarketValueHistory,
  since?: number,
): PlayerTransfer[] {
  const transfers: PlayerTransfer[] = []
  let holder: TransferParty | undefined

  for (const item of items ?? []) {
    const party =
      item.u === undefined
        ? undefined
        : { id: item.u, name: item.unm, image: item.uim }

    const kind = transferKind(item, party)
    const from = holder
    holder = kind === 'unknown' ? holder : party

    const marketValue = marketValueAt(history, item.dt)?.value

    transfers.push({
      kind,
      date: item.dt,
      fee: item.trp,
      to: party,
      from,
      marketValue,
      premium:
        item.trp === 0 || marketValue === undefined
          ? undefined
          : item.trp - marketValue,
    })
  }

  transfers.reverse()

  if (since === undefined) return transfers
  // An entry Kickbase dated unparseably is kept rather than dropped: a bad
  // timestamp is not evidence that a transfer belongs to another season.
  return transfers.filter((transfer) => {
    const at = Date.parse(transfer.date)
    return Number.isNaN(at) || at >= since
  })
}

/**
 * When the running season began, in epoch milliseconds — **the summer before
 * it**, not its first kick-off.
 *
 * A league's transfer history reaches back as far as the league does, and
 * across a season change that is more than anybody wants to read. The cut has
 * to fall in the gap between two seasons, and the gap is the only part of the
 * year the fixture list says nothing about: the Bundesliga stops in May and
 * starts again in August, while leagues form and trade **through July**, before
 * a ball is kicked. Cutting at matchday one would therefore throw away the
 * pre-season window, which is where a good share of a season's transfers
 * happen.
 *
 * So: the **most recent 1 July at or before the first kick-off**, in UTC, which
 * the API dates everything in. Derived from the schedule rather than from a
 * hard-coded year, and stated generally enough to survive a competition whose
 * season opens in January — there the answer is the July before it, as it
 * should be.
 *
 * `undefined` when no schedule has arrived, which callers read as "do not
 * filter" rather than "filter everything out".
 */
export function seasonStart(
  schedule: SeasonSchedule | undefined,
): number | undefined {
  const first = schedule?.matchdays[0]?.start
  if (first === undefined) return undefined

  const kickoff = new Date(first)
  const time = kickoff.getTime()
  if (Number.isNaN(time)) return undefined

  const year = kickoff.getUTCFullYear()
  const july = Date.UTC(year, 6, 1)
  return july <= time ? july : Date.UTC(year - 1, 6, 1)
}

function transferKind(
  item: PlayerTransferItem,
  party: TransferParty | undefined,
): TransferKind {
  switch (item.t) {
    case TRANSFER_TYPE.GRANTED:
      return 'granted'
    // The same type on both sides of a deal; who received the player is what
    // separates them.
    case TRANSFER_TYPE.TRADED:
      return party === undefined ? 'sold' : 'bought'
    case TRANSFER_TYPE.RELEASED:
      return 'released'
    default:
      return 'unknown'
  }
}

/** The two ends of one manager's spell with a player — see {@link saleLedger}. */
export interface SaleLedger {
  /** How they came by him: a `bought` entry, or the `granted` start squad. */
  acquisition: PlayerTransfer
  /**
   * What the sale is measured against, in €:
   *
   *  - `paid` — the fee on the purchase, the plain answer;
   *  - `granted` — the market value of the day he was dealt out, because a
   *    squad player has no fee and Kickbase books that value as the basis
   *    (see {@link PlayerOwnership}). `undefined` when that day predates the
   *    year of values the API serves.
   */
  basis: 'paid' | 'granted'
  cost?: number
  /** Proceeds minus {@link cost}, in €. Absent when there is no basis. */
  profit?: number
  /** Whole days he spent in the seller's squad. */
  heldDays: number
}

/**
 * What a manager made on selling a player: how they got him, what he cost, and
 * the difference the sale settled.
 *
 * The feed's sale entry names the seller, the player and the fee, and stops —
 * so the other end of the deal has to be found in the league's transfer
 * history, which is the only place it is written down.
 *
 * **The acquisition is the newest one that is not newer than the sale**, which
 * is what makes this correct for a player traded more than once: a manager who
 * bought, sold, bought again and sold again has two spells in the chain, and an
 * older sale must be paired with the older purchase rather than with whatever
 * the manager did next. The sale entry itself cannot be mistaken for an
 * acquisition — a sale names nobody as receiver, so it has no `to`.
 *
 * Matched **by id where the standings still know the seller**, by display name
 * otherwise: the feed carries only a name (`slr`), and a manager who has since
 * left the league no longer resolves to one of them. Two managers sharing a
 * display name would be indistinguishable, as everywhere the feed names one.
 *
 * `undefined` when the chain holds no purchase by that manager at all — an
 * unresolvable name, or a history the API did not answer.
 */
export function saleLedger(
  transfers: PlayerTransfer[] | undefined,
  history: MarketValueHistory | undefined,
  seller: { id?: string; name: string },
  /** When the sale happened, ISO 8601. */
  at: string,
  /** What the sale paid, in €. */
  proceeds: number,
): SaleLedger | undefined {
  const sold = Date.parse(at)
  if (Number.isNaN(sold)) return undefined

  const isSeller = (party: TransferParty | undefined) =>
    party !== undefined &&
    (seller.id !== undefined && party.id !== undefined
      ? party.id === seller.id
      : party.name === seller.name)

  // Newest first, so the first hit at or before the sale is the spell it ends.
  const acquisition = (transfers ?? []).find(
    (transfer) => isSeller(transfer.to) && Date.parse(transfer.date) <= sold,
  )
  if (acquisition === undefined) return undefined

  const basis = acquisition.kind === 'granted' ? 'granted' : 'paid'
  const cost =
    basis === 'granted'
      ? marketValueAt(history, acquisition.date)?.value
      : acquisition.fee

  const bought = Date.parse(acquisition.date)

  return {
    acquisition,
    basis,
    cost,
    profit: cost === undefined ? undefined : proceeds - cost,
    heldDays: Number.isNaN(bought)
      ? 0
      : Math.max(0, Math.floor((sold - bought) / 86_400_000)),
  }
}

/**
 * What the **single-entry read** of a transfer adds to the feed row — which
 * is one number worth having: **the bid the viewer lost with**.
 *
 * A bid that is still standing is read per player by
 * [`usePlayerOffers`](./hooks/usePlayerOffers.ts); a bid that *lost* is gone
 * from there the moment the listing settles, and survives only here. The two
 * are therefore separate fields rather than one: the sheet says different
 * things about them, and a settled transfer can carry the beaten one while
 * the player's offer state has nothing at all.
 */
export interface TransferDetail {
  /**
   * `data.do`, in €: what the viewer bid on a transfer **another manager
   * won**. `undefined` on every transfer they did not bid on, on every one
   * they won, and — the case the sheet must respect — whenever the API simply
   * does not answer. Never inferred from anything else.
   */
  outbidOffer?: number
  /**
   * `data.mv`, in €: **the market value Kickbase had on the player when the
   * deal went through** — its own figure for the day, not one looked up in a
   * series afterwards.
   *
   * Which is why the feed reads it rather than
   * [`marketValueAt`](#marketValueAt): it is exact, it is one small response
   * instead of a year of daily values, and it is still there for a transfer
   * older than the year of history the market endpoint serves.
   *
   * `undefined` whenever the API does not answer with a positive number —
   * the row then shows the fee alone rather than a premium measured against
   * nothing.
   */
  marketValue?: number
}

/**
 * Map the single-entry read of a feed entry.
 *
 * Deliberately total and deliberately narrow: anything that is not a
 * transfer, and any figure that is not positive and finite, drops out rather
 * than becoming a guess. "No answer" and "you did not bid" are the same
 * rendering — an absent line — because the API does not distinguish them
 * either.
 */
export function transferDetail(
  response: ActivityDetailResponse | undefined,
): TransferDetail {
  if (response?.t !== ACTIVITY_TYPE.TRANSFER) return {}
  const data = response.data as ActivityTransferDetailData | undefined
  return {
    outbidOffer: positiveMoney(data?.do),
    marketValue: positiveMoney(data?.mv),
  }
}

/** A money field of the wire, kept only when it is a real, positive figure. */
function positiveMoney(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined
}

/**
 * A player's next few days, as the forecast API predicts them.
 *
 * The wire format is a flat series whose **first entry is the real, latest
 * market value** with the date Kickbase stamped it; the rest are the forecast.
 * That split is preserved here because the two are different kinds of thing:
 * {@link anchor} is the value the model forecast *from*, and it is the only
 * entry in the file that can be checked against Kickbase.
 */
export interface MarketValueForecast {
  /** The real value the run started from. Not necessarily today's. */
  anchor: MarketValueDay
  /**
   * The predicted days, oldest first, each with `isForecast: true` and a
   * `change` against the day before it — the anchor for the first of them.
   */
  days: MarketValueDay[]
}

/**
 * The forecast days that are still ahead of the history, oldest first.
 *
 * **A forecast can overlap the history it came with.** The run publishes from
 * the newest market values that exist, so one made before a recalculation
 * predicts *today* in its first entry — and by the time the app reads it,
 * Kickbase may have stamped that day for real. Those days are dropped rather
 * than listed twice: a real value always beats a prediction of it.
 *
 * The first surviving day's `change` is then re-measured against the newest
 * real value, so the list never shows a move from a day that is no longer the
 * one above it. The later days keep their chained changes, which is what makes
 * the column add up to the series.
 */
export function forecastAhead(
  history: MarketValueHistory,
  forecast: MarketValueForecast | null | undefined,
): MarketValueDay[] {
  if (forecast === null || forecast === undefined) return []

  const latest = history.days[history.days.length - 1]
  if (latest === undefined) return forecast.days

  const ahead = forecast.days.filter((day) => day.date > latest.date)
  const first = ahead[0]
  if (first === undefined) return []

  return [{ ...first, change: first.value - latest.value }, ...ahead.slice(1)]
}

/**
 * **The valuation day in force right now** — the newest one Kickbase has
 * actually run, as an ISO date.
 *
 * Not today's date: values move at {@link MARKET_VALUE_HOUR} German time, so
 * until ten in the evening the figure every screen in the app is showing is
 * **yesterday's** entry. {@link standingDayOf} is the whole rule; this is the
 * exported door to it, for the callers that have a clock rather than a
 * transfer to date.
 *
 * It is what separates a forecast day that is still ahead from one the night
 * has already overtaken — the same cut {@link forecastAhead} makes against a
 * player's own history, for a caller that holds no history.
 */
export function standingDay(now: number = nowMs()): string {
  return standingDayOf(now)
}

/**
 * **The days a set of forecasts can still speak for**, oldest first.
 *
 * The union of their dates, minus everything the nightly recalculation has
 * already overtaken — see {@link standingDay}. A union rather than an
 * intersection: the files all come out of one run and carry one set of dates,
 * but a player whose file is a run older would otherwise take every other
 * player's last day away with him.
 *
 * At most five in practice, which is what the run publishes.
 */
export function forecastDays(
  forecasts: Iterable<MarketValueForecast>,
  now: number = nowMs(),
): string[] {
  const standing = standingDay(now)
  const dates = new Set<string>()

  for (const forecast of forecasts) {
    for (const day of forecast.days) {
      if (day.date > standing) dates.add(day.date)
    }
  }

  return [...dates].sort()
}

/**
 * What a forecast says a player will be worth **on one named day**, or
 * `undefined` where it does not reach that far.
 *
 * `undefined` rather than the nearest day it does hold: a run that is a day
 * older than the rest stops short of the last chip, and answering with its
 * fourth day while the caller asked for the fifth would quietly mix two dates
 * into one total. The caller falls back to the market value of today, and says
 * how many players it had to.
 */
export function forecastValueOn(
  forecast: MarketValueForecast | undefined,
  date: string,
): number | undefined {
  return forecast?.days.find((day) => day.date === date)?.value
}

/**
 * The slice of history a window covers, and the rows to list for it.
 *
 * Two different densities on purpose. The **chart** gets every day in the
 * window, because a line drawn from every tenth point over a year loses the
 * spikes that are the whole reason to look at it. The **list** gets one row
 * per `step` days, because 365 rows is not a list anyone reads.
 *
 * Sampling walks backwards from today, so the most recent day is always a row
 * whichever window is selected — a list that starts at "9 days ago" because
 * the arithmetic happened to land there looks broken.
 */
export function windowSlice(
  history: MarketValueHistory,
  window: MarketValueWindow,
): { chart: MarketValueDay[]; rows: MarketValueDay[] } {
  const chart = history.days.slice(-window.days)

  const rows: MarketValueDay[] = []
  for (let index = chart.length - 1; index >= 0; index -= window.step) {
    const day = chart[index]
    if (day !== undefined) rows.push(day)
  }

  return { chart, rows }
}

/**
 * **What a player is predicted to score on one matchday**, by the pointcast
 * model rather than by the reader.
 *
 * Not Kickbase, and not a fact: a nightly LightGBM run over the competition's
 * own history publishes one of these per player per matchday, and the app uses
 * it as the *default* expected points on a squad row — a figure the reader
 * overrules by typing their own. See
 * [`usePointcast`](./hooks/usePointcast.ts).
 *
 * Every points figure is rounded to whole points on the way in, because that
 * is the only resolution anything downstream has: the field the reader types
 * in takes digits, the badge prints an integer, and a stored guess of `231`
 * has to be comparable with a prediction of `230.9` without a tolerance.
 */
export interface PointcastPrediction {
  /** Kickbase's player id — the same one every other payload uses. */
  playerId: string
  /**
   * The headline figure: `P(plays) × E[points | plays]`, so a doubtful starter
   * is already discounted here rather than needing {@link playChance} applied
   * to him a second time.
   */
  expected: number
  /** The pessimistic case (`p20`) — it includes not being played at all. */
  low: number
  /** The middle of the distribution (`p50`), which is *not* {@link expected}. */
  median: number
  /** The ceiling (`p80`). */
  high: number
  /** `0…1` — the chance he starts, meaning 60 minutes or more. */
  startChance: number
  /** `0…1` — the chance he appears at all. */
  playChance: number
  /**
   * **How available the model thinks he is** — `fit`, `questionable`,
   * `injured`, `suspended` or `absent`.
   *
   * The file's own word, and the one thing in it Kickbase will not sell at any
   * price for somebody *else's* squad: `prob` is served for the reader's own
   * players and
   * [for nobody else's](../../docs/api/squad-and-lineup.md#a-rivals-squad-carries-his-status-but-not-his-prob).
   * {@link startChance} is already capped by it.
   */
  status?: PointcastStatus
  /** His club, and the one he faces this matchday. */
  teamId?: string
  opponentTeamId?: string
  isHome?: boolean
  position?: PositionKey
  /** Short name, as the file spells it. */
  name?: string
  marketValue?: number
  /** **His own fixture's kick-off**, ISO 8601 — no join against a fixture list. */
  kickoff?: string
}

/** The availability words `/v1/matchday/{md}.json` publishes. */
export type PointcastStatus =
  'fit' | 'questionable' | 'injured' | 'suspended' | 'absent'

/**
 * One matchday's predictions, as the app holds them.
 *
 * The file is fetched whole — every player in the competition, ~460 of them —
 * because that is how it is published and because every screen that wants a
 * prediction wants a squad's worth at once. {@link matchday} is carried along
 * so a caller can tell that what it got answers the question it asked: asking
 * for a matchday the run has not reached yet is a 404, never last week's
 * numbers under this week's name. Past matchdays stay published, frozen at
 * their first kick-off — see {@link PointcastMatchday.frozen}.
 */
export interface PointcastMatchday {
  /** The matchday the file is about, as the file itself declares it. */
  matchday: number
  /** When the run that wrote it happened, ISO 8601, when the file says. */
  generatedAt?: string
  /**
   * **The forecast is final** — frozen at the matchday's first kick-off and
   * never rewritten. `false` for the matchday still being predicted, and for
   * a file written before the run published the flag.
   */
  frozen: boolean
  /** The matchday's first kick-off, ISO 8601 UTC, where the file names one. */
  firstKickoff?: string
  /**
   * **Recreated afterwards** rather than what was served before kick-off —
   * matchdays 1–13 of the 2026/27 season, rebuilt once the run started
   * keeping its forecasts. Fair to compare against, but not a forecast anyone
   * could have read at the time, and every screen that marks it says so.
   */
  backfilled: boolean
  byPlayerId: ReadonlyMap<string, PointcastPrediction>
}

/**
 * How certain the run is that a player is in the eleven it drew.
 *
 * Five steps, and they are **the file's own**, not a reading of `pStart`: the
 * model publishes the tier beside the probability because the boundary between
 * "in the XI" and "on the bench" is not a single threshold — a 0.63 at
 * left-back behind two injured rivals is a different claim from a 0.63 among
 * four fit strikers. See
 * [the spec](https://fundreas.github.io/litbase-pointcast/v1/openapi.json).
 *
 * The order here is the order of confidence, which is what anything rendering
 * all five reads it in.
 */
export type ExpectedTier = 'sure' | 'likely' | 'coin_flip' | 'bench' | 'out'

/** The five in order, best first — for a legend, and for sorting. */
export const EXPECTED_TIERS: ExpectedTier[] = [
  'sure',
  'likely',
  'coin_flip',
  'bench',
  'out',
]

/**
 * What each tier claims, in the app's own words.
 *
 * Deliberately *not* the wording of
 * [`START_PROBABILITY`](#START_PROBABILITY), which is Ligainsider's five-step
 * scale on the same screen in the same shape of badge. The two answer the same
 * question from different sources, and a reader comparing them has to be able
 * to tell which is speaking — so the labels name different things: Ligainsider
 * judges the *player*, the run predicts the *lineup*.
 */
export const EXPECTED_TIER: Record<
  ExpectedTier,
  { label: string; description: string }
> = {
  sure: {
    label: 'Gesetzt',
    description: 'Steht in der erwarteten Startelf, ein Start ist sehr sicher.',
  },
  likely: {
    label: 'Wahrscheinlich',
    description: 'Steht in der erwarteten Startelf, sicher ist es nicht.',
  },
  coin_flip: {
    label: 'Wackelkandidat',
    description: 'Auf der Kippe zwischen Startelf und Bank.',
  },
  bench: {
    label: 'Bank',
    description: 'Im Kader erwartet, aber nicht in der Startelf.',
  },
  out: {
    label: 'Nicht im Kader',
    description: 'Wird im Spieltagskader nicht erwartet.',
  },
}

/**
 * The player's availability as the run read it — Kickbase's `st` after the
 * run's own interpretation, not a second opinion on it.
 *
 * `fit` is the overwhelming majority and draws nothing; everything else is
 * what caps a player's probabilities, which is why a 23-year-old regular can
 * turn up in {@link ExpectedLineup.out} with no model reason at all.
 */
export type ExpectedStatus =
  | 'absent'
  | 'fit'
  | 'injured'
  | 'questionable'
  | 'rehab'
  | 'suspended'
  | 'unknown'

/** What a non-`fit` status says, for the mark's tooltip. */
export const EXPECTED_STATUS_LABEL: Record<ExpectedStatus, string> = {
  absent: 'Nicht im Kader',
  fit: 'Einsatzbereit',
  injured: 'Verletzt',
  questionable: 'Angeschlagen',
  rehab: 'Aufbautraining',
  suspended: 'Gesperrt',
  unknown: 'Status unbekannt',
}

/** The other man in a swap — all the file carries of him, and enough. */
export interface ExpectedCounterpart {
  playerId: string
  name: string
}

/** One squad player on a predicted team sheet. */
export interface ExpectedPlayer {
  id: string
  name: string
  position: PositionKey
  tier: ExpectedTier
  /** In the expected eleven. The pitch draws exactly these. */
  inLineup: boolean
  /** Place in the pecking order at his position, best first. */
  depthRank: number
  /** `0…1`, the chance he starts — already capped by his status. */
  startChance?: number
  /** `0…1`, the chance he plays at all. */
  playChance?: number
  /** `0…1`, the chance he is in the matchday squad. */
  squadChance?: number
  /** The run's expected Kickbase points for him, the same figure `xP` carries. */
  expected?: number
  /** `fit` for nearly everyone; anything else is drawn as a mark. */
  status?: ExpectedStatus
  /**
   * **For a bench player:** the expected starter at his position he would most
   * likely come in for — which is what makes the bench a list of *possible
   * substitutions* rather than a list of names.
   */
  replaces?: ExpectedCounterpart
  /** **For a starter:** the next man up behind him. */
  replacedBy?: ExpectedCounterpart
  marketValue?: number
}

/**
 * **One club's expected lineup for the coming matchday**, as the app holds it.
 *
 * Not a team sheet: nobody has named this eleven. It is
 * [litbase-pointcast](https://github.com/fundreas/litbase-pointcast)'s own
 * prediction, published per club for the matchday it is currently predicting
 * and nothing else — see [`useExpectedLineup`](./hooks/useExpectedLineup.ts),
 * which is also where the 404 that means "not this matchday" is turned into a
 * `null`.
 *
 * Every screen that draws one has to say so, which is what
 * [`ExpectedLineupNote`](../components/lineup/ExpectedLineupNote.tsx) is for:
 * an eleven on a pitch is the single most authoritative-looking object this
 * app draws, and this one is a guess.
 */
export interface ExpectedLineup {
  /** The matchday predicted, as the file declares it. */
  matchday: number
  /** When the run that wrote it happened, ISO 8601. */
  generatedAt?: string
  /** Which model produced it, e.g. `two_stage_lgbm`. */
  predictor?: string
  teamId: string
  teamName?: string
  opponentTeamId?: string
  opponentTeamName?: string
  isHome?: boolean
  /** The fixture's kick-off, ISO 8601 — the moment this stops being a guess. */
  kickoff?: string
  /** `4-4-2`, outfield only: the keeper is implied. */
  formation: string
  /** The club's usual recent shape, which {@link formation} only leaves on evidence. */
  usualFormation?: string
  /** Whether that shape came from this club's games, the league's, or a default. */
  formationSource: 'team' | 'league' | 'default'
  /** `0…1`, the mean `pStart` over the expected eleven. */
  confidence?: number
  /** The expected eleven, keeper first and then up the pitch. */
  starters: ExpectedPlayer[]
  /** Expected in the squad but not the eleven, best first. */
  bench: ExpectedPlayer[]
  /** Not expected in the squad at all, best first. */
  out: ExpectedPlayer[]
}

/**
 * The bench players the run thinks are **closest to coming on**, as swaps.
 *
 * A bench entry carries `replaces`, the starter at his position with the
 * lowest `pStart` — so the two together read as one sentence: *Díaz for
 * Saibari*. Only the entries that name one are swaps; a third-choice keeper
 * names nobody and is a bench player rather than a substitution.
 *
 * Sorted by the substitute's own chance of starting, because that is what the
 * file ranks the bench by and what makes the first row the likeliest change.
 */
export function expectedSwaps(
  lineup: ExpectedLineup,
): { on: ExpectedPlayer; off: ExpectedCounterpart }[] {
  return lineup.bench
    .filter((player) => player.replaces !== undefined)
    .map((player) => ({
      on: player,
      // Narrowed by the filter; the non-null is the price of keeping the two
      // halves of the swap in one object.
      off: player.replaces as ExpectedCounterpart,
    }))
}

/**
 * A player's {@link MatchInvolvement} in his match, or `undefined` where that
 * is not known: no live payload yet, or one without lineups.
 */
export function matchPartOf(
  live: LiveMatch | undefined,
  playerId: string,
): MatchInvolvement | undefined {
  if (live === undefined || live.partByPlayerId.size === 0) return undefined
  return (
    live.partByPlayerId.get(playerId) ?? {
      part: 'notInSquad',
      isOver: live.isFinished,
    }
  )
}
