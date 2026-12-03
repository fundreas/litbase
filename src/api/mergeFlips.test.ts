import { describe, expect, it } from 'vitest'

import {
  mergeFlips,
  type ActivityFlip,
  type LeagueActivity,
} from '@/api/models'

/**
 * Unit tests for {@link mergeFlips} — the one piece of the flip feature with
 * no React in it, and the piece that can be wrong in ways nobody sees: a
 * mis-paired double flip reads as a plausible row with the wrong margin.
 *
 * The fixtures are feed entries as
 * [`toActivity`](./hooks/useActivities.ts) builds them, **newest first**,
 * which is the order the API answers and the only order this function is ever
 * handed.
 */

const DAY = '2026-11-20'

/** `2026-11-20T09:00:00Z` from `'09:00'` — the fixtures only ever vary time. */
function at(time: string, day = DAY): string {
  return `${day}T${time}:00Z`
}

let nextId = 0

interface Half {
  at: string
  manager?: string
  player?: string
  price?: number
  commentCount?: number
  /** The other manager on the deal. Left out, the counterparty is Kickbase. */
  other?: string
}

function buy(options: Half): LeagueActivity {
  nextId += 1
  const manager = options.manager ?? 'Andreas'
  return {
    id: `a${String(nextId)}`,
    at: options.at,
    commentCount: options.commentCount ?? 0,
    kind: 'transfer',
    direction: 'bought',
    playerId: options.player ?? 'p1',
    playerName: 'Adeline',
    teamId: 't1',
    managerName: manager,
    buyerName: manager,
    sellerName: options.other,
    price: options.price ?? 1_000_000,
  }
}

function sell(options: Half): LeagueActivity {
  nextId += 1
  const manager = options.manager ?? 'Andreas'
  return {
    id: `a${String(nextId)}`,
    at: options.at,
    commentCount: options.commentCount ?? 0,
    kind: 'transfer',
    direction: 'sold',
    playerId: options.player ?? 'p1',
    playerName: 'Adeline',
    teamId: 't1',
    managerName: manager,
    buyerName: options.other,
    sellerName: manager,
    price: options.price ?? 1_200_000,
  }
}

