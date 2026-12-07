import { describe, expect, it } from 'vitest'

import type { MarketListing, PositionKey, ScoutedPlayer } from '@/api/models'
import { toScoutedPlayers } from '@/api/models'
import type { ScoutedPlayersResponse } from '@/api/types'

import {
  activeCutCount,
  cutSummary,
  filterScouted,
  newlyOnMarket,
  NO_CUTS,
  onMarketIds,
  ownerLine,
  scoutedRows,
  sortScouted,
  type ScoutCuts,
} from './scoutedList'

/**
 * Unit tests for the scout list's arithmetic — the join against the market,
 * the two orderings, the cut and the badge.
 *
 * The fixtures are the **real payload**, abbreviated: the scout endpoint was
 * probed against a live league on 2026-12-07 (list captured and restored
 * afterwards), and the entries below are the shapes it answered with — a
 * Kickbase listing, a manager's listing, a player simply owned, and a free
 * agent nobody has listed.
 */

/** One wire entry, with the fields a test cares about. */
function wire(
  pi: string,
  over: Partial<
    ScoutedPlayersResponse['it'] extends (infer E)[] | undefined ? E : never
  > = {},
): NonNullable<ScoutedPlayersResponse['it']>[number] {
  return { pi, n: `P${pi}`, tid: '10', st: 0, pos: 2, mv: 1_000_000, ...over }
}

function player(id: string, over: Partial<ScoutedPlayer> = {}): ScoutedPlayer {
  return {
    id,
    lastName: `P${id}`,
    teamId: '10',
    position: 'def' as PositionKey,
    marketValue: 1_000_000,
    status: 0,
    isOnMarket: false,
    ...over,
  }
}

function listing(id: string, over: Partial<MarketListing> = {}): MarketListing {
  return {
    id,
    lastName: `P${id}`,
    teamId: '10',
    position: 'def',
    marketValue: 1_000_000,
    marketValueTrend: 'flat',
    price: 1_000_000,
    status: 0,
    offerCount: 0,
    offers: [],
    ...over,
  }
}

describe('toScoutedPlayers', () => {
  it('reads the order the API answered, newest mark first', () => {
    // 54 was marked *after* 1996: the list is not an id sort, and the app's
    // "zuletzt hinzugefügt" rests entirely on that.
    const response: ScoutedPlayersResponse = {
      it: [wire('54'), wire('1996')],
    }
    expect(toScoutedPlayers(response).map((p) => p.id)).toEqual(['54', '1996'])
  })

  it('reads the house as nobody, and a manager as himself', () => {
    const owners = toScoutedPlayers({
      it: [wire('1', { onm: 'Kickbase' }), wire('2', { onm: 'Marvin' })],
    }).map((one) => one.ownerName)
    expect(owners).toEqual([undefined, 'Marvin'])
  })

  it('reads iotm as listed, for the house and a manager alike', () => {
    // `iotm` says *listed*, not *unowned* — a manager's own listing carries
    // his name and the flag together.
    const listed = toScoutedPlayers({
      it: [
        wire('1', { onm: 'Kickbase', iotm: true }),
        wire('2', { onm: 'Marvin', iotm: true }),
        wire('3', { onm: 'Marvin', iotm: false }),
      ],
    }).map((one) => one.isOnMarket)
    expect(listed).toEqual([true, true, false])
  })

  it('survives a response with nothing in it', () => {
    expect(toScoutedPlayers({ it: [] })).toEqual([])
    expect(toScoutedPlayers(undefined)).toEqual([])
  })
})

describe('scoutedRows', () => {
  it('joins the listing that names the same player', () => {
    const prices = scoutedRows(
      [player('1', { isOnMarket: true }), player('2')],
      [listing('1', { price: 7_000_000 }), listing('9')],
    ).map((row) => row.listing?.price)
    expect(prices).toEqual([7_000_000, undefined])
  })

  it('leaves a listed player unjoined when the market has not caught up', () => {
    // The two payloads are fetched separately; a listing can appear between
    // them. The row still says he is listed — it just has no terms yet.
    const rows = scoutedRows([player('1', { isOnMarket: true })], [])
    expect(rows.map((row) => row.player.isOnMarket)).toEqual([true])
    expect(rows.map((row) => row.listing)).toEqual([undefined])
  })

  it('keeps the list in the order it was given', () => {
    const rows = scoutedRows([player('9'), player('1')], undefined)
    expect(rows.map((row) => row.player.id)).toEqual(['9', '1'])
  })
})

