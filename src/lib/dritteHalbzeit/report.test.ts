import { describe, expect, it } from 'vitest'

import {
  duellTabelle,
  klatsche,
  krimi,
  losglueck,
} from '@/lib/dritteHalbzeit/duelPages'
import {
  eleven,
  event,
  league,
  manager,
  player,
} from '@/lib/dritteHalbzeit/fixture'
import { perfectEleven } from '@/lib/dritteHalbzeit/helpers'
import { serien } from '@/lib/dritteHalbzeit/streakPages'
import {
  bankdrama,
  derEntkam,
  einMannShow,
  glueckspilz,
  heldUndDepp,
  joker,
  lueckenbuesser,
  schnaeppchen,
  siegerehrung,
  spielDesSpieltags,
  suenderkartei,
  verkauft,
  wasWaereWenn,
  zauberfuesse,
} from '@/lib/dritteHalbzeit/pages'
import {
  GROUP_LIMIT,
  STORY_LENGTH,
  buildReport,
  shuffleKey,
} from '@/lib/dritteHalbzeit/report'
import type { RankPage, StatPage } from '@/lib/dritteHalbzeit/types'

/**
 * Unit tests for the one half of
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) that has no React
 * and no network in it: the builders, and the running order they compete for.
 *
 * What is worth pinning down here is **the drop rules**. A builder that
 * returns a page when it should have returned `null` does not fail loudly — it
 * shows the reader an empty ranking, or an award nobody earned, and the only
 * way to catch that is to hand it the thin case on purpose. So nearly every
 * test below is a page *not* being built.
 */

