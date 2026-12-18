import {
  activeManagers,
  fieldedOf,
  managerFace,
} from '@/lib/dritteHalbzeit/helpers'
import { POSITIONS_KNOWN_SHARE } from '@/lib/dritteHalbzeit/perfekteElf'
import type {
  PageBuilder,
  RankRow,
  ReportForecast,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'
import { delta as fmtDelta, points as fmtPoints } from '@/lib/format'

/**
 * **Plansoll** — every manager's eleven against what pointcast expected of it.
 *
 * The forecast is the one pointcast froze at the matchday's first kick-off:
 * the model's figures only, never the reader's own guesses, so the page reads
 * the same for everyone in the league and in a shared image. Per manager the
 * *Soll* is the sum of `xP` over the eleven he fielded, the *Ist* is his
 * matchday points as Kickbase settled them — empty-slot penalties included,
 * because an empty slot is a planning failure too — and the row is the
 * difference.
 *
 * **Coverage** follows the perfect elevens' rule
 * ([`POSITIONS_KNOWN_SHARE`](./perfekteElf.ts)): a manager is left out when
 * fewer than 70 % of his eleven have a forecast. A player the model skipped
 * counts as nought expected; below that share the Soll would be too short to
 * mean anything.
 */

/** The fewest managers the page is a league table of. */
const MIN_MANAGERS = 3

/** One manager, measured against the forecast. */
export interface PlansollEntry {
  manager: ReportManager
  /** Sum of `xP` over the eleven he fielded. */
  expected: number
  /** His matchday points. */
  scored: number
  /** `scored − expected`. */
  delta: number
  /**
   * The player who pulled hardest in the direction of {@link delta}: the
   * largest `points − xP` for a manager above his Soll, the most negative for
   * one below it. Only players the forecast covers are considered.
   */
  driver?: { player: ReportPlayer; delta: number }
}

/** One manager's entry, or `undefined` when his eleven is too thinly covered. */
export function plansollOf(
  input: ReportInput,
  forecast: ReportForecast,
  manager: ReportManager,
): PlansollEntry | undefined {
  const fielded = fieldedOf(input, manager.id)
  if (fielded.length === 0) return undefined

  const covered = fielded.filter((player) => forecast.byPlayerId.has(player.id))
  if (covered.length < fielded.length * POSITIONS_KNOWN_SHARE) return undefined

  const expectedOf = (player: ReportPlayer) =>
    forecast.byPlayerId.get(player.id) ?? 0
  const expected = Math.round(
    fielded.reduce((sum, player) => sum + expectedOf(player), 0),
  )
  const scored = manager.points
  const delta = scored - expected

  const sign = delta < 0 ? -1 : 1
  let driver: PlansollEntry['driver']
  for (const player of covered) {
    const own = player.points - expectedOf(player)
    if (driver === undefined || own * sign > driver.delta * sign) {
      driver = { player, delta: own }
    }
  }

  return {
    manager,
    expected,
    scored,
    delta,
    ...(driver === undefined ? {} : { driver }),
  }
}

/** The three headline roles, each a manager or nobody. */
export interface PlansollRoles {
  /** Furthest above the Soll. */
  ueberflieger?: PlansollEntry
  /** Furthest below it. */
  bruchlandung?: PlansollEntry
  /** Nearest to it. */
  punktlandung?: PlansollEntry
}

/**
 * **Who gets which title.** The Punktlandung is settled first — it is the
 * finer distinction, and a manager eleven points under his Soll is a
 * Punktlandung rather than a crash. The Überflieger is then the largest
 * positive difference among the rest, the Bruchlandung the largest negative;
 * nobody holds two titles, and a title nobody qualifies for stays empty.
 */
export function plansollRoles(
  entries: readonly PlansollEntry[],
): PlansollRoles {
  const roles: PlansollRoles = {}
  const punkt = entries.reduce<PlansollEntry | undefined>(
    (best, entry) =>
      best === undefined || Math.abs(entry.delta) < Math.abs(best.delta)
        ? entry
        : best,
    undefined,
  )
  if (punkt !== undefined) roles.punktlandung = punkt

  const rest = entries.filter((entry) => entry !== punkt)
  const ueber = rest.reduce<PlansollEntry | undefined>(
    (top, entry) =>
      entry.delta > 0 && (top === undefined || entry.delta > top.delta)
        ? entry
        : top,
    undefined,
  )
  if (ueber !== undefined) roles.ueberflieger = ueber
  const bruch = rest.reduce<PlansollEntry | undefined>(
    (low, entry) =>
      entry.delta < 0 && (low === undefined || entry.delta < low.delta)
        ? entry
        : low,
    undefined,
  )
  if (bruch !== undefined) roles.bruchlandung = bruch
  return roles
}

export const plansoll: PageBuilder = (input) => {
  const forecast = input.forecast
  if (forecast === undefined) return null

  const entries = activeManagers(input)
    .map((manager) => plansollOf(input, forecast, manager))
    .filter((entry): entry is PlansollEntry => entry !== undefined)
  if (entries.length < MIN_MANAGERS) return null

  entries.sort(
    (a, b) => b.delta - a.delta || a.manager.name.localeCompare(b.manager.name),
  )
  const roles = plansollRoles(entries)

  const roleOf = (entry: PlansollEntry): string | undefined =>
    entry === roles.ueberflieger
      ? 'Überflieger'
      : entry === roles.bruchlandung
        ? 'Bruchlandung'
        : entry === roles.punktlandung
          ? 'Punktlandung'
          : undefined

  const rows: RankRow[] = entries.map((entry) => {
    const role = roleOf(entry)
    const figures = `Soll ${fmtPoints(entry.expected)} · Ist ${fmtPoints(entry.scored)}`
    return {
      id: entry.manager.id,
      face: managerFace(entry.manager, driverLabel(entry)),
      value: fmtDelta(entry.delta),
      secondary: role === undefined ? figures : `${role} · ${figures}`,
      isViewer: entry.manager.isViewer,
      ...(entry.delta > 0
        ? { tone: 'positive' as const }
        : entry.delta < 0
          ? { tone: 'negative' as const }
          : {}),
    }
  })

  const headline = roles.ueberflieger ?? roles.bruchlandung
  const viewerTitled = [roles.ueberflieger, roles.bruchlandung].some(
    (entry) => entry?.manager.isViewer === true,
  )
  const viewerIn = entries.some((entry) => entry.manager.isViewer)
  const spread = Math.max(...entries.map((entry) => Math.abs(entry.delta)))

  return {
    id: 'plansoll',
    shape: 'rank',
    scope: 'league',
    group: 'standings',
    emoji: '📐',
    tone: 'night',
    hero: false,
    spotlight: viewerTitled,
    priority:
      48 +
      Math.min(16, Math.round(spread / 25)) +
      (viewerTitled ? 10 : viewerIn ? 4 : 0),
    kicker: forecast.backfilled
      ? 'Die Elf gegen die nachträglich berechnete Prognose'
      : 'Die Elf gegen die Prognose vom Anpfiff',
    title: 'Plansoll',
    rows,
    ...(headline === undefined
      ? {}
      : {
          figure: {
            value: headline.delta,
            format: 'signed' as const,
            caption:
              headline === roles.ueberflieger
                ? `Überflieger: ${headline.manager.name}, über dem Soll`
                : `Bruchlandung: ${headline.manager.name}, unter dem Soll`,
            animate: true,
          },
        }),
    ...noteOf(roles),
  }
}

/** Under the name: the player who did most to put the row where it is. */
function driverLabel(entry: PlansollEntry): string | undefined {
  const driver = entry.driver
  if (driver === undefined) return undefined
  const value = Math.round(driver.delta)
  if (value === 0) return undefined
  return `${driver.player.name} ${fmtDelta(value)} zur Prognose`
}

/** The two titles the figure does not carry. */
function noteOf(roles: PlansollRoles): { note?: string } {
  const parts: string[] = []
  if (roles.ueberflieger !== undefined && roles.bruchlandung !== undefined) {
    parts.push(
      `Bruchlandung: ${roles.bruchlandung.manager.name}, ${fmtDelta(roles.bruchlandung.delta)}.`,
    )
  }
  if (roles.punktlandung !== undefined) {
    const off = Math.abs(roles.punktlandung.delta)
    parts.push(
      off === 0
        ? `Punktlandung: ${roles.punktlandung.manager.name}, aufs Pünktchen genau.`
        : `Punktlandung: ${roles.punktlandung.manager.name}, nur ${fmtPoints(off)} daneben.`,
    )
  }
  return parts.length === 0 ? {} : { note: parts.join(' ') }
}
