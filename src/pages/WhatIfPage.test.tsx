// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import {
  createMemoryRouter,
  RouterProvider,
  type RouteObject,
} from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/api/client'
import { LeagueContext } from '@/league/leagueContext'
import { PreferencesProvider } from '@/preferences/PreferencesProvider'
import { router as appRouter } from '@/routes/router'

/**
 * **The scenario survives its tabs.** The tabs are routes and the scenario is
 * component state, so this runs the app's own route entries: were a tab
 * switch ever to remount the page, the bid and the sales would be gone.
 */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

// The bar's own menu shows who is signed in; nothing else here asks.
vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ user: null }) }))

const SQUAD = [
  { i: '1', n: 'Nübel', tid: '1', pos: 1, mv: 9_000_000, mvt: 0, lo: 0 },
  { i: '2', n: 'Tah', tid: '1', pos: 2, mv: 8_000_000, mvt: 0, lo: 1 },
  { i: '3', n: 'Can', tid: '2', pos: 3, mv: 7_000_000, mvt: 0 },
]
const MARKET = [
  { i: '9', n: 'Behrens', tid: '3', pos: 4, mv: 5e6, mvt: 0, prc: 5e6, st: 0 },
]
const fixture = (day: number) => ({
  day,
  it: [
    {
      mi: String(day),
      day,
      dt: new Date(Date.now() + day * 86_400_000).toISOString(),
      t1: '1',
      t2: '2',
    },
  ],
})

const ANSWERS: Record<string, unknown> = {
  '/v4/leagues/1/squad': { it: SQUAD },
  '/v4/leagues/1/market': { it: MARKET, tv: 100_000_000 },
  '/v4/leagues/1/me': { b: 2_000_000, cpi: '1', lnm: 'Liga' },
  '/v4/competitions/1/matchdays': { day: 1, it: [1, 2, 3].map(fixture) },
}

const LEAGUE = {
  id: '1',
  name: 'Liga',
  competitionId: '1',
  budget: 2_000_000,
  teamValue: 0,
  unreadCount: 0,
}

/** The app's own what-if entries, out of the guards and the shell. */
function whatIfRoutes(routes: RouteObject[]): RouteObject[] {
  return routes.flatMap((route) => [
    ...(route.path?.includes('whatif') === true
      ? [{ path: `/leagues/:leagueId/${route.path}`, element: route.element }]
      : []),
    ...whatIfRoutes(route.children ?? []),
  ])
}

const requests: string[] = []
/** What was posted, and how the server takes it. */
const posts: Array<{ url: string | undefined; body: unknown }> = []
let onPost: () => void = () => {}
const originalAdapter = api.defaults.adapter
let container: HTMLDivElement
let root: Root
let router: ReturnType<typeof createMemoryRouter>

async function until(isReady: () => boolean) {
  for (let i = 0; i < 200 && !isReady(); i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
  }
  expect(isReady()).toBe(true)
}

function tabs() {
  return [
    ...container.querySelectorAll<HTMLAnchorElement>(
      'nav[aria-label="Szenarioansicht"] a',
    ),
  ]
}

async function open(url: string) {
  router = createMemoryRouter(
    [
      { path: '/before', element: null },
      ...whatIfRoutes(appRouter.routes as RouteObject[]),
    ],
    { initialEntries: ['/before', url] },
  )
  act(() => {
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <PreferencesProvider>
          <LeagueContext.Provider
            value={{
              league: LEAGUE,
              leagueId: '1',
              competitionId: '1',
              leagues: [LEAGUE],
              switchLeague: () => {},
            }}
          >
            <RouterProvider router={router} />
          </LeagueContext.Provider>
        </PreferencesProvider>
      </QueryClientProvider>,
    )
  })
  await until(() => tabs().length > 0)
}

async function goTo(label: string) {
  await act(async () => {
    tabs()
      .find((tab) => tab.textContent.includes(label))
      ?.click()
  })
}

function row(name: string) {
  const found = [
    ...container.querySelectorAll<HTMLButtonElement>('li button[aria-pressed]'),
  ].find((button) => button.textContent.includes(name))
  if (found === undefined) throw new Error(`no row "${name}"`)
  return found
}

const applyButton = () =>
  container.querySelector<HTMLButtonElement>(
    'button[aria-label="Als echte Aufstellung übernehmen"]',
  )
const dialog = () => document.querySelector('[role="dialog"]')
const press = (label: string) => {
  act(() => {
    ;[...(dialog()?.querySelectorAll('button') ?? [])]
      .find((button) => button.textContent === label)
      ?.click()
  })
}

beforeEach(() => {
  requests.length = 0
  posts.length = 0
  onPost = () => {}
  api.defaults.adapter = async (config) => {
    requests.push(config.method ?? 'get')
    if (config.method === 'post') {
      posts.push({
        url: config.url,
        body: JSON.parse(String(config.data)) as unknown,
      })
      onPost()
    }
    return {
      data: ANSWERS[config.url ?? ''] ?? {},
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }
  }
  // The prediction file for the coming matchday; every other file is missing.
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('/matchday/1.json')
      ? Response.json({
          matchday: 1,
          players: [
            { playerId: '1', xP: 90 },
            { playerId: '2', xP: 100 },
          ],
        })
      : new Response(null, { status: 404 }),
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  api.defaults.adapter = originalAdapter
  ANSWERS['/v4/leagues/1/squad'] = { it: SQUAD }
  vi.unstubAllGlobals()
})

