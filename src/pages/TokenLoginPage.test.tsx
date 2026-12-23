// @vitest-environment jsdom

import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildOpenUrl } from '@/lib/tokenLogin/link'
import { TokenLoginPage } from '@/pages/TokenLoginPage'

/** **The instructions page** — the code it shows, and what Kopieren copies. */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

async function mount() {
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={['/token-login']}>
          <TokenLoginPage />
        </MemoryRouter>
      </StrictMode>,
    )
  })
}

function shownCode() {
  return (
    container.querySelector('[data-testid="bookmarklet"]')?.textContent ?? ''
  )
}

function copyButton() {
  const found = [...container.querySelectorAll('button')].find((button) =>
    button.textContent.startsWith('Kop'),
  )
  if (found === undefined) throw new Error('no copy button')
  return found
}

beforeEach(async () => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await mount()
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  vi.unstubAllGlobals()
})

describe('TokenLoginPage', () => {
  it('shows a bookmarklet that lands on this origin and base', () => {
    const code = shownCode()
    expect(code.startsWith('javascript:')).toBe(true)
    expect(code).toContain(
      `'${buildOpenUrl({
        origin: window.location.origin,
        base: import.meta.env.BASE_URL,
      })}'`,
    )
  })

  it('copies exactly that string', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>()
    writeText.mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await act(async () => {
      copyButton().click()
    })

    expect(writeText).toHaveBeenCalledExactlyOnceWith(shownCode())
    expect(copyButton().textContent).toBe('Kopiert')
  })

  it('selects the code when the clipboard refuses', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>()
    writeText.mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await act(async () => {
      copyButton().click()
    })

    expect(container.textContent).toContain('Text markiert — bitte kopieren')
    expect(window.getSelection()?.toString()).toBe(shownCode())
  })
})
