import type { PositionKey } from '@/api/models'
import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type {
  DuoPage as StoryDuoPage,
  FinalePage as StoryFinalePage,
  IndexPage as StoryIndexPage,
  LineupPage as StoryLineupPage,
  RankPage as StoryRankPage,
  StatPage as StoryStatPage,
  StoryBuilder,
  StoryPage,
  StoryPageBase,
  TallyPage as StoryTallyPage,
} from '@/lib/story/types'

/**
 * The shapes the [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md)
 * story is made of — what goes **in** to the builders, and what comes out.
 *
 * Nothing here knows about React, the network or Kickbase's field names. The
 * fan-out ([`useDritteHalbzeit`](../../api/hooks/useDritteHalbzeit.ts)) maps
 * the wire into {@link ReportInput}; [`buildReport`](./report.ts) turns that
 * into {@link ReportPage}s; the player draws them. The middle step is where
 * every insight actually lives, and it is a pure function so it can be tested
 * against a fixture rather than against a league.
 */

/* -------------------------------------------------------------------------- */
/* Input                                                                      */
/* -------------------------------------------------------------------------- */

/** One scoring action of one player, already named and classified. */
export interface ReportEvent {
  id: string
  /** The catalogue's title, as the breakdown dialog shows it. */
  name: string
  /** What it was worth. Never `0` — see `toPlayerMatchBreakdown`. */
  points: number
  minute: number
  /** `undefined` for the structural entries the report has no question about. */
  category?: EventCategory
  /**
   * Awarded at the whistle rather than in the match — `att: 2`, the
   * playing-time and result bonuses.
   *
   * Their `minute` is whatever the clock read when the match ended, **not a
   * minute of play**, so anything that cuts the match in two has to put them
   * on one side deliberately. [Halbzeitmeister](./insightPages.ts) counts
   * them in the second half, which is where they were actually earned.
   */
  isFullTime: boolean
}

/** One player, as one matchday saw him. */
export interface ReportPlayer {
  id: string
  name: string
  teamId: string
  position?: PositionKey
  image?: string
  /** The manager who held him on the matchday this page is about. */
  managerId: string
  /** His Kickbase points. `0` for a player who scored nothing. */
  points: number
  /** He was in the eleven, rather than on the manager's bench. */
  wasFielded: boolean
  /** The fixture he played, where the squad payload named one. */
  matchId?: string
  /** Market value at kick-off, where the series reached back that far. */
  marketValue?: number
  /**
   * His market value at the **previous** matchday's first kick-off — the same
   * moment the squad value of `N-1` was taken at, so the two can be compared.
   * Only ever set for a fielded player; the bench has no series fetched.
   */
  previousMarketValue?: number
  /** His scoring actions. Empty when the breakdown was not fetched for him. */
  events: ReportEvent[]
  /** A breakdown was fetched and answered — tells "none" from "not asked". */
  hasBreakdown: boolean
  /**
   * He was on the pitch at some point — started, or came on.
   *
   * Read off the **structural** zero-point entries, which carry this and
   * nothing else does: a manager's own lineup says who he picked, not whether
   * the club then used him. `false` with `wasFielded` true is a
   * [Tribünengast](./insightPages.ts).
   */
  didPlay: boolean
  /** He started his club's match. */
  didStart: boolean
  /** He came on during it. */
  cameOnAsSub: boolean
  /** The minute he left the pitch — substituted off, or sent off. */
  leftAtMinute?: number
  /**
   * Minutes on the pitch **as Kickbase counted them**, off the pointcast
   * ranking file. Fielded players only, and only for a man the file lists —
   * it carries the top hundred, so [`minutesPlayed`](./helpers.ts) falls back
   * to the structural entries for everybody else.
   */
  minutes?: number
  /**
   * Net points Kickbase added or took away **after the final whistle** — the
   * breakdown's `att: 3` entries, summed. Absent where there were none, or no
   * breakdown; `0` where they cancelled each other out.
   */
  correction?: number
  /**
   * What his market value did in the days **after** the matchday, and over how
   * many daily stamps. Absent where the series has nothing after the last
   * whistle yet.
   */
  valueAfter?: { change: number; days: number }
}

