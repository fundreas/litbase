import { describe, expect, it } from 'vitest'

import type { PositionKey } from '@/api/models'
import { league, manager, player } from '@/lib/dritteHalbzeit/fixture'
import { perfectEleven } from '@/lib/dritteHalbzeit/helpers'
import {
  haetteHaette,
  perfectElevenOf,
  siegVerschenkt,
} from '@/lib/dritteHalbzeit/perfekteElf'
import type {
  LineupPage,
  RankPage,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'

/**
 * *Hätte, hätte, Fahrradkette* — the league's perfect elevens. Every squad
 * here is a 4-4-2 on the pitch and a bench of four, one per line, so a test
 * only has to say which points sit where.
 */

const LAYOUT: PositionKey[] = [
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

/** Eleven at `each` points in a 4-4-2, with optional per-slot overrides. */
function fielded(
  each = 10,
  overrides: Partial<Record<number, Partial<ReportPlayer>>> = {},
): ReportPlayer[] {
  return LAYOUT.map((position, index) =>
    player({
      position,
      points: each,
      name: `${position}${String(index)}`,
      ...overrides[index],
    }),
  )
}

/** One bench man per line, on `each` points unless told otherwise. */
function bench(
  each = 0,
  overrides: Partial<Record<PositionKey, Partial<ReportPlayer>>> = {},
): ReportPlayer[] {
  return (['gk', 'def', 'mid', 'fwd'] as const).map((position) =>
    player({
      position,
      points: each,
      wasFielded: false,
      name: `bank-${position}`,
      ...overrides[position],
    }),
  )
}

function sum(players: readonly ReportPlayer[]): number {
  return players.reduce((total, one) => total + one.points, 0)
}

/** A manager whose `points` are exactly what their eleven scored. */
function managerFor(
  eleven: readonly ReportPlayer[],
  extra: Partial<ReportManager> = {},
): ReportManager {
  const empty = 11 - eleven.length
  return manager({
    points: sum(eleven) - empty * 100,
    fieldedCount: eleven.length,
    ...extra,
  })
}

function rankOf(input: Parameters<typeof haetteHaette>[0]): RankPage {
  const page = haetteHaette(input)
  if (page === null || page.shape !== 'rank') throw new Error('no rank page')
  return page
}

describe('Hätte, hätte, Fahrradkette', () => {
  it('ranks by the perfect eleven and reports the gap to the real score', () => {
    const elevenA = fielded(10)
    const elevenB = fielded(20)
    const elevenC = fielded(5)
    const a = managerFor(elevenA, { name: 'Anna' })
    const b = managerFor(elevenB, { name: 'Bernd' })
    const c = managerFor(elevenC, { name: 'Cem' })
    const input = league({
      managers: [a, b, c],
      squads: {
        // Anna left a 90-point striker on the bench.
        [a.id]: {
          fielded: elevenA,
          bench: bench(0, { fwd: { points: 90, name: 'Kane' } }),
        },
        [b.id]: { fielded: elevenB, bench: bench(0) },
        [c.id]: { fielded: elevenC, bench: bench(0) },
      },
    })

    const page = rankOf(input)
    // Bernd 220, Anna 110 − 10 + 90 = 190, Cem 55.
    expect(page.rows.map((row) => row.face.name)).toEqual([
      'Bernd',
      'Anna',
      'Cem',
    ])
    expect(page.rows[0]?.value).toBe('220 Pkt')
    const anna = page.rows[1]
    expect(anna?.value).toBe('190 Pkt')
    expect(anna?.secondary).toBe('110 gespielt · 80 liegen gelassen')
    expect(anna?.face.sub).toBe('Kane mit 90 auf der Bank')
    // The biggest gap is the figure, and it names whose it was.
    expect(page.figure?.value).toBe(80)
    expect(page.figure?.caption).toContain('Anna')
    expect(page.group).toBe('lineup')
    expect(page.scope).toBe('league')
  })

  it('gives a manager at zero gap their own line', () => {
    const elevenA = fielded(10)
    const elevenB = fielded(10)
    const elevenC = fielded(10)
    const a = managerFor(elevenA, { name: 'Anna' })
    const b = managerFor(elevenB, { name: 'Bernd' })
    const c = managerFor(elevenC, { name: 'Cem' })
    const input = league({
      managers: [a, b, c],
      squads: {
        [a.id]: { fielded: elevenA, bench: bench(0, { mid: { points: 40 } }) },
        [b.id]: { fielded: elevenB, bench: bench(0) },
        [c.id]: { fielded: elevenC, bench: bench(0, { def: { points: 15 } }) },
      },
    })

    const page = rankOf(input)
    const bernd = page.rows.find((row) => row.face.name === 'Bernd')
    expect(bernd?.secondary).toBe('110 gespielt · nichts liegen gelassen')
    expect(bernd?.face.sub).toBe('alles richtig gemacht')
    expect(page.note).toContain('Bernd stellte die perfekte Elf auf.')
  })

  it('names the closest manager when nobody was perfect', () => {
    const elevens = [fielded(10), fielded(10), fielded(10)]
    const managers = elevens.map((eleven, index) =>
      managerFor(eleven, { name: ['Anna', 'Bernd', 'Cem'][index] }),
    )
    const input = league({
      managers,
      squads: Object.fromEntries(
        managers.map((one, index) => [
          one.id,
          {
            fielded: elevens[index],
            bench: bench(0, { fwd: { points: 20 + index * 30 } }),
          },
        ]),
      ),
    })
    expect(rankOf(input).note).toBe('Am nächsten dran: Anna, 10 Pkt daneben.')
  })

  it('reads a gap from empty slots as one', () => {
    const ten = fielded(10).slice(0, 10) // the second striker never named
    const a = managerFor(ten, { name: 'Lücke' })
    const full = [fielded(10), fielded(10)]
    const others = full.map((eleven) => managerFor(eleven))
    const input = league({
      managers: [a, ...others],
      squads: {
        [a.id]: {
          fielded: ten,
          bench: bench(0, { fwd: { points: 4, name: 'Joker' } }),
        },
        ...Object.fromEntries(
          others.map((one, index) => [
            one.id,
            { fielded: full[index], bench: bench(0) },
          ]),
        ),
      },
    })

    const entry = perfectElevenOf(input, a)
    // 100 played − 100 penalty = 0; the perfect eleven is the ten plus Joker.
    expect(entry?.actual).toBe(0)
    expect(entry?.best).toBe(104)
    expect(entry?.gap).toBe(104)
    expect(entry?.emptyCost).toBe(100)
    expect(entry?.madeWay).toEqual([])

    const row = rankOf(input).rows.find((one) => one.face.name === 'Lücke')
    expect(row?.face.sub).toBe('1 Platz leer, Joker mit 4 auf der Bank')

    const detail = row?.detail as LineupPage
    expect(detail.lines).toContainEqual({
      label: 'Leerer Platz',
      value: '1 · −100 Pkt',
      tone: 'negative',
    })
    expect(detail.note).toContain('ein Platz blieb leer')
  })

  it('leaves out a manager whose positions are unknown', () => {
    const blind = fielded(10).map(({ position: _position, ...rest }) => rest)
    const a = managerFor(blind, { name: 'Blind' })
    const elevens = [fielded(10), fielded(10), fielded(10)]
    const others = elevens.map((eleven) => managerFor(eleven))
    const input = league({
      managers: [a, ...others],
      squads: {
        [a.id]: { fielded: blind, bench: bench(0) },
        ...Object.fromEntries(
          others.map((one, index) => [
            one.id,
            { fielded: elevens[index], bench: bench(0) },
          ]),
        ),
      },
    })
    expect(perfectElevenOf(input, a)).toBeUndefined()
    expect(rankOf(input).rows.map((row) => row.id)).not.toContain(a.id)
  })

  it('leaves out a manager with a scorer of unknown position', () => {
    const eleven = fielded(10)
    const a = managerFor(eleven)
    const input = league({
      managers: [a],
      squads: {
        // 30 points, and nobody knows where he plays: he might belong in.
        [a.id]: {
          fielded: eleven,
          bench: [player({ points: 30, wasFielded: false })],
        },
      },
    })
    expect(perfectElevenOf(input, a)).toBeUndefined()
  })

  it('tolerates an unplaced man on nought, as the line pages do', () => {
    const eleven = fielded(10)
    const a = managerFor(eleven)
    const input = league({
      managers: [a],
      squads: {
        [a.id]: {
          fielded: eleven,
          bench: [...bench(0), player({ points: 0, wasFielded: false })],
        },
      },
    })
    expect(perfectElevenOf(input, a)?.gap).toBe(0)
  })

  it('drops out with fewer than three managers it can compute', () => {
    const elevens = [fielded(10), fielded(10)]
    const managers = elevens.map((eleven) => managerFor(eleven))
    const blind = fielded(10).map(({ position: _position, ...rest }) => rest)
    const c = managerFor(blind)
    const input = league({
      managers: [...managers, c],
      squads: {
        ...Object.fromEntries(
          managers.map((one, index) => [
            one.id,
            { fielded: elevens[index], bench: bench(0) },
          ]),
        ),
        [c.id]: { fielded: blind, bench: bench(0) },
      },
    })
    expect(haetteHaette(input)).toBeNull()
  })

  describe('in a duel league', () => {
    function duelLeague(margin: number, isDuelMode = true) {
      const elevenA = fielded(10)
      const elevenB = fielded(10, { 0: { points: 10 + margin } })
      const elevenC = fielded(10)
      const a = managerFor(elevenA, { name: 'Anna' })
      const b = managerFor(elevenB, { name: 'Bernd' })
      const c = managerFor(elevenC, { name: 'Cem' })
      a.duel = { opponentId: b.id }
      b.duel = { opponentId: a.id }
      return {
        a,
        input: league({
          isDuelMode,
          managers: [a, b, c],
          squads: {
            // Anna left 50 on the bench.
            [a.id]: {
              fielded: elevenA,
              bench: bench(0, { mid: { points: 60, name: 'Musiala' } }),
            },
            [b.id]: { fielded: elevenB, bench: bench(0) },
            [c.id]: { fielded: elevenC, bench: bench(0) },
          },
        }),
      }
    }

    function siegOf(input: Parameters<typeof siegVerschenkt>[0]): RankPage {
      const page = siegVerschenkt(input)
      if (page === null || page.shape !== 'rank') throw new Error('no card')
      return page
    }

    it('keeps the lost duel off the perfect-eleven rows', () => {
      const { a, input } = duelLeague(12)
      const page = rankOf(input)
      const row = page.rows.find((one) => one.id === a.id)
      expect(row?.secondary).toBe('110 gespielt · 50 liegen gelassen')
      expect(page.note ?? '').not.toContain('Duell')
    })

    it('lists the duel the perfect eleven would have won on its own card', () => {
      const { a, input } = duelLeague(12)
      const page = siegOf(input)
      expect(page.rows.map((row) => row.id)).toEqual([a.id])
      const row = page.rows[0]
      expect(row?.face.sub).toBe('gegen Bernd')
      expect(row?.value).toBe('160 Pkt')
      expect(row?.secondary).toBe(
        '110 gespielt · Duell gegen Bernd um 12 verloren',
      )
      expect(page.figure?.value).toBe(1)
      expect(page.figure?.caption).toContain('Duell')
      const detail = row?.detail as LineupPage | undefined
      expect(detail?.note).toContain('um 12 verloren')
    })

    it('counts a drawn duel as one the perfect eleven would have won', () => {
      const { input } = duelLeague(0)
      expect(siegOf(input).rows[0]?.secondary).toContain(
        'Unentschieden gegen Bernd',
      )
    })

    it('has no card when the gap would not have been enough', () => {
      const { input } = duelLeague(70)
      expect(siegVerschenkt(input)).toBeNull()
    })

    it('asks about the matchday win in a classic league', () => {
      const { a, input } = duelLeague(12, false)
      const page = siegOf(input)
      const row = page.rows.find((one) => one.id === a.id)
      expect(row?.face.sub).toBe('vor Bernd')
      expect(row?.secondary).toBe('110 gespielt · Spieltagssieg um 12 verpasst')
      expect(page.figure?.caption).toContain('Spieltag')
    })
  })

  describe('the lineup behind a row', () => {
    it('draws the eleven in its formation, with the bench marked', () => {
      // A 4-4-2 on the pitch; the bench holds a striker on 50. The perfect
      // eleven drops the weakest midfielder for him: 4-3-3.
      const eleven = fielded(10, { 5: { points: 2, name: 'Schwach' } })
      const a = managerFor(eleven, { name: 'Anna' })
      const others = [fielded(10), fielded(10)]
      const managers = others.map((one) => managerFor(one))
      const input = league({
        managers: [a, ...managers],
        squads: {
          [a.id]: {
            fielded: eleven,
            bench: bench(0, { fwd: { points: 50, name: 'Kane' } }),
          },
          ...Object.fromEntries(
            managers.map((one, index) => [
              one.id,
              { fielded: others[index], bench: bench(0) },
            ]),
          ),
        },
      })

      const row = rankOf(input).rows.find((one) => one.id === a.id)
      const detail = row?.detail as LineupPage
      expect(detail.shape).toBe('lineup')
      expect(detail.id).toBe(`haette-haette:${a.id}`)
      expect(detail.title).toBe('Anna')
      expect(detail.formation).toBe('4-3-3')
      expect(detail.rows.map((line) => line.label)).toEqual([
        'Sturm',
        'Mittelfeld',
        'Abwehr',
        'Tor',
      ])
      expect(detail.rows.map((line) => line.slots.length)).toEqual([3, 3, 4, 1])
      const tagged = detail.rows
        .flatMap((line) => line.slots)
        .filter((slot) => slot.tag !== undefined)
      expect(tagged.map((slot) => [slot.face.name, slot.tag])).toEqual([
        ['Kane', 'Bank'],
      ])
      expect(detail.lines[0]).toEqual({
        label: 'Formation',
        value: '4-3-3 statt 4-4-2',
      })
      expect(detail.out?.rows.map((one) => one.face.name)).toEqual(['Schwach'])
      expect(detail.figure).toMatchObject({
        value: 150,
        caption: 'statt 102 gespielt',
      })
    })

    it('keeps the formation that was played when another is only level', () => {
      // Everyone on 10: every formation scores 110, and 4-4-2 was played.
      const eleven = fielded(10)
      const result = perfectEleven([...eleven, ...bench(10)], {
        def: 4,
        mid: 4,
        fwd: 2,
      })
      expect(result?.formation).toEqual({ def: 4, mid: 4, fwd: 2 })
      // …and a benched man level with a starter stays benched.
      expect(result?.players.every((one) => one.wasFielded)).toBe(true)
    })

    it('says the formation matched when it did', () => {
      const elevens = [fielded(10), fielded(10), fielded(10)]
      const managers = elevens.map((eleven) => managerFor(eleven))
      const input = league({
        managers,
        squads: Object.fromEntries(
          managers.map((one, index) => [
            one.id,
            { fielded: elevens[index], bench: bench(0) },
          ]),
        ),
      })
      const detail = rankOf(input).rows[0]?.detail as LineupPage
      expect(detail.lines[0]?.value).toBe('4-4-2, wie gespielt')
      expect(detail.out).toBeUndefined()
      expect(detail.note).toBe(
        'Genau diese Elf stand auf dem Platz. Mehr ging nicht.',
      )
    })
  })
})
