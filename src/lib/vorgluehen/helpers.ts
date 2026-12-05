import type { PositionKey } from '@/api/models'
import { money, points as formatPoints } from '@/lib/format'
import { FORMATIONS, LINEUP_SIZE, PENALTY_PER_EMPTY_SLOT } from '@/lib/lineup'
import {
  compareTable,
  tablePlacements,
  tablePoints,
  tablePointsLabel,
  type TableManager,
} from '@/lib/story/standings'
import type { Face } from '@/lib/story/types'
import type {
  Availability,
  PreviewInput,
  PreviewManager,
  PreviewPlayer,
  PreviewTeam,
} from '@/lib/vorgluehen/types'

/**
 * The small, shared questions every
 * [Vorglühen builder](./pages.ts) asks of the coming matchday — what an eleven
 * is expected to score, who is doubtful, what the best eleven would have been.
 *
 * They live apart from the builders so the builders read as the insight they
 * are, and so the two rules that matter to more than one page are stated once:
 * **a guess is the reader's alone**, and **`xP` is never discounted twice**.
 */

/* -------------------------------------------------------------------------- */
/* Expected points                                                            */
/* -------------------------------------------------------------------------- */

/**
 * **What one player is expected to score**, or `undefined` if nobody has said.
 *
 * `ownGuess` wins where there is one — and the fan-out only ever attaches one
 * to the **viewer's own** players, which is what keeps a private guess out of
 * a comparison with a rival. Everybody else is the model's `xP` and nothing
 * else.
 *
 * **`xP` is not multiplied by `playChance`.** The pointcast file caps both
 * figures by the player's status before publishing them — a suspended player
 * reads `xP: 0.0` against a `pStartRaw` of up to `0.468` — so multiplying
 * would discount a discounted number a second time. Probed 2026-12-04; see
 * [pointcast](../../../docs/pointcast.md#the-matchday-file-carries-far-more-than-the-app-reads).
 */
export function expectedOf(player: PreviewPlayer): number | undefined {
  if (player.ownGuess !== undefined) return player.ownGuess
  return player.forecast?.expected
}

/** The same, as a number a sum can use. A player nobody rates is worth zero. */
export function expectedOrZero(player: PreviewPlayer): number {
  return expectedOf(player) ?? 0
}

/** What an eleven is expected to score between them. */
export interface ExpectedTotal {
  /** The sum of {@link expectedOf} over the players. */
  total: number
  /** `p20` and `p80` summed — the band, not a confidence interval. */
  low: number
  high: number
  /** How many of them the model (or the reader) had a figure for. */
  rated: number
  /** …and how many it did not. */
  unrated: number
  /** The empty-slot penalty this eleven is already carrying. */
  penalty: number
}

/**
 * **An eleven's forecast, penalty included.**
 *
 * The penalty is part of the figure here, unlike the squad page's chip, for
 * one reason: this number is compared against *other managers'*, and a
 * nine-man lineup that quietly left out its −200 would be ranked above elevens
 * it is going to lose to.
 *
 * The band is the `p20` and `p80` columns added up, which is not what a
 * statistician means by summing quantiles — it is the shape the model
 * publishes and the only band available. The page says *Spanne*, not
 * *Konfidenzintervall*, for exactly that reason.
 */
export function expectedTotal(
  players: readonly PreviewPlayer[],
): ExpectedTotal {
  const result: ExpectedTotal = {
    total: 0,
    low: 0,
    high: 0,
    rated: 0,
    unrated: 0,
    penalty: Math.max(LINEUP_SIZE - players.length, 0) * PENALTY_PER_EMPTY_SLOT,
  }

  for (const player of players) {
    const expected = expectedOf(player)
    if (expected === undefined) {
      result.unrated += 1
      continue
    }
    result.rated += 1
    result.total += expected
    result.low += player.forecast?.low ?? expected
    result.high += player.forecast?.high ?? expected
  }

  result.total -= result.penalty
  result.low -= result.penalty
  result.high -= result.penalty
  return result
}

/* -------------------------------------------------------------------------- */
/* Squads and elevens                                                         */
/* -------------------------------------------------------------------------- */

/** Everything a manager holds. */
export function squadOf(
  input: PreviewInput,
  managerId: string,
): PreviewPlayer[] {
  return input.squads.get(managerId) ?? []
}

/** The eleven as it stands saved — which may be fewer than eleven. */
export function elevenOf(
  input: PreviewInput,
  managerId: string,
): PreviewPlayer[] {
  return squadOf(input, managerId).filter((player) => player.isFielded)
}

/** The players left out of it. */
export function benchOf(
  input: PreviewInput,
  managerId: string,
): PreviewPlayer[] {
  return squadOf(input, managerId).filter((player) => !player.isFielded)
}

/** Every player anybody in the league holds. */
export function allPlayers(input: PreviewInput): PreviewPlayer[] {
  return [...input.squads.values()].flat()
}

/** Every player anybody has fielded. */
export function allFielded(input: PreviewInput): PreviewPlayer[] {
  return allPlayers(input).filter((player) => player.isFielded)
}

