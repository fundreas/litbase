import { describe, expect, it } from 'vitest'

import { careerOf } from '@/lib/playerCompare/career'
import { match, season } from '@/lib/playerCompare/fixture'

/**
 * The *Karriere* card — see [`career.ts`](./career.ts).
 *
 * A season with no appearances is dropped rather than averaged to nought: it
 * is almost always a season spent somewhere Kickbase does not cover, and a `0`
 * against a year reads as a disaster.
 */

describe('careerOf', () => {
  it('keeps the seasons he played, newest first', () => {
    const summary = careerOf([
      season([match(1, 100), match(2, 200)], {
        id: 's2',
        label: '2026/2027',
      }),
      season([match(1, 50)], { id: 's1', label: '2025/2026' }),
    ])

    expect(summary.seasons.map((entry) => entry.label)).toEqual([
      '2026/2027',
      '2025/2026',
    ])
  })

  it('drops a season he did not appear in', () => {
    const summary = careerOf([
      season([match(1, 100)], { id: 's2', label: '2026/2027' }),
      season([match(1, undefined)], { id: 's1', label: '2025/2026' }),
    ])

    expect(summary.seasons).toHaveLength(1)
  })

  it('averages over every appearance, not over the seasons', () => {
    const summary = careerOf([
      season([match(1, 100), match(2, 200), match(3, 300)], { id: 's2' }),
      season([match(1, 0)], { id: 's1' }),
    ])

    expect(summary.average).toBe(150)
  })

  it('names the best season by its average', () => {
    const summary = careerOf([
      season([match(1, 100), match(2, 100)], { id: 's2', label: 'jetzt' }),
      season([match(1, 180)], { id: 's1', label: 'damals' }),
    ])

    expect(summary.best?.label).toBe('damals')
  })

  it('answers for a career that has not loaded', () => {
    expect(careerOf(undefined)).toEqual({ seasons: [] })
  })
})
