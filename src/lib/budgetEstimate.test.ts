import { describe, expect, it } from 'vitest'

import {
  estimateBudget,
  loginBonus,
  type BudgetEstimateInput,
  type BudgetTransfer,
} from '@/lib/budgetEstimate'

const SINCE = '2026-12-18T20:00:16Z'

function deal(
  playerId: string,
  isPurchase: boolean,
  fee: number,
  at: string,
  isBetweenManagers = false,
): BudgetTransfer {
  return { playerId, isPurchase, fee, at, isBetweenManagers }
}

function input(overrides: Partial<BudgetEstimateInput>): BudgetEstimateInput {
  return {
    startingBudget: 30_000_000,
    since: SINCE,
    now: Date.parse(SINCE),
    transfers: [],
    seasonTransfers: 100,
    matchdays: [],
    ...overrides,
  }
}

describe('loginBonus', () => {
  it('climbs by 10.000 € a day and stops at 100.000 €', () => {
    expect(loginBonus(0)).toBe(0)
    expect(loginBonus(3)).toBe(60_000)
    expect(loginBonus(10)).toBe(550_000)
    expect(loginBonus(12)).toBe(750_000)
  })
})

describe('estimateBudget', () => {
  it('is the starting budget when nothing has happened', () => {
    expect(estimateBudget(input({})).budget).toBe(30_000_000)
  })

  it('counts only the deals since the reset', () => {
    const estimate = estimateBudget(
      input({
        transfers: [
          deal('a', true, 5_000_000, '2026-12-19T10:00:00Z'),
          deal('b', false, 2_000_000, '2026-12-19T11:00:00Z'),
          deal('c', true, 40_000_000, '2026-12-01T10:00:00Z'),
        ],
      }),
    )
    expect(estimate.transfers).toBe(-3_000_000)
    expect(estimate.transferCount).toBe(2)
    expect(estimate.budget).toBe(27_000_000)
  })

  it('pays 1.000 € a point and the stacked matchday rewards', () => {
    const estimate = estimateBudget(
      input({
        matchdays: [
          { day: 13, points: 13_046, isWin: false, isPaid: false },
          {
            day: 14,
            points: 1_207,
            isWin: false,
            isPaid: true,
            bestPlayerPoints: 312,
          },
        ],
      }),
    )
    expect(estimate.points).toBe(1_207_000)
    expect(estimate.achievements).toBe(850_000)
    expect(estimate.paidMatchdays).toBe(1)
  })

  it('pays a season step only on the matchday that reaches it', () => {
    const estimate = estimateBudget(
      input({
        matchdays: [
          { day: 1, points: 900, isWin: true, isPaid: false },
          { day: 2, points: 900, isWin: true, isPaid: false },
          { day: 3, points: 900, isWin: true, isPaid: true },
        ],
      }),
    )
    expect(estimate.achievements).toBe(1_000_000 + 500_000)
  })

  it('pays the transfer steps the deals since the reset reached', () => {
    const estimate = estimateBudget(
      input({
        seasonTransfers: 50,
        transfers: [deal('a', true, 1, '2026-12-19T10:00:00Z')],
      }),
    )
    expect(estimate.achievements).toBe(250_000)
  })

  it('rewards the profit on a sale back to Kickbase', () => {
    const estimate = estimateBudget(
      input({
        transfers: [
          deal('a', true, 4_000_000, '2026-11-01T10:00:00Z'),
          deal('a', false, 10_000_000, '2026-12-20T10:00:00Z'),
          deal('b', true, 1_000_000, '2026-11-01T10:00:00Z', true),
          deal('b', false, 30_000_000, '2026-12-20T10:00:00Z'),
          deal('c', false, 30_000_000, '2026-12-20T10:00:00Z'),
        ],
      }),
    )
    expect(estimate.achievements).toBe(250_000 + 500_000)
  })

  it('assumes the login bonus on every full day since', () => {
    const estimate = estimateBudget(
      input({ now: Date.parse(SINCE) + 2.5 * 24 * 60 * 60 * 1_000 }),
    )
    expect(estimate.bonusDays).toBe(2)
    expect(estimate.loginBonus).toBe(30_000)
  })
})
