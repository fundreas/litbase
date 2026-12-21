import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type {
  ReportEvent,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'

/**
 * **A league, written by hand** — the fixture the
 * [report tests](./report.test.ts) are built on.
 *
 * Not a captured payload, deliberately: a real matchday is one arrangement of
 * the data, and what these tests have to pin down is what happens at the
 * *edges* — a manager who fielded nobody, a bench nobody left points on, a
 * squad whose positions are unknown. Those are states a captured weekend
 * cannot be asked to hold all at once.
 *
 * Everything is optional and defaulted, so a test says only what it is about:
 * `league({ managers: [manager({ points: 300 })] })` is a one-manager league
 * with everything else sensible.
 */

let nextId = 0

function id(prefix: string): string {
  nextId += 1
  return `${prefix}${String(nextId)}`
}

export function event({
  points = 10,
  category,
  minute = 42,
  name = 'Aktion',
  isFullTime = false,
}: {
  points?: number
  category?: EventCategory
  minute?: number
  name?: string
  isFullTime?: boolean
} = {}): ReportEvent {
  return {
    id: id('e'),
    name,
    points,
    minute,
    isFullTime,
    ...(category === undefined ? {} : { category }),
  }
}

export function player({
  managerId = 'm1',
  points = 0,
  wasFielded = true,
  position,
  events = [],
  marketValue,
  previousMarketValue,
  teamId = 't1',
  name,
  matchId,
  hasBreakdown = true,
  didPlay = true,
  didStart = true,
  cameOnAsSub = false,
  leftAtMinute,
  minutes,
  correction,
  valueAfter,
}: Partial<ReportPlayer> = {}): ReportPlayer {
  return {
    id: id('p'),
    name: name ?? 'Spieler',
    teamId,
    managerId,
    points,
    wasFielded,
    events,
    hasBreakdown,
    didPlay,
    didStart,
    cameOnAsSub,
    ...(leftAtMinute === undefined ? {} : { leftAtMinute }),
    ...(minutes === undefined ? {} : { minutes }),
    ...(correction === undefined ? {} : { correction }),
    ...(valueAfter === undefined ? {} : { valueAfter }),
    ...(position === undefined ? {} : { position }),
    ...(marketValue === undefined ? {} : { marketValue }),
    ...(previousMarketValue === undefined ? {} : { previousMarketValue }),
    ...(matchId === undefined ? {} : { matchId }),
  }
}

export function manager({
  points = 100,
  placement = 1,
  seasonPoints = 1000,
  seasonPlacement = 1,
  teamValue = 50_000_000,
  fieldedCount = 11,
  isViewer = false,
  name,
  previous,
  duel,
}: Partial<ReportManager> = {}): ReportManager {
  return {
    id: id('m'),
    name: name ?? 'Manager',
    isViewer,
    points,
    placement,
    seasonPoints,
    seasonPlacement,
    teamValue,
    fieldedCount,
    ...(previous === undefined ? {} : { previous }),
    ...(duel === undefined ? {} : { duel }),
  }
}

/**
 * A whole league. `squads` is given per manager as plain arrays and the
 * players' `managerId` is filled in here, so a test never has to repeat an id
 * it already wrote down.
 */
export function league({
  day = 11,
  viewerId,
  isDuelMode = false,
  managers = [],
  squads = {},
  departed = [],
  arrivedPlayerIds = [],
  previousLineups = {},
  fees = {},
  fixtures = [],
  scorers,
  duelHistory,
  viewerMatchdays,
  seasonByManagerId = {},
  halfTimeByMatchId = {},
  transfers = [],
  transferWindow,
  sales,
  forecast,
}: {
  day?: number
  viewerId?: string
  isDuelMode?: boolean
  managers?: ReportManager[]
  squads?: Record<string, { fielded?: ReportPlayer[]; bench?: ReportPlayer[] }>
  departed?: ReportPlayer[]
  arrivedPlayerIds?: string[]
  /** Manager id → the player ids they fielded on `N-1`. */
  previousLineups?: Record<string, string[]>
  fees?: Record<string, number>
  fixtures?: ReportInput['fixtures']
  scorers?: ReportInput['scorers']
  duelHistory?: ReportInput['duelHistory']
  viewerMatchdays?: ReportInput['viewerMatchdays']
  seasonByManagerId?: Record<string, Array<{ day: number; points: number }>>
  halfTimeByMatchId?: Record<string, number>
  transfers?: ReportInput['transfers']
  transferWindow?: ReportInput['transferWindow']
  sales?: ReportInput['sales']
  /** Player id → `xP`, the way the frozen pointcast file would have it. */
  forecast?: { byPlayerId: Record<string, number>; backfilled?: boolean }
} = {}): ReportInput {
  const bySquad = new Map<
    string,
    { fielded: ReportPlayer[]; bench: ReportPlayer[] }
  >()
  for (const [managerId, entry] of Object.entries(squads)) {
    bySquad.set(managerId, {
      fielded: (entry.fielded ?? []).map((one) => ({ ...one, managerId })),
      bench: (entry.bench ?? []).map((one) => ({
        ...one,
        managerId,
        wasFielded: false,
      })),
    })
  }

  const input: ReportInput = {
    day,
    leagueId: 'l1',
    isDuelMode,
    managers,
    squads: bySquad,
    departed,
    arrivedPlayerIds: new Set(arrivedPlayerIds),
    previousLineups: new Map(
      Object.entries(previousLineups).map(([managerId, ids]) => [
        managerId,
        new Set(ids),
      ]),
    ),
    fees: new Map(Object.entries(fees)),
    teams: new Map([
      ['t1', { id: 't1', name: 'FC Eins' }],
      ['t2', { id: 't2', name: 'SV Zwei' }],
    ]),
    fixtures,
    seasonByManagerId: new Map(Object.entries(seasonByManagerId)),
    halfTimeByMatchId: new Map(Object.entries(halfTimeByMatchId)),
    transfers,
  }
  if (transferWindow !== undefined) input.transferWindow = transferWindow
  if (sales !== undefined) input.sales = sales
  if (viewerId !== undefined) input.viewerId = viewerId
  if (scorers !== undefined) input.scorers = scorers
  if (duelHistory !== undefined) input.duelHistory = duelHistory
  if (viewerMatchdays !== undefined) input.viewerMatchdays = viewerMatchdays
  if (forecast !== undefined) {
    input.forecast = {
      byPlayerId: new Map(Object.entries(forecast.byPlayerId)),
      backfilled: forecast.backfilled ?? false,
    }
  }
  return input
}

/** Eleven players on one score, for a squad that just has to exist. */
export function eleven(managerId: string, each = 10): ReportPlayer[] {
  return Array.from({ length: 11 }, () => player({ managerId, points: each }))
}
