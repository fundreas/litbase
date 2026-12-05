import type {
  MarketValueDay,
  PlayerMatch,
  PositionKey,
  StartProbability,
} from '@/api/models'
import type { Pair, SideIndex } from '@/lib/pair'

/**
 * **The shapes the [player comparison](../../components/compare/PlayerCompareView.tsx)
 * is drawn from** — one file, so every card on that page speaks the same
 * language.
 *
 * Everything here describes **one** player: unlike the
 * [duel's Vergleich](../duelCompare/types.ts), where a figure only means
 * anything as a pair, a player's season average is a fact about him alone. The
 * page pairs them at the last moment, which is what lets the same summary be
 * computed once per player and then read from either side — and what makes
 * swapping the two sides a reversal of one array rather than a recomputation.
 *
 * The functions that build these live beside this file and are pure, with
 * tests beside them. See [the docs](../../../docs/pages/player-compare.md) for
 * what each figure means and where it comes from.
 */

export type { Pair, SideIndex }

/* -------------------------------------------------------------------------- */
/* Saison                                                                     */
/* -------------------------------------------------------------------------- */

/** What one player has done this season. */
export interface SeasonSummary {
  /**
   * Points across the appearances. `undefined` — not `0` — when he has not
   * featured: the card draws a dash there, because nought would claim he
   * played and scored nothing.
   */
  totalPoints?: number
  /** Matches he was actually on the pitch for. */
  appearances: number
  /** Points per appearance; `undefined` without one. */
  average?: number
  /** Minutes on the pitch, summed over those appearances. */
  minutes: number
  /** Points per 90 minutes; `undefined` without any minutes. */
  pointsPer90?: number
  /** Appearances that began in the eleven. */
  starts: number
  /**
   * His club's **finished** matches this season — the denominator
   * {@link startShare} is taken over, so a player who joined in the winter is
   * still measured against the whole season his club has played.
   */
  possible: number
  /** `starts ÷ possible`, `0…1`; `undefined` before his club has played. */
  startShare?: number
}

/* -------------------------------------------------------------------------- */
/* Form                                                                       */
/* -------------------------------------------------------------------------- */

/** One player's last handful of matchdays, as a strip and as an average. */
export interface FormSummary {
  /**
   * His score on each of the matchdays asked for, in the same order.
   * `undefined` for a matchday he did not play — which is a different thing
   * from nought and is drawn as a gap in the strip.
   */
  points: Array<number | undefined>
  /** Appearances among those matchdays. */
  appearances: number
  /** His average over them; `undefined` without an appearance. */
  average?: number
  /**
   * Where that stands against the season: `up` and `down` once the gap is
   * worth a word, `flat` inside the band, `unknown` while either figure is
   * missing. See `FORM_BAND` in [`form.ts`](./form.ts).
   */
  trend: 'up' | 'down' | 'flat' | 'unknown'
}

/* -------------------------------------------------------------------------- */
/* Konstanz                                                                   */
/* -------------------------------------------------------------------------- */

/** How evenly one player's season is spread. */
export interface ConsistencySummary {
  /** His best and worst **appearance**; absent when he has none. */
  best?: PlayerMatch
  worst?: PlayerMatch
  /** The middle of his appearance scores. */
  median?: number
  /** Standard deviation over them — the spread the card calls *Streuung*. */
  spread?: number
  appearances: number
  /** Appearances at 100 points or more, and their share of all of them. */
  strong: number
  strongShare?: number
  /** Appearances at nought or below, and their share. */
  weak: number
  weakShare?: number
  /**
   * The one-word reading: a steady scorer or a boom-and-bust one, from the
   * spread relative to the average. `undefined` under
   * `CONSISTENCY_MIN_APPEARANCES` — four games say nothing about a habit.
   */
  kind?: 'steady' | 'swingy'
}

/* -------------------------------------------------------------------------- */
/* Preis-Leistung                                                             */
/* -------------------------------------------------------------------------- */

/** What one player costs, and what that buys. */
export interface ValueSummary {
  marketValue?: number
  /** Euros per season point; `undefined` where he has no positive total. */
  perPoint?: number
  /** Euros per point over the matchdays the form strip covers. */
  perPointRecent?: number
  /** The overnight move, in €. */
  changeDay?: number
  /** Against seven and thirty days ago, in €. */
  changeWeek?: number
  changeMonth?: number
  /** His highest and lowest valuation **this season**. */
  high?: MarketValueDay
  low?: MarketValueDay
  /** `0…1` — where today's value sits between that low and that high. */
  placeInRange?: number
}

/* -------------------------------------------------------------------------- */
/* Heim und Auswärts                                                          */
/* -------------------------------------------------------------------------- */

/** One side of the home/away split. */
export interface VenueHalf {
  average?: number
  appearances: number
}

export interface VenueSplit {
  home: VenueHalf
  away: VenueHalf
}

/* -------------------------------------------------------------------------- */
/* Gemeinsame Spieltage                                                       */
/* -------------------------------------------------------------------------- */

/** A matchday both players appeared on, with both scores. */
export interface SharedMatchday {
  day: number
  points: Pair<number>
}

/** A match both players were actually *in* — same fixture, opposite sides. */
export interface Meeting extends SharedMatchday {
  matchId: string
}

/** The whole overlap of two players' seasons. */
export interface SharedSummary {
  /** Every matchday both appeared on, ascending. */
  days: SharedMatchday[]
  /** How often each outscored the other, in the page's own order. */
  wins: Pair<number>
  /** Matchdays they finished level on. */
  draws: number
  /** The mean absolute gap over those matchdays. */
  averageGap?: number
  /** The matchdays they played *against each other*, ascending. */
  meetings: Meeting[]
}

/* -------------------------------------------------------------------------- */
/* Karriere                                                                   */
/* -------------------------------------------------------------------------- */

/** One season of a career, reduced to what the card prints. */
export interface CareerSeason {
  id: string
  label: string
  appearances: number
  totalPoints: number
  average: number
}

/** A player's whole career, as far as Kickbase has it. */
export interface CareerSummary {
  /** Seasons he actually appeared in, newest first. */
  seasons: CareerSeason[]
  /** Points per appearance across all of them. */
  average?: number
  /** His best season by that average. */
  best?: CareerSeason
}

/* -------------------------------------------------------------------------- */
/* Marktwertverlauf                                                           */
/* -------------------------------------------------------------------------- */

/** One date on the two-series chart, with whatever each side had that day. */
export interface ComparePoint {
  date: string
  values: Pair<number | undefined>
}

/* -------------------------------------------------------------------------- */
/* Fazit                                                                      */
/* -------------------------------------------------------------------------- */

/** Everything the verdict is allowed to reason from. */
export interface VerdictInput {
  names: Pair<string>
  positions: Pair<PositionKey>
  seasons: Pair<SeasonSummary>
  values: Pair<ValueSummary>
  /** Kickbase's lineup-probability tier, where it has one. */
  probabilities: Pair<StartProbability | undefined>
  /** pointcast's chance he starts the coming matchday, `0…1`. */
  startChances: Pair<number | undefined>
}
