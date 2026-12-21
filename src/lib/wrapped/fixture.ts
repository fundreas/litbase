import type { PositionKey } from '@/api/models'
import type {
  WrappedDay,
  WrappedDeal,
  WrappedInput,
  WrappedManager,
  WrappedMvp,
  WrappedPlayer,
  WrappedSquad,
  WrappedStanding,
} from '@/lib/wrapped/types'

/**
 * **A season, written by hand** — the fixture the
 * [wrapped tests](./wrapped.test.ts) are built on.
 *
 * Like the report's fixture, everything is defaulted so a test says only what
 * it is about: `season({ days: [day(1, { m1: squad([player()]) })] })` is a
 * four-manager league with one matchday in which only Anna turned up.
 */

let nextId = 0

/** Four managers; Anna is the reader. */
export const MANAGERS: WrappedManager[] = [
  { id: 'm1', name: 'Anna', isViewer: true },
  { id: 'm2', name: 'Bernd', isViewer: false },
  { id: 'm3', name: 'Carla', isViewer: false },
  { id: 'm4', name: 'Dieter', isViewer: false },
]

export const TEAMS = new Map([
  ['t1', { id: 't1', name: 'Bayern' }],
  ['t2', { id: 't2', name: 'Dortmund' }],
  ['t3', { id: 't3', name: 'Leipzig' }],
  ['t4', { id: 't4', name: 'Freiburg' }],
])

export function player(overrides: Partial<WrappedPlayer> = {}): WrappedPlayer {
  nextId += 1
  return {
    id: overrides.id ?? `p${String(nextId)}`,
    name: overrides.name ?? `Spieler ${String(nextId)}`,
    teamId: 't1',
    points: 0,
    wasFielded: true,
    counts: {},
    hasBreakdown: true,
    didPlay: true,
    ...overrides,
  }
}

/** A squad; its matchday points default to what the eleven scored. */
export function squad(
  fielded: WrappedPlayer[],
  bench: WrappedPlayer[] = [],
  points?: number,
): WrappedSquad {
  return {
    fielded,
    bench: bench.map((entry) => ({ ...entry, wasFielded: false })),
    points: points ?? fielded.reduce((sum, entry) => sum + entry.points, 0),
  }
}

/** A 4-4-2 at `each` points, plus a bench of one per line. */
export function fullSquad(
  each = 10,
  overrides: Partial<WrappedPlayer> = {},
): WrappedSquad {
  const layout: PositionKey[] = [
    'gk',
    'def',
    'def',
    'def',
    'def',
    'mid',
    'mid',
    'mid',
    'mid',
    'fwd',
    'fwd',
  ]
  const bench: PositionKey[] = ['gk', 'def', 'mid', 'fwd']
  return squad(
    layout.map((position) => player({ position, points: each, ...overrides })),
    bench.map((position) => player({ position, points: 0, ...overrides })),
  )
}

/**
 * One matchday. The table, unless given, is every manager with a squad, on
 * the points `season` accumulates for them.
 */
export function day(
  number: number,
  squads: Record<string, WrappedSquad>,
  extra: {
    table?: WrappedStanding[]
    kickoff?: string
    mvps?: WrappedMvp[]
  } = {},
): WrappedDay {
  return {
    day: number,
    squads: new Map(Object.entries(squads)),
    table: extra.table ?? [],
    kickoff:
      extra.kickoff ??
      `2026-09-${String(number * 2).padStart(2, '0')}T13:30:00Z`,
    ...(extra.mvps === undefined ? {} : { mvps: extra.mvps }),
  }
}

export function deal(overrides: Partial<WrappedDeal> = {}): WrappedDeal {
  return {
    managerId: 'm1',
    playerId: 'p-deal',
    playerName: 'Händler',
    direction: 'bought',
    price: 1_000_000,
    at: '2026-09-01T10:00:00Z',
    ...overrides,
  }
}

/**
 * The season. Days without a table get one: every manager with a squad, on
 * the running sum of their matchday points — the classic table.
 */
export function season({
  days = [],
  deals = [],
  managers = MANAGERS,
  isDuelMode = false,
  hasDeals = true,
  seasonStart,
}: {
  days?: WrappedDay[]
  deals?: WrappedDeal[]
  managers?: WrappedManager[]
  isDuelMode?: boolean
  hasDeals?: boolean
  seasonStart?: string
} = {}): WrappedInput {
  const running = new Map<string, number>()
  const withTables = days.map((entry) => {
    if (entry.table.length > 0) return entry
    const table: WrappedStanding[] = []
    for (const [managerId, own] of entry.squads) {
      const total = (running.get(managerId) ?? 0) + own.points
      running.set(managerId, total)
      table.push({ managerId, seasonPoints: total, points: own.points })
    }
    return { ...entry, table }
  })
  return {
    upToDay: withTables.at(-1)?.day ?? 1,
    leagueId: 'l1',
    viewerId: 'm1',
    isDuelMode,
    managers,
    days: withTables,
    deals: [...deals].sort((left, right) => left.at.localeCompare(right.at)),
    hasDeals,
    teams: TEAMS,
    ...(seasonStart === undefined ? {} : { seasonStart }),
  }
}

/** Every manager fields an eleven worth `points[i]` on this matchday. */
export function scores(number: number, points: number[]): WrappedDay {
  const squads: Record<string, WrappedSquad> = {}
  points.forEach((value, index) => {
    squads[`m${String(index + 1)}`] = squad([player({ points: value })])
  })
  return day(number, squads)
}
