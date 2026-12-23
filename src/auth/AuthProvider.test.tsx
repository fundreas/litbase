// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { api, get } from '@/api/client'
import { ApiError } from '@/api/errors'
import type { AuthContextValue } from '@/auth/authContext'
import { AuthProvider } from '@/auth/AuthProvider'
import {
  loadCredentials,
  loadLastEmail,
  loadLastLeagueId,
  loadSession,
  saveCredentials,
  saveLastLeagueId,
  saveSession,
  type StoredSession,
} from '@/auth/authStorage'
import { useAuth } from '@/auth/useAuth'
import { makeJwt } from '@/lib/tokenLogin/testJwt'

/**
 * **The session's two kinds**, against a fake Kickbase: the real axios
 * instance and its interceptors, with only the transport replaced. Covers what
 * the token sign-in added — `signInWithToken`, `sessionEnd`, and the
 * `/v4/user/me` probe that keeps a 403 from ending a token session — and
 * that a credential session still renews by logging in.
 */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const DAY = 24 * 60 * 60 * 1000

interface Call {
  method: string
  url: string
  authorization: string | undefined
}
type Handler = (call: Call) => { status: number; data?: unknown }

let calls: Call[] = []
let handler: Handler = () => ({ status: 404 })

function fakeAdapter(config: InternalAxiosRequestConfig) {
  const header = AxiosHeaders.from(config.headers).get('Authorization')
  const call: Call = {
    method: (config.method ?? 'get').toUpperCase(),
    url: config.url ?? '',
    authorization: typeof header === 'string' ? header : undefined,
  }
  calls.push(call)
  const { status, data } = handler(call)
  if (status === 0) {
    return Promise.reject(
      new AxiosError('Network Error', 'ERR_NETWORK', config, {}),
    )
  }
  const response: AxiosResponse = {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  }
  if (status >= 400) {
    return Promise.reject(
      new AxiosError('fail', 'ERR_BAD_RESPONSE', config, {}, response),
    )
  }
  return Promise.resolve(response)
}

function user(id: string) {
  return { id, name: `Manager ${id}`, email: `${id}@example.invalid` }
}

function session(id: string, expiresAt = Date.now() + 5 * DAY): StoredSession {
  return { token: `token-${id}`, expiresAt, user: user(id) }
}

let auth: AuthContextValue
/** Hands the context out after every render; act() flushes the effect. */
function Probe() {
  const value = useAuth()
  useEffect(() => {
    auth = value
  })
  return null
}

let container: HTMLDivElement
let root: Root
let queryClient: QueryClient

async function mount() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>,
    )
  })
}

async function settle() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

/** An authenticated request, as any page makes one; resolves to its outcome. */
async function request(url: string) {
  let outcome: unknown
  await act(async () => {
    outcome = await get(url).catch((error: unknown) => error)
  })
  await settle()
  return outcome
}

const originalAdapter = api.defaults.adapter

beforeEach(() => {
  localStorage.clear()
  calls = []
  handler = () => ({ status: 404 })
  api.defaults.adapter = fakeAdapter
  queryClient = new QueryClient()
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
})

