import type {
  DuelPlayer,
  DuelResult,
  MatchTeam,
  PositionKey,
} from '@/api/models'
import type { Formation } from '@/lib/lineup'
import type { Pair, SideIndex } from '@/lib/pair'

/**
 * **The shapes the [Vergleich](../../components/duels/DuelCompareTab.tsx) is
 * drawn from** — one file, so every card on that tab speaks the same language.
 *
 * Everything here is about *two* managers, which is why nearly every field is
 * a {@link Pair}: the tab's one layout rule is that manager A is on the left
 * and manager B on the right, matching the page header, and a pair in the
 * roster's own order is what makes that rule unbreakable. A figure that
 * arrived as a bare number would have to be told which half it belongs to at
 * every call site.
 *
 * The functions that build these live beside this file and are pure — see
 * [the docs](../../../docs/pages/duel-detail.md#vergleich) for what each one
 * means and the formula behind it.
 */

/**
 * The two sides of a duel, and which half something belongs to.
 *
 * Declared in [`pair.ts`](../pair.ts) and re-exported here, because the
 * [player comparison](../playerCompare/types.ts) pairs two players by exactly
 * the same rule. Re-exported rather than moved outright so every `Pair` on
 * this tab still reads as a fact about *this* file's models.
 */
export type { Pair, SideIndex }

/* -------------------------------------------------------------------------- */
/* Tale of the tape                                                           */
/* -------------------------------------------------------------------------- */

/**
 * The four figures the two squads are measured against each other with.
 *
 * `points` is `undefined` before the first whistle — the page header draws a
 * dash there rather than a nought, and this tab must not disagree with it.
 * The two market values are `undefined` until the per-player lookups land, for
 * the same reason the pitch's plates draw nothing until then: a `0 €` is a
 * claim.
 */
export interface TaleOfTheTape {
  /** Kickbase's own matchday total, the figure the scoreline shows. */
  points: Pair<number | undefined>
  /** What the fielded eleven was worth at kick-off, in €. */
  lineupValue: Pair<number | undefined>
  /** What the bench was worth at kick-off, in €. */
  benchValue: Pair<number | undefined>
  /** What the eleven is expected to score — guesses first, model behind. */
  expected: Pair<number>
}

/* -------------------------------------------------------------------------- */
/* Position battle                                                            */
/* -------------------------------------------------------------------------- */

/** One line of the pitch, both sides of it. */
export interface PositionLine {
  position: PositionKey
  /** What that line is on, real where it is known and projected ahead of it. */
  values: Pair<number>
  /** How many players each manager fielded there. */
  counts: Pair<number>
  /** Who takes the line; `undefined` when the two are level. */
  winner?: SideIndex
  /** True while any part of either figure is still a forecast. */
  isProjected: boolean
}

/* -------------------------------------------------------------------------- */
/* Best and worst                                                             */
/* -------------------------------------------------------------------------- */

/** The two ends of one manager's eleven. */
export interface TopAndFlop {
  /** Highest scorer of the fielded eleven; absent until anybody has points. */
  top?: DuelPlayer
  /**
   * Lowest scorer of the same eleven. Absent when it would be the same player
   * — one scorer is a top and not also a flop.
   */
  flop?: DuelPlayer
}

/* -------------------------------------------------------------------------- */
/* Points per million, over/under, dependence                                 */
/* -------------------------------------------------------------------------- */

/** What one manager's eleven returned per million it was worth. */
export interface PointsPerMillion {
  points: number
  /** The eleven's kick-off value, in €. */
  value: number
  /** Points per million €; `undefined` when the value is nought or missing. */
  ratio?: number
}

/** What the eleven actually scored against what was expected of it. */
export interface OverUnder {
  actual: number
  expected: number
  /** `actual − expected`. Positive is over-performance. */
  difference: number
}

/** How much of a side's return came out of one player. */
export interface Dependence {
  player?: DuelPlayer
  /** That player's points. */
  points: number
  /** The eleven's points, which the share is taken of. */
  total: number
  /** `points / total`, `undefined` where the total is nought or negative. */
  share?: number
}

/* -------------------------------------------------------------------------- */
/* Points left on the bench                                                   */
/* -------------------------------------------------------------------------- */

