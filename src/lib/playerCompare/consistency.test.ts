import { describe, expect, it } from 'vitest'

import { consistencyOf } from '@/lib/playerCompare/consistency'
import { match, season } from '@/lib/playerCompare/fixture'

/**
 * The *Konstanz* figures — see [`consistency.ts`](./consistency.ts).
 *
 * The card's whole claim is that two players on the same average are not the
 * same signing, so the test that matters is the pair below: identical
 * averages, opposite verdicts.
 */

describe('consistencyOf', () => {
  it('names the best and the worst appearance', () => {
    const summary = consistencyOf(
      season([match(1, 40), match(2, 300), match(3, 90)]),
    )

    expect(summary.best?.day).toBe(2)
    expect(summary.worst?.day).toBe(1)
  })

  it('drops the worst when it would be the same match as the best', () => {
    const summary = consistencyOf(season([match(1, 90)]))

    expect(summary.best?.day).toBe(1)
    expect(summary.worst).toBeUndefined()
  })

  it('takes the median over appearances, not over fixtures', () => {
    const summary = consistencyOf(
      season([match(1, 10), match(2, undefined), match(3, 50), match(4, 90)]),
    )

    expect(summary.appearances).toBe(3)
    expect(summary.median).toBe(50)
  })

  it('averages the middle two on an even count', () => {
    const summary = consistencyOf(
      season([match(1, 10), match(2, 50), match(3, 70), match(4, 90)]),
    )

    expect(summary.median).toBe(60)
  })

  it('counts the big games and the blanks as shares', () => {
    const summary = consistencyOf(
      season([match(1, 240), match(2, 100), match(3, 0), match(4, -10)]),
    )

    expect(summary.strong).toBe(2)
    expect(summary.weak).toBe(2)
    expect(summary.strongShare).toBe(0.5)
    expect(summary.weakShare).toBe(0.5)
  })

  it('separates a steady scorer from a boom-and-bust one on the same average', () => {
    const steady = consistencyOf(
      season([match(1, 90), match(2, 100), match(3, 110), match(4, 100)]),
    )
    const swingy = consistencyOf(
      season([match(1, 300), match(2, 0), match(3, 100), match(4, 0)]),
    )

    expect(steady.kind).toBe('steady')
    expect(swingy.kind).toBe('swingy')
  })

  it('refuses the word under four appearances', () => {
    const summary = consistencyOf(
      season([match(1, 300), match(2, 0), match(3, 0)]),
    )

    expect(summary.spread).toBeGreaterThan(0)
    expect(summary.kind).toBeUndefined()
  })

  it('says nothing at all about a player who has not featured', () => {
    expect(consistencyOf(season([match(1, undefined)]))).toEqual({
      appearances: 0,
      strong: 0,
      weak: 0,
    })
  })
})
