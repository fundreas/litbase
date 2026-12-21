import { describe, expect, it } from 'vitest'

import { transferbilanz } from '@/lib/dritteHalbzeit/activityPages'
import {
  eleven,
  event,
  league,
  manager,
  player,
} from '@/lib/dritteHalbzeit/fixture'
import {
  abstandZurSpitze,
  abwehrbollwerk,
  prunkstueck,
  sturmflaute,
  teuersterFlop,
} from '@/lib/dritteHalbzeit/insightPages'
import {
  koenigUndKellerkind,
  kursraketeElf,
  nullnummern,
  zauberfuesse,
} from '@/lib/dritteHalbzeit/pages'
import {
  nachspiel,
  punkteProMinute,
  torjaegerTabelle,
} from '@/lib/dritteHalbzeit/rankingPages'
import {
  appealOf,
  honoursOf,
  siegerehrung,
} from '@/lib/dritteHalbzeit/siegerehrung'
import type {
  RankPage,
  ReportManager,
  StatPage,
  TallyPage,
} from '@/lib/dritteHalbzeit/types'

/**
 * The refinements of 2026-12-15 — each test here is one of Andreas' notes on
 * the report, pinned so it cannot quietly come undone.
 */

const previous = (seasonPoints: number) => ({
  seasonPlacement: 1,
  seasonPoints,
  teamValue: 1,
  points: 0,
})

describe('goals are one matchday of goals', () => {
  /**
   * The bug behind "Torjäger counts every matchday": a conceded goal was
   * classified as a goal, and every player on the pitch gets one per goal
   * against. The classifier is fixed in `events.ts`; this pins the counting.
   */
  it('does not count goals conceded, and does count penalties', () => {
    const a = manager({ name: 'Trifft' })
    const b = manager({ name: 'Kassiert' })
    const input = league({
      managers: [a, b],
      squads: {
        [a.id]: {
          fielded: [
            player({
              events: [
                event({ category: 'goal' }),
                event({ category: 'penaltyScored' }),
              ],
            }),
          ],
        },
        [b.id]: {
          fielded: [
            player({
              events: [
                event({ category: 'goalConceded' }),
                event({ category: 'goalConceded' }),
                event({ category: 'goalConceded' }),
                event({ category: 'secondAssist' }),
              ],
            }),
          ],
        },
      },
    })

    const table = torjaegerTabelle(input) as RankPage
    expect(table.rows.map((row) => row.value)).toEqual(['2 Tore', '0 Tore'])

    const tally = zauberfuesse(input) as TallyPage
    expect(tally.groups.find((group) => group.label === 'Tore')?.count).toBe(2)
  })
})

describe('punkteProMinute', () => {
  it('divides the points of the eleven by the minutes it really played', () => {
    const sharp = manager({ name: 'Scharf' })
    const dull = manager({ name: 'Stumpf' })
    const page = punkteProMinute(
      league({
        managers: [dull, sharp],
        squads: {
          [sharp.id]: {
            fielded: [
              // Kickbase's own figure wins over the estimate of ninety.
              player({ points: 120, minutes: 60 }),
              // Neither minutes nor a breakdown: counts on neither side.
              player({ points: 500, hasBreakdown: false }),
            ],
          },
          [dull.id]: {
            fielded: [
              player({ points: 45 }),
              // Came on for the last half hour.
              player({ points: 15, cameOnAsSub: true, leftAtMinute: 60 }),
              player({ points: 0, didPlay: false }),
            ],
          },
        },
      }),
    ) as RankPage
    expect(page.rows.map((row) => row.face.name)).toEqual(['Scharf', 'Stumpf'])
    expect(page.rows.map((row) => row.value)).toEqual([
      '2,00 Pkt/Min.',
      '0,50 Pkt/Min.',
    ])
    expect(page.rows[1]?.secondary).toBe('60 Pkt in 120 Min.')
  })
})