/**
 * **Managers who have actually named a team.**
 *
 * A member who has fielded nobody is an absence rather than a result, and a
 * forecast table that lists them on −1100 as if that were a prediction is the
 * fastest way to make the story look broken.
 */
export function activeManagers(input: PreviewInput): PreviewManager[] {
  return input.managers.filter(
    (manager) => elevenOf(input, manager.id).length > 0,
  )
}

/** The viewer, where they are a member of this league. */
export function viewerOf(input: PreviewInput): PreviewManager | undefined {
  if (input.viewerId === undefined) return undefined
  return input.managers.find((manager) => manager.id === input.viewerId)
}

/** Empty slots in a saved lineup, and what they will cost. */
export function emptySlotsOf(manager: PreviewManager): number {
  return Math.max(LINEUP_SIZE - manager.fieldedCount, 0)
}

export function emptySlotCostOf(manager: PreviewManager): number {
  return emptySlotsOf(manager) * PENALTY_PER_EMPTY_SLOT
}

/**
 * **The best eleven this squad could field**, over every formation Kickbase
 * allows, by expected points.
 *
 * The same brute force the report uses on points already scored — ten
 * formations, highest-rated players at each position, keep the best total —
 * and it is exact where a greedy pick is not: a 5-2-3 can beat a 4-4-2 on the
 * same squad.
 *
 * Returns `undefined` when the squad cannot fill eleven legal slots at all,
 * which is a squad too small rather than a lineup worth criticising.
 */
export function bestEleven(
  squad: readonly PreviewPlayer[],
): { players: PreviewPlayer[]; total: number } | undefined {
  const byPosition: Record<PositionKey, PreviewPlayer[]> = {
    gk: ranked(squad, 'gk'),
    def: ranked(squad, 'def'),
    mid: ranked(squad, 'mid'),
    fwd: ranked(squad, 'fwd'),
  }
  if (byPosition.gk.length === 0) return undefined

  let best: { players: PreviewPlayer[]; total: number } | undefined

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
    const total = players.reduce(
      (sum, player) => sum + expectedOrZero(player),
      0,
    )
    if (best === undefined || total > best.total) best = { players, total }
  }

  return best
}

function ranked(
  squad: readonly PreviewPlayer[],
  position: PositionKey,
): PreviewPlayer[] {
  return squad
    .filter((player) => player.position === position)
    .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
}

/* -------------------------------------------------------------------------- */
/* Availability                                                               */
/* -------------------------------------------------------------------------- */

/** How the model rates a player's availability; `unknown` where it has none. */
export function availabilityOf(player: PreviewPlayer): Availability {
  return player.forecast?.status ?? 'unknown'
}

/**
 * **He is a worry**, which is the question three pages ask.
 *
 * Two independent reasons, and either is enough: the model says he is not fit,
 * or the model says a fit man is unlikely to start. The second is the one a
 * reader cannot see anywhere else in the app for a rival's squad — a healthy
 * fourth-choice striker carries no status at all.
 */
export function isDoubtful(player: PreviewPlayer): boolean {
  const status = availabilityOf(player)
  if (status === 'injured' || status === 'suspended' || status === 'absent') {
    return true
  }
  if (status === 'questionable') return true
  const start = player.forecast?.startChance
  return start !== undefined && start < DOUBTFUL_START_CHANCE
}

/** Below this the model is saying "probably not in the eleven". */
export const DOUBTFUL_START_CHANCE = 0.4

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  fit: 'fit',
  questionable: 'angeschlagen',
  injured: 'verletzt',
  suspended: 'gesperrt',
  absent: 'nicht im Kader',
  unknown: 'ohne Einschätzung',
}

/** `63 %`, the way the squad page spells a start chance. */
export function chanceLabel(chance: number | undefined): string {
  if (chance === undefined) return '—'
  return `${String(Math.round(chance * 100))} %`
}

/* -------------------------------------------------------------------------- */
/* Kick-off slots                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **The Bundesliga weekend, as the five slots people actually name it by.**
 *
 * Derived from the kick-off itself rather than from a table of times, so a
 * rearranged fixture lands in the slot it is played in and an English week
 * does not produce five labels nobody recognises. The weekday comes first
 * because that is what a reader checks; the time only separates the two
 * Saturday slots and the two Sunday ones.
 */
