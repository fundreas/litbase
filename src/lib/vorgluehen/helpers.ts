import type { PositionKey } from '@/api/models'
import { PLAYER_AVAILABILITY } from '@/api/types'
import { moneyShort, points as formatPoints } from '@/lib/format'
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
  /** The band around it, the players' spreads combined — see below. */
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
 * **The band combines the players as independent spreads**, not as eleven
 * quantiles added up. Summing every `p20` assumed all eleven have their bad
 * afternoon at once, which gave a band twice as wide as anything a weekend
 * produces; eleven independent spreads add in quadrature instead:
 *
 * ```
 * low  = total − √Σ (xP − p20)²
 * high = total + √Σ (p80 − xP)²
 * ```
 *
 * The spread is always the **model's** (`xP` against its own `p20`/`p80`),
 * also round a player the reader has put their own guess on — a guess moves
 * the centre, it does not make the model surer. Independence is an
 * assumption (two players of one club are not independent), which is why the
 * page still says *Spanne* and not *Konfidenzintervall*. The penalty is
 * subtracted from all three figures last.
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

  let down = 0
  let up = 0
  for (const player of players) {
    const expected = expectedOf(player)
    if (expected === undefined) {
      result.unrated += 1
      continue
    }
    result.rated += 1
    result.total += expected
    const model = player.forecast
    if (model !== undefined) {
      down += Math.max(model.expected - model.low, 0) ** 2
      up += Math.max(model.high - model.expected, 0) ** 2
    }
  }

  result.low = result.total - Math.sqrt(down) - result.penalty
  result.high = result.total + Math.sqrt(up) - result.penalty
  result.total -= result.penalty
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
  /**
   * The eleven as it stands. Where two formations come to the same total, the
   * one that keeps more of it wins — otherwise a tie between a 4-4-2 and a
   * 3-4-3 would be reported as a change of formation nobody needs.
   */
  current: ReadonlySet<string> = new Set(),
): { players: PreviewPlayer[]; total: number } | undefined {
  const byPosition: Record<PositionKey, PreviewPlayer[]> = {
    gk: ranked(squad, 'gk'),
    def: ranked(squad, 'def'),
    mid: ranked(squad, 'mid'),
    fwd: ranked(squad, 'fwd'),
  }
  if (byPosition.gk.length === 0) return undefined
  const currentShape = formationOf(
    squad.filter((player) => current.has(player.id)),
  )

  let best:
    { players: PreviewPlayer[]; total: number; kept: number } | undefined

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
    // Kept players, then the saved shape itself, break a tie on points.
    const kept =
      players.filter((player) => current.has(player.id)).length * 2 +
      (formationOf(players) === currentShape ? 1 : 0)
    if (
      best === undefined ||
      total > best.total + 1e-9 ||
      (Math.abs(total - best.total) <= 1e-9 && kept > best.kept)
    ) {
      best = { players, total, kept }
    }
  }

  return best === undefined
    ? undefined
    : { players: best.players, total: best.total }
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

/**
 * **How available a player is**: the model's word where it has a row for him,
 * and Kickbase's own `st` where it has none.
 *
 * The model is preferred because it is the one scale that covers everybody
 * with the same meaning. But a player with no row at all — a new signing the
 * run has not picked up, a competition it does not cover — used to come out
 * `unknown` even with Kickbase saying plainly that he is injured, so an
 * injured starter without a model row went unflagged. The codes are the
 * [probed ones](../../../docs/api/codes.md#availability-st-and-the-entries-of-stl);
 * anything above 8 (the undecoded `st: 128`) stays `unknown`.
 */
export function availabilityOf(player: PreviewPlayer): Availability {
  if (player.forecast !== undefined) return player.forecast.status
  return availabilityFromCode(player.status)
}

/** Kickbase's `st`, on the model's scale. */
export function availabilityFromCode(code: number): Availability {
  switch (code) {
    case PLAYER_AVAILABILITY.FIT:
      return 'fit'
    case PLAYER_AVAILABILITY.INJURED:
      return 'injured'
    case PLAYER_AVAILABILITY.DOUBTFUL:
    case PLAYER_AVAILABILITY.BUILDING_UP:
      return 'questionable'
    case PLAYER_AVAILABILITY.SUSPENDED:
      return 'suspended'
    default:
      return 'unknown'
  }
}

