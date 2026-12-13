import { describe, expect, it } from 'vitest'

import { isPolled } from '@/api/hooks/useLiveEvents'
import type { PlayerCenterEvent, PlayerCenterResponse } from '@/api/types'

/** The poll policy of the live logs: only the players on the pitch. */

const KICKOFF = '2026-12-12T15:30:00Z'
const NOW = Date.parse('2026-12-12T16:15:00Z')

const payload = (events: PlayerCenterEvent[]): PlayerCenterResponse =>
  ({ events }) as PlayerCenterResponse

const shot: PlayerCenterEvent = { ei: '10', eti: 4216, p: 5, mt: 12 }
const subOff: PlayerCenterEvent = { ei: '20', eti: -2, ke: 9, p: 0, mt: 60 }
const subOn: PlayerCenterEvent = { ei: '15', eti: -1, ke: 8, p: 0, mt: 46 }
const whistle: PlayerCenterEvent = { ei: '30', eti: -12, ke: 13, p: 0, mt: 94 }

const running = { state: 'running' as const, kickoff: KICKOFF, isOnPitch: true }

describe('isPolled', () => {
  it('polls a player on the pitch of a running match', () => {
    expect(isPolled(running, payload([shot]), NOW)).toBe(true)
    expect(isPolled(running, payload([]), NOW)).toBe(true)
  })

  it('does not poll before the first read lands — the mount does that', () => {
    expect(isPolled(running, undefined, NOW)).toBe(false)
  })

  it('stops for a player the caller knows is off the pitch', () => {
    expect(
      isPolled({ ...running, isOnPitch: false }, payload([shot]), NOW),
    ).toBe(false)
  })

  it('stops once his own payload says he was taken off', () => {
    expect(isPolled(running, payload([shot, subOff]), NOW)).toBe(false)
    // …but a substitute who came on is polled.
    expect(isPolled(running, payload([subOn, shot]), NOW)).toBe(true)
  })

  it('stops at the whistle', () => {
    expect(isPolled(running, payload([shot, whistle]), NOW)).toBe(false)
  })

  it('after the match, waits for the whistle entries, then stops', () => {
    const finished = { ...running, state: 'finished' as const }
    expect(isPolled(finished, payload([shot, subOff]), NOW)).toBe(true)
    expect(isPolled(finished, payload([shot, subOff, whistle]), NOW)).toBe(
      false,
    )
    // Never played: nothing to wait for.
    expect(isPolled(finished, payload([]), NOW)).toBe(false)
    // Long over: give up.
    expect(
      isPolled(finished, payload([shot]), Date.parse('2026-12-13T12:00:00Z')),
    ).toBe(false)
  })
})
