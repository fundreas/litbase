import { describe, expect, it } from 'vitest'

import type { MarketListing, PointcastPrediction } from '@/api/models'

import { filterLab, labRows, portraitTeamIds } from './scoutingLab'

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

const nobody = new Set<string>()

describe('labRows', () => {
  it('leaves out every player a manager owns', () => {
    const rows = labRows(
      [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
      new Set(['2']),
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
    expect(rows.map((row) => row.prediction.expected)).toEqual([210, 95, 40])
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

describe('filterLab', () => {
  const rows = labRows(
    [prediction('1', 100), prediction('2', 90), prediction('3', 80)],
    nobody,
    [listing('2')],
  )

  it('keeps everybody while the filter is off', () => {
    expect(filterLab(rows, false)).toHaveLength(3)
  })

  it('keeps only the listed players while it is on', () => {
    expect(filterLab(rows, true).map((row) => row.prediction.playerId)).toEqual(
      ['2'],
    )
  })
})

describe('portraitTeamIds', () => {
  it('asks each club once, and none for a row its listing already pictures', () => {
    const rows = labRows(
      [
        prediction('1', 100, { teamId: '3' }),
        prediction('2', 90, { teamId: '3' }),
        prediction('3', 80, { teamId: '5' }),
        prediction('4', 70, { teamId: '9' }),
      ],
      nobody,
      [listing('4', { teamId: '9', image: 'player/4.png' })],
    )
    expect(portraitTeamIds(rows)).toEqual(['3', '5'])
  })
})
