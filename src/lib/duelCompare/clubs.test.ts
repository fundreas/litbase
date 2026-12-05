import { describe, expect, it } from 'vitest'

import { clubClashes, clubStacks } from '@/lib/duelCompare/clubs'
import { inMatch, match, pair, player, roster } from '@/lib/duelCompare/fixture'

/**
 * *Vereins-Duell* — the matches both managers are in, and the clubs each has
 * stacked. See [`clubs.ts`](./clubs.ts).
 */

describe('clubClashes', () => {
  it('keeps only the matches both managers field somebody in', () => {
    const left = roster([
      inMatch('m1', { name: 'Kane', points: 215 }),
      inMatch('m1', { name: 'Sané', points: 12 }),
      inMatch('m2', { name: 'Tah' }),
    ])
    const right = roster([
      inMatch('m1', { name: 'Guirassy', points: 76 }),
      inMatch('m3', { name: 'Olise' }),
    ])

    const clashes = clubClashes(pair(left, right), [match('m1')])

    expect(clashes).toHaveLength(1)
    expect(clashes[0]?.matchId).toBe('m1')
    // Best first on both sides.
    expect(clashes[0]?.players[0].map((entry) => entry.name)).toEqual([
      'Kane',
      'Sané',
    ])
    expect(clashes[0]?.players[1].map((entry) => entry.name)).toEqual([
      'Guirassy',
    ])
    expect(clashes[0]?.match?.home.symbol).toBe('FCB')
  })

  it('still names the clash when the fixture list is not in yet', () => {
    const clashes = clubClashes(
      pair(roster([inMatch('m1')]), roster([inMatch('m1')])),
      undefined,
    )

    expect(clashes).toHaveLength(1)
    expect(clashes[0]?.match).toBeUndefined()
  })

  it('ignores the bench — a substitute clashes with nobody', () => {
    const left = roster([], [inMatch('m1', { status: 'bench' })])
    const right = roster([inMatch('m1')])

    expect(clubClashes(pair(left, right), [match('m1')])).toEqual([])
  })

  it('orders by kick-off', () => {
    const early = match('early', { kickoff: '2026-09-04T18:30:00Z' })
    const late = match('late', { kickoff: '2026-09-06T15:30:00Z' })
    const both = roster([inMatch('late'), inMatch('early')])

    const clashes = clubClashes(pair(both, both), [late, early])
    expect(clashes.map((clash) => clash.matchId)).toEqual(['early', 'late'])
  })
})

describe('clubStacks', () => {
  it('counts the fielded players per club, biggest first', () => {
    const side = roster([
      player({ teamId: 't1' }),
      player({ teamId: 't1' }),
      player({ teamId: 't1' }),
      player({ teamId: 't2' }),
      player({ teamId: 't2' }),
      player({ teamId: 't3' }),
    ])

    const stacks = clubStacks(side, [match('m1')])

    expect(stacks.map((stack) => [stack.teamId, stack.count])).toEqual([
      ['t1', 3],
      ['t2', 2],
    ])
    expect(stacks[0]?.team?.name).toBe('Bayern')
  })

  it('keeps a club the fixture list cannot name', () => {
    const side = roster([player({ teamId: 'tX' }), player({ teamId: 'tX' })])
    const stacks = clubStacks(side, [])

    expect(stacks[0]).toMatchObject({ teamId: 'tX', count: 2 })
    expect(stacks[0]?.team).toBeUndefined()
  })
})
