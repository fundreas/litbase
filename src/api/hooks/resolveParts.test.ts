import { describe, expect, it } from 'vitest'

import { resolveParts } from '@/api/hooks/useMatchLineup'
import type { MatchDetail, MatchPlayer, MatchTeam } from '@/api/models'

const HOME: MatchTeam = { id: '1', name: 'Heim', symbol: 'HEI' }
const AWAY: MatchTeam = { id: '2', name: 'Gast', symbol: 'GAS' }

const player = (id: string, name: string, teamId: string): MatchPlayer => ({
  id,
  name,
  teamId,
})

function detail(overrides: Partial<MatchDetail>): MatchDetail {
  return {
    home: HOME,
    away: AWAY,
    minute: 90,
    isFinished: true,
    isLineupOfficial: true,
    home11: {
      team: HOME,
      starters: [player('a', 'Anton', '1'), player('b', 'Brandt', '1')],
      substitutes: [player('c', 'Can', '1'), player('d', 'Duranville', '1')],
    },
    away11: { team: AWAY, starters: [], substitutes: [] },
    events: [
      {
        kind: 'substitution',
        minute: 67,
        teamId: '1',
        playerId: 'c',
        playerName: 'Can',
        relatedName: 'Brandt',
        swap: 'in',
      },
    ],
    eventsByPlayerId: new Map(),
    ...overrides,
  }
}

describe('resolveParts', () => {
  it('credits a finished match by the substitution minute', () => {
    const parts = resolveParts(detail({}))

    expect(parts.get('a')).toEqual({
      part: 'started',
      minutes: 90,
      isOver: true,
    })
    expect(parts.get('b')).toEqual({
      part: 'substitutedOff',
      minutes: 67,
      isOver: true,
    })
    expect(parts.get('c')).toEqual({
      part: 'substitutedIn',
      minutes: 23,
      isOver: true,
    })
    expect(parts.get('d')).toEqual({ part: 'benched', isOver: true })
  })

  it('never credits less than a minute, nor more than ninety', () => {
    const late = detail({})
    late.events = [{ ...late.events[0]!, minute: 93 }]
    const parts = resolveParts(late)

    expect(parts.get('c')?.minutes).toBe(1)
    expect(parts.get('b')?.minutes).toBe(90)
  })

  it('credits a running match up to the minute it has reached', () => {
    const parts = resolveParts(detail({ isFinished: false, minute: 70 }))

    expect(parts.get('a')).toEqual({
      part: 'started',
      minutes: 70,
      isOver: false,
    })
    expect(parts.get('c')?.minutes).toBe(3)
  })

  it('is empty without lineups', () => {
    const none = detail({
      home11: { team: HOME, starters: [], substitutes: [] },
    })
    expect(resolveParts(none).size).toBe(0)
  })
})
