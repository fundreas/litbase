import { describe, expect, it } from 'vitest'

import type { PositionKey } from '@/api/models'
import { arrangeOptions, type CompareOption } from '@/lib/playerCompare/picker'

/**
 * How the picker orders a list of candidates — see [`picker.ts`](./picker.ts).
 *
 * Player A's own position leads, the rest follow under a divider rather than
 * disappearing, and A himself is never in the list: a comparison of a player
 * with himself *is* the picker.
 */

function option(
  id: string,
  position: PositionKey,
  marketValue: number,
): CompareOption {
  return { id, name: `P${id}`, position, marketValue }
}

const SQUAD = [
  option('1', 'fwd', 5_000_000),
  option('2', 'def', 9_000_000),
  option('3', 'fwd', 12_000_000),
  option('4', 'mid', 7_000_000),
]

describe('arrangeOptions', () => {
  it("leads with player A's position and keeps the rest below", () => {
    const { primary, secondary } = arrangeOptions(SQUAD, {
      exclude: 'a',
      lead: 'fwd',
      position: undefined,
    })

    expect(primary.map((entry) => entry.id)).toEqual(['3', '1'])
    expect(secondary.map((entry) => entry.id)).toEqual(['2', '4'])
  })

  it('sorts each group by market value, descending', () => {
    const { primary } = arrangeOptions(SQUAD, {
      exclude: 'a',
      lead: undefined,
      position: undefined,
    })

    expect(primary.map((entry) => entry.id)).toEqual(['3', '2', '4', '1'])
  })

  it('shows one position and nothing under it when one is filtered for', () => {
    const { primary, secondary } = arrangeOptions(SQUAD, {
      exclude: 'a',
      lead: 'fwd',
      position: 'def',
    })

    expect(primary.map((entry) => entry.id)).toEqual(['2'])
    expect(secondary).toEqual([])
  })

  it('never offers player A himself', () => {
    const { primary, secondary } = arrangeOptions(SQUAD, {
      exclude: '3',
      lead: 'fwd',
      position: undefined,
    })

    expect([...primary, ...secondary].map((entry) => entry.id)).not.toContain(
      '3',
    )
  })

  it('falls back to the name when two candidates cost the same', () => {
    const { primary } = arrangeOptions(
      [
        { id: '1', name: 'Zirkzee', marketValue: 1 },
        { id: '2', name: 'Adeyemi', marketValue: 1 },
      ],
      { exclude: 'a', lead: undefined, position: undefined },
    )

    expect(primary.map((entry) => entry.name)).toEqual(['Adeyemi', 'Zirkzee'])
  })
})
