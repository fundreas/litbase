/**
 * **Derive, never fake**: the figures that are sums of events, rebuilt from
 * what the instant has left. Shared by the rewinders that repeat them — a
 * manager's matchday total appears on the ranking, the manager's performance
 * and (per player) the teamcenter; a player's season total on his page, his
 * performance and every squad.
 *
 * Every rule here was read off real payloads (league `13145405`, matchdays
 * 11 and 12, probed 2026-12-11); see the inventory in
 * [docs/infrastructure.md](../../../docs/infrastructure.md#the-time-machine).
 */

import type {
  MatchdaysResponse,
  PlayerCenterResponse,
  PlayerPerformanceMatch,
  PlayerPerformanceResponse,
  RankingUser,
} from '@/api/types'

import { matchPhaseOf, type MatchStatus } from './matchClock'
import type { RewindContext } from './registry'
import { rewindPlayerCenter } from './transforms/playerCenter'

/**
 * Points Kickbase deducts per **empty lineup slot**. Read off the ranking: a
 * manager fielding ten had `mdp` exactly 100 below his players' sum, one
 * fielding nine 200 below, on two matchdays each.
 */
export const EMPTY_SLOT_PENALTY = 100

/** A lineup's size; `lp` on the ranking always carries eleven slots. */
const LINEUP_SIZE = 11

/**
 * Where a whole matchday stands at `instant`: upcoming until its first
 * kick-off, finished after its last whistle, running in between.
 */
export function matchdayStatusAt(
  fixtures: MatchdaysResponse,
  day: number,
  instant: number,
): MatchStatus | undefined {
  const matchday = (fixtures.it ?? []).find((entry) => entry.day === day)
  if (matchday === undefined) return undefined
  const statuses = (matchday.it ?? []).map(
    (fixture) => matchPhaseOf(fixture.dt, instant)?.status ?? 'finished',
  )
  if (statuses.every((status) => status === 'finished')) return 'finished'
  if (statuses.every((status) => status === 'upcoming')) return 'upcoming'
  return 'running'
}

/**
 * **The last matchday that had started by `instant`** — the one the player,
 * performance and ranking payloads call current (`day`, `cur`), which is not
 * the competition's: between two matchdays those still name the one just
 * played. `undefined` before the season's first kick-off.
 */
export function lastStartedMatchday(
  fixtures: MatchdaysResponse,
  instant: number,
): number | undefined {
  let latest: number | undefined
  for (const matchday of fixtures.it ?? []) {
    const started = (matchday.it ?? []).some(
      (fixture) => matchPhaseOf(fixture.dt, instant)?.status !== 'upcoming',
    )
    if (started && (latest === undefined || matchday.day > latest)) {
      latest = matchday.day
    }
  }
  return latest
}

/**
 * A player's points on `day` at the instant: his player centre, cut.
 * `undefined` — not `0` — when he has accrued nothing, as the payloads have it.
 */
export async function playerPointsAt(
  ctx: RewindContext,
  leagueId: string,
  playerId: string,
  day: number,
): Promise<number | undefined> {
  const raw = await ctx.read<PlayerCenterResponse>(
    `/v4/leagues/${leagueId}/playercenter/${playerId}`,
    { dayNumber: day },
  )
  return rewindPlayerCenter(raw, ctx.instant).p
}

/**
 * A manager's total on `day` at the instant: the fielded eleven's points
 * (`lp` of that day's ranking), less {@link EMPTY_SLOT_PENALTY} per empty
 * slot. A manager not taking part (`pa: false`) scores nothing, as the real
 * ranking has it.
 *
 * The penalty is charged from the matchday's first kick-off. When Kickbase
 * really charges it during a live matchday has not been observed.
 */
export async function managerPointsAt(
  ctx: RewindContext,
  leagueId: string,
  user: Pick<RankingUser, 'lp' | 'pa'>,
  day: number,
): Promise<number> {
  if (user.pa === false) return 0
  const fielded = (user.lp ?? []).filter(
    (id): id is number => id !== null && id !== undefined,
  )
  const points = await Promise.all(
    fielded.map((id) => playerPointsAt(ctx, leagueId, String(id), day)),
  )
  const empty = Math.max(0, LINEUP_SIZE - fielded.length)
  return (
    points.reduce((sum: number, value) => sum + (value ?? 0), 0) -
    empty * EMPTY_SLOT_PENALTY
  )
}

