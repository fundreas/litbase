import { describe, expect, it } from 'vitest'

import { GROUP_LIMIT, STORY_LENGTH } from '@/lib/story/order'
import { dasWiegen, favoritensturz, topduell } from '@/lib/vorgluehen/duelPages'
import {
  kaderumbau,
  neuInDerElf,
  serienAufDemSpiel,
} from '@/lib/vorgluehen/funPages'
import {
  arrival,
  eleven,
  fixture,
  forecast,
  league,
  manager,
  player,
} from '@/lib/vorgluehen/fixture'
import { orakel, orakelDuelle, prognose } from '@/lib/vorgluehen/fixedPages'
import {
  availabilityOf,
  bestEleven,
  expectedOf,
  expectedTotal,
} from '@/lib/vorgluehen/helpers'
import {
  angstgegner,
  bankDilemma,
  debuetanten,
  deinSpielplan,
  deinTipp,
  eigenbeschuss,
  formbarometer,
  fruehstarter,
  inReichweite,
  lazarett,
  ligaSetztAuf,
  lueckenImKader,
  mauerbluemchen,
  protzUndUnderdog,
  spielDerLiga,
  tabellenrechner,
  vereinsbrilleVorab,
  wackelkandidaten,
} from '@/lib/vorgluehen/pages'
import { MINIMUM_PAGES, buildPreview, isReady } from '@/lib/vorgluehen/preview'
import type { DuoPage, RankPage, StatPage } from '@/lib/vorgluehen/types'

/**
 * Unit tests for the one half of
 * [Vorglühen](../../../docs/pages/vorgluehen.md) that has no React and no
 * network in it: the builders, and the running order they compete for.
 *
 * What is worth pinning down here is **the drop rules**, exactly as in
 * [the report's tests](../dritteHalbzeit/report.test.ts). A builder that
 * returns a page when it should have returned `null` does not fail loudly — it
 * shows the reader an empty ranking or a warning about nobody — so nearly
 * every test below is a page *not* being built.
 */

/** A viewer with a full, unremarkable eleven. Most tests start here. */
function quietLeague(overrides: Parameters<typeof league>[0] = {}) {
  const me = manager({ isViewer: true, seasonPlacement: 1, seasonPoints: 1000 })
  const other = manager({ seasonPlacement: 2, seasonPoints: 900 })
  return {
    me,
    other,
    input: league({
      viewerId: me.id,
      managers: [me, other],
      squads: {
        [me.id]: eleven(me.id, 100),
        [other.id]: eleven(other.id, 90),
      },
      ...overrides,
    }),
  }
}

describe('buildPreview', () => {
  it('opens on the forecast and closes on the oracle', () => {
    const { input } = quietLeague()
    const preview = buildPreview(input)

    expect(preview.pages[0]?.id).toBe('prognose')
    expect(preview.pages.at(-1)?.id).toBe('orakel')
  })

  it('never plays more than the story is long', () => {
    const managers = Array.from({ length: 6 }, (_unused, index) =>
      manager({
        isViewer: index === 0,
        seasonPlacement: index + 1,
        seasonPoints: 2000 - index * 30,
        teamValue: 60_000_000 - index * 4_000_000,
        fieldedCount: index === 5 ? 9 : 11,
        season: [
          { day: 9, points: 400 - index * 10 },
          { day: 10, points: 380 - index * 10 },
          { day: 11, points: 420 - index * 10 },
        ],
      }),
    )
    const squads = Object.fromEntries(
      managers.map((entry, index) => [
        entry.id,
        eleven(entry.id, 120 - index * 7),
      ]),
    )
    const preview = buildPreview(
      league({
        viewerId: managers[0]?.id,
        managers,
        squads,
        fixtures: [fixture(), fixture({ kickoff: '2026-12-06T16:30:00Z' })],
      }),
    )

    expect(preview.pages.length).toBeLessThanOrEqual(STORY_LENGTH)
  })

  it('takes at most two pages from any one group', () => {
    const { input } = quietLeague()
    const preview = buildPreview(input)

    const counts = new Map<string, number>()
    for (const page of preview.pages) {
      if (page.group === 'opening' || page.group === 'finale') continue
      counts.set(page.group, (counts.get(page.group) ?? 0) + 1)
    }
    for (const [group, count] of counts) {
      expect(count, `group ${group}`).toBeLessThanOrEqual(GROUP_LIMIT)
    }
  })

  it('calls a story of three pages not ready', () => {
    const me = manager({ isViewer: true })
    const thin = league({
      viewerId: me.id,
      managers: [me],
      squads: { [me.id]: eleven(me.id) },
    })

    const preview = buildPreview(thin)
    expect(preview.pages.length).toBeLessThan(MINIMUM_PAGES)
    expect(isReady(preview)).toBe(false)
  })
})

