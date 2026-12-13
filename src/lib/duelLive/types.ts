import type { PlayerCenterEvent } from '@/api/types'
import type { EventPhase, HighlightKind } from '@/lib/duelLive/eventCodes'

/**
 * **The shapes the duel's [Live tab](../../components/duels/DuelLiveTab.tsx)
 * is drawn from.**
 *
 * Sides are an **array**, not a pair. A duel has two, and the tab draws two —
 * but nothing in the arithmetic needs that, and a league-wide live page would
 * be the same log over eight managers. A side is referred to by its index.
 */

/** One fielded player, with what the player centre says he has done. */
export interface LivePlayer {
  id: string
  name: string
  image?: string
  /**
   * The fixture his club plays this matchday. What groups the whistle rows and
   * pairs a goal with the goals conceded in the same match — a player without
   * one has no match today and contributes nothing.
   */
  matchId?: string
  /** Every entry of his player-centre payload, raw — reversals included. */
  events: readonly PlayerCenterEvent[]
}

export interface LiveSide {
  /** The manager's id. */
  id: string
  /**
   * **The authoritative total** — the figure the page header shows. Every
   * score in the log is derived backwards from it; see
   * [`buildDuelLog`](./log.ts).
   */
  total: number
  /** The eleven. Bench players are not in the log: they do not count. */
  players: readonly LivePlayer[]
}

/** Fields every row has. */
interface RowBase {
  /** Stable React key. */
  id: string
  /**
   * Where the row sits in time: the `ei` of the entry that produced it. `ei`
   * is one global sequence across every match — see the docs — so this is
   * the order Kickbase credited things in.
   */
  seq: number
  /** Each side's score **after** this row, in side order. */
  score: number[]
}

/** A player, as a row names him. */
export interface RowPlayer {
  side: number
  playerId: string
  playerName: string
  playerImage?: string
}

/** One scoring action of one player. */
export interface EventRow extends RowBase, RowPlayer {
  kind: 'event'
  /** The catalogue's name for it. */
  name: string
  points: number
  /** The player's own match total **after** this action. */
  playerTotal: number
  minute: number
  phase: EventPhase
  highlight?: HighlightKind
  /**
   * Kickbase has since taken this back with a reversal. The row stays where
   * the points arrived, and the takeback moves the score later without a row
   * of its own.
   */
  isReversed: boolean
}

/** A player coming on or going off. Worth nothing; always shown. */
export interface SubstitutionRow extends RowBase, RowPlayer {
  kind: 'substitution'
  direction: 'in' | 'out'
  minute: number
  /** His points for the match as they stand — what he leaves the pitch on. */
  points?: number
}

/** One side's part in a double-edged row. */
export interface Impact extends RowPlayer {
  eventId: string
  name: string
  points: number
  /** The player's own match total **after** this action. */
  playerTotal: number
  highlight?: HighlightKind
}

/**
 * **One real event that moved both sides**: a goal, and the goals conceded it
 * cost the other side's keeper and defenders. Drawn as one row across the
 * spine instead of two unrelated ones.
 */
export interface DoubleEdgedRow extends RowBase {
  kind: 'doubleEdged'
  matchId: string
  minute: number
  /** The scorer first, then the concessions. */
  impacts: Impact[]
}

/** A match over, with what each manager took out of it. */
export interface WhistleRow extends RowBase {
  kind: 'whistle'
  matchId: string
  /**
   * Points per side out of this match, in side order; `undefined` for a side
   * with no fielded player in it.
   */
  taken: (number | undefined)[]
}

/** The lead changed hands, or the sides drew level. */
export interface LeadChangeRow extends RowBase {
  kind: 'leadChange'
  /** The side now ahead; `undefined` when level at the top. */
  leader: number | undefined
}

export type LiveRow =
  EventRow | SubstitutionRow | DoubleEdgedRow | WhistleRow | LeadChangeRow

/** One step of the score, oldest first — what the sparkline draws. */
export interface ScorePoint {
  seq: number
  score: number[]
  /** A highlight landed here. */
  isHighlight: boolean
}

export interface DuelLog {
  /** **Newest first**, as the tab draws them. */
  rows: LiveRow[]
  /** Oldest first, starting from {@link baseline}. */
  series: ScorePoint[]
  /**
   * The score before the first entry the log knows of. Zero on a complete
   * log; whatever the header holds that the events do not explain otherwise.
   */
  baseline: number[]
  /** The newest `seq` in the log, or `undefined` when it is empty. */
  newestSeq: number | undefined
}
