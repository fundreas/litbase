import { describe, expect, it } from 'vitest'

import type { SeasonSchedule } from '@/api/models'
import {
  isWrappedOpen,
  isWrappedReleased,
  WRAPPED_CLOSE_FALLBACK,
  WRAPPED_RELEASE,
  wrappedClosesAt,
} from '@/lib/wrapped/release'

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

describe('the wrapped closing', () => {
  const schedule: SeasonSchedule = {
    currentDay: 15,
    matchdays: [14, 15, 16].map((day) => ({
      day,
      start: `2027-01-${String(day - 6).padStart(2, '0')}T19:30:00Z`,
      end: `2027-01-${String(day - 4).padStart(2, '0')}T16:30:00Z`,
      isFinished: day === 14,
    })),
  }

  it('is the kick-off of matchday 15, off the schedule', () => {
    expect(new Date(wrappedClosesAt(schedule)).toISOString()).toBe(
      '2027-01-09T19:30:00.000Z',
    )
  })

  it('falls back to 8 January 2027 without one', () => {
    expect(wrappedClosesAt()).toBe(WRAPPED_CLOSE_FALLBACK)
    expect(new Date(WRAPPED_CLOSE_FALLBACK).toISOString()).toBe(
      '2027-01-08T19:30:00.000Z',
    )
  })

  it('is open from the release until that kick-off', () => {
    const closes = wrappedClosesAt(schedule)
    expect(isWrappedOpen(schedule, WRAPPED_RELEASE - 1)).toBe(false)
    expect(isWrappedOpen(schedule, WRAPPED_RELEASE)).toBe(true)
    expect(isWrappedOpen(schedule, closes - 1)).toBe(true)
    expect(isWrappedOpen(schedule, closes)).toBe(false)
  })
})
