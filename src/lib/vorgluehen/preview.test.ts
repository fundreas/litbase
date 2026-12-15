import { describe, expect, it } from 'vitest'

import { GROUP_LIMIT, STORY_LENGTH } from '@/lib/story/order'
import { dasWiegen, favoritensturz, topduell } from '@/lib/vorgluehen/duelPages'
import {
  geisterelf,
  kaderumbau,
  kanonenfutter,
  klumpenrisiko,
  neuInDerElf,
  serienAufDemSpiel,
  teuersteBank,
} from '@/lib/vorgluehen/funPages'
import {
  kriegskasse,
  linienVorschau,
  rekordjagd,
} from '@/lib/vorgluehen/insightPages'
import {
  arrival,
  departure,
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
  worryLabel,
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
import { DUEL_PREVIEW_BUILDERS } from '@/lib/vorgluehen/duelPages'
import { FUN_PREVIEW_BUILDERS } from '@/lib/vorgluehen/funPages'
import { INSIGHT_PREVIEW_BUILDERS } from '@/lib/vorgluehen/insightPages'
import { PREVIEW_PAGE_BUILDERS } from '@/lib/vorgluehen/pages'
import {
  MINIMUM_PAGES,
  buildPreview,
  catalogueFor,
  isReady,
  spreadTones,
} from '@/lib/vorgluehen/preview'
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

  it('calls it a swap when the formation can stay', () => {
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
    expect((page as StatPage).lines[0]?.label).toBe('Rein: Bankspieler · MF')
    expect(page?.title).toBe('Auf der Bank liegt mehr')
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

  it('names a run of three, off the real pairings', () => {
    const { input, me, foe } = duelLeague()
    const history = [9, 10, 11].map((day) => ({
      day,
      byManagerId: new Map([
        [me.id, { points: 400, opponentId: foe.id }],
        [foe.id, { points: 200, opponentId: me.id }],
      ]),
    }))

    const page = serienAufDemSpiel({ ...input, duelHistory: history })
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

/* -------------------------------------------------------------------------- */
/* Phase 2 — the pub half                                                     */
/* -------------------------------------------------------------------------- */

describe('Geisterelf', () => {
  it('drops out when every eleven is full and fit', () => {
    expect(geisterelf(quietLeague().input)).toBeNull()
  })

  it('names the man who will not play, and the manager with no eleven', () => {
    const me = manager({ isViewer: true })
    const sloppy = manager({ name: 'Schlampig' })
    const absent = manager({ name: 'Abwesend', fieldedCount: 0 })
    const squad = eleven(sloppy.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        name: 'Gesperrt',
        forecast: forecast({ status: 'suspended', expected: 0 }),
      }
    }
    const page = geisterelf(
      league({
        viewerId: me.id,
        managers: [me, sloppy, absent],
        squads: {
          [me.id]: eleven(me.id),
          [sloppy.id]: squad,
          [absent.id]: eleven(absent.id).map((one) => ({
            ...one,
            isFielded: false,
          })),
        },
      }),
    ) as RankPage

    expect(page.rows[0]?.value).toBe('keine Elf')
    expect(page.rows[1]?.secondary).toBe('Gesperrt (gesperrt)')
    expect(page.figure?.value).toBe(12)
  })
})

describe('Kanonenfutter und Schützenfest', () => {
  function table(withPlaces: boolean) {
    const me = manager({ isViewer: true, name: 'Ich' })
    const other = manager({ name: 'Du' })
    const third = manager({ name: 'Er' })
    const at = (managerId: string, teamId: string) =>
      eleven(managerId, 100, { teamId })
    return league({
      viewerId: me.id,
      managers: [me, other, third],
      teams: [
        { id: 't1', name: 'Spitze', ...(withPlaces ? { tablePlace: 1 } : {}) },
        { id: 't2', name: 'Gegner', ...(withPlaces ? { tablePlace: 9 } : {}) },
        { id: 't3', name: 'Keller', ...(withPlaces ? { tablePlace: 18 } : {}) },
        { id: 't4', name: 'Gast', ...(withPlaces ? { tablePlace: 5 } : {}) },
      ],
      squads: {
        [me.id]: at(me.id, 't2'),
        [other.id]: at(other.id, 't4'),
        [third.id]: at(third.id, 't1'),
      },
      fixtures: [
        fixture({ homeTeamId: 't1', awayTeamId: 't2' }),
        fixture({ homeTeamId: 't3', awayTeamId: 't4' }),
      ],
    })
  }

  it('drops out when the table is not known', () => {
    expect(kanonenfutter(table(false))).toBeNull()
  })

  it('sends the right managers to the leader and to the bottom', () => {
    const page = kanonenfutter(table(true)) as DuoPage
    expect(page.right.face.name).toBe('Ich')
    expect(page.right.label).toBe('gegen Spitze')
    expect(page.left.face.name).toBe('Du')
    expect(page.left.figure.value).toBe(11)
  })
})

describe('Klumpenrisiko', () => {
  it('names the player carrying the biggest share', () => {
    const { me, other } = quietLeague()
    const squad = eleven(other.id, 50)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        name: 'Last',
        forecast: forecast({ expected: 500 }),
      }
    }
    const page = klumpenrisiko(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: eleven(me.id, 100), [other.id]: squad },
      }),
    ) as RankPage

    // 500 of 500 + 10 × 50.
    expect(page.rows[0]?.value).toBe('50 %')
    expect(page.rows[0]?.face.sub).toContain('Last')
  })

  it('drops out with one eleven', () => {
    const me = manager({ isViewer: true })
    expect(
      klumpenrisiko(
        league({
          viewerId: me.id,
          managers: [me],
          squads: { [me.id]: eleven(me.id) },
        }),
      ),
    ).toBeNull()
  })
})

