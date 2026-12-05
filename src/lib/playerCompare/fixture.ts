import type { PlayerMatch, PlayerMatchRole, PlayerSeason } from '@/api/models'

/**
 * **Hand-built seasons for the `playerCompare` tests.**
 *
 * One builder rather than a literal per test, because every figure on the
 * comparison page turns on the same three distinctions and each of them is
 * easy to write by accident: a match somebody **played** against one he sat
 * out, `points: undefined` against `points: 0`, and a **finished** fixture
 * against one still to come. The defaults here are the ordinary case — a
 * finished home match he started — so each test only states the part it is
 * about.
 */

/** One match, with everything but the matchday and the points defaulted. */
export function match(
  day: number,
  points: number | undefined,
  overrides: Partial<PlayerMatch> = {},
): PlayerMatch {
  const role: PlayerMatchRole =
    overrides.role ?? (points === undefined ? 'didNotPlay' : 'started')

  return {
    matchId: `m${String(day)}`,
    day,
    kickoff: `2026-09-${String(day).padStart(2, '0')}T15:30:00Z`,
    isFinished: true,
    isHome: true,
    opponentId: 'opp',
    role,
    minutes: role === 'didNotPlay' ? 0 : 90,
    events: [],
    ...(points === undefined ? {} : { points }),
    ...overrides,
  }
}

/** A season around those matches, with the derived totals filled in. */
export function season(
  matches: PlayerMatch[],
  overrides: Partial<PlayerSeason> = {},
): PlayerSeason {
  const played = matches.filter((entry) => entry.points !== undefined)

  return {
    id: 's1',
    label: '2026/2027',
    competition: 'Bundesliga',
    matches,
    appearances: played.length,
    totalPoints: played.reduce((sum, entry) => sum + (entry.points ?? 0), 0),
    goals: 0,
    assists: 0,
    ...overrides,
  }
}