/**
 * **He will not play**: injured, suspended or not in the matchday squad.
 *
 * Narrower than {@link isDoubtful} on purpose — a fourth-choice striker on a
 * 30 % start chance is a worry, a suspended one is a certainty, and the pages
 * that shame a lineup or put a warning first want the certainty.
 */
export function isOut(player: PreviewPlayer): boolean {
  const status = availabilityOf(player)
  return status === 'injured' || status === 'suspended' || status === 'absent'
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

/**
 * **Why a player is a worry**, in the words a row can carry: his status where
 * he has one, and his start chance where he is fit but unlikely to start — so
 * a healthy fourth-choice striker reads *30 % Startchance* rather than *fit*.
 */
export function worryLabel(player: PreviewPlayer): string {
  const status = availabilityOf(player)
  if (status !== 'fit' && status !== 'unknown') {
    return AVAILABILITY_LABEL[status]
  }
  const start = player.forecast?.startChance
  return start === undefined
    ? AVAILABILITY_LABEL[status]
    : `${chanceLabel(start)} Startchance`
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
  return value === undefined ? '—' : moneyShort(value)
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

/** The players a manager has signed since the previous matchday. */
export function arrivalsOf(
  input: PreviewInput,
  manager: PreviewManager,
): string[] {
  return input.arrivals
    .filter((arrival) => arrival.managerId === manager.id)
    .map((arrival) => arrival.playerId)
}

/** What a manager spent and took in since the previous matchday. */
export function dealsOf(
  input: PreviewInput,
  managerId: string,
): {
  bought: PreviewInput['arrivals']
  sold: PreviewInput['departures']
  spent: number
  earned: number
} {
  const bought = input.arrivals.filter((entry) => entry.managerId === managerId)
  const sold = input.departures.filter((entry) => entry.managerId === managerId)
  return {
    bought,
    sold,
    spent: bought.reduce((sum, entry) => sum + entry.price, 0),
    earned: sold.reduce((sum, entry) => sum + entry.price, 0),
  }
}

/* -------------------------------------------------------------------------- */
/* Forecasts without the penalty, and the lines of the pitch                  */
/* -------------------------------------------------------------------------- */

/**
 * **What the players themselves are expected to score**, without the
 * empty-slot penalty.
 *
 * The figure for questions about *the players* — who carries an eleven, what a
 * million of fielded market value buys — where −100 per empty slot is about
 * the manager, not about anybody standing on the pitch.
 */
export function playersForecast(players: readonly PreviewPlayer[]): number {
  return players.reduce((sum, player) => sum + expectedOrZero(player), 0)
}

/** The summed market value of a set of players. */
export function marketValueOf(players: readonly PreviewPlayer[]): number {
  return players.reduce((sum, player) => sum + player.marketValue, 0)
}

/** The player of a list the model expects most from. */
export function topRated(
  players: readonly PreviewPlayer[],
): PreviewPlayer | undefined {
  return players.reduce<PreviewPlayer | undefined>(
    (best, player) =>
      best === undefined || expectedOrZero(player) > expectedOrZero(best)
        ? player
        : best,
    undefined,
  )
}

/** The four lines, in the order they stand on a pitch. */
export const LINES = ['gk', 'def', 'mid', 'fwd'] as const

/** What each line is called on a card. */
export const LINE_NOUN: Record<PositionKey, string> = {
  gk: 'Tor',
  def: 'Abwehr',
  mid: 'Mittelfeld',
  fwd: 'Sturm',
}

/** `im Mittelfeld`, `in der Abwehr` — where a swap happens. */
export const LINE_IN: Record<PositionKey, string> = {
  gk: 'im Tor',
  def: 'in der Abwehr',
  mid: 'im Mittelfeld',
  fwd: 'im Sturm',
}

/** `4-4-2`, the way a formation is spoken. */
export function formationOf(players: readonly PreviewPlayer[]): string {
  const count = (position: PositionKey) =>
    players.filter((player) => player.position === position).length
  return `${String(count('def'))}-${String(count('mid'))}-${String(count('fwd'))}`
}

/** Which club a player's club faces on this matchday. */
export function opponentTeamOf(
  player: PreviewPlayer,
  input: PreviewInput,
): string | undefined {
  if (player.forecast?.opponentTeamId !== undefined) {
    return player.forecast.opponentTeamId
  }
  const fixture = input.fixtures.find(
    (entry) =>
      entry.homeTeamId === player.teamId || entry.awayTeamId === player.teamId,
  )
  if (fixture === undefined) return undefined
  return fixture.homeTeamId === player.teamId
    ? fixture.awayTeamId
    : fixture.homeTeamId
}

/** A manager's played matchdays before this one. */
export function playedBefore(
  input: PreviewInput,
  manager: PreviewManager,
): Array<{ day: number; points: number }> {
  return manager.season.filter((entry) => entry.day < input.day)
}

/** `34 %`. */
export function percentLabel(share: number): string {
  return `${String(Math.round(share * 100))} %`
}

/** A plural that the copy cannot get wrong: `1 Spieler`, `2 Tore`. */
export function count(value: number, one: string, many: string): string {
  return `${String(value)} ${value === 1 ? one : many}`
}

/* -------------------------------------------------------------------------- */
/* Ends of a ranking                                                          */
/* -------------------------------------------------------------------------- */

/** A ranking needs this many before its *last* place is a fact. */
const MIN_FOR_LAST = 3

/**
 * **The one entry alone at the top — or the bottom — of a figure**, and by how
 * much, the way the report's [Siegerehrung](../dritteHalbzeit/siegerehrung.ts)
 * finds its honours.
 *
 * A tie is nobody: two managers level at the top have each done exactly as
 * much as somebody else. `margin` is the lead over the runner-up as a share of
 * the bigger figure, `0…1`, which is what a title's appeal is weighed with.
 */
export function soleEnd<T>(
  entries: readonly T[],
  value: (entry: T) => number | undefined,
  end: 'top' | 'bottom',
): { entry: T; value: number; margin: number } | undefined {
  const scored = entries
    .map((entry) => ({ entry, value: value(entry) }))
    .filter(
      (item): item is { entry: T; value: number } => item.value !== undefined,
    )
    .sort((left, right) =>
      end === 'top' ? right.value - left.value : left.value - right.value,
    )
  const first = scored[0]
  if (first === undefined) return undefined
  if (end === 'bottom' && scored.length < MIN_FOR_LAST) return undefined
  const second = scored[1]
  if (second === undefined) return { ...first, margin: 1 }
  if (second.value === first.value) return undefined
  const scale = Math.max(Math.abs(first.value), Math.abs(second.value), 1)
  return {
    ...first,
    margin: Math.min(1, Math.abs(first.value - second.value) / scale),
  }
}

/* -------------------------------------------------------------------------- */
/* A gap in the table                                                         */
/* -------------------------------------------------------------------------- */

/** A gap between two managers, in whichever currency says something. */
export interface TableGap {
  value: number
  /** Measured in Kickbase points rather than duel points. */
  inKickbasePoints: boolean
  /** A duel league where the two are level on duel points. */
  levelOnDuelPoints: boolean
}

/**
 * **How far `ahead` is in front of `behind`** — the report's
 * [`gapBetween`](../dritteHalbzeit/insightPages.ts), for a forecast.
 *
 * Kickbase points in a classic league. Duel points in a duel league —
 * **unless the two are level on them**, which between neighbours is the usual
 * case, because duel points come three at a time. "0 Duellpunkte" is true and
 * useless; the tie-break is what separates them, so the gap is given in
 * Kickbase points, which is exactly what the table falls back to.
 */
export function gapBetween(
  input: PreviewInput,
  ahead: PreviewManager,
  behind: PreviewManager,
): TableGap {
  const points = ahead.seasonPoints - behind.seasonPoints
  if (!input.isDuelMode) {
    return { value: points, inKickbasePoints: true, levelOnDuelPoints: false }
  }
  const duel = tableValueOf(input, ahead) - tableValueOf(input, behind)
  if (duel !== 0) {
    return { value: duel, inKickbasePoints: false, levelOnDuelPoints: false }
  }
  return { value: points, inKickbasePoints: true, levelOnDuelPoints: true }
}

/** `3 Duellpunkte`, `240 Pkt`, `240 Pkt · duellpunktgleich`. */
export function gapLabel(gap: TableGap): string {
  if (!gap.inKickbasePoints) {
    return `${String(gap.value)} ${gap.value === 1 ? 'Duellpunkt' : 'Duellpunkte'}`
  }
  return gap.levelOnDuelPoints
    ? `${pointsLabel(gap.value)} · duellpunktgleich`
    : pointsLabel(gap.value)
}