describe('Teuerste Bank', () => {
  it('drops out when nobody has a bench', () => {
    expect(teuersteBank(quietLeague().input)).toBeNull()
  })

  it('ranks by the forecast left out and names the best of it', () => {
    const { me, other } = quietLeague()
    const bench = (managerId: string, expected: number, name: string) =>
      player({
        managerId,
        isFielded: false,
        name,
        forecast: forecast({ expected }),
      })
    const page = teuersteBank(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: {
          [me.id]: [...eleven(me.id), bench(me.id, 20, 'Klein')],
          [other.id]: [...eleven(other.id), bench(other.id, 140, 'Groß')],
        },
      }),
    ) as RankPage

    expect(page.rows[0]?.id).toBe(other.id)
    expect(page.rows[0]?.face.sub).toContain('Groß')
  })
})

describe('Linien-Vorschau', () => {
  it('calls out an eleven without a forward', () => {
    const { me, other } = quietLeague()
    const noStrikers = eleven(other.id, 90).map((one) =>
      one.position === 'fwd' ? { ...one, position: 'mid' as const } : one,
    )
    const page = linienVorschau(
      league({
        viewerId: me.id,
        managers: [me, { ...other, name: 'Ohnesturm' }],
        squads: { [me.id]: eleven(me.id, 100), [other.id]: noStrikers },
      }),
    ) as RankPage

    expect(page.rows.find((row) => row.id === other.id)?.value).toBe(
      'ohne Sturm',
    )
    expect(page.note).toContain('Ohnesturm')
  })
})

describe('Kriegskasse', () => {
  it('drops out without deals or without a window', () => {
    expect(kriegskasse(quietLeague().input)).toBeNull()
    const { me } = quietLeague()
    expect(
      kriegskasse(
        league({
          day: 1,
          transferWindowFrom: null,
          managers: [me],
          departures: [departure({ managerId: me.id })],
        }),
      ),
    ).toBeNull()
  })

  it('nets buys against sales, with the telling deal', () => {
    const { me, other } = quietLeague()
    const page = kriegskasse(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        arrivals: [
          arrival({
            playerId: 'x',
            playerName: 'Teuer',
            managerId: other.id,
            price: 12_000_000,
          }),
        ],
        departures: [
          departure({
            playerName: 'Gewinn',
            managerId: me.id,
            price: 8_000_000,
            boughtFor: 5_000_000,
          }),
        ],
      }),
    ) as RankPage

    expect(page.rows[0]?.id).toBe(me.id)
    expect(page.rows[0]?.face.sub).toContain('Gewinn')
    expect(page.rows[0]?.face.sub).toContain('+')
    expect(page.figure?.value).toBe(-4_000_000)
    expect(page.note).toContain('Teuer')
  })
})