/** One manager, on the matchday and the one before it. */
export interface ReportManager {
  id: string
  name: string
  image?: string
  isViewer: boolean
  /** The matchday's points, as Kickbase settled them (`mdp`). */
  points: number
  /** `mdpl`, or `0` where Kickbase has not placed the manager. */
  placement: number
  seasonPoints: number
  seasonPlacement: number
  /** Team value at this matchday's kick-off, in € — `tv` of `?dayNumber=N`. */
  teamValue: number
  /** How many of the eleven slots were filled. */
  fieldedCount: number
  /** The same manager one matchday earlier, where there was one. */
  previous?: {
    seasonPlacement: number
    /** `sp` of `N-1`: the season total **through** the previous matchday. */
    seasonPoints: number
    teamValue: number
    points: number
  }
  /** Duel leagues only. */
  duel?: {
    opponentId?: string
    /** `hhmp` — 3 for a win, 0 for a defeat, presumably 1 for a draw. */
    duelPoints?: number
    /**
     * `hhsp` — the **running** duel points after this matchday, which is what
     * the duel table is ranked on. Kickbase points are only its tie-break; see
     * [`compareTable`](../story/standings.ts).
     */
    seasonPoints?: number
    /** The same, one matchday earlier. */
    previousSeasonPoints?: number
    placement?: number
    previousPlacement?: number
  }
}

/** One transfer of the window between two matchdays. */
export interface ReportTransfer {
  playerId: string
  playerName: string
  /** The manager who acted, by display name — all the feed carries. */
  managerName: string
  /** Resolved against the standings, where the name matched one. */
  managerId?: string
  direction: 'bought' | 'sold'
  price: number
  /** ISO 8601. */
  at: string
}

/**
 * **One sale of the window, closed against the purchase it ends.**
 *
 * Out of the manager's own transfer log, which lists both ends with their
 * fees. `profit` is realised money: what the sale brought in, less what that
 * same manager last paid for the player.
 */
export interface ReportSale {
  managerId: string
  playerId: string
  playerName: string
  /** What he was bought for. */
  bought: number
  /** What he went for. */
  sold: number
  profit: number
  /** ISO 8601, the sale. */
  at: string
}

/** One real fixture of the matchday. */
export interface ReportFixture {
  matchId: string
  home: { id: string; name: string; image?: string }
  away: { id: string; name: string; image?: string }
  goalsHome?: number
  goalsAway?: number
}

/** One Bundesliga player's matchday, from the pointcast ranking. */
export interface ReportScorer {
  id: string
  name: string
  teamId: string
  position: PositionKey
  points: number
}

/** One matchday's frozen forecast — see {@link ReportInput.forecast}. */
export interface ReportForecast {
  /** Player id → expected points. A player the model skipped is absent. */
  byPlayerId: ReadonlyMap<string, number>
  /**
   * Recomputed after the matchday rather than published before it, as for
   * matchdays 1–13 of the 2026/27 season. Pages that use it say so.
   */
  backfilled: boolean
}

/** One earlier matchday's duels, for streaks and the duel table's movement. */
export interface DuelHistoryDay {
  day: number
  /** Manager id → what they scored and whom they played. */
  byManagerId: Map<string, { points: number; opponentId?: string }>
}

/** Everything the builders are allowed to look at. */
export interface ReportInput {
  day: number
  leagueId: string
  /** The signed-in manager, when they are a member of this league. */
  viewerId?: string
  isDuelMode: boolean
  /** Every manager of the league, in no particular order. */
  managers: ReportManager[]
  /** Manager id → the squad they had on this matchday. */
  squads: Map<string, { fielded: ReportPlayer[]; bench: ReportPlayer[] }>
  /** Players held on `N-1` and not on `N`, carrying what they scored on `N`. */
  departed: ReportPlayer[]
  /** Player ids in the squad on `N` and not on `N-1`. */
  arrivedPlayerIds: ReadonlySet<string>
  /**
   * **The eleven each manager fielded on `N-1`**, by player id.
   *
   * Both lineups are already on the wire — the report fetches `teamcenter` for
   * `N` and `N-1` for every manager anyway — so the week's rebuilding costs no
   * request. Empty for a manager who was not in the league a matchday ago,
   * which is an absence rather than a lineup of nobody.
   */
  previousLineups: ReadonlyMap<string, ReadonlySet<string>>
  /** Player id → the fee the newest purchase before kick-off cost. */
  fees: ReadonlyMap<string, number>
  /** Club id → name and crest. */
  teams: ReadonlyMap<string, { id: string; name: string; image?: string }>
  fixtures: ReportFixture[]
  /** Every Bundesliga scorer of the matchday. Absent when the file is not up. */
  scorers?: ReportScorer[]
  /**
   * **pointcast's frozen forecast for this matchday** — player id → expected
   * points (`xP`), as published at the first kick-off.
   *
   * The model's figures only, never the viewer's own guesses: a page built on
   * this has to read the same for every manager of the league and in a shared
   * image. Absent when the file is missing, not yet frozen, or the competition
   * is not one pointcast covers.
   */
  forecast?: ReportForecast
  /**
   * The viewer's played matchdays this season, oldest first — the one thing
   * the standings cannot answer, since `sp` is cumulative and carries no
   * per-matchday history. From `/managers/{id}/performance`.
   */
  viewerMatchdays?: Array<{ day: number; points: number }>
  /** Finished matchdays up to and including `N`. Duel leagues only. */
  duelHistory?: DuelHistoryDay[]
  /**
   * **Every manager's season, matchday by matchday**, oldest first and played
   * matchdays only — one `/managers/{id}/performance` call each.
   *
   * It is what the season pages are built on: a personal best, the league's
   * record score, and the run of matchday wins a manager is on. Placements are
   * **not** on the wire for a past matchday, so they are derived by ranking
   * each day's points across this map.
   */
  seasonByManagerId: ReadonlyMap<string, Array<{ day: number; points: number }>>
  /**
   * Half-time, by fixture — the minute the first half actually ended, added
   * time included, off the structural entries. `45` where no entry said.
   */
  halfTimeByMatchId: ReadonlyMap<string, number>
  /** Transfers between the previous matchday and this one's first kick-off. */
  transfers: ReportTransfer[]
  /** That window, for the page that reports on it. ISO 8601. */
  transferWindow?: { from: string; to: string }
  /**
   * **Every sale of that window with a known purchase price**, per manager.
   * Absent when the transfer logs were not fetched at all — which is not the
   * same as an empty list, where they were and nobody sold anything.
   */
  sales?: ReportSale[]
  /** Sales of the window whose purchase the log does not hold. */
  salesWithoutPrice?: number
}

