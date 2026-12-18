import { describe, expect, it } from 'vitest'

import { league, manager, player } from '@/lib/dritteHalbzeit/fixture'
import { plansoll } from '@/lib/dritteHalbzeit/plansoll'
import type {
  RankPage,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'

/**
 * *Plansoll* — every manager's eleven against pointcast's frozen forecast.
 * Each squad here is eleven players; a test says what each scored and what
 * the model expected of him, and the manager's points are the sum.
 */

interface Side {
  manager: ReportManager
  fielded: ReportPlayer[]
  bench: ReportPlayer[]
  /** Player id → xP, for the players the forecast covers. */
  xp: Record<string, number>
}

/**
 * Eleven at `points` each against `xp` each, with per-slot overrides; `xp`
 * `undefined` on a slot leaves him out of the forecast.
 */
function side(
  name: string,
  {
    points = 50,
    xp = 50,
    overrides = {},
    bench = [],
    isViewer = false,
  }: {
    points?: number
    xp?: number
    overrides?: Record<
      number,
      { points?: number; xp?: number | undefined; name?: string }
    >
    bench?: Array<{ points: number; xp: number }>
    isViewer?: boolean
  } = {},
): Side {
  const map: Record<string, number> = {}
  const fielded = Array.from({ length: 11 }, (_, index) => {
    const slot = overrides[index] ?? {}
    const one = player({
      points: slot.points ?? points,
      name: slot.name ?? `${name}-${String(index)}`,
    })
    const value = 'xp' in slot ? slot.xp : xp
    if (value !== undefined) map[one.id] = value
    return one
  })
  const benched = bench.map((entry, index) => {
    const one = player({
      points: entry.points,
      wasFielded: false,
      name: `${name}-bank-${String(index)}`,
    })
    map[one.id] = entry.xp
    return one
  })
  const total = fielded.reduce((sum, one) => sum + one.points, 0)
  return {
    manager: manager({ name, points: total, isViewer }),
    fielded,
    bench: benched,
    xp: map,
  }
}

function leagueOf(
  sides: Side[],
  forecast: { backfilled?: boolean } | null = {},
): ReportInput {
  return league({
    managers: sides.map((entry) => entry.manager),
    squads: Object.fromEntries(
      sides.map((entry) => [
        entry.manager.id,
        { fielded: entry.fielded, bench: entry.bench },
      ]),
    ),
    ...(forecast === null
      ? {}
      : {
          forecast: {
            byPlayerId: Object.assign({}, ...sides.map((entry) => entry.xp)),
            ...forecast,
          },
        }),
  })
}

function pageOf(input: ReportInput): RankPage {
  const page = plansoll(input)
  if (page?.shape !== 'rank') throw new Error('expected a rank page')
  return page
}

describe('Plansoll', () => {
  it('ranks every manager by scored minus expected, largest first', () => {
    // Expected 550 each; scored 660, 440 and 560.
    const a = side('Anna', { points: 60 })
    const b = side('Ben', { points: 40 })
    const c = side('Cem', { overrides: { 0: { points: 60 } } })
    const page = pageOf(leagueOf([b, c, a]))

    expect(page.rows.map((row) => row.face.name)).toEqual([
      'Anna',
      'Cem',
      'Ben',
    ])
    expect(page.rows.map((row) => row.value)).toEqual(['+110', '+10', '-110'])
    expect(page.rows[0]?.secondary).toContain('Soll 550 · Ist 660')
    expect(page.rows[0]?.tone).toBe('positive')
    expect(page.rows[2]?.tone).toBe('negative')
  })

  it('names the Überflieger, the Bruchlandung and the Punktlandung', () => {
    const a = side('Anna', { points: 70 }) // +220
    const b = side('Ben', { points: 30 }) // −220
    const c = side('Cem', { overrides: { 0: { points: 45 } } }) // −5
    const d = side('Dora', { points: 55 }) // +55
    const page = pageOf(leagueOf([a, b, c, d]))

    const secondary = (name: string) =>
      page.rows.find((row) => row.face.name === name)?.secondary ?? ''
    expect(secondary('Anna')).toMatch(/^Überflieger · /)
    expect(secondary('Ben')).toMatch(/^Bruchlandung · /)
    expect(secondary('Cem')).toMatch(/^Punktlandung · /)
    expect(secondary('Dora')).toMatch(/^Soll /)

    expect(page.figure?.value).toBe(220)
    expect(page.figure?.format).toBe('signed')
    expect(page.figure?.caption).toContain('Überflieger: Anna')
    expect(page.note).toContain('Bruchlandung: Ben')
    expect(page.note).toContain('Punktlandung: Cem, nur 5 daneben')
  })

  it('leads with the Bruchlandung when nobody beat the forecast', () => {
    const a = side('Anna', { points: 40 }) // −110
    const b = side('Ben', { points: 30 }) // −220
    const c = side('Cem', { overrides: { 0: { points: 48 } } }) // −2
    const page = pageOf(leagueOf([a, b, c]))

    expect(page.figure?.value).toBe(-220)
    expect(page.figure?.caption).toContain('Bruchlandung: Ben')
    expect(page.note).not.toContain('Bruchlandung')
    expect(page.note).toContain('Punktlandung: Cem')
  })

  it('names the player who pulled hardest in the row’s direction', () => {
    const a = side('Anna', {
      overrides: {
        2: { points: 180, name: 'Kane' }, // +130
        5: { points: 120, name: 'Olise' }, // +70
        8: { points: 20, name: 'Wirtz' }, // −30
      },
    })
    const b = side('Ben', {
      overrides: {
        1: { points: -40, name: 'Upamecano' }, // −90
        4: { points: 10, name: 'Kimmich' }, // −40
        7: { points: 120, name: 'Musiala' }, // +70
      },
    })
    const c = side('Cem')
    const page = pageOf(leagueOf([a, b, c]))

    const sub = (name: string) =>
      page.rows.find((row) => row.face.name === name)?.face.sub
    expect(sub('Anna')).toBe('Kane +130 zur Prognose')
    expect(sub('Ben')).toBe('Upamecano -90 zur Prognose')
    // Dead on: nobody pulled either way.
    expect(sub('Cem')).toBeUndefined()
  })

  it('sums the eleven only, not the bench', () => {
    const a = side('Anna', { bench: [{ points: 300, xp: 10 }] })
    const b = side('Ben', { points: 60 })
    const c = side('Cem', { points: 40 })
    const page = pageOf(leagueOf([a, b, c]))

    expect(page.rows.find((row) => row.face.name === 'Anna')?.value).toBe('0')
  })

  it('leaves out a manager whose eleven the forecast covers too thinly', () => {
    // Four of eleven without a forecast: 7 < 70 % of 11.
    const thin = side('Thin', {
      overrides: {
        0: { xp: undefined },
        1: { xp: undefined },
        2: { xp: undefined },
        3: { xp: undefined },
      },
    })
    // Three without: 8 ≥ 7.7, still in, and they count as nought expected.
    const enough = side('Enough', {
      overrides: {
        0: { xp: undefined },
        1: { xp: undefined },
        2: { xp: undefined },
      },
    })
    const others = [side('Anna'), side('Ben'), side('Cem')]
    const page = pageOf(leagueOf([thin, enough, ...others]))

    const names = page.rows.map((row) => row.face.name)
    expect(names).not.toContain('Thin')
    expect(names).toContain('Enough')
    expect(page.rows.find((row) => row.face.name === 'Enough')?.value).toBe(
      '+150',
    )
  })

  it('drops the card when fewer than three managers remain', () => {
    const thin = side('Thin', {
      overrides: Object.fromEntries(
        Array.from({ length: 5 }, (_, index) => [index, { xp: undefined }]),
      ),
    })
    expect(plansoll(leagueOf([thin, side('Anna'), side('Ben')]))).toBeNull()
  })

  it('drops the card without a forecast', () => {
    const input = leagueOf([side('Anna'), side('Ben'), side('Cem')], null)
    expect(plansoll(input)).toBeNull()
  })

  it('says so when the forecast was calculated afterwards', () => {
    const sides = () => [side('Anna'), side('Ben'), side('Cem')]
    expect(pageOf(leagueOf(sides())).kicker).toBe(
      'Die Elf gegen die Prognose vom Anpfiff',
    )
    expect(pageOf(leagueOf(sides(), { backfilled: true })).kicker).toBe(
      'Die Elf gegen die nachträglich berechnete Prognose',
    )
  })
})
