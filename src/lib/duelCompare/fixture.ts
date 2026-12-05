import type {
  DuelPlayer,
  DuelPlayerStatus,
  DuelRoster,
  DuelSide,
  MatchdayMatch,
  PositionKey,
} from '@/api/models'
import type { ExpectedPointsView } from '@/lib/expectedPoints'
import type { Pair } from '@/lib/duelCompare/types'

/**
 * **Hand-built duels, for the unit tests.**
 *
 * The [Vergleich](../../components/duels/DuelCompareTab.tsx)'s functions take
 * two whole rosters and answer questions about them, and nearly every
 * interesting case is a *thin* one — a squad with no keeper, an eleven where
 * one player has points and the rest do not, a matchday nobody has scored in.
 * Those are the cases a real payload never hands you, so the tests build them,
 * and the builders here exist so that a test says only what it is about.
 *
 * Defaults are the boring case: a fielded player, fit, with a finished match.
 */

let counter = 0

export function player(overrides: Partial<DuelPlayer> = {}): DuelPlayer {
  counter += 1
  const id = overrides.id ?? `p${String(counter)}`
  const status: DuelPlayerStatus = overrides.status ?? 'finished'

  return {
    ...overrides,
    id,
    name: overrides.name ?? `Spieler ${id}`,
    teamId: overrides.teamId ?? 't1',
    position: 'position' in overrides ? overrides.position : 'mid',
    status,
    availability: overrides.availability ?? 0,
    lineupOrder: status === 'bench' ? undefined : (overrides.lineupOrder ?? 0),
  }
}

/** A player with a club fixture, for the club-clash tests. */
export function inMatch(
  matchId: string,
  overrides: Partial<DuelPlayer> = {},
): DuelPlayer {
  return player({
    ...overrides,
    fixture: {
      matchId,
      kickoff: '2026-09-05T15:30:00Z',
      isHome: true,
      opponentId: 't2',
      opponentSymbol: 'FCB',
      isFinished: true,
    },
  })
}

export function manager(overrides: Partial<DuelSide> = {}): DuelSide {
  return {
    id: overrides.id ?? 'm1',
    name: overrides.name ?? 'Manager',
    matchdayPoints: overrides.matchdayPoints ?? 0,
    seasonPlacement: overrides.seasonPlacement ?? 1,
    titles: overrides.titles ?? 0,
  }
}

export function roster(
  lineup: DuelPlayer[],
  bench: DuelPlayer[] = [],
  overrides: Partial<DuelRoster> = {},
): DuelRoster {
  return {
    manager: overrides.manager ?? manager(),
    lineup,
    bench: bench.map((entry) => ({ ...entry, lineupOrder: undefined })),
    totalPoints:
      overrides.totalPoints ??
      lineup.reduce((sum, entry) => sum + (entry.points ?? 0), 0),
    activeMatches: overrides.activeMatches ?? 0,
    openMatches: overrides.openMatches ?? 0,
  }
}

/** Eleven identical players of one shape, for filling a legal lineup. */
export function eleven(
  points: number,
  shape: { def: number; mid: number; fwd: number } = { def: 4, mid: 4, fwd: 2 },
): DuelPlayer[] {
  const of = (position: PositionKey, count: number) =>
    Array.from({ length: count }, () => player({ position, points }))

  return [
    ...of('gk', 1),
    ...of('def', shape.def),
    ...of('mid', shape.mid),
    ...of('fwd', shape.fwd),
  ]
}

/** A forecast that answers with one figure for everybody, or nothing at all. */
export function forecast(
  byPlayerId: Readonly<Record<string, number>> = {},
): ExpectedPointsView {
  return {
    entry: (playerId) => {
      const value = byPlayerId[playerId]
      return value === undefined ? undefined : { value, isOwn: false }
    },
    forecast: (playerId) => byPlayerId[playerId],
  }
}

export function match(
  matchId: string,
  overrides: Partial<MatchdayMatch> = {},
): MatchdayMatch {
  return {
    matchId,
    day: overrides.day ?? 1,
    kickoff: overrides.kickoff ?? '2026-09-05T15:30:00Z',
    isFinished: overrides.isFinished ?? true,
    home: overrides.home ?? { id: 't1', symbol: 'FCB', name: 'Bayern' },
    away: overrides.away ?? { id: 't2', symbol: 'BVB', name: 'Dortmund' },
  }
}

/** Two of anything, in the order the page pairs the managers. */
export function pair<T>(left: T, right: T): Pair<T> {
  return [left, right]
}