describe('Das Orakel — titles', () => {
  function four() {
    const managers = [
      manager({ isViewer: true, name: 'Vorne' }),
      manager({ name: 'Mitte' }),
      manager({ name: 'Lücke', fieldedCount: 9 }),
      manager({ name: 'Fehlt', fieldedCount: 0 }),
    ]
    const [a, b, c, d] = managers
    if (!a || !b || !c || !d) throw new Error('fixture')
    return league({
      viewerId: a.id,
      managers,
      squads: {
        [a.id]: eleven(a.id, 120),
        [b.id]: eleven(b.id, 80),
        [c.id]: eleven(c.id, 100).slice(0, 9),
        [d.id]: eleven(d.id).map((one) => ({ ...one, isFielded: false })),
      },
    })
  }

  it('gives one title each, and keeps the manager with no eleven', () => {
    const page = orakel(four()) as RankPage
    const sub = (name: string) =>
      page.rows.find((row) => row.face.name === name)?.face.sub

    expect(sub('Vorne')).toBe('Favorit')
    expect(sub('Lücke')).toBe('Schlafmütze')
    expect(page.rows.at(-1)?.value).toBe('keine Elf')
    expect(page.note).toContain('keine Elf')
  })

  it('leaves nobody who named a team without a title', () => {
    const page = orakel(four()) as RankPage
    const titled = page.rows.filter((row) => row.value !== 'keine Elf')

    expect(titled.every((row) => row.face.sub !== undefined)).toBe(true)
    expect(titled.map((row) => row.face.sub)).toContain('Verfolger')
  })

  it('calls a toss-up when the top two overlap', () => {
    const { me, other } = quietLeague()
    const page = orakel(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: {
          [me.id]: eleven(me.id, 100),
          [other.id]: eleven(other.id, 99),
        },
      }),
    ) as RankPage
    expect(page.figure?.caption).toContain('Münzwurf')
  })

  it('names a winner when it is not close', () => {
    const page = orakel(four()) as RankPage
    expect(page.figure?.caption).toBe('Vorne wird Spieltagssieger')
  })
})

describe('Die Prognose — the reader’s own measure', () => {
  it('compares with the season average and names the best man', () => {
    const me = manager({
      isViewer: true,
      season: [
        { day: 10, points: 1000 },
        { day: 11, points: 1000 },
      ],
    })
    const squad = eleven(me.id, 100)
    const first = squad[0]
    if (first !== undefined) {
      squad[0] = {
        ...first,
        name: 'Star',
        forecast: forecast({ expected: 300 }),
      }
    }
    const page = prognose(
      league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
    ) as StatPage
    const labels = page.lines.map((line) => line.label)

    expect(labels).toContain('Dein Schnitt: 1.000 Pkt')
    expect(labels).toContain('Dein Bester: Star')
  })
})

describe('Die Liga setzt auf … — the clubs nobody fielded', () => {
  it('names them on the card', () => {
    const { me, other } = quietLeague()
    const spread = (managerId: string) =>
      eleven(managerId, 100).map((one, index) => ({
        ...one,
        teamId: ['t1', 't2', 't3'][index % 3] ?? 't1',
      }))
    const page = ligaSetztAuf(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: spread(me.id), [other.id]: spread(other.id) },
        teams: [
          { id: 't1', name: 'Eins' },
          { id: 't2', name: 'Zwei' },
          { id: 't3', name: 'Drei' },
          { id: 't4', name: 'Vergessen' },
        ],
        fixtures: [
          fixture({ homeTeamId: 't1', awayTeamId: 't2' }),
          fixture({ homeTeamId: 't3', awayTeamId: 't4' }),
        ],
      }),
    ) as StatPage

    expect(page.lines.at(-1)?.value).toBe('Vergessen')
    expect(page.lines[0]?.label).toContain('Am meisten')
  })
})

