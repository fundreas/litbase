import { describe, expect, it } from 'vitest'

import { transferDetail } from '@/api/models'
import type { ActivityDetailResponse } from '@/api/types'

/**
 * Unit tests for {@link transferDetail} — the mapping of the single-entry
 * read of a transfer, whose job is to hand on the two figures the feed list
 * leaves out: `data.do`, the bid the viewer lost with, and `data.mv`, the
 * market value in force when the deal went through.
 *
 * The thing worth guarding is the *absence* case. The purchase row and sheet
 * render no line at all when a figure is missing, and the one behaviour they
 * must never have is claiming a bid or a premium where the API gave none — so
 * every shape that is not a real, positive number has to drop out rather than
 * become `0`, `NaN` or a crash.
 *
 * The fixtures are the live payloads of 2026-12-03, league `4127831`: the
 * Ndiaye purchase the viewer was outbid on, and a purchase of their own.
 */

/** A purchase as the detail endpoint answers it. */
function detail(data: Record<string, unknown>): ActivityDetailResponse {
  return { dt: '2026-12-03T01:42:48Z', t: 15, data }
}

const WON_BY_ANOTHER = {
  pi: '12314',
  fn: 'Bara Sapoko',
  ln: 'Ndiaye',
  tid: '2',
  mv: 2_672_779,
  trp: 3_752_680,
  isop: true,
  byr: { i: '3276626', n: 'GOATstaller' },
}

describe('transferDetail', () => {
  it('reads the beaten bid off a purchase another manager won', () => {
    expect(
      transferDetail(detail({ ...WON_BY_ANOTHER, do: 3_532_779 })),
    ).toEqual({ outbidOffer: 3_532_779, marketValue: 2_672_779 })
  })

  it('has no bid for a purchase the payload says nothing about', () => {
    // The 93 of 111 purchases that carried no `do` at all — the viewer either
    // did not bid or won. Both read the same from here, and must.
    expect(transferDetail(detail(WON_BY_ANOTHER))).toEqual({
      marketValue: 2_672_779,
    })
  })

  it('reads the market value the purchase row holds its fee against', () => {
    // 3,75 Mio. paid against 2,67 Mio. standing: the row's +1,08 Mio.
    // Aufpreis, and the one figure that turns a fee into a judgement.
    const { marketValue } = transferDetail(detail(WON_BY_ANOTHER))
    expect(marketValue).toBe(2_672_779)
  })

  it.each([
    ['null', null],
    ['zero', 0],
    ['negative', -1],
    ['a string', '3532779'],
    ['not a number', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
  ])('does not invent a bid from %s', (_label, value) => {
    expect(transferDetail(detail({ ...WON_BY_ANOTHER, do: value }))).toEqual({
      marketValue: 2_672_779,
    })
  })

  it.each([
    ['null', null],
    ['zero', 0],
    ['negative', -1],
    ['a string', '2672779'],
    ['not a number', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
  ])('does not invent a market value from %s', (_label, value) => {
    // A premium measured against nonsense is worse than no premium: the row
    // would state a number nobody can check.
    expect(
      transferDetail(detail({ ...WON_BY_ANOTHER, mv: value })).marketValue,
    ).toBeUndefined()
  })

  it('survives an entry with no data and no response at all', () => {
    expect(transferDetail({ dt: '2026-12-03T01:42:48Z', t: 15 })).toEqual({})
    expect(transferDetail(undefined)).toEqual({})
  })

  it('ignores a `do` on an entry that is not a transfer', () => {
    // Nothing but a `15` has ever carried one; if some other type grows a
    // field of the same name it is not a bid of the viewer's.
    expect(
      transferDetail({
        dt: '2026-12-03T01:42:48Z',
        t: 3,
        data: { do: 3_532_779, mv: 2_672_779 },
      }),
    ).toEqual({})
  })
})
