import { useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { get, setReauthHandler, setTokenProvider } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { ApiError } from '@/api/errors'
import { login, register, sessionFromToken } from '@/auth/authApi'
import { AuthContext, type AuthContextValue } from '@/auth/authContext'
import {
  clearCredentials,
  clearLastLeagueId,
  clearSession,
  EXPIRY_SKEW_MS,
  hasStoredCredentials,
  isExpired,
  loadCredentials,
  loadSession,
  REFRESH_LEAD_MS,
  saveCredentials,
  saveLastEmail,
  saveSession,
  shouldRefreshNow,
  type StoredSession,
} from '@/auth/authStorage'

/**
 * Owns the session and keeps it alive.
 *
 * Three things happen here:
 *
 *  1. **Hydration** — the persisted session is read synchronously during the
 *     first render, so a returning user never sees a login flash.
 *  2. **Token plumbing** — the axios instance is handed a getter for the
 *     current token, via a ref so it is always the live value.
 *  3. **Renewal** — because Kickbase issues no refresh token (see
 *     `authStorage.ts`), renewal is a silent re-login using the stored
 *     credentials. It is triggered by a timer 12h before expiry, on tab focus,
 *     on reconnect, and reactively by any authenticated request that comes
 *     back **403** — the status Kickbase uses for a dead token (401 is only
 *     for rejected login credentials). See `api/errors.ts`.
 *
 * There are two kinds of session. A **credential session** (email and
 * password signed in) keeps the credentials and renews as above. A **token
 * session** (a token carried over from Kickbase's web app, for accounts with
 * Apple or Google sign-in) keeps only the token and cannot be renewed: when
 * the token dies the session ends, and `sessionEnd` says so to the login page.
 * A 403 alone does not end it — see `renewSession`.
 *
 * Must be rendered inside a `QueryClientProvider`: signing out clears the cache
 * so one user's data can never be shown to the next.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  const [hydrated] = useState(hydrate)
  const [session, setSession] = useState(hydrated.session)
  const [sessionEnd, setSessionEnd] = useState(hydrated.sessionEnd)
  const [isBusy, setIsBusy] = useState(false)
  const [isRemembered, setIsRemembered] = useState(hasStoredCredentials)

  // The interceptor reads the token outside of React's render cycle, so it
  // needs a ref rather than the state value captured in a closure. Every path
  // that changes the session (applySession, endSession) updates this ref too,
  // so it never has to be re-synced during render.
  const sessionRef = useRef<StoredSession | null>(session)

  useEffect(() => {
    setTokenProvider(() => sessionRef.current?.token ?? null)
    return () => {
      setTokenProvider(() => null)
    }
  }, [])

  const applySession = useCallback((next: StoredSession) => {
    sessionRef.current = next
    saveSession(next)
    setSession(next)
  }, [])

  /** What every way out shares: nothing of the account is left behind. */
  const endSession = useCallback(
    ({ keepLastLeague = false }: { keepLastLeague?: boolean } = {}) => {
      sessionRef.current = null
      clearSession()
      clearCredentials()
      if (!keepLastLeague) clearLastLeagueId()
      setIsRemembered(false)
      setSession(null)
      // Drop every cached response — it belonged to the signed-out account.
      queryClient.clear()
    },
    [queryClient],
  )

  /** The user's own sign-out: no reason to show afterwards. */
  const signOut = useCallback(() => {
    endSession()
    setSessionEnd(null)
  }, [endSession])

  /**
   * A session that ended on its own because its token is dead and nothing
   * can renew it. The login page then says so.
   */
  const expireSession = useCallback(() => {
    endSession()
    setSessionEnd('expired')
  }, [endSession])

  /**
   * Shared tail of sign-in and sign-up.
   *
   * Credentials are **always** persisted. Kickbase has no refresh endpoint, so
   * without them a session dies at the token's ~7-day expiry with no way to
   * renew it — which is a poor default for an app people check weekly. Both
   * forms state this in plain text rather than offering a toggle.
   */
  const adoptSession = useCallback(
    (next: StoredSession, email: string, password: string) => {
      // A different account must not inherit the previous one's league, which
      // `/` would otherwise try to restore.
      if (session !== null && session.user.id !== next.user.id) {
        clearLastLeagueId()
      }

      saveCredentials(email, password)
      // Deliberately not cleared on sign-out — it only saves typing on the
      // next sign-in and holds no secret.
      saveLastEmail(email)
      setIsRemembered(true)
      setSessionEnd(null)
      applySession(next)
    },
    [applySession, session],
  )

  const signIn = useCallback<AuthContextValue['signIn']>(
    async ({ email, password }) => {
      setIsBusy(true)
      try {
        adoptSession(await login(email, password), email, password)
      } finally {
        setIsBusy(false)
      }
    },
    [adoptSession],
  )

  const signUp = useCallback<AuthContextValue['signUp']>(
    async ({ email, username, password }) => {
      setIsBusy(true)
      try {
        const next = await register({ email, username, password })
        adoptSession(next, email, password)
        // A fresh account has no leagues, so there is nothing to remember yet.
        clearLastLeagueId()
      } finally {
        setIsBusy(false)
      }
    },
    [adoptSession],
  )

  const signInWithToken = useCallback<AuthContextValue['signInWithToken']>(
    async (token) => {
      setIsBusy(true)
      try {
        const next = await sessionFromToken(token)
        // Any current session ends first — also one for the same account:
        // its stored password would otherwise "renew" the token session, and
        // for another account, renew it straight back into the old one.
        const current = sessionRef.current
        if (current !== null) {
          endSession({ keepLastLeague: current.user.id === next.user.id })
        }
        // No credentials, and no `saveLastEmail`: there is no password to go
        // with that address. Cleared even without a session, so stray
        // credentials can never be paired with this token.
        clearCredentials()
        setIsRemembered(false)
        setSessionEnd(null)
        applySession(next)
      } finally {
        setIsBusy(false)
      }
    },
    [applySession, endSession],
  )

  /* ---------------------------------------------------------------------- */
  /* Silent renewal                                                          */
  /* ---------------------------------------------------------------------- */

  // Concurrent auth failures must produce one login call, not one per request.
  const renewalInFlight = useRef<Promise<string | null> | null>(null)

  const renewSession = useCallback(async (): Promise<string | null> => {
    if (renewalInFlight.current) return renewalInFlight.current

    const current = sessionRef.current
    if (current === null) return null
    // Whatever comes back only applies to the session it was started for: a
    // sign-in in the meantime must not be undone by an old answer.
    const stillCurrent = () => sessionRef.current?.token === current.token

    const credentials = loadCredentials()
    // Settled here, not inside the attempt below: an attempt that finished
    // without awaiting would clear `renewalInFlight` before it was set.
    if (!credentials && isExpired(current.expiresAt)) {
      expireSession()
      return null
    }

    const attempt = credentials
      ? (async () => {
          setIsBusy(true)
          try {
            const next = await login(credentials.email, credentials.password)
            if (!stillCurrent()) return null
            applySession(next)
            return next.token
          } catch (error) {
            // Credentials that the server rejects (the password was changed)
            // will never start working, so stop retrying and send the user to
            // the login screen. A network blip or a Kickbase outage, on the
            // other hand, keeps the session intact.
            if (
              error instanceof ApiError &&
              error.isPermanent &&
              stillCurrent()
            )
              expireSession()
            return null
          } finally {
            setIsBusy(false)
            renewalInFlight.current = null
          }
        })()
      : (async () => {
          // A token session: nothing to renew with. But a 403 is not proof
          // the token is dead — Kickbase also uses it for a resource this
          // account may not see — so ask the server about the token itself
          // before ending a session that may be fine.
          try {
            try {
              // `retriedAfterReauth`, so its own 403 cannot recurse into here.
              await get(endpoints.user.me, {
                meta: { retriedAfterReauth: true },
              })
            } catch (error) {
              if (
                error instanceof ApiError &&
                error.isUnauthenticated &&
                stillCurrent()
              )
                expireSession()
            }
            // Alive, or unknown (offline, 5xx): keep the session, and let the
            // original request fail as an ordinary error.
            return null
          } finally {
            renewalInFlight.current = null
          }
        })()

    renewalInFlight.current = attempt
    return attempt
  }, [applySession, expireSession])

  // Reactive path: an authenticated 403 (or 401) gets one renewal + one retry.
  useEffect(() => {
    setReauthHandler(renewSession)
    return () => {
      setReauthHandler(null)
    }
  }, [renewSession])

  // Proactive path: renew shortly before the token dies, and whenever the user
  // returns to a tab that has been sitting in the background for days.
  useEffect(() => {
    if (!session) return

    let timer: number | undefined

    const check = () => {
      if (!isRemembered) {
        // A token session cannot be renewed; end it the moment it dies, so
        // an open tab does not wait for its next request to find out.
        const delay = session.expiresAt - EXPIRY_SKEW_MS - Date.now()
        if (delay <= 0) {
          expireSession()
          return
        }
        // Capped and re-checked rather than trusted: past the cap, setTimeout
        // would fire at once.
        timer = window.setTimeout(check, Math.min(delay, MAX_TIMEOUT_MS))
        return
      }
      if (shouldRefreshNow(session.expiresAt)) {
        void renewSession()
        return
      }
      const delay = session.expiresAt - REFRESH_LEAD_MS - Date.now()
      timer = window.setTimeout(
        () => {
          void renewSession()
        },
        Math.max(delay, 1000),
      )
    }

    const onWake = () => {
      if (document.visibilityState !== 'visible') return
      // A dead token with no way to renew it means the session is over.
      if (isExpired(session.expiresAt) && !isRemembered) {
        expireSession()
        return
      }
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
      check()
    }

    check()
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)

    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('online', onWake)
    }
  }, [session, isRemembered, renewSession, expireSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isBusy,
      expiresAt: session?.expiresAt ?? null,
      isRemembered,
      sessionEnd,
      signIn,
      signUp,
      signInWithToken,
      signOut,
    }),
    [
      session,
      isBusy,
      isRemembered,
      sessionEnd,
      signIn,
      signUp,
      signInWithToken,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** The longest delay `setTimeout` takes (~24.8 days); past it, it fires at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1

/**
 * The persisted session, read during the first render. A dead token is only
 * worth keeping if stored credentials can silently replace it; otherwise the
 * session is over, and the reason is kept for the login page.
 */
function hydrate(): {
  session: StoredSession | null
  sessionEnd: 'expired' | null
} {
  const stored = loadSession()
  if (!stored) return { session: null, sessionEnd: null }
  if (isExpired(stored.expiresAt) && !hasStoredCredentials()) {
    clearSession()
    return { session: null, sessionEnd: 'expired' }
  }
  return { session: stored, sessionEnd: null }
}
