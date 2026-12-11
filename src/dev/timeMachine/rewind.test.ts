import { describe, expect, it } from 'vitest'

import DETAILS from '../../../test-data/live-points/match-11947-details.json'
import BAKU from '../../../test-data/live-points/playercenter-2141-day2.json'
import type {
  MatchDetailsResponse,
  MatchdaysResponse,
  PlayerCenterResponse,
} from '@/api/types'

import { matchdayAt, matchdaysAfter, isAnyMatchReallyLive } from './fixtures'
import {
  hasReached,
  MATCH_MINUTES,
  matchPhaseAt,
  SECOND_HALF_STARTS,
} from './matchClock'
import { describe as describeRequest } from './middleware'
import { countGoals, rewindMatchDetails } from './transforms/matchDetails'
import { rewindMatchdays } from './transforms/matchdays'
import { pointsOf, rewindPlayerCenter } from './transforms/playerCenter'

/**
 * The time machine's rewinders, against payloads captured from a real
 * matchday: Bremen 3:1 Leipzig, matchday 2, kick-off 13:30Z — the match whose
 * feed and whose Baku (`2141`) player centre are in `test-data/live-points`.
 */

const MINUTE = 60_000
const KICKOFF = Date.parse('2026-09-05T13:30:00Z')
const at = (replayedMinute: number) => KICKOFF + replayedMinute * MINUTE

const details = DETAILS as unknown as MatchDetailsResponse
const baku = BAKU as unknown as PlayerCenterResponse

describe('matchPhaseAt', () => {
  it('walks a match from kick-off to whistle', () => {
    expect(matchPhaseAt(KICKOFF, at(-1)).status).toBe('upcoming')
    expect(matchPhaseAt(KICKOFF, at(0))).toMatchObject({
      status: 'running',
      half: 1,
      minute: 0,
    })
    expect(matchPhaseAt(KICKOFF, at(30.5))).toMatchObject({
      half: 1,
      minute: 30,
    })
    expect(matchPhaseAt(KICKOFF, at(55))).toMatchObject({
      half: 'break',
      minute: 48,
    })
    expect(matchPhaseAt(KICKOFF, at(SECOND_HALF_STARTS))).toMatchObject({
      half: 2,
      minute: 45,
    })
    expect(matchPhaseAt(KICKOFF, at(100))).toMatchObject({
      half: 2,
      minute: 82,
    })
    expect(matchPhaseAt(KICKOFF, at(MATCH_MINUTES)).status).toBe('finished')
  })

  it('reaches a second-half minute only after the restart', () => {
    const halfTime = matchPhaseAt(KICKOFF, at(50))
    expect(hasReached(halfTime, 47, 1)).toBe(true)
    expect(hasReached(halfTime, 46, 2)).toBe(false)
    const early = matchPhaseAt(KICKOFF, at(SECOND_HALF_STARTS + 2))
    expect(hasReached(early, 47, 2)).toBe(true)
    expect(hasReached(early, 48, 2)).toBe(false)
  })
})

describe('match details', () => {
  const score = (minute: number) => {
    const rewound = rewindMatchDetails(details, at(minute))
    return [rewound.t1g, rewound.t2g]
  }

  it('is untouched once the replayed match is over', () => {
    expect(rewindMatchDetails(details, at(MATCH_MINUTES))).toBe(details)
  })

  it('has no score, minute or feed before kick-off', () => {
    const rewound = rewindMatchDetails(details, at(-5))
    expect(rewound).toMatchObject({ mst: 0, mt: 0, events: [] })
    expect(rewound.t1g).toBeUndefined()
  })

  it('takes back team sheets published after the instant', () => {
    // Bremen's sheet went out at 12:25:24Z, Leipzig's at 12:27:12Z.
    const between = Date.parse('2026-09-05T12:26:00Z')
    const rewound = rewindMatchDetails(details, between)
    expect(rewound.t1lp?.length).toBe(11)
    expect(rewound.t2lp).toEqual([])
    expect(
      rewindMatchDetails(details, Date.parse('2026-09-05T12:00:00Z')).t1lp,
    ).toEqual([])
  })

  it('builds the score from the goals the clock has reached', () => {
    expect(score(2)).toEqual([0, 0])
    expect(score(3)).toEqual([1, 0]) // Dinkçi, 3'
    expect(score(60)).toEqual([1, 0]) // half-time
    expect(score(SECOND_HALF_STARTS + 22)).toEqual([2, 0]) // Füllkrug, 67'
    expect(score(SECOND_HALF_STARTS + 34)).toEqual([3, 0]) // Grüll, 79'
    // Baku's 94th-minute goal is past the replayed match's 110 minutes, so it
    // lands with the whistle.
    expect(score(MATCH_MINUTES - 1)).toEqual([3, 0])
  })

  it('adds up to the payload’s own result over the whole feed', () => {
    expect(countGoals(details.events ?? [], details.t1, details.t2)).toEqual({
      home: details.t1g,
      away: details.t2g,
    })
  })

  it('keeps the half-time markers in their half', () => {
    const halfTime = rewindMatchDetails(details, at(50))
    const codes = (halfTime.events ?? []).map((entry) => entry.ke)
    expect(codes).toContain(11) // end of the first half, 48'
    expect(codes).not.toContain(12) // the second half has not started
    const restarted = rewindMatchDetails(details, at(SECOND_HALF_STARTS))
    expect((restarted.events ?? []).map((entry) => entry.ke)).toContain(12)
  })

  it('brings half-time substitutions on with the restart', () => {
    const sub = { pi: '1', tid: '10', ke: 8, mt: 45 }
    const match = { ...details, events: [sub] }
    expect(rewindMatchDetails(match, at(50)).events).toEqual([])
    expect(rewindMatchDetails(match, at(SECOND_HALF_STARTS)).events).toEqual([
      sub,
    ])
  })

  it('reports a running match as running, with the replayed minute', () => {
    const rewound = rewindMatchDetails(details, at(30))
    expect(rewound).toMatchObject({ mst: 1, mt: 30, mtd: '30' })
  })
})

