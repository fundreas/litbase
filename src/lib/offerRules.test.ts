import { describe, expect, it } from 'vitest'

import { debtAllowance, maximumOffer } from './offerRules'

describe('debtAllowance', () => {
  it('takes 33 % of team value while the budget is positive', () => {
    expect(debtAllowance(100_000_000, 10_000_000)).toBe(33_000_000)
  })

  it('takes a negative budget off the basis first', () => {
    expect(debtAllowance(80_000_000, -20_000_000)).toBe(19_800_000)
  })

  it('never goes below zero, and is unknown without team value', () => {
    expect(debtAllowance(10_000_000, -20_000_000)).toBe(0)
    expect(debtAllowance(undefined, 0)).toBeUndefined()
  })
})

describe('maximumOffer', () => {
  it('measures the ceiling against the reduced basis', () => {
    expect(
      maximumOffer({
        allowsUnderpay: true,
        budget: -10_000_000,
        teamValue: 80_000_000,
        committedElsewhere: 1_000_000,
      }),
    ).toBe(-10_000_000 + 23_100_000 - 1_000_000)
  })
})
