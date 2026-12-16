import { describe, expect, it } from 'vitest'

import { toMatchdayEvents } from '@/api/hooks/usePointcastEvents'
import { toPlayerMatchBreakdown } from '@/api/hooks/usePlayerMatchEvents'
import type { PlayerCenterResponse } from '@/api/types'

describe('toMatchdayEvents', () => {
  const file = {
    apiVersion: 'v1',
    matchday: 3,
    final: true,
    eventFields: ['count', 'points'],
    players: {
      '237': {
        teamId: '2',
        matchId: '11914',
        points: 145,
        minutes: 95,
        started: true,
        cameOn: false,
        leftAt: null,
        events: { '4006': [2, 20], '4240': [18, -18] },
      },
      '49': {
        teamId: '5',
        points: 3,
        minutes: 20,
        started: false,
        cameOn: true,
        leftAt: 88,
        events: {},
      },
    },
  }

  it('maps the players and their counts', () => {
    const mapped = toMatchdayEvents(file, 3)
    expect(mapped?.isFinal).toBe(true)
    expect(mapped?.day).toBe(3)
    const first = mapped?.players.get('237')
    expect([...(first?.counts ?? [])]).toEqual([
      [4006, 2],
      [4240, 18],
    ])
    expect(first?.minutes).toBe(95)
    expect(first?.leftAt).toBeUndefined()
    expect(mapped?.players.get('49')?.leftAt).toBe(88)
    expect(mapped?.players.get('49')?.cameOn).toBe(true)
  })

  it('finds the count by name, wherever a later version puts it', () => {
    const moved = {
      ...file,
      eventFields: ['points', 'count', 'extra'],
      players: { '1': { events: { '7': [20, 2, 0] } } },
    }
    expect(toMatchdayEvents(moved, 3)?.players.get('1')?.counts.get(7)).toBe(2)
  })

  it('is null for anything that is not an events file', () => {
    expect(toMatchdayEvents('<!doctype html>', 3)).toBeNull()
    expect(toMatchdayEvents({ players: {} }, 3)).toBeNull()
  })
})

describe('toPlayerMatchBreakdown, chained reversals', () => {
  it('keeps the re-award of an action that was awarded, withdrawn and awarded again', () => {
    const raw = {
      i: 'p',
      n: 'P',
      p: 3,
      events: [
        { eti: 5, p: 3, mt: 10, ei: '3', cei: '2' },
        { eti: 5, p: -3, mt: 10, ei: '2', cei: '1' },
        { eti: 5, p: 3, mt: 10, ei: '1' },
      ],
    } as PlayerCenterResponse
    const breakdown = toPlayerMatchBreakdown(raw, undefined)
    expect(breakdown.events.map((event) => event.id)).toEqual(['3'])
    expect(breakdown.revisions).toBe(1)
  })
})
