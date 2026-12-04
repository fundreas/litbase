import type { PositionKey } from '@/api/models'
import type { EventCategory } from '@/lib/dritteHalbzeit/events'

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
  /** Player id → the fee the newest purchase before kick-off cost. */
  fees: ReadonlyMap<string, number>
  /** Club id → name and crest. */
  teams: ReadonlyMap<string, { id: string; name: string; image?: string }>
  fixtures: ReportFixture[]
  /** Every Bundesliga scorer of the matchday. Absent when the file is not up. */
  scorers?: ReportScorer[]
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
}

/* -------------------------------------------------------------------------- */
/* Output                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **The four colour recipes a page can wear**, picked by what the page is
 * about rather than by where it lands in the story — so *Bankdrama* looks the
 * same whether it is the third page or the seventh, and two pages about money
 * look like each other.
 *
 *  - `grass` — the viewer's own matchday, under floodlights.
 *  - `night` — a ranking of the whole league.
 *  - `lager` — anything measured in euros, and the closing honours.
 *  - `rust`  — what went wrong: cards, fouls, misses, benched points.
 */
export type PageTone = 'grass' | 'night' | 'lager' | 'rust'

/** How a figure is spelled out. */
export type FigureFormat =
  'points' | 'money' | 'moneyDelta' | 'plain' | 'placement' | 'signed'

/** The one big number a page is built around. */
export interface Figure {
  value: number
  format: FigureFormat
  /** Under the number, naming it. */
  caption?: string
  /** Counting up to it is the page's one piece of motion. */
  animate?: boolean
}

/** A face on a page: a manager (round) or a club crest (square). */
export interface Face {
  name: string
  image?: string
  /** A club crest rather than an avatar. */
  square?: boolean
  /** One short line under the name. */
  sub?: string
  isViewer?: boolean
}

/** A labelled value under the figure. */
export interface StatLine {
  label: string
  value: string
  tone?: 'positive' | 'negative'
}

/**
 * **What a page is about**, which is what keeps a report varied.
 *
 * The catalogue is long enough that a greedy pick by priority can produce ten
 * pages that are all the same question with a different number on it — five
 * event tallies in a row, say. The selection therefore takes **at most two
 * pages from any one group**; see [`buildReport`](./report.ts).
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
  /** Duel leagues only. */
  | 'duel'
  /** The fixed last page. */
  | 'finale'

export interface PageBase {
  /** Stable across rebuilds — the React key, and what the tests assert on. */
  id: string
  title: string
  /**
   * **One emoji, over the title.**
   *
   * Asked for by Andreas, and it earns its place beyond decoration: ten
   * full-screen pages in a row are hard to tell apart at a glance, and a glyph
   * is the fastest thing on a page to recognise — it says *which* page this is
   * before a word has been read, and it is what a reader scrubbing back
   * through the segments navigates by.
   *
   * Exactly one, and never inside the title text, so a page without one looks
   * deliberate rather than broken.
   */
  emoji?: string
  /** One short line above the title. */
  kicker?: string
  /** One short line at the foot of the page, for a caveat or a punchline. */
  note?: string
  tone: PageTone
  scope: 'me' | 'league'
  group: PageGroup
  /**
   * **The reader is at one end of this page's ranking** — top or bottom, hero
   * or culprit.
   *
   * Selection puts every spotlit page ahead of every other one, whatever the
   * priorities say. A report is the reader's, and a ranking they lead or prop
   * up is the page they will actually read; a league-wide table they sit in
   * the middle of is the page they will tap past.
   */
  spotlight?: boolean
  /**
   * How badly this page wants to be in the story.
   *
   * The catalogue is deliberately longer than ten pages, so all but the two
   * fixed ones compete. A builder raises its own priority when the numbers are
   * striking or when the **viewer** is at one end of its ranking — see
   * [`buildReport`](./report.ts).
   */
  priority: number
}

/** One big figure, a face beside it, and up to a handful of lines. */
export interface StatPage extends PageBase {
  shape: 'stat'
  face?: Face
  figure: Figure
  lines: StatLine[]
}

/** One side of a head-to-head. */
export interface DuoSide {
  face: Face
  figure: Figure
  label?: string
  verdict?: 'win' | 'loss' | 'draw'
}

/** Two faces against each other — a duel, or a hero against a culprit. */
export interface DuoPage extends PageBase {
  shape: 'duo'
  left: DuoSide
  right: DuoSide
  /** Between the two, e.g. the margin. */
  middle?: string
  lines: StatLine[]
}

export interface RankRow {
  id: string
  face: Face
  value: string
  secondary?: string
  /** `0…1`, how far this row's bar runs. */
  bar?: number
  isViewer?: boolean
  tone?: 'positive' | 'negative'
}

/** An ordered list — of managers, or of players. */
export interface RankPage extends PageBase {
  shape: 'rank'
  rows: RankRow[]
  /** Optional headline figure above the list. */
  figure?: Figure
}

export interface TallyGroup {
  label: string
  count: number
}

/** Counts, drawn as the strokes of a beer-mat tally. */
export interface TallyPage extends PageBase {
  shape: 'tally'
  groups: TallyGroup[]
  /** The one name the page ends on. */
  worst?: { face: Face; value: string }
}

export interface FinaleTitle {
  managerId: string
  face: Face
  /** The honour, e.g. *Spieltagssieger*. */
  title: string
  detail: string
}

/** The closing page: one title per manager. */
export interface FinalePage extends PageBase {
  shape: 'finale'
  titles: FinaleTitle[]
}

export type ReportPage = StatPage | DuoPage | RankPage | TallyPage | FinalePage

/**
 * **One page of the story, or nothing.**
 *
 * The whole contract of the feature: a builder either fills its page or
 * declines it. Lives here rather than beside the builders because three files
 * implement it and all of them already import this one.
 */
export type PageBuilder = (input: ReportInput) => ReportPage | null

/** The finished story. */
export interface Report {
  day: number
  pages: ReportPage[]
  /** Pages a builder produced but the selection left out, for the docs. */
  droppedCount: number
}
