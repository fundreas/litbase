import { describe, expect, it } from 'vitest'

import type { SeasonSchedule } from '@/api/models'
import { wrappedCutoff } from '@/lib/wrapped/cutoff'
import { EVENT_BUILDERS, EVENT_STATS } from '@/lib/wrapped/events'
import {
  day,
  deal,
  fullSquad,
  player,
  scores,
  season,
  squad,
} from '@/lib/wrapped/fixture'
import { leaderboard, plainFigure } from '@/lib/wrapped/helpers'
import {
  amLaengstenGehalten,
  dauerbrenner,
  eingesetzteSpieler,
  langesNachspiel,
  lieblingsspielerEinsaetze,
  lieblingsspielerPunkte,
  lieblingsvereine,
  mvpSammler,
  nullnummern,
  punkteAufDerBank,
  punkteProMinute,
  spielminuten,
  vereinsbrille,
} from '@/lib/wrapped/lineups'
import {
  schnaeppchen,
  teuersteFlops,
  transfergewinne,
  transferverluste,
  ueberzahlungen,
  wanderpokal,
} from '@/lib/wrapped/money'
import {
  fahrstuhl,
  knappsteDuelle,
  niederlagenserie,
  roteLaterne,
  siegesserie,
  tabellenfuehrer,
} from '@/lib/wrapped/table'
import type { WrappedPage, WrappedStanding } from '@/lib/wrapped/types'
import { buildWrapped, WRAPPED_BUILDERS } from '@/lib/wrapped/wrapped'

/** Names in rank order: the leader, then the rows. */
function order(page: WrappedPage | null): string[] {
  if (page === null) return []
  return [page.leader.face.name, ...page.rows.map((row) => row.face.name)]
}

function ranks(page: WrappedPage | null): number[] {
  if (page === null) return []
  return [page.leader.rank, ...page.rows.map((row) => row.rank)]
}

/* -------------------------------------------------------------------------- */
/* The shape                                                                  */
/* -------------------------------------------------------------------------- */