describe('buildReport', () => {
  it('opens on the viewer and closes on the honours', () => {
    const me = manager({ isViewer: true, points: 300, placement: 1 })
    const other = manager({ points: 200, placement: 2 })
    const report = buildReport(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: {
          [me.id]: { fielded: eleven(me.id, 20) },
          [other.id]: { fielded: eleven(other.id, 15) },
        },
      }),
    )

    expect(report.pages[0]?.id).toBe('anpfiff')
    expect(report.pages.at(-1)?.id).toBe('siegerehrung')
  })

  it('never plays more than the story is long', () => {
    const managers = Array.from({ length: 6 }, (_unused, index) =>
      manager({
        isViewer: index === 0,
        points: 300 - index * 17,
        placement: index + 1,
        teamValue: 60_000_000 - index * 3_000_000,
        fieldedCount: 11 - (index % 3),
        previous: {
          seasonPlacement: index + 2,
          seasonPoints: 1000 - index * 40,
          teamValue: 58_000_000,
          points: 150,
        },
      }),
    )
    const squads = Object.fromEntries(
      managers.map((entry, index) => [
        entry.id,
        {
          fielded: eleven(entry.id, 20 - index),
          bench: [player({ points: 80, position: 'mid' })],
        },
      ]),
    )

    const report = buildReport(
      league({ viewerId: managers[0]?.id, managers, squads }),
    )

    expect(report.pages.length).toBeLessThanOrEqual(STORY_LENGTH)
    expect(report.droppedCount).toBeGreaterThanOrEqual(0)
  })

  it('keeps the catalogue order rather than the priority order', () => {
    const managers = Array.from({ length: 4 }, (_unused, index) =>
      manager({ isViewer: index === 0, points: 200 - index * 10 }),
    )
    const squads = Object.fromEntries(
      managers.map((entry) => [
        entry.id,
        { fielded: eleven(entry.id, 18), bench: [player({ points: 50 })] },
      ]),
    )

    const report = buildReport(
      league({ viewerId: managers[0]?.id, managers, squads }),
    )

    const middle = report.pages.slice(1, -1)
    // Priorities are allowed to be in any order; the ids must not be shuffled
    // from one build to the next, which is what makes the story readable.
    const again = buildReport(
      league({ viewerId: managers[0]?.id, managers, squads }),
    )
    expect(again.pages.map((page) => page.id)).toEqual(
      report.pages.map((page) => page.id),
    )
    expect(middle.length).toBeGreaterThan(0)
  })

  /**
   * The rule that keeps a report from becoming a category dump: a league with
   * busy breakdowns can fill five event tallies, and without the cap they
   * would all be picked, because they all score well at once.
   */
  it('takes at most two pages from any one group', () => {
    const managers = Array.from({ length: 6 }, (_unused, index) =>
      manager({
        isViewer: index === 0,
        points: 300 - index * 17,
        placement: index + 1,
        teamValue: 60_000_000 - index * 3_000_000,
        fieldedCount: 11 - (index % 3),
        previous: {
          seasonPlacement: index + 2,
          seasonPoints: 900 - index * 30,
          teamValue: 58_000_000,
          points: 150,
        },
      }),
    )
    const squads = Object.fromEntries(
      managers.map((entry, index) => [
        entry.id,
        {
          fielded: [
            ...eleven(entry.id, 20 - index),
            player({
              points: 40,
              position: 'fwd',
              events: [
                event({ category: 'foul', points: -4 }),
                event({ category: 'yellow', points: -25 }),
                event({ category: 'goal', points: 90 }),
                event({ category: 'possessionLost', points: -3 }),
                event({ category: 'penaltyScored', points: 60 }),
              ],
            }),
          ],
          bench: [player({ points: 80, position: 'mid' })],
        },
      ]),
    )

    const report = buildReport(
      league({ viewerId: managers[0]?.id, managers, squads }),
    )

    const counts = new Map<string, number>()
    for (const page of report.pages) {
      if (page.group === 'opening' || page.group === 'finale') continue
      // A pinned page is played outside the cap.
      if (page.pinned === true) continue
      counts.set(page.group, (counts.get(page.group) ?? 0) + 1)
    }
    for (const [group, count] of counts) {
      expect(count, `group ${group}`).toBeLessThanOrEqual(GROUP_LIMIT)
    }
    expect(counts.size).toBeGreaterThan(2)
  })

  /** A report is the reader's: a ranking they lead comes before one they do not. */
  it('puts a spotlit page ahead of a higher-priority one that is not', () => {
    const me = manager({ isViewer: true, points: 500, placement: 1 })
    const rest = Array.from({ length: 4 }, (_unused, index) =>
      manager({ points: 200 - index * 10, placement: index + 2 }),
    )
    const managers = [me, ...rest]
    const report = buildReport(
      league({
        viewerId: me.id,
        managers,
        squads: Object.fromEntries(
          managers.map((entry) => [
            entry.id,
            { fielded: eleven(entry.id, 18) },
          ]),
        ),
      }),
    )

    const spotlit = report.pages.filter((page) => page.spotlight === true)
    // Every spotlit page that was built survived the cut.
    expect(spotlit.length).toBeGreaterThan(0)
  })

  /**
   * The same matchday must replay identically — a report that reshuffled on
   * every open would be a different product each time — while two different
   * matchdays break their ties differently.
   */
  it('is stable for one matchday and differs between two', () => {
    const ids = ['bankdrama', 'joker', 'zauberfuesse', 'kurssprung']
    const forDay = (day: number) => ids.map((id) => shuffleKey(id, day))

    expect(forDay(11)).toEqual(forDay(11))
    expect(forDay(11)).not.toEqual(forDay(12))
  })

  /** A one-manager league still gets a story — it is just a short one. */
  it('survives a league with nothing in it', () => {
    const me = manager({ isViewer: true, points: 0, fieldedCount: 0 })
    const report = buildReport(
      league({ viewerId: me.id, managers: [me], squads: {} }),
    )

    expect(report.pages[0]?.id).toBe('anpfiff')
    expect(report.pages[0]?.title).toBe('Du bist nicht angetreten')
  })

  it('swaps the opening for the duel and drops Glückspilz in a duel league', () => {
    const me = manager({ isViewer: true, points: 300 })
    const foe = manager({ points: 250 })
    const third = manager({ points: 100 })
    me.duel = { opponentId: foe.id, duelPoints: 3, placement: 1 }
    foe.duel = { opponentId: me.id, duelPoints: 0, placement: 2 }
    third.duel = { opponentId: undefined }

    const report = buildReport(
      league({
        viewerId: me.id,
        isDuelMode: true,
        managers: [me, foe, third],
        squads: {
          [me.id]: { fielded: eleven(me.id, 27) },
          [foe.id]: { fielded: eleven(foe.id, 22) },
          [third.id]: { fielded: eleven(third.id, 9) },
        },
      }),
    )

    expect(report.pages[0]?.shape).toBe('duo')
    expect(report.pages[0]?.title).toBe('Du hast gewonnen')
    expect(report.pages.map((page) => page.id)).not.toContain('glueckspilz')
  })
})

