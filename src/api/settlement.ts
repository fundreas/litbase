import type { MarketListing, TransferActivity } from '@/api/models'

/**
 * **Who won a listing whose clock has run out** — read off the league's event
 * log, because the market payload never says.
 *
 * Kickbase settles a computer listing at the instant its countdown reaches
 * zero and then simply drops it from the next market response: nothing in that
 * payload names a buyer, a fee or even the fact that it sold. The one place
 * the deal is recorded is the activities feed, as a type-`15` entry with
 * `data.t === 1` — see
 * [docs/api/market.md](../../docs/api/market.md#when-a-listing-is-sold). So the
 * [market page](../pages/MarketPage.tsx) holds the expired listing on screen
 * for a few seconds and asks the feed who got him.
 *
 * Everything in here is a pure function of *the feed as it stands* plus *the
 * listing that expired* plus *the clock*, which is what makes it testable —
 * and it needs to be, because both ways of being wrong are invisible on
 * screen: a sale matched to the wrong listing reads as a perfectly plausible
 * row, and a sale missed reads as "nobody bought him".
 */

/**
 * How far **before** a listing's expiry a purchase may be dated and still be
 * that listing's.
 *
 * Settlement was measured landing within about 15 seconds *after* expiry
 * (*Da Costa*, 2026-09-04 — expiry `13:26:45Z`, feed entry `13:27:00Z`), but
 * the two clocks are not the same clock: `expiresAt` is derived from the
 * wire's `exs` against the *browser's* time at fetch, so a device running a
 * minute fast would place every sale "before" its own expiry. Half a minute of
 * slack costs nothing — the thing it has to be told apart from is a purchase
 * of the same player *days* ago.
 */
export const SETTLEMENT_LOOKBACK_MS = 30_000

/**
 * How long the feed is given to name a buyer before the silence is read as
 * **nobody bought him**.
 *
 * It is a timeout and not a signal, because there is no signal: an unsold
 * listing leaves no trace anywhere in the API — no feed entry, no change of
 * ownership, nothing on the market payload but the listing's absence. That was
 * measured rather than assumed; see
 * [docs/api/market.md](../../docs/api/market.md#a-listing-nobody-bought-leaves-no-trace).
 *
 * Three times the ~15 s settlement delay, so a slow feed reads as a slow feed
 * rather than as an empty market.
 */
export const SETTLEMENT_TIMEOUT_MS = 45_000

/** What became of a listing at zero. */
export type Settlement =
  /** The feed has not named a buyer **yet** — keep waiting, keep asking. */
  | { status: 'pending' }
  /** Somebody got him, for `price`. */
  | { status: 'bought'; buyerName: string; price: number }
  /** Nobody bid, or every bid was refused at settlement. */
  | { status: 'unsold' }

/** The half of a listing this module needs: which player, and when he settled. */
export interface SettlingListing {
  id: string
  /** Epoch ms. Only a computer listing has one, and only those settle. */
  expiresAt: number
}

/**
 * **The purchase that settled this listing**, or `undefined` if the feed does
 * not hold one.
 *
 * Two conditions, and the second is the one that matters: the same player may
 * perfectly well have been bought a week ago, and that entry sits in the same
 * feed. A purchase counts only if it is dated no earlier than
 * {@link SETTLEMENT_LOOKBACK_MS} before this listing's expiry — which is also
 * what keeps a player listed twice in one evening from inheriting the first
 * auction's buyer.
 *
 * Sales back to Kickbase (`direction: 'sold'`) are not settlements of a
 * listing and are skipped. The feed answers newest first, so the first match
 * is the latest one.
 */
export function purchaseOf(
  listing: SettlingListing,
  transfers: readonly TransferActivity[],
): TransferActivity | undefined {
  const earliest = listing.expiresAt - SETTLEMENT_LOOKBACK_MS

  return transfers.find((transfer) => {
    if (transfer.direction !== 'bought') return false
    if (transfer.playerId !== listing.id) return false
    const at = Date.parse(transfer.at)
    return !Number.isNaN(at) && at >= earliest
  })
}

/**
 * **Bought by X for Y, nobody, or not known yet** — the whole of the decision.
 *
 * The order is load-bearing. A purchase found is a purchase, however late it
 * arrived: the timeout is only ever reached by a listing the feed has stayed
 * silent about, never used to overrule an entry that did turn up.
 */
export function settlementOf(
  listing: SettlingListing,
  transfers: readonly TransferActivity[],
  now: number,
): Settlement {
  const purchase = purchaseOf(listing, transfers)
  if (purchase !== undefined) {
    return {
      status: 'bought',
      // `byr` on the wire, and a display name rather than an id — resolving it
      // to a face is the caller's job, as it is on the feed itself.
      buyerName: purchase.buyerName ?? purchase.managerName,
      price: purchase.price,
    }
  }

  if (now - listing.expiresAt >= SETTLEMENT_TIMEOUT_MS) {
    return { status: 'unsold' }
  }

  return { status: 'pending' }
}

/**
 * **A listing's identity across polls**: the player, and the auction he is in.
 *
 * Not the player id alone. A listing that has settled is held on screen for a
 * few seconds after it leaves the payload, and in that window Kickbase may
 * list the same player again — a *new* auction, with a new expiry, which must
 * show as a live row rather than inherit the departing one's reveal.
 */
export function listingKey(
  listing: Pick<MarketListing, 'id' | 'expiresAt'>,
): string {
  return `${listing.id}:${String(listing.expiresAt ?? 'offen')}`
}