/* -------------------------------------------------------------------------- */
/* Output                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **The page shapes are shared with [Vorglühen](../story/types.ts)**, the
 * story that forecasts the matchday this one retells.
 *
 * Only the {@link PageGroup} list below is the report's own — the groups are
 * the one thing the two stories genuinely disagree about, because a report
 * about a played weekend groups by *anatomy* and *timing* and a forecast has
 * neither. Everything else — the five shapes, the four tones, the figure, the
 * face, the row — is one definition drawn by one player.
 *
 * The aliases are kept so the thirty builders in this folder, and the tests
 * over them, go on importing `ReportPage` from where they always did.
 */

export type {
  DuoSide,
  Face,
  Figure,
  FigureFormat,
  PageTone,
  RankRow,
  StatLine,
  TallyGroup,
  FinaleTitle,
  LineupRow,
  LineupSlot,
} from '@/lib/story/types'

/**
 * **What a page is about**, which is what keeps a report varied.
 *
 * The catalogue is long enough that a greedy pick by priority can produce ten
 * pages that are all the same question with a different number on it — five
 * event tallies in a row, say. The selection therefore takes **at most two
 * pages from any one group**; see [`selectStory`](../story/order.ts).
 */
export type PageGroup =
  /** The fixed first page. */
  | 'opening'
  /** The reader's own eleven. */
  | 'squad'
  /** Who played whom and who was left out. */
  | 'lineup'
  /** When in the match the points arrived. */
  | 'timing'
  /** What the points were made of. */
  | 'anatomy'
  /** Euros. */
  | 'money'
  /** Buying and selling. */
  | 'market'
  /** The matchday table. */
  | 'standings'
  /** The real Bundesliga fixtures. */
  | 'fixtures'
  /** The season around this matchday. */
  | 'season'
  /**
   * **The pub half of the report** — streaks, the nonsense league tables, and
   * who spent the week rebuilding. Guaranteed three slots; see
   * [`RESERVED_GROUPS`](../story/order.ts).
   */
  | 'fun'
  /** Duel leagues only. */
  | 'duel'
  /** The fixed last page. */
  | 'finale'

export type PageBase = StoryPageBase<PageGroup>
export type StatPage = StoryStatPage<PageGroup>
export type DuoPage = StoryDuoPage<PageGroup>
export type RankPage = StoryRankPage<PageGroup>
export type TallyPage = StoryTallyPage<PageGroup>
export type FinalePage = StoryFinalePage<PageGroup>
export type IndexPage = StoryIndexPage<PageGroup>
export type LineupPage = StoryLineupPage<PageGroup>
export type ReportPage = StoryPage<PageGroup>

/**
 * **One page of the story, or nothing.**
 *
 * The whole contract of the feature: a builder either fills its page or
 * declines it. Lives here rather than beside the builders because three files
 * implement it and all of them already import this one.
 */
export type PageBuilder = StoryBuilder<ReportInput, PageGroup>

/** The finished story. */
export interface Report {
  day: number
  pages: ReportPage[]
  /** Pages a builder filled and the selection left out — *Alle Karten*. */
  dropped: ReportPage[]
  /** How many of them there are. */
  droppedCount: number
}