/* -------------------------------------------------------------------------- */
/* The two fixed pages                                                        */
/* -------------------------------------------------------------------------- */

describe('Die Prognose', () => {
  it('is nothing at all for a reader who is not in the league', () => {
    const other = manager()
    expect(
      prognose(
        league({ managers: [other], squads: { [other.id]: eleven(other.id) } }),
      ),
    ).toBeNull()
  })

  it('falls back to a plain matchday page when nothing is forecast', () => {
    const me = manager({ isViewer: true, fieldedCount: 11 })
    const page = prognose(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: eleven(me.id).map((one) => ({
            ...one,
            forecast: undefined,
          })),
        },
        fixtures: [fixture()],
      }),
    )

    expect(page?.title).toBe('Dein Spieltag')
    expect((page as StatPage).figure.value).toBe(11)
  })

  it('leads with the duel where the league plays them', () => {
    const me = manager({ isViewer: true })
    const foe = manager()
    const page = prognose(
      league({
        viewerId: me.id,
        isDuelMode: true,
        managers: [
          { ...me, duel: { opponentId: foe.id } },
          { ...foe, duel: { opponentId: me.id } },
        ],
        squads: {
          [me.id]: eleven(me.id, 100),
          [foe.id]: eleven(foe.id, 80),
        },
      }),
    )

    expect(page?.title).toBe('Dein Duell')
    expect((page as StatPage).lines[0]?.label).toContain('Dein Duell gegen')
  })
})

describe('Das Orakel', () => {
  it('drops out without a forecast', () => {
    const { me, other } = quietLeague()
    expect(
      orakel(
        league({
          viewerId: me.id,
          managers: [me, other],
          squads: {
            [me.id]: eleven(me.id).map((one) => ({
              ...one,
              forecast: undefined,
            })),
            [other.id]: eleven(other.id).map((one) => ({
              ...one,
              forecast: undefined,
            })),
          },
        }),
      ),
    ).toBeNull()
  })

  it('drops out in a league of one', () => {
    const me = manager({ isViewer: true })
    expect(
      orakel(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: eleven(me.id) },
        }),
      ),
    ).toBeNull()
  })

  it('becomes the predicted results in a duel league', () => {
    const me = manager({ isViewer: true })
    const foe = manager()
    const page = orakelDuelle(
      league({
        viewerId: me.id,
        isDuelMode: true,
        managers: [
          { ...me, duel: { opponentId: foe.id } },
          { ...foe, duel: { opponentId: me.id } },
        ],
        squads: { [me.id]: eleven(me.id, 100), [foe.id]: eleven(foe.id, 80) },
      }),
    )

    expect(page?.id).toBe('orakel-duelle')
    expect((page as RankPage).rows).toHaveLength(1)
  })

  it('has no duel oracle when nobody names an opponent', () => {
    const me = manager({ isViewer: true })
    const foe = manager()
    expect(
      orakelDuelle(
        league({
          viewerId: me.id,
          isDuelMode: true,
          managers: [me, foe],
          squads: { [me.id]: eleven(me.id), [foe.id]: eleven(foe.id) },
        }),
      ),
    ).toBeNull()
  })
})

/* -------------------------------------------------------------------------- */
/* The reader's own eleven                                                    */
/* -------------------------------------------------------------------------- */