describe('signInWithToken', () => {
  const exp = Math.floor((Date.now() + 6 * DAY) / 1000)
  const token = makeJwt({ kb: { uid: 'b' }, exp })

  it('stores a session from /v4/user/me, with the JWT expiry and no credentials', async () => {
    handler = () => ({
      status: 200,
      data: { u: { ...user('b'), uim: 'u/b.png' } },
    })
    await mount()

    await act(async () => {
      await auth.signInWithToken(token)
    })

    expect(calls).toEqual([
      { method: 'GET', url: '/v4/user/me', authorization: `Bearer ${token}` },
    ])
    expect(loadSession()).toEqual({
      token,
      expiresAt: exp * 1000,
      user: { ...user('b'), avatar: 'u/b.png' },
    })
    expect(loadCredentials()).toBeNull()
    expect(loadLastEmail()).toBeNull()
    expect(auth.user?.id).toBe('b')
    expect(auth.isRemembered).toBe(false)
    expect(auth.sessionEnd).toBeNull()
  })

  it("ends the previous account's session first, password and league included", async () => {
    saveSession(session('a'))
    saveCredentials('a@example.invalid', 'secret')
    saveLastLeagueId('league-of-a')
    handler = () => ({ status: 200, data: { u: user('b') } })
    await mount()
    expect(auth.isRemembered).toBe(true)

    await act(async () => {
      await auth.signInWithToken(token)
    })

    // The probe went out with the new token, not the old session's.
    expect(calls[0]?.authorization).toBe(`Bearer ${token}`)
    expect(loadCredentials()).toBeNull()
    expect(loadLastLeagueId()).toBeNull()
    expect(loadSession()?.user.id).toBe('b')
    expect(auth.isRemembered).toBe(false)
  })

  it('keeps the last league when the token names the same account', async () => {
    saveSession(session('b'))
    saveCredentials('b@example.invalid', 'secret')
    saveLastLeagueId('league-of-b')
    handler = () => ({ status: 200, data: { u: user('b') } })
    await mount()

    await act(async () => {
      await auth.signInWithToken(token)
    })

    expect(loadCredentials()).toBeNull()
    expect(loadLastLeagueId()).toBe('league-of-b')
    expect(loadSession()?.token).toBe(token)
  })

  it('refuses an expired token without a request, and leaves the session alone', async () => {
    saveSession(session('a'))
    await mount()
    const dead = makeJwt({ exp: Math.floor(Date.now() / 1000) - 10 })

    let caught: unknown
    await act(async () => {
      caught = await auth.signInWithToken(dead).catch((error: unknown) => error)
    })

    expect(caught).toMatchObject({
      name: 'TokenSessionError',
      reason: 'expired',
    })
    expect(calls).toHaveLength(0)
    expect(loadSession()?.user.id).toBe('a')
  })

  it('leaves the session alone when Kickbase refuses the token', async () => {
    saveSession(session('a'))
    saveCredentials('a@example.invalid', 'secret')
    handler = () => ({ status: 403 })
    await mount()

    let caught: unknown
    await act(async () => {
      caught = await auth
        .signInWithToken(token)
        .catch((error: unknown) => error)
    })

    expect(caught).toBeInstanceOf(ApiError)
    // No renewal of the old session was attempted: one call, the probe.
    expect(calls).toHaveLength(1)
    expect(loadSession()?.user.id).toBe('a')
    expect(loadCredentials()).not.toBeNull()
  })
})

