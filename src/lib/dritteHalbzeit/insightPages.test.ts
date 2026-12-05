import { describe, expect, it } from 'vitest'

import { serien } from '@/lib/dritteHalbzeit/streakPages'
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
  eigenbeschuss,
  fleissbienchen,
  fruehGeduscht,
  halbzeitmeister,
  jokerTor,
  kurssprung,
  lieblingsverein,
  minuspunkteKoenig,
  nachspielzeitHeld,
  punkteAnatomie,
  rekordjagd,
  teuersterFlop,
  transferfieber,
  tribuenengast,
} from '@/lib/dritteHalbzeit/insightPages'
import type { RankPage, StatPage } from '@/lib/dritteHalbzeit/types'
import { delta, points as fmtPoints } from '@/lib/format'

/* The sign glyph `Intl` produces depends on the ICU build, so an expectation
   never spells one out — it is composed with the same formatter the page
   used. */
const signed = (value: number) => `${delta(value)} Pkt`

/**
 * Unit tests for the second wave of
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) builders.
 *
 * Same emphasis as [report.test.ts](./report.test.ts): most of these pin down
 * a page **not** being built. A builder that returns a page on thin data does
 * not fail loudly — it shows a ranking of one, or a record nobody set, and the
 * only way to catch that is to hand it the thin case deliberately.
 */

/* -------------------------------------------------------------------------- */
/* Timing                                                                     */
/* -------------------------------------------------------------------------- */

