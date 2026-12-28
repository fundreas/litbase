import { describe, expect, it } from 'vitest'

import type { ManagerTransferEntry } from '@/api/types'
import { tradingSummary } from '@/lib/managerTrading'

function deal(
  pi: string,
  tty: 1 | 2,
  trp: number,
  dt: string,
): ManagerTransferEntry {
  return { pi, pn: `Spieler ${pi}`, tty, trp, dt }
}

describe('tradingSummary', () => {
  it('is all noughts for an empty log', () => {
    expect(tradingSummary([])).toEqual({
      transfers: 0,
      purchases: 0,
      sales: 0,
      realizedProfit: 0,
      closedDeals: 0,
    })
  })

  it('sets a sale against the purchase before it, whatever order the log is in', () => {
    // Newest first, as the endpoint answers.
    const summary = tradingSummary([
      deal('a', 2, 5_000_000, '2026-10-01T10:00:00Z'),
      deal('a', 1, 3_000_000, '2026-09-01T10:00:00Z'),
    ])

    expect(summary.transfers).toBe(2)
    expect(summary.realizedProfit).toBe(2_000_000)
    expect(summary.closedDeals).toBe(1)
  })

  it('counts a starting-squad sale without valuing it', () => {
    const summary = tradingSummary([
      deal('a', 2, 4_000_000, '2026-09-01T10:00:00Z'),
    ])

    expect(summary.sales).toBe(1)
    expect(summary.closedDeals).toBe(0)
    expect(summary.realizedProfit).toBe(0)
  })

  it('treats a player bought twice as two deals', () => {
    const summary = tradingSummary([
      deal('a', 1, 1_000_000, '2026-09-01T10:00:00Z'),
      deal('a', 2, 1_500_000, '2026-09-08T10:00:00Z'),
      deal('a', 1, 2_000_000, '2026-09-15T10:00:00Z'),
      deal('a', 2, 1_200_000, '2026-09-22T10:00:00Z'),
    ])

    expect(summary.closedDeals).toBe(2)
    expect(summary.realizedProfit).toBe(500_000 - 800_000)
  })

  it('leaves a purchase still held out of the profit', () => {
    const summary = tradingSummary([
      deal('a', 1, 1_000_000, '2026-09-01T10:00:00Z'),
    ])

    expect(summary.purchases).toBe(1)
    expect(summary.realizedProfit).toBe(0)
  })
})
