import type { PositionKey } from '@/api/models'
import type {
  DuoPage as StoryDuoPage,
  RankPage as StoryRankPage,
  StatPage as StoryStatPage,
  StoryBuilder,
  StoryPage,
} from '@/lib/story/types'

/**
 * The shapes the [Vorglühen](../../../docs/pages/vorgluehen.md) is made of —
 * what goes **in** to the builders, and what comes out.
 *
 * The twin of [`dritteHalbzeit/types.ts`](../dritteHalbzeit/types.ts), and
 * deliberately not a variant of it: a report is about points that were
 * scored, this is about points that have not been. Nothing in a `ReportPlayer`
 * means anything here except his name.
 *
 * Nothing here knows about React, the network or Kickbase's field names. The
 * fan-out ([`useVorgluehen`](../../api/hooks/useVorgluehen.ts)) maps the wire
 * into {@link PreviewInput}; [`buildPreview`](./preview.ts) turns that into
 * {@link PreviewPage}s; the [Dritte Halbzeit's player](../../components/dritte/)
 * draws them unchanged.
 */

/* -------------------------------------------------------------------------- */
/* Input                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * **Whether a player is going to be available**, on the one scale that covers
 * the whole league.
 *
 * The [pointcast](../../../docs/pointcast.md) file's own `status`, because it
 * is the only answer that exists for *everybody*: Kickbase serves `prob` for
 * the reader's own squad and
 * [for nobody else's](../../../docs/api/squad-and-lineup.md#a-rivals-squad-carries-his-status-but-not-his-prob).
 * `unknown` is a player the model has no row for — not a claim that he is
 * fine.
 */
export type Availability =
  'fit' | 'questionable' | 'injured' | 'suspended' | 'absent' | 'unknown'

/** The model's prediction for one player on this matchday. */
export interface PlayerForecast {
  /** `xP` — **already discounted for doubt.** Never multiply it by `playChance`. */
  expected: number
  /** `p20` and `p80`, the band the model gives itself. */
  low: number
  high: number
  /** `0…1`, capped by the status. */
  startChance: number
  playChance: number
  status: Availability
  /** The club he faces, and whether at home. */
  opponentTeamId?: string
  isHome?: boolean
  /** His fixture's kick-off, ISO 8601. */
  kickoff?: string
}

/** One player of one squad, as the coming matchday finds him. */
export interface PreviewPlayer {
  id: string
  name: string
  teamId: string
  position: PositionKey
  image?: string
  /** The manager who holds him. */
  managerId: string
  /** He is in the eleven as it stands saved right now. */
  isFielded: boolean
  marketValue: number
  /** Kickbase's own availability code — see [Codes](../../../docs/api/codes.md). */
  status: number
  /** Points per matchday so far this season. */
  averagePoints: number
  /** The model's row for him, where the file has one. */
  forecast?: PlayerForecast
  /**
   * **The reader's own guess, and only ever on the reader's own players.**
   *
   * The rule is enforced at the boundary rather than in each builder: the
   * fan-out attaches this for the viewer's squad and for nobody else's, so a
   * page comparing the reader with a rival cannot accidentally weigh a private
   * guess against the model and present it as the model's opinion. See
   * [`expectedOf`](./helpers.ts).
   */
  ownGuess?: number
}

/** One manager of the league, before the matchday. */
export interface PreviewManager {
  id: string
  name: string
  image?: string
  isViewer: boolean
  /** Season total so far, and the place it buys. */
  seasonPoints: number
  seasonPlacement: number
  /** Squad value in € as the standings report it for this matchday. */
  teamValue: number
  /** How many of the eleven slots are filled in the saved lineup. */
  fieldedCount: number
  /** Every matchday they have played, oldest first. */
  season: Array<{ day: number; points: number }>
  /** Duel leagues only. */
  duel?: {
    opponentId?: string
    placement?: number
    /** Running duel points — `hhsp`. */
    points?: number
  }
}

/** One real fixture of the coming matchday. */
export interface PreviewFixture {
  matchId: string
  homeTeamId: string
  awayTeamId: string
  /** ISO 8601. */
  kickoff: string
}

/** One Bundesliga club. */
export interface PreviewTeam {
  id: string
  name: string
  image?: string
  /** Place in the competition's table, where it is known. */
  tablePlace?: number
  /** Goal difference, as a crude stand-in for form — see the page doc. */
  goalDifference?: number
}

