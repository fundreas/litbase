import { describe, expect, it } from 'vitest'

import BAKU from '../../../test-data/live-points/playercenter-2141-day2.json'
import type { PlayerCenterEvent, PlayerCenterResponse } from '@/api/types'
import { buildDuelLog, leaderOf } from '@/lib/duelLive/log'
import { sinceLastVisit } from '@/lib/duelLive/sinceLastVisit'
import type {
  DoubleEdgedRow,
  EventRow,
  LeadChangeRow,
  LivePlayer,
  LiveSide,
  SubstitutionRow,
  WhistleRow,
} from '@/lib/duelLive/types'

/**
 * The [Live tab](../../components/duels/DuelLiveTab.tsx)'s arithmetic.
 *
 * The codes are the real ones, out of the matchday-12 probe: `4294` a goal
 * (`ke` 1), `4282` a goal conceded, `4216` a shot on goal, `-1`/`-2` the
 * substitutions, `-12` the whistle (`ke` 13) and `4270` the playing-time award
 * (`att` 2).
 */

function ev(
  ei: number,
  p: number,
  mt: number,
  extra: Partial<PlayerCenterEvent> = {},
): PlayerCenterEvent {
  return { ei: String(ei), eti: 4216, p, mt, att: 0, ...extra }
}

function player(
  id: string,
  events: PlayerCenterEvent[],
  matchId = 'm1',
): LivePlayer {
  return { id, name: `Spieler ${id}`, matchId, events }
}

function side(id: string, players: LivePlayer[], total?: number): LiveSide {
  const sum = players
    .flatMap((entry) => entry.events)
    .reduce((acc, event) => acc + (event.p ?? 0), 0)
  return { id, total: total ?? sum, players }
}

const NAMES = new Map([
  [4216, 'Torschuss'],
  [4294, 'Tor (Stürmer)'],
  [4282, 'Gegentor'],
])

const ofKind = <K extends string>(rows: { kind: string }[], kind: K) =>
  rows.filter((row) => row.kind === kind)

describe('ordering', () => {
  it('runs newest first on ei, not on the minute', () => {
    // A Saturday: m2 kicked off later, so its 10th minute is newer than m1's
    // 80th. `ei` knows; `mt` would put them the other way round.
    const log = buildDuelLog(
      [
        side('a', [player('1', [ev(100, 12, 80)], 'm1')]),
        side('b', [player('2', [ev(200, 12, 10)], 'm2')]),
      ],
      NAMES,
    )
    const events = ofKind(log.rows, 'event') as EventRow[]
    expect(events.map((row) => row.playerId)).toEqual(['2', '1'])
    expect(log.newestSeq).toBe(200)
  })

  it('leaves an entry with no ei out of the rows but not out of the score', () => {
    const log = buildDuelLog(
      [side('a', [player('1', [{ eti: 4216, p: 7, mt: 3 }, ev(10, 5, 4)])])],
      NAMES,
    )
    expect(ofKind(log.rows, 'event')).toHaveLength(1)
    expect(log.baseline).toEqual([7])
  })
})

