/**
 * The page the bookmarklet opens:
 * `https://<host>/<base>token-login/open#t=<Kickbase token>`.
 *
 * The token rides in the **fragment**, never the query string: a browser does
 * not send the fragment to any server, so it reaches neither nginx's access
 * log nor the proxy. See docs/pages/token-login.md.
 */

/** The route the bookmarklet lands on, relative to the app's base. */
export const OPEN_PATH = 'token-login/open'

/**
 * The absolute landing URL, without a fragment. `base` is Vite's `BASE_URL`
 * (`/` locally, `/litbase/` on Pages), so the link carries the prefix the app
 * is served under.
 */
export function buildOpenUrl({
  origin,
  base,
}: {
  origin: string
  base: string
}): string {
  const prefix = base.endsWith('/') ? base : `${base}/`
  return new URL(`${prefix}${OPEN_PATH}`, origin).toString()
}

/** Three non-empty base64url parts, dot-separated: the shape of a JWT. */
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

/**
 * The token in a `#t=<token>` fragment (the `#` is optional), URL-decoded, or
 * `null` when there is none or it does not look like a JWT.
 */
export function parseTokenHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const value = new URLSearchParams(raw).get('t')
  if (value === null) return null
  // URLSearchParams already percent-decodes, and turns `+` into a space —
  // which a base64url JWT never contains, so the shape check catches it.
  return JWT_SHAPE.test(value) ? value : null
}