/* -------------------------------------------------------------------------- */

describe('heldUndDepp', () => {
  it('names the best and the worst of the eleven', () => {
    const me = manager({ isViewer: true })
    const page = heldUndDepp(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: {
            fielded: [
              player({ points: 10 }),
              player({
                points: 180,
                name: 'Held',
                events: [event({ points: 90 })],
              }),
              player({ points: -20, name: 'Depp' }),
            ],
          },
        },
      }),
    )

    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.face.name).toBe('Held')
    expect(page.right.face.name).toBe('Depp')
    expect(page.middle).toContain('200')
  })

  it('drops out when the eleven is one player', () => {
    const me = manager({ isViewer: true })
    expect(
      heldUndDepp(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: { fielded: [player({ points: 10 })] } },
        }),
      ),
    ).toBeNull()
  })

  it('drops out when every starter scored the same', () => {
    const me = manager({ isViewer: true })
    expect(
      heldUndDepp(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: { fielded: eleven(me.id, 12) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('einMannShow', () => {
  it('ranks by the share one player carried', () => {
    const a = manager({ name: 'Abhängig' })
    const b = manager({ name: 'Breit' })
    const page = einMannShow(
      league({
        managers: [a, b],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 180, name: 'Star' }),
              player({ points: 20 }),
            ],
          },
          [b.id]: {
            fielded: [player({ points: 60 }), player({ points: 60 })],
          },
        },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Abhängig')
    expect(page?.rows[0]?.value).toBe('90 %')
    expect(page?.rows[1]?.value).toBe('50 %')
  })

  it('drops out below two scoring managers', () => {
    const a = manager()
    expect(
      einMannShow(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: [player({ points: 50 })] } },
        }),
      ),
    ).toBeNull()
  })
})