describe('backwards score derivation', () => {
  it('ends on the header total and subtracts newer points going down', () => {
    const log = buildDuelLog(
      [
        side('a', [player('1', [ev(1, 10, 5), ev(3, 20, 30)])]),
        side('b', [player('2', [ev(2, 15, 20)])]),
      ],
      NAMES,
    )
    const scores = (ofKind(log.rows, 'event') as EventRow[]).map(
      (row) => row.score,
    )
    expect(scores).toEqual([
      [30, 15],
      [10, 15],
      [10, 0],
    ])
    expect(log.baseline).toEqual([0, 0])
  })

  it('counts a reversal in the arithmetic, draws no row for it, and marks what it took back', () => {
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [
            ev(1, 10, 5),
            ev(2, 8, 6),
            // Taken back later, with nothing drawn for it.
            ev(3, -10, 5, { cei: '1', att: 1 }),
          ]),
        ]),
      ],
      NAMES,
    )
    const events = ofKind(log.rows, 'event') as EventRow[]
    expect(events.map((row) => row.seq)).toEqual([2, 1])
    expect(events.find((row) => row.seq === 1)?.isReversed).toBe(true)
    // Total 8: after the +8 the score was 18, the takeback brought it to 8.
    expect(events[0]?.score).toEqual([18])
    expect(log.series.at(-1)?.score).toEqual([8])
  })

  it('puts whatever the header holds that the events do not explain in the baseline', () => {
    // The header already counts 5 points the poll has not brought.
    const log = buildDuelLog(
      [side('a', [player('1', [ev(1, 10, 5)])], 15)],
      NAMES,
    )
    expect((ofKind(log.rows, 'event')[0] as EventRow).score).toEqual([15])
    expect(log.baseline).toEqual([5])
  })
})

describe('lead changes', () => {
  it('marks every flip and every draw, from the same scores as the rows', () => {
    const log = buildDuelLog(
      [
        side('a', [player('1', [ev(1, 10, 5), ev(4, 10, 40)])]),
        side('b', [player('2', [ev(2, 10, 10), ev(3, 5, 20)])]),
      ],
      NAMES,
    )
    const leads = (ofKind(log.rows, 'leadChange') as LeadChangeRow[])
      .reverse()
      .map((row) => [row.leader, row.score])
    expect(leads).toEqual([
      [0, [10, 0]],
      [undefined, [10, 10]],
      [1, [10, 15]],
      [0, [20, 15]],
    ])
  })

  it('sits directly above the row that caused it', () => {
    const log = buildDuelLog(
      [
        side('a', [player('1', [ev(1, 10, 5)])]),
        side('b', [player('2', [ev(2, 20, 10)])]),
      ],
      NAMES,
    )
    expect(log.rows.map((row) => row.kind)).toEqual([
      'leadChange',
      'event',
      'leadChange',
      'event',
    ])
    expect((log.rows[0] as LeadChangeRow).leader).toBe(1)
  })

  it('notices a lead lost to a reversal, which has no row of its own', () => {
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [ev(1, 10, 5), ev(3, -10, 5, { cei: '1', att: 1 })]),
        ]),
        side('b', [player('2', [ev(2, 5, 10)])]),
      ],
      NAMES,
    )
    const newest = log.rows[0] as LeadChangeRow
    expect(newest.kind).toBe('leadChange')
    expect(newest.leader).toBe(1)
    expect(newest.score).toEqual([0, 5])
  })

  it('names nobody when the top is shared', () => {
    expect(leaderOf([3, 3])).toBeUndefined()
    expect(leaderOf([3, 5, 5])).toBeUndefined()
    expect(leaderOf([7, 5, 5])).toBe(0)
    expect(leaderOf([])).toBeUndefined()
  })
})

describe('double-edged rows', () => {
  const goal = ev(50, 80, 73, { eti: 4294, ke: 1 })
  const conceded = ev(51, -5, 73, { eti: 4282 })

  it('draws a goal and the goal it cost the other side as one row', () => {
    const log = buildDuelLog(
      [
        side('a', [player('striker', [goal])]),
        side('b', [
          player('keeper', [conceded]),
          player('defender', [ev(52, -5, 73, { eti: 4282 })]),
        ]),
      ],
      NAMES,
    )
    const rows = ofKind(log.rows, 'doubleEdged') as DoubleEdgedRow[]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.impacts.map((impact) => impact.playerId)).toEqual([
      'striker',
      'keeper',
      'defender',
    ])
    expect(rows[0]?.score).toEqual([80, -10])
    expect(ofKind(log.rows, 'event')).toHaveLength(0)
  })

  it('leaves a goal alone when the concession is in another match or minute', () => {
    const log = buildDuelLog(
      [
        side('a', [player('striker', [goal])]),
        side('b', [
          player('elsewhere', [ev(51, -5, 73, { eti: 4282 })], 'm2'),
          player('later', [ev(60, -5, 80, { eti: 4282 })]),
        ]),
      ],
      NAMES,
    )
    expect(ofKind(log.rows, 'doubleEdged')).toHaveLength(0)
    expect(ofKind(log.rows, 'event')).toHaveLength(3)
  })

  it('keeps one side scoring against itself as two ordinary rows', () => {
    const log = buildDuelLog(
      [side('a', [player('striker', [goal]), player('keeper', [conceded])])],
      NAMES,
    )
    expect(ofKind(log.rows, 'doubleEdged')).toHaveLength(0)
    expect(ofKind(log.rows, 'event')).toHaveLength(2)
  })
})

