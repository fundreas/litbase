import { describe, expect, it } from 'vitest'

import BUNDLE from '../../../test-data/time-machine/matchday-12.json'
import { mapDuels, mapStandings } from '@/api/hooks/useDuels'
import type { RankingResponse } from '@/api/types'

/**
 * The matchday ranking in a league **without duels** — the
 * [Matchcenter](../../pages/MatchcenterPage.tsx)'s only view there.
 *
 * Held to the matchday-12 capture (see `test-data/time-machine/README.md`):
 * a five-manager league that plays no duels, read with `?dayNumber=12` after
 * the matchday had settled. What the page relies on is that the response is
 * that matchday's — `mdp` and `mdpl` per manager — with no duel field at all.
 */
const ranking12 = (BUNDLE as Record<string, unknown>)[
  'get /v4/leagues/90000001/ranking?dayNumber=12'
] as RankingResponse

describe('mapStandings in a league without duels', () => {
  const standings = mapStandings(ranking12, 12)

  it('says the league plays no duels', () => {
    expect(standings.isDuelMode).toBe(false)
  })

  it('ranks every manager by that matchday’s points, best first', () => {
    const points = standings.managers.map((manager) => manager.matchdayPoints)
    expect(standings.managers).toHaveLength(ranking12.us?.length ?? 0)
    expect(points).toEqual([...points].sort((a, b) => b - a))
    expect(points.some((value) => value > 0)).toBe(true)
  })

  it("carries Kickbase's own matchday placement once the day is scored", () => {
    expect(
      standings.managers.every((manager) => manager.matchdayPlacement > 0),
    ).toBe(true)
  })

  it('names no opponent and earns no duel points', () => {
    for (const manager of standings.managers) {
      expect(manager.duelOpponentId).toBeUndefined()
      expect(manager.duelPlacement).toBeUndefined()
    }
  })
})

describe('mapDuels in a league without duels', () => {
  it('pairs nobody', () => {
    const duels = mapDuels(ranking12, 12)
    expect(duels.isDuelMode).toBe(false)
    expect(duels.duels).toHaveLength(0)
  })
})
