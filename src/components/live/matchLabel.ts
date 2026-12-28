import type { MatchdayFixture } from '@/api/models'

/**
 * `BVB–FCB` for a match, home first, off the matchday's fixtures — the label
 * the [live log](./LiveLog.tsx)'s whistle rows carry.
 *
 * Shared by the [duel's](../duels/DuelLiveTab.tsx) and the
 * [manager matchday's](../manager/ManagerLiveTab.tsx) Live tabs, which both
 * hold the fixtures keyed by club rather than by match. Each club's entry names
 * its **opponent**, so the away entry is where the home club's symbol is read.
 *
 * `undefined` until both sides of the match are found.
 */
export function matchLabelOf(
  fixtures: ReadonlyMap<string, MatchdayFixture> | undefined,
  matchId: string,
): string | undefined {
  let home: string | undefined
  let away: string | undefined
  for (const fixture of fixtures?.values() ?? []) {
    if (fixture.matchId !== matchId) continue
    if (fixture.isHome) away = fixture.opponentSymbol
    else home = fixture.opponentSymbol
  }
  return home === undefined || away === undefined
    ? undefined
    : `${home}–${away}`
}