describe('sortScouted', () => {
  const rows = scoutedRows(
    [
      player('a', { position: 'fwd', marketValue: 5 }),
      player('b', { position: 'gk', marketValue: 20 }),
      player('c', { position: 'mid', marketValue: 20 }),
    ],
    undefined,
  )

  it('orders by last name, with German collation', () => {
    const umlauts = scoutedRows(
      [
        player('1', { lastName: 'Zirkzee' }),
        player('2', { lastName: 'Özcan' }),
      ],
      undefined,
    )
    // Code-point order would file Ö after Z; `localeCompare('de')` does not.
    expect(sortScouted(umlauts, 'name').map((r) => r.player.lastName)).toEqual([
      'Özcan',
      'Zirkzee',
    ])
  })

  it('leaves the API order alone for "added"', () => {
    expect(sortScouted(rows, 'added').map((r) => r.player.id)).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('orders by position the way a lineup is read', () => {
    expect(sortScouted(rows, 'position').map((r) => r.player.id)).toEqual([
      'b',
      'c',
      'a',
    ])
  })

  it('orders by market value, most valuable first', () => {
    expect(sortScouted(rows, 'value').map((r) => r.player.id)).toEqual([
      'b',
      'c',
      'a',
    ])
  })

  it('breaks ties on the list order, so equal values keep their recency', () => {
    // `b` and `c` are both worth 20 and `b` was marked first — it stays first,
    // rather than the order changing between renders.
    const reversed = sortScouted([...rows].reverse(), 'value')
    expect(reversed.map((r) => r.player.id)).toEqual(['c', 'b', 'a'])
  })

  it('does not mutate what it is given', () => {
    const before = rows.map((r) => r.player.id)
    sortScouted(rows, 'value')
    expect(rows.map((r) => r.player.id)).toEqual(before)
  })
})

describe('filterScouted', () => {
  /* The four corners: listed or not, owned or not. */
  const rows = scoutedRows(
    [
      player('listed-free', { isOnMarket: true }),
      player('listed-owned', { isOnMarket: true, ownerName: 'Marvin' }),
      player('quiet-free'),
      player('quiet-owned', { ownerName: 'Marvin' }),
    ],
    undefined,
  )

  const ids = (cuts: ScoutCuts) =>
    filterScouted(rows, cuts).map((row) => row.player.id)

  it('keeps everyone when nothing is cut', () => {
    expect(ids(NO_CUTS)).toHaveLength(4)
  })

  it('cuts to what is for sale, and to what is not', () => {
    expect(ids({ ...NO_CUTS, market: 'market' })).toEqual([
      'listed-free',
      'listed-owned',
    ])
    expect(ids({ ...NO_CUTS, market: 'off' })).toEqual([
      'quiet-free',
      'quiet-owned',
    ])
  })

  it('cuts to free agents, and to players a manager holds', () => {
    expect(ids({ ...NO_CUTS, ownership: 'free' })).toEqual([
      'listed-free',
      'quiet-free',
    ])
    expect(ids({ ...NO_CUTS, ownership: 'owned' })).toEqual([
      'listed-owned',
      'quiet-owned',
    ])
  })

  it('intersects the two, which is the point of having both', () => {
    // "free agents Kickbase has listed" is one tap in each group, not a
    // fifth option in a single list.
    expect(ids({ market: 'market', ownership: 'free' })).toEqual([
      'listed-free',
    ])
    expect(ids({ market: 'off', ownership: 'owned' })).toEqual(['quiet-owned'])
  })

  it('counts only the cuts that narrow anything', () => {
    expect(activeCutCount(NO_CUTS)).toBe(0)
    expect(activeCutCount({ ...NO_CUTS, ownership: 'free' })).toBe(1)
    expect(activeCutCount({ market: 'off', ownership: 'owned' })).toBe(2)
  })

  it('summarises what is cut, and says nothing when nothing is', () => {
    expect(cutSummary(NO_CUTS)).toBeUndefined()
    expect(cutSummary({ market: 'market', ownership: 'free' })).toBe(
      'Auf dem Markt · Ohne Besitzer',
    )
  })
})

describe('newlyOnMarket', () => {
  const rows = scoutedRows(
    [
      player('fresh', { isOnMarket: true }),
      player('known', { isOnMarket: true }),
      player('quiet'),
    ],
    undefined,
  )

  it('counts only what was not listed at the last visit', () => {
    expect(newlyOnMarket(rows, new Set(['known']))).toEqual(['fresh'])
  })

  it('counts nothing at all when nothing is remembered yet', () => {
    // A first visit must not be greeted with a badge counting the whole list:
    // it would be true, useless, and unclearable by looking.
    expect(newlyOnMarket(rows, undefined)).toEqual([])
  })

  it('counts everything listed when the last visit saw none of it', () => {
    expect(newlyOnMarket(rows, new Set())).toEqual(['fresh', 'known'])
  })

  it('remembers exactly what is listed now', () => {
    expect(onMarketIds(rows)).toEqual(['fresh', 'known'])
  })
})

describe('ownerLine', () => {
  it('tells the three states apart', () => {
    expect(ownerLine(player('1'))).toBe('Niemandem gehörend')
    expect(ownerLine(player('1', { isOnMarket: true }))).toBe(
      'Von Kickbase angeboten',
    )
    expect(ownerLine(player('1', { ownerName: 'Marvin' }))).toBe(
      'Gehört Marvin',
    )
    expect(
      ownerLine(player('1', { ownerName: 'Marvin', isOnMarket: true })),
    ).toBe('Marvin bietet ihn an')
  })
})
