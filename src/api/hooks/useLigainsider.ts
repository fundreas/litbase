import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { qk } from '@/api/queryKeys'

/**
 * Where every Bundesliga player and club lives on ligainsider.de, by Kickbase
 * id — each value an absolute URL.
 */
export interface LigainsiderIndex {
  /**
   * `https://www.ligainsider.de` — **the site**, not the proxy.
   *
   * Every link the app offers a reader is built from this: an article opens on
   * ligainsider.de itself, where it has its comments, its pictures and its
   * stylesheet. The proxy exists only so the app can *read* those pages; it is
   * not an address anybody should land on.
   */
  baseUrl: string
  /** Kickbase player id → the player's page, which carries his news. */
  playerUrl: Map<string, string>
  /** Kickbase club id → the club's news page. */
  teamUrl: Map<string, string>
  /**
   * The same two, as **site-relative paths** with a leading and a trailing
   * slash: `/michael-olise_37170/`, `/fc-bayern-muenchen/1/verein/news/`.
   *
   * What the [news pages](../../lib/ligainsider/news.ts) are fetched by. A
   * path rather than a URL because the two hosts differ only in front of it,
   * and because that is the form ligainsider's own pagination writes — so
   * following it to page two needs no splicing.
   */
  playerPath: Map<string, string>
  teamPath: Map<string, string>
}

/** `public/ligainsider.json`, as `scripts/ligainsider/build.mjs` writes it. */
interface LigainsiderWireFile {
  baseUrl?: unknown
  teams?: unknown
  players?: unknown
}

/**
 * The file ships with the app, under the same base path as `index.html`, so
 * on Pages that is `/litbase/ligainsider.json` and in dev it is at the root.
 */
const LIGAINSIDER_FILE = `${import.meta.env.BASE_URL}ligainsider.json`

/**
 * **Which ligainsider page is which Kickbase player or club.**
 *
 * ligainsider.de carries the news this app has no source for — injuries,
 * line-up hints, transfer talk — and whether the app reads it or merely links
 * to it, the first thing it needs is which of ligainsider's pages is which
 * Kickbase id. (Reading it needs one more thing, a proxy, because ligainsider
 * sends no CORS headers: `VITE_LIGAINSIDER_BASE_URL`, see
 * [`useLigainsiderNews`](./useLigainsiderNews.ts).)
 *
 * That table is a static file built by
 * `npm run ligainsider` (see [the docs](../../../docs/ligainsider.md)), which
 * pairs the two sites by name within club, and this hook reads it once per
 * session.
 *
 * **A missing or malformed file resolves to `null`, not an error.** The link is
 * an extra on pages that are complete without it; nothing should fail or retry
 * because the file was not deployed. The same handling, and the same reason
 * for calling `fetch` rather than the axios instance, as
 * [`usePointcast`](./usePointcast.ts).
 */
export function useLigainsider(): UseQueryResult<LigainsiderIndex | null> {
  return useQuery({
    queryKey: qk.ligainsider,
    // The file changes only with a deploy, and a deploy changes the app's own
    // asset hashes too — a session never needs to ask twice.
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const response = await fetch(LIGAINSIDER_FILE)
      if (!response.ok) return null
      // The dev server and the SPA fallback both answer an unknown path with
      // `index.html` and a 200 — the content type is what tells them apart.
      if (
        !(response.headers.get('content-type') ?? '').includes(
          'application/json',
        )
      ) {
        return null
      }

      const file = (await response.json()) as LigainsiderWireFile
      if (file === null || typeof file !== 'object') return null
      if (typeof file.baseUrl !== 'string') return null

      const baseUrl = trimTrailingSlash(file.baseUrl)
      const playerPath = pathsByKickbaseId(file.players, '')
      const teamPath = pathsByKickbaseId(file.teams, 'verein/news/')

      return {
        baseUrl,
        playerPath,
        teamPath,
        playerUrl: absolute(baseUrl, playerPath),
        teamUrl: absolute(baseUrl, teamPath),
      } satisfies LigainsiderIndex
    },
  })
}

/** `https://www.ligainsider.de/` → `https://www.ligainsider.de`. */
function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

/**
 * One section of the file as a map of site-relative paths.
 *
 * Each entry is `{ "path": "michael-olise_37170" }` or
 * `{ "path": "fc-bayern-muenchen/1" }`; the suffix is what hangs off the club
 * path to reach its news (a player's page carries his news itself). Both ends
 * get a slash, so a path is a thing that can be appended to a base URL and
 * compared with what ligainsider's own pagination writes.
 */
function pathsByKickbaseId(
  section: unknown,
  suffix: string,
): Map<string, string> {
  const paths = new Map<string, string>()
  if (section === null || typeof section !== 'object') return paths

  for (const [kickbaseId, entry] of Object.entries(section)) {
    const path = (entry as { path?: unknown } | null)?.path
    if (typeof path !== 'string' || path === '') continue
    paths.set(kickbaseId, `/${path}/${suffix}`)
  }
  return paths
}

/** The same map, with the site in front of every path. */
function absolute(
  baseUrl: string,
  paths: Map<string, string>,
): Map<string, string> {
  return new Map(
    Array.from(paths, ([id, path]) => [id, `${baseUrl}${path}`] as const),
  )
}
