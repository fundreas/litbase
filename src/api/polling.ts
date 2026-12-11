/**
 * How often the app re-reads things that change **while a match is being
 * played**.
 *
 * One module because this is a policy, not an implementation detail of any one
 * hook: five hooks had their own `LIVE_POLL_MS = 60_000` and changing the feel
 * of a live matchday meant changing all five and hoping none was missed.
 */

/**
 * The live rate: **ten seconds.**
 *
 * A minute was too slow to be worth watching. A goal in the 63rd minute could
 * sit unreported until the 64th, and points that arrive in a lump every sixty
 * seconds read as a page that has stalled rather than one that is following a
 * match. Ten seconds is short enough that the number under a portrait moves
 * while you are looking at it.
 *
 * It is charged **per running subject**, and callers already narrow that as far
 * as it goes:
 *
 *  - [`useLiveMatches`](./hooks/useLiveMatches.ts) — per match, and only ones
 *    that have kicked off and are not over.
 *  - [`useMatchDetails`](./hooks/useMatchDetails.ts) — the one match on screen.
 *  - [`useMatchdayPoints`](./hooks/useMatchdayPoints.ts) — per player, and only
 *    those whose own club match is under way. This is the expensive one: a
 *    full fixture's thirty-six players cost thirty-six requests a tick, so a
 *    match page open on the lineup tab is the heaviest thing the app does. It
 *    is bounded by the players actually playing, it stops dead at the final
 *    whistle, and it pauses whenever the tab is not focused.
 *
 * Nothing polls at this rate outside a running match, which is the whole point
 * of gating it per subject rather than per page.
 */
export const LIVE_POLL_MS = 10_000

/** The fastest {@link livePollMs} goes, however fast a replay runs. */
const MIN_LIVE_POLL_MS = 1000

let livePollDivisor: () => number = () => 1

/**
 * Dev seam for the [time machine](../dev/timeMachine/index.ts): while it
 * replays a matchday from its raw cache it divides the live rate by the clock
 * speed, so a 10× replay still moves smoothly — and costs Kickbase nothing,
 * because every one of those polls is answered from the cache. Never set in a
 * build.
 */
export function setLivePollDivisor(divisor: () => number): void {
  livePollDivisor = divisor
}

/**
 * The live rate to poll at **now**: {@link LIVE_POLL_MS}, or less during a
 * cached fast replay — never under a second.
 */
export function livePollMs(): number {
  const divisor = livePollDivisor()
  if (!(divisor > 1)) return LIVE_POLL_MS
  return Math.max(MIN_LIVE_POLL_MS, Math.round(LIVE_POLL_MS / divisor))
}

/**
 * The rate for the **season fixture list**, which stays at a minute.
 *
 * Deliberately not the live rate. That payload is the whole season in one
 * response and the only thing in it that moves during a matchday is `st`, the
 * flag that says a match is over — so it is worth re-reading around the final
 * whistle and worth nothing in between. Polling a season every ten seconds to
 * learn a boolean would be the app's largest response fetched for its smallest
 * fact.
 *
 * The live score deliberately does not come from there — see
 * [`useLiveMatches`](./hooks/useLiveMatches.ts).
 */
export const MATCHDAY_STATE_POLL_MS = 60_000

/**
 * {@link MATCHDAY_STATE_POLL_MS} **now** — shortened, like {@link livePollMs},
 * during a cached fast replay, where a minute of real time is an hour of
 * matchday and a final whistle would otherwise land long after the fact.
 */
export function matchdayStatePollMs(): number {
  const divisor = livePollDivisor()
  if (!(divisor > 1)) return MATCHDAY_STATE_POLL_MS
  return Math.max(
    MIN_LIVE_POLL_MS,
    Math.round(MATCHDAY_STATE_POLL_MS / divisor),
  )
}