describe('player centre', () => {
  it('is untouched once the replayed match is over', () => {
    expect(rewindPlayerCenter(baku, at(MATCH_MINUTES))).toBe(baku)
  })

  it('is empty before kick-off', () => {
    const rewound = rewindPlayerCenter(baku, at(-1))
    expect(rewound.events).toEqual([])
    expect(rewound.p).toBeUndefined()
  })

  it('only grows, and its total is always the sum of its kept events', () => {
    let previous = 0
    for (let minute = 0; minute < MATCH_MINUTES; minute += 1) {
      const rewound = rewindPlayerCenter(baku, at(minute))
      const events = rewound.events ?? []
      expect(events.length).toBeGreaterThanOrEqual(previous)
      previous = events.length
      expect(rewound.p).toBe(pointsOf(events))
    }
  })

  it('arrives at the payload’s own total at the whistle', () => {
    expect(pointsOf(baku.events ?? [])).toBe(baku.p)
  })
})

describe('fixture list', () => {
  const fixtures: MatchdaysResponse = {
    day: 3,
    it: [
      {
        day: 2,
        it: [
          {
            mi: '11947',
            day: 2,
            dt: '2026-09-05T13:30:00Z',
            t1: '10',
            t2: '43',
            t1g: 3,
            t2g: 1,
            st: 2,
          },
          {
            mi: '11950',
            day: 2,
            dt: '2026-09-05T16:30:00Z',
            t1: '1',
            t2: '2',
            t1g: 0,
            t2g: 2,
            st: 2,
          },
        ],
      },
      {
        day: 3,
        it: [
          {
            mi: '11960',
            day: 3,
            dt: '2026-09-12T13:30:00Z',
            t1: '3',
            t2: '4',
            st: 0,
          },
        ],
      },
    ],
  }
  const read = <T>(path: string): Promise<T> => {
    if (path === '/v4/matches/11947/details')
      return Promise.resolve(DETAILS as T)
    return Promise.reject(new Error(`unexpected read ${path}`))
  }
  const ctx = (instant: number) => ({
    instant,
    read,
    fixtures: () => Promise.resolve(fixtures),
  })

  it('puts the instant in the matchday it belongs to', () => {
    expect(matchdayAt(fixtures, at(-60))).toBe(2)
    expect(matchdayAt(fixtures, Date.parse('2026-09-08T00:00:00Z'))).toBe(3)
  })

  it('runs, scores and un-plays fixtures by the same match clock', async () => {
    const rewound = await rewindMatchdays(
      fixtures,
      ctx(at(SECOND_HALF_STARTS + 22)),
    )
    const [first, second] = rewound.it[0]?.it ?? []
    expect(rewound.day).toBe(2)
    expect(first).toMatchObject({ st: 0, t1g: 2, t2g: 0 })
    expect(second).toMatchObject({ st: 0 })
    expect(second?.t1g).toBeUndefined()
  })

  it('names the matchdays a season total has to give back', () => {
    const real = Date.parse('2026-09-13T00:00:00Z')
    expect(matchdaysAfter(fixtures, at(10), real)).toEqual([2, 3])
    expect(
      matchdaysAfter(fixtures, Date.parse('2026-09-08T00:00:00Z'), real),
    ).toEqual([3])
  })

  it('knows a really running match keeps the cache off', () => {
    expect(
      isAnyMatchReallyLive(fixtures, Date.parse('2026-09-12T14:00:00Z')),
    ).toBe(true)
    expect(
      isAnyMatchReallyLive(fixtures, Date.parse('2026-09-10T14:00:00Z')),
    ).toBe(false)
    // Kicked off long ago and never finished: postponed, not live.
    expect(
      isAnyMatchReallyLive(fixtures, Date.parse('2026-09-20T14:00:00Z')),
    ).toBe(false)
  })
})

describe('request keys', () => {
  it('file the same request spelled two ways under one key', () => {
    const a = describeRequest({ url: '/v4/x?b=2', params: { a: 1 } })
    const b = describeRequest({ url: '/v4/x', params: { b: '2', a: '1' } })
    expect(a.key).toBe(b.key)
    expect(a.key).toBe('get /v4/x?a=1&b=2')
  })
})
