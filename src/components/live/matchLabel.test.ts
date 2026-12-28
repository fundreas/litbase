import { describe, expect, it } from 'vitest'

import type { MatchdayFixture } from '@/api/models'
import { matchLabelOf } from '@/components/live/matchLabel'

function fixture(
  matchId: string,
  isHome: boolean,
  opponentSymbol: string,
): MatchdayFixture {
  return {
    matchId,
    kickoff: '2026-12-05T14:30:00Z',
    isHome,
    opponentId: opponentSymbol,
    opponentSymbol,
    isFinished: false,
  }
}

describe('matchLabelOf', () => {
  // Keyed by club, each entry naming its opponent — as the hook builds it.
  const fixtures = new Map([
    ['bvb', fixture('m1', true, 'FCB')],
    ['fcb', fixture('m1', false, 'BVB')],
    ['svw', fixture('m2', true, 'HSV')],
  ])

  it('names the home club first', () => {
    expect(matchLabelOf(fixtures, 'm1')).toBe('BVB–FCB')
  })

  it('says nothing until both sides of the match are known', () => {
    expect(matchLabelOf(fixtures, 'm2')).toBeUndefined()
    expect(matchLabelOf(undefined, 'm1')).toBeUndefined()
  })
})