describe('nachspiel', () => {
  it('ranks the net of what was corrected after the whistle', () => {
    const up = manager({ name: 'Plus' })
    const down = manager({ name: 'Minus' })
    const none = manager({ name: 'Nichts' })
    const page = nachspiel(
      league({
        managers: [down, none, up],
        squads: {
          [up.id]: {
            fielded: [player({ correction: 5 }), player({ correction: -2 })],
          },
          [down.id]: { fielded: [player({ correction: -4 }), player()] },
          [none.id]: { fielded: [player()] },
        },
      }),
    ) as RankPage
    expect(page.rows.map((row) => row.face.name)).toEqual([
      'Plus',
      'Nichts',
      'Minus',
    ])
    expect(page.rows.map((row) => row.value)).toEqual([
      '+3 Pkt',
      '0 Pkt',
      '-4 Pkt',
    ])
    expect(page.rows.map((row) => row.secondary)).toEqual([
      '2 Spieler korrigiert',
      'Keine Korrektur',
      '1 Spieler korrigiert',
    ])
  })

  it('drops out when nothing was corrected', () => {
    const one = manager({ name: 'Eins' })
    const two = manager({ name: 'Zwei' })
    expect(
      nachspiel(
        league({
          managers: [one, two],
          squads: {
            [one.id]: { fielded: [player()] },
            [two.id]: { fielded: [player()] },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('kursraketeElf', () => {
  it('ranks what the market did to the eleven alone', () => {
    const up = manager({ name: 'Rauf' })
    const down = manager({ name: 'Runter' })
    const page = kursraketeElf(
      league({
        managers: [down, up],
        squads: {
          [up.id]: {
            fielded: [
              player({
                name: 'Rakete',
                marketValue: 12_000_000,
                previousMarketValue: 10_000_000,
              }),
              // No value a week ago: left out rather than counted as a gain.
              player({ marketValue: 5_000_000 }),
            ],
          },
          [down.id]: {
            fielded: [
              player({
                name: 'Absturz',
                marketValue: 4_000_000,
                previousMarketValue: 5_000_000,
              }),
            ],
          },
        },
      }),
    ) as RankPage

    expect(page.rows.map((row) => row.face.name)).toEqual(['Rauf', 'Runter'])
    expect(page.rows[0]?.tone).toBe('positive')
    expect(page.rows[1]?.tone).toBe('negative')
    expect(page.rows[0]?.face.sub).toContain('Rakete')
    expect(page.note).toContain('Absturz')
  })
})

describe('the line pages', () => {
  const lineup = (def: number, fwd: number) => [
    player({ position: 'gk', points: 20 }),
    player({ position: 'def', points: def, name: 'Abwehrchef' }),
    player({ position: 'mid', points: 50 }),
    player({ position: 'fwd', points: fwd, name: 'Mittelstürmer' }),
  ]

  it('ranks the defence best first and the attack worst first', () => {
    const wall = manager({ name: 'Mauer' })
    const sieve = manager({ name: 'Sieb' })
    const input = league({
      managers: [sieve, wall],
      squads: {
        [wall.id]: { fielded: lineup(120, 5) },
        [sieve.id]: { fielded: lineup(-10, 90) },
      },
    })

    const defence = abwehrbollwerk(input) as RankPage
    expect(defence.rows[0]?.face.name).toBe('Mauer')
    expect(defence.rows[0]?.face.sub).toContain('Abwehrchef')

    const attack = sturmflaute(input) as RankPage
    expect(attack.rows[0]?.face.name).toBe('Mauer')
    // 5 from the attack against 20 from the keeper.
    expect(attack.note).toContain('Torwart')

    const both = prunkstueck(input) as RankPage
    const mine = both.rows.find((row) => row.face.name === 'Mauer')
    expect(mine?.value).toContain('Abwehr')
    expect(mine?.face.sub).toContain('Sturm')
  })
})

describe('teuersterFlop', () => {
  it('lists places two to five under the flop', () => {
    const owner = manager({ name: 'Zahlt' })
    const page = teuersterFlop(
      league({
        managers: [owner],
        squads: {
          [owner.id]: {
            fielded: [
              player({ name: 'Flop1', marketValue: 30_000_000, points: 1 }),
              player({ name: 'Flop2', marketValue: 20_000_000, points: 2 }),
              player({ name: 'Flop3', marketValue: 10_000_000, points: 5 }),
              player({ name: 'Liefert', marketValue: 40_000_000, points: 200 }),
            ],
          },
        },
      }),
    ) as StatPage

    expect(page.face?.name).toBe('Flop1')
    // The one who delivered is not a runner-up to anything.
    expect(page.runnersUp?.rows.map((row) => row.face.name)).toEqual([
      'Flop2',
      'Flop3',
    ])
  })
})

describe('abstandZurSpitze in a duel league', () => {
  const duelManager = (
    name: string,
    duelPoints: number,
    seasonPoints: number,
    extra: Partial<ReportManager> = {},
  ) =>
    manager({
      name,
      seasonPoints,
      points: 100,
      previous: previous(seasonPoints - 100),
      duel: { seasonPoints: duelPoints, previousSeasonPoints: duelPoints },
      ...extra,
    })

  it('gives the gap to a level neighbour in Kickbase points', () => {
    const leader = duelManager('Erste', 21, 9000)
    const above = duelManager('Drüber', 18, 8500)
    const me = duelManager('Ich', 18, 8300, { isViewer: true })
    const below = duelManager('Drunter', 18, 8250)

    const page = abstandZurSpitze(
      league({
        isDuelMode: true,
        viewerId: me.id,
        managers: [below, me, above, leader],
        squads: { [me.id]: { fielded: eleven(me.id) } },
      }),
    ) as StatPage

    // Three duel points behind the leader: that one is a real duel gap.
    expect(page.figure.value).toBe(3)
    expect(page.figure.caption).toBe('Duellpunkte Rückstand')

    const line = (start: string) =>
      page.lines.find((entry) => entry.label.startsWith(start))?.value
    // Level on duel points with both neighbours: "0 Duellpunkte" says nothing.
    expect(line('Auf Drüber')).toBe('200 Pkt · duellpunktgleich')
    expect(line('Vor Drunter')).toBe('50 Pkt · duellpunktgleich')
  })

  it("measures the leader's lead against the runner-up", () => {
    const me = duelManager('Ich', 21, 9000, { isViewer: true })
    const second = duelManager('Zweite', 21, 8700)
    const third = duelManager('Dritte', 15, 8000)

    const page = abstandZurSpitze(
      league({
        isDuelMode: true,
        viewerId: me.id,
        managers: [third, second, me],
        squads: { [me.id]: { fielded: eleven(me.id) } },
      }),
    ) as StatPage

    expect(page.title).toBe('Dein Vorsprung')
    expect(page.figure.value).toBe(300)
    expect(page.figure.format).toBe('points')
    expect(page.figure.caption).toContain('gleichauf')
  })
})

describe('transferbilanz', () => {
  it('ranks realised profit and names the deal behind it', () => {
    const guru = manager({ name: 'Guru' })
    const gambler = manager({ name: 'Zocker' })
    const idle = manager({ name: 'Ruhig' })
    const input = league({
      managers: [gambler, guru, idle],
      squads: {
        [guru.id]: { fielded: eleven(guru.id) },
        [gambler.id]: { fielded: eleven(gambler.id) },
        [idle.id]: { fielded: eleven(idle.id) },
      },
      sales: [
        {
          managerId: guru.id,
          playerId: 'p-a',
          playerName: 'Volltreffer',
          bought: 2_000_000,
          sold: 5_000_000,
          profit: 3_000_000,
          at: '2026-12-08T10:00:00Z',
        },
        {
          managerId: gambler.id,
          playerId: 'p-b',
          playerName: 'Fehlgriff',
          bought: 18_000_000,
          sold: 7_000_000,
          profit: -11_000_000,
          at: '2026-12-09T10:00:00Z',
        },
      ],
    })

    const page = transferbilanz(input) as RankPage
    expect(page.rows.map((row) => row.face.name)).toEqual(['Guru', 'Zocker'])
    expect(page.rows[0]?.tone).toBe('positive')
    expect(page.rows[1]?.face.sub).toContain('Fehlgriff')
    expect(page.figure?.value).toBe(-8_000_000)
    expect(page.note).toContain('1 Manager verkaufte nichts')

    const titles = honoursOf(input).map((honour) => honour.title)
    expect(titles).toContain('Börsenguru')
    expect(titles).toContain('Verzocker')
  })

  it('drops out when nobody sold anything', () => {
    const a = manager()
    expect(
      transferbilanz(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
          sales: [],
        }),
      ),
    ).toBeNull()
  })
})

describe('the new league pages', () => {
  it('names the best and the worst fielded player of the league', () => {
    const a = manager({ name: 'Oben' })
    const b = manager({ name: 'Unten' })
    const page = koenigUndKellerkind(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({ name: 'König', points: 250 }),
              player({ points: 40 }),
            ],
          },
          [b.id]: {
            fielded: [
              player({ name: 'Keller', points: -20 }),
              player({ points: 30 }),
            ],
          },
        },
      }),
    )
    if (page?.shape !== 'duo') throw new Error('expected a duo')
    expect(page.left.face.name).toBe('König')
    expect(page.right.face.name).toBe('Keller')
    expect(page.right.face.sub).toBe('Unten')
  })

  it('counts the starters who scored nothing', () => {
    const a = manager({ name: 'Viele' })
    const b = manager({ name: 'Keine' })
    const page = nullnummern(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 0 }),
              player({ points: -8 }),
              player({ points: 90 }),
            ],
          },
          [b.id]: { fielded: eleven(b.id) },
        },
      }),
    ) as RankPage
    expect(page.rows).toHaveLength(1)
    expect(page.rows[0]?.value).toBe('2×')
    expect(page.figure?.value).toBe(2)
  })
})

