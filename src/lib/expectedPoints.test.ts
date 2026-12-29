import { describe, expect, it } from 'vitest'

import {
  expectedPointsTotal,
  expectedPointsView,
  pointsVerdict,
} from '@/lib/expectedPoints'

/** Guesses alone, which answer exactly as predictions do. */
const view = expectedPointsView(
  { a: 100, b: 80, c: 50, bought: 130 },
  undefined,
)
const eleven = (...ids: string[]) => ids.map((id) => ({ id }))

describe('pointsVerdict', () => {
  it('says nothing about the same players, whatever their order', () => {
    expect(
      pointsVerdict(eleven('a', 'b'), eleven('b', 'a'), view),
    ).toBeUndefined()
  })

  it('does say zero when a swap comes out even', () => {
    const even = expectedPointsView({ a: 100, b: 100 }, undefined)
    expect(pointsVerdict(eleven('a'), eleven('b'), even)).toMatchObject({
      delta: 0,
      total: 100,
    })
  })

  it('counts a player who is not owned yet like any other', () => {
    const scenario = eleven('a', 'bought')
    const verdict = pointsVerdict(scenario, eleven('a', 'b'), view)
    expect(verdict).toMatchObject({ delta: 50, total: 230 })
    expect(verdict?.total).toBe(expectedPointsTotal(scenario, view).total)
  })

  it('is the plain difference for a short lineup, without a penalty', () => {
    expect(
      pointsVerdict(eleven('a'), eleven('a', 'b', 'c'), view),
    ).toMatchObject({
      delta: -130,
      scenario: { count: 1, size: 1 },
      baseline: { count: 3, size: 3 },
    })
  })

  it('reports who has no figure, on either side', () => {
    expect(
      pointsVerdict(eleven('a', 'nobody'), eleven('a', 'b'), view),
    ).toMatchObject({
      scenario: { count: 1, size: 2 },
      baseline: { count: 2, size: 2 },
    })
    expect(
      pointsVerdict(eleven('a', 'b'), eleven('a', 'nobody'), view),
    ).toMatchObject({
      delta: 80,
      scenario: { count: 2, size: 2 },
      baseline: { count: 1, size: 2 },
    })
  })

  it('says nothing while there is no figure at all', () => {
    const empty = expectedPointsView({}, undefined)
    expect(pointsVerdict(eleven('a'), eleven('b'), empty)).toBeUndefined()
  })
})