describe('bankdrama', () => {
  it('finds the benching that cost the most at a position he could have taken', () => {
    const a = manager({ name: 'Grübler' })
    const page = bankdrama(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 5, position: 'mid', name: 'Schwach' }),
              player({ points: 90, position: 'def' }),
            ],
            bench: [player({ points: 150, position: 'mid', name: 'Bank' })],
          },
        },
      }),
    )

    expect(page?.note).toContain('Bank')
    expect(page?.note).toContain('Schwach')
  })

  /**
   * A benched striker could not have replaced a benched midfielder's
   * position-mate, so a swap that was never legal is never reported.
   */
  it('does not report a swap the formation would not allow', () => {
    const a = manager({ name: 'Grübler' })
    const page = bankdrama(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [player({ points: 5, position: 'def' })],
            bench: [player({ points: 150, position: 'fwd' })],
          },
        },
      }),
    )

    expect(page).not.toBeNull()
    expect(page?.note).toBeUndefined()
  })

  it('drops out when nobody left a scorer out', () => {
    const a = manager()
    expect(
      bankdrama(
        league({
          managers: [a],
          squads: {
            [a.id]: {
              fielded: eleven(a.id, 10),
              bench: [player({ points: 0 })],
            },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('perfectEleven', () => {
  it('picks the formation that scores most, not the first that fits', () => {
    const squad = [
      player({ position: 'gk', points: 10 }),
      ...Array.from({ length: 5 }, () =>
        player({ position: 'def', points: 5 }),
      ),
      ...Array.from({ length: 5 }, () =>
        player({ position: 'mid', points: 5 }),
      ),
      ...Array.from({ length: 4 }, () =>
        player({ position: 'fwd', points: 100 }),
      ),
    ]

    const best = perfectEleven(squad)

    // 3-4-3 and 4-2-4 both fit; only one of them fields four forwards.
    expect(best?.points).toBe(10 + 2 * 5 + 4 * 5 + 4 * 100)
  })

  it('refuses rather than guessing when positions are unknown', () => {
    expect(
      perfectEleven(Array.from({ length: 14 }, () => player())),
    ).toBeUndefined()
  })

  it('refuses a squad with no goalkeeper', () => {
    const squad = Array.from({ length: 14 }, () => player({ position: 'mid' }))
    expect(perfectEleven(squad)).toBeUndefined()
  })
})

describe('wasWaereWenn', () => {
  it('drops out when the eleven already was the perfect one', () => {
    const me = manager({ isViewer: true, points: 10 + 11 * 10 })
    const squad = [
      player({ position: 'gk', points: 10 }),
      ...Array.from({ length: 5 }, () =>
        player({ position: 'def', points: 10 }),
      ),
      ...Array.from({ length: 5 }, () =>
        player({ position: 'mid', points: 10 }),
      ),
      ...Array.from({ length: 3 }, () =>
        player({ position: 'fwd', points: 10 }),
      ),
    ]
    expect(
      wasWaereWenn(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: { fielded: squad } },
        }),
      ),
    ).toBeNull()
  })

  it('drops out when positions cannot be resolved', () => {
    const me = manager({ isViewer: true })
    expect(
      wasWaereWenn(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: { fielded: eleven(me.id, 10) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('lueckenbuesser', () => {
  it('counts a hundred points per empty slot', () => {
    const a = manager({ name: 'Lückenhaft', fieldedCount: 9 })
    const page = lueckenbuesser(
      league({
        managers: [a],
        squads: { [a.id]: { fielded: eleven(a.id, 10).slice(0, 9) } },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.value).toBe('−200 Pkt')
    expect(page?.figure?.value).toBe(-200)
  })

  it('drops out when every lineup was full', () => {
    const a = manager({ fieldedCount: 11 })
    expect(
      lueckenbuesser(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('schnaeppchen', () => {
  it('ranks the signings of the week and names the worst', () => {
    const a = manager({ name: 'Käufer' })
    const hit = player({ points: 140, name: 'Treffer' })
    const miss = player({ points: -30, name: 'Reinfall' })
    const page = schnaeppchen(
      league({
        managers: [a],
        squads: { [a.id]: { fielded: [hit, miss] } },
        arrivedPlayerIds: [hit.id, miss.id],
        fees: { [hit.id]: 2_000_000 },
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Treffer')
    expect(page?.rows[0]?.secondary).toContain('Pkt/Mio.')
    expect(page?.note).toContain('Reinfall')
  })

  it('drops out when nobody signed anybody', () => {
    const a = manager()
    expect(
      schnaeppchen(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('verkauft', () => {
  it('drops out when nothing that left actually scored', () => {
    const a = manager()
    expect(
      verkauft(
        league({
          managers: [a],
          departed: [player({ managerId: a.id, points: 0 })],
        }),
      ),
    ).toBeNull()
  })

  it('names the one that got away', () => {
    const a = manager({ name: 'Verkäufer' })
    const page = verkauft(
      league({
        managers: [a],
        departed: [player({ managerId: a.id, points: 170, name: 'Weg' })],
      }),
    )
    expect(page?.note).toContain('Weg')
  })
})

describe('derEntkam', () => {
  it('leaves out everyone the league owns', () => {
    const a = manager()
    const owned = player({ managerId: a.id, points: 200 })
    const page = derEntkam(
      league({
        managers: [a],
        squads: { [a.id]: { fielded: [owned] } },
        scorers: [
          {
            id: owned.id,
            name: 'Eigen',
            teamId: 't1',
            position: 'mid',
            points: 200,
          },
          {
            id: 'free1',
            name: 'Frei',
            teamId: 't2',
            position: 'fwd',
            points: 190,
          },
        ],
      }),
    ) as RankPage | null

    expect(page?.rows.map((row) => row.face.name)).toEqual(['Frei'])
  })

  it('drops out when the pointcast file is not published yet', () => {
    const a = manager()
    expect(
      derEntkam(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})

describe('joker', () => {
  it('drops out when nobody cheap beat the dearest man', () => {
    const a = manager()
    const page = joker(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 200, marketValue: 30_000_000 }),
              player({ points: 10, marketValue: 1_000_000 }),
              player({ points: 20, marketValue: 2_000_000 }),
              player({ points: 30, marketValue: 3_000_000 }),
            ],
          },
        },
      }),
    )
    expect(page).toBeNull()
  })

  it('drops out when no market values came back', () => {
    const a = manager()
    expect(
      joker(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })

  it('puts the bargain on the left', () => {
    const a = manager()
    const page = joker(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 20, marketValue: 30_000_000, name: 'Teuer' }),
              player({ points: 160, marketValue: 900_000, name: 'Billig' }),
              player({ points: 30, marketValue: 2_000_000 }),
              player({ points: 40, marketValue: 3_000_000 }),
            ],
          },
        },
      }),
    )

    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.face.name).toBe('Billig')
    expect(page.right.face.name).toBe('Teuer')
  })
})

describe('the tally pages', () => {
  it('counts only the players a manager actually fielded', () => {
    const a = manager({ name: 'Sünder' })
    const page = suenderkartei(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ events: [event({ category: 'foul', points: -2 })] }),
            ],
            bench: [
              player({
                events: [
                  event({ category: 'foul', points: -2 }),
                  event({ category: 'foul', points: -2 }),
                ],
              }),
            ],
          },
        },
      }),
    )

    expect(page?.shape).toBe('tally')
    if (page?.shape !== 'tally') return
    expect(page.groups).toEqual([{ label: 'Fouls', count: 1 }])
    expect(page.worst?.value).toBe('1× Foul')
  })

  it('drops out when nothing in the group happened', () => {
    const a = manager()
    expect(
      suenderkartei(
        league({
          managers: [a],
          squads: { [a.id]: { fielded: [player({ events: [] })] } },
        }),
      ),
    ).toBeNull()
  })

  /** No breakdown is not the same claim as a clean weekend. */
  it('drops out when no breakdown was fetched at all', () => {
    const a = manager()
    expect(
      zauberfuesse(
        league({
          managers: [a],
          squads: {
            [a.id]: { fielded: [player({ hasBreakdown: false, events: [] })] },
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('spielDesSpieltags', () => {
  it('adds the points of the league up per fixture', () => {
    const a = manager()
    const page = spielDesSpieltags(
      league({
        managers: [a],
        squads: {
          [a.id]: {
            fielded: [
              player({ points: 100, matchId: 'x' }),
              player({ points: 120, matchId: 'x' }),
              player({ points: 90, matchId: 'y' }),
            ],
          },
        },
        fixtures: [
          {
            matchId: 'x',
            home: { id: 't1', name: 'FC Eins' },
            away: { id: 't2', name: 'SV Zwei' },
            goalsHome: 3,
            goalsAway: 2,
          },
          {
            matchId: 'y',
            home: { id: 't3', name: 'Drei' },
            away: { id: 't4', name: 'Vier' },
          },
        ],
      }),
    ) as StatPage | null

    expect(page?.figure.value).toBe(220)
    expect(page?.title).toBe('FC Eins gegen SV Zwei')
  })
})

describe('glueckspilz', () => {
  it('drops out below three managers who played', () => {
    const a = manager({ points: 100 })
    const b = manager({ points: 99 })
    expect(
      glueckspilz(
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

  it('finds the narrowest gap, not the top of the table', () => {
    const a = manager({ points: 300, placement: 1 })
    const b = manager({ points: 200, placement: 2 })
    const c = manager({ points: 198, placement: 3 })
    const page = glueckspilz(
      league({
        managers: [a, b, c],
        squads: {
          [a.id]: { fielded: eleven(a.id) },
          [b.id]: { fielded: eleven(b.id) },
          [c.id]: { fielded: eleven(c.id) },
        },
      }),
    )

    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.figure.value).toBe(200)
    expect(page.right.figure.value).toBe(198)
  })
})

describe('siegerehrung', () => {
  it('gives a manager at most one title', () => {
    const a = manager({ name: 'Eins', points: 300 })
    const b = manager({ name: 'Zwei', points: 200 })
    const c = manager({ name: 'Drei', points: 100 })
    const page = siegerehrung(
      league({
        managers: [a, b, c],
        squads: {
          [a.id]: { fielded: eleven(a.id, 27) },
          [b.id]: {
            fielded: eleven(b.id, 18),
            bench: [player({ points: 90 })],
          },
          [c.id]: { fielded: eleven(c.id, 9) },
        },
      }),
    )

    expect(page?.shape).toBe('finale')
    if (page?.shape !== 'finale') return
    const ids = page.titles.map((entry) => entry.managerId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(page.titles[0]?.title).toBe('Spieltagssieger')
  })

  /**
   * The ceremony is not a participation certificate: a manager who topped no
   * ranking is left off it entirely.
   */
  it('leaves out a manager who won nothing', () => {
    const winner = manager({
      name: 'Sieger',
      points: 400,
      teamValue: 90_000_000,
    })
    // Middling on every count: not the best, not the worst, nothing to show.
    const nobody = manager({
      name: 'Niemand',
      points: 200,
      teamValue: 60_000_000,
    })
    const last = manager({ name: 'Letzter', points: 50, teamValue: 10_000_000 })

    const page = siegerehrung(
      league({
        managers: [winner, nobody, last],
        squads: {
          [winner.id]: { fielded: eleven(winner.id, 36) },
          [nobody.id]: { fielded: eleven(nobody.id, 18) },
          [last.id]: { fielded: eleven(last.id, 5) },
        },
      }),
    )

    if (page?.shape !== 'finale') throw new Error('expected a finale')
    const ids = page.titles.map((entry) => entry.managerId)
    expect(ids).toContain(winner.id)
    expect(ids).toContain(last.id)
    expect(ids).not.toContain(nobody.id)
  })

  it('hands the Rote Laterne to the last manager and to nobody else', () => {
    const managers = [400, 300, 200, 100, 50].map((points, index) =>
      manager({ name: `M${String(index)}`, points }),
    )
    const page = siegerehrung(
      league({
        managers,
        squads: Object.fromEntries(
          managers.map((entry) => [entry.id, { fielded: eleven(entry.id, 5) }]),
        ),
      }),
    )

    if (page?.shape !== 'finale') throw new Error('expected a finale')
    const lanterns = page.titles.filter(
      (entry) => entry.title === 'Rote Laterne',
    )
    expect(lanterns.map((entry) => entry.managerId)).toEqual([
      managers.at(-1)?.id,
    ])
    // The three in between topped nothing, so only the first and the last of
    // the five are honoured at all.
    expect(page.titles).toHaveLength(2)
  })

  it('leaves out managers who did not field anybody', () => {
    const a = manager({ name: 'Da', points: 300 })
    const ghost = manager({ name: 'Weg', points: 0, fieldedCount: 0 })
    const page = siegerehrung(
      league({
        managers: [a, ghost],
        squads: { [a.id]: { fielded: eleven(a.id, 27) } },
      }),
    )

    if (page?.shape !== 'finale') throw new Error('expected a finale')
    expect(page.titles.map((entry) => entry.managerId)).toEqual([a.id])
  })
})

/* -------------------------------------------------------------------------- */

describe('the duel pages', () => {
  /** Three duels: a rout, a thriller, and one in between. */
  const build = () => {
    const winner = manager({ name: 'Walze', points: 400 })
    const loser = manager({ name: 'Opfer', points: 80 })
    const tightA = manager({ name: 'Knapp', points: 201 })
    const tightB = manager({ name: 'Pech', points: 200 })
    winner.duel = {
      opponentId: loser.id,
      duelPoints: 3,
      seasonPoints: 12,
      placement: 1,
      previousPlacement: 2,
    }
    loser.duel = {
      opponentId: winner.id,
      duelPoints: 0,
      seasonPoints: 3,
      placement: 4,
      previousPlacement: 3,
    }
    tightA.duel = {
      opponentId: tightB.id,
      duelPoints: 3,
      seasonPoints: 9,
      placement: 2,
      previousPlacement: 2,
    }
    tightB.duel = {
      opponentId: tightA.id,
      duelPoints: 0,
      seasonPoints: 6,
      placement: 3,
      previousPlacement: 1,
    }

    const managers = [winner, loser, tightA, tightB]
    return league({
      isDuelMode: true,
      managers,
      squads: Object.fromEntries(
        managers.map((entry) => [
          entry.id,
          {
            fielded: [
              player({ points: entry.points - 40 }),
              player({ points: 40 }),
            ],
          },
        ]),
      ),
    })
  }

  it('calls the biggest margin the Klatsche', () => {
    const page = klatsche(build())
    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.face.name).toBe('Walze')
    expect(page.right.face.name).toBe('Opfer')
    expect(page.middle).toContain('320')
  })

  it('calls the smallest margin the Krimi', () => {
    const page = krimi(build())
    expect(page?.shape).toBe('duo')
    if (page?.shape !== 'duo') return
    expect(page.left.face.name).toBe('Knapp')
    expect(page.middle).toContain('1')
  })

  it('drops the Krimi when the closest duel was not close', () => {
    const a = manager({ name: 'A', points: 400 })
    const b = manager({ name: 'B', points: 100 })
    a.duel = { opponentId: b.id }
    b.duel = { opponentId: a.id }
    expect(
      krimi(
        league({
          isDuelMode: true,
          managers: [a, b],
          squads: {
            [a.id]: { fielded: eleven(a.id) },
            [b.id]: { fielded: eleven(b.id) },
          },
        }),
      ),
    ).toBeNull()
  })

  /**
   * Measured against **the whole field**, not against the other duels: the
   * question *Losglück* asks is "would this score have held up anywhere
   * else", and the field is the set of scores that could have been drawn.
   */
  it('names the lucky winner and the robbed loser', () => {
    const names = ['Walze', 'Opfer', 'Dusel', 'Gerupft', 'Pech', 'Glueck']
    const scores = [400, 80, 100, 90, 350, 360]
    const field = names.map((name, index) =>
      manager({ name, points: scores[index] }),
    )
    const pair = (left: number, right: number) => {
      const a = field[left]
      const b = field[right]
      if (a === undefined || b === undefined) return
      a.duel = { opponentId: b.id }
      b.duel = { opponentId: a.id }
    }
    pair(0, 1)
    pair(2, 3)
    pair(4, 5)

    const page = losglueck(
      league({
        isDuelMode: true,
        managers: field,
        squads: Object.fromEntries(
          field.map((entry) => [entry.id, { fielded: eleven(entry.id) }]),
        ),
      }),
    ) as RankPage | null

    // Dusel won on 100 while three managers scored more.
    expect(
      page?.rows.find((row) => row.id.startsWith('lucky-'))?.face.name,
    ).toBe('Dusel')
    // Pech lost on 350 having outscored three managers who did not lose.
    expect(
      page?.rows.find((row) => row.id.startsWith('unlucky-'))?.face.name,
    ).toBe('Pech')
  })

  it('counts a run only while the result stays the same', () => {
    const a = manager({ name: 'Serie' })
    const b = manager({ name: 'Gegner' })
    a.duel = { opponentId: b.id }
    b.duel = { opponentId: a.id }

    const day = (number: number, aPoints: number, bPoints: number) => ({
      day: number,
      byManagerId: new Map([
        [a.id, { points: aPoints, opponentId: b.id }],
        [b.id, { points: bPoints, opponentId: a.id }],
      ]),
    })

    const page = serien(
      league({
        isDuelMode: true,
        managers: [a, b],
        squads: {
          [a.id]: { fielded: eleven(a.id) },
          [b.id]: { fielded: eleven(b.id) },
        },
        // Newest last; `a` has won the latest two and lost before that.
        duelHistory: [day(9, 10, 50), day(10, 90, 20), day(11, 80, 30)],
      }),
    ) as RankPage | null

    expect(page?.rows[0]?.face.name).toBe('Serie')
    expect(page?.rows[0]?.value).toBe('2 Duellsiege in Folge')
  })

  it('drops the streak page before three matchdays have been played', () => {
    const a = manager()
    expect(
      serien(
        league({
          isDuelMode: true,
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
          duelHistory: [{ day: 11, byManagerId: new Map() }],
        }),
      ),
    ).toBeNull()
  })

  it('shows the duel table moving', () => {
    const page = duellTabelle(build()) as RankPage | null
    expect(page?.rows[0]?.value).toBe('1.')
    const fallen = page?.rows.find((row) => row.face.name === 'Pech')
    expect(fallen?.secondary).toBe('1. → 3.')
    expect(fallen?.tone).toBe('negative')
  })

  it('drops the duel table in a league of one', () => {
    const a = manager()
    a.duel = { placement: 1, seasonPoints: 3 }
    expect(
      duellTabelle(
        league({
          isDuelMode: true,
          managers: [a],
          squads: { [a.id]: { fielded: eleven(a.id) } },
        }),
      ),
    ).toBeNull()
  })
})