/** A player the model rates whom nobody in the league holds. */
export interface FreeAgent {
  id: string
  name: string
  teamId: string
  position: PositionKey
  marketValue: number
  forecast: PlayerForecast
}

/** A signing made since the previous matchday. */
export interface PreviewArrival {
  playerId: string
  managerId?: string
  managerName: string
  price: number
  /** ISO 8601. */
  at: string
}

/**
 * How one of the reader's players has fared against this weekend's opponent,
 * over every season Kickbase holds.
 *
 * Only ever built for the **viewer's eleven**: it costs one
 * [`/players/{id}/performance`](../../../docs/api/players.md#points-by-opponent-across-seasons-from-one-request)
 * each, which is affordable for eleven players and not for a league's squads.
 */
export interface OpponentRecord {
  playerId: string
  opponentTeamId: string
  /** Meetings that actually produced a score. */
  meetings: number
  /** Mean points over those meetings. */
  average: number
  /** His mean over every scored match in the same history. */
  overall: number
  best: number
  worst: number
}

/** Everything the builders are allowed to look at. */
export interface PreviewInput {
  /** The matchday being forecast — the current one, always. */
  day: number
  leagueId: string
  /** The signed-in manager, when they are a member of this league. */
  viewerId?: string
  isDuelMode: boolean
  /**
   * **The first fixture has kicked off.**
   *
   * The story stays open until the final whistle but stops pretending nothing
   * has happened: *Frühstarter* and *Lücken im Kader* drop out, and every
   * forecast page's footnote says *Stand vor dem Anpfiff*.
   */
  isLive: boolean
  /** The matchday's first kick-off, ISO 8601. */
  kickoff?: string
  managers: PreviewManager[]
  /** Manager id → his whole squad, the eleven flagged on each player. */
  squads: ReadonlyMap<string, PreviewPlayer[]>
  teams: ReadonlyMap<string, PreviewTeam>
  fixtures: PreviewFixture[]
  /** The best-rated players nobody in the league holds. Absent with no file. */
  freeAgents?: FreeAgent[]
  /** Player ids listed on the transfer market right now. */
  onMarket: ReadonlySet<string>
  /** Signings since the previous matchday, newest first. */
  arrivals: PreviewArrival[]
  /** The reader's eleven against their opponents. Empty when not fetched. */
  opponentRecords: OpponentRecord[]
}

/* -------------------------------------------------------------------------- */
/* Output                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **What a page is about**, which is what keeps the story varied — at most two
 * pages from any one group reach it. See
 * [`selectStory`](../story/order.ts).
 *
 * Deliberately *not* the report's list: a forecast has no `anatomy` and no
 * `timing`, because nothing has happened yet, and it has a `forecast` group
 * the report has no use for.
 */
export type PreviewGroup =
  /** The fixed first page. */
  | 'opening'
  /** The saved eleven, and what is wrong with it. */
  | 'lineup'
  /** The real Bundesliga fixtures and when they kick off. */
  | 'fixtures'
  /** The league table, and what this weekend can do to it. */
  | 'table'
  /** Where the model's opinion is the point. */
  | 'forecast'
  /** Duel leagues only. */
  | 'duel'
  /** Who holds whom. */
  | 'squads'
  /** The weeks behind this one. */
  | 'form'
  /** Buying and selling. */
  | 'transfers'
  /**
   * **The pub half of the forecast** — the streaks on the line this weekend,
   * and who spent the week rebuilding. Guaranteed three slots; see
   * [`RESERVED_GROUPS`](../story/order.ts).
   */
  | 'fun'
  /** The fixed last page. */
  | 'finale'

export type PreviewPage = StoryPage<PreviewGroup>
export type PreviewBuilder = StoryBuilder<PreviewInput, PreviewGroup>

/** The five shapes, narrowed to this story's groups — for the tests. */
export type StatPage = StoryStatPage<PreviewGroup>
export type DuoPage = StoryDuoPage<PreviewGroup>
export type RankPage = StoryRankPage<PreviewGroup>

/** The finished story. */
export interface Preview {
  day: number
  pages: PreviewPage[]
  /** Pages a builder filled and the selection left out — *Alle Karten*. */
  dropped: PreviewPage[]
  /** How many of them there are. */
  droppedCount: number
}
