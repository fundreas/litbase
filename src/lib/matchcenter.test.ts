import { describe, expect, it } from 'vitest'

import {
  legacyDuelsTarget,
  managerMatchdayPath,
  managerMatchdayTab,
  matchcenterPath,
  matchcenterView,
} from '@/lib/matchcenter'

describe('matchcenterView', () => {
  it('opens a duel league on the pairings, and /ranking on the ranking', () => {
    expect(matchcenterView('/leagues/1/matchcenter', true)).toBe('duels')
    expect(matchcenterView('/leagues/1/matchcenter/ranking', true)).toBe(
      'ranking',
    )
  })

  it('shows the ranking on every URL of a league without duels', () => {
    expect(matchcenterView('/leagues/1/matchcenter', false)).toBe('ranking')
    expect(matchcenterView('/leagues/1/matchcenter/ranking', false)).toBe(
      'ranking',
    )
  })
})

describe('matchcenterPath', () => {
  it('carries the matchday on both views of a duel league', () => {
    expect(matchcenterPath('1', 'duels', true, 11)).toBe(
      '/leagues/1/matchcenter?day=11',
    )
    expect(matchcenterPath('1', 'ranking', true, 11)).toBe(
      '/leagues/1/matchcenter/ranking?day=11',
    )
  })

  it('uses the bare URL for the ranking where it is the only view', () => {
    expect(matchcenterPath('1', 'ranking', false, 11)).toBe(
      '/leagues/1/matchcenter?day=11',
    )
    expect(matchcenterPath('1', 'ranking', false)).toBe(
      '/leagues/1/matchcenter',
    )
  })
})

describe('manager matchday', () => {
  it('lives under the Matchcenter, the view as a segment', () => {
    expect(managerMatchdayPath('1', '42', 12)).toBe(
      '/leagues/1/matchcenter/managers/42?day=12',
    )
    expect(managerMatchdayPath('1', '42', 12, 'live')).toBe(
      '/leagues/1/matchcenter/managers/42/live?day=12',
    )
  })

  it('reads its view off the path', () => {
    expect(managerMatchdayTab('/leagues/1/matchcenter/managers/42')).toBe(
      'lineup',
    )
    expect(managerMatchdayTab('/leagues/1/matchcenter/managers/42/live')).toBe(
      'live',
    )
  })
})

describe('legacyDuelsTarget', () => {
  it('sends the old URLs to the Matchcenter with the query intact', () => {
    expect(
      legacyDuelsTarget('1', 'https://x.test/leagues/1/duels?day=11', 'duels'),
    ).toBe('/leagues/1/matchcenter?day=11')
    expect(
      legacyDuelsTarget(
        '1',
        'https://x.test/litbase/leagues/1/duels/ranking?day=3',
        'ranking',
      ),
    ).toBe('/leagues/1/matchcenter/ranking?day=3')
    expect(
      legacyDuelsTarget('1', 'https://x.test/leagues/1/duels', 'duels'),
    ).toBe('/leagues/1/matchcenter')
  })
})