describe('Lücken im Kader', () => {
  it('drops out when the lineup is full', () => {
    const { input } = quietLeague()
    expect(lueckenImKader(input)).toBeNull()
  })

  it('counts 100 points for every empty slot', () => {
    const me = manager({ isViewer: true, fieldedCount: 9 })
    const page = lueckenImKader(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: eleven(me.id).slice(0, 9) },
      }),
    )

    expect((page as StatPage).figure.value).toBe(-200)
  })

  it('drops out once the matchday has kicked off', () => {
    const me = manager({ isViewer: true, fieldedCount: 9 })
    expect(
      lueckenImKader(
        league({
          viewerId: me.id,
          isLive: true,
          managers: [me],
          squads: { [me.id]: eleven(me.id).slice(0, 9) },
        }),
      ),
    ).toBeNull()
  })
})

describe('Bank-Dilemma', () => {
  it('drops out when the saved eleven already is the best one', () => {
    const me = manager({ isViewer: true })
    const squad = [
      ...eleven(me.id, 100),
      player({
        managerId: me.id,
        position: 'mid',
        isFielded: false,
        forecast: forecast({ expected: 10 }),
      }),
    ]
    expect(
      bankDilemma(
        league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
      ),
    ).toBeNull()
  })

  it('names the swap when the bench is better', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 50)
    const weak = squad.find((one) => one.position === 'mid')
    const strong = player({
      managerId: me.id,
      position: 'mid',
      isFielded: false,
      name: 'Bankspieler',
      forecast: forecast({ expected: 200 }),
    })
    const page = bankDilemma(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: [...squad, strong] },
      }),
    )

    expect(page?.id).toBe('bank-dilemma')
    expect((page as StatPage).figure.value).toBe(150)
    expect((page as StatPage).lines[0]?.label).toBe('Rein: Bankspieler')
    expect(weak).toBeDefined()
  })
})

describe('Wackelkandidaten', () => {
  it('drops out when every starter is fit and likely', () => {
    const { input } = quietLeague()
    expect(wackelkandidaten(input)).toBeNull()
  })

  it('counts a fit player the model does not expect to start', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        forecast: forecast({ expected: 10, startChance: 0.1 }),
      }
    }
    const page = wackelkandidaten(
      league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
    )

    expect((page as RankPage).rows).toHaveLength(1)
  })

  it('counts an injured starter even on a high start chance', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        forecast: forecast({ startChance: 0.95, status: 'injured' }),
      }
    }

    expect(
      (
        wackelkandidaten(
          league({
            viewerId: me.id,
            managers: [me],
            squads: { [me.id]: squad },
          }),
        ) as RankPage
      ).rows,
    ).toHaveLength(1)
  })
})

describe('Dein Tipp gegen das Modell', () => {
  it('drops out below two guesses', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) squad[0] = { ...first, ownGuess: 300 }

    expect(
      deinTipp(
        league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
      ),
    ).toBeNull()
  })

  it('names the biggest optimism and the biggest pessimism', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const [first, second] = squad
    if (first !== undefined) squad[0] = { ...first, ownGuess: 300 }
    if (second !== undefined) squad[1] = { ...second, ownGuess: 20 }

    const page = deinTipp(
      league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
    )
    expect(page?.shape).toBe('duo')
    expect(page?.id).toBe('dein-tipp')
  })
})

describe('Dein Spielplan', () => {
  it('drops out when the whole eleven plays in one slot', () => {
    const { input } = quietLeague()
    expect(deinSpielplan(input)).toBeNull()
  })

  it('groups the eleven by kick-off', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        forecast: forecast({ kickoff: '2026-12-04T19:30:00Z' }),
      }
    }
    const page = deinSpielplan(
      league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
    )

    expect((page as RankPage).rows).toHaveLength(2)
  })
})

describe('Eigenbeschuss-Gefahr', () => {
  it('drops out when no fixture has both ends of the reader in it', () => {
    const { input } = quietLeague({ fixtures: [fixture()] })
    expect(eigenbeschuss(input)).toBeNull()
  })

  it('finds the attacker facing the reader’s own defence', () => {
    const me = manager({ isViewer: true })
    const squad = [
      ...eleven(me.id, 100, { teamId: 't1' }).slice(0, 10),
      player({
        managerId: me.id,
        position: 'fwd',
        teamId: 't2',
        name: 'Stürmer',
        forecast: forecast({ expected: 150 }),
      }),
    ]
    const page = eigenbeschuss(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: squad },
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
      }),
    )

    expect(page?.id).toBe('eigenbeschuss')
  })
})

