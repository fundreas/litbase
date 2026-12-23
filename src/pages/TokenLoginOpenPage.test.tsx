// @vitest-environment jsdom

import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import { TokenSessionError } from '@/auth/authApi'
import { makeJwt } from '@/lib/tokenLogin/testJwt'
import { TokenLoginOpenPage } from '@/pages/TokenLoginOpenPage'

/**
 * **The bookmarklet's landing page** under StrictMode: it reads the token
 * once, strips it from the address bar before signing in, signs in once, and
 * says what went wrong otherwise. `useAuth` is a stand-in.
 */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const signInWithToken = vi.fn<(token: string) => Promise<void>>()

vi.mock('@/auth/useAuth', () => ({
  useAuth: () => ({ signInWithToken }),
}))

const TOKEN = makeJwt({ kb: { uid: '1' }, exp: 4_000_000_000 })

let container: HTMLDivElement
let root: Root

async function settle() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mount(hash: string) {
  window.history.replaceState({ key: 'router' }, '', `/token-login/open${hash}`)
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={['/token-login/open']}>
          <Routes>
            <Route path="/token-login/open" element={<TokenLoginOpenPage />} />
            <Route path="/" element={<p>Startseite</p>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    )
  })
  await settle()
}

function button(label: string) {
  const found = [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  )
  if (found === undefined) throw new Error(`no button "${label}"`)
  return found
}

beforeEach(() => {
  signInWithToken.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

describe('TokenLoginOpenPage', () => {
  it('signs in once, after the token has left the address bar, then goes home', async () => {
    const hashAtCall: string[] = []
    let resolve: () => void = () => undefined
    signInWithToken.mockImplementation(() => {
      hashAtCall.push(window.location.hash)
      return new Promise<void>((done) => {
        resolve = done
      })
    })

    await mount(`#t=${TOKEN}`)

    expect(signInWithToken).toHaveBeenCalledExactlyOnceWith(TOKEN)
    expect(hashAtCall).toEqual([''])
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/token-login/open')
    expect(window.history.state).toEqual({ key: 'router' })
    expect(container.textContent).toContain('Anmeldung läuft')

    await act(async () => {
      resolve()
    })
    await settle()
    expect(container.textContent).toBe('Startseite')
    expect(signInWithToken).toHaveBeenCalledOnce()
  })

  it('says the token is missing, and calls nothing', async () => {
    await mount('')
    expect(container.textContent).toContain('Hier fehlt das Token.')
    expect(container.querySelector('a[href="/token-login"]')).not.toBeNull()
    expect(container.querySelector('a[href="/login"]')).not.toBeNull()
    expect(signInWithToken).not.toHaveBeenCalled()
  })

  it('treats a malformed token as missing, and still clears the fragment', async () => {
    await mount('#t=not-a-jwt')
    expect(container.textContent).toContain('Hier fehlt das Token.')
    expect(window.location.hash).toBe('')
    expect(signInWithToken).not.toHaveBeenCalled()
  })

  it('shows the expired state when Kickbase refuses the token', async () => {
    signInWithToken.mockRejectedValue(
      new ApiError('Deine Sitzung ist abgelaufen.', {
        status: 403,
        code: 'http_403',
      }),
    )
    await mount(`#t=${TOKEN}`)
    expect(container.textContent).toContain(
      'Dieses Token ist abgelaufen oder ungültig.',
    )
    expect(container.textContent).not.toContain('Erneut versuchen')
  })

  it('shows the expired state for a token already past its expiry', async () => {
    signInWithToken.mockRejectedValue(new TokenSessionError('expired'))
    await mount(`#t=${TOKEN}`)
    expect(container.textContent).toContain(
      'Dieses Token ist abgelaufen oder ungültig.',
    )
  })

  it('offers a retry on a network error, with the same token', async () => {
    signInWithToken.mockRejectedValueOnce(
      new ApiError('Kickbase ist nicht erreichbar.', { code: 'network' }),
    )
    await mount(`#t=${TOKEN}`)
    expect(container.textContent).toContain('Kickbase ist nicht erreichbar.')
    expect(container.textContent).not.toContain(TOKEN)

    signInWithToken.mockResolvedValueOnce()
    await act(async () => {
      button('Erneut versuchen').click()
    })
    await settle()

    expect(signInWithToken).toHaveBeenCalledTimes(2)
    expect(signInWithToken).toHaveBeenLastCalledWith(TOKEN)
    expect(container.textContent).toBe('Startseite')
  })
})
