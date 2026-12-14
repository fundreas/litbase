import { describe, expect, it } from 'vitest'

import type {
  MarketListing,
  PointcastPrediction,
  ScheduledMatchday,
  TeamFixture,
} from '@/api/models'

import { filterLab, labFixture, labRows, rowTeamIds } from './scoutingLab'

/**
 * Unit tests for the Scouting-Lab's join, order and cut. The predictions are
 * the shape [`usePointcast`](../../api/hooks/usePointcast.ts) maps the file
 * into; the listings the shape the market hook maps its payload into.
 */

function prediction(
  playerId: string,
  expected: number,
  over: Partial<PointcastPrediction> = {},
): PointcastPrediction {
  return {
    playerId,
    expected,
    low: 0,
    median: expected,
    high: expected,
    startChance: 0.5,
    playChance: 0.8,
    name: `P${playerId}`,
    teamId: '10',
    position: 'mid',
    marketValue: 1_000_000,
    ...over,
  }
}

function listing(id: string, over: Partial<MarketListing> = {}): MarketListing {
  return {
    id,
    lastName: `L${id}`,
    teamId: '10',
    position: 'mid',
    marketValue: 2_000_000,
    marketValueTrend: 'flat',
    price: 2_000_000,
    status: 0,
    offerCount: 0,
    offers: [],
    ...over,
  }
}

const nobody = new Map<string, { isViewer: boolean }>()
const theirs = { isViewer: false }
const mine = { isViewer: true }

