import { useQueries } from '@tanstack/react-query'

import { rankingDayQueryOptions } from '@/api/hooks/useDuels'
import { playedDays } from '@/api/hooks/useManagerDuels'
import { useManagerPerformance } from '@/api/hooks/useManagerPerformance'
import {
  matchdayState,
  type SeasonMatchday,
  type SeasonSchedule,
} from '@/api/models'
import type { RankingResponse } from '@/api/types'
import { tablePlacements } from '@/lib/story/standings'

/** What a manager's squad was worth when one matchday kicked off. */
export interface TeamValueDay {
  day: number
  /** The matchday's first kick-off, ISO 8601. */
  start: string
  value: number
  /**
   * Change against the matchday before, in €. `undefined` on the first one,
   * and on one whose predecessor is missing — a step across a gap would pass
   * two weeks off as one.
   */
  change?: number
  /**
   * The matchday has not kicked off, so this is the value as it stands
   * **today** rather than one that is settled.
   */
  isToday: boolean
}

/** Where a manager stood in the league's table after one matchday. */
export interface PlacementDay {
  day: number
  placement: number
  /** How many managers the table had. */
  leagueSize: number
  /**
   * Places **gained** since the matchday before — positive is up. `undefined`
   * on the first one and across a gap, as on {@link TeamValueDay.change}.
   */
  change?: number
}

export interface ManagerStatistics {
  /** The team value by matchday, oldest first. */
  days: TeamValueDay[]
  /** The league position by matchday, oldest first. */
  placements: PlacementDay[]
  /** Matchdays that could not be loaded, and are missing from the line. */
  failedCount: number
  isPending: boolean
  /** The history failed, or every matchday did. */
  isError: boolean
  error: unknown
  refetch: () => void
}

/**
 * The team values of one manager, picked out of the matchdays' standings.
 *
 * `tv: 0` is Kickbase's "nothing to report" — a matchday before the league
 * existed, or past the current one — and never a squad worth nothing, so it is
 * dropped rather than drawn as a crash to zero.
 */
export function toTeamValueDays(
  entries: Array<{ matchday: SeasonMatchday; data: RankingResponse }>,
  managerId: string,
): TeamValueDay[] {
  const days: TeamValueDay[] = []

  for (const { matchday, data } of entries) {
    const value = data.us?.find((user) => user.i === managerId)?.tv
    if (value === undefined || value <= 0) continue

    const previous = days.at(-1)
    days.push({
      day: matchday.day,
      start: matchday.start,
      value,
      change:
        previous?.day === matchday.day - 1 ? value - previous.value : undefined,
      isToday: matchdayState(matchday) === 'upcoming',
    })
  }

  return days
}

/**
 * The league positions of one manager, picked out of the same standings.
 *
 * **Finished matchdays only.** The table moves with every goal of a live one,
 * and an upcoming one has no table of its own.
 *
 * In a classic league the place is Kickbase's own `spl`. In a duel league it is
 * worked out from that matchday's running totals by the rule the stories use,
 * [`tablePlacements`](../../lib/story/standings.ts): duel points, then Kickbase
 * points.
 */
export function toPlacementDays(
  entries: Array<{ matchday: SeasonMatchday; data: RankingResponse }>,
  managerId: string,
): PlacementDay[] {
  const days: PlacementDay[] = []

  for (const { matchday, data } of entries) {
    if (matchdayState(matchday) !== 'finished') continue

    const users = data.us ?? []
    const own = users.find((user) => user.i === managerId)
    if (own === undefined) continue

    const isDuelMode = users.some((user) => user.hhpl !== undefined)
    const placement = isDuelMode
      ? tablePlacements(
          users.map((user) => ({
            id: user.i,
            seasonPoints: user.sp ?? 0,
            duelPoints: user.hhsp,
          })),
          true,
        ).get(managerId)
      : own.spl
    // Absent or `0` is a matchday the league has no table for.
    if (placement === undefined || placement <= 0) continue

    const previous = days.at(-1)
    days.push({
      day: matchday.day,
      placement,
      leagueSize: users.length,
      change:
        previous?.day === matchday.day - 1
          ? previous.placement - placement
          : undefined,
    })
  }

  return days
}

/**
 * **A manager's team value and league position over the season**, one reading
 * of each per matchday.
 *
 * No endpoint answers with a series, but `ranking?dayNumber=N` is a historical
 * snapshot whose `tv` is the value in force at that matchday's kick-off — see
 * [Leagues](../../../docs/api/leagues.md). So the series is that request
 * fanned out over the matchdays the manager has played, plus the current one,
 * which until it kicks off carries today's value. The same snapshots carry the
 * table as it stood, so the placement costs nothing on top.
 *
 * The entries are the ones the [Duelle tab](./useManagerDuels.ts) and the
 * Matchcenter fill, so in a duel league whichever of them opens second is free.
 */
export function useManagerStatistics(
  leagueId: string | undefined,
  managerId: string | undefined,
  /** The season. `undefined` switches the whole hook off. */
  schedule: SeasonSchedule | undefined,
): ManagerStatistics {
  const isOn =
    leagueId !== undefined && managerId !== undefined && schedule !== undefined

  const history = useManagerPerformance(leagueId, isOn ? managerId : undefined)

  // Held back until the history lands, so the line is not drawn from the
  // current matchday alone and then redrawn.
  const wanted =
    isOn && history.data !== undefined
      ? new Set([
          ...playedDays(history.data, schedule.matchdays),
          schedule.currentDay,
        ])
      : new Set<number>()
  // Taken from the schedule, which is ascending and knows each kick-off.
  const matchdays = (schedule?.matchdays ?? []).filter((matchday) =>
    wanted.has(matchday.day),
  )

  const results = useQueries({
    queries: matchdays.map((matchday) =>
      rankingDayQueryOptions(
        leagueId,
        matchday.day,
        matchdayState(matchday) === 'live',
      ),
    ),
  })

  const entries = matchdays.flatMap((matchday, index) => {
    const data = results[index]?.data
    return data === undefined ? [] : [{ matchday, data }]
  })
  // Without data, that is: a failed refetch of a loaded matchday costs nothing.
  const failedCount = results.filter((result) => result.isLoadingError).length

  return {
    days: managerId === undefined ? [] : toTeamValueDays(entries, managerId),
    placements:
      managerId === undefined ? [] : toPlacementDays(entries, managerId),
    failedCount,
    isPending: history.isPending || results.some((result) => result.isPending),
    isError:
      history.isLoadingError ||
      (results.length > 0 && failedCount === results.length),
    error:
      history.error ?? results.find((result) => result.isLoadingError)?.error,
    refetch: () => {
      if (history.isError) void history.refetch()
      for (const result of results) if (result.isError) void result.refetch()
    },
  }
}
