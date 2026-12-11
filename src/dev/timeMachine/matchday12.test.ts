import { describe, expect, it } from 'vitest'

import BUNDLE from '../../../test-data/time-machine/matchday-12.json'
import type {
  ManagerPerformanceResponse,
  ManagerSquadResponse,
  MatchDetailsResponse,
  MatchdaysResponse,
  PlayerCenterResponse,
  PlayerDetailResponse,
  PlayerPerformanceResponse,
  RankingResponse,
  TeamcenterResponse,
} from '@/api/types'

import { EMPTY_SLOT_PENALTY, managerPointsAt } from './derive'
import type { AnyRewinder, RewindContext } from './registry'
import { describe as describeRequest } from './middleware'
import { REWINDERS } from './transforms'
import { countGoals, rewindMatchDetails } from './transforms/matchDetails'
import { rewindPlayerCenter } from './transforms/playerCenter'

/**
 * The rewinders against **matchday 12 of a real league**, captured
 * 2026-12-11 and scrubbed (`test-data/time-machine/README.md`): the fixture
 * list, all nine matches, every fielded player's centre, the rankings of
 * matchdays 11 and 12, one manager's teamcenter, squad and performance.
 *
 * The matchday ran Friday 4 December 19:30Z to Sunday 6 December ~18:20Z.
 */

const bundle = BUNDLE as unknown as Record<string, unknown>
const LEAGUE = '90000001'
const MANAGER = '1000005'
const DAY = 12

function payload<T>(key: string): T {
  const value = bundle[key]
  if (value === undefined) throw new Error(`not captured: ${key}`)
  return structuredClone(value) as T
}

function context(instant: number): RewindContext {
  const read = <T>(
    path: string,
    params?: Record<string, string | number>,
  ): Promise<T> => {
    try {
      return Promise.resolve(
        payload<T>(describeRequest({ url: path, params }).key),
      )
    } catch (error) {
      return Promise.reject(error as Error)
    }
  }
  return {
    instant,
    read,
    fixtures: () => read<MatchdaysResponse>('/v4/competitions/1/matchdays'),
  }
}

/** Run the rewinder the middleware would pick for this request. */
async function rewind<T>(
  instant: number,
  url: string,
  params?: Record<string, string | number>,
): Promise<T> {
  const request = describeRequest({ url, params })
  const rewinder = REWINDERS.find((candidate: AnyRewinder) =>
    candidate.pattern.test(request.path),
  )
  if (rewinder === undefined) throw new Error(`no rewinder for ${url}`)
  return (await rewinder.rewind(payload<never>(request.key), context(instant), {
    path: request.path,
    route: rewinder.pattern.exec(request.path)?.groups ?? {},
    query: request.query,
  })) as T
}

const t = (iso: string) => Date.parse(iso)

/** Every ten minutes from before the Friday kick-off to after Sunday's last. */
const INSTANTS: number[] = []
for (
  let at = t('2026-12-04T19:00:00Z');
  at <= t('2026-12-06T19:00:00Z');
  at += 10 * 60_000
) {
  INSTANTS.push(at)
}

const ranking12 = payload<RankingResponse>(
  `get /v4/leagues/${LEAGUE}/ranking?dayNumber=12`,
)
const ranking11 = payload<RankingResponse>(
  `get /v4/leagues/${LEAGUE}/ranking?dayNumber=11`,
)
const active = ranking12.us.filter((user) => user.pa === true)

async function centrePoints(instant: number, playerId: string) {
  const raw = payload<PlayerCenterResponse>(
    `get /v4/leagues/${LEAGUE}/playercenter/${playerId}?dayNumber=${String(DAY)}`,
  )
  return rewindPlayerCenter(raw, instant).p ?? 0
}

