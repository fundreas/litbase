import { describe, expect, it } from 'vitest'

import { assemble, type AssembleArgs } from '@/api/hooks/useVorgluehen'
import type { ManagerTransferEntry, RankingResponse } from '@/api/types'

/**
 * The one piece of the Vorglühen fan-out with logic in it that the builders'
 * tests cannot reach: which deals count as **since the last whistle**.
 */

function args(overrides: Partial<AssembleArgs> = {}): AssembleArgs {
  const standings = {
    us: [
      { i: 'm1', n: 'Anna', sp: 900, spl: 1, tv: 1, lp: [] },
      { i: 'm2', n: 'Bert', sp: 800, spl: 2, tv: 1, lp: [] },
    ],
  } as unknown as RankingResponse
  return {
    day: 12,
    leagueId: 'l1',
    viewerId: 'm1',
    isDuelMode: false,
    isLive: false,
    kickoff: undefined,
    standings,
    managerIds: ['m1', 'm2'],
    squads: [undefined, undefined],
    seasons: [undefined, undefined],
    careerIds: [],
    careers: [],
    teams: undefined,
    table: undefined,
    fixtures: undefined,
    pointcast: undefined,
    market: undefined,
    transferWindowFrom: '2026-11-29T16:30:00Z',
    transferLogs: [undefined, undefined],
    duelDays: [],
    duelData: [],
    ownGuesses: {},
    ...overrides,
  }
}

function deal(
  tty: number,
  pi: string,
  trp: number,
  dt: string,
): ManagerTransferEntry {
  return { pi, pn: `Spieler ${pi}`, tty, trp, dt }
}

describe('assemble — the transfer window', () => {
  const log = {
    u: 'm1',
    it: [
      // Bought weeks ago: the feed used to report him as new.
      deal(1, 'old', 9_000_000, '2026-10-20T10:00:00Z'),
      deal(1, 'new', 4_000_000, '2026-12-01T10:00:00Z'),
      deal(2, 'old', 12_000_000, '2026-12-02T10:00:00Z'),
      deal(2, 'starter', 3_000_000, '2026-12-03T10:00:00Z'),
    ],
  }

  it('keeps only deals after the previous matchday’s last kick-off', () => {
    const input = assemble(args({ transferLogs: [log, undefined] }))

    expect(input.arrivals.map((entry) => entry.playerId)).toEqual(['new'])
    expect(input.arrivals[0]?.managerId).toBe('m1')
    expect(input.departures.map((entry) => entry.playerId)).toEqual([
      'starter',
      'old',
    ])
  })

  it('closes a sale against the manager’s own purchase', () => {
    const input = assemble(args({ transferLogs: [log, undefined] }))
    const sale = input.departures.find((entry) => entry.playerId === 'old')
    expect(sale?.boughtFor).toBe(9_000_000)
    // Dealt out at league start: never bought, so no price to close against.
    expect(
      input.departures.find((entry) => entry.playerId === 'starter')?.boughtFor,
    ).toBeUndefined()
  })

  it('has no window on matchday 1', () => {
    const input = assemble(
      args({ day: 1, transferWindowFrom: undefined, transferLogs: [log] }),
    )
    expect(input.arrivals).toEqual([])
    expect(input.departures).toEqual([])
    expect(input.transferWindowFrom).toBeUndefined()
  })
})

describe('assemble — duel history', () => {
  it('carries real past pairings in a duel league', () => {
    const day = {
      us: [
        { i: 'm1', n: 'Anna', mdp: 400, hhoui: 'm2' },
        { i: 'm2', n: 'Bert', mdp: 300, hhoui: 'm1' },
      ],
    } as unknown as RankingResponse
    const input = assemble(
      args({ isDuelMode: true, duelDays: [11], duelData: [day] }),
    )
    expect(input.duelHistory?.[0]?.byManagerId.get('m1')).toEqual({
      points: 400,
      opponentId: 'm2',
    })
  })

  it('fetches none in a classic league', () => {
    expect(assemble(args()).duelHistory).toBeUndefined()
  })
})
