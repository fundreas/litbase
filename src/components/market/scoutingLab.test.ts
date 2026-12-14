import { describe, expect, it } from 'vitest'

import type {
  MarketListing,
  PointcastPrediction,
  ScheduledMatchday,
  TeamFixture,
} from '@/api/models'

import {
  calendarDaysBetween,
  filterLab,
  labFixture,
  labRows,
  lastOnMarket,
  lastOnMarketLabel,
  MARKET_HISTORY_DAYS,
  entriesByPlayer,
  rowTeamIds,
  type MarketHistoryEntry,
} from './scoutingLab'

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

describe('lastOnMarket', () => {
  // Noon, so a calendar day either side is a calendar day in any time zone
  // the tests run in.
  const now = new Date(2026, 11, 14, 12).getTime()
  const daysAgo = (days: number) => now - days * 24 * 60 * 60_000
  const sixWeeksAgo = daysAgo(MARKET_HISTORY_DAYS)
  const entry = (
    playerId: string,
    days: number,
    kind: MarketHistoryEntry['kind'],
  ): MarketHistoryEntry => ({ playerId, at: daysAgo(days), kind })

  /** The verdict and its words, the way the row reads them. */
  function verdict(
    entries: MarketHistoryEntry[],
    playerId: string,
    {
      coveredFrom = sixWeeksAgo,
      listedAt,
    }: { coveredFrom?: number; listedAt?: number } = {},
  ) {
    const found = lastOnMarket(
      entriesByPlayer(entries),
      coveredFrom,
      playerId,
      {
        now,
        isListedNow: listedAt !== undefined,
        ...(listedAt === undefined ? {} : { listedAt }),
      },
    )
    return found === undefined ? undefined : lastOnMarketLabel(found, now)
  }

  it('counts from a listing', () => {
    expect(verdict([entry('1', 12, 'listed')], '1')).toBe(
      'Bei Kickbase seit: 12 Tagen',
    )
  })

  it('counts from a sale to Kickbase, in the same words', () => {
    // Newest first: the sale is newer than the listing before it.
    expect(
      verdict([entry('1', 5, 'returned'), entry('1', 20, 'listed')], '1'),
    ).toBe('Bei Kickbase seit: 5 Tagen')
  })

  it('only ever reads the newest entry', () => {
    expect(
      verdict([entry('1', 3, 'listed'), entry('1', 30, 'returned')], '1'),
    ).toBe('Bei Kickbase seit: 3 Tagen')
  })

  it('says one day in the singular, and today as today', () => {
    expect(verdict([entry('1', 1, 'returned')], '1')).toBe(
      'Bei Kickbase seit: 1 Tag',
    )
    expect(verdict([entry('1', 0, 'returned')], '1')).toBe(
      'Bei Kickbase seit: heute',
    )
  })

  it('says six weeks when there is no entry and the feed reached that far', () => {
    expect(verdict([entry('2', 3, 'listed')], '1')).toBe(
      'Bei Kickbase seit: über 6 Wochen',
    )
  })

  it('says only what a short feed covers', () => {
    expect(verdict([], '1', { coveredFrom: daysAgo(9) })).toBe(
      'Bei Kickbase seit: über 9 Tagen',
    )
    expect(verdict([], '1', { coveredFrom: daysAgo(1.5) })).toBe(
      'Bei Kickbase seit: über 1 Tag',
    )
  })

  it('says nothing when the window is under a day or unknown', () => {
    expect(verdict([], '1', { coveredFrom: daysAgo(0.5) })).toBeUndefined()
    expect(
      lastOnMarket(new Map(), undefined, '1', { now, isListedNow: false }),
    ).toBeUndefined()
  })

  it('says nothing when the feed has a manager buying him', () => {
    // He is in the Lab, so nobody owns him: the feed and the squads disagree.
    expect(
      verdict([entry('1', 2, 'bought'), entry('1', 4, 'listed')], '1'),
    ).toBeUndefined()
  })

  describe('a player listed right now', () => {
    // His running listing went up two hours ago.
    const listedAt = now - 2 * 60 * 60_000
    const running: MarketHistoryEntry = {
      playerId: '1',
      at: listedAt,
      kind: 'listed',
    }

    it('is counted from the entry before his running listing', () => {
      expect(
        verdict([running, entry('1', 40, 'listed')], '1', { listedAt }),
      ).toBe('Bei Kickbase seit: 40 Tagen')
      expect(
        verdict([running, entry('1', 8, 'returned')], '1', { listedAt }),
      ).toBe('Bei Kickbase seit: 8 Tagen')
    })

    it('says the window when nothing older is in it', () => {
      expect(verdict([running], '1', { listedAt })).toBe(
        'Bei Kickbase seit: über 6 Wochen',
      )
    })

    it('is cut by time, so a cache without the running listing still reads right', () => {
      // The feed was fetched before he went up: its newest entry for him is
      // the *older* listing, which must not be skipped.
      expect(verdict([entry('1', 30, 'listed')], '1', { listedAt })).toBe(
        'Bei Kickbase seit: 30 Tagen',
      )
    })

    it('says nothing when the listing carries no start to cut at', () => {
      expect(
        lastOnMarket(entriesByPlayer([running]), sixWeeksAgo, '1', {
          now,
          isListedNow: true,
        }),
      ).toBeUndefined()
    })
  })
})

describe('calendarDaysBetween', () => {
  it('counts the wall calendar, not 24-hour periods', () => {
    const lateYesterday = new Date(2026, 11, 13, 23).getTime()
    const earlyToday = new Date(2026, 11, 14, 8).getTime()
    expect(calendarDaysBetween(lateYesterday, earlyToday)).toBe(1)
  })

  it('survives a clock change', () => {
    // 2026-10-25 is the end of summer time in Germany: a 25-hour day.
    const before = new Date(2026, 9, 24, 12).getTime()
    const after = new Date(2026, 9, 26, 12).getTime()
    expect(calendarDaysBetween(before, after)).toBe(2)
  })
})
