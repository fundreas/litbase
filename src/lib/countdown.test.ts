import { describe, expect, it } from 'vitest'

import { countdownParts } from '@/lib/countdown'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('countdownParts', () => {
  it('splits what is left into days, hours, minutes and seconds', () => {
    expect(
      countdownParts(3 * DAY + 4 * HOUR + 12 * MINUTE + 7 * SECOND),
    ).toEqual({ days: 3, hours: 4, minutes: 12, seconds: 7 })
  })

  it('keeps zero days as a zero, for the caller to leave out', () => {
    expect(countdownParts(5 * HOUR + 30 * SECOND)).toEqual({
      days: 0,
      hours: 5,
      minutes: 0,
      seconds: 30,
    })
  })

  it('rounds a started second up, so the last second reads 1 and not 0', () => {
    expect(countdownParts(1)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 1,
    })
    expect(countdownParts(59 * SECOND + 1)).toEqual({
      days: 0,
      hours: 0,
      minutes: 1,
      seconds: 0,
    })
  })

  it('carries a full day over the hour boundary', () => {
    expect(countdownParts(DAY)).toEqual({
      days: 1,
      hours: 0,
      minutes: 0,
      seconds: 0,
    })
  })

  it('has nothing to count at or past the moment, or for a broken date', () => {
    expect(countdownParts(0)).toBeNull()
    expect(countdownParts(-5 * SECOND)).toBeNull()
    expect(countdownParts(Number.NaN)).toBeNull()
  })
})
