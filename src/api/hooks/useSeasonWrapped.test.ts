import { describe, expect, it } from 'vitest'

import {
  acquisitionOf,
  assembleWrapped,
  grantedSaleEntries,
  mvpsOf,
  type AssembleWrappedArgs,
} from '@/api/hooks/useSeasonWrapped'
import type {
  ManagerTransfersResponse,
  PlayerCenterResponse,
  RankingResponse,
  RankingUser,
  TeamcenterResponse,
} from '@/api/types'

/**
 * The wire → the wrapped's input. The fan-out itself is React Query; what
 * can go wrong silently is the mapping, so that is what is pinned here.
 */

const NAMES = new Map<number, string>([
  [1, 'Goal (Striker)'],
  [2, 'Foul committed'],
  [-1, 'Eingewechselt'],
  [-3, 'Starting 11'],
  [-2, 'Ausgewechselt'],
])

function user(id: string, extra: Partial<RankingUser> = {}): RankingUser {
  return {
    i: id,
    n: id.toUpperCase(),
    sp: 100,
    spl: 1,
    mdp: 50,
    mdpl: 1,
    tv: 1,
    ...extra,
  }
}

function args(
  overrides: Partial<AssembleWrappedArgs> = {},
): AssembleWrappedArgs {
  const standings: Record<number, RankingResponse> = {
    // Matchday 1: before the league existed — no `sp` for anybody.
    1: {
      ti: 'L',
      cpi: '1',
      us: [
        { ...user('a'), sp: undefined as unknown as number },
        { ...user('b'), sp: undefined as unknown as number },
      ],
    },
    // Matchday 2: only `a` had joined.
    2: {
      ti: 'L',
      cpi: '1',
      us: [
        user('a', { mdp: 70 }),
        { ...user('b'), sp: undefined as unknown as number },
      ],
    },
    3: { ti: 'L', cpi: '1', us: [user('a'), user('b', { mdp: 20 })] },
  }
  const squads: Record<string, TeamcenterResponse> = {
    'a-2': {
      lp: [
        { i: 'p1', n: 'Kane', tid: '1', p: 40, pos: 4 },
        { i: 'p2', n: 'Joker', tid: '1', p: 0 },
      ],
      nlp: [{ i: 'p3', n: 'Bank', tid: '2', p: 7 }],
    },
    'a-3': { lp: [{ i: 'p1', n: 'Kane', tid: '1', p: 10, pos: 4 }] },
    'b-3': { lp: [{ i: 'p4', n: 'Neu', tid: '2', p: 20 }] },
  }
  const breakdowns: Record<string, PlayerCenterResponse> = {
    'p1-2': {
      i: 'p1',
      n: 'Kane',
      events: [
        { eti: -3, p: 0, mt: 0 },
        { eti: 1, p: 30, mt: 10, ei: '1' },
        { eti: 1, p: 30, mt: 50, ei: '2' },
        { eti: 2, p: -5, mt: 60, ei: '3' },
        { eti: -2, p: 0, mt: 75 },
      ],
    } as PlayerCenterResponse,
    'p2-2': {
      i: 'p2',
      n: 'Joker',
      events: [{ eti: -1, p: 0, mt: 80 }],
    } as PlayerCenterResponse,
  }
  const logs: Record<string, ManagerTransfersResponse> = {
    a: {
      u: 'a',
      it: [
        {
          pi: 'p1',
          pn: 'Kane',
          tty: 1,
          trp: 5_000_000,
          dt: '2026-08-01T10:00:00Z',
        },
        {
          pi: 'p9',
          pn: 'Spät',
          tty: 1,
          trp: 1_000_000,
          dt: '2026-12-31T10:00:00Z',
        },
      ],
    },
  }
  return {
    upToDay: 3,
    leagueId: 'l',
    viewerId: 'a',
    isDuelMode: false,
    days: [1, 2, 3],
    kickoffs: new Map([[2, '2026-09-01T13:30:00Z']]),
    managerIds: ['a', 'b'],
    present: [
      { day: 2, managerId: 'a' },
      { day: 3, managerId: 'a' },
      { day: 3, managerId: 'b' },
    ],
    standing: (day) => standings[day],
    squad: (managerId, day) => squads[`${managerId}-${String(day)}`],
    breakdown: (playerId, day) => breakdowns[`${playerId}-${String(day)}`],
    events: () => undefined,
    file: () => undefined,
    ownership: () => undefined,
    transferLog: (managerId) => logs[managerId],
    marketValues: () => undefined,
    currentSquad: () => undefined,
    eventNames: NAMES,
    teams: new Map(),
    seasonStart: '2026-07-01T00:00:00Z',
    cutoff: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('assembleWrapped', () => {
  const input = assembleWrapped(args())

  it('skips a matchday before the league existed, and a manager before they joined', () => {
    expect(input.days.map((day) => day.day)).toEqual([2, 3])
    expect([...(input.days[0]?.squads.keys() ?? [])]).toEqual(['a'])
    expect(input.days[0]?.table.map((line) => line.managerId)).toEqual(['a'])
    expect([...(input.days[1]?.squads.keys() ?? [])]).toEqual(['a', 'b'])
  })

  it('counts the breakdown, and reads minutes off the substitutions', () => {
    const kane = input.days[0]?.squads.get('a')?.fielded[0]
    expect(kane?.counts).toEqual({ goal: 2, foul: 1 })
    expect(kane?.minutes).toBe(75)
    expect(kane?.didPlay).toBe(true)
    expect(kane?.position).toBe('fwd')

    const joker = input.days[0]?.squads.get('a')?.fielded[1]
    expect(joker?.minutes).toBe(10)
    expect(joker?.didPlay).toBe(true)
  })

  it('prefers the pointcast minutes where the file has the player', () => {
    const timed = assembleWrapped(
      args({
        file: (day) =>
          day === 2
            ? {
                day: 2,
                players: [],
                byPosition: {
                  gk: [],
                  def: [],
                  mid: [
                    {
                      id: 'p3',
                      lastName: 'Bank',
                      teamId: '2',
                      position: 'mid',
                      points: 7,
                      minutesPlayed: 12,
                      goals: 0,
                      assists: 0,
                      isInjured: false,
                    },
                  ],
                  fwd: [
                    {
                      id: 'p1',
                      lastName: 'Kane',
                      teamId: '1',
                      position: 'fwd',
                      points: 40,
                      minutesPlayed: 93,
                      goals: 0,
                      assists: 0,
                      isInjured: false,
                    },
                  ],
                },
              }
            : undefined,
      }),
    )
    const own = timed.days[0]?.squads.get('a')
    expect(own?.fielded[0]?.minutes).toBe(93)
    // A bench player gets his position from the file, but no minutes: only
    // the eleven counts.
    expect(own?.bench[0]?.position).toBe('mid')
    expect(own?.bench[0]?.minutes).toBeUndefined()
  })

  it('reads a matchday off its events file, and only the correction off the breakdown', () => {
    const fromFile = assembleWrapped(
      args({
        // Counted twice over if the breakdown's actions leaked into the counts.
        breakdown: (playerId, day) =>
          playerId === 'p1' && day === 2
            ? ({
                i: 'p1',
                n: 'Kane',
                events: [
                  { eti: 1, p: 30, mt: 10, ei: '1' },
                  { eti: 1, p: 30, mt: 50, ei: '2' },
                  { eti: 2, p: -5, mt: 60, ei: '3', att: 3 },
                  { eti: 2, p: -3, mt: 70, ei: '4', att: 3 },
                ],
              } as PlayerCenterResponse)
            : undefined,
        events: (day) =>
          day === 2
            ? {
                day: 2,
                isFinal: true,
                players: new Map([
                  [
                    'p1',
                    {
                      teamId: '1',
                      points: 40,
                      minutes: 88,
                      started: true,
                      cameOn: false,
                      counts: new Map([
                        [1, 2],
                        [2, 3],
                        [999, 5],
                      ]),
                    },
                  ],
                ]),
              }
            : undefined,
        days: [1, 2],
        present: [{ day: 2, managerId: 'a' }],
      }),
    )
    const own = fromFile.days[0]?.squads.get('a')
    expect(own?.fielded[0]?.counts).toEqual({ goal: 2, foul: 3 })
    expect(own?.fielded[0]?.minutes).toBe(88)
    // What Kickbase decided after the whistle, net.
    expect(own?.fielded[0]?.correction).toBe(-8)
    // No breakdown, or none after the whistle: no correction at all.
    expect(own?.fielded[1]?.correction).toBeUndefined()
    expect(own?.fielded[0]?.didPlay).toBe(true)
    // Not in the file: he was not on the pitch.
    expect(own?.fielded[1]?.hasBreakdown).toBe(true)
    expect(own?.fielded[1]?.didPlay).toBe(false)
    expect(own?.fielded[1]?.minutes).toBe(0)
    expect(own?.fielded[1]?.counts).toEqual({})
  })

  it('prices a sold starting-squad player at his value on the day he was dealt out', () => {
    const granted = assembleWrapped(
      args({
        transferLog: (managerId) =>
          managerId === 'b'
            ? {
                u: 'b',
                it: [
                  {
                    pi: 'p7',
                    pn: 'Startelf',
                    tty: 2,
                    trp: 9_000_000,
                    dt: '2026-08-20T10:00:00Z',
                  },
                ],
              }
            : undefined,
        ownership: (playerId) =>
          playerId === 'p7'
            ? {
                it: [
                  { u: 'b', dt: '2026-08-11T09:00:00Z', trp: 0, t: 0 },
                  { dt: '2026-08-20T10:00:00Z', trp: 9_000_000, t: 2 },
                ],
              }
            : undefined,
        marketValues: (playerId) =>
          playerId === 'p7'
            ? {
                days: [
                  {
                    timestamp: Date.parse('2026-08-05'),
                    date: '2026-08-05',
                    value: 4_000_000,
                    change: undefined,
                  },
                  {
                    timestamp: Date.parse('2026-08-19'),
                    date: '2026-08-19',
                    value: 8_000_000,
                    change: undefined,
                  },
                ],
              }
            : undefined,
      }),
    )
    expect(granted.deals).toEqual([
      expect.objectContaining({
        playerId: 'p7',
        direction: 'bought',
        isGranted: true,
        price: 4_000_000,
        at: '2026-08-11T09:00:00Z',
      }),
      expect.objectContaining({ playerId: 'p7', direction: 'sold' }),
    ])
  })

  it('names the matchday MVP off the ranking file, ties together', () => {
    const row = (id: string, points: number) => ({
      id,
      lastName: id,
      teamId: '1',
      position: 'mid' as const,
      points,
      minutesPlayed: 90,
      goals: 0,
      assists: 0,
      isInjured: false,
    })
    expect(mvpsOf(undefined)).toEqual([])
    expect(
      mvpsOf({
        day: 2,
        players: [row('a', 250)],
        byPosition: {
          gk: [],
          def: [row('b', 250)],
          mid: [row('a', 250), row('c', 249)],
          fwd: [],
        },
      }).map((mvp) => mvp.id),
    ).toEqual(['a', 'b'])
  })

  it('walks the log as a timeline: one purchase explains one sale', () => {
    const entry = (tty: number, dt: string, pi = 'p7') => ({
      pi,
      pn: pi,
      tty,
      trp: 1,
      dt,
    })
    const unexplained = grantedSaleEntries(
      {
        it: [
          // Dealt out, sold; bought back and sold; sold a third time with no
          // purchase in the log; and an ordinary buy and sale beside it.
          entry(2, '2026-08-20T10:00:00Z'),
          entry(1, '2026-09-01T10:00:00Z'),
          entry(2, '2026-09-09T10:00:00Z'),
          entry(2, '2026-10-09T10:00:00Z'),
          entry(1, '2026-09-02T10:00:00Z', 'p8'),
          entry(2, '2026-09-03T10:00:00Z', 'p8'),
        ],
      },
      undefined,
      undefined,
    )
    expect(
      unexplained.map(({ sale, previousSaleAt }) => [sale.dt, previousSaleAt]),
    ).toEqual([
      ['2026-08-20T10:00:00Z', undefined],
      ['2026-10-09T10:00:00Z', '2026-09-09T10:00:00Z'],
    ])
  })

  it('reads how a sold player was come by off his own history', () => {
    const history = {
      it: [
        { u: 'x', dt: '2026-08-01T00:00:00Z', trp: 0, t: 0 },
        { dt: '2026-08-02T00:00:00Z', trp: 0, t: 3 },
        { u: 'b', dt: '2026-08-11T09:00:00Z', trp: 0, t: 0 },
        { dt: '2026-08-20T10:00:00Z', trp: 9, t: 2 },
        { u: 'b', dt: '2026-09-01T10:00:00Z', trp: 5_000_000, t: 2 },
        { dt: '2026-09-09T10:00:00Z', trp: 4_000_000, t: 2 },
      ],
    }
    // Dealt out, then sold: the starting squad.
    expect(acquisitionOf(history, 'b', '2026-08-20T10:00:00Z')).toEqual({
      kind: 'granted',
      at: '2026-08-11T09:00:00Z',
    })
    // Bought back and sold again: the fee, not the day he joined.
    expect(acquisitionOf(history, 'b', '2026-09-09T10:00:00Z')).toEqual({
      kind: 'bought',
      at: '2026-09-01T10:00:00Z',
      price: 5_000_000,
    })
    // What he received before his previous sale went with that sale.
    expect(
      acquisitionOf(
        history,
        'b',
        '2026-10-09T10:00:00Z',
        '2026-09-09T10:00:00Z',
      ),
    ).toBeUndefined()
    // A manager the history never names is not priced against a guess.
    expect(acquisitionOf(history, 'c', '2026-09-09T10:00:00Z')).toBeUndefined()
  })

  it('keeps the matchday points as settled, and the deals up to the cutoff', () => {
    expect(input.days[0]?.squads.get('a')?.points).toBe(70)
    expect(input.deals.map((deal) => deal.playerId)).toEqual(['p1'])
    expect(input.hasDeals).toBe(true)
    expect(input.managers.find((manager) => manager.id === 'a')?.isViewer).toBe(
      true,
    )
  })
})