describe('the capture itself', () => {
  it('settles to the ranking: mdp is the eleven less 100 per empty slot', async () => {
    const after = t('2026-12-08T00:00:00Z')
    for (const user of ranking12.us) {
      expect(await managerPointsAt(context(after), LEAGUE, user, DAY)).toBe(
        user.mdp,
      )
    }
  })

  it('carries season totals as of the matchday: sp(12) = sp(11) + mdp(12)', () => {
    for (const user of ranking12.us) {
      const before = ranking11.us.find((entry) => entry.i === user.i)
      expect(user.sp).toBe((before?.sp ?? 0) + user.mdp)
    }
  })

  it('has every match feed adding up to its result', () => {
    for (const key of Object.keys(bundle).filter((k) =>
      k.endsWith('/details'),
    )) {
      const match = payload<MatchDetailsResponse>(key)
      expect(countGoals(match.events ?? [], match.t1, match.t2)).toEqual({
        home: match.t1g,
        away: match.t2g,
      })
    }
  })
})

describe('the invariant: at any instant, totals are the sum of the kept events', () => {
  it('holds for the ranking, every ten minutes of the matchday', async () => {
    for (const instant of INSTANTS) {
      const rewound = await rewind<RankingResponse>(
        instant,
        `/v4/leagues/${LEAGUE}/ranking`,
        { dayNumber: DAY },
      )
      for (const user of active) {
        const row = rewound.us.find((entry) => entry.i === user.i)
        const fielded = (user.lp ?? []).filter((id) => id !== null)
        let sum = 0
        for (const id of fielded) sum += await centrePoints(instant, String(id))
        const started = instant >= t('2026-12-04T19:30:00Z')
        const expected = started
          ? sum - (11 - fielded.length) * EMPTY_SLOT_PENALTY
          : 0
        expect(row?.mdp, new Date(instant).toISOString()).toBe(expected)
        const before = ranking11.us.find((entry) => entry.i === user.i)
        expect(row?.sp).toBe((before?.sp ?? 0) + expected)
      }
    }
  })

  it('holds for the teamcenter, whose eleven sums to the ranking', async () => {
    const user = ranking12.us.find((entry) => entry.i === MANAGER)
    const empty = 11 - (user?.lp ?? []).filter((id) => id !== null).length
    for (const instant of INSTANTS.filter((_, i) => i % 3 === 0)) {
      const [center, ranking] = await Promise.all([
        rewind<TeamcenterResponse>(
          instant,
          `/v4/leagues/${LEAGUE}/users/${MANAGER}/teamcenter`,
          { dayNumber: DAY },
        ),
        rewind<RankingResponse>(instant, `/v4/leagues/${LEAGUE}/ranking`, {
          dayNumber: DAY,
        }),
      ])
      const rows = (center.lp ?? []).reduce((sum, row) => sum + (row.p ?? 0), 0)
      const mdp = ranking.us.find((entry) => entry.i === MANAGER)?.mdp ?? 0
      if (instant < t('2026-12-04T19:30:00Z')) expect(mdp).toBe(0)
      else expect(rows - empty * EMPTY_SLOT_PENALTY).toBe(mdp)
    }
  })

  it('holds for the manager’s performance', async () => {
    const instant = t('2026-12-05T15:30:00Z')
    const [perf, ranking] = await Promise.all([
      rewind<ManagerPerformanceResponse>(
        instant,
        `/v4/leagues/${LEAGUE}/managers/${MANAGER}/performance`,
      ),
      rewind<RankingResponse>(instant, `/v4/leagues/${LEAGUE}/ranking`, {
        dayNumber: DAY,
      }),
    ])
    const season = perf.it?.at(-1)
    const day12 = season?.it.find((entry) => entry.day === DAY)
    const row = ranking.us.find((entry) => entry.i === MANAGER)
    expect(day12?.mdp).toBe(row?.mdp)
    expect(day12?.cur).toBe(true)
    expect(season?.it.find((entry) => entry.day === DAY + 1)?.mdp).toBe(0)
    expect(
      season?.it.find((entry) => entry.day === DAY + 2)?.mdp,
    ).toBeUndefined()
    expect(season?.tp).toBe(row?.sp)
  })
})

