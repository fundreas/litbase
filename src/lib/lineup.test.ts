import { describe, expect, it } from 'vitest'

import type { PositionKey } from '@/api/models'
import {
  lineupChange,
  lineupWrite,
  removalCandidates,
  savedLineup,
  swapIn,
} from '@/lib/lineup'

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

describe('savedLineup', () => {
  it('reads the slots in order, keeper in slot 0 included, bench left out', () => {
    const squad = [
      { ...player('m1', 'mid'), lineupOrder: 2 },
      player('bench', 'mid'),
      { ...player('g1', 'gk'), lineupOrder: 0 },
      { ...player('d1', 'def'), lineupOrder: 1 },
    ]
    expect(savedLineup(squad).map(({ id }) => id)).toEqual(['g1', 'd1', 'm1'])
  })

  it('drops whoever no formation has room for', () => {
    const squad = [
      { ...player('g1', 'gk'), lineupOrder: 0 },
      { ...player('g2', 'gk'), lineupOrder: 1 },
    ]
    expect(savedLineup(squad).map(({ id }) => id)).toEqual(['g1'])
  })
})

describe('lineupWrite', () => {
  it('declares a complete eleven as what it is', () => {
    expect(lineupWrite(eleven)).toEqual({
      kind: 'save',
      formation: '4-4-2',
      playerIds: eleven.map(({ id }) => id),
    })
  })

  it('puts a short one into a real formation, gaps in their own row', () => {
    const short = eleven.filter(({ id }) => id !== 'd2' && id !== 'f2')
    expect(lineupWrite(short)).toEqual({
      kind: 'save',
      formation: '3-5-2',
      playerIds: [
        ...['g1', 'd1', 'd3', 'd4'],
        ...['m1', 'm2', 'm3', 'm4', ''],
        ...['f1', ''],
      ],
    })
  })

  it('clears rather than sending eleven empty slots', () => {
    expect(lineupWrite([])).toEqual({ kind: 'clear' })
  })
})

describe('lineupChange', () => {
  /** The eleven as Kickbase has it, and two on the bench. */
  const squad = [
    ...eleven.map((other, index) => ({ ...other, lineupOrder: index })),
    player('d9', 'def'),
    player('f9', 'fwd'),
  ]
  const bought = player('new', 'fwd')
  const without = (...ids: string[]) =>
    eleven.filter(({ id }) => !ids.includes(id))
  const ids = (players: Array<{ id: string }>) => players.map(({ id }) => id)

  it('finds nothing to do in the same players, whatever their order', () => {
    expect(lineupChange(eleven, squad)).toBeUndefined()
    expect(lineupChange([...eleven].reverse(), squad)).toBeUndefined()
  })

  it('names who comes in and who goes out, across formations too', () => {
    const change = lineupChange([...without('f2'), player('d9', 'def')], squad)!
    expect(ids(change.comesIn)).toEqual(['d9'])
    expect(ids(change.goesOut)).toEqual(['f2'])
    expect(change).toMatchObject({ leftOut: [], emptySlots: 0 })
    expect(lineupWrite(change.lineup)).toMatchObject({ formation: '5-4-1' })
  })

  it('leaves out whoever is not owned, and fills his slot with nobody', () => {
    const change = lineupChange([...without('f2'), bought], squad)!
    expect(ids(change.leftOut)).toEqual(['new'])
    expect(change.comesIn).toEqual([])
    expect(ids(change.goesOut)).toEqual(['f2'])
    expect(change.emptySlots).toBe(1)
    expect(lineupWrite(change.lineup)).toMatchObject({
      formation: '4-4-2',
      playerIds: [...ids(without('f2')), ''],
    })
  })

  it('is done once saved, though the scenario still fields him', () => {
    const saved = squad.map((other) =>
      other.id === 'f2' ? player('f2', 'fwd') : other,
    )
    expect(lineupChange([...without('f2'), bought], saved)).toBeUndefined()
  })

  it('empties the lineup when nobody owned is left in it', () => {
    const change = lineupChange([bought], squad)!
    expect(change).toMatchObject({ lineup: [], emptySlots: 11 })
    expect(lineupWrite(change.lineup)).toEqual({ kind: 'clear' })
  })
})
