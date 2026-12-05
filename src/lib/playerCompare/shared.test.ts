import { describe, expect, it } from 'vitest'

import { match, season } from '@/lib/playerCompare/fixture'
import { sharedMatchdaysOf } from '@/lib/playerCompare/shared'

/**
 * The *Gemeinsame Spieltage* card — see [`shared.ts`](./shared.ts).
 *
 * Two things: the intersection is over **appearances on both sides**, and a
 * genuine meeting is found on the **match id** rather than on the matchday —
 * two players can share a weekend without sharing a pitch.
 */

describe('sharedMatchdaysOf', () => {
  it('keeps only the matchdays both of them played', () => {
    const left = season([match(1, 100), match(2, 50), match(3, 80)])
    const right = season([match(1, 60), match(2, undefined), match(3, 120)])

    const summary = sharedMatchdaysOf([left, right])

    expect(summary.days.map((day) => day.day)).toEqual([1, 3])
    expect(summary.wins).toEqual([1, 1])
    expect(summary.draws).toBe(0)
    expect(summary.averageGap).toBe(40)
  })

  it('counts a level matchday as a draw for neither', () => {
    const left = season([match(1, 70)])
    const right = season([match(1, 70)])

    const summary = sharedMatchdaysOf([left, right])

    expect(summary.wins).toEqual([0, 0])
    expect(summary.draws).toBe(1)
    expect(summary.averageGap).toBe(0)
  })

  it('lists a match they were both in as a meeting', () => {
    const left = season([
      match(1, 100, { matchId: 'x1' }),
      match(2, 50, { matchId: 'a2' }),
    ])
    const right = season([
      match(1, 60, { matchId: 'x1' }),
      match(2, 40, { matchId: 'b2' }),
    ])

    const summary = sharedMatchdaysOf([left, right])

    expect(summary.meetings).toEqual([
      { day: 1, matchId: 'x1', points: [100, 60] },
    ])
  })

  it('has no gap to average when they never overlapped', () => {
    const summary = sharedMatchdaysOf([
      season([match(1, 100)]),
      season([match(2, 100)]),
    ])

    expect(summary.days).toEqual([])
    expect(summary.averageGap).toBeUndefined()
  })
})
