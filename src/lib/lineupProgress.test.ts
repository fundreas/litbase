import { describe, expect, it } from 'vitest'

import { countLineupProgress, lineupProgressLabel } from '@/lib/lineupProgress'

const NOW = Date.parse('2026-12-20T15:00:00Z')

const fixtures = new Map([
  ['done', { isFinished: true, kickoff: '2026-12-19T14:30:00Z' }],
  ['live', { isFinished: false, kickoff: '2026-12-20T14:30:00Z' }],
  ['later', { isFinished: false, kickoff: '2026-12-20T18:30:00Z' }],
])

describe('countLineupProgress', () => {
  it('counts players, not clubs, and leaves finished ones out', () => {
    expect(
      countLineupProgress(
        ['done', 'done', 'live', 'later', 'later', 'later'],
        fixtures,
        NOW,
      ),
    ).toEqual({ playing: 1, open: 3 })
  })

  it('counts a player whose club has no fixture in neither', () => {
    expect(countLineupProgress(['bye'], fixtures, NOW)).toEqual({
      playing: 0,
      open: 0,
    })
  })
})

describe('lineupProgressLabel', () => {
  it('drops a zero instead of printing it', () => {
    expect(lineupProgressLabel({ playing: 2, open: 3 })).toBe(
      '2 laufend · 3 offen',
    )
    expect(lineupProgressLabel({ playing: 0, open: 3 })).toBe('3 offen')
    expect(lineupProgressLabel({ playing: 2, open: 0 })).toBe('2 laufend')
  })

  it('says the eleven is through when nothing is left', () => {
    expect(lineupProgressLabel({ playing: 0, open: 0 })).toBe('Alle durch')
  })
})
