import { describe, expect, it } from 'vitest'

import type { DuelPlayer, DuelRoster, MatchdayFixture } from '@/api/models'
import {
  hasKickedOff,
  rosterExpectedPoints,
} from '@/components/duels/duelExpectedPoints'
import type { ExpectedPointsView } from '@/lib/expectedPoints'

const PLAYED = { isFinished: true, kickoff: '2026-12-12T14:30:00Z' }
const RUNNING = { isFinished: false, kickoff: '2000-01-01T14:30:00Z' }
const TO_COME = { isFinished: false, kickoff: '2099-01-01T14:30:00Z' }

function one(
  id: string,
  fixture: { isFinished: boolean; kickoff: string },
  points?: number,
): DuelPlayer {
  return {
    id,
    name: id,
    teamId: 't1',
    status: 'open',
    availability: 0,
    fixture: fixture as MatchdayFixture,
    ...(points === undefined ? {} : { points }),
  }
}

function roster(lineup: DuelPlayer[], bench: DuelPlayer[] = []): DuelRoster {
  return {
    manager: { id: 'm1', name: 'Anna' } as DuelRoster['manager'],
    lineup,
    bench,
    totalPoints: lineup.reduce((sum, player) => sum + (player.points ?? 0), 0),
    activeMatches: 0,
    openMatches: 0,
  }
}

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

describe('rosterExpectedPoints', () => {
  it('sums the starting eleven, not the bench', () => {
    const projected = rosterExpectedPoints(
      roster(
        [one('a', PLAYED, 120), one('b', RUNNING), one('c', TO_COME)],
        [one('x', PLAYED, 300)],
      ),
      view({ a: 100, b: 50, c: 70, x: 90 }),
    )
    // Every fielded player, whether his match is over, on or still to come —
    // the whole eleven the real total is for.
    expect(projected?.total).toBe(220)
    expect(projected?.forecast).toBe(3)
  })

  it('turns green as soon as one part is the reader’s own guess', () => {
    const projected = rosterExpectedPoints(
      roster([one('a', PLAYED, 120), one('b', PLAYED, 30)]),
      view({ a: 100, b: 50 }, { b: 80 }),
    )
    expect(projected?.total).toBe(180)
    expect(projected?.own).toBe(1)
  })

  it('stays away until one of the eleven has kicked off', () => {
    const before = roster([one('a', TO_COME), one('b', TO_COME)])
    expect(
      rosterExpectedPoints(before, view({ a: 100, b: 50 })),
    ).toBeUndefined()
  })

  it('has nothing to show without any expectation', () => {
    const played = roster([one('a', PLAYED, 120)])
    expect(rosterExpectedPoints(played, view({}))).toBeUndefined()
  })
})

describe('hasKickedOff', () => {
  it('reads the figure first, then the clock', () => {
    expect(hasKickedOff(one('a', TO_COME, 10))).toBe(true)
    expect(hasKickedOff(one('a', RUNNING))).toBe(true)
    expect(hasKickedOff(one('a', PLAYED))).toBe(true)
    expect(hasKickedOff(one('a', TO_COME))).toBe(false)
    expect(hasKickedOff({ points: undefined, fixture: undefined })).toBe(false)
  })
})