/** The feed's own order: newest first. */
function feed(...activities: LeagueActivity[]): LeagueActivity[] {
  return [...activities].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

function flips(rows: ReturnType<typeof mergeFlips>): ActivityFlip[] {
  return rows.filter((row): row is ActivityFlip => row.kind === 'flip')
}

describe('mergeFlips', () => {
  it('collapses a buy and a sell-back into one row at the sale', () => {
    const bought = buy({ at: at('09:00'), price: 1_000_000 })
    const sold = sell({ at: at('15:00'), price: 1_400_000 })

    const rows = mergeFlips(feed(bought, sold))

    expect(rows).toHaveLength(1)
    const [flip] = flips(rows)
    expect(flip).toMatchObject({
      kind: 'flip',
      id: sold.id,
      at: sold.at,
      managerName: 'Andreas',
      playerId: 'p1',
      buyPrice: 1_000_000,
      sellPrice: 1_400_000,
      margin: 400_000,
      heldMs: 6 * 60 * 60 * 1000,
    })
    // The purchase is gone from the list but kept on the row — the sheet and
    // the thread read it back.
    expect(flip?.buy.id).toBe(bought.id)
    expect(rows.some((row) => row.id === bought.id)).toBe(false)
  })

  it('reports a loss as a negative margin', () => {
    const rows = mergeFlips(
      feed(
        buy({ at: at('09:00'), price: 2_000_000 }),
        sell({ at: at('11:00'), price: 1_750_000 }),
      ),
    )

    expect(flips(rows)[0]?.margin).toBe(-250_000)
  })

  it('leaves a sale more than 24 hours after the purchase alone', () => {
    const rows = mergeFlips(
      feed(
        buy({ at: at('09:00', '2026-11-20') }),
        sell({ at: at('10:00', '2026-11-21') }),
      ),
    )

    expect(flips(rows)).toHaveLength(0)
    expect(rows).toHaveLength(2)
  })

  it('pairs a sale exactly 24 hours later, and not a minute more', () => {
    const onTheHour = mergeFlips(
      feed(
        buy({ at: at('09:00', '2026-11-20') }),
        sell({ at: at('09:00', '2026-11-21') }),
      ),
    )
    expect(flips(onTheHour)).toHaveLength(1)

    const aMinuteLate = mergeFlips(
      feed(
        buy({ at: at('09:00', '2026-11-20') }),
        sell({ at: at('09:01', '2026-11-21') }),
      ),
    )
    expect(flips(aMinuteLate)).toHaveLength(0)
  })

  it('leaves a pair alone when another manager is on either side', () => {
    // Bought off another manager, sold back to Kickbase.
    const fromManager = mergeFlips(
      feed(
        buy({ at: at('09:00'), other: 'Yannik' }),
        sell({ at: at('12:00') }),
      ),
    )
    expect(flips(fromManager)).toHaveLength(0)

    // Bought off the market, sold on to another manager.
    const toManager = mergeFlips(
      feed(
        buy({ at: at('09:00') }),
        sell({ at: at('12:00'), other: 'Yannik' }),
      ),
    )
    expect(flips(toManager)).toHaveLength(0)

    // And two different managers never pair at all.
    const twoManagers = mergeFlips(
      feed(
        buy({ at: at('09:00'), manager: 'Andreas' }),
        sell({ at: at('12:00'), manager: 'Yannik' }),
      ),
    )
    expect(flips(twoManagers)).toHaveLength(0)
  })

  it('gives two flips, not one, for a player flipped twice in a day', () => {
    const firstBuy = buy({ at: at('08:00'), price: 1_000_000 })
    const firstSell = sell({ at: at('10:00'), price: 1_100_000 })
    const secondBuy = buy({ at: at('14:00'), price: 1_050_000 })
    const secondSell = sell({ at: at('18:00'), price: 1_500_000 })

    const rows = mergeFlips(feed(firstBuy, firstSell, secondBuy, secondSell))

    expect(rows).toHaveLength(2)
    // Newest first, as the feed is.
    expect(flips(rows).map((flip) => [flip.buy.id, flip.id])).toEqual([
      [secondBuy.id, secondSell.id],
      [firstBuy.id, firstSell.id],
    ])
    expect(flips(rows).map((flip) => flip.margin)).toEqual([450_000, 100_000])
  })

  it('pairs each sale with the nearest free purchase before it', () => {
    // Both purchases land before both sales, so the nearest-free rule has to
    // choose: the earlier sale takes the later purchase, and the later sale is
    // left the one that remains.
    const early = buy({ at: at('08:00'), price: 1_000_000 })
    const late = buy({ at: at('09:00'), price: 1_200_000 })
    const firstSell = sell({ at: at('10:00'), price: 1_300_000 })
    const secondSell = sell({ at: at('11:00'), price: 1_400_000 })

    const rows = mergeFlips(feed(early, late, firstSell, secondSell))

    expect(rows).toHaveLength(2)
    expect(
      Object.fromEntries(flips(rows).map((flip) => [flip.id, flip.buy.id])),
    ).toEqual({ [firstSell.id]: late.id, [secondSell.id]: early.id })
  })

  it('shows a sale as a plain sale until its purchase is paged in', () => {
    const bought = buy({ at: at('09:00'), commentCount: 2 })
    const sold = sell({ at: at('15:00'), commentCount: 1 })

    // Page one: the sale is the newest thing there is, its purchase is still
    // on a page nobody has asked for.
    const firstPage = mergeFlips(feed(sold))
    expect(flips(firstPage)).toHaveLength(0)
    expect(firstPage[0]?.kind).toBe('transfer')

    // Page two arrives and the whole list is re-paired.
    const bothPages = mergeFlips(feed(sold, bought))
    expect(bothPages).toHaveLength(1)
    // The purchase's own comments come with it onto the merged row.
    expect(flips(bothPages)[0]?.commentCount).toBe(3)
  })

  it('leaves everything that is not a transfer where it was', () => {
    const matchday: LeagueActivity = {
      id: 'm1',
      at: at('12:00'),
      commentCount: 0,
      kind: 'matchday',
      day: 11,
      label: 'Spieltag 11',
    }
    const rows = mergeFlips(
      feed(buy({ at: at('09:00') }), matchday, sell({ at: at('15:00') })),
    )

    expect(rows.map((row) => row.kind)).toEqual(['flip', 'matchday'])
  })
})
