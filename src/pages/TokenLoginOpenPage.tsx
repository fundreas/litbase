import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

import { ApiError } from '@/api/errors'
import { TokenSessionError } from '@/auth/authApi'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { parseTokenHash } from '@/lib/tokenLogin/link'

type State =
  | { kind: 'working' }
  | { kind: 'missing' }
  | { kind: 'refused' }
  | { kind: 'failed'; message: string }

/**
 * Where the bookmarklet lands: `/token-login/open#t=<Kickbase token>`.
 * See docs/pages/token-login.md.
 *
 * The token is in the address bar, so the order matters:
 *
 *  1. it is read **during the first render**, in a `useState` initializer —
 *     under StrictMode effects run twice, and the second run must not find
 *     the fragment already gone and conclude there was none;
 *  2. the first effect strips it from the address bar and the history entry
 *     before any request, keeping `history.state`, where react-router keeps
 *     its own key;
 *  3. a ref makes sure the sign-in starts exactly once;
 *  4. on success the page replaces itself with `/`, so back does not return
 *     here.
 *
 * Not behind `RedirectIfAuthenticated`: a signed-in user who runs the
 * bookmarklet must end up in the account the token names. The token is never
 * logged, never shown, and only stored once `/v4/user/me` has accepted it.
 */
export function TokenLoginOpenPage() {
  const { signInWithToken } = useAuth()
  const navigate = useNavigate()

  const [token] = useState(() => parseTokenHash(window.location.hash))
  const [state, setState] = useState<State>(() =>
    token === null ? { kind: 'missing' } : { kind: 'working' },
  )
  const started = useRef(false)

  const attempt = useCallback(
    async (value: string) => {
      setState({ kind: 'working' })
      try {
        await signInWithToken(value)
        await navigate('/', { replace: true })
      } catch (caught) {
        // A token the server refuses, or one already past its expiry, will
        // not start working: only a fresh run of the bookmark helps. Anything
        // else — offline, Kickbase down — is worth a retry with the same token.
        if (
          caught instanceof TokenSessionError ||
          (caught instanceof ApiError && caught.isPermanent)
        ) {
          setState({ kind: 'refused' })
        } else {
          setState({
            kind: 'failed',
            message:
              caught instanceof ApiError
                ? caught.message
                : 'Anmeldung fehlgeschlagen.',
          })
        }
      }
    },
    [signInWithToken, navigate],
  )

  useEffect(() => {
    // `window.location`, not the router's: the path has to keep the base
    // the app is served under.
    if (window.location.hash !== '') {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      )
    }
    // The ref, not the dependencies, is what makes this run once.
    if (token === null || started.current) return
    started.current = true
    void attempt(token)
  }, [token, attempt])

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          lit<span className="text-accent">base</span>
        </h1>

        {state.kind === 'working' && (
          <>
            <Spinner size={28} className="text-muted" />
            <Message>Anmeldung läuft …</Message>
          </>
        )}

        {state.kind === 'missing' && (
          <>
            <Message>Hier fehlt das Token.</Message>
            <Links />
          </>
        )}

        {state.kind === 'refused' && (
          <>
            <Message>
              Dieses Token ist abgelaufen oder ungültig. Melde dich bei Kickbase
              neu an und starte das Lesezeichen noch einmal.
            </Message>
            <Links />
          </>
        )}

        {state.kind === 'failed' && token !== null && (
          <>
            <p
              role="alert"
              className="w-full rounded-xl border border-negative/30 bg-negative/10 px-3 py-2.5 text-sm text-negative"
            >
              {state.message}
            </p>
            <Button
              fullWidth
              onClick={() => {
                void attempt(token)
              }}
            >
              Erneut versuchen
            </Button>
            <Links />
          </>
        )}
      </div>
    </div>
  )
}

function Message({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted">{children}</p>
}

function Links() {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <Link
        to="/token-login"
        className="font-semibold text-accent underline-offset-4 hover:underline"
      >
        So funktioniert das Lesezeichen
      </Link>
      <Link
        to="/login"
        className="font-semibold text-accent underline-offset-4 hover:underline"
      >
        Zur Anmeldung
      </Link>
    </div>
  )
}
