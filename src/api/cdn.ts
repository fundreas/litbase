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

/*
 * There is no portrait-from-an-id, and the one that looked like one is dead.
 *
 * `playerPortraitUrl` lived here until 2026-12-02: the CDN keeps a pool keyed
 * by the player id, `pool/playersbig/{pi}.png`, and the two sources that name
 * players without picturing them — the pointcast
 * [ranking](./hooks/usePlayerRanking.ts) and
 * [expected lineup](../components/lineup/ExpectedLineupPitch.tsx) — guessed it.
 *
 * **The pool stopped being written in 2024.** Probed over the season's best
 * hundred: 21 have no file at all, and of the 79 that do, 72 were last
 * modified in 2024, three in 2022 and four in 2025. Nothing since. The hashed
 * `pim` the API serves for those same hundred was re-cut in July–September
 * 2026, every one of them — so the guess was drawing kits two to four seasons
 * old, and old clubs for anyone who had moved, next to a market and a Kader
 * showing the current ones. A doc comment here asserted the opposite from
 * 2026-10-03; it was the right observation read backwards.
 *
 * Both callers now take faces from the clubs' squads instead — see
 * [`usePlayerPortraits`](./hooks/usePlayerPortraits.ts) — and a player no club
 * lists falls back to initials rather than to a four-year-old photograph.
 * Nothing in the app derives an image from an id any more, and nothing should:
 * `pim` is content-hashed and only a payload can hand it over.
 */
