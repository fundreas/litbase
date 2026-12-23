import { anonymousRequest, get, post } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import type {
  LoginRequest,
  LoginResponse,
  LoginUser,
  RegisterRequest,
  RegisterResponse,
  UserMeResponse,
} from '@/api/types'
import { isExpired, type StoredSession } from '@/auth/authStorage'
import { readTokenExpiry } from '@/lib/tokenLogin/jwt'

/** Six days, used only when the server sends an expiry we cannot parse. */
const FALLBACK_LIFETIME_MS = 6 * 24 * 60 * 60 * 1000

/**
 * Exchange credentials for a bearer token.
 *
 * Sent without an Authorization header — a stale token on the login call makes
 * Kickbase reject it.
 */
export async function login(
  email: string,
  password: string,
): Promise<StoredSession> {
  const body: LoginRequest = {
    em: email.trim(),
    pass: password,
    loy: false,
    rep: {},
  }

  const data = await post<LoginResponse>(
    endpoints.auth.login,
    body,
    anonymousRequest,
  )

  return toSession(data.tkn, parseExpiry(data.tknex), data.u)
}

/**
 * Why a token from Kickbase's web app was turned away before any request:
 * `invalid` — its payload carries no readable expiry; `expired` — it has
 * passed it. Neither message names the token.
 */
export class TokenSessionError extends Error {
  readonly reason: 'invalid' | 'expired'

  constructor(reason: 'invalid' | 'expired') {
    super(
      reason === 'invalid'
        ? 'Das ist kein gültiges Kickbase-Token.'
        : 'Dieses Token ist abgelaufen.',
    )
    this.name = 'TokenSessionError'
    this.reason = reason
  }
}

/**
 * Turn a Kickbase bearer token — carried over from play.kickbase.com by the
 * bookmarklet, see docs/pages/token-login.md — into a session.
 *
 * The expiry comes from the JWT's own `exp`; the account from
 * `GET /v4/user/me`, which is also the server's verdict on the token. That
 * request sets the header **explicitly** and skips the interceptor's auth: it
 * must neither carry the token of a session that may still be active nor try
 * to "renew" that session when this one is refused.
 */
export async function sessionFromToken(token: string): Promise<StoredSession> {
  const expiresAt = readTokenExpiry(token)
  if (expiresAt === null) throw new TokenSessionError('invalid')
  if (isExpired(expiresAt)) throw new TokenSessionError('expired')

  const data = await get<UserMeResponse>(endpoints.user.me, {
    headers: { Authorization: `Bearer ${token}` },
    meta: { skipAuth: true },
  })

  return toSession(token, expiresAt, data.u)
}

/**
 * Create an account and return its session.
 *
 * Kickbase creates the account outright — there is **no email confirmation
 * step** — and the response already contains a usable bearer token plus its
 * expiry. So registering signs the user in directly: no second request, and no
 * trip through the login form.
 *
 * `unm` may be empty; the server then generates a `KickbaseUser####` name.
 *
 * The fixed flags are per the Kickbase client's own registration call:
 * `tkn: ''` (no invite token), `rek: true` (terms accepted), `rept: false`
 * (no marketing opt-in), `rep: {}`.
 */
export async function register(input: {
  email: string
  username: string
  password: string
}): Promise<StoredSession> {
  const body: RegisterRequest = {
    em: input.email.trim(),
    unm: input.username.trim(),
    pass: input.password,
    tkn: '',
    rek: true,
    rept: false,
    rep: {},
  }

  const data = await post<RegisterResponse>(
    endpoints.auth.register,
    body,
    anonymousRequest,
  )

  // The token is always present in practice. The fallback exists only so a
  // future API change degrades into an extra login rather than a broken
  // session with an empty token.
  if (!data.tkn) return login(input.email, input.password)

  return toSession(data.tkn, parseExpiry(data.tknex), data.u)
}

/** The `tknex` of a login or register response, as epoch milliseconds. */
function parseExpiry(expiresAtIso: string | undefined): number {
  const parsed = expiresAtIso === undefined ? NaN : Date.parse(expiresAtIso)
  // Falling back rather than trusting NaN: an unparseable expiry would
  // otherwise read as 0 and lock the user straight back out.
  return Number.isNaN(parsed) ? Date.now() + FALLBACK_LIFETIME_MS : parsed
}

function toSession(
  token: string,
  expiresAt: number,
  user: LoginUser,
): StoredSession {
  return {
    token,
    expiresAt,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.profile ?? user.uim,
    },
  }
}
