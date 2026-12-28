import { describe, expect, it } from 'vitest'

import type { MatchdayStandings, RankedManager } from '@/api/models'
import {
  managerDuelOn,
  matchdayPlacementAt,
  matchdayPlacementOf,
} from '@/lib/managerMatchday'

function manager(
  id: string,
  matchdayPoints: number,
  extra: Partial<RankedManager> = {},
): RankedManager {
  return {
    id,
    name: `Manager ${id}`,
    seasonPoints: 0,
    seasonPlacement: 1,
    matchdayPoints,
    matchdayPlacement: 0,
    teamValue: 0,
    placementChange: 0,
    lineupPlayerIds: [],
    isAdmin: false,
    titles: 0,
    ...extra,
  }
}

const byId = (...managers: RankedManager[]) =>
  new Map(managers.map((entry) => [entry.id, entry]))

describe('matchdayPlacementOf', () => {
  const standings: MatchdayStandings = {
    day: 12,
    isDuelMode: false,
    managers: [
      manager('a', 90, { matchdayPlacement: 1 }),
      manager('b', 80, { matchdayPlacement: 2 }),
      manager('c', 80, { matchdayPlacement: 2 }),
    ],
  }

  it("prefers Kickbase's placement, so a tie is shared", () => {
    expect(matchdayPlacementOf(standings, 'c')).toBe(2)
  })

  it('falls back to the list position while mdpl reads 0', () => {
    expect(matchdayPlacementAt(manager('x', 0), 4)).toBe(5)
  })

  it('knows nothing of a manager the standings do not list', () => {
    expect(matchdayPlacementOf(standings, 'z')).toBeUndefined()
    expect(matchdayPlacementOf(undefined, 'a')).toBeUndefined()
  })
})

describe('managerDuelOn', () => {
  const own = manager('a', 70, { duelOpponentId: 'b' })
  const opponent = manager('b', 50, { duelOpponentId: 'a' })
  const all = byId(own, opponent)

  it('is the scoreline from this manager’s side, with a result once finished', () => {
    expect(
      managerDuelOn({
        manager: own,
        standingsById: all,
        day: 12,
        state: 'finished',
        isDuelMode: true,
      }),
    ).toEqual({
      day: 12,
      opponent,
      ownPoints: 70,
      opponentPoints: 50,
      result: 'won',
      isLive: false,
    })
  })

  it('claims no result while the matchday runs', () => {
    const duel = managerDuelOn({
      manager: own,
      standingsById: all,
      day: 12,
      state: 'live',
      isDuelMode: true,
    })
    expect(duel?.result).toBeUndefined()
    expect(duel?.isLive).toBe(true)
  })

  it('is nothing outside a duel league', () => {
    expect(
      managerDuelOn({
        manager: own,
        standingsById: all,
        day: 12,
        state: 'finished',
        isDuelMode: false,
      }),
    ).toBeUndefined()
  })

  it('is nothing for a manager the matchday left without an opponent', () => {
    const alone = manager('c', 40)
    const missing = manager('d', 40, { duelOpponentId: 'gone' })
    for (const entry of [alone, missing]) {
      expect(
        managerDuelOn({
          manager: entry,
          standingsById: byId(alone, missing),
          day: 12,
          state: 'finished',
          isDuelMode: true,
        }),
      ).toBeUndefined()
    }
  })
})
