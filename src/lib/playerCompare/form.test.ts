import { describe, expect, it } from 'vitest'

import { formOf, recentMatchdays } from '@/lib/playerCompare/form'
import { match, season } from '@/lib/playerCompare/fixture'

/**
 * The two aligned form strips — see [`form.ts`](./form.ts).
 *
 * The thing worth pinning down is the **alignment**: both strips are drawn
 * over one set of matchday numbers, picked from both clubs at once, so a club
 * with a game in hand cannot shift its column against the other's.
 */

describe('recentMatchdays', () => {
  it('takes the newest finished matchdays across both players', () => {
    const left = season([match(1, 10), match(2, 20), match(3, 30)])
    const right = season([match(2, 10), match(4, 40)])

    expect(recentMatchdays([left, right], 3)).toEqual([2, 3, 4])
  })

  it('leaves out a fixture that has not been played', () => {
    const left = season([
      match(1, 10),
      match(2, undefined, { isFinished: false }),
    ])

    expect(recentMatchdays([left, undefined], 5)).toEqual([1])
  })

  it('answers for two players whose seasons have not loaded', () => {
    expect(recentMatchdays([undefined, undefined])).toEqual([])
  })
})

describe('formOf', () => {
  it('leaves a matchday he did not play as a gap, not a nought', () => {
    const form = formOf(
      season([match(1, 100), match(2, undefined), match(3, 50)]),
      [1, 2, 3],
      75,
    )

    expect(form.points).toEqual([100, undefined, 50])
    expect(form.appearances).toBe(2)
    expect(form.average).toBe(75)
  })

  it('keeps a real nought, which is a performance', () => {
    const form = formOf(season([match(1, 0)]), [1], 50)

    expect(form.points).toEqual([0])
    expect(form.average).toBe(0)
  })

  it('calls a run well above the season average an upward trend', () => {
    const form = formOf(season([match(1, 200)]), [1], 100)

    expect(form.trend).toBe('up')
  })

  it('calls a near-tie flat rather than a direction', () => {
    const form = formOf(season([match(1, 103)]), [1], 100)

    expect(form.trend).toBe('flat')
  })

  it('has no trend without a season average to compare against', () => {
    expect(formOf(season([match(1, 103)]), [1], undefined).trend).toBe(
      'unknown',
    )
  })

  it('has no trend for a player who did not appear at all', () => {
    const form = formOf(season([match(1, undefined)]), [1], 100)

    expect(form.average).toBeUndefined()
    expect(form.trend).toBe('unknown')
  })
})