describe('WhatIfPage', () => {
  it('keeps the scenario and ?bid= across the purchase tabs', async () => {
    await open('/leagues/1/whatif/9?bid=6500000')
    expect(tabs().map((tab) => tab.getAttribute('href'))).toEqual([
      '/leagues/1/whatif/9?bid=6500000',
      '/leagues/1/whatif/9/squad?bid=6500000',
      '/leagues/1/whatif/9/lineup?bid=6500000',
    ])
    expect(container.textContent).toContain('Behrens')

    await goTo('Kader')
    expect(router.state.location.pathname).toBe('/leagues/1/whatif/9/squad')
    expect(row('Tah').textContent).toContain('Aufgestellt')

    // The opponents are a tap of their own, and it does not sell him.
    const opponents = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Die nächsten fünf Spiele von Tah"]',
    )
    expect(opponents?.textContent).toContain('Danach: 2. Spieltag')
    act(() => {
      opponents?.click()
    })
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
    expect(row('Tah').getAttribute('aria-pressed')).toBe('false')

    // Nor does the tap that puts the tooltip away, wherever it lands.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
    act(() => {
      row('Tah').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    })
    act(() => {
      row('Tah').click()
    })
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    expect(row('Tah').getAttribute('aria-pressed')).toBe('false')

    act(() => {
      row('Tah').click()
    })
    expect(row('Tah').getAttribute('aria-pressed')).toBe('true')
    expect(row('Tah').textContent).toContain('Nicht aufgestellt')

    await goTo('Aufstellung')
    expect(container.textContent).toContain('1/11')
    // One of the two fielded players sold: 90 of 190 points are left.
    await until(() => container.textContent.includes('-100 Pkt.'))
    expect(container.textContent).not.toContain('Budget nach')

    // Back to the real eleven there is no verdict to give.
    await goTo('Kader')
    act(() => {
      row('Tah').click()
    })
    expect(container.textContent).not.toContain('Pkt.')
    act(() => {
      row('Tah').click()
    })
    expect(container.textContent).toContain('-100 Pkt.')
    expect(row('Tah').getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('1 verkauft')

    await goTo('Gebot')
    expect(container.querySelector('input')?.value).toBe('6500000')
    expect(new Set(requests)).toEqual(new Set(['get']))
  })

  it('opens the sale scenario on the Kader, with two tabs', async () => {
    await open('/leagues/1/squad/whatif')
    expect(tabs().map((tab) => tab.getAttribute('href'))).toEqual([
      '/leagues/1/squad/whatif',
      '/leagues/1/squad/whatif/lineup',
    ])

    act(() => {
      row('Tah').click()
    })
    await goTo('Aufstellung')
    await goTo('Kader')
    expect(row('Tah').getAttribute('aria-pressed')).toBe('true')
  })
  it('saves the eleven for real once confirmed, and closes', async () => {
    await open('/leagues/1/squad/whatif')
    expect(applyButton()).toBeNull()

    // Somebody who was not fielded: the eleven stands, so nothing to save.
    act(() => {
      row('Can').click()
    })
    expect(applyButton()).toBeNull()
    act(() => {
      row('Tah').click()
    })

    act(() => {
      applyButton()?.click()
    })
    expect(dialog()?.textContent).toContain('Geht raus')
    expect(dialog()?.textContent).toContain('Tah')
    expect(dialog()?.textContent).toContain('10 Plätze bleiben leer.')
    press('Abbrechen')
    expect(dialog()).toBeNull()
    expect(posts).toEqual([])

    // Refused: the reason is shown, and the scenario stands as it was.
    onPost = () => {
      throw new Error('nope')
    }
    act(() => {
      applyButton()?.click()
    })
    press('Übernehmen')
    await until(() => dialog()?.querySelector('[role="alert"]') != null)
    expect(row('Tah').getAttribute('aria-pressed')).toBe('true')
    expect(applyButton()?.disabled).toBe(false)
    expect(router.state.location.pathname).toBe('/leagues/1/squad/whatif')

    onPost = () => {
      ANSWERS['/v4/leagues/1/squad'] = {
        it: SQUAD.map(({ lo, ...rest }) => (lo === 0 ? { ...rest, lo } : rest)),
      }
    }
    posts.length = 0
    press('Übernehmen')
    await until(() => router.state.location.pathname === '/before')
    expect(dialog()).toBeNull()
    expect(posts).toEqual([
      {
        url: '/v4/leagues/1/lineup',
        body: {
          type: '3-4-3',
          players: ['1', ...new Array<string>(10).fill('')],
        },
      },
    ])
  })
})