describe('halbzeitmeister', () => {
  /**
   * The whole point of the page: somebody who was behind at the break and in
   * front at the end. The first-half cut is per fixture and includes added
   * time, so the fixture's own half-time minute is what decides it.
   */
  it('ranks by the points scored before each fixture broke for half-time', () => {
    const early = manager({ name: 'Frueh', points: 100 })
    const late = manager({ name: 'Spaet', points: 200 })

    const page = halbzeitmeister(
      league({
        halfTimeByMatchId: { m1: 48 },
        managers: [early, late],
        squads: {
          [early.id]: {
            fielded: [
              player({
                matchId: 'm1',
                points: 100,
                // Inside added time of the first half.
                events: [event({ minute: 47, points: 100 })],
              }),
            ],
          },
          [late.id]: {
            fielded: [
              player({
                matchId: 'm1',
                points: 200,
                events: [event({ minute: 70, points: 200 })],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Frueh')
    expect(page?.rows[0]?.value).toBe('100 Pkt')
    expect(page?.rows[1]?.value).toBe('0 Pkt')
    // Frueh led at the break and finished second.
    expect(page?.rows[0]?.secondary).toBe('1. → 2.')
  })

  /** Their minute is the whistle, so they are second-half points by rule. */
  it('counts a full-time award in the second half', () => {
    const a = manager({ name: 'A', points: 60 })
    const b = manager({ name: 'B', points: 10 })
    const page = halbzeitmeister(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({
                points: 60,
                events: [event({ minute: 90, points: 60, isFullTime: true })],
              }),
            ],
          },
          [b.id]: {
            fielded: [
              player({
                points: 10,
                events: [event({ minute: 10, points: 10 })],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    // A's 60 arrived at the whistle, so B led at the break.
    expect(page?.rows[0]?.face.name).toBe('B')
  })

  it('drops out when the second half changed no places', () => {
    const a = manager({ name: 'A', points: 100 })
    const b = manager({ name: 'B', points: 50 })
    expect(
      halbzeitmeister(
        league({
          managers: [a, b],
          squads: {
            [a.id]: {
              fielded: [
                player({
                  points: 100,
                  events: [event({ minute: 10, points: 100 })],
                }),
              ],
            },
            [b.id]: {
              fielded: [
                player({
                  points: 50,
                  events: [event({ minute: 10, points: 50 })],
                }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('nachspielzeitHeld', () => {
  it('counts only what arrived after the 85th minute', () => {
    const a = manager({ name: 'Spaet', points: 100 })
    const page = nachspielzeitHeld(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({
                name: 'Joker',
                points: 100,
                events: [
                  event({ minute: 20, points: 30 }),
                  event({ minute: 90, points: 70 }),
                  // Excluded: credited at the whistle, not in the 90th minute.
                  event({ minute: 90, points: 40, isFullTime: true }),
                ],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.value).toBe(signed(70))
    expect(page?.note).toContain('Joker')
  })

  it('drops out when nothing happened late', () => {
    const a = manager()
    expect(
      nachspielzeitHeld(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({ events: [event({ minute: 20, points: 30 })] }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('fruehGeduscht', () => {
  it('takes the earliest exit and says it was a sending-off', () => {
    const a = manager({ name: 'Pech' })
    const page = fruehGeduscht(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ name: 'Spaet', leftAtMinute: 55 }),
              player({
                name: 'Frueh',
                leftAtMinute: 23,
                events: [event({ category: 'red', points: -12, minute: 23 })],
              }),
            ],
          },
        },
      }),
    ) as StatPage | null

    expect(page?.face?.name).toBe('Frueh')
    expect(page?.figure.value).toBe(23)
    expect(page?.kicker).toBe('Platzverweis')
  })

  /** A substitute who came on and went off again is not an early bath. */
  it('ignores a player who did not start', () => {
    const a = manager()
    expect(
      fruehGeduscht(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({
                  didStart: false,
                  cameOnAsSub: true,
                  leftAtMinute: 30,
                }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })

  it('drops out when the earliest exit was an ordinary late change', () => {
    const a = manager()
    expect(
      fruehGeduscht(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: [player({ leftAtMinute: 78 })] } },
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* Anatomy                                                                    */
/* -------------------------------------------------------------------------- */

describe('punkteAnatomie', () => {
  /** The contract of the page: the six buckets reconcile with the score. */
  it('splits the score into six buckets that add up to it', () => {
    const me = manager({ isViewer: true, points: 100, fieldedCount: 11 })
    const page = punkteAnatomie(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: {
            fielded: [
              player({
                points: 100,
                events: [
                  event({ name: 'Goal (Striker)', points: 90 }),
                  event({ name: 'Assist', points: 30 }),
                  event({ name: 'Tackle won', points: 5 }),
                  event({ name: 'Yellow Card', points: -25 }),
                ],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page).not.toBeNull()
    const byBucket = new Map(page?.rows.map((row) => [row.id, row.value]))
    expect(byBucket.get('attack')).toBe(signed(90))
    expect(byBucket.get('passing')).toBe(signed(30))
    expect(byBucket.get('defence')).toBe(signed(5))
    expect(byBucket.get('minus')).toBe(signed(-25))
    expect(page?.figure?.value).toBe(100)
  })

  /** The empty slots are part of the score, so they are part of the minus. */
  it('folds the empty-slot penalty into the minus bucket', () => {
    const me = manager({ isViewer: true, points: -100, fieldedCount: 10 })
    const page = punkteAnatomie(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: {
            fielded: [player({ points: 0, events: [] })],
          },
        },
      }),
    ) as RankPage | null

    const minus = page?.rows.find((row) => row.id === 'minus')
    expect(minus?.value).toBe(signed(-100))
    expect(page?.note).toContain('leeren Plätze')
  })

  /** Rather than print a split that does not reconcile with the opening page. */
  it('drops out when a starter has no breakdown', () => {
    const me = manager({ isViewer: true, points: 50 })
    expect(
      punkteAnatomie(
        league({
          viewerId: me.id,
          managers: [me],
          squads: {
            [me.id]: { fielded: [player({ hasBreakdown: false, points: 50 })] },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('fleissbienchen', () => {
  it('ignores anyone with a goal or an assist', () => {
    const a = manager()
    const page = fleissbienchen(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({
                name: 'Torjaeger',
                points: 200,
                events: [event({ category: 'goal', points: 90 })],
              }),
              player({
                name: 'Vorbereiter',
                points: 180,
                events: [event({ category: 'assist', points: 60 })],
              }),
              player({
                name: 'Arbeiter',
                points: 120,
                events: [
                  event({ category: 'tackleWon', points: 10 }),
                  // A shot assist is a key pass, not an assist — he qualifies.
                  event({ category: 'shotAssist', points: 5 }),
                ],
              }),
            ],
          },
        },
      }),
    ) as StatPage | null

    expect(page?.face?.name).toBe('Arbeiter')
    expect(page?.figure.value).toBe(120)
  })

  it('drops out when everyone who scored points also scored or assisted', () => {
    const a = manager()
    expect(
      fleissbienchen(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({ points: 90, events: [event({ category: 'goal' })] }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('minuspunkteKoenig', () => {
  it('adds up the negative events and says what the cards cost', () => {
    const a = manager({ name: 'Suender' })
    const page = minuspunkteKoenig(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({
                events: [
                  event({ category: 'yellow', points: -25 }),
                  event({ category: 'red', points: -40 }),
                  event({ category: 'possessionLost', points: -10 }),
                  event({ category: 'goal', points: 90 }),
                ],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.value).toBe(`${fmtPoints(-75)} Pkt`)
    expect(page?.rows[0]?.secondary).toBe(
      `davon ${fmtPoints(-65)} durch Karten`,
    )
    expect(page?.note).toContain(fmtPoints(-65))
  })

  it('drops out when nobody lost a point', () => {
    const a = manager()
    expect(
      minuspunkteKoenig(
        league({
          managers: [a],
          squads: {
            [a.id]: { fielded: [player({ events: [event({ points: 10 })] })] },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('abwehrbollwerk', () => {
  it('names the strongest and the weakest line in the league', () => {
    const a = manager({ name: 'Bollwerk', points: 200 })
    const b = manager({ name: 'Flaute', points: 50 })
    const page = abwehrbollwerk(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({ position: 'def', points: 200 }),
              player({ position: 'fwd', points: 10 }),
            ],
          },
          [b.id]: {
            fielded: [
              player({ position: 'def', points: 20 }),
              player({ position: 'fwd', points: -30 }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.note).toContain('Bollwerk')
    expect(page?.note).toContain('Flaute')
  })

  /** Positions are back-filled and may be missing; a table built on a third
   * of the eleven would be a guess presented as a fact. */
  it('drops out when too many positions are unknown', () => {
    const a = manager()
    const b = manager()
    expect(
      abwehrbollwerk(
        league({
          managers: [a, b],
          squads: {
            [a.id]: { fielded: eleven(a.id) },
            [b.id]: { fielded: eleven(b.id) },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('jokerTor', () => {
  it('counts only goals by players who came off their club bench', () => {
    const a = manager({ name: 'Glueck' })
    const page = jokerTor(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({
                name: 'Starter',
                events: [event({ category: 'goal', points: 90 })],
              }),
              player({
                name: 'Joker',
                didStart: false,
                cameOnAsSub: true,
                points: 70,
                events: [event({ category: 'goal', points: 90 })],
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows.map((row) => row.face.name)).toEqual(['Joker'])
  })

  it('drops out when no substitute scored', () => {
    const a = manager()
    expect(
      jokerTor(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [player({ events: [event({ category: 'goal' })] })],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* Lineup luck                                                                */
/* -------------------------------------------------------------------------- */

describe('tribuenengast', () => {
  it('counts starters whose club never used them', () => {
    const a = manager({ name: 'Pech' })
    const page = tribuenengast(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ name: 'Gespielt' }),
              player({ name: 'Tribuene', didPlay: false, didStart: false }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.figure?.value).toBe(1)
    expect(page?.rows[0]?.face.sub).toBe('Tribuene')
  })

  it('drops out when everybody played', () => {
    const a = manager()
    expect(
      tribuenengast(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('teuersterFlop', () => {
  it('reports euros per point for the worst return', () => {
    const a = manager()
    const page = teuersterFlop(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ name: 'Teuer', marketValue: 30_000_000, points: 2 }),
              player({ name: 'Solide', marketValue: 10_000_000, points: 150 }),
              player({ name: 'Billig', marketValue: 3_000_000, points: 90 }),
            ],
          },
        },
      }),
    ) as StatPage | null

    expect(page?.face?.name).toBe('Teuer')
    expect(page?.figure.value).toBe(15_000_000)
  })

  it('drops out when the dearest starter delivered', () => {
    const a = manager()
    expect(
      teuersterFlop(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({ marketValue: 30_000_000, points: 200 }),
                player({ marketValue: 10_000_000, points: 180 }),
                player({ marketValue: 5_000_000, points: 160 }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })

  it('drops out without market values', () => {
    const a = manager()
    expect(
      teuersterFlop(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('eigenbeschuss', () => {
  const fixtures = [
    {
      matchId: 'm1',
      home: { id: 't1', name: 'FC Eins' },
      away: { id: 't2', name: 'SV Zwei' },
    },
  ]

  it('finds the striker who scored past his own manager keeper', () => {
    const a = manager({ name: 'Doppelt' })
    const page = eigenbeschuss(
      league({
        managers: [a],
        fixtures,
        squads: {
          [a.id]: {
            fielded: [
              player({
                name: 'Stuermer',
                teamId: 't1',
                position: 'fwd',
                matchId: 'm1',
                events: [event({ category: 'goal', points: 90 })],
              }),
              player({
                name: 'Keeper',
                teamId: 't2',
                position: 'gk',
                matchId: 'm1',
                points: -20,
              }),
            ],
          },
        },
      }),
    )

    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.face.name).toBe('Stuermer')
    expect(page.right.face.name).toBe('Keeper')
  })

  /** Both players his, but in different fixtures: nothing happened to him. */
  it('drops out when the two were not in the same match', () => {
    const a = manager()
    expect(
      eigenbeschuss(
        league({
          managers: [a],
          fixtures,
          squads: {
            [a.id]: {
              fielded: [
                player({
                  teamId: 't1',
                  position: 'fwd',
                  matchId: 'm1',
                  events: [event({ category: 'goal' })],
                }),
                player({ teamId: 't2', position: 'gk', matchId: 'm2' }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('lieblingsverein', () => {
  it('ranks clubs by what they paid the whole league', () => {
    const a = manager()
    const b = manager()
    const page = lieblingsverein(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({ teamId: 't1', points: 100 }),
              player({ teamId: 't2', points: 10 }),
              player({ teamId: 't3', points: 5 }),
            ],
          },
          [b.id]: { fielded: [player({ teamId: 't1', points: 120 })] },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.id).toBe('t1')
    expect(page?.rows[0]?.value).toBe('220 Pkt')
  })

  it('drops out in a league whose starters come from two clubs', () => {
    const a = manager()
    expect(
      lieblingsverein(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({ teamId: 't1', points: 50 }),
                player({ teamId: 't2', points: 40 }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* Season                                                                     */
/* -------------------------------------------------------------------------- */

describe('rekordjagd', () => {
  it('reports a personal best', () => {
    const me = manager({ isViewer: true, points: 400 })
    const page = rekordjagd(
      league({
        day: 4,
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: { fielded: eleven(me.id) } },
        seasonByManagerId: {
          [me.id]: [
            { day: 1, points: 200 },
            { day: 2, points: 310 },
            { day: 3, points: 150 },
            { day: 4, points: 400 },
          ],
        },
      }),
    ) as StatPage | null

    expect(page?.figure.value).toBe(400)
    expect(page?.lines[0]?.value).toBe('310 Pkt')
  })

  it('drops out when nothing was a record', () => {
    const me = manager({ isViewer: true, points: 180 })
    expect(
      rekordjagd(
        league({
          day: 4,
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: { fielded: eleven(me.id) } },
          seasonByManagerId: {
            [me.id]: [
              { day: 1, points: 200 },
              { day: 2, points: 310 },
              { day: 3, points: 150 },
              { day: 4, points: 180 },
            ],
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('abstandZurSpitze', () => {
  it('reports the gap and how it moved', () => {
    const me = manager({
      isViewer: true,
      points: 300,
      seasonPoints: 1000,
      seasonPlacement: 2,
      previous: {
        seasonPlacement: 2,
        seasonPoints: 700,
        teamValue: 1,
        points: 0,
      },
    })
    const leader = manager({
      name: 'Erster',
      points: 100,
      seasonPoints: 1100,
      seasonPlacement: 1,
    })
    const third = manager({
      name: 'Dritter',
      points: 100,
      seasonPoints: 900,
      seasonPlacement: 3,
    })

    const page = abstandZurSpitze(
      league({
        viewerId: me.id,
        managers: [leader, me, third],
        squads: {
          [me.id]: { fielded: [player({ name: 'Star', points: 180 })] },
        },
      }),
    ) as StatPage | null

    expect(page?.figure.value).toBe(100)
    // The leader was on 1000 before, the viewer on 700: the gap closed by 200.
    expect(page?.lines[1]?.value).toBe('+200 Pkt')
    expect(page?.lines.at(-1)?.value).toContain('Star')
  })

  it('drops out without a previous matchday', () => {
    const me = manager({ isViewer: true })
    expect(
      abstandZurSpitze(
        league({
          viewerId: me.id,
          managers: [me, manager(), manager()],
          squads: { [me.id]: { fielded: eleven(me.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('serien', () => {
  /** Placements are derived by ranking each matchday across the league. */
  it('counts a run of matchday wins', () => {
    const a = manager({ name: 'Serie' })
    const b = manager({ name: 'Rest' })
    const page = serien(
      league({
        day: 3,
        managers: [a, b],
        squads: {
          [a.id]: { fielded: eleven(a.id) },
          [b.id]: { fielded: eleven(b.id) },
        },
        seasonByManagerId: {
          [a.id]: [
            { day: 1, points: 100 },
            { day: 2, points: 300 },
            { day: 3, points: 300 },
          ],
          [b.id]: [
            { day: 1, points: 200 },
            { day: 2, points: 100 },
            { day: 3, points: 100 },
          ],
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Serie')
    expect(page?.rows[0]?.value).toBe('2 Spieltagssiege in Folge')
  })

  it('drops out when nobody is on a run', () => {
    const a = manager()
    const b = manager()
    expect(
      serien(
        league({
          day: 3,
          managers: [a, b],
          squads: {
            [a.id]: { fielded: eleven(a.id) },
            [b.id]: { fielded: eleven(b.id) },
          },
          seasonByManagerId: {
            [a.id]: [
              { day: 1, points: 300 },
              { day: 2, points: 100 },
              { day: 3, points: 300 },
            ],
            [b.id]: [
              { day: 1, points: 100 },
              { day: 2, points: 300 },
              { day: 3, points: 100 },
            ],
          },
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* Market                                                                     */
/* -------------------------------------------------------------------------- */

describe('transferfieber', () => {
  it('ranks by deals done and finds the best flip', () => {
    const a = manager({ name: 'Haendler' })
    const page = transferfieber(
      league({
        managers: [a],
        squads: { [a.id]: { fielded: eleven(a.id) } },
        transfers: [
          {
            playerId: 'p1',
            playerName: 'Ware',
            managerName: 'Haendler',
            managerId: a.id,
            direction: 'bought',
            price: 1_000_000,
            at: '2026-11-25T10:00:00Z',
          },
          {
            playerId: 'p1',
            playerName: 'Ware',
            managerName: 'Haendler',
            managerId: a.id,
            direction: 'sold',
            price: 1_800_000,
            at: '2026-11-26T10:00:00Z',
          },
        ],
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.value).toBe('2 Transfers')
    expect(page?.note).toContain('Ware')
  })

  it('drops out when nobody did more than one deal', () => {
    const a = manager()
    expect(
      transferfieber(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
          transfers: [
            {
              playerId: 'p1',
              playerName: 'Ware',
              managerName: 'A',
              direction: 'bought',
              price: 1_000_000,
              at: '2026-11-25T10:00:00Z',
            },
          ],
        }),
      ),
    ).toBeNull()
  })
})

describe('kurssprung', () => {
  it('ranks by what the value did after the whistle', () => {
    const a = manager()
    const page = kurssprung(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({
                name: 'Rakete',
                valueAfter: { change: 900_000, days: 3 },
              }),
              player({ name: 'Flau', valueAfter: { change: 10_000, days: 3 } }),
              player({
                name: 'Absturz',
                valueAfter: { change: -500_000, days: 3 },
              }),
            ],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Rakete')
    expect(page?.note).toContain('Absturz')
  })

  /** One stamp is a value, not a movement. */
  it('drops out when the matchday is too fresh for two daily values', () => {
    const a = manager()
    expect(
      kurssprung(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: [
                player({ valueAfter: { change: 900_000, days: 1 } }),
                player({ valueAfter: { change: 10_000, days: 1 } }),
                player({ valueAfter: { change: -500_000, days: 1 } }),
              ],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})
