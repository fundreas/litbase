/** Typed, validated access to the Vite env. Import this, not `import.meta.env`. */

const DEFAULT_API_BASE_URL = 'https://api.kickbase.com'
const DEFAULT_CDN_BASE_URL = 'https://kickbase.b-cdn.net'

/**
 * The market-value forecast API — a static JSON tree on GitHub Pages, written
 * nightly by [litbase-foresight](https://github.com/fundreas/litbase-foresight)
 * after Kickbase recalculates market values. Not Kickbase, no token, CORS open
 * to anyone; see `usePlayerForecast`.
 */
const DEFAULT_FORECAST_BASE_URL = 'https://fundreas.github.io/litbase-foresight'

/**
 * The expected-points API — a second static JSON tree on GitHub Pages, written
 * nightly by [litbase-pointcast](https://github.com/fundreas/litbase-pointcast):
 * one file per matchday holding every player's predicted Kickbase points. Not
 * Kickbase, no token, CORS open to anyone; see `usePointcast`.
 */
const DEFAULT_POINTCAST_BASE_URL =
  'https://fundreas.github.io/litbase-pointcast'

/** Vite mode of the live-simulation profile — `npm run dev:live`. */
const LIVE_MODE = 'live'

/** The path the CORS proxy answers Kickbase's REST API on. */
const API_PROXY_PREFIX = '/kb-api'

/** …and the sibling it answers the image CDN on. */
const CDN_PROXY_PREFIX = '/kb-cdn'

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

/**
 * **Where the card exporter fetches images from**, which is not where the app
 * shows them.
 *
 * `kickbase.b-cdn.net` sends no `Access-Control-Allow-Origin` (verified
 * 2026-12-04). That costs nothing while an `<img>` is merely on screen, and it
 * is fatal the moment a card is turned into a PNG: the fetch is refused and an
 * image drawn from it taints the canvas. So the
 * [share button](../components/dritte/ShareButton.tsx) — and nothing else —
 * reads its portraits through `/kb-cdn/` on our own proxy, which forwards to
 * the CDN and does send the header. Normal traffic keeps going straight to the
 * CDN, so the proxy never carries a megabyte it does not have to.
 *
 * The default is **derived**, because in practice there is exactly one proxy
 * and it serves both prefixes: if the API base ends in `/kb-api`, the CDN one
 * is the same host with `/kb-cdn` instead. `VITE_CDN_EXPORT_BASE_URL`
 * overrides that for the case where it is not true. With neither — the
 * defaults, or a `VITE_API_BASE_URL` pointing somewhere else — it falls back
 * to the CDN itself, where the export will fail its fetches and every face
 * falls back to its initials rather than the card failing to render.
 */
export function resolveCdnExportBaseUrl({
  explicit,
  apiBaseUrl,
  cdnBaseUrl,
}: {
  explicit?: string
  apiBaseUrl: string
  cdnBaseUrl: string
}): string {
  if (explicit !== undefined && explicit !== '') {
    return trimTrailingSlash(explicit)
  }
  if (apiBaseUrl.endsWith(API_PROXY_PREFIX)) {
    return apiBaseUrl.slice(0, -API_PROXY_PREFIX.length) + CDN_PROXY_PREFIX
  }
  return cdnBaseUrl
}

/**
 * The development profile's knobs, or `undefined` in a production build.
 *
 * Raw strings, deliberately: this module's job is to *read* the env, and what
 * `+36h` or a matchday number means belongs to [`clock`](./clock.ts) and
 * [`simulation`](../dev/simulation.ts) respectively. Everything is optional —
 * `npm run dev` sets none of it and behaves exactly as it always has.
 *
 * The gate is `import.meta.env.DEV`, so none of this can be switched on in a
 * deployed build no matter what variables the environment carries.
 */
function readDevProfile() {
  if (!import.meta.env.DEV) return undefined

  return {
    /**
     * Started with `npm run dev:live`, which is nothing but `--mode live`.
     *
     * On its own it turns the [simulation](../dev/simulation.ts) on with its
     * defaults, so the profile needs no env file to work — and none is
     * committed, since `.gitignore` (rightly) treats every `.env*` as a
     * secret. Override any of the three below to tune it.
     */
    isLiveProfile: import.meta.env.MODE === LIVE_MODE,
    /** `VITE_SIMULATE_MATCHDAY` — which matchday to replay as if it were live. */
    matchday: import.meta.env.VITE_SIMULATE_MATCHDAY,
    /** `VITE_SIMULATE_MINUTE` — how far into that matchday to start. */
    minute: import.meta.env.VITE_SIMULATE_MINUTE,
    /**
     * `VITE_NOW` — move the clock and change nothing else.
     *
     * Either an absolute instant (`2026-08-29T15:45:00Z`) or an offset from
     * the real one (`+36h`, `-90m`, `+2d`). Useful without the rest of the
     * simulation when the question is only "what does this look like at
     * kick-off?"; see [`clock`](./clock.ts).
     */
    now: import.meta.env.VITE_NOW,
  }
}

const apiBaseUrl = trimTrailingSlash(
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
)

const cdnBaseUrl = trimTrailingSlash(
  import.meta.env.VITE_CDN_BASE_URL || DEFAULT_CDN_BASE_URL,
)

export const env = {
  apiBaseUrl,
  cdnBaseUrl,
  /** `VITE_CDN_EXPORT_BASE_URL` — see {@link resolveCdnExportBaseUrl}. */
  cdnExportBaseUrl: resolveCdnExportBaseUrl({
    explicit: import.meta.env.VITE_CDN_EXPORT_BASE_URL,
    apiBaseUrl,
    cdnBaseUrl,
  }),
  forecastBaseUrl: trimTrailingSlash(
    import.meta.env.VITE_FORECAST_BASE_URL || DEFAULT_FORECAST_BASE_URL,
  ),
  pointcastBaseUrl: trimTrailingSlash(
    import.meta.env.VITE_POINTCAST_BASE_URL || DEFAULT_POINTCAST_BASE_URL,
  ),
  isDev: import.meta.env.DEV,
  devProfile: readDevProfile(),
} as const
