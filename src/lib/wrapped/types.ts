import type { PositionKey } from '@/api/models'
import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type { LeaderboardPage, LeaderboardRow } from '@/lib/story/types'

/**
 * The shapes the [Saison-Wrapped](../../../docs/pages/saison-wrapped.md) is
 * made of — what goes **in** to its builders, and what comes out.
 *
 * The same three layers as the two matchday stories: the fan-out
 * ([`useSeasonWrapped`](../../api/hooks/useSeasonWrapped.ts)) maps the wire
 * into a {@link WrappedInput}, [`buildWrapped`](./wrapped.ts) turns that into
 * pages, and the [player](../../components/dritte/StoryPlayer.tsx) draws
 * them. Nothing here knows about React, the network or Kickbase's field names.
 *
 * ## Why it is not a season of `ReportInput`s
 *
 * The report's input describes one matchday in depth — every scoring action
 * with its minute, market values at two kick-offs, the window's transfers.
 * Fourteen of those would be a great deal of memory spent on detail no season
 * card reads. A season card asks *how many* of a thing a player did on a day,
 * so a player-day here carries counts rather than events.
 */

/* -------------------------------------------------------------------------- */
/* Input                                                                      */
/* -------------------------------------------------------------------------- */

/** One manager of the league, as they stand at the cutoff. */
export interface WrappedManager {
  id: string
  name: string
  image?: string
  isViewer: boolean
}

/** One player in one manager's squad on one matchday. */
export interface WrappedPlayer {
  id: string
  name: string
  teamId: string
  image?: string
  /** Where he plays, where anything said so — see the fan-out. */
  position?: PositionKey
  /** His Kickbase points that matchday. */
  points: number
  /** In the eleven, rather than on the bench. */
  wasFielded: boolean
  /** Minutes on the pitch, where known. Fielded players only. */
  minutes?: number
  /**
   * How many of each kind of action he was credited with — off the
   * breakdown, fielded players only. Empty where no breakdown came back.
   */
  counts: Partial<Record<EventCategory, number>>
  /** A breakdown was fetched and answered — tells "none" from "not asked". */
  hasBreakdown: boolean
  /** His club used him — started or came on. */
  didPlay: boolean
  /**
   * **What Kickbase added or took away after the final whistle**, net — the
   * `att: 3` entries of his `playercenter` breakdown, summed. Fielded players
   * only. Absent where there was none, or no breakdown; `0` where they
   * cancelled each other out.
   */
  correction?: number
}

/** One manager's matchday — only for a manager who had a squad that day. */
export interface WrappedSquad {
  fielded: WrappedPlayer[]
  bench: WrappedPlayer[]
  /** `mdp`: the matchday's points as Kickbase settled them, holes included. */
  points: number
}

/** One manager's line in the table after one matchday. */
export interface WrappedStanding {
  managerId: string
  /** `sp` after this matchday. */
  seasonPoints: number
  /** `hhsp` after this matchday — duel leagues only. */
  duelPoints?: number
  /** `mdp`, this matchday alone. */
  points: number
  /** Duel leagues: whom they played. */
  opponentId?: string
}

/** One closed matchday of the season. */
export interface WrappedDay {
  day: number
  /**
   * The matchday's first kick-off, ISO 8601 — where a deal is placed between
   * two matchdays. Absent where the schedule did not say.
   */
  kickoff?: string
  /**
   * **The table after this matchday** — every manager the standings placed.
   * A manager who was not in the league yet is not in it: an absence, not a
   * zero.
   */
  table: WrappedStanding[]
  /**
   * Manager id → their squad that day, for managers who **had** one. A
   * manager who had not joined yet has no entry rather than an empty one.
   */
  squads: ReadonlyMap<string, WrappedSquad>
  /**
   * **The matchday's MVP** — the highest scorer of the whole competition that
   * day, whoever owned him or nobody; more than one where they are level.
   * Off the pointcast ranking file, so absent where there was none.
   */
  mvps?: WrappedMvp[]
}

/** One of a matchday's top scorers of the competition. */
export interface WrappedMvp {
  id: string
  name: string
  points: number
}

/** One completed deal, out of a manager's own transfer log. */
export interface WrappedDeal {
  managerId: string
  playerId: string
  playerName: string
  teamId?: string
  image?: string
  direction: 'bought' | 'sold'
  /** The fee, in €. */
  price: number
  /** ISO 8601. */
  at: string
  /**
   * The player's market value when the deal settled — purchases only, and
   * only where the value series reached back that far.
   */
  marketValue?: number
  /**
   * Not a purchase: the player was **dealt out when the manager joined**, and
   * `price` is his market value on that day. It exists so that selling him
   * has something to stand against; no card about buying counts it.
   */
  isGranted?: boolean
}

/** Everything the season's builders are allowed to look at. */
export interface WrappedInput {
  /** The last closed matchday the season is told up to. */
  upToDay: number
  leagueId: string
  viewerId?: string
  isDuelMode: boolean
  /** The league as it stands at the cutoff. */
  managers: WrappedManager[]
  /**
   * Every matchday the league took part in, **oldest first**. Matchdays from
   * before the league existed are not in it.
   */
  days: WrappedDay[]
  /**
   * Every deal of the season up to the cutoff, **oldest first** — plus any
   * older purchase a sale in the season closes against.
   */
  deals: WrappedDeal[]
  /**
   * The transfer logs answered. `false` is "not known", which drops the money
   * cards; `true` with no deals is a league that did not trade.
   */
  hasDeals: boolean
  /**
   * Where this season's dealing starts, ISO 8601: a purchase before it can
   * still close a sale in the season, but it is not one of the season's
   * deals. Absent: every deal counts.
   */
  seasonStart?: string
  /** Club id → name and crest. */
  teams: ReadonlyMap<string, { id: string; name: string; image?: string }>
}

/* -------------------------------------------------------------------------- */
/* Output                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **What a card is about.** There is no selection in the wrapped — every card
 * that builds is shown — so the group only orders the catalogue: the table,
 * then the lineups, then the events, then the money.
 */
export type WrappedGroup = 'table' | 'lineup' | 'events' | 'money'

export type WrappedPage = LeaderboardPage<WrappedGroup>
export type { LeaderboardRow }

/**
 * **One card of the season, or nothing when its data is too thin** — the
 * same contract as the matchday stories' builders, narrowed to the one shape
 * every card here is drawn in.
 */
export type WrappedBuilder = (input: WrappedInput) => WrappedPage | null

/** The finished story. */
export interface Wrapped {
  upToDay: number
  pages: WrappedPage[]
}