export function slotLabel(kickoff: string): string {
  const date = new Date(kickoff)
  if (Number.isNaN(date.getTime())) return 'Termin offen'
  const weekday = date.toLocaleDateString('de-DE', { weekday: 'long' })
  const time = date.toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${weekday} ${time}`
}

/** The slot a kick-off belongs to, as a sortable key. */
export function slotKey(kickoff: string): string {
  return kickoff.slice(0, 16)
}

/* -------------------------------------------------------------------------- */
/* Faces and labels                                                           */
/* -------------------------------------------------------------------------- */

export function managerFace(manager: PreviewManager, sub?: string): Face {
  return {
    name: manager.name,
    image: manager.image,
    isViewer: manager.isViewer,
    ...(sub === undefined ? {} : { sub }),
  }
}

export function playerFace(
  player: PreviewPlayer,
  input: PreviewInput,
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

export function teamFace(team: PreviewTeam, sub?: string): Face {
  return {
    name: team.name,
    ...(team.image === undefined ? {} : { image: team.image }),
    square: true,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** `253 Pkt`. */
export function pointsLabel(value: number): string {
  return `${formatPoints(Math.round(value))} Pkt`
}

/** `4,2 Mio. €`, via the app's own formatter. */
export function moneyLabel(value: number | undefined): string {
  return value === undefined ? '—' : money(value)
}

/** Points per million euros of market value. */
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
/* The forecast table                                                         */
/* -------------------------------------------------------------------------- */

export interface ForecastRow {
  manager: PreviewManager
  expected: ExpectedTotal
}

/**
 * **Every manager's eleven, forecast and ranked** — the spine of half the
 * pages, so it is computed once here rather than six times in six builders.
 *
 * Only managers who have named a team. Ties keep the standings order, which is
 * arbitrary but stable, so two identical forecasts do not swap places between
 * two pages of the same story.
 */
export function forecastTable(input: PreviewInput): ForecastRow[] {
  return activeManagers(input)
    .map((manager) => ({
      manager,
      expected: expectedTotal(elevenOf(input, manager.id)),
    }))
    .sort((left, right) => right.expected.total - left.expected.total)
}

/**
 * **Is there a forecast at all?**
 *
 * The drop rule nine pages share. A league whose competition the pointcast run
 * does not cover — anything but Bundesliga — has no `xP` for anybody, and a
 * page built on that would be a ranking of zeroes. One rated player in the
 * league is the floor, because below it the figures are not a forecast but an
 * accident.
 */
export function hasForecast(input: PreviewInput): boolean {
  return allPlayers(input).some((player) => player.forecast !== undefined)
}

/**
 * **The footnote every forecast page carries.**
 *
 * Two different honesty problems in one line. Before kick-off it names the
 * model, because a reader has to be able to tell a prediction from a fact; once
 * the matchday is running it adds *Stand vor dem Anpfiff*, because the figures
 * stopped being about the future the moment the first whistle went and the
 * live pages are where the truth is.
 */
export function forecastNote(input: PreviewInput, extra?: string): string {
  const base = input.isLive
    ? 'Prognose, Stand vor dem Anpfiff'
    : 'Prognose des Modells'
  return extra === undefined ? base : `${base} · ${extra}`
}

/* -------------------------------------------------------------------------- */
/* The table                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * **A manager as the table sees them** — see
 * [`compareTable`](../story/standings.ts).
 *
 * A duel league ranks by duel points (`hhsp`) with Kickbase points as the
 * tie-break, so every page here that talks about places, gaps, neighbours,
 * favourites or form goes through this rather than through `seasonPlacement`.
 * Pages about *scoring* — the forecast itself, points per million, the best
 * eleven — stay on Kickbase points in both kinds of league.
 */
export function tableEntry(manager: PreviewManager): TableManager {
  return {
    id: manager.id,
    seasonPoints: manager.seasonPoints,
    ...(manager.duel?.points === undefined
      ? {}
      : { duelPoints: manager.duel.points }),
  }
}

/** The league in table order. */
export function leagueTable(input: PreviewInput): PreviewManager[] {
  const compare = compareTable(input.isDuelMode)
  return [...input.managers].sort((left, right) =>
    compare(tableEntry(left), tableEntry(right)),
  )
}

/** Where everybody stands, ties sharing a place. */
export function leaguePlacements(input: PreviewInput): Map<string, number> {
  return tablePlacements(input.managers.map(tableEntry), input.isDuelMode)
}

/** The number a manager's place is bought with. */
export function tableValueOf(
  input: PreviewInput,
  manager: PreviewManager,
): number {
  return tablePoints(tableEntry(manager), input.isDuelMode)
}

/** `3 Duellpunkte` in a duel league, `1.204 Pkt` in a classic one. */
export function tableValueLabel(input: PreviewInput, value: number): string {
  return tablePointsLabel(value, input.isDuelMode)
}

/**
 * **What one matchday can be worth in this league's currency.**
 *
 * A duel league hands out at most three points a weekend, whoever you are, so
 * a four-point gap is simply out of reach this Saturday — which makes the
 * *Tabellenrechner* exact there rather than a guess. A classic league has no
 * such ceiling and the model's own spread is the only honest answer.
 */
export const DUEL_POINTS_PER_WIN = 3

/* -------------------------------------------------------------------------- */
/* The week behind this one                                                   */
/* -------------------------------------------------------------------------- */

/** How many players a manager has signed since the previous matchday. */
export function arrivalsOf(
  input: PreviewInput,
  manager: PreviewManager,
): string[] {
  return input.arrivals
    .filter(
      (arrival) =>
        arrival.managerId === manager.id ||
        arrival.managerName === manager.name,
    )
    .map((arrival) => arrival.playerId)
}