describe('In Reichweite', () => {
  it('drops out before matchday 2', () => {
    const { me, other } = quietLeague()
    const third = manager({ seasonPlacement: 3, seasonPoints: 800 })
    expect(
      inReichweite(
        league({
          day: 1,
          viewerId: me.id,
          managers: [me, other, third],
          squads: {
            [me.id]: eleven(me.id),
            [other.id]: eleven(other.id),
            [third.id]: eleven(third.id),
          },
        }),
      ),
    ).toBeNull()
  })

  it('drops out in a league of two', () => {
    const { input } = quietLeague()
    expect(inReichweite(input)).toBeNull()
  })
})

describe('Angstgegner', () => {
  it('drops out below three meetings', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const one = squad[0]
    expect(one).toBeDefined()
    expect(
      angstgegner(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: squad },
          opponentRecords: [
            {
              playerId: one?.id ?? '',
              opponentTeamId: 't2',
              meetings: 2,
              average: 220,
              overall: 80,
              best: 300,
              worst: 140,
            },
          ],
        }),
      ),
    ).toBeNull()
  })

  it('drops out when the record is not striking', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    expect(
      angstgegner(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: squad },
          opponentRecords: [
            {
              playerId: squad[0]?.id ?? '',
              opponentTeamId: 't2',
              meetings: 6,
              average: 90,
              overall: 80,
              best: 150,
              worst: 10,
            },
          ],
        }),
      ),
    ).toBeNull()
  })

  it('names a bogey side on three striking meetings', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const page = angstgegner(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: squad },
        opponentRecords: [
          {
            playerId: squad[0]?.id ?? '',
            opponentTeamId: 't2',
            meetings: 4,
            average: 10,
            overall: 90,
            best: 40,
            worst: -20,
          },
        ],
      }),
    )

    expect(page?.title).toBe('Sein Angstgegner')
  })
})

/* -------------------------------------------------------------------------- */
/* The league                                                                 */
/* -------------------------------------------------------------------------- */