/** What a manager's whole squad could have scored, against what it did. */
export interface BenchPotential {
  /** The sum of the eleven that was actually fielded. */
  actual: number
  /** The best legal eleven out of the whole squad — see `bestElevenOf`. */
  best: number
  /** `best − actual`, never below nought. */
  left: number
  /** The formation that best eleven plays. */
  formation?: Formation
  /** Players the best eleven would have brought in off the bench. */
  added: DuelPlayer[]
}

/** Both sides' benches, and whether the better call would have changed it. */
export interface BenchComparison {
  sides: Pair<BenchPotential>
  /**
   * Per side: would that manager's best eleven have turned the duel around,
   * the opponent fielding exactly what they fielded?
   */
  flips: Pair<boolean>
}

/* -------------------------------------------------------------------------- */
/* Still to come                                                              */
/* -------------------------------------------------------------------------- */

/** Where one manager's eleven stands between the whistles. */
export interface Outstanding {
  /** Fielded players whose match is over. */
  finished: number
  /** Fielded players whose match is under way. */
  playing: number
  /** Fielded players whose match has not kicked off. */
  open: number
  /** Expected points still to come out of the matches that are not over. */
  points: number
}

/** The duel's two outcomes, as far as anything can say yet. */
export interface WinChance {
  /** Probability that **side 0** finishes ahead, 0…1. */
  probability: number
  /** The projected final margin, side 0 minus side 1. */
  margin: number
  /** The spread the probability was taken over; `0` means nothing is open. */
  spread: number
}

/* -------------------------------------------------------------------------- */
/* Club clash                                                                 */
/* -------------------------------------------------------------------------- */

/** One Bundesliga match both managers have players in. */
export interface ClubClash {
  matchId: string
  /** The match itself, when the matchday's fixtures name it. */
  match?: { home: MatchTeam; away: MatchTeam; kickoff: string }
  /** Each manager's fielded players in that match, best first. */
  players: Pair<DuelPlayer[]>
}

/** How many of one manager's eleven come out of a single club. */
export interface ClubStack {
  teamId: string
  team?: MatchTeam
  count: number
}

/* -------------------------------------------------------------------------- */
/* History, form                                                              */
/* -------------------------------------------------------------------------- */

/**
 * One past matchday, read for exactly the two managers this duel is about.
 *
 * Built in [`useDuelHistory`](../../api/hooks/useDuelHistory.ts) out of the
 * standings payload for that matchday — the same cache entry the Matchcenter
 * and a manager's season of duels fill, so a matchday already seen costs
 * nothing.
 */
export interface DuelDay {
  day: number
  /** The matchday is over, so a result may be claimed. */
  isFinished: boolean
  /** The two managers on that matchday, in this duel's own order. */
  sides: Pair<DuelDaySide | undefined>
  /** True when the two were drawn against each other. */
  isMeeting: boolean
}

/** One manager's matchday, from the standings of that day. */
export interface DuelDaySide {
  points: number
  /** Who they were drawn against, when anybody. */
  opponentId?: string
  opponentPoints?: number
  /** Only once the matchday is over — level at nought is not a draw. */
  result?: DuelResult
}

/** An earlier meeting of these two managers. */
export interface DuelMeeting {
  day: number
  /** Points, in this duel's own order. */
  points: Pair<number>
  /** How it went **for side 0**; absent while the matchday was still open. */
  result?: DuelResult
  /** The margin, always positive; `0` for a draw. */
  margin: number
}

/** The whole head-to-head of this season, from side 0's point of view. */
export interface DuelHead2Head {
  /** Newest first. */
  meetings: DuelMeeting[]
  /** Side 0's record over the meetings that are over. */
  record: { won: number; drawn: number; lost: number }
  /** Points aggregate over those meetings, in this duel's order. */
  aggregate: Pair<number>
  /** The widest win, and whose it was. Absent when none has been won. */
  biggest?: { meeting: DuelMeeting; side: SideIndex }
}

/** One manager's recent run, for the strip of marks. */
export interface DuelForm {
  /** Newest first, at most five. */
  results: DuelResult[]
  /** What they have averaged per matchday that is over. */
  averagePoints?: number
  /** How many matchdays that average is taken over. */
  count: number
}