describe('leaderboard', () => {
  const meta = {
    id: 'x',
    emoji: '⚽️',
    title: 'X',
    kicker: 'x',
    tone: 'night' as const,
    group: 'events' as const,
  }
  const entries = Array.from({ length: 24 }, (_, index) => ({
    id: String(index),
    face: { name: `N${String(index)}` },
    score: index < 3 ? 30 : 30 - index,
    value: String(index),
  })).sort((left, right) => right.score - left.score)

  it('keeps the leader and nineteen more — twenty in all', () => {
    const page = leaderboard(meta, entries, { figure: plainFigure('x') })
    expect(page).not.toBeNull()
    expect(1 + (page?.rows.length ?? 0)).toBe(20)
  })

  it('shares a place between equal scores', () => {
    const page = leaderboard(
      meta,
      [
        { id: 'a', face: { name: 'A' }, score: 5, value: '5' },
        { id: 'b', face: { name: 'B' }, score: 5, value: '5' },
        { id: 'c', face: { name: 'C' }, score: 3, value: '3' },
      ],
      { figure: plainFigure('x') },
    )
    expect(ranks(page)).toEqual([1, 1, 3])
  })

  it('drops below its floor', () => {
    expect(
      leaderboard(meta, entries.slice(0, 1), { figure: plainFigure('x') }),
    ).toBeNull()
    expect(
      leaderboard(meta, entries.slice(0, 1), {
        figure: plainFigure('x'),
        minRows: 1,
      }),
    ).not.toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* The table                                                                  */
/* -------------------------------------------------------------------------- */

describe('the table cards', () => {
  // Anna leads after 1 and 2, Bernd overtakes on 3 and stays; Dieter is last
  // throughout.
  const league = season({
    days: [
      scores(1, [100, 90, 50, 10]),
      scores(2, [100, 90, 50, 10]),
      scores(3, [10, 300, 50, 10]),
      scores(4, [10, 100, 50, 10]),
    ],
  })

  it('Platz an der Sonne counts matchdays on top', () => {
    const page = tabellenfuehrer(league)
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(2)
    expect(page?.leader.isViewer).toBe(true)
  })

  it('drops with one matchday, or a table of two', () => {
    expect(tabellenfuehrer(season({ days: [scores(1, [3, 2, 1])] }))).toBeNull()
    expect(
      tabellenfuehrer(season({ days: [scores(1, [3, 2]), scores(2, [3, 2])] })),
    ).toBeNull()
  })

  it('the Rote Laterne counts matchdays at the bottom', () => {
    expect(order(roteLaterne(league))).toEqual(['Dieter'])
  })

  it('the Fahrstuhl ranks the biggest single move first', () => {
    const page = fahrstuhl(league)
    // Day 3: Bernd 2 → 1 (+1), Anna 1 → 2 (−1). Day 4: Carla 4th? no — stays.
    expect(page?.leader.face.name).toBe('Bernd')
    expect(page?.leader.tone).toBe('positive')
    expect(page?.rows.some((row) => row.tone === 'negative')).toBe(true)
  })

  it('the Fahrstuhl drops when nobody ever moved', () => {
    expect(
      fahrstuhl(season({ days: [scores(1, [3, 2, 1]), scores(2, [3, 2, 1])] })),
    ).toBeNull()
  })

  it('ranks a duel league by duel points', () => {
    const table = (duel: number[], sp: number[]): WrappedStanding[] =>
      duel.map((points, index) => ({
        managerId: `m${String(index + 1)}`,
        seasonPoints: sp[index] ?? 0,
        duelPoints: points,
        points: 0,
      }))
    const duels = season({
      isDuelMode: true,
      days: [
        day(
          1,
          { m1: squad([]), m2: squad([]), m3: squad([]) },
          {
            table: table([0, 3, 3], [900, 100, 200]),
          },
        ),
        day(
          2,
          { m1: squad([]), m2: squad([]), m3: squad([]) },
          {
            table: table([3, 6, 3], [1800, 200, 400]),
          },
        ),
      ],
    })
    // Anna has the most Kickbase points and is never top of the duel table.
    expect(order(tabellenfuehrer(duels))).toEqual(['Bernd', 'Carla'])
    expect(ranks(tabellenfuehrer(duels))).toEqual([1, 1])
  })
})

describe('the streaks', () => {
  it('a classic league counts matchday wins in a row', () => {
    const league = season({
      days: [
        scores(1, [100, 50, 40, 30]),
        scores(2, [100, 50, 40, 30]),
        scores(3, [100, 50, 40, 30]),
        scores(4, [10, 50, 40, 30]),
      ],
    })
    const page = siegesserie(league)
    expect(order(page)).toEqual(['Anna'])
    expect(page?.leader.figure.value).toBe(3)
    expect(page?.leader.secondary).toBe('Spieltag 1–3')
  })

  it('falls back to the podium when nobody won twice in a row', () => {
    const page = siegesserie(
      season({
        days: [
          scores(1, [100, 50, 40, 30]),
          scores(2, [50, 100, 40, 30]),
          scores(3, [100, 50, 40, 30]),
        ],
      }),
    )
    expect(page?.note).toContain('Podest')
    // Anna and Bernd were on the podium all three days, Carla too.
    expect(page?.leader.figure.value).toBe(3)
  })

  it('drops in a league of three with no repeat winner', () => {
    expect(
      siegesserie(
        season({
          days: [
            scores(1, [100, 50, 40]),
            scores(2, [50, 100, 40]),
            scores(3, [100, 50, 40]),
          ],
        }),
      ),
    ).toBeNull()
  })

  it('a duel league counts lost duels, and says the run is still going', () => {
    const pairing = (
      number: number,
      points: [number, number, number, number],
    ) =>
      day(
        number,
        {},
        {
          table: [
            {
              managerId: 'm1',
              seasonPoints: 0,
              points: points[0],
              opponentId: 'm2',
            },
            {
              managerId: 'm2',
              seasonPoints: 0,
              points: points[1],
              opponentId: 'm1',
            },
            {
              managerId: 'm3',
              seasonPoints: 0,
              points: points[2],
              opponentId: 'm4',
            },
            {
              managerId: 'm4',
              seasonPoints: 0,
              points: points[3],
              opponentId: 'm3',
            },
          ],
        },
      )
    const duels = season({
      isDuelMode: true,
      days: [
        pairing(1, [10, 20, 30, 5]),
        pairing(2, [10, 20, 30, 5]),
        pairing(3, [10, 20, 5, 30]),
      ],
    })
    const page = niederlagenserie(duels)
    expect(page?.leader.face.name).toBe('Anna')
    expect(page?.leader.secondary).toBe('Spieltag 1–3 · läuft noch')
    expect(order(page)).toEqual(['Anna', 'Dieter'])
    expect(order(siegesserie(duels))).toEqual(['Bernd', 'Carla'])
  })

  it('the closest duels: ten at most, smallest margin first, a draw on top', () => {
    const pairing = (
      number: number,
      points: [number, number, number, number],
    ) =>
      day(
        number,
        {},
        {
          table: (['m2', 'm1', 'm4', 'm3'] as const).map(
            (opponentId, index) => ({
              managerId: `m${String(index + 1)}`,
              seasonPoints: 0,
              points: points[index] ?? 0,
              opponentId,
            }),
          ),
        },
      )
    const duels = season({
      isDuelMode: true,
      days: [
        pairing(1, [100, 130, 500, 498]),
        pairing(2, [200, 200, 300, 250]),
        pairing(3, [90, 100, 400, 100]),
        pairing(4, [0, 1000, 0, 900]),
        pairing(5, [0, 800, 0, 700]),
        pairing(6, [0, 600, 0, 500]),
      ],
    })
    const page = knappsteDuelle(duels)
    // Twelve duels were played; the two biggest routs are left out.
    expect(1 + (page?.rows.length ?? 0)).toBe(10)
    expect(page?.rows.at(-1)?.value).toBe('800 Pkt')
    expect(page?.leader.value).toBe('Unentschieden')
    expect(page?.leader.figure.value).toBe(0)
    expect(page?.leader.isViewer).toBe(true)
    expect(page?.rows[0]?.face).toMatchObject({
      name: 'Carla',
      sub: 'gegen Dieter',
    })
    expect(page?.rows[0]?.value).toBe('2 Pkt')
    expect(page?.rows[0]?.secondary).toBe('Spieltag 1 · 500 : 498')
    // Anna lost by ten and is still marked: it is her duel.
    expect(page?.rows[1]).toMatchObject({ value: '10 Pkt', isViewer: true })
    expect(page?.rows[1]?.face.name).toBe('Bernd')
    expect(ranks(page)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(knappsteDuelle({ ...duels, isDuelMode: false })).toBeNull()
  })

  it('a classic league reads the cellar for losing runs, from six managers', () => {
    const six = [100, 90, 80, 70, 60, 10]
    const managers = Array.from({ length: 6 }, (_, index) => ({
      id: `m${String(index + 1)}`,
      name: `M${String(index + 1)}`,
      isViewer: false,
    }))
    const page = niederlagenserie(
      season({ managers, days: [scores(1, six), scores(2, six)] }),
    )
    expect(page?.note).toContain('unteren Drittel')
    expect(order(page)).toEqual(['M5', 'M6'])
  })
})

/* -------------------------------------------------------------------------- */
/* The lineups                                                                */
/* -------------------------------------------------------------------------- */

describe('the lineup cards', () => {
  const star = { id: 'star', name: 'Musiala', points: 50 }
  const keeper = { id: 'keeper', name: 'Neuer', points: 5 }
  const flipper = { id: 'flip', name: 'Wanderer', points: 20 }

  const league = season({
    days: [
      day(1, {
        m1: squad([player(star), player(keeper)]),
        m2: squad([player(flipper)]),
      }),
      day(2, {
        m1: squad([player(star), player(keeper)]),
        m2: squad([player({ ...flipper, points: 30 })]),
      }),
      day(3, {
        m1: squad([player(star)], [player(keeper)]),
        m3: squad([player({ ...flipper, points: 40 })]),
      }),
    ],
  })

  it('Dauerbrenner sums appearances over managers and names them', () => {
    const page = dauerbrenner(league)
    expect(order(page)).toEqual(['Musiala', 'Wanderer', 'Neuer'])
    expect(ranks(page)).toEqual([1, 1, 3])
    expect(page?.rows[0]?.face.sub).toBe('Bernd (2) und Carla (1)')
  })

  it('drops with fewer than two players', () => {
    expect(
      dauerbrenner(season({ days: [day(1, { m1: squad([player()]) })] })),
    ).toBeNull()
  })

  it('Lieblingsspieler: one per manager, by appearances and by points', () => {
    expect(order(lieblingsspielerEinsaetze(league))).toEqual([
      'Musiala',
      'Wanderer',
      'Wanderer',
    ])
    const byPoints = lieblingsspielerPunkte(league)
    expect(byPoints?.leader.face.sub).toBe('Anna')
    expect(byPoints?.leader.figure.value).toBe(150)
    expect(byPoints?.leader.isViewer).toBe(true)
  })

  it('Der richtige Riecher counts the matchdays with the MVP in the eleven', () => {
    expect(mvpSammler(league)).toBeNull()
    const kane = { id: 'kane', name: 'Kane', points: 300 }
    const wirtz = { id: 'wirtz', name: 'Wirtz', points: 280 }
    const crowned = season({
      days: [
        day(
          1,
          { m1: squad([player(kane)]), m2: squad([player(wirtz)]) },
          { mvps: [kane] },
        ),
        day(
          2,
          {
            m1: squad([player(kane)]),
            // Had him, and left him out.
            m2: squad([player()], [player(wirtz)]),
          },
          { mvps: [kane, wirtz] },
        ),
        day(
          3,
          { m1: squad([player(wirtz)]), m2: squad([player(wirtz)]) },
          { mvps: [wirtz] },
        ),
        // No ranking file: nobody is the MVP.
        day(4, { m3: squad([player(kane)]) }),
      ],
    })
    const page = mvpSammler(crowned)
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.value).toBe('3× MVP')
    expect(page?.leader.secondary).toBe('Kane (2×) und Wirtz')
    expect(page?.rows[0]?.value).toBe('1× MVP')
    expect(page?.rows[0]?.secondary).toBe('Wirtz · 1× auf der Bank')
  })

  it('Am längsten gehalten counts the bench too, and a sale breaks the run', () => {
    const page = amLaengstenGehalten(league)
    expect(page?.leader.face.sub).toBe('Anna')
    expect(page?.leader.figure.value).toBe(3)
    expect(page?.leader.secondary).toBe('seit dem ersten Spieltag')

    const sold = season({
      days: league.days,
      deals: [
        deal({
          managerId: 'm1',
          playerId: 'star',
          direction: 'sold',
          at: '2026-09-03T10:00:00Z',
        }),
        deal({ managerId: 'm1', playerId: 'star', at: '2026-09-03T11:00:00Z' }),
      ],
    })
    // Neuer is now Anna's longest stay; Musiala's was broken after day 1.
    expect(amLaengstenGehalten(sold)?.leader.face.name).toBe('Neuer')
  })

  it('Spielminuten drops when no minutes are known at all', () => {
    expect(spielminuten(league)).toBeNull()
    const timed = season({
      days: [
        day(1, {
          m1: squad([
            player({ minutes: 90 }),
            player({ minutes: 45 }),
            // Never came on: no minutes, and not a man to average over.
            player({ minutes: 0 }),
          ]),
          m2: squad([player({ minutes: 90 })]),
        }),
      ],
    })
    const page = spielminuten(timed)
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(135)
    expect(page?.leader.secondary).toBe('Ø 68 Min. je Spieler und Spieltag')
  })

  it('Punkte je Minute divides the points by the minutes really played', () => {
    expect(punkteProMinute(league)).toBeNull()
    const timed = season({
      days: [
        day(1, {
          m1: squad([
            player({ points: 90, minutes: 90 }),
            player({ points: 0, minutes: 90 }),
            // No minutes known: neither his points nor a guess count.
            player({ points: 500 }),
          ]),
          m2: squad([player({ points: 120, minutes: 60 })]),
          m3: squad([player({ points: 0, minutes: 0 })]),
        }),
        day(2, { m1: squad([player({ points: 45, minutes: 90 })]) }),
      ],
    })
    const page = punkteProMinute(timed)
    expect(order(page)).toEqual(['Bernd', 'Anna'])
    expect(page?.leader.figure).toMatchObject({ value: 2, format: 'decimal' })
    expect(page?.rows[0]?.value).toBe('0,50 Pkt/Min.')
    expect(page?.rows[0]?.secondary).toBe('135 Pkt in 270 Min.')
  })

  it('Eingesetzte Spieler counts distinct players', () => {
    const page = eingesetzteSpieler(league)
    expect(page?.leader.face.name).toBe('Anna')
    expect(page?.leader.figure.value).toBe(2)
  })

  it('Punkte auf der Bank: the best legal eleven less the real score', () => {
    const benched = fullSquad(10)
    // A bench striker on 60 would have replaced a starter on 10: +50.
    const bench = benched.bench.map((entry) =>
      entry.position === 'fwd' ? { ...entry, points: 60 } : entry,
    )
    const page = punkteAufDerBank(
      season({
        days: [
          day(1, {
            m1: { ...benched, bench },
            m2: fullSquad(10),
            m3: {
              ...fullSquad(10),
              bench: fullSquad(10).bench.map((entry) =>
                entry.position === 'mid' ? { ...entry, points: 30 } : entry,
              ),
            },
          }),
        ],
      }),
    )
    expect(order(page)).toEqual(['Anna', 'Carla'])
    expect(page?.leader.figure.value).toBe(50)
  })

  it('Punkte auf der Bank skips a matchday with an unplaceable scorer', () => {
    const own = fullSquad(10)
    const bench = [...own.bench, player({ points: 80, wasFielded: false })]
    const page = punkteAufDerBank(
      season({ days: [day(1, { m1: { ...own, bench }, m2: fullSquad(10) })] }),
    )
    expect(page).toBeNull()
  })

  it('Nullnummern counts blanks and benchwarmers, and names the worst pick', () => {
    const page = nullnummern(
      season({
        days: [
          day(1, {
            m1: squad([
              player({ points: 0 }),
              player({ points: 12, didPlay: false }),
              player({ name: 'Patzer', points: -40 }),
            ]),
            m2: squad([player({ points: 0 })]),
          }),
        ],
      }),
    )
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(3)
    expect(page?.leader.secondary).toBe('davon 1 nicht eingesetzt')
    expect(page?.note).toContain('Patzer')
  })

  it('Lieblingsvereine needs three clubs, Vereinsbrille names the club', () => {
    const clubs = season({
      days: [
        day(1, {
          m1: squad([
            player({ teamId: 't1', points: 50 }),
            player({ teamId: 't2', points: 10 }),
          ]),
          m2: squad([
            player({ teamId: 't2', points: 30 }),
            player({ teamId: 't3', points: 5 }),
          ]),
        }),
      ],
    })
    expect(order(lieblingsvereine(clubs))).toEqual([
      'Bayern',
      'Dortmund',
      'Leipzig',
    ])
    const page = vereinsbrille(clubs)
    expect(page?.leader.face.sub).toBe('Bayern')
    expect(page?.leader.secondary).toBe('83 % der Punkte')
    expect(
      lieblingsvereine(
        season({ days: [day(1, { m1: squad([player({ points: 9 })]) })] }),
      ),
    ).toBeNull()
  })

  it('Das lange Nachspiel ranks by points moved, not by the net', () => {
    const page = langesNachspiel(
      season({
        days: [
          day(1, {
            // +6 and −6 net to nought, but twelve points were moved.
            m1: squad([
              player({ correction: 6 }),
              player({ correction: -6 }),
              player({ correction: 0 }),
            ]),
            m2: squad([player({ correction: 4 })]),
            m3: squad([player()]),
          }),
          day(2, {
            m1: squad([player({ correction: -2 })]),
            m2: squad([player({ correction: 5 })]),
          }),
        ],
      }),
    )
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(14)
    expect(page?.leader.value).toBe('14 Pkt bewegt')
    expect(page?.leader.secondary).toBe('netto -2 · 3 Korrekturen')
    expect(page?.rows[0]?.value).toBe('9 Pkt bewegt')
    expect(page?.rows[0]?.secondary).toBe('netto +9 · 2 Korrekturen')
  })

  it('Das lange Nachspiel counts the eleven only, and a cancelled correction as nothing', () => {
    const page = langesNachspiel(
      season({
        days: [
          day(1, {
            m1: squad(
              [player({ correction: 3 })],
              // The bench does not count, however much it was corrected.
              [player({ correction: 50 })],
            ),
            // Taken back and given again on the same player-day: net nought.
            m2: squad([player({ correction: 0 }), player({ correction: 1 })]),
          }),
        ],
      }),
    )
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(3)
    expect(page?.rows[0]?.secondary).toBe('netto +1 · 1 Korrektur')
  })

  it('Das lange Nachspiel drops out without two corrected managers', () => {
    // No breakdown came back: nobody has a correction.
    expect(
      langesNachspiel(
        season({ days: [day(1, { m1: fullSquad(), m2: fullSquad() })] }),
      ),
    ).toBeNull()
    // One corrected manager — Bernd's cancelled, Carla's was on the bench.
    expect(
      langesNachspiel(
        season({
          days: [
            day(1, {
              m1: squad([player({ correction: 7 })]),
              m2: squad([player({ correction: 0 })]),
              m3: squad([player()], [player({ correction: 9 })]),
            }),
          ],
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* The events                                                                 */
/* -------------------------------------------------------------------------- */

describe('the event cards', () => {
  const builder = (id: string) => {
    const index = EVENT_STATS.findIndex((stat) => stat.id === id)
    const found = EVENT_BUILDERS[index]
    if (found === undefined) throw new Error(id)
    return found
  }

  const league = season({
    days: [
      day(1, {
        m1: squad([
          player({ name: 'Kane', counts: { goal: 2, penaltyScored: 1 } }),
          player({ counts: { goal: 1, yellow: 1, shotAssist: 2 } }),
        ]),
        m2: squad([player({ counts: { goal: 1, red: 1, deadlyPass: 1 } })]),
        m3: squad([player({ counts: { yellow: 2, foul: 3 } })]),
      }),
    ],
  })

  it('Tore counts goals and converted penalties, and names the top scorer', () => {
    const page = builder('tore')(league)
    expect(order(page)).toEqual(['Anna', 'Bernd'])
    expect(page?.leader.figure.value).toBe(4)
    expect(page?.leader.secondary).toBe('davon 3 Kane')
  })

  it('Karten counts every card and spells out the split', () => {
    const page = builder('karten')(league)
    expect(order(page)).toEqual(['Carla', 'Anna', 'Bernd'])
    const bernd = page?.rows.find((row) => row.face.name === 'Bernd')
    // The split travels as counts and is drawn as cards, not spelled out.
    expect(bernd?.cards).toEqual({ yellow: 0, secondYellow: 0, red: 1 })
    expect(bernd?.secondary).toBeUndefined()
  })

  it('Pässe are shot assists plus deadly passes', () => {
    expect(builder('paesse')(league)?.leader.figure.value).toBe(2)
    expect(order(builder('paesse')(league))).toEqual(['Anna', 'Bernd'])
  })

  it('a stat nobody produced, or a season without breakdowns, drops out', () => {
    expect(builder('aluminium')(league)).toBeNull()
    const blind = season({
      days: [
        day(1, {
          m1: squad([player({ hasBreakdown: false })]),
          m2: squad([player({ hasBreakdown: false })]),
        }),
      ],
    })
    for (const card of EVENT_BUILDERS) expect(card(blind)).toBeNull()
  })

  it('a rare stat is a card with a single name on it', () => {
    const saved = season({
      days: [day(1, { m2: squad([player({ counts: { penaltySaved: 1 } })]) })],
    })
    expect(order(builder('elfmeter-gehalten')(saved))).toEqual(['Bernd'])
    // …but a common one is not.
    const scored = season({
      days: [day(1, { m2: squad([player({ counts: { goal: 1 } })]) })],
    })
    expect(builder('tore')(scored)).toBeNull()
  })

  it('only the eleven counts', () => {
    const benched = season({
      days: [
        day(1, {
          m1: squad([player()], [player({ counts: { goal: 5 } })]),
          m2: squad([player({ counts: { goal: 1 } })]),
          m3: squad([player({ counts: { goal: 1 } })]),
        }),
      ],
    })
    expect(order(builder('tore')(benched))).toEqual(['Bernd', 'Carla'])
  })
})

/* -------------------------------------------------------------------------- */
/* The money                                                                  */
/* -------------------------------------------------------------------------- */

describe('the money cards', () => {
  const kickoffs = [1, 2, 3].map((number) => day(number, {}))
  const days = [
    day(
      1,
      { m1: squad([player({ id: 'flop', name: 'Flop', points: 0 })]) },
      { kickoff: kickoffs[0]?.kickoff },
    ),
    day(
      2,
      {
        m1: squad([player({ id: 'flop', name: 'Flop', points: 2 })]),
        m2: squad([player({ id: 'gem', name: 'Juwel', points: 90 })]),
      },
      { kickoff: kickoffs[1]?.kickoff },
    ),
    day(
      3,
      {
        m2: squad([player({ id: 'gem', name: 'Juwel', points: 60 })]),
        m3: squad([player({ id: 'flop', name: 'Flop', points: 100 })]),
      },
      { kickoff: kickoffs[2]?.kickoff },
    ),
  ]
  const deals = [
    deal({
      managerId: 'm1',
      playerId: 'flop',
      playerName: 'Flop',
      price: 9_000_000,
      marketValue: 6_000_000,
      at: '2026-09-01T09:00:00Z',
    }),
    deal({
      managerId: 'm2',
      playerId: 'gem',
      playerName: 'Juwel',
      price: 1_000_000,
      marketValue: 1_000_000,
      at: '2026-09-03T09:00:00Z',
    }),
    deal({
      managerId: 'm1',
      playerId: 'flop',
      playerName: 'Flop',
      direction: 'sold',
      price: 5_000_000,
      at: '2026-09-05T09:00:00Z',
    }),
    deal({
      managerId: 'm3',
      playerId: 'flop',
      playerName: 'Flop',
      price: 5_500_000,
      marketValue: 5_000_000,
      at: '2026-09-05T10:00:00Z',
    }),
    deal({
      managerId: 'm4',
      playerId: 'old',
      playerName: 'Alt',
      price: 1_000_000,
      at: '2026-01-01T09:00:00Z',
    }),
    deal({
      managerId: 'm4',
      playerId: 'old',
      playerName: 'Alt',
      direction: 'sold',
      price: 3_000_000,
      at: '2026-09-02T09:00:00Z',
    }),
    deal({
      managerId: 'm4',
      playerId: 'dealt',
      playerName: 'Startelf',
      direction: 'sold',
      price: 2_000_000,
      at: '2026-09-02T09:00:00Z',
    }),
  ]
  const league = season({ days, deals, seasonStart: '2026-07-01T00:00:00Z' })

  it('one purchase closes one sale: a later sale is not booked against it', () => {
    const own = (
      direction: 'bought' | 'sold',
      price: number,
      at: string,
      playerId = 'ryerson',
      extra: { isGranted?: boolean } = {},
    ) =>
      deal({
        managerId: 'm1',
        playerId,
        playerName: playerId,
        direction,
        price,
        at,
        ...extra,
      })
    const traded = season({
      days: [scores(1, [1, 1, 1, 1])],
      deals: [
        // Dealt out at 20, sold at 19; years of other owners; then sold again
        // at 8 with the purchase in between unknown.
        own('bought', 20_000_000, '2026-08-01T00:00:00Z', 'ryerson', {
          isGranted: true,
        }),
        own('sold', 19_000_000, '2026-08-10T00:00:00Z'),
        own('sold', 8_000_000, '2026-11-10T00:00:00Z'),
        // Two ordinary losses, so the card has its two rows.
        own('bought', 5_000_000, '2026-08-01T00:00:00Z', 'a'),
        own('sold', 4_000_000, '2026-08-02T00:00:00Z', 'a'),
        own('bought', 5_000_000, '2026-08-01T00:00:00Z', 'b'),
        own('sold', 3_000_000, '2026-08-02T00:00:00Z', 'b'),
        // Bought back and sold: against the new fee, not the old one.
        own('bought', 2_000_000, '2026-09-01T00:00:00Z', 'a'),
        own('sold', 2_500_000, '2026-09-02T00:00:00Z', 'a'),
      ],
    })
    // No twelve-million loss on Ryerson: the second sale stands against
    // nothing, and the first is a starting-squad sale.
    expect(order(transferverluste(traded))).toEqual(['b', 'a'])
    expect(transferverluste(traded)?.leader.figure.value).toBe(-2_000_000)
  })

  it('a starting-squad sale can be a gain and is never a loss', () => {
    const sale = (playerId: string, price: number, isGranted: boolean) => [
      deal({
        managerId: 'm1',
        playerId,
        playerName: playerId,
        price: 5_000_000,
        at: '2026-08-01T00:00:00Z',
        ...(isGranted ? { isGranted: true } : {}),
      }),
      deal({
        managerId: 'm1',
        playerId,
        playerName: playerId,
        direction: 'sold',
        price,
        at: '2026-09-01T00:00:00Z',
      }),
    ]
    const dealt = season({
      days: [scores(1, [1, 1, 1, 1])],
      deals: [
        ...sale('gekauft-1', 1_000_000, false),
        ...sale('gekauft-2', 2_000_000, false),
        ...sale('startkader', 500_000, true),
        ...sale('startkader-plus', 9_000_000, true),
        ...sale('gekauft-plus', 8_000_000, false),
      ],
    })
    expect(order(transferverluste(dealt))).toEqual(['gekauft-1', 'gekauft-2'])
    expect(order(transfergewinne(dealt))).toEqual([
      'startkader-plus',
      'gekauft-plus',
    ])
  })

  it('one gain and one loss are too thin for either card', () => {
    // Alt closes against a purchase from before the season (+2 Mio.), Flop
    // against Anna's (−4 Mio.); the dealt-out Startelf player has no price.
    expect(transfergewinne(league)).toBeNull()
    expect(transferverluste(league)).toBeNull()
  })

  it('Überzahlungen: fee above market value, on the day', () => {
    const page = ueberzahlungen(league)
    expect(order(page)).toEqual(['Flop', 'Flop'])
    expect(page?.leader.figure.value).toBe(3_000_000)
    // …and the matchday the money was spent ahead of.
    expect(page?.leader.face.sub).toMatch(/^Anna · vor Spieltag \d+$/)
  })

  it('Teuerste Flops: euros per point while the buyer fielded him', () => {
    // Carla has held him for one matchday, which is too early to judge — so
    // she sells him here, and a finished purchase counts whatever its length.
    const page = teuersteFlops(
      season({
        days,
        deals: [
          ...deals,
          deal({
            managerId: 'm3',
            playerId: 'flop',
            playerName: 'Flop',
            direction: 'sold',
            price: 5_000_000,
            at: '2026-09-07T09:00:00Z',
          }),
        ],
        seasonStart: '2026-07-01T00:00:00Z',
      }),
    )
    // Anna's 9 Mio. bought 2 points before she sold him; Carla's 5,5 Mio. 100.
    expect(page?.leader.face.sub).toBe('Anna und Carla')
    expect(page?.leader.figure.value).toBe(4_500_000)
    expect(page?.rows[0]?.face.sub).toBe('Carla und Anna')
  })

  it('Teuerste Flops: pointless purchases rank by fee, each on its own place', () => {
    const blank = (id: string) => player({ id, points: 0 })
    const three = [1, 2, 3].map((number) =>
      day(number, {
        m1: squad([player({ points: 5 })], [blank('a'), blank('b')]),
        m2: squad([player({ id: 'c', points: 40 })]),
      }),
    )
    const buys = [
      deal({ managerId: 'm1', playerId: 'a', playerName: 'A', price: 5e6 }),
      deal({ managerId: 'm1', playerId: 'b', playerName: 'B', price: 20e6 }),
      deal({ managerId: 'm2', playerId: 'c', playerName: 'C', price: 30e6 }),
    ]
    const page = teuersteFlops(season({ days: three, deals: buys }))
    expect(order(page)).toEqual(['B', 'A', 'C'])
    expect(ranks(page)).toEqual([1, 2, 3])
    expect(page?.leader.figure).toMatchObject({
      value: 20e6,
      caption: 'für keinen einzigen Punkt',
    })
  })

  it('Teuerste Flops: a purchase still held needs three matchdays', () => {
    const blank = (id: string) => player({ id, points: 0 })
    const two = [1, 2].map((number) =>
      day(number, {
        m1: squad([player({ points: 5 })], [blank('a'), blank('b')]),
      }),
    )
    const buys = [
      deal({ managerId: 'm1', playerId: 'a', playerName: 'A', price: 5e6 }),
      deal({ managerId: 'm1', playerId: 'b', playerName: 'B', price: 20e6 }),
    ]
    // Two matchdays on the bench is too early to call…
    expect(teuersteFlops(season({ days: two, deals: buys }))).toBeNull()
    // …but sold again after them is a finished flop.
    const sold = buys.map((buy) =>
      deal({
        ...buy,
        direction: 'sold',
        price: 1e6,
        at: '2026-09-05T00:00:00Z',
      }),
    )
    expect(
      order(teuersteFlops(season({ days: two, deals: [...buys, ...sold] }))),
    ).toEqual(['B', 'A'])
  })

  it('Schnäppchen: points per million paid', () => {
    const page = schnaeppchen(league)
    expect(page?.leader.face.name).toBe('Juwel')
    expect(page?.leader.figure.value).toBe(150)
  })

  it('Wanderpokal counts every owner of the season', () => {
    // One player through two hands is too thin…
    expect(wanderpokal(league)).toBeNull()
    // …two of them are a card, and the chain is in order of ownership.
    const page = wanderpokal(
      season({
        days,
        deals: [
          ...deals,
          deal({
            managerId: 'm4',
            playerId: 'gem',
            playerName: 'Juwel',
            at: '2026-09-09T09:00:00Z',
          }),
        ],
        seasonStart: '2026-07-01T00:00:00Z',
      }),
    )
    expect(order(page)).toEqual(['Flop', 'Juwel'])
    expect(page?.leader.face.sub).toBe('Anna → Carla')
    expect(page?.rows[0]?.face.sub).toBe('Bernd → Dieter')
  })

  it('every money card drops without transfer logs', () => {
    const blind = season({ days, deals, hasDeals: false })
    for (const card of [
      transfergewinne,
      transferverluste,
      ueberzahlungen,
      teuersteFlops,
      schnaeppchen,
    ]) {
      expect(card(blind)).toBeNull()
    }
  })

  it('gains and losses rank with two deals each', () => {
    const both = season({
      seasonStart: '2026-07-01T00:00:00Z',
      deals: [
        deal({
          managerId: 'm1',
          playerId: 'a',
          playerName: 'A',
          price: 1_000_000,
          at: '2026-08-01T00:00:00Z',
        }),
        deal({
          managerId: 'm1',
          playerId: 'a',
          playerName: 'A',
          direction: 'sold',
          price: 4_000_000,
          at: '2026-09-01T00:00:00Z',
        }),
        deal({
          managerId: 'm2',
          playerId: 'b',
          playerName: 'B',
          price: 1_000_000,
          at: '2026-08-01T00:00:00Z',
        }),
        deal({
          managerId: 'm2',
          playerId: 'b',
          playerName: 'B',
          direction: 'sold',
          price: 2_000_000,
          at: '2026-09-01T00:00:00Z',
        }),
        deal({
          managerId: 'm3',
          playerId: 'c',
          playerName: 'C',
          price: 5_000_000,
          at: '2026-08-01T00:00:00Z',
        }),
        deal({
          managerId: 'm3',
          playerId: 'c',
          playerName: 'C',
          direction: 'sold',
          price: 1_000_000,
          at: '2026-09-01T00:00:00Z',
        }),
        deal({
          managerId: 'm4',
          playerId: 'd',
          playerName: 'D',
          price: 3_000_000,
          at: '2026-08-01T00:00:00Z',
        }),
        deal({
          managerId: 'm4',
          playerId: 'd',
          playerName: 'D',
          direction: 'sold',
          price: 2_000_000,
          at: '2026-09-01T00:00:00Z',
        }),
      ],
    })
    expect(order(transfergewinne(both))).toEqual(['A', 'B'])
    expect(transfergewinne(both)?.leader.figure.value).toBe(3_000_000)
    expect(order(transferverluste(both))).toEqual(['C', 'D'])
    expect(transferverluste(both)?.leader.figure.value).toBe(-4_000_000)
  })
})

/* -------------------------------------------------------------------------- */
/* The story                                                                  */
/* -------------------------------------------------------------------------- */

describe('buildWrapped', () => {
  it('shows every card that builds, in catalogue order', () => {
    const league = season({
      days: [
        scores(1, [100, 90, 50, 10]),
        scores(2, [100, 90, 50, 10]),
        scores(3, [10, 300, 50, 10]),
      ],
    })
    const { pages } = buildWrapped(league)
    const catalogue = WRAPPED_BUILDERS.map(
      (builder) => builder(league)?.id,
    ).filter((id): id is string => id !== undefined)
    expect(pages.map((page) => page.id)).toEqual(catalogue)
    expect(pages[0]?.id).toBe('tabellenfuehrer')
    for (const page of pages) expect(page.rows.length).toBeLessThanOrEqual(19)
  })

  it('an empty season is an empty story', () => {
    expect(buildWrapped(season()).pages).toEqual([])
  })
})

describe('wrappedCutoff', () => {
  const schedule = (finishedUpTo: number): SeasonSchedule => ({
    currentDay: finishedUpTo + 1,
    matchdays: Array.from({ length: 18 }, (_, index) => ({
      day: index + 1,
      start: `2026-09-${String(index + 1).padStart(2, '0')}T13:30:00Z`,
      end: `2026-09-${String(index + 1).padStart(2, '0')}T17:30:00Z`,
      isFinished: index + 1 <= finishedUpTo,
    })),
  })
  const unplayed = (source: SeasonSchedule): SeasonSchedule => ({
    ...source,
    matchdays: source.matchdays.map((entry) =>
      entry.isFinished ? entry : { ...entry, start: '2099-01-01T00:00:00Z' },
    ),
  })

  it('is the latest closed matchday', () => {
    expect(wrappedCutoff(unplayed(schedule(3)))).toBe(3)
  })

  it('never runs past matchday 14, whatever has been played since', () => {
    expect(wrappedCutoff(schedule(14))).toBe(14)
    expect(wrappedCutoff(schedule(17))).toBe(14)
  })

  it('is nothing before the first final whistle', () => {
    expect(wrappedCutoff(unplayed(schedule(0)))).toBeUndefined()
  })
})
