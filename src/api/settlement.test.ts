import { describe, expect, it } from 'vitest'

import type { TransferActivity } from '@/api/models'
import {
  listingKey,
  settlementOf,
  SETTLEMENT_LOOKBACK_MS,
  SETTLEMENT_TIMEOUT_MS,
} from '@/api/settlement'

/**
 * Unit tests for {@link settlementOf} — the piece of the market page's
 * settlement that has no React in it, and the one that can be wrong without
 * anything looking wrong: a sale matched to the wrong listing draws a
 * perfectly plausible winner, and a sale missed draws "zurück an Kickbase"
 * over a player somebody just paid twelve million for.
 *
 * The fixtures are feed entries as
 * [`toActivity`](./hooks/useActivities.ts) builds them, **newest first**,
 * which is the order the API answers in.
 */

/** The listing under test: *Da Costa*, settling at 13:26:45Z. */
const EXPIRES_AT = Date.parse('2026-09-04T13:26:45Z')
const LISTING = { id: '1540', expiresAt: EXPIRES_AT }

let nextId = 0

interface Entry {
  /** Offset from the listing's expiry, in ms. */
  offsetMs?: number
  /** Absolute time, where an offset would be unreadable. */
  at?: string
  player?: string
  buyer?: string
  price?: number
  direction?: 'bought' | 'sold'
}

function transfer(entry: Entry = {}): TransferActivity {
  nextId += 1
  const direction = entry.direction ?? 'bought'
  const manager = entry.buyer ?? 'Marvin'
  return {
    id: `a${String(nextId)}`,
    at:
      entry.at ??
      new Date(EXPIRES_AT + (entry.offsetMs ?? 15_000)).toISOString(),
    commentCount: 0,
    kind: 'transfer',
    direction,
    playerId: entry.player ?? LISTING.id,
    playerName: 'Da Costa',
    teamId: '18',
    managerName: manager,
    buyerName: direction === 'bought' ? manager : undefined,
    sellerName: direction === 'sold' ? manager : undefined,
    price: entry.price ?? 12_000_000,
  }
}

/** The clock a few seconds after expiry — inside the timeout. */
const SOON = EXPIRES_AT + 5_000

describe('settlementOf', () => {
  it('names the buyer and the fee once the sale reaches the feed', () => {
    const feed = [transfer({ buyer: 'Marvin', price: 12_000_000 })]

    expect(settlementOf(LISTING, feed, SOON)).toEqual({
      status: 'bought',
      buyerName: 'Marvin',
      price: 12_000_000,
    })
  })

  it('waits while the feed has nothing yet', () => {
    expect(settlementOf(LISTING, [], SOON)).toEqual({ status: 'pending' })
  })

  it('reads a feed that stays silent as nobody having bought him', () => {
    const tooLate = EXPIRES_AT + SETTLEMENT_TIMEOUT_MS

    expect(settlementOf(LISTING, [], tooLate - 1)).toEqual({
      status: 'pending',
    })
    expect(settlementOf(LISTING, [], tooLate)).toEqual({ status: 'unsold' })
  })

  it('ignores an older purchase of the same player', () => {
    // The same man, bought by somebody else two days ago and listed again
    // since. He is in the same feed and he is not this auction.
    const feed = [transfer({ at: '2026-09-02T08:15:00Z', buyer: 'Jörg' })]

    expect(settlementOf(LISTING, feed, SOON)).toEqual({ status: 'pending' })
    expect(
      settlementOf(LISTING, feed, EXPIRES_AT + SETTLEMENT_TIMEOUT_MS),
    ).toEqual({ status: 'unsold' })
  })

  it('accepts a sale dated slightly before expiry, and nothing older', () => {
    const justInside = [transfer({ offsetMs: -SETTLEMENT_LOOKBACK_MS })]
    const justOutside = [transfer({ offsetMs: -SETTLEMENT_LOOKBACK_MS - 1 })]

    expect(settlementOf(LISTING, justInside, SOON).status).toBe('bought')
    expect(settlementOf(LISTING, justOutside, SOON).status).toBe('pending')
  })

  it('ignores another player settling in the same second', () => {
    const feed = [transfer({ player: '9999', buyer: 'Jörg' })]

    expect(settlementOf(LISTING, feed, SOON)).toEqual({ status: 'pending' })
  })

  it('ignores a sale back to Kickbase', () => {
    const feed = [transfer({ direction: 'sold', buyer: 'Marvin' })]

    expect(settlementOf(LISTING, feed, SOON)).toEqual({ status: 'pending' })
  })

  it('still names a buyer who arrives after the timeout', () => {
    const feed = [transfer({ offsetMs: 60_000 })]

    expect(
      settlementOf(LISTING, feed, EXPIRES_AT + SETTLEMENT_TIMEOUT_MS + 20_000)
        .status,
    ).toBe('bought')
  })

  it('takes the newest of two purchases of one player', () => {
    // Feed order is newest first, so the relisting's sale leads.
    const feed = [
      transfer({ offsetMs: 15_000, buyer: 'Marvin', price: 12_000_000 }),
      transfer({ offsetMs: -20_000, buyer: 'Jörg', price: 9_000_000 }),
    ]

    expect(settlementOf(LISTING, feed, SOON)).toMatchObject({
      buyerName: 'Marvin',
    })
  })

  it('tolerates an unparseable timestamp rather than matching on it', () => {
    const feed = [transfer({ at: 'irgendwann' })]

    expect(settlementOf(LISTING, feed, SOON)).toEqual({ status: 'pending' })
  })
})

describe('listingKey', () => {
  it('tells two auctions of the same player apart', () => {
    expect(listingKey({ id: '1540', expiresAt: EXPIRES_AT })).not.toBe(
      listingKey({ id: '1540', expiresAt: EXPIRES_AT + 86_400_000 }),
    )
  })

  it('keys a manager listing, which has no expiry at all', () => {
    expect(listingKey({ id: '1540', expiresAt: undefined })).toBe('1540:offen')
  })
})
