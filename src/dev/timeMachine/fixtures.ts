/**
 * What the **season fixture list** says about an instant: which matchday it
 * falls in, and which matches had kicked off. Every rewinder that has to tell
 * a played matchday from one that has not been asks here, through
 * {@link matchPhaseAt}, so they all draw the line in the same place.
 */

import type { FixtureItem, MatchdaysResponse } from '@/api/types'

import { matchPhaseAt, matchPhaseOf } from './matchClock'

/** `st` on a fixture: `2` once played to the end. */
export const FIXTURE_FINISHED = 2

/**
 * The matchday an instant belongs to: the first, in day order, that is not
 * completely over by then — so a matchday stays current until its last final
 * whistle, as the competition's own `day` does, and the gap after it already
 * belongs to the next one.
 */
export function matchdayAt(
  data: MatchdaysResponse,
  instant: number,
): number | undefined {
  const matchdays = [...(data.it ?? [])].sort((a, b) => a.day - b.day)
  for (const matchday of matchdays) {
    const isOver = (matchday.it ?? []).every(
      (fixture) => matchPhaseOf(fixture.dt, instant)?.status === 'finished',
    )
    if (!isOver) return matchday.day
  }
  return matchdays.at(-1)?.day
}

/** A matchday's earliest kick-off, epoch ms. */
export function firstKickoff(
  data: MatchdaysResponse,
  day: number,
): number | undefined {
  const kickoffs = (data.it ?? [])
    .find((entry) => entry.day === day)
    ?.it?.map((fixture) => Date.parse(fixture.dt))
    .filter((value) => !Number.isNaN(value))
  if (kickoffs === undefined || kickoffs.length === 0) return undefined
  return Math.min(...kickoffs)
}

/** Every fixture of the season, flat. */
export function allFixtures(data: MatchdaysResponse): FixtureItem[] {
  return (data.it ?? []).flatMap((entry) => entry.it ?? [])
}

/** The fixture with match id `matchId`. */
export function fixtureById(
  data: MatchdaysResponse,
  matchId: string,
): FixtureItem | undefined {
  return allFixtures(data).find((fixture) => fixture.mi === matchId)
}

/**
 * How long a match counts as possibly **really** running after kick-off. A
 * fixture that kicked off longer ago and still is not `st` 2 is postponed or
 * abandoned, not live — and must not keep the raw cache off for good.
 */
const REALLY_LIVE_WINDOW_MS = 3 * 60 * 60_000

/** Close to kick-off counts as live too: team sheets land in that window. */
const REALLY_LIVE_LEAD_MS = 70 * 60_000

/**
 * Is any match **really** being played, or about to be, at `realNow`? While
 * one is, payloads change under the app's feet and the raw cache stays off.
 */
export function isAnyMatchReallyLive(
  data: MatchdaysResponse,
  realNow: number,
): boolean {
  return allFixtures(data).some((fixture) => {
    if (fixture.st === FIXTURE_FINISHED) return false
    const kickoff = Date.parse(fixture.dt)
    if (Number.isNaN(kickoff)) return false
    return (
      kickoff - REALLY_LIVE_LEAD_MS <= realNow &&
      realNow < kickoff + REALLY_LIVE_WINDOW_MS
    )
  })
}

/**
 * The days on which something happened between `instant` and `realNow`: the
 * matchdays whose kicked-off-by-now fixtures were not all over at `instant`.
 * What a season total has to give back.
 */
export function matchdaysAfter(
  data: MatchdaysResponse,
  instant: number,
  realNow: number,
): number[] {
  return (data.it ?? [])
    .filter((entry) =>
      (entry.it ?? []).some((fixture) => {
        const kickoff = Date.parse(fixture.dt)
        if (Number.isNaN(kickoff) || kickoff > realNow) return false
        return matchPhaseAt(kickoff, instant).status !== 'finished'
      }),
    )
    .map((entry) => entry.day)
    .sort((a, b) => a - b)
}