describe('substitutions and whistles', () => {
  it('draws both substitutions, and what the player leaves on', () => {
    const log = buildDuelLog(
      [
        side('a', [
          player('off', [ev(1, 30, 10), ev(5, 0, 70, { eti: -2, ke: 9 })]),
          player('on', [ev(6, 0, 70, { eti: -1, ke: 8 })]),
        ]),
      ],
      NAMES,
    )
    const subs = ofKind(log.rows, 'substitution') as SubstitutionRow[]
    expect(subs.map((row) => [row.playerId, row.direction])).toEqual([
      ['on', 'in'],
      ['off', 'out'],
    ])
    expect(subs[1]?.points).toBe(30)
  })

  it('sums each side per finished match, after the awards', () => {
    const whistle = { eti: -12, ke: 13, p: 0, mt: 94 }
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [
            ev(1, 40, 10),
            { ...whistle, ei: '9' },
            ev(10, 10, 94, { eti: 4270, att: 2 }),
          ]),
          player('2', [ev(3, 20, 30), { ...whistle, ei: '9' }]),
          player('3', [ev(4, 99, 30)], 'm2'),
        ]),
        side('b', [player('4', [ev(2, -6, 12), { ...whistle, ei: '9' }])]),
      ],
      NAMES,
    )
    const whistles = ofKind(log.rows, 'whistle') as WhistleRow[]
    expect(whistles).toHaveLength(1)
    expect(whistles[0]?.taken).toEqual([70, -6])
    expect(whistles[0]?.seq).toBe(10)
    expect(log.rows[0]?.kind).toBe('whistle')
  })

  it('reports nothing for a side with nobody in the match', () => {
    const log = buildDuelLog(
      [
        side('a', [player('1', [ev(1, 4, 1), { ei: '9', ke: 13, p: 0 }])]),
        side('b', [player('2', [ev(2, 4, 1)], 'm2')]),
      ],
      NAMES,
    )
    const whistle = ofKind(log.rows, 'whistle')[0] as WhistleRow
    expect(whistle.taken).toEqual([4, undefined])
  })
})

describe('since the last visit', () => {
  const log = buildDuelLog(
    [
      side('a', [player('1', [ev(1, 10, 5), ev(3, 20, 30)])]),
      side('b', [
        player('2', [ev(2, 15, 20), ev(4, 7, 40), ev(5, -2, 41, { cei: '4' })]),
      ]),
    ],
    NAMES,
  )

  it('splits at the newest row seen and adds up what came since', () => {
    const since = sinceLastVisit(log, 2)
    expect(since?.swing).toEqual([20, 5])
    // Everything above the divider is newer than the marker.
    expect(log.rows.slice(0, since?.index).every((row) => row.seq > 2)).toBe(
      true,
    )
    expect(log.rows[since?.index ?? 0]?.seq).toBeLessThanOrEqual(2)
  })

  it('says nothing on a first visit or with nothing new', () => {
    expect(sinceLastVisit(log, undefined)).toBeUndefined()
    expect(sinceLastVisit(log, 5)).toBeUndefined()
  })

  it('puts the divider at the bottom when everything is new', () => {
    const since = sinceLastVisit(log, 0)
    expect(since?.index).toBe(log.rows.length)
    expect(since?.swing).toEqual([30, 20])
  })
})

