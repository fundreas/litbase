import { describe, expect, it } from 'vitest'

import type { MatchLineup, MatchPlayer } from '@/api/models'
import {
  teamExpectedPoints,
  teamPoints,
} from '@/components/matchday/teamPoints'
import type { ExpectedPointsView } from '@/lib/expectedPoints'

function one(id: string, points?: number): MatchPlayer {
  return {
    id,
    name: id,
    teamId: 't1',
    ...(points === undefined ? {} : { points }),
  }
}

/** The model's figures, with the reader's own guesses on top. */
function view(
  forecast: Record<string, number>,
  own: Record<string, number> = {},
): ExpectedPointsView {
  return {
    entry: (id) =>
      own[id] !== undefined
        ? { value: own[id], isOwn: true }
        : forecast[id] !== undefined
          ? { value: forecast[id], isOwn: false }
          : undefined,
    forecast: (id) => forecast[id],
  }
}

const team = { id: 't1', symbol: 'FCE', name: 'FC Eins' }

describe('teamExpectedPoints', () => {
  it('sums exactly the players the real total counts', () => {
    const lineup: MatchLineup = {
      team,
      starters: [one('a', 100), one('b', 40), one('c')],
      // `d` came on and scored; `e` never left the bench.
      substitutes: [one('d', 20), one('e')],
    }
    const expected = view({ a: 80, b: 60, c: 70, d: 10, e: 30 })

    expect(teamPoints(lineup)).toBe(160)
    const projected = teamExpectedPoints(lineup, expected)
    // a + b + d: c's points are not in yet, e did not play.
    expect(projected?.total).toBe(150)
    expect(projected?.forecast).toBe(3)
    expect(projected?.own).toBe(0)
  })

  it('takes the reader’s own guess over the model, and says so', () => {
    const lineup: MatchLineup = {
      team,
      starters: [one('a', 100), one('b', 40)],
      substitutes: [],
    }
    const projected = teamExpectedPoints(
      lineup,
      view({ a: 80, b: 60 }, { b: 90 }),
    )
    expect(projected?.total).toBe(170)
    expect(projected?.own).toBe(1)
    expect(projected?.forecast).toBe(1)
  })

  it('counts a player without any expectation as missing, not as nought', () => {
    const lineup: MatchLineup = {
      team,
      starters: [one('a', 100), one('b', 40)],
      substitutes: [],
    }
    const projected = teamExpectedPoints(lineup, view({ a: 80 }))
    expect(projected?.total).toBe(80)
    expect(projected?.missing).toBe(1)
  })

  it('has nothing to compare before the first figure or without a forecast', () => {
    const before: MatchLineup = {
      team,
      starters: [one('a'), one('b')],
      substitutes: [],
    }
    expect(teamExpectedPoints(before, view({ a: 80, b: 60 }))).toBeUndefined()

    const played: MatchLineup = {
      team,
      starters: [one('a', 100)],
      substitutes: [],
    }
    expect(teamExpectedPoints(played, view({}))).toBeUndefined()
  })
})
