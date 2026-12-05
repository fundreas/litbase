import {
  byMatchdayPoints,
  type DuelPlayer,
  type DuelRoster,
  type MatchdayMatch,
} from '@/api/models'
import type { ClubClash, ClubStack, Pair } from '@/lib/duelCompare/types'

/**
 * **Where the two elevens actually meet** — the Bundesliga matches both
 * managers have players in, and the clubs each of them has stacked.
 *
 * A duel is two teams of players who mostly never meet: twenty-two names
 * spread over nine fixtures, scoring independently. The exception is the one
 * thing worth finding — a match where *his* defence is playing *my* striker,
 * where one goal moves both scorelines at once. Nothing else in the app says
 * which fixture that is.
 *
 * Both functions read only the fielded eleven. A bench player's club is not a
 * clash with anything: he cannot score either way.
 */

/**
 * The matches both managers field somebody in, kick-off first.
 *
 * Grouped by `matchId`, which is the fixture's own identity and is already on
 * every player's fixture — so this costs no request and cannot disagree with
 * the crest a row draws. A match only one manager is in is not a clash and is
 * left out; that is most of them.
 *
 * `match` is the fixture out of the matchday's own list, which is where the
 * two clubs' names and crests come from. It is absent only while the schedule
 * is still loading, and the card then names the match by its players alone.
 */
export function clubClashes(
  rosters: Pair<DuelRoster>,
  matches: readonly MatchdayMatch[] | undefined,
): ClubClash[] {
  const byMatchId = new Map(
    (matches ?? []).map((match) => [match.matchId, match]),
  )

  const sides = rosters.map((roster) => group(roster.lineup)) as Pair<
    Map<string, DuelPlayer[]>
  >

  const clashes: ClubClash[] = []

  for (const [matchId, left] of sides[0]) {
    const right = sides[1].get(matchId)
    if (right === undefined) continue

    const clash: ClubClash = {
      matchId,
      players: [
        [...left].sort(byMatchdayPoints),
        [...right].sort(byMatchdayPoints),
      ],
    }

    const match = byMatchId.get(matchId)
    if (match !== undefined) {
      clash.match = {
        home: match.home,
        away: match.away,
        kickoff: match.kickoff,
      }
    }

    clashes.push(clash)
  }

  return clashes.sort(byKickoff)
}

function group(players: readonly DuelPlayer[]): Map<string, DuelPlayer[]> {
  const byMatchId = new Map<string, DuelPlayer[]>()
  for (const player of players) {
    const matchId = player.fixture?.matchId
    if (matchId === undefined) continue
    const bucket = byMatchId.get(matchId)
    if (bucket === undefined) byMatchId.set(matchId, [player])
    else bucket.push(player)
  }
  return byMatchId
}

/**
 * Kick-off first, and a clash with no fixture on hand goes last — it has
 * nothing to sort by, and inventing an order for it would move it about as
 * the schedule lands.
 */
function byKickoff(a: ClubClash, b: ClubClash): number {
  const left = a.match?.kickoff
  const right = b.match?.kickoff
  if (left === undefined && right === undefined) {
    return a.matchId.localeCompare(b.matchId)
  }
  if (left === undefined) return 1
  if (right === undefined) return -1
  return left.localeCompare(right) || a.matchId.localeCompare(b.matchId)
}

/**
 * **How many of the eleven come out of one club**, biggest stack first, and
 * only where there is more than one: a single player from a club is not a
 * stack, it is a squad.
 *
 * The club is named from the matchday's fixtures — a player's own crest is not
 * on his row, but the match he is in names both clubs, and his `teamId` picks
 * the right half of it. A club the fixture list cannot resolve keeps its id
 * and is drawn without a crest rather than dropped.
 */
export function clubStacks(
  roster: DuelRoster,
  matches: readonly MatchdayMatch[] | undefined,
): ClubStack[] {
  const teams = new Map(
    (matches ?? []).flatMap((match) => [
      [match.home.id, match.home] as const,
      [match.away.id, match.away] as const,
    ]),
  )

  const counts = new Map<string, number>()
  for (const player of roster.lineup) {
    counts.set(player.teamId, (counts.get(player.teamId) ?? 0) + 1)
  }

  return [...counts]
    .filter(([, count]) => count > 1)
    .map(([teamId, count]) => {
      const stack: ClubStack = { teamId, count }
      const team = teams.get(teamId)
      if (team !== undefined) stack.team = team
      return stack
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        (a.team?.symbol ?? a.teamId).localeCompare(b.team?.symbol ?? b.teamId),
    )
}