describe('a captured payload', () => {
  // Baku, matchday 2, settled: 129 entries, five reversal pairs, `p: 239`.
  const center = BAKU as unknown as PlayerCenterResponse

  it('starts from zero and ends on the total, reversals and all', () => {
    const log = buildDuelLog(
      [
        {
          id: 'a',
          total: center.p ?? 0,
          players: [
            {
              id: center.i,
              name: 'Baku',
              matchId: String(center.mi),
              events: center.events ?? [],
            },
          ],
        },
      ],
      undefined,
    )
    expect(log.baseline).toEqual([0])
    expect(log.series.at(-1)?.score).toEqual([239])
    const goal = log.rows.find(
      (row): row is EventRow =>
        row.kind === 'event' && row.highlight === 'goal',
    )
    expect(goal?.points).toBe(100)
    expect(ofKind(log.rows, 'whistle')).toHaveLength(1)
  })
})

describe('player totals', () => {
  it('carries what the player stands on after each action, reversals included', () => {
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [
            ev(1, 10, 5),
            ev(3, 20, 30),
            // Takes the first back: no row, but his total drops by 10.
            ev(4, -10, 30, { cei: '1' }),
            ev(5, 6, 40),
          ]),
        ]),
        side('b', [player('2', [ev(2, 15, 20)])]),
      ],
      NAMES,
    )
    const events = ofKind(log.rows, 'event') as EventRow[]
    const totals = new Map(events.map((row) => [row.seq, row.playerTotal]))
    expect(totals.get(1)).toBe(10)
    expect(totals.get(2)).toBe(15)
    expect(totals.get(3)).toBe(30)
    expect(totals.get(5)).toBe(26)
  })

  it('gives each impact of a double-edged row its own player total', () => {
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [ev(1, 4, 10), ev(5, 80, 60, { eti: 4294, ke: 1 })]),
        ]),
        side('b', [player('2', [ev(2, 8, 12), ev(6, -5, 60, { eti: 4282 })])]),
      ],
      NAMES,
    )
    const [double] = ofKind(log.rows, 'doubleEdged') as DoubleEdgedRow[]
    expect(double?.impacts.map((impact) => impact.playerTotal)).toEqual([84, 3])
  })
})

/**
 * The [manager matchday page](../../pages/ManagerMatchdayPage.tsx)'s Live tab
 * runs the same log over **one** side. Nothing in the arithmetic assumes two,
 * and these hold it to that.
 */
describe('one side', () => {
  it('scores, whistles and catches up without a second side', () => {
    const whistle = { eti: -12, ke: 13, p: 0, mt: 94 }
    const log = buildDuelLog(
      [
        side('a', [
          player('1', [ev(1, 10, 5), ev(3, 20, 30), { ...whistle, ei: '9' }]),
          player('2', [ev(2, -4, 12), { ...whistle, ei: '9' }]),
        ]),
      ],
      NAMES,
    )

    expect(log.series.at(-1)?.score).toEqual([26])
    expect(log.rows.every((row) => row.score.length === 1)).toBe(true)
    const [end] = ofKind(log.rows, 'whistle') as WhistleRow[]
    expect(end?.taken).toEqual([26])
    expect(sinceLastVisit(log, 1)?.swing).toEqual([16])
  })

  it('never reports a lead change — a single side is always ahead', () => {
    const log = buildDuelLog(
      [side('a', [player('1', [ev(1, 10, 5), ev(2, -30, 8), ev(3, 40, 9)])])],
      NAMES,
    )
    expect(ofKind(log.rows, 'leadChange')).toHaveLength(0)
    expect(leaderOf([0])).toBe(0)
  })
})