describe('matches and fixtures agree', () => {
  it('scores every fixture as its match page does', async () => {
    for (const instant of INSTANTS.filter((_, i) => i % 2 === 0)) {
      const fixtures = await rewind<MatchdaysResponse>(
        instant,
        '/v4/competitions/1/matchdays',
      )
      const matchday = fixtures.it.find((entry) => entry.day === DAY)
      for (const fixture of matchday?.it ?? []) {
        const match = rewindMatchDetails(
          payload<MatchDetailsResponse>(
            `get /v4/matches/${fixture.mi}/details`,
          ),
          instant,
        )
        if (Date.parse(fixture.dt) > instant) {
          expect(fixture.t1g).toBeUndefined()
          expect(match.events).toEqual([])
        } else {
          expect([fixture.t1g, fixture.t2g]).toEqual([match.t1g, match.t2g])
        }
      }
      expect(fixtures.day).toBe(
        instant < t('2026-12-06T18:20:00Z') ? DAY : DAY + 1,
      )
    }
  })

  it('rewinds the table to before the matchday, then plays it back in', async () => {
    const before = await rewind<{ it: Array<{ mc: number; cp: number }> }>(
      t('2026-12-04T12:00:00Z'),
      '/v4/competitions/1/table',
    )
    expect(before.it.every((row) => row.mc === 11)).toBe(true)
    const after = await rewind<{ it: Array<{ mc: number }> }>(
      t('2026-12-08T12:00:00Z'),
      '/v4/competitions/1/table',
    )
    const real = payload<{ it: Array<{ mc: number }> }>(
      'get /v4/competitions/1/table',
    )
    expect(after.it.map((row) => row.mc)).toEqual(real.it.map((row) => row.mc))
  })
})

describe('a player before, during and after his match', () => {
  // Chaïbi (7277): Frankfurt 2:1 Bremen, Saturday 17:30Z, 256 points.
  const url = `/v4/leagues/${LEAGUE}/players/7277`
  const raw = payload<PlayerDetailResponse>(`get ${url}`)

  it('has no points for matchday 12 before kick-off, and its season without them', async () => {
    const detail = await rewind<PlayerDetailResponse>(
      t('2026-12-05T15:30:00Z'),
      url,
    )
    expect(detail.day).toBe(DAY)
    expect(detail.ph?.[0]).toEqual({ hp: false })
    expect(detail.tp).toBe((raw.tp ?? 0) - 256)
    expect(detail.g).toBe(0)
    expect(detail.mdsum?.[0]).toMatchObject({ day: DAY, mdst: 0, cur: true })
  })

  it('is untouched in substance once the matchday is over', async () => {
    const detail = await rewind<PlayerDetailResponse>(
      t('2026-12-08T12:00:00Z'),
      url,
    )
    expect(detail.ph).toEqual(raw.ph)
    expect(detail.tp).toBe(raw.tp)
    expect(detail.ap).toBe(raw.ap)
  })

  it('reads the previous matchday as current before this one starts', async () => {
    const detail = await rewind<PlayerDetailResponse>(
      t('2026-12-03T12:00:00Z'),
      url,
    )
    expect(detail.day).toBe(DAY - 1)
    expect(detail.ph?.[0]).toEqual(raw.ph?.[1])
  })

  it('has its performance entry for matchday 12 empty before kick-off', async () => {
    const perf = await rewind<PlayerPerformanceResponse>(
      t('2026-12-05T15:30:00Z'),
      `${url}/performance`,
    )
    const entry = perf.it.at(-1)?.ph.find((match) => match.day === DAY)
    expect(entry?.p).toBeUndefined()
    expect(entry?.mdst).toBe(0)
    expect(entry?.tp).toBe((raw.tp ?? 0) - 256)
  })
})

describe('squads', () => {
  it('give each player his season total at the instant', async () => {
    const instant = t('2026-12-04T12:00:00Z')
    const squad = await rewind<ManagerSquadResponse>(
      instant,
      `/v4/leagues/${LEAGUE}/managers/${MANAGER}/squad`,
    )
    for (const player of squad.it) {
      const perf = payload<PlayerPerformanceResponse>(
        `get /v4/leagues/${LEAGUE}/players/${player.pi}/performance`,
      )
      const before = (perf.it.at(-1)?.ph ?? [])
        .filter((match) => match.day < DAY)
        .reduce((sum, match) => sum + (match.p ?? 0), 0)
      expect(player.p ?? 0, player.pn).toBe(before)
    }
  })
})
