import { moneyExact } from '@/lib/format'

/**
 * What Kickbase will and will not accept as a bid.
 *
 * Three rules, all of them probed against the live API on 2026-09-05 and all
 * of them exact to the euro — see
 * [docs/pages/market.md](../../docs/pages/market.md#what-kickbase-refuses).
 * They are worth checking here rather than letting the server say no, because
 * two of the three depend on numbers the page already has on screen (the
 * market value, the budget) and the third depends on the *sum* of every bid
 * standing elsewhere, which nobody can hold in their head.
 *
 * The server remains the authority: every rule below is also mapped in
 * [`errors.ts`](../api/errors.ts), so a bid that slips through — a market
 * value recalculated between the render and the tap — still fails legibly.
 */

/**
 * The share of the market value a bid may not fall below, **in a league that
 * allows underpaying at all**.
 *
 * The floor is `floor(marketValue × 0.9)`, and the rounding is not academic:
 * on a player worth 1 973 756 the API took 1 776 380 and refused 1 776 379.
 */
export const UNDERPAY_FLOOR = 0.9

/**
 * How far past the budget the sum of one's standing bids may reach: **33 % of
 * the basis**, floored — see {@link debtAllowance} for what the basis is.
 *
 * Kickbase lets a manager borrow — a bid above the budget is fine, and the
 * budget goes negative when it wins. This is where the borrowing stops.
 */
export const DEBT_CEILING = 0.33

/** Everything a verdict needs beyond the amount and the listing itself. */
export interface OfferRules {
  /**
   * Whether the league allows bids below the market value — `upe` on the
   * league overview.
   *
   * `undefined` while the overview is still loading, and then **no** underpay
   * rule is enforced client-side: refusing a bid on a guess is worse than
   * letting the server refuse it a moment later.
   */
  allowsUnderpay: boolean | undefined
  /** The manager's budget, in €. */
  budget: number
  /**
   * Team value, in € — the base of the 33 % ceiling, less a negative budget.
   * `undefined` skips it.
   */
  teamValue: number | undefined
  /**
   * The manager's standing bids on **other** listings, summed.
   *
   * Every one of them counts against the ceiling at once. A bid on the listing
   * being edited must *not* be in here: re-bidding on the same player replaces
   * the previous offer rather than adding to it (probed — a bid at the exact
   * ceiling was accepted while the same player already held one).
   */
  committedElsewhere: number
}

/** The smallest amount this listing will take, or `undefined` if unknown. */
export function minimumOffer(
  marketValue: number,
  allowsUnderpay: boolean | undefined,
): number | undefined {
  if (allowsUnderpay === undefined) return undefined
  return allowsUnderpay ? Math.floor(marketValue * UNDERPAY_FLOOR) : marketValue
}

/**
 * **How far below zero the budget may go**: `floor(basis × 0.33)`, as a
 * positive figure.
 *
 * **The basis is team value less any debt already run up.** A budget in the
 * black leaves it at team value; a budget in the red comes off it first:
 *
 * | Team value | Budget | Basis | Allowance |
 * | ---------- | ------ | ----- | --------- |
 * | 100 Mio.   | +10    | 100   | 33,0 Mio. |
 * | 80 Mio.    | −20    | 60    | 19,8 Mio. |
 *
 * The 33 % ceiling seen from the other side. {@link maximumOffer} answers "how
 * much may this bid be", which is the number a field needs; this answers "how
 * deep may I go", which is the number a *manager* plans with — and the two
 * differ by the budget and by every bid already standing.
 *
 * Kickbase lends against team value and charges interest on the overdraft, so
 * this is a real allowance rather than a technicality. It moves nightly, with
 * team value: an overdraft that was legal on Friday can be past the floor on
 * Saturday without anyone bidding again.
 *
 * `undefined` when team value is unknown — the market response is what carries
 * it — and then nothing about borrowing is claimed.
 */
export function debtAllowance(
  teamValue: number | undefined,
  budget: number,
): number | undefined {
  if (teamValue === undefined) return undefined
  const basis = teamValue + Math.min(budget, 0)
  return Math.max(0, Math.floor(basis * DEBT_CEILING))
}

