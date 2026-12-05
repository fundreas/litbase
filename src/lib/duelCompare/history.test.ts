import { describe, expect, it } from 'vitest'

import { formOf, head2head } from '@/lib/duelCompare/history'
import type { DuelDay } from '@/lib/duelCompare/types'

/**
 * The head-to-head and the form strips — see [`history.ts`](./history.ts).
 *
 * The rule under test everywhere here is the one the whole app shares: **a
 * matchday still being played is not a result.** Level at nought in the third
 * minute is not a draw, and a record or an average that moved while a matchday
 * ran would claim something nobody has.
 */

/** One past matchday where the two met, from side 0's point of view. */
function meeting(day: number, own: number, other: number, isFinished = true) {
  const result = isFinished
    ? own > other
      ? ('won' as const)
      : own < other
        ? ('lost' as const)
        : ('drawn' as const)
    : undefined

  const inverse = isFinished
    ? own > other
      ? ('lost' as const)
      : own < other
        ? ('won' as const)
        : ('drawn' as const)
    : undefined

  const day0: DuelDay = {
    day,
    isFinished,
    isMeeting: true,
    sides: [
      { points: own, opponentId: 'b', opponentPoints: other, result },
      { points: other, opponentId: 'a', opponentPoints: own, result: inverse },
    ],
  }
  return day0
}

/** A matchday the two played apart. */
function apart(day: number, own: number, other: number): DuelDay {
  return {
    day,
    isFinished: true,
    isMeeting: false,
    sides: [
      { points: own, opponentId: 'x', opponentPoints: 0, result: 'won' },
      { points: other, opponentId: 'y', opponentPoints: 999, result: 'lost' },
    ],
  }
}

describe('head2head', () => {
  it('counts only the meetings, newest first', () => {
    const history = head2head([
      meeting(1, 400, 300),
      apart(2, 500, 100),
      meeting(3, 100, 350),
    ])

    expect(history.meetings.map((entry) => entry.day)).toEqual([3, 1])
    expect(history.record).toEqual({ won: 1, drawn: 0, lost: 1 })
    expect(history.aggregate).toEqual([500, 650])
  })

  it('names the biggest win and whose it was', () => {
    const history = head2head([
      meeting(1, 400, 390),
      meeting(2, 100, 400),
      meeting(3, 300, 290),
    ])

    expect(history.biggest?.meeting.day).toBe(2)
    expect(history.biggest?.meeting.margin).toBe(300)
    expect(history.biggest?.side).toBe(1)
  })

  it('never calls a draw the biggest win', () => {
    expect(head2head([meeting(1, 300, 300)]).biggest).toBeUndefined()
  })

  it('leaves a matchday still being played out of the record', () => {
    const history = head2head([meeting(5, 20, 15, false)])

    expect(history.meetings).toHaveLength(1)
    expect(history.meetings[0]?.result).toBeUndefined()
    expect(history.record).toEqual({ won: 0, drawn: 0, lost: 0 })
    expect(history.aggregate).toEqual([0, 0])
  })

  it('is empty for a first meeting of the season', () => {
    const history = head2head([apart(1, 300, 200)])

    expect(history.meetings).toEqual([])
    expect(history.biggest).toBeUndefined()
  })
})

describe('formOf', () => {
  it('takes the last five, newest first, over every duel they played', () => {
    const days = [
      apart(1, 100, 0),
      meeting(2, 400, 300),
      apart(3, 100, 0),
      meeting(4, 100, 350),
      apart(5, 100, 0),
      apart(6, 100, 0),
    ]

    const form = formOf(days, 0)
    // Days 6, 5, 4, 3, 2 — the sixth-newest falls off the end of the strip.
    expect(form.results).toEqual(['won', 'won', 'lost', 'won', 'won'])
    expect(form.count).toBe(6)
    expect(form.averagePoints).toBe(150)

    expect(formOf(days, 1).results[0]).toBe('lost')
  })

  it('has no average before a matchday is over', () => {
    expect(formOf([meeting(1, 20, 15, false)], 0)).toEqual({
      results: [],
      count: 0,
    })
  })

  it('skips a matchday the manager was not in the league for', () => {
    const day: DuelDay = {
      day: 1,
      isFinished: true,
      isMeeting: false,
      sides: [undefined, { points: 300, result: 'won' }],
    }

    expect(formOf([day], 0).count).toBe(0)
    expect(formOf([day], 1).count).toBe(1)
  })
})