describe('Lazarett', () => {
  it('drops out when nobody has two doubtful players', () => {
    const { input } = quietLeague()
    expect(lazarett(input)).toBeNull()
  })

  it('names the manager with the most', () => {
    const me = manager({ isViewer: true })
    const other = manager()
    const sick = eleven(other.id, 100).map((one, index) =>
      index < 3
        ? { ...one, forecast: forecast({ status: 'injured' as const }) }
        : one,
    )
    const page = lazarett(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: eleven(me.id), [other.id]: sick },
      }),
    )

    expect((page as RankPage).rows[0]?.value).toBe('3 in der Elf')
  })

  it('does not count doubtful players on the bench', () => {
    const me = manager({ isViewer: true })
    const other = manager()
    const sickBench = Array.from({ length: 4 }, () =>
      player({
        managerId: other.id,
        isFielded: false,
        forecast: forecast({ status: 'injured' }),
      }),
    )
    expect(
      lazarett(
        league({
          viewerId: me.id,
          managers: [me, other],
          squads: {
            [me.id]: eleven(me.id),
            [other.id]: [...eleven(other.id), ...sickBench],
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('Spiel der Liga', () => {
  it('drops out when no fixture holds players of three managers', () => {
    const { input } = quietLeague({
      fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
    })
    expect(spielDerLiga(input)).toBeNull()
  })

  it('picks the fixture with the most value in it', () => {
    const managers = [manager({ isViewer: true }), manager(), manager()]
    const squads = Object.fromEntries(
      managers.map((entry, index) => [
        entry.id,
        eleven(entry.id, 100, { teamId: index === 2 ? 't2' : 't1' }),
      ]),
    )
    const page = spielDerLiga(
      league({
        viewerId: managers[0]?.id,
        managers,
        squads,
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
      }),
    )

    expect(page?.id).toBe('spiel-der-liga')
  })
})

describe('Vereinsbrille vorab', () => {
  it('drops out below three players from one club', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100).map((one, index) => ({
      ...one,
      teamId: index < 2 ? 't1' : `t${String(index)}`,
    }))
    expect(
      vereinsbrilleVorab(
        league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
      ),
    ).toBeNull()
  })

  it('names the block and the club it has to beat', () => {
    const me = manager({ isViewer: true })
    const page = vereinsbrilleVorab(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: eleven(me.id, 100, { teamId: 't1' }) },
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
      }),
    )

    expect(page?.id).toBe('vereinsbrille-vorab')
    expect(page?.note).toContain('SV Zwei')
  })
})

describe('Formbarometer', () => {
  it('drops out before matchday 4', () => {
    const me = manager({
      isViewer: true,
      season: [
        { day: 1, points: 300 },
        { day: 2, points: 200 },
      ],
    })
    const other = manager({
      season: [
        { day: 1, points: 100 },
        { day: 2, points: 150 },
      ],
    })
    expect(
      formbarometer(
        league({
          day: 3,
          viewerId: me.id,
          managers: [me, other],
          squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        }),
      ),
    ).toBeNull()
  })

  it('drops out when only one manager has three matchdays', () => {
    const me = manager({
      isViewer: true,
      season: [
        { day: 9, points: 300 },
        { day: 10, points: 200 },
        { day: 11, points: 400 },
      ],
    })
    const other = manager({ season: [{ day: 11, points: 150 }] })
    expect(
      formbarometer(
        league({
          viewerId: me.id,
          managers: [me, other],
          squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        }),
      ),
    ).toBeNull()
  })
})

describe('Debütanten', () => {
  it('drops out when nobody signed anybody', () => {
    const { input } = quietLeague()
    expect(debuetanten(input)).toBeNull()
  })

  it('drops out when the signing is no longer in a squad', () => {
    const { me, other, input } = quietLeague()
    expect(me.id).not.toBe(other.id)
    expect(
      debuetanten({
        ...input,
        arrivals: [
          {
            playerId: 'nobody',
            playerName: 'Niemand',
            managerId: me.id,
            price: 1_000_000,
            at: '2026-12-01T10:00:00Z',
          },
        ],
      }),
    ).toBeNull()
  })
})

describe('Frühstarter', () => {
  it('drops out once the matchday is live', () => {
    const { input } = quietLeague({
      isLive: true,
      fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
    })
    expect(fruehstarter(input)).toBeNull()
  })

  it('counts the eleven in the first kick-off', () => {
    const { input } = quietLeague({
      fixtures: [
        fixture({
          homeTeamId: 't1',
          awayTeamId: 't2',
          kickoff: '2026-12-04T19:30:00Z',
        }),
        fixture({
          homeTeamId: 't3',
          awayTeamId: 't4',
          kickoff: '2026-12-06T16:30:00Z',
        }),
      ],
    })
    const page = fruehstarter(input)

    expect((page as RankPage).figure?.value).toBe(11)
  })
})

describe('Die Liga setzt auf …', () => {
  it('drops out below three clubs represented', () => {
    const { me, other } = quietLeague()
    expect(
      ligaSetztAuf(
        league({
          viewerId: me.id,
          managers: [me, other],
          squads: {
            [me.id]: eleven(me.id, 100, { teamId: 't1' }),
            [other.id]: eleven(other.id, 90, { teamId: 't2' }),
          },
        }),
      ),
    ).toBeNull()
  })
})

describe('Mauerblümchen', () => {
  it('drops out without a forecast file', () => {
    const { input } = quietLeague()
    expect(mauerbluemchen(input)).toBeNull()
  })

  it('says so when one of them is on the market', () => {
    const { me, other } = quietLeague()
    const page = mauerbluemchen(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        freeAgents: [
          {
            id: 'free1',
            name: 'Niemandes',
            teamId: 't1',
            position: 'fwd',
            marketValue: 9_000_000,
            forecast: forecast({ expected: 220 }),
          },
        ],
        onMarket: ['free1'],
      }),
    )

    expect(page?.note).toContain('Transfermarkt')
  })
})

describe('Protz und Underdog', () => {
  it('drops out in a league of two', () => {
    const { input } = quietLeague()
    expect(protzUndUnderdog(input)).toBeNull()
  })
})