describe('a token session', () => {
  it('that expired while away is gone at hydration, with the reason', async () => {
    saveSession(session('a', Date.now() - DAY))
    await mount()
    expect(auth.user).toBeNull()
    expect(auth.sessionEnd).toBe('expired')
    expect(loadSession()).toBeNull()
  })

  it('ends on its own the moment its token dies', async () => {
    // isExpired() counts a minute early; this one has 30 ms left.
    saveSession(session('a', Date.now() + 60_000 + 30))
    await mount()
    expect(auth.user?.id).toBe('a')

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80))
    })

    expect(auth.user).toBeNull()
    expect(auth.sessionEnd).toBe('expired')
  })

  it('survives a 403 when /v4/user/me says the token is fine', async () => {
    saveSession(session('a'))
    handler = ({ url }) =>
      url === '/v4/user/me'
        ? { status: 200, data: { u: user('a') } }
        : { status: 403 }
    await mount()

    const outcome = await request('/v4/leagues/1/me')

    expect(outcome).toBeInstanceOf(ApiError)
    expect(calls.map((call) => call.url)).toEqual([
      '/v4/leagues/1/me',
      '/v4/user/me',
    ])
    expect(calls[1]?.authorization).toBe('Bearer token-a')
    expect(auth.user?.id).toBe('a')
    expect(auth.sessionEnd).toBeNull()
    expect(loadSession()?.user.id).toBe('a')
  })

  it('makes one probe for a burst of 403s', async () => {
    saveSession(session('a'))
    handler = ({ url }) =>
      url === '/v4/user/me'
        ? { status: 200, data: { u: user('a') } }
        : { status: 403 }
    await mount()

    await act(async () => {
      await Promise.allSettled([get('/v4/x'), get('/v4/y'), get('/v4/z')])
    })

    expect(calls.filter((call) => call.url === '/v4/user/me')).toHaveLength(1)
    expect(auth.user?.id).toBe('a')
  })

  it('survives a 403 when the probe cannot reach Kickbase', async () => {
    saveSession(session('a'))
    handler = ({ url }) =>
      url === '/v4/user/me' ? { status: 0 } : { status: 403 }
    await mount()

    await request('/v4/leagues/1/me')

    expect(auth.user?.id).toBe('a')
    expect(auth.sessionEnd).toBeNull()
  })

  it('ends with "expired" when the probe is refused too', async () => {
    saveSession(session('a'))
    saveLastLeagueId('league-of-a')
    handler = () => ({ status: 403 })
    await mount()

    await request('/v4/leagues/1/me')

    // The probe did not recurse into another probe.
    expect(calls.map((call) => call.url)).toEqual([
      '/v4/leagues/1/me',
      '/v4/user/me',
    ])
    expect(auth.user).toBeNull()
    expect(auth.sessionEnd).toBe('expired')
    expect(loadSession()).toBeNull()
    expect(loadLastLeagueId()).toBeNull()
  })

  it('ends on a 403 once its token is past expiry, and can still probe after', async () => {
    // Inside the expiry skew. Hydration keeps it only because credentials
    // exist; the renewal that tries at mount finds Kickbase offline, and the
    // credentials are then dropped, as if it were a token session.
    saveSession(session('a', Date.now() + 30_000))
    saveCredentials('a@example.invalid', 'secret')
    handler = () => ({ status: 0 })
    await mount()
    await settle()
    localStorage.removeItem('litbase.credentials.v1')
    calls = []
    handler = () => ({ status: 403 })

    await request('/v4/leagues/1/me')

    expect(calls.map((call) => call.url)).toEqual(['/v4/leagues/1/me'])
    expect(auth.sessionEnd).toBe('expired')

    // A later session is not stuck behind that attempt: its 403 probes.
    const token = makeJwt({ exp: Math.floor((Date.now() + DAY) / 1000) })
    handler = () => ({ status: 200, data: { u: user('b') } })
    await act(async () => {
      await auth.signInWithToken(token)
    })
    calls = []
    handler = ({ url }) =>
      url === '/v4/user/me'
        ? { status: 200, data: { u: user('b') } }
        : { status: 403 }
    await request('/v4/leagues/1/me')
    expect(calls.map((call) => call.url)).toEqual([
      '/v4/leagues/1/me',
      '/v4/user/me',
    ])
    expect(auth.user?.id).toBe('b')
  })

  it('clears the reason on a deliberate sign-out', async () => {
    saveSession(session('a', Date.now() - DAY))
    await mount()
    expect(auth.sessionEnd).toBe('expired')

    act(() => {
      auth.signOut()
    })

    expect(auth.sessionEnd).toBeNull()
  })
})

describe('a credential session', () => {
  it('still renews by logging in, and retries with the new token', async () => {
    saveSession(session('a'))
    saveCredentials('a@example.invalid', 'secret')
    handler = ({ method, url, authorization }) => {
      if (method === 'POST' && url === '/v4/user/login') {
        return {
          status: 200,
          data: {
            tkn: 'token-a2',
            tknex: new Date(Date.now() + 7 * DAY).toISOString(),
            u: user('a'),
          },
        }
      }
      return authorization === 'Bearer token-a2'
        ? { status: 200, data: { ok: true } }
        : { status: 403 }
    }
    await mount()

    const outcome = await request('/v4/leagues/1/me')

    expect(outcome).toEqual({ ok: true })
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'GET /v4/leagues/1/me',
      'POST /v4/user/login',
      'GET /v4/leagues/1/me',
    ])
    expect(loadSession()?.token).toBe('token-a2')
    expect(auth.isRemembered).toBe(true)
  })
})