describe('Spiel der Liga — fielded players only', () => {
  it('does not count the bench', () => {
    const managers = [manager({ isViewer: true }), manager(), manager()]
    const squads = Object.fromEntries(
      managers.map((entry, index) => [
        entry.id,
        index === 2
          ? eleven(entry.id, 100, { teamId: 't3' }).map((one) => ({
              ...one,
              teamId: one.position === 'gk' ? 't3' : 't9',
              isFielded: one.position !== 'gk',
            }))
          : eleven(entry.id, 100, { teamId: 't1' }),
      ]),
    )
    // The third manager's only player in the fixture sits on the bench.
    const page = spielDerLiga(
      league({
        viewerId: managers[0]?.id,
        managers,
        squads,
        fixtures: [fixture({ homeTeamId: 't1', awayTeamId: 't3' })],
      }),
    )
    expect(page).toBeNull()
  })
})

describe('Frühstarter — names', () => {
  it('names the managers with nobody in the first game', () => {
    const { me, other } = quietLeague()
    const page = fruehstarter(
      league({
        viewerId: me.id,
        managers: [me, { ...other, name: 'Spät' }],
        squads: {
          [me.id]: eleven(me.id, 100, { teamId: 't1' }),
          [other.id]: eleven(other.id, 100, { teamId: 't3' }),
        },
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
      }),
    ) as RankPage
    expect(page.note).toContain('Spät')
    expect(page.rows[0]?.secondary).toContain('Spieler 100')
  })
})

describe('Kaderumbau — both directions', () => {
  it('counts a manager who only sold', () => {
    const { me, other } = quietLeague()
    const page = kaderumbau(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
        departures: [
          departure({ playerId: 'a', playerName: 'Weg', managerId: other.id }),
        ],
      }),
    ) as RankPage

    expect(page.rows[0]?.id).toBe(other.id)
    expect(page.rows[0]?.value).toBe('0 rein · 1 raus')
    expect(page.note).toContain('verkauft nur')
  })
})

describe('Angstgegner — the next ones', () => {
  it('lists the other striking records under the big one', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const record = (index: number, average: number) => ({
      playerId: squad[index]?.id ?? '',
      opponentTeamId: 't2',
      meetings: 4,
      average,
      overall: 90,
      best: 200,
      worst: 0,
    })
    const page = angstgegner(
      league({
        viewerId: me.id,
        managers: [me],
        squads: { [me.id]: squad },
        opponentRecords: [record(0, 10), record(1, 160), record(2, 95)],
      }),
    ) as StatPage

    expect(page.title).toBe('Sein Angstgegner')
    expect(page.runnersUp?.rows).toHaveLength(1)
    expect(page.spotlight).toBeUndefined()
  })
})

describe('Bank-Dilemma — a swap or a formation', () => {
  it('calls a cross-position change a change of formation', () => {
    const me = manager({ isViewer: true })
    // Weak midfield, so the joker is worth more for a midfielder than for a
    // striker: the best eleven has to change shape to take him.
    const squad = eleven(me.id, 50).map((one) =>
      one.position === 'mid'
        ? { ...one, forecast: forecast({ expected: 10 }) }
        : one,
    )
    const page = bankDilemma(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: [
            ...squad,
            player({
              managerId: me.id,
              position: 'fwd',
              isFielded: false,
              name: 'Joker',
              forecast: forecast({ expected: 200 }),
            }),
          ],
        },
      }),
    ) as StatPage

    expect(page.title).toBe('Mit anderer Formation geht mehr')
    expect(page.lines.at(-1)?.value).toBe('4-3-3 statt 4-4-2')
    expect(page.spotlight).toBe(true)
  })
})