describe('Tabellenrechner', () => {
  it('drops out when no two neighbours are within reach', () => {
    const me = manager({
      isViewer: true,
      seasonPlacement: 1,
      seasonPoints: 5000,
    })
    const other = manager({ seasonPlacement: 2, seasonPoints: 100 })
    expect(
      tabellenrechner(
        league({
          viewerId: me.id,
          managers: [me, other],
          squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        }),
      ),
    ).toBeNull()
  })

  it('names a place that can change hands', () => {
    const me = manager({
      isViewer: true,
      seasonPlacement: 1,
      seasonPoints: 1000,
    })
    const other = manager({ seasonPlacement: 2, seasonPoints: 990 })
    const page = tabellenrechner(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: {
          [me.id]: eleven(me.id, 100),
          [other.id]: eleven(other.id, 100),
        },
      }),
    )

    expect((page as RankPage).rows).toHaveLength(1)
  })
})

/* -------------------------------------------------------------------------- */
/* Duel leagues                                                               */
/* -------------------------------------------------------------------------- */

describe('duel pages', () => {
  function duelLeague(overrides: Parameters<typeof league>[0] = {}) {
    const me = manager({ isViewer: true, seasonPlacement: 1 })
    const foe = manager({ seasonPlacement: 2 })
    return {
      me,
      foe,
      input: league({
        viewerId: me.id,
        isDuelMode: true,
        managers: [
          { ...me, duel: { opponentId: foe.id, placement: 1 } },
          { ...foe, duel: { opponentId: me.id, placement: 2 } },
        ],
        squads: { [me.id]: eleven(me.id, 100), [foe.id]: eleven(foe.id, 120) },
        ...overrides,
      }),
    }
  }

  it('weighs the reader against their opponent', () => {
    expect(dasWiegen(duelLeague().input)?.id).toBe('das-wiegen')
  })

  it('has no weigh-in when nobody names an opponent', () => {
    const me = manager({ isViewer: true })
    const foe = manager()
    expect(
      dasWiegen(
        league({
          viewerId: me.id,
          isDuelMode: true,
          managers: [me, foe],
          squads: { [me.id]: eleven(me.id), [foe.id]: eleven(foe.id) },
        }),
      ),
    ).toBeNull()
  })

  it('has no top duel when there is only one pairing', () => {
    expect(topduell(duelLeague().input)).toBeNull()
  })

  it('calls an upset when the table favourite is the forecast underdog', () => {
    const page = favoritensturz(duelLeague().input)
    expect(page?.id).toBe('favoritensturz')
  })

  it('has no streaks before anybody is on a run of three', () => {
    expect(serienAufDemSpiel(duelLeague().input)).toBeNull()
  })

  it('names a run of three', () => {
    const { input } = duelLeague()
    const withSeasons = {
      ...input,
      managers: input.managers.map((entry, index) => ({
        ...entry,
        season: [9, 10, 11].map((day) => ({
          day,
          points: index === 0 ? 400 : 200,
        })),
      })),
    }

    const page = serienAufDemSpiel(withSeasons)
    expect((page as RankPage).rows[0]?.value).toBe('3 Duellsiege in Folge')
  })
})

/* -------------------------------------------------------------------------- */
/* The two rules that run through everything                                  */
/* -------------------------------------------------------------------------- */

describe('expected points', () => {
  it('lets the reader’s own guess beat the model', () => {
    const one = player({ ownGuess: 250, forecast: forecast({ expected: 100 }) })
    expect(expectedOf(one)).toBe(250)
  })

  it('never discounts xP a second time', () => {
    const one = player({
      forecast: forecast({ expected: 120, playChance: 0.5 }),
    })
    expect(expectedOf(one)).toBe(120)
  })

  it('counts the empty-slot penalty into an eleven’s forecast', () => {
    const squad = eleven('m1', 100).slice(0, 9)
    expect(expectedTotal(squad).total).toBe(900 - 200)
  })

  it('refuses a best eleven for a squad that cannot fill a formation', () => {
    expect(bestEleven([player({ position: 'fwd' })])).toBeUndefined()
  })
})