/** Event codes on a performance entry's `k`; see `MATCH_EVENT`. */
const K = { GOAL: 1, ASSIST: 3, YELLOW: 4, SECOND_YELLOW: 5, RED: 6 } as const

/** What a season total gives back for each match the instant takes away. */
export interface SeasonDelta {
  points: number
  /** Matches with points (`p` present) — the divisor of the average. */
  scored: number
  minutes: number
  goals: number
  assists: number
  yellows: number
  reds: number
}

const EMPTY_DELTA: SeasonDelta = {
  points: 0,
  scored: 0,
  minutes: 0,
  goals: 0,
  assists: 0,
  yellows: 0,
  reds: 0,
}

/** Is this performance entry a match the instant has not seen to the end? */
export function isUnplayedAt(
  entry: Pick<PlayerPerformanceMatch, 'md'>,
  instant: number,
  realNow: number,
): boolean {
  const kickoff = Date.parse(entry.md)
  if (Number.isNaN(kickoff) || kickoff > realNow) return false
  return matchPhaseOf(entry.md, instant)?.status !== 'finished'
}

/** The current season of a performance payload — the last in `it`. */
export function currentSeason(perf: PlayerPerformanceResponse) {
  return perf.it?.at(-1)
}

/**
 * What the matches after the instant added to a player's season: points,
 * minutes and counted events of every current-season entry whose own match
 * had not finished by then.
 */
export function seasonDeltaAfter(
  perf: PlayerPerformanceResponse,
  instant: number,
  realNow: number = Date.now(),
): SeasonDelta {
  const delta = { ...EMPTY_DELTA }
  for (const entry of currentSeason(perf)?.ph ?? []) {
    if (!isUnplayedAt(entry, instant, realNow)) continue
    if (entry.p !== undefined && entry.p !== null) {
      delta.points += entry.p
      delta.scored += 1
    }
    delta.minutes += minutesOf(entry.mp)
    for (const code of entry.k ?? []) {
      if (code === K.GOAL) delta.goals += 1
      else if (code === K.ASSIST) delta.assists += 1
      else if (code === K.YELLOW) delta.yellows += 1
      else if (code === K.RED || code === K.SECOND_YELLOW) delta.reds += 1
    }
  }
  return delta
}

/** Matches with points in the current season, at the instant. */
export function scoredMatchesAt(
  perf: PlayerPerformanceResponse,
  instant: number,
  realNow: number = Date.now(),
): number {
  return (currentSeason(perf)?.ph ?? []).filter(
    (entry) =>
      entry.p !== undefined &&
      entry.p !== null &&
      !isUnplayedAt(entry, instant, realNow),
  ).length
}

/**
 * The season average as Kickbase rounds it: total over matches with points,
 * half up — 1171 over 10 reads 117, 285 over 10 reads 29.
 */
export function averageOf(total: number, scored: number): number {
  return scored === 0 ? 0 : Math.round(total / scored)
}

/** `"97'"` → 97. */
export function minutesOf(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Read a player's raw performance through the cache. */
export function readPerformance(
  ctx: RewindContext,
  leagueId: string,
  playerId: string,
): Promise<PlayerPerformanceResponse> {
  return ctx.read<PlayerPerformanceResponse>(
    `/v4/leagues/${leagueId}/players/${playerId}/performance`,
  )
}

/**
 * A squad row's season figures (`p`, `ap`) at the instant, from the player's
 * performance. Throws when that cannot be read: the rewinder then fails
 * visibly rather than show today's figures.
 */
export async function seasonPointsAt(
  ctx: RewindContext,
  leagueId: string,
  playerId: string,
  total: number | undefined,
): Promise<{ p: number; ap: number }> {
  const perf = await readPerformance(ctx, leagueId, playerId)
  const p = (total ?? 0) - seasonDeltaAfter(perf, ctx.instant).points
  return { p, ap: averageOf(p, scoredMatchesAt(perf, ctx.instant)) }
}