describe('Rekordjagd', () => {
  function chase(expected: number) {
    const me = manager({
      isViewer: true,
      name: 'Jäger',
      season: [
        { day: 9, points: 900 },
        { day: 10, points: 1000 },
        { day: 11, points: 950 },
      ],
    })
    const holder = manager({
      name: 'Rekord',
      season: [
        { day: 9, points: 1500 },
        { day: 10, points: 700 },
        { day: 11, points: 800 },
      ],
    })
    return rekordjagd(
      league({
        viewerId: me.id,
        managers: [me, holder],
        squads: {
          [me.id]: eleven(me.id, expected),
          [holder.id]: eleven(holder.id, 60),
        },
      }),
    ) as StatPage | null
  }

  it('drops out when nobody can reach anything', () => {
    expect(chase(60)).toBeNull()
  })

  it('names the league record and who is chasing their own best', () => {
    const page = chase(95)
    expect(page?.figure.value).toBe(1500)
    expect(page?.kicker).toContain('Rekord')
    expect(page?.runnersUp?.rows[0]?.face.name).toBe('Jäger')
  })

  it('says when the league record is in danger', () => {
    expect(chase(140)?.lines[0]?.label).toBe('Jäger kann ihn knacken')
  })
})

/* -------------------------------------------------------------------------- */
/* Phase 3 — the running order                                                */
/* -------------------------------------------------------------------------- */

describe('the running order', () => {
  it('plays every builder the files export, and the duel ones only in a duel league', () => {
    const everything = new Set([
      ...PREVIEW_PAGE_BUILDERS,
      ...INSIGHT_PREVIEW_BUILDERS,
      ...FUN_PREVIEW_BUILDERS,
      ...DUEL_PREVIEW_BUILDERS,
    ])
    const duel = catalogueFor(league({ isDuelMode: true }))
    expect(new Set(duel)).toEqual(everything)
    expect(duel).toHaveLength(everything.size)
    for (const builder of DUEL_PREVIEW_BUILDERS) {
      expect(catalogueFor(league())).not.toContain(builder)
    }
  })

  it('does not open on three lineup problems in a row', () => {
    const me = manager({ isViewer: true, fieldedCount: 10 })
    const other = manager()
    const squad = eleven(me.id, 50)
      .slice(0, 10)
      .map((one, index) => ({
        ...one,
        forecast:
          index === 1
            ? forecast({ status: 'injured', expected: 0 })
            : forecast({
                expected: 50,
                kickoff:
                  index < 5 ? '2026-12-04T19:30:00Z' : '2026-12-06T16:30:00Z',
              }),
      }))
    const bench = player({
      managerId: me.id,
      position: 'def',
      isFielded: false,
      forecast: forecast({ expected: 150 }),
    })
    const preview = buildPreview(
      league({
        viewerId: me.id,
        managers: [me, other],
        squads: { [me.id]: [...squad, bench], [other.id]: eleven(other.id) },
      }),
    )
    const middle = preview.pages.slice(1, 4).map((page) => page.group)
    expect(middle.every((group) => group === 'lineup')).toBe(false)
  })
})

describe('spotlight means striking', () => {
  it('lights a doubtful starter’s page only when he will certainly miss', () => {
    const me = manager({ isViewer: true })
    const doubtful = (status: 'fit' | 'injured', startChance: number) => {
      const squad = eleven(me.id, 100)
      const first = squad[0]
      if (first !== undefined) {
        squad[0] = { ...first, forecast: forecast({ status, startChance }) }
      }
      return wackelkandidaten(
        league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
      )
    }
    expect(doubtful('fit', 0.2)?.spotlight).toBe(false)
    expect(doubtful('injured', 0)?.spotlight).toBe(true)
  })

  it('leaves the bank dilemma dark for a small gain', () => {
    const me = manager({ isViewer: true })
    const page = bankDilemma(
      league({
        viewerId: me.id,
        managers: [me],
        squads: {
          [me.id]: [
            ...eleven(me.id, 50),
            player({
              managerId: me.id,
              position: 'mid',
              isFielded: false,
              forecast: forecast({ expected: 70 }),
            }),
          ],
        },
      }),
    )
    expect(page?.spotlight).toBe(false)
  })

  it('never lights the tip, the reach or the bogey side by default', () => {
    const me = manager({ isViewer: true })
    const squad = eleven(me.id, 100)
    const [first, second] = squad
    if (first !== undefined) squad[0] = { ...first, ownGuess: 300 }
    if (second !== undefined) squad[1] = { ...second, ownGuess: 20 }
    expect(
      deinTipp(
        league({ viewerId: me.id, managers: [me], squads: { [me.id]: squad } }),
      )?.spotlight,
    ).toBeUndefined()
  })
})

