import { describe, expect, it } from 'vitest'

import {
  toPlacementDays,
  toTeamValueDays,
} from '@/api/hooks/useManagerStatistics'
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

describe('toPlacementDays', () => {
  /** One matchday's table, as `[id, sp, spl, hhsp?]`. */
  function table(
    day: number,
    rows: Array<[string, number, number, number?]>,
    isFinished = true,
  ) {
    const { matchday } = entry(day, undefined, isFinished)
    return {
      matchday,
      data: {
        us: rows.map(([i, sp, spl, hhsp]) => ({
          i,
          sp,
          spl,
          ...(hhsp === undefined ? {} : { hhsp, hhpl: 1 }),
        })),
      } as unknown as RankingResponse,
    }
  }

  it('reads the place, and counts a climb as places gained', () => {
    const days = toPlacementDays(
      [
        table(1, [
          ['me', 10, 3],
          ['a', 30, 1],
          ['b', 20, 2],
        ]),
        table(2, [
          ['me', 90, 1],
          ['a', 40, 2],
          ['b', 30, 3],
        ]),
      ],
      'me',
    )
    expect(days).toEqual([
      { day: 1, placement: 3, leagueSize: 3, change: undefined },
      { day: 2, placement: 1, leagueSize: 3, change: 2 },
    ])
  })

  it('ranks a duel league by duel points, Kickbase points breaking the tie', () => {
    const days = toPlacementDays(
      [
        table(1, [
          ['me', 100, 3, 3],
          ['a', 300, 1, 0],
          ['b', 200, 2, 3],
        ]),
      ],
      'me',
    )
    expect(days[0]?.placement).toBe(2)
  })

  it('leaves out matchdays that are not over, or have no table', () => {
    const days = toPlacementDays(
      [
        table(1, [['me', 0, 0]]),
        table(2, [['me', 10, 1]]),
        table(3, [['me', 10, 1]], false),
      ],
      'me',
    )
    expect(days.map((day) => day.day)).toEqual([2])
  })
})