describe('labRows', () => {
  it('leaves out every player a manager owns', () => {
    const rows = labRows(
      [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
      new Map([['2', theirs]]),
      [],
    )
    expect(rows.map((row) => row.prediction.playerId)).toEqual(['1', '3'])
  })

  it('orders by expected points, highest first', () => {
    const rows = labRows(
      [prediction('1', 40), prediction('2', 210), prediction('3', 95)],
      nobody,
      [],
    )
    expect(rows.map((row) => row.expected)).toEqual([210, 95, 40])
  })

  it('breaks a tie on market value, then on name, then on id', () => {
    const rows = labRows(
      [
        prediction('1', 50, { name: 'Bauer', marketValue: 500_000 }),
        prediction('2', 50, { name: 'Abel', marketValue: 500_000 }),
        prediction('3', 50, { name: 'Zander', marketValue: 3_000_000 }),
        prediction('5', 50, { name: 'Abel', marketValue: 500_000 }),
        prediction('4', 50, { name: 'Abel', marketValue: 500_000 }),
      ],
      nobody,
      [],
    )
    expect(rows.map((row) => row.prediction.playerId)).toEqual([
      '3',
      '2',
      '4',
      '5',
      '1',
    ])
  })

  it('is the same order whatever order the file is in', () => {
    const file = [
      prediction('1', 50, { name: 'Bauer' }),
      prediction('2', 50, { name: 'Abel' }),
      prediction('3', 70),
    ]
    const ids = (input: PointcastPrediction[]) =>
      labRows(input, nobody, []).map((row) => row.prediction.playerId)
    expect(ids([...file].reverse())).toEqual(ids(file))
  })

  it("joins Kickbase's listing, and never a manager's", () => {
    const rows = labRows([prediction('1', 100), prediction('2', 90)], nobody, [
      listing('1', { price: 7_000_000 }),
      listing('2', { seller: { id: 'u1', name: 'Marvin' } }),
    ])
    expect(rows.map((row) => row.listing?.price)).toEqual([
      7_000_000,
      undefined,
    ])
  })

  it('reads name, club and market value off the listing when there is one', () => {
    const [listed, unlisted] = labRows(
      [
        prediction('1', 100, { name: 'Short', marketValue: 1 }),
        prediction('2', 90, { name: 'Other', teamId: '7' }),
      ],
      nobody,
      [listing('1', { lastName: 'Long', teamId: '3', marketValue: 9 })],
    )
    expect(listed).toMatchObject({ name: 'Long', teamId: '3', marketValue: 9 })
    expect(unlisted).toMatchObject({ name: 'Other', teamId: '7' })
  })

  it('falls back to the id when the file carries no name', () => {
    const [row] = labRows(
      [prediction('42', 10, { name: undefined })],
      nobody,
      [],
    )
    expect(row?.name).toBe('42')
  })
})

describe('labRows with guesses', () => {
  it("shows and sorts by the reader's own figure where he typed one", () => {
    const rows = labRows(
      [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
      nobody,
      [],
      { guesses: { '3': 150, '1': 20 } },
    )
    expect(
      rows.map((row) => [row.prediction.playerId, row.expected, row.isGuess]),
    ).toEqual([
      ['3', 150, true],
      ['2', 90, false],
      ['1', 20, true],
    ])
  })
})

describe('labRows with the own squad', () => {
  const owned = new Map([
    ['2', mine],
    ['3', theirs],
  ])
  const predictions = [
    prediction('1', 100),
    prediction('2', 90),
    prediction('3', 80),
  ]

  it('leaves the viewer out by default, like every other owner', () => {
    expect(
      labRows(predictions, owned, []).map((row) => row.prediction.playerId),
    ).toEqual(['1'])
  })

  it("lets the viewer's own players in, marked, and nobody else's", () => {
    const rows = labRows(predictions, owned, [], { includeOwn: true })
    expect(rows.map((row) => [row.prediction.playerId, row.isOwn])).toEqual([
      ['1', undefined],
      ['2', true],
    ])
  })
})

describe('filterLab', () => {
  const rows = labRows(
    [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
    nobody,
    [listing('2')],
  )

  it('keeps everybody while the filter is off', () => {
    expect(filterLab(rows, false)).toHaveLength(3)
  })

  it('keeps the own players under it, for the comparison', () => {
    const withOwn = labRows(
      [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
      new Map([['3', mine]]),
      [listing('2')],
      { includeOwn: true },
    )
    expect(
      filterLab(withOwn, true).map((row) => row.prediction.playerId),
    ).toEqual(['2', '3'])
  })

  it('keeps only the listed players while it is on', () => {
    expect(filterLab(rows, true).map((row) => row.prediction.playerId)).toEqual(
      ['2'],
    )
  })
})

describe('rowTeamIds', () => {
  it('asks each club once, in the order the rows meet them', () => {
    const rows = labRows(
      [
        prediction('1', 100, { teamId: '3' }),
        prediction('2', 90, { teamId: '3' }),
        prediction('3', 80, { teamId: '5' }),
        prediction('4', 70, { teamId: '9' }),
      ],
      nobody,
      // A listing with its own portrait still needs its club, for the tier.
      [listing('4', { teamId: '9', image: 'player/4.png' })],
    )
    expect(rowTeamIds(rows)).toEqual(['3', '5', '9'])
  })
})

describe('labFixture', () => {
  const fixture: TeamFixture = {
    matchId: 'm1',
    kickoff: '2026-12-19T14:30:00Z',
    isHome: false,
    opponentId: '2',
    opponentSymbol: 'FCB',
  }
  const matchdays: ScheduledMatchday[] = [
    { day: 13, startAt: 0, fixtureByTeamId: new Map() },
    { day: 14, startAt: 1, fixtureByTeamId: new Map([['10', fixture]]) },
  ]

  it("reads his club's match on the prediction's matchday", () => {
    expect(labFixture(matchdays, 14, '10')).toBe(fixture)
  })

  it('has none for another matchday, an unknown club or no schedule', () => {
    expect(labFixture(matchdays, 13, '10')).toBeUndefined()
    expect(labFixture(matchdays, 14, undefined)).toBeUndefined()
    expect(labFixture(undefined, 14, '10')).toBeUndefined()
  })
})