/* -------------------------------------------------------------------------- */
/* Phase 1 — numbers that meant something other than their caption            */
/* -------------------------------------------------------------------------- */

describe('the transfer window', () => {
  it('drops every transfer page on matchday 1', () => {
    const { me, other } = quietLeague()
    const squad = eleven(me.id)
    const signing = squad[0]?.id ?? ''
    const input = league({
      day: 1,
      viewerId: me.id,
      managers: [me, other],
      squads: { [me.id]: squad, [other.id]: eleven(other.id) },
      transferWindowFrom: null,
      arrivals: [arrival({ playerId: signing, managerId: me.id })],
    })
    expect(debuetanten(input)).toBeNull()
    expect(kaderumbau(input)).toBeNull()
    expect(neuInDerElf(input)).toBeNull()
  })
})

describe('Debütanten — the figure and the rows agree', () => {
  it('adds up only the signings still held by their buyer', () => {
    const { me, other } = quietLeague()
    const squad = eleven(me.id)
    const kept = squad[0]?.id ?? ''
    const page = debuetanten(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: squad, [other.id]: eleven(other.id) },
        arrivals: [
          arrival({ playerId: kept, managerId: me.id, price: 3_000_000 }),
          // Bought and sold on inside the window: a deal, not a newcomer.
          arrival({ playerId: 'flipped', managerId: me.id, price: 9_000_000 }),
        ],
      }),
    ) as RankPage

    expect(page.rows).toHaveLength(1)
    expect(page.figure?.value).toBe(3_000_000)
    expect(page.figure?.caption).toBe('für 1 Neuen')
  })

  it('says how many the figure covers when the list is cut', () => {
    const { me, other } = quietLeague()
    const squad = eleven(me.id)
    const page = debuetanten(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: squad, [other.id]: eleven(other.id) },
        arrivals: squad.map((one) =>
          arrival({ playerId: one.id, managerId: me.id, price: 1_000_000 }),
        ),
      }),
    ) as RankPage

    expect(page.rows).toHaveLength(8)
    expect(page.figure?.value).toBe(11_000_000)
    expect(page.figure?.caption).toContain('11 Neue')
  })
})

describe('Eigenbeschuss — only a real clash', () => {
  function clash(attacker: { position: 'mid' | 'fwd'; expected: number }) {
    const me = manager({ isViewer: true })
    const squad = [
      ...eleven(me.id, 50, { teamId: 't1' }).slice(0, 10),
      player({
        managerId: me.id,
        position: attacker.position,
        teamId: 't2',
        name: 'Angreifer',
        forecast: forecast({ expected: attacker.expected }),
      }),
    ]
    return eigenbeschuss(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: squad },
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
      }),
    )
  }

  it('ignores an ordinary midfielder', () => {
    expect(clash({ position: 'mid', expected: 60 })).toBeNull()
  })

  it('counts a midfielder the model expects a hundred from', () => {
    expect(clash({ position: 'mid', expected: 120 })?.id).toBe('eigenbeschuss')
  })

  it('ignores a forward and a defender of the same club', () => {
    const me = manager({ isViewer: true })
    expect(
      eigenbeschuss(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: eleven(me.id, 100, { teamId: 't1' }) },
          fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
        }),
      ),
    ).toBeNull()
  })

  it('leads with the clash with the most at stake, and scales with it', () => {
    const me = manager({ isViewer: true })
    const squad = [
      player({
        managerId: me.id,
        position: 'gk',
        teamId: 't1',
        name: 'Torwart',
        forecast: forecast({ expected: 120 }),
      }),
      player({
        managerId: me.id,
        position: 'def',
        teamId: 't1',
        name: 'Verteidiger',
        forecast: forecast({ expected: 30 }),
      }),
      player({
        managerId: me.id,
        position: 'fwd',
        teamId: 't2',
        name: 'Stürmer',
        forecast: forecast({ expected: 150 }),
      }),
    ]
    const page = eigenbeschuss(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: squad },
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't2' })],
      }),
    ) as DuoPage

    expect(page.right.face.name).toBe('Torwart')
    expect(page.lines[1]?.label).toBe('Auch: Stürmer gegen Verteidiger')
    expect(page.priority).toBeGreaterThan(70)
    expect(clash({ position: 'fwd', expected: 60 })?.priority).toBeLessThan(
      page.priority,
    )
  })
})

