import { describe, expect, it } from 'vitest'

import { match, season } from '@/lib/playerCompare/fixture'
import { seasonSummaryOf, venueSplitOf } from '@/lib/playerCompare/season'

/**
 * The *Saison* and *Heim und Auswärts* figures — see
 * [`season.ts`](./season.ts).
 *
 * The rule under test everywhere here is the page's own: **a weekend he did
 * not play is not a nought.** Every average divides by appearances, and the
 * one figure that deliberately does not — the share of matchdays started —
 * says so by dividing by the club's finished fixtures instead.
 */

describe('seasonSummaryOf', () => {
  it('averages over appearances, not over fixtures', () => {
    const summary = seasonSummaryOf(
      season([match(1, 120), match(2, undefined), match(3, 60)]),
    )

    expect(summary.appearances).toBe(2)
    expect(summary.totalPoints).toBe(180)
    expect(summary.average).toBe(90)
  })

  it('counts points per 90 off the minutes actually played', () => {
    const summary = seasonSummaryOf(
      season([match(1, 100, { minutes: 45 }), match(2, 80, { minutes: 90 })]),
    )

    expect(summary.minutes).toBe(135)
    expect(summary.pointsPer90).toBe(120)
  })

  it('counts a starter taken off as a start, a substitute as none', () => {
    const summary = seasonSummaryOf(
      season([
        match(1, 100, { role: 'started' }),
        match(2, 40, { role: 'substitutedOff' }),
        match(3, 20, { role: 'substitutedIn' }),
      ]),
    )

    expect(summary.starts).toBe(2)
    expect(summary.possible).toBe(3)
    expect(summary.startShare).toBe(2 / 3)
  })

  it('measures the start share against the whole season, injuries included', () => {
    const summary = seasonSummaryOf(
      season([match(1, 100), match(2, undefined), match(3, undefined)]),
    )

    expect(summary.appearances).toBe(1)
    expect(summary.startShare).toBe(1 / 3)
  })

  it('leaves a fixture still to come out of the denominator', () => {
    const summary = seasonSummaryOf(
      season([match(1, 100), match(2, undefined, { isFinished: false })]),
    )

    expect(summary.possible).toBe(1)
    expect(summary.startShare).toBe(1)
  })

  it('gives a player with no appearance no total at all', () => {
    const summary = seasonSummaryOf(season([match(1, undefined)]))

    expect(summary.totalPoints).toBeUndefined()
    expect(summary.average).toBeUndefined()
    expect(summary.pointsPer90).toBeUndefined()
  })

  it('answers for a season that has not loaded', () => {
    expect(seasonSummaryOf(undefined)).toEqual({
      appearances: 0,
      minutes: 0,
      starts: 0,
      possible: 0,
    })
  })
})

describe('venueSplitOf', () => {
  it('splits the appearances and averages each half', () => {
    const split = venueSplitOf(
      season([
        match(1, 100, { isHome: true }),
        match(2, 60, { isHome: true }),
        match(3, 40, { isHome: false }),
        match(4, undefined, { isHome: false }),
      ]),
    )

    expect(split.home).toEqual({ appearances: 2, average: 80 })
    expect(split.away).toEqual({ appearances: 1, average: 40 })
  })

  it('leaves a half he has never played without an average', () => {
    const split = venueSplitOf(season([match(1, 100, { isHome: true })]))

    expect(split.away).toEqual({ appearances: 0 })
  })
})