/* -------------------------------------------------------------------------- */
/* Phase 4 — duel leagues                                                     */
/* -------------------------------------------------------------------------- */

describe('duel leagues — real past pairings', () => {
  /**
   * Four managers. This week A plays B. In the past A played C and D and lost
   * every time, while scoring more than B — replaying the past against this
   * week's pairing called that a run of wins.
   */
  function fourWay() {
    const [a, b, c, d] = [
      manager({ isViewer: true, name: 'A' }),
      manager({ name: 'B' }),
      manager({ name: 'C' }),
      manager({ name: 'D' }),
    ]
    const days = [8, 9, 10, 11]
    const scores = { a: 300, b: 200, c: 400, d: 400 }
    const season = (points: number) => days.map((day) => ({ day, points }))
    const history = days.map((day) => ({
      day,
      byManagerId: new Map([
        [a.id, { points: scores.a, opponentId: day % 2 === 0 ? c.id : d.id }],
        [b.id, { points: scores.b, opponentId: day % 2 === 0 ? d.id : c.id }],
        [c.id, { points: scores.c, opponentId: day % 2 === 0 ? a.id : b.id }],
        [d.id, { points: scores.d, opponentId: day % 2 === 0 ? b.id : a.id }],
      ]),
    }))
    const managers = [
      { ...a, season: season(scores.a), duel: { opponentId: b.id, points: 0 } },
      { ...b, season: season(scores.b), duel: { opponentId: a.id, points: 0 } },
      {
        ...c,
        season: season(scores.c),
        duel: { opponentId: d.id, points: 24 },
      },
      {
        ...d,
        season: season(scores.d),
        duel: { opponentId: c.id, points: 24 },
      },
    ]
    const input = league({
      viewerId: a.id,
      isDuelMode: true,
      managers,
      squads: Object.fromEntries(
        managers.map((entry) => [entry.id, eleven(entry.id)]),
      ),
    })
    return { input, history, a, b }
  }

  it('reads losses where the losses were', () => {
    const { input, history, a } = fourWay()
    const page = serienAufDemSpiel({
      ...input,
      duelHistory: history,
    }) as RankPage
    const row = page.rows.find((entry) => entry.id === a.id)
    expect(row?.value).toBe('4 Duellniederlagen in Folge')
  })

  it('says “mindestens” when the run fills the whole window', () => {
    const { input, history, a } = fourWay()
    const longer = [
      {
        day: 7,
        byManagerId: history[0]?.byManagerId ?? new Map(),
      },
      ...history,
    ]
    const page = serienAufDemSpiel({
      ...input,
      duelHistory: longer,
    }) as RankPage
    expect(page.rows.find((entry) => entry.id === a.id)?.value).toBe(
      'mindestens 5 Duellniederlagen in Folge',
    )
  })

  it('falls back to the classic reading without past pairings', () => {
    const { input } = fourWay()
    const page = serienAufDemSpiel(input)
    expect(page?.note ?? '').not.toContain('Duell')
  })

  it('prints the duel points the form is ranked by', () => {
    const { input, history } = fourWay()
    const page = formbarometer({
      ...input,
      duelHistory: history,
    }) as DuoPage
    // C and D won all three of the last matchdays; A and B lost all three.
    expect(page.left.figure.value).toBe(9)
    expect(page.right.figure.value).toBe(0)
    expect(page.left.label).toBe('Duellpunkte aus 3 Spielen')
  })

  it('reads form as an average when the pairings are missing', () => {
    const { input } = fourWay()
    const page = formbarometer(input) as DuoPage
    expect(page.left.label).toBe('im Schnitt')
  })
})