describe('siegerehrung, from every statistic', () => {
  const duel = (opponentId: string) => ({ opponentId })

  /**
   * "Too often just the Duellsieger label": a duel winner who leads any
   * ranking at all is called by that ranking, and only a winner with nothing
   * else to their name falls back to *Duellsieger*.
   */
  it('prefers a statistic to the Duellsieger fallback', () => {
    const top = manager({ name: 'Top', points: 400 })
    const cards = manager({ name: 'Karten', points: 300 })
    const plain = manager({ name: 'Schlicht', points: 250 })
    const loserA = manager({ name: 'VerliererA', points: 200 })
    const loserB = manager({ name: 'VerliererB', points: 150 })
    const loserC = manager({ name: 'VerliererC', points: 240 })
    top.duel = duel(loserA.id)
    loserA.duel = duel(top.id)
    cards.duel = duel(loserB.id)
    loserB.duel = duel(cards.id)
    plain.duel = duel(loserC.id)
    loserC.duel = duel(plain.id)

    const managers = [top, cards, plain, loserA, loserB, loserC]
    const page = siegerehrung(
      league({
        isDuelMode: true,
        managers,
        squads: Object.fromEntries(
          managers.map((entry) => [
            entry.id,
            {
              fielded:
                entry === cards
                  ? [
                      ...eleven(entry.id).slice(1),
                      player({ events: [event({ category: 'red' })] }),
                    ]
                  : eleven(entry.id),
            },
          ]),
        ),
      }),
    )
    if (page?.shape !== 'finale') throw new Error('expected a finale')

    const titleOf = (who: ReportManager) =>
      page.titles.find((entry) => entry.managerId === who.id)?.title
    expect(titleOf(top)).toBe('Spieltagssieger')
    expect(titleOf(cards)).not.toBe('Duellsieger')
    // Nobody is called *Duellsieger* twice over: each manager has one title.
    const ids = page.titles.map((entry) => entry.managerId)
    expect(new Set(ids).size).toBe(ids.length)
    // Last place is read out last, never under a medal.
    expect(page.titles.at(-1)?.title).toBe('Rote Laterne')
    expect(page.titles[0]?.title).toBe('Spieltagssieger')
  })

  /**
   * One title each, and the best one they have: a manager who leads several
   * things is told the one worth telling, with nothing in the small print.
   */
  it('shows one title per manager, chosen by appeal and margin', () => {
    const top = manager({ name: 'Top', points: 400 })
    const mid = manager({ name: 'Mitte', points: 300 })
    const low = manager({ name: 'Unten', points: 200 })
    const managers = [top, mid, low]
    // Mitte leaves a little more on the bench than the others (a narrow
    // *Bankdrücker*) and fouls five times as often (a runaway *Holzfäller*).
    const fouls = [1, 10, 2]
    const bench = [90, 100, 95]
    const input = league({
      managers,
      squads: Object.fromEntries(
        managers.map((entry, index) => [
          entry.id,
          {
            fielded: [
              ...eleven(entry.id).slice(1),
              player({
                points: 10,
                events: Array.from({ length: fouls[index] ?? 0 }, () =>
                  event({ category: 'foul', points: -3 }),
                ),
              }),
            ],
            bench: [player({ points: bench[index] ?? 0 })],
          },
        ]),
      ),
    })

    const mine = honoursOf(input).filter(
      (honour) => honour.managerId === mid.id,
    )
    const bankdruecker = mine.find((honour) => honour.title === 'Bankdrücker')
    const holzfaeller = mine.find((honour) => honour.title === 'Holzfäller')
    if (bankdruecker === undefined || holzfaeller === undefined) {
      throw new Error('expected both honours')
    }
    // The better title, won by a whisker, loses to the sillier one won big.
    expect(appealOf(holzfaeller)).toBeGreaterThan(appealOf(bankdruecker))

    const page = siegerehrung(input)
    if (page?.shape !== 'finale') throw new Error('expected a finale')
    const row = page.titles.find((entry) => entry.managerId === mid.id)
    // Whatever Mitte holds, the row is the single best of it — here the
    // minus points those ten fouls cost, which outbids both of the above.
    const best = [...mine].sort((a, b) => appealOf(b) - appealOf(a))[0]
    expect(mine.length).toBeGreaterThan(2)
    expect(row?.title).toBe(best?.title)
    expect(row?.title).not.toBe('Bankdrücker')
    for (const entry of page.titles) expect(entry.detail).not.toContain('auch')
    // The result itself cannot be outbid, and last place is read out last.
    expect(page.titles[0]?.title).toBe('Spieltagssieger')
    expect(page.titles.at(-1)?.title).toBe('Rote Laterne')
  })

  it('honours the bottom of a table as well as the top', () => {
    const managers = [0, 1, 2].map((index) =>
      manager({ name: `M${String(index)}`, points: 300 - index * 50 }),
    )
    const fouls = [6, 4, 1]
    const titles = honoursOf(
      league({
        managers,
        squads: Object.fromEntries(
          managers.map((entry, index) => [
            entry.id,
            {
              fielded: [
                player({
                  events: Array.from({ length: fouls[index] ?? 0 }, () =>
                    event({ category: 'foul', points: -3 }),
                  ),
                }),
              ],
            },
          ]),
        ),
      }),
    )

    expect(
      titles.find((honour) => honour.title === 'Holzfäller')?.managerId,
    ).toBe(managers[0]?.id)
    expect(
      titles.find((honour) => honour.title === 'Chorknabe')?.managerId,
    ).toBe(managers[2]?.id)
  })
})
