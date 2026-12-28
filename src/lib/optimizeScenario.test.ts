import { describe, expect, it } from 'vitest'

import type { PositionKey } from '@/api/models'
import { planScenario, type OptimizerPlayer } from '@/lib/optimizeScenario'

/** `count` players, the first the best and dearest of them. */
function group(position: PositionKey, count: number): OptimizerPlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${position}${String(index)}`,
    position,
    points: 200 - index * 20,
    saleValue: 20_000_000 - index * 1_000_000,
    valueChangeDay: 0,
    isSellable: true,
  }))
}

const players = [
  ...group('gk', 2),
  ...group('def', 6),
  ...group('mid', 6),
  ...group('fwd', 4),
]

const totalValue = players.reduce((sum, player) => sum + player.saleValue, 0)

describe('planScenario', () => {
  /** What the squad fields when there is no gap to close. */
  const unconstrained = planScenario({ players, deficit: 0 })

  it('sells to cover the gap by default, at the cost of the eleven', () => {
    const deficit = totalValue - 190_000_000
    const plan = planScenario({ players, deficit })

    expect(plan.proceeds).toBeGreaterThanOrEqual(deficit)
    expect(plan.points).toBeLessThan(unconstrained.points)
  })

  it('ignores the gap in lineup mode: best eleven, nobody sold', () => {
    for (const deficit of [totalValue - 190_000_000, totalValue * 2]) {
      expect(planScenario({ players, deficit, mode: 'lineup' })).toEqual(
        unconstrained,
      )
    }
    expect(unconstrained.soldIds).toEqual([])
    expect(unconstrained.lineupIds).toHaveLength(11)
  })
})