describe('In Reichweite — duel leagues', () => {
  it('gives a level gap in Kickbase points and asks about each duel', () => {
    const me = manager({ isViewer: true, name: 'Ich', seasonPoints: 900 })
    const above = manager({ name: 'Oben', seasonPoints: 1000 })
    const below = manager({ name: 'Unten', seasonPoints: 800 })
    const foe = manager({ name: 'Gegner', seasonPoints: 100 })
    const managers = [
      { ...me, duel: { opponentId: foe.id, points: 9 } },
      { ...above, duel: { opponentId: below.id, points: 9 } },
      { ...below, duel: { opponentId: above.id, points: 6 } },
      { ...foe, duel: { opponentId: me.id, points: 0 } },
    ]
    const page = inReichweite(
      league({
        viewerId: me.id,
        isDuelMode: true,
        managers,
        squads: Object.fromEntries(
          managers.map((entry) => [entry.id, eleven(entry.id)]),
        ),
      }),
    ) as StatPage
    const value = (label: string) =>
      page.lines.find((line) => line.label === label)?.value

    expect(value('Auf Oben fehlen')).toBe('100 Pkt · duellpunktgleich')
    expect(value('Vorsprung auf Unten')).toBe('3 Duellpunkte')
    expect(value('Dein Duell gegen Gegner')).toBe('0 Pkt laut Modell')
    expect(value('Oben gegen Unten')).toBeDefined()
    expect(page.lines.some((line) => line.label.includes('Vergleich'))).toBe(
      false,
    )
  })
})

describe('Tabellenrechner — duel leagues', () => {
  function pair(abovePoints: number, belowPoints: number) {
    const me = manager({ isViewer: true, name: 'Vorn', seasonPoints: 1000 })
    const other = manager({ name: 'Hinten', seasonPoints: 900 })
    return tabellenrechner(
      league({
        viewerId: me.id,
        isDuelMode: true,
        managers: [
          { ...me, duel: { points: abovePoints } },
          { ...other, duel: { points: belowPoints } },
        ],
        squads: { [me.id]: eleven(me.id), [other.id]: eleven(other.id) },
      }),
    ) as RankPage | null
  }

  it('calls a gap of three drawing level, not passing', () => {
    expect(pair(12, 9)?.rows[0]?.face.sub).toBe('kann Vorn einholen')
  })

  it('never reads 0 Duellpunkte zurück', () => {
    const row = pair(12, 12)?.rows[0]
    expect(row?.value).toBe('100 Pkt · duellpunktgleich zurück')
    expect(row?.value).not.toContain('0 Duellpunkte')
  })

  it('lets a gap of two be passed', () => {
    expect(pair(12, 10)?.rows[0]?.face.sub).toBe('kann an Vorn vorbei')
  })

  it('drops a gap of four', () => {
    expect(pair(13, 9)).toBeNull()
  })
})

describe('spreadTones', () => {
  const page = (id: string, tone: string) => ({ id, tone })

  it('pulls a near page forward to break up one colour', () => {
    const order = spreadTones([
      page('open', 'grass'),
      page('a', 'rust'),
      page('b', 'rust'),
      page('c', 'night'),
      page('close', 'night'),
    ]).map((entry) => entry.id)
    expect(order).toEqual(['open', 'a', 'c', 'b', 'close'])
  })

  it('never moves the first or the last page', () => {
    const order = spreadTones([
      page('open', 'rust'),
      page('a', 'rust'),
      page('b', 'grass'),
      page('close', 'rust'),
    ]).map((entry) => entry.id)
    expect(order[0]).toBe('open')
    expect(order.at(-1)).toBe('close')
  })
})

describe('worryLabel', () => {
  it('says the start chance for a fit man who will probably not start', () => {
    expect(
      worryLabel(player({ forecast: forecast({ startChance: 0.3 }) })),
    ).toBe('30 % Startchance')
  })

  it('says the status for a man who is out', () => {
    expect(
      worryLabel(player({ forecast: forecast({ status: 'suspended' }) })),
    ).toBe('gesperrt')
  })
})