/** The largest amount the ceiling leaves, or `undefined` if unknown. */
export function maximumOffer(rules: OfferRules): number | undefined {
  const allowance = debtAllowance(rules.teamValue, rules.budget)
  if (allowance === undefined) return undefined
  return rules.budget + allowance - rules.committedElsewhere
}

export interface OfferVerdict {
  /** Whether *Bieten* may be pressed. */
  isAllowed: boolean
  /** Why not, in German — set only when {@link isAllowed} is false. */
  problem?: string
  /**
   * A bid that is **allowed but borrows**: it takes the budget below zero once
   * every standing bid is counted. Kickbase permits this, so it is said rather
   * than prevented.
   */
  note?: string
}

/**
 * Judge one bid.
 *
 * The figures in the messages are exact rather than compact: `1,8 Mio. €` as a
 * *minimum* rounds the wrong way as often as not, and a bound the reader
 * cannot type back verbatim is not a bound.
 */
export function checkOffer(
  amount: number,
  marketValue: number,
  rules: OfferRules,
): OfferVerdict {
  // Nothing typed yet, or nonsense. No message: an empty field is not an
  // error, it is an unfinished sentence.
  if (!Number.isFinite(amount) || amount <= 0) return { isAllowed: false }

  const minimum = minimumOffer(marketValue, rules.allowsUnderpay)
  if (minimum !== undefined && amount < minimum) {
    return {
      isAllowed: false,
      problem:
        rules.allowsUnderpay === true
          ? `Mindestens 90 % des Marktwerts — ${moneyExact(minimum)}.`
          : `Unter dem Marktwert bieten ist in dieser Liga nicht erlaubt — mindestens ${moneyExact(minimum)}.`,
    }
  }

  const maximum = maximumOffer(rules)
  if (maximum !== undefined && amount > maximum) {
    return {
      isAllowed: false,
      problem:
        rules.committedElsewhere > 0
          ? `Zusammen mit deinen anderen Geboten mehr als 33 % deines Teamwerts im Minus — höchstens ${moneyExact(maximum)}.`
          : `Mehr als 33 % deines Teamwerts im Minus — höchstens ${moneyExact(maximum)}.`,
    }
  }

  const remaining = rules.budget - rules.committedElsewhere - amount
  return {
    isAllowed: true,
    note:
      remaining < 0
        ? `Budget nach allen Geboten ${moneyExact(remaining)}.`
        : undefined,
  }
}

/* -------------------------------------------------------------------------- */
/* Asking a price, which is a different question                              */
/* -------------------------------------------------------------------------- */

/**
 * The most Kickbase will take as an **asking price**: `2^31 − 1`.
 *
 * Not a rule about football — it is the wire's own integer. A price past it,
 * or a negative one, answers 500 `InvalidMarketValue` (`err: 5020`); every
 * value from `0` up to this was accepted. Probed 2026-09-08.
 */
export const ASKING_PRICE_MAX = 2_147_483_647

/**
 * Judge an asking price.
 *
 * **None of the three bid rules apply.** They govern what may be *offered* —
 * the 90 % floor protects a seller from being lowballed, the 33 % ceiling
 * stops a buyer borrowing too far — and neither has anything to say about the
 * number a seller writes on his own player. Probed rather than assumed: a
 * player worth 500 000 was listed at 1 €, at 250 000 and at two billion, all
 * accepted.
 *
 * So the only hard bound is the wire's, and the only other thing worth saying
 * is that a price under the market value is one Kickbase would have paid
 * outright — a note, not a refusal, because underselling on purpose to a
 * particular manager is a real move in a league that trades.
 */
export function checkAskingPrice(
  amount: number,
  marketValue: number,
): OfferVerdict {
  // An empty field is not an error, it is an unfinished sentence.
  if (!Number.isFinite(amount) || amount <= 0) return { isAllowed: false }

  if (amount > ASKING_PRICE_MAX) {
    return {
      isAllowed: false,
      problem: `Kickbase nimmt höchstens ${moneyExact(ASKING_PRICE_MAX)}.`,
    }
  }

  return {
    isAllowed: true,
    note:
      amount < marketValue
        ? `Unter dem Marktwert — Kickbase zahlt dir dafür ${moneyExact(marketValue)}.`
        : undefined,
  }
}
