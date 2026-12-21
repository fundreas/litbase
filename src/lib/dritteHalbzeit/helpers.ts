import {
  FORMATIONS,
  LINEUP_SIZE,
  PENALTY_PER_EMPTY_SLOT,
  type Formation,
} from '@/lib/lineup'
import {
  bucketOf,
  type EventCategory,
  type PointBucket,
} from '@/lib/dritteHalbzeit/events'
import type {
  Face,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'
import { moneyShort, points as formatPoints } from '@/lib/format'
import {
  compareTable,
  tablePlacements,
  tablePoints,
  tablePointsLabel,
  type TableManager,
} from '@/lib/story/standings'

/**
 * The small, shared questions every
 * [page builder](./pages.ts) asks of the raw matchday — who took part, what a
 * squad scored, how many of a thing happened.
 *
 * They live apart from the builders so that the builders read as the insight
 * they are and not as the loop underneath, and so a rule that matters to more
 * than one page — *only fielded players count* above all — is stated once.
 */

/**
 * **Managers who actually played this matchday.**
 *
 * A league has members who joined mid-season and members who sat the weekend
 * out, and a ranking that lists them on nought points as if that were a result
 * is the fastest way to make a report look broken. Having fielded anybody is
 * the test rather than having scored: an eleven that scored nothing is a
 * result, an empty squad is an absence.
 */
export function activeManagers(input: ReportInput): ReportManager[] {
  return input.managers.filter((manager) => {
    const squad = input.squads.get(manager.id)
    return (squad?.fielded.length ?? 0) > 0
  })
}

/** The eleven a manager fielded — empty for a manager who did not turn up. */
export function fieldedOf(
  input: ReportInput,
  managerId: string,
): ReportPlayer[] {
  return input.squads.get(managerId)?.fielded ?? []
}

/** The players a manager left out. */
export function benchOf(input: ReportInput, managerId: string): ReportPlayer[] {
  return input.squads.get(managerId)?.bench ?? []
}

/** Every player anybody held on the matchday, fielded and benched. */
export function allPlayers(input: ReportInput): ReportPlayer[] {
  return [...input.squads.values()].flatMap((squad) => [
    ...squad.fielded,
    ...squad.bench,
  ])
}

/**
 * Every **fielded** player in the league.
 *
 * The rule the whole event half of the report rests on: a benched player's
 * yellow card did not happen *to his manager*. Decided with Andreas and
 * applied without exception, so a tally and the points it explains can never
 * disagree.
 */
export function allFielded(input: ReportInput): ReportPlayer[] {
  return [...input.squads.values()].flatMap((squad) => squad.fielded)
}

/** How many actions of one kind a set of players was credited with. */
export function countCategory(
  players: readonly ReportPlayer[],
  category: EventCategory,
): number {
  let total = 0
  for (const player of players) {
    for (const event of player.events) {
      if (event.category === category) total += 1
    }
  }
  return total
}

/**
 * **Goals scored**, which is two categories and not one.
 *
 * A converted penalty is its own entry in the catalogue (*Elfmeter
 * verwandelt*) and arrives **instead of** the ordinary goal entry, not beside
 * it — checked on a matchday where one player had both a goal from play and a
 * penalty, and one had only the penalty. Every page that says "Tore" means
 * both.
 */
export function goalsOf(players: readonly ReportPlayer[]): number {
  return (
    countCategory(players, 'goal') + countCategory(players, 'penaltyScored')
  )
}

/** Cards, weighted the way a reader would rank them: red 3, second yellow 2. */
export function cardWeightOf(players: readonly ReportPlayer[]): number {
  return (
    countCategory(players, 'yellow') +
    countCategory(players, 'secondYellow') * 2 +
    countCategory(players, 'red') * 3
  )
}

/**
 * **A starter who played and came home with nothing** — nought points or
 * fewer.
 *
 * *Played* is the point: a man his club never brought on also has no points,
 * but he is a [Tribünengast](./insightPages.ts), and that is a different
 * complaint. Where no breakdown came back the report cannot tell the two
 * apart, and the score alone has to do.
 */
export function isNullnummer(
  player: Pick<ReportPlayer, 'points' | 'hasBreakdown' | 'didPlay'>,
): boolean {
  return player.points <= 0 && (!player.hasBreakdown || player.didPlay)
}

/** What a manager left on the bench — positive scores only. */
export function benchPointsOf(input: ReportInput, managerId: string): number {
  return benchOf(input, managerId).reduce(
    (sum, player) => sum + Math.max(0, player.points),
    0,
  )
}

/** What those actions were worth, in points — usually a negative number. */
export function pointsFromCategory(
  players: readonly ReportPlayer[],
  category: EventCategory,
): number {
  let total = 0
  for (const player of players) {
    for (const event of player.events) {
      if (event.category === category) total += event.points
    }
  }
  return total
}

/** Did anybody's breakdown come back at all? Pages keyed on events drop out
 * when it did not, rather than reporting a league of saints. */
export function hasBreakdowns(players: readonly ReportPlayer[]): boolean {
  return players.some((player) => player.hasBreakdown)
}

/** The empty-slot penalty a manager paid: `100` per slot left open. */
export function emptySlotsOf(manager: ReportManager): number {
  return Math.max(LINEUP_SIZE - manager.fieldedCount, 0)
}

/** …and what it cost. */
export function emptySlotCostOf(manager: ReportManager): number {
  return emptySlotsOf(manager) * PENALTY_PER_EMPTY_SLOT
}

/**
 * **The best eleven that squad could have fielded**, over every formation
 * Kickbase allows.
 *
 * Brute force over the ten [formations](../lineup.ts): for each, take the
 * highest scorers at every position and keep the best total. Ten formations
 * times a sort of at most twenty players is nothing, and it is exact, which a
 * greedy pick is not — a 5-2-3 can beat a 4-4-2 on the same squad.
 *
 * Returns `undefined` when positions are unknown for the squad, which is the
 * case the API forces on a past matchday: `teamcenter` drops `pos`, so the
 * fallback is the current squad, and a player transferred away since is in
 * neither. A perfect eleven built out of guesses is worse than no page.
 *
 * **Ties go to what was actually done.** Pass the squad fielded-first and a
 * benched man level with a starter stays on the bench, because the sort is
 * stable; pass `prefer`, the formation that was played, and a formation level
 * with it on points does not replace it. Either way the perfect eleven differs
 * from the real one only where it scores more — which is what the
 * [league card](./perfekteElf.ts) marks as the story.
 */
export function perfectEleven<
  TPlayer extends Pick<ReportPlayer, 'position' | 'points'> = ReportPlayer,
>(
  squad: readonly TPlayer[],
  prefer?: Formation,
): { players: TPlayer[]; points: number; formation: Formation } | undefined {
  const known = squad.filter((player) => player.position !== undefined)
  if (known.length < LINEUP_SIZE) return undefined

  const byPosition = {
    gk: sortedByPoints(known.filter((player) => player.position === 'gk')),
    def: sortedByPoints(known.filter((player) => player.position === 'def')),
    mid: sortedByPoints(known.filter((player) => player.position === 'mid')),
    fwd: sortedByPoints(known.filter((player) => player.position === 'fwd')),
  }
  if (byPosition.gk.length === 0) return undefined

  let best:
    { players: TPlayer[]; points: number; formation: Formation } | undefined

  for (const formation of FORMATIONS) {
    if (
      byPosition.def.length < formation.def ||
      byPosition.mid.length < formation.mid ||
      byPosition.fwd.length < formation.fwd
    ) {
      continue
    }
    const players = [
      ...byPosition.gk.slice(0, 1),
      ...byPosition.def.slice(0, formation.def),
      ...byPosition.mid.slice(0, formation.mid),
      ...byPosition.fwd.slice(0, formation.fwd),
    ]
    const total = players.reduce((sum, player) => sum + player.points, 0)
    const isPreferred =
      prefer !== undefined &&
      prefer.def === formation.def &&
      prefer.mid === formation.mid &&
      prefer.fwd === formation.fwd
    if (
      best === undefined ||
      total > best.points ||
      (total === best.points && isPreferred)
    ) {
      best = { players, points: total, formation }
    }
  }

  return best
}

function sortedByPoints<TPlayer extends Pick<ReportPlayer, 'points'>>(
  players: TPlayer[],
): TPlayer[] {
  return [...players].sort((a, b) => b.points - a.points)
}

/** A manager, as a face on a page. */
export function managerFace(manager: ReportManager, sub?: string): Face {
  return {
    name: manager.name,
    image: manager.image,
    isViewer: manager.isViewer,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** A player, as a face — his club crest rather than a portrait, because the
 * crest is what the squad payload reliably carries and what reads at 40px. */
export function playerFace(
  player: ReportPlayer,
  input: ReportInput,
  sub?: string,
): Face {
  const club = input.teams.get(player.teamId)
  return {
    name: player.name,
    image: player.image ?? club?.image,
    square: player.image === undefined,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** Points per million euros of market value, or `undefined` at no value. */
export function pointsPerMillion(
  points: number,
  value: number | undefined,
): number | undefined {
  if (value === undefined || value <= 0) return undefined
  return (points / value) * 1_000_000
}

/** `12,4 Pkt/Mio.` — one decimal, because the second one is noise. */
export function perMillionLabel(value: number | undefined): string {
  if (value === undefined) return '—'
  return `${value.toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} Pkt/Mio.`
}

/** `253 Pkt`. */
export function pointsLabel(value: number): string {
  return `${formatPoints(value)} Pkt`
}

/** `4,2 Mio. €`, via the app's own formatter. */
export function moneyLabel(value: number | undefined): string {
  return value === undefined ? '—' : moneyShort(value)
}

/** The bar fraction for a row, against the biggest value in the list. */
export function barOf(value: number, max: number): number | undefined {
  if (max <= 0) return undefined
  return Math.max(0, Math.min(1, value / max))
}

/** The arithmetic mean, rounded, or `undefined` for an empty list. */
export function average(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  return Math.round(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  )
}

/* -------------------------------------------------------------------------- */
/* Timing                                                                     */
/* -------------------------------------------------------------------------- */

/** When the first half ended in this fixture; 45 where nothing said. */
function halfTimeOf(input: ReportInput, matchId: string | undefined): number {
  if (matchId === undefined) return 45
  return input.halfTimeByMatchId.get(matchId) ?? 45
}

/**
 * **What a manager's starters had scored by half-time.**
 *
 * Each player is cut at *his own* fixture's break, which is why the minute is
 * looked up per match rather than fixed at 45: added time is part of the first
 * half and it differs by a few minutes from match to match.
 *
 * Full-time awards are excluded — their minute is the whistle, not a minute of
 * play, which is what `isFullTime` on an event records.
 */
export function firstHalfPoints(input: ReportInput, managerId: string): number {
  let total = 0
  for (const player of fieldedOf(input, managerId)) {
    const break_ = halfTimeOf(input, player.matchId)
    for (const event of player.events) {
      if (event.isFullTime) continue
      if (event.minute <= break_) total += event.points
    }
  }
  return total
}

/** Points from actions after `from`, full-time awards excluded. */
export function lateePoints(
  players: readonly ReportPlayer[],
  from: number,
): number {
  let total = 0
  for (const player of players) {
    for (const event of player.events) {
      if (event.isFullTime) continue
      if (event.minute >= from) total += event.points
    }
  }
  return total
}

/* -------------------------------------------------------------------------- */
/* Anatomy                                                                    */
/* -------------------------------------------------------------------------- */

/** Every bucket's net total over a set of players — see [`bucketOf`](./events.ts). */
export function bucketTotals(
  players: readonly ReportPlayer[],
): Record<PointBucket, number> {
  const totals: Record<PointBucket, number> = {
    attack: 0,
    defence: 0,
    passing: 0,
    keeper: 0,
    bonus: 0,
    minus: 0,
  }
  for (const player of players) {
    for (const event of player.events) {
      totals[bucketOf(event.name, event.points)] += event.points
    }
  }
  return totals
}

/* -------------------------------------------------------------------------- */
/* Season                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **Where every manager finished on every matchday**, derived rather than
 * fetched.
 *
 * Kickbase serves a manager's points per matchday but not their place in it,
 * so the places are computed: group every manager's season by matchday, sort
 * that day's scores, and hand out positions with **ties sharing a place** —
 * two managers level on the best score are both first, and nobody is second.
 *
 * Returns `day → (managerId → placement)`.
 */
export function seasonPlacements(
  input: ReportInput,
): Map<number, Map<string, number>> {
  const byDay = new Map<number, Array<{ id: string; points: number }>>()
  for (const [managerId, season] of input.seasonByManagerId) {
    for (const entry of season) {
      const list = byDay.get(entry.day) ?? []
      list.push({ id: managerId, points: entry.points })
      byDay.set(entry.day, list)
    }
  }

  const result = new Map<number, Map<string, number>>()
  for (const [day, list] of byDay) {
    list.sort((left, right) => right.points - left.points)
    const places = new Map<string, number>()
    let place = 0
    let previous: number | undefined
    list.forEach((entry, index) => {
      if (previous === undefined || entry.points !== previous) {
        place = index + 1
        previous = entry.points
      }
      places.set(entry.id, place)
    })
    result.set(day, places)
  }
  return result
}

/**
 * How many matchdays in a row, counting back from `day`, this manager finished
 * at `within` or better. `0` breaks the run immediately.
 *
 * A matchday the manager has no entry for ends the run rather than being
 * skipped: they did not play it, so the streak is not still going.
 */
export function streakOf(
  placements: ReadonlyMap<number, ReadonlyMap<string, number>>,
  managerId: string,
  day: number,
  within: number,
): number {
  let run = 0
  for (let current = day; current >= 1; current -= 1) {
    const place = placements.get(current)?.get(managerId)
    if (place === undefined || place > within) break
    run += 1
  }
  return run
}

/* -------------------------------------------------------------------------- */
/* The table                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * **A manager as the table sees them** — see
 * [`compareTable`](../story/standings.ts).
 *
 * In a duel league the competition is the duel table: `hhsp` decides it and
 * Kickbase points are the tie-break. Every page of this report that talks
 * about places, gaps, leaders, neighbours or movement goes through here, so
 * the story and the [Tabelle](../../../docs/pages/ranking.md) cannot disagree.
 */
export function tableEntry(manager: ReportManager): TableManager {
  return {
    id: manager.id,
    seasonPoints: manager.seasonPoints,
    ...(manager.duel?.seasonPoints === undefined
      ? {}
      : { duelPoints: manager.duel.seasonPoints }),
  }
}

/** The same, as the table stood one matchday earlier. */
export function previousTableEntry(
  manager: ReportManager,
): TableManager | undefined {
  if (manager.previous === undefined) return undefined
  return {
    id: manager.id,
    seasonPoints: manager.previous.seasonPoints,
    ...(manager.duel?.previousSeasonPoints === undefined
      ? {}
      : { duelPoints: manager.duel.previousSeasonPoints }),
  }
}

/** The league in table order — duel points first where the league plays them. */
export function leagueTable(input: ReportInput): ReportManager[] {
  const compare = compareTable(input.isDuelMode)
  return [...input.managers].sort((left, right) =>
    compare(tableEntry(left), tableEntry(right)),
  )
}

/** Where everybody stands, ties sharing a place. */
export function leaguePlacements(input: ReportInput): Map<string, number> {
  return tablePlacements(input.managers.map(tableEntry), input.isDuelMode)
}

/** …and where everybody stood a matchday ago, for the managers who were there. */
export function previousPlacements(input: ReportInput): Map<string, number> {
  const before = input.managers
    .map(previousTableEntry)
    .filter((entry): entry is TableManager => entry !== undefined)
  return tablePlacements(before, input.isDuelMode)
}

/** The number a manager's place is bought with, in this league's currency. */
export function tableValueOf(
  input: ReportInput,
  manager: ReportManager,
): number {
  return tablePoints(tableEntry(manager), input.isDuelMode)
}

/** `3 Duellpunkte` in a duel league, `1.204 Pkt` in a classic one. */
export function tableValueLabel(input: ReportInput, value: number): string {
  return tablePointsLabel(value, input.isDuelMode)
}

/* -------------------------------------------------------------------------- */
/* Winning the matchday                                                       */
/* -------------------------------------------------------------------------- */

/**
 * **Who won this matchday**, which is not the same question in the two kinds
 * of league.
 *
 * In a classic league it is the highest score, and there is one of them. In a
 * duel league it is **winning your own pairing**, and half the field does it —
 * the highest score of the round is still an honour (*Topscorer*) but it is
 * not the headline, because it decides nothing. Decided with Andreas.
 *
 * A duel is resolved by comparing the two `mdp` values rather than by reading
 * `hhmp`, for the reason [`duelPages`](./duelPages.ts) gives: `hhmp` has one
 * value nobody has observed.
 */
export function matchdayWinners(input: ReportInput): ReportManager[] {
  const played = activeManagers(input)
  if (played.length === 0) return []

  if (input.isDuelMode) {
    const byId = new Map(input.managers.map((manager) => [manager.id, manager]))
    return played.filter((manager) => {
      const opponentId = manager.duel?.opponentId
      if (opponentId === undefined) return false
      const opponent = byId.get(opponentId)
      return opponent !== undefined && manager.points > opponent.points
    })
  }

  const best = Math.max(...played.map((manager) => manager.points))
  return played.filter((manager) => manager.points === best)
}

/** The highest score of the round, whoever it belonged to. */
export function topScorer(input: ReportInput): ReportManager | undefined {
  return activeManagers(input).reduce<ReportManager | undefined>(
    (leader, manager) =>
      leader === undefined || manager.points > leader.points ? manager : leader,
    undefined,
  )
}

/* -------------------------------------------------------------------------- */
/* Squads, in money                                                           */
/* -------------------------------------------------------------------------- */

/**
 * What a set of players was worth at kick-off, over those the value series
 * reached — `undefined` where it reached none of them, which is a squad whose
 * page has to drop out rather than report a zero.
 */
export function marketValueOf(
  players: readonly ReportPlayer[],
): number | undefined {
  const valued = players.filter(
    (player) => player.marketValue !== undefined && player.marketValue > 0,
  )
  if (valued.length === 0) return undefined
  return valued.reduce((sum, player) => sum + (player.marketValue ?? 0), 0)
}

/* -------------------------------------------------------------------------- */
/* The window between the two matchdays                                       */
/* -------------------------------------------------------------------------- */

/** How many players a manager bought and sold since the previous matchday. */
export function dealsOf(
  input: ReportInput,
  manager: ReportManager,
): { bought: number; sold: number; spent: number; earned: number } {
  const totals = { bought: 0, sold: 0, spent: 0, earned: 0 }
  for (const transfer of input.transfers) {
    // The feed names a manager by display name and sometimes resolves to an
    // id; either match is this manager, and neither alone is enough.
    const mine =
      transfer.managerId === manager.id || transfer.managerName === manager.name
    if (!mine) continue
    if (transfer.direction === 'bought') {
      totals.bought += 1
      totals.spent += transfer.price
    } else {
      totals.sold += 1
      totals.earned += transfer.price
    }
  }
  return totals
}

/**
 * **How many places of the eleven changed** between the two matchdays.
 *
 * The symmetric difference of the two lineups, halved — a swap is one change,
 * not two. A manager with no previous lineup gets `undefined`: they were not
 * in the league, and "eleven changes" would be a lie about somebody who made
 * none.
 */
export function lineupChangesOf(
  input: ReportInput,
  manager: ReportManager,
): { changes: number; inn: ReportPlayer[]; out: number } | undefined {
  const before = input.previousLineups.get(manager.id)
  if (before === undefined || before.size === 0) return undefined
  const now = fieldedOf(input, manager.id)
  const nowIds = new Set(now.map((player) => player.id))
  const inn = now.filter((player) => !before.has(player.id))
  let out = 0
  for (const playerId of before) if (!nowIds.has(playerId)) out += 1
  return { changes: Math.max(inn.length, out), inn, out }
}

/**
 * **How long a fielded player was on the pitch**, as closely as the structural
 * entries allow: a starter who was not substituted played ninety, one who went
 * off played up to his exit, one who came on played the rest, and a man his
 * club never used played none.
 *
 * It is an approximation — added time is not on the wire — and the page says
 * *grob gerechnet* for exactly that reason. A silly table is allowed to be
 * approximate; it is not allowed to pretend not to be.
 */
const FULL_MATCH = 90

export function minutesOf(player: ReportPlayer): number {
  if (!player.didPlay) return 0
  if (player.cameOnAsSub) {
    return Math.max(0, FULL_MATCH - (player.leftAtMinute ?? 0))
  }
  return Math.min(FULL_MATCH, player.leftAtMinute ?? FULL_MATCH)
}

/**
 * **His minutes, as well as they are known** — Kickbase's own figure where
 * the ranking file listed him, the estimate off his breakdown otherwise, and
 * `undefined` where neither answered: an unknown is not a nought.
 */
export function minutesPlayed(player: ReportPlayer): number | undefined {
  if (player.minutes !== undefined) return player.minutes
  return player.hasBreakdown ? minutesOf(player) : undefined
}
