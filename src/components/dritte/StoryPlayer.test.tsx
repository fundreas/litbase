// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StoryPage } from '@/components/dritte/StoryPage'
import { StoryPlayer } from '@/components/dritte/StoryPlayer'
import type { AnyStoryPage } from '@/lib/story/types'

/**
 * **A ranking row with a page behind it** — the tap that opens a manager's
 * perfect eleven. The two things that must hold: the tap opens the page, and
 * it does not also reach the player's page-turn layer.
 */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const DETAIL: AnyStoryPage = {
  id: 'haette-haette:m1',
  shape: 'lineup',
  scope: 'league',
  group: 'lineup',
  tone: 'night',
  priority: 0,
  kicker: 'Die perfekte Elf von',
  title: 'Anna',
  figure: { value: 190, format: 'points' },
  formation: '4-4-2',
  rows: [
    {
      label: 'Sturm',
      slots: [
        { id: 'p1', face: { name: 'Kane' }, value: '90', tag: 'Bank' },
        { id: 'p2', face: { name: 'Wirtz' }, value: '10' },
      ],
    },
  ],
  lines: [{ label: 'Formation', value: '4-4-2, wie gespielt' }],
}

const RANKING: AnyStoryPage = {
  id: 'haette-haette',
  shape: 'rank',
  scope: 'league',
  group: 'lineup',
  tone: 'night',
  priority: 60,
  title: 'Hätte, hätte, Fahrradkette',
  rows: [
    {
      id: 'm1',
      face: { name: 'Anna' },
      value: '190 Pkt',
      secondary: '110 gespielt · 80 liegen gelassen',
      detail: DETAIL,
    },
    { id: 'm2', face: { name: 'Bernd' }, value: '150 Pkt' },
  ],
}

const NEXT: AnyStoryPage = {
  id: 'naechste',
  shape: 'stat',
  scope: 'league',
  group: 'lineup',
  tone: 'grass',
  priority: 50,
  title: 'Die nächste Karte',
  figure: { value: 1, format: 'plain' },
  lines: [],
}

let root: Root | undefined
let host: HTMLElement | undefined

function mount(element: React.ReactElement) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => {
    root?.render(element)
  })
}

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  host?.remove()
  root = undefined
  host = undefined
})

function rowButton(name: string): HTMLButtonElement {
  const button = [...document.querySelectorAll('button')].find((one) =>
    one.textContent?.includes(name),
  )
  if (button === undefined) throw new Error(`no button for ${name}`)
  return button
}

function heading(): string | undefined {
  return document.querySelector('article h2')?.textContent ?? undefined
}

describe('a ranking row with a detail page', () => {
  it('is a button, and its click stops before the page-turn layer', () => {
    const onOpen = vi.fn()
    const turn = vi.fn()
    mount(
      <div onClick={turn}>
        <StoryPage page={RANKING} onOpen={onOpen} />
      </div>,
    )

    act(() => {
      rowButton('Anna').click()
    })
    expect(onOpen).toHaveBeenCalledWith(DETAIL)
    expect(turn).not.toHaveBeenCalled()
    // A row without a detail is not a button at all.
    expect(
      [...document.querySelectorAll('button')].some((one) =>
        one.textContent?.includes('Bernd'),
      ),
    ).toBe(false)
  })

  it('is a plain row in the exported image', () => {
    mount(<StoryPage page={RANKING} onOpen={vi.fn()} variant="export" />)
    expect(document.querySelectorAll('button')).toHaveLength(0)
  })

  it('opens the lineup as the next page, and one step back is the ranking', () => {
    mount(
      <StoryPlayer
        pages={[RANKING, NEXT]}
        day={11}
        open
        onOpenChange={() => {}}
      />,
    )
    expect(heading()).toBe('Hätte, hätte, Fahrradkette')

    act(() => {
      rowButton('Anna').click()
    })
    // The lineup, not the card after the ranking.
    expect(heading()).toBe('Anna')
    expect(document.body.textContent).toContain('Kane')
    expect(document.body.textContent).toContain('Bank')
    expect(document.body.textContent).toContain('4-4-2')

    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Zurück"]')
        ?.click()
    })
    expect(heading()).toBe('Hätte, hätte, Fahrradkette')

    // Forward from the ranking still reaches the lineup, then the next card.
    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Weiter"]')
        ?.click()
    })
    expect(heading()).toBe('Anna')
    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Weiter"]')
        ?.click()
    })
    expect(heading()).toBe('Die nächste Karte')
  })
})
