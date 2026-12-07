import { Gavel, TrendingDown, TrendingUp, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'

import { useWithdrawOffer } from '@/api/hooks/useMarketOffers'
import type { MarketListing } from '@/api/models'
import { OfferDialog } from '@/components/market/OfferDialog'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { KickbaseMark } from '@/components/ui/KickbaseMark'
import { nowMs } from '@/lib/clock'
import { cn } from '@/lib/cn'
import {
  COUNTDOWN_SECONDS_FROM,
  duration,
  moneyDelta,
  moneyDeltaExact,
  moneyExact,
  time,
} from '@/lib/format'
import type { OfferRules } from '@/lib/offerRules'
import { useHashModal } from '@/lib/useHashModal'
import { useTick } from '@/lib/useTick'

/** The countdown's resting cadence, and the one it takes in the last minutes. */
const TICK_MS = 10_000
const TICK_FAST_MS = 1_000
/**
 * When the slow tick stops being enough: thirty seconds before
 * {@link COUNTDOWN_SECONDS_FROM}, so the switch to a seconds-counter has
 * happened by the time the label starts showing seconds. The market page makes
 * the same allowance for the same reason.
 */
const FAST_FROM_SECONDS = COUNTDOWN_SECONDS_FROM + 30

/**
 * **What a buyer can do with somebody else's player**, at the head of the
 * Transfers tab while he is on the market.
 *
 * The buyer's counterpart to
 * [`PlayerOwnerActions`](./PlayerOwnerActions.tsx), and placed where it is for
 * the same reason: the tab is a record of the hands the player has passed
 * through, and this is where the reader can put their own name on the next
 * line of it. Until now the only way to bid was to find the player again on
 * the market page — on a page that has just finished arguing, over four tabs,
 * whether he is worth having.
 *
 * It shows **only while a listing stands** and never on the viewer's own
 * player: Kickbase has no verb for bidding on yourself, and the owner's panel
 * is already there.
 *
 * ## It costs no request
 *
 * Everything here comes out of the market payload the shell's
 * [offer notice](../layout/OfferNotice.tsx) already polls on every page of a
 * league — the asking price, the expiry, the seller, and the viewer's own bid
 * with the id needed to take it back. So the panel is as fresh as the market
 * page (thirty seconds) and adds nothing to the four requests the player page
 * makes.
 *
 * ## The bid itself is the market's dialog
 *
 * [`OfferDialog`](../market/OfferDialog.tsx), unchanged — the same field, the
 * same three rules checked against every keystroke, the same two doors out to
 * *Durchrechnen* and *Vergleichen*. A second implementation of the bid form
 * would be a second place for the 33 % ceiling to be got wrong. It opens on
 * `#offer:<playerId>`, exactly as the market page's does, so the back gesture
 * closes it and a refresh under it reopens it.
 *
 * **Withdrawing has its own button** here, where the dialog hides it as an ✗
 * on the field. This panel is not a dialog: taking a bid back is one of the
 * two things a reader who already has one came to do, and it should not need
 * the other one opened first.
 *
 * ## What is deliberately not shown
 *
 * **How many others have bid.** `ofc` counts the offers *this account may
 * see*, which on somebody else's listing is one's own or nothing at all — a
 * "1 Gebot" that means "yours" and a "0" that means "none that concern you"
 * would both read as news about the competition.
 */
export function PlayerBidActions({
  listing,
  leagueId,
  rules,
  marketValueChange,
}: {
  /** The standing listing, from the market payload. */
  listing: MarketListing
  leagueId: string
  /**
   * Budget, team value, the league's underpay setting — and every **other**
   * standing bid of the viewer's, which is what the 33 % ceiling is measured
   * against. This listing's own bid must not be in it: re-bidding replaces an
   * offer rather than adding a second one.
   */
  rules: OfferRules
  /** The player's move over the last 24 hours, for the dialog's facts. */
  marketValueChange: number | undefined
}) {
  const offer = useHashModal('offer')
  const withdraw = useWithdrawOffer(leagueId)
  const { expiresAt, ownOfferId } = listing
  const now = useTickFor(expiresAt)

  const secondsLeft =
    expiresAt === undefined ? undefined : Math.round((expiresAt - now) / 1000)
  /* From zero the auction is settled: the highest bid standing at that instant
     has won it, and nothing typed afterwards would reach the server. The panel
     stays on screen saying so until the next poll takes the listing away —
     a card that vanished mid-sentence would read as a bid that went through. */
  const isSettled = secondsLeft !== undefined && secondsLeft <= 0

  return (
    <>
      <Card>
        <CardHeader
          title="Auf dem Markt"
          action={
            <span
              className={cn(
                'nums text-xs',
                secondsLeft !== undefined &&
                  secondsLeft > 0 &&
                  secondsLeft < 3600
                  ? 'font-semibold text-accent'
                  : 'text-faint',
              )}
            >
              {secondsLeft === undefined
                ? 'offen bis Verkauf'
                : isSettled
                  ? 'abgelaufen'
                  : `noch ${duration(secondsLeft)} · ${time(
                      new Date(expiresAt ?? 0).toISOString(),
                    )}`}
            </span>
          }
        />

        <dl className="divide-y divide-line">
          <Fact
            label="Marktwert"
            value={moneyExact(listing.marketValue)}
            note={<MarketValueChange amount={marketValueChange} />}
          />
          <Fact
            label="Aufgerufen"
            value={moneyExact(listing.price)}
            /* The gap, not a second seven-digit figure to subtract from the
               first — the whole question a price is, on a page that has the
               market value one line above it. */
            note={
              listing.price === listing.marketValue ? undefined : (
                <span
                  className={cn(
                    'nums',
                    listing.price > listing.marketValue
                      ? 'text-negative'
                      : 'text-positive',
                  )}
                >
                  {moneyDeltaExact(listing.price - listing.marketValue)}
                </span>
              )
            }
          />
          <Fact
            label="Verkäufer"
            value={listing.seller?.name ?? 'Kickbase'}
            leading={
              listing.seller === undefined ? (
                <KickbaseMark size={20} />
              ) : (
                <Avatar
                  src={listing.seller.image}
                  name={listing.seller.name}
                  size={20}
                />
              )
            }
          />
          <Fact
            label="Dein Gebot"
            value={
              listing.ownOffer === undefined
                ? 'noch keins'
                : moneyExact(listing.ownOffer)
            }
            tone={listing.ownOffer === undefined ? 'muted' : 'accent'}
            note={
              listing.ownOffer === undefined ? undefined : (
                <span
                  className={cn(
                    'nums',
                    listing.ownOffer >= listing.marketValue
                      ? 'text-faint'
                      : 'text-warning',
                  )}
                >
                  {moneyDeltaExact(listing.ownOffer - listing.marketValue)} zum
                  Marktwert
                </span>
              )
            }
          />
        </dl>

        <div className="flex gap-2 p-3">
          <Button
            fullWidth
            disabled={isSettled}
            leadingIcon={<Gavel size={16} aria-hidden="true" />}
            onClick={() => {
              offer.open(listing.id)
            }}
          >
            {listing.ownOffer === undefined ? 'Bieten' : 'Gebot ändern'}
          </Button>

          {/* Only with a bid to take back, and only while there is still time
              to make another one: after zero the button would promise an undo
              the server no longer has. */}
          {ownOfferId !== undefined && (
            <Button
              variant="secondary"
              fullWidth
              disabled={isSettled}
              isLoading={withdraw.isPending}
              leadingIcon={<Undo2 size={16} aria-hidden="true" />}
              onClick={() => {
                withdraw.mutate({
                  playerId: listing.id,
                  offerId: ownOfferId,
                })
              }}
            >
              Zurückziehen
            </Button>
          )}
        </div>

        {withdraw.isError && (
          <p role="status" className="px-4 pb-3 text-xs text-negative">
            {withdraw.error.message}
          </p>
        )}
      </Card>

      {offer.id === listing.id && (
        <OfferDialog
          // Keyed by player for the reason the market page keys it: the amount
          // is seeded once, at mount, and the market refetches every thirty
          // seconds underneath a half-typed figure.
          key={listing.id}
          listing={listing}
          leagueId={leagueId}
          rules={rules}
          marketValueChange={marketValueChange}
          onClose={offer.close}
        />
      )}
    </>
  )
}

/**
 * The clock this panel reads, at the cadence the listing deserves.
 *
 * Ten seconds while the countdown is coarse, one second once it starts showing
 * them, and **stopped entirely** for a manager's listing, which has no expiry
 * at all — see [`useTick`](../../lib/useTick.ts).
 */
function useTickFor(expiresAt: number | undefined): number {
  const isClosing =
    expiresAt !== undefined && expiresAt - nowMs() < FAST_FROM_SECONDS * 1000
  return useTick(
    expiresAt === undefined ? null : isClosing ? TICK_FAST_MS : TICK_MS,
  )
}

/** One label-and-figure line of the card. */
function Fact({
  label,
  value,
  note,
  leading,
  tone = 'ink',
}: {
  label: string
  value: string
  /** The second, smaller line under the figure — a delta, a change, nothing. */
  note?: ReactNode
  /** A face or a mark before the figure, for the seller. */
  leading?: ReactNode
  tone?: 'ink' | 'accent' | 'muted'
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex flex-col items-end gap-0.5 text-right">
        <span className="flex items-center gap-1.5">
          {leading}
          <span
            className={cn(
              'nums text-sm font-semibold',
              tone === 'accent'
                ? 'text-accent'
                : tone === 'muted'
                  ? 'text-faint'
                  : 'text-ink',
            )}
          >
            {value}
          </span>
        </span>
        {note !== undefined && (
          <span className="text-[0.6875rem] text-faint">{note}</span>
        )}
      </dd>
    </div>
  )
}

/** The overnight move, under the market value it moved. */
function MarketValueChange({ amount }: { amount: number | undefined }) {
  if (amount === undefined || amount === 0) return null
  const Icon = amount < 0 ? TrendingDown : TrendingUp

  return (
    <span
      className={cn(
        'nums inline-flex items-center gap-0.5',
        amount > 0 ? 'text-positive' : 'text-negative',
      )}
    >
      <Icon size={11} aria-hidden="true" />
      {moneyDelta(amount)}
      <span className="sr-only"> in den letzten 24 Stunden</span>
    </span>
  )
}
