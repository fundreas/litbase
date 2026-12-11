/**
 * `GET /v4/competitions/{competitionId}/matchdays` — the season fixture list,
 * **as it read at the instant**.
 *
 * This is the payload the app asks *what is current* and *is it over*:
 * `SeasonMatchday.isFinished` is every fixture reporting `st` 2, a flag the
 * server sets, not a comparison with the clock. So moving the clock alone into
 * a played matchday shows nothing live at all. Two edits make it agree:
 *
 *  1. **`st` and the score** of every fixture that had not finished by the
 *     instant: upcoming ones lose their goals, running ones carry the score
 *     their own feed had reached (read through the [match](./matchDetails.ts)
 *     rewinder, so the fixture list and the match page cannot disagree).
 *     Neither is marked finished; the app infers *running* from the clock.
 *  2. **`day`**, the competition's current matchday, becomes the one the
 *     instant falls in — see {@link matchdayAt}.
 *
 * It is also where the `dev:live` shorthand is resolved: the instant it names
 * (a matchday's first kick-off plus a minute) is only known once this payload
 * has been seen.
 */

import type { FixtureItem, MatchdaysResponse } from '@/api/types'

import { matchdayAt } from '../fixtures'
import { matchPhaseOf } from '../matchClock'
import { defineRewinder, type RewindContext } from '../registry'
import { resolveShorthand } from '../shorthand'
import { matchAt, scoreOf } from './matchDetails'

const FIXTURE_UPCOMING = 0

export const matchdaysRewinder = defineRewinder<MatchdaysResponse>({
  name: 'Spielplan',
  pattern: /^\/v4\/competitions\/(?<competitionId>[^/]+)\/matchdays$/,
  async rewind(raw, ctx) {
    // May move the clock (once); the instant to rewind to is read after.
    const instant = resolveShorthand(raw) ?? ctx.instant
    return rewindMatchdays(raw, { ...ctx, instant })
  },
})

export async function rewindMatchdays(
  raw: MatchdaysResponse,
  ctx: RewindContext,
): Promise<MatchdaysResponse> {
  const rewindFixture = async (fixture: FixtureItem): Promise<FixtureItem> => {
    const phase = matchPhaseOf(fixture.dt, ctx.instant)
    if (phase === undefined || phase.status === 'finished') return fixture
    if (phase.status === 'upcoming') {
      return {
        ...fixture,
        st: FIXTURE_UPCOMING,
        t1g: undefined,
        t2g: undefined,
      }
    }
    const score = scoreOf(await matchAt(ctx, fixture.mi))
    return {
      ...fixture,
      st: FIXTURE_UPCOMING,
      t1g: score?.home,
      t2g: score?.away,
    }
  }

  const it = await Promise.all(
    (raw.it ?? []).map(async (matchday) => ({
      ...matchday,
      it: await Promise.all((matchday.it ?? []).map(rewindFixture)),
    })),
  )

  return { ...raw, day: matchdayAt(raw, ctx.instant) ?? raw.day, it }
}
