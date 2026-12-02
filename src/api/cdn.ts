import { env } from '@/lib/env'

/**
 * Resolve a Kickbase image reference to a usable URL.
 *
 * The API is inconsistent: some payloads carry absolute URLs (`profile` on the
 * login user), most carry CDN-relative paths (`content/file/….png`,
 * `user/….jpeg`). This handles both and returns `undefined` for empty values
 * so callers can fall back to initials or a placeholder.
 */
export function cdnUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  return `${env.cdnBaseUrl}/${path.replace(/^\/+/, '')}`
}

/**
 * A player's portrait **from his id alone**, for the one source that names
 * players without picturing them.
 *
 * Kickbase's payloads carry a content-hashed path (`content/file/….png`) and
 * nothing derives it from the id — but the CDN also keeps a pool keyed by the
 * id itself, the same convention the activity feed's `prurl`
 * (`pool/players/{pi}.jpg`) already shows. `pool/playersbig/{pi}.png` is a
 * 1100×800 cutout in the shape the app draws everywhere else.
 *
 * ## It is not current, and the comment here used to say it was
 *
 * Claimed from 2026-10-03: that the pool answered the *current* season's kit
 * where a hashed path taken from an older payload answered a two-season-old
 * one. That was the wrong conclusion from the right observation — the two
 * images did differ, and the pool's was simply the older of the two.
 *
 * **The pool is frozen.** Re-probed 2026-12-02 against the season's best
 * hundred players: of the 79 who have a file at all, 72 were last modified in
 * 2024, three in 2022 and four in 2025 — not one since. The hashed `pim` the
 * API serves for those same hundred was re-cut in July–September 2026, every
 * one of them. So this answers kits two to four seasons old, and old clubs for
 * anyone who has moved since.
 *
 * **It is also incomplete**: 21 of that hundred 403. Recently added players
 * are the ones missing, which is the same gap found in 2026-10 and the reason
 * every caller has to be able to fall back —
 * [`Avatar`](../components/ui/Avatar.tsx) does, to initials.
 *
 * ## So only reach for it where there is genuinely nothing else
 *
 * The [Rangliste](./hooks/usePlayerRanking.ts) used to and no longer does: it
 * fills faces in from the clubs' squads instead, which are current and cost
 * eighteen requests for the whole Bundesliga — see
 * [`usePlayerPortraits`](./hooks/usePlayerPortraits.ts). The expected lineup
 * still does, and inherits the staleness; the same fix would serve it.
 *
 * A path the API served is the authority. This is the guess, and a dated one.
 */
export function playerPortraitUrl(playerId: string): string {
  return `${env.cdnBaseUrl}/pool/playersbig/${playerId}.png`
}
