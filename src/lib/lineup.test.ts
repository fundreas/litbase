import { describe, expect, it } from 'vitest'

import type { PositionKey } from '@/api/models'
import { removalCandidates, swapIn } from '@/lib/lineup'

const player = (id: string, position: PositionKey) => ({ id, position })

/** A full 4-4-2. */
const eleven = [
  player('g1', 'gk'),
  ...['d1', 'd2', 'd3', 'd4'].map((id) => player(id, 'def')),
  ...['m1', 'm2', 'm3', 'm4'].map((id) => player(id, 'mid')),
  ...['f1', 'f2'].map((id) => player(id, 'fwd')),
]
const at = (id: string) => eleven.find((other) => other.id === id)!

describe('swapIn', () => {
  it('hands over the exact slot within a position', () => {
    const next = swapIn(eleven, player('d9', 'def'), at('d2'))
    expect(next.map(({ id }) => id).slice(1, 5)).toEqual([
      'd1',
      'd9',
      'd3',
      'd4',
    ])
  })

  it('sends the newcomer to his own row when the positions differ', () => {
    const next = swapIn(eleven, player('d9', 'def'), at('f1'))
    expect(next).toHaveLength(11)
    expect(
      next.filter(({ position }) => position === 'def').map(({ id }) => id),
    ).toEqual(['d1', 'd2', 'd3', 'd4', 'd9'])
    expect(
      next.filter(({ position }) => position === 'fwd').map(({ id }) => id),
    ).toEqual(['f2'])
  })
})

describe('removalCandidates', () => {
  it('never offers the keeper for an outfield player, nor the reverse', () => {
    const forDefender = removalCandidates(eleven, { position: 'def' })
    expect(forDefender.map(({ id }) => id)).not.toContain('g1')
    expect(forDefender).toHaveLength(10)
    expect(removalCandidates(eleven, { position: 'gk' })).toEqual([at('g1')])
  })
})
