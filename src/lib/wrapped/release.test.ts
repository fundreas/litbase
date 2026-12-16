import { describe, expect, it } from 'vitest'

import { isWrappedReleased, WRAPPED_RELEASE } from '@/lib/wrapped/release'

describe('the wrapped release date', () => {
  it('is Monday, 21 December 2026, 18:00 CET', () => {
    expect(new Date(WRAPPED_RELEASE).toISOString()).toBe(
      '2026-12-21T17:00:00.000Z',
    )
    expect(new Date(WRAPPED_RELEASE).getUTCDay()).toBe(1)
  })

  it('opens at that moment and not a second before', () => {
    expect(isWrappedReleased(WRAPPED_RELEASE - 1000)).toBe(false)
    expect(isWrappedReleased(WRAPPED_RELEASE)).toBe(true)
  })
})
