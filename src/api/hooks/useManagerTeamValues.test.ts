import { describe, expect, it } from 'vitest'

import { toTeamValueDays } from '@/api/hooks/useManagerTeamValues'
import type { RankingResponse } from '@/api/types'

function entry(day: number, tv: number | undefined, isFinished = true) {
  return {
    matchday: {
      day,
      start: isFinished ? '2020-01-01T19:30:00Z' : '2999-01-01T19:30:00Z',
      end: '2999-01-03T16:30:00Z',
      isFinished,
    },
    data: {
      us: [
        { i: 'other', tv: 1 },
        ...(tv === undefined ? [] : [{ i: 'me', tv }]),
      ],
    } as unknown as RankingResponse,
  }
}

describe('toTeamValueDays', () => {
  it('reads the manager’s own value and the step between matchdays', () => {
    const days = toTeamValueDays([entry(1, 100), entry(2, 130)], 'me')
    expect(days.map((day) => [day.day, day.value, day.change])).toEqual([
      [1, 100, undefined],
      [2, 130, 30],
    ])
  })

  it('drops a matchday with no value, and claims no change across the gap', () => {
    const days = toTeamValueDays(
      [entry(1, 0), entry(2, 100), entry(3, undefined), entry(4, 90)],
      'me',
    )
    expect(days.map((day) => [day.day, day.change])).toEqual([
      [2, undefined],
      [4, undefined],
    ])
  })

  it('marks the matchday that has not kicked off as today', () => {
    const days = toTeamValueDays([entry(1, 100), entry(2, 110, false)], 'me')
    expect(days.map((day) => day.isToday)).toEqual([false, true])
  })
})