describe('Protz und Underdog — the eleven on both sides', () => {
  it('leaves out the bench’s value and the empty-slot penalty', () => {
    const managers = [manager({ isViewer: true }), manager(), manager()]
    const [me, rich, short] = managers
    if (me === undefined || rich === undefined || short === undefined) return
    const bench = (managerId: string) =>
      player({
        managerId,
        isFielded: false,
        marketValue: 200_000_000,
        forecast: forecast({ expected: 0 }),
      })
    const page = protzUndUnderdog(
      league({
        viewerId: me.id,
        managers,
        squads: {
          [me.id]: eleven(me.id, 100),
          [rich.id]: [...eleven(rich.id, 100), bench(rich.id)],
          [short.id]: eleven(short.id, 100).slice(0, 9),
        },
      }),
    ) as RankPage

    // 11 × 100 Pkt for 11 × 5 Mio. is 20 Pkt/Mio. for everybody who fielded
    // a full eleven, whatever sits on their bench — and nine for 45 Mio. is
    // the same rate, because nobody on the pitch is worse for the gap.
    for (const row of page.rows) expect(row.value).toBe('20,0 Pkt/Mio.')
  })
})

describe('the band', () => {
  it('combines the players as independent spreads', () => {
    const squad = Array.from({ length: 4 }, () =>
      player({ forecast: forecast({ expected: 100, low: 70, high: 140 }) }),
    )
    const total = expectedTotal(squad)
    // Four spreads of 30 below and 40 above: √(4·30²) = 60, √(4·40²) = 80 —
    // not 120 and 160, which is what summing the quantiles gave.
    expect(total.low).toBe(400 - 60 - total.penalty)
    expect(total.high).toBe(400 + 80 - total.penalty)
  })

  it('keeps the model’s spread round the reader’s own guess', () => {
    const one = player({
      ownGuess: 200,
      forecast: forecast({ expected: 100, low: 70, high: 140 }),
    })
    const total = expectedTotal([one])
    expect(total.low + total.penalty).toBe(170)
    expect(total.high + total.penalty).toBe(240)
  })
})

describe('Kickbase’s own status', () => {
  it('flags an injured starter the model has no row for', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = { ...first, forecast: undefined, status: 1 }
    }
    expect(squad[0] && availabilityOf(squad[0])).toBe('injured')
    const page = wackelkandidaten(
      league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
    ) as RankPage
    expect(page.rows).toHaveLength(1)
  })

  it('leaves the undecoded st: 128 unknown', () => {
    expect(
      availabilityOf({ ...player({ status: 128 }), forecast: undefined }),
    ).toBe('unknown')
  })

  it('prefers the model where it has a row', () => {
    expect(
      availabilityOf(
        player({ status: 1, forecast: forecast({ status: 'fit' }) }),
      ),
    ).toBe('fit')
  })
})

describe('Das Wiegen — form', () => {
  it('leaves the running matchday out of the form', () => {
    const me = manager({
      isViewer: true,
      season: [
        { day: 10, points: 100 },
        { day: 11, points: 100 },
        { day: 12, points: 900 },
      ],
    })
    const foe = manager({
      season: [
        { day: 10, points: 100 },
        { day: 11, points: 100 },
      ],
    })
    const page = dasWiegen(
      league({
        viewerId: me.id,
        isDuelMode: true,
        isLive: true,
        managers: [
          { ...me, duel: { opponentId: foe.id } },
          { ...foe, duel: { opponentId: me.id } },
        ],
        squads: { [me.id]: eleven(me.id), [foe.id]: eleven(foe.id) },
      }),
    ) as DuoPage
    const form = page.lines.find((line) => line.label.startsWith('Form'))
    expect(form?.value).toBe('100 Pkt · 100 Pkt')
  })
})

describe('Das Orakel — no promise it cannot keep', () => {
  it('does not promise the report will mark it', () => {
    const { input } = quietLeague()
    expect(orakel(input)?.note).not.toContain('Dritte Halbzeit')
  })
})
