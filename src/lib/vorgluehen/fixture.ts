import type { PositionKey } from '@/api/models'
import type {
  PlayerForecast,
  PreviewArrival,
  PreviewDeparture,
  PreviewDuelDay,
  PreviewFixture,
  PreviewInput,
  PreviewManager,
  PreviewPlayer,
  PreviewTeam,
} from '@/lib/vorgluehen/types'

/**
 * **A league before kick-off, written by hand** — the fixture the
 * [Vorglühen tests](./preview.test.ts) are built on.
 *
 * Not a captured payload, deliberately, and for the same reason the
 * [report's fixture](../dritteHalbzeit/fixture.ts) is not one: a real Friday
 * is one arrangement of the data, and what these tests have to pin down is the
 * *edges* — a lineup with a hole in it, a squad the model has no rows for, a
 * league where nobody is injured. No single weekend holds all of those at
 * once.
 *
 * Everything is optional and defaulted, so a test says only what it is about.
 */

let nextId = 0

function id(prefix: string): string {
  nextId += 1
  return `${prefix}${String(nextId)}`
}

export function forecast({
  expected = 100,
  low,
  high,
  startChance = 0.9,
  playChance = 0.95,
  status = 'fit',
  opponentTeamId,
  isHome,
  kickoff = '2026-12-05T14:30:00Z',
}: Partial<PlayerForecast> = {}): PlayerForecast {
  return {
    expected,
    low: low ?? Math.max(0, expected - 40),
    high: high ?? expected + 40,
    startChance,
    playChance,
    status,
    kickoff,
    ...(opponentTeamId === undefined ? {} : { opponentTeamId }),
    ...(isHome === undefined ? {} : { isHome }),
  }
}

export function player({
  managerId = 'm1',
  position = 'mid',
  isFielded = true,
  teamId = 't1',
  name,
  marketValue = 5_000_000,
  status = 0,
  averagePoints = 80,
  image,
  ownGuess,
  forecast: prediction = forecast(),
}: Partial<PreviewPlayer> = {}): PreviewPlayer {
  return {
    id: id('p'),
    name: name ?? 'Spieler',
    teamId,
    position,
    managerId,
    isFielded,
    marketValue,
    status,
    averagePoints,
    ...(image === undefined ? {} : { image }),
    ...(ownGuess === undefined ? {} : { ownGuess }),
    ...(prediction === undefined ? {} : { forecast: prediction }),
  }
}

export function manager({
  isViewer = false,
  seasonPoints = 1000,
  seasonPlacement = 1,
  teamValue = 50_000_000,
  fieldedCount = 11,
  name,
  season = [],
  duel,
}: Partial<PreviewManager> = {}): PreviewManager {
  return {
    id: id('m'),
    name: name ?? 'Manager',
    isViewer,
    seasonPoints,
    seasonPlacement,
    teamValue,
    fieldedCount,
    season,
    ...(duel === undefined ? {} : { duel }),
  }
}

/**
 * **A legal eleven on one forecast each**, for a squad that just has to exist.
 *
 * The shape is a real 4-4-2 rather than eleven midfielders, because
 * [`bestEleven`](./helpers.ts) refuses a squad that cannot fill a formation
 * and a test that handed it eleven of one position would be testing the
 * refusal instead of the page.
 */
export function eleven(
  managerId: string,
  each = 100,
  options: { teamId?: string } = {},
): PreviewPlayer[] {
  const shape: PositionKey[] = [
    'gk',
    'def',
    'def',
    'def',
    'def',
    'mid',
    'mid',
    'mid',
    'mid',
    'fwd',
    'fwd',
  ]
  return shape.map((position) =>
    player({
      managerId,
      position,
      forecast: forecast({ expected: each }),
      ...(options.teamId === undefined ? {} : { teamId: options.teamId }),
    }),
  )
}

export function fixture({
  homeTeamId = 't1',
  awayTeamId = 't2',
  kickoff = '2026-12-05T14:30:00Z',
  matchId,
}: Partial<PreviewFixture> = {}): PreviewFixture {
  return {
    matchId: matchId ?? id('f'),
    homeTeamId,
    awayTeamId,
    kickoff,
  }
}

/** A signing, by default a few days into the window. */
export function arrival({
  playerId,
  playerName = 'Neuzugang',
  managerId,
  price = 5_000_000,
  at = '2026-12-01T10:00:00Z',
}: Partial<PreviewArrival> & {
  playerId: string
  managerId: string
}): PreviewArrival {
  return { playerId, playerName, managerId, price, at }
}

/** A sale, by default a few days into the window. */
export function departure({
  playerId = 'gone',
  playerName = 'Abgang',
  managerId,
  price = 5_000_000,
  boughtFor,
  at = '2026-12-01T10:00:00Z',
}: Partial<PreviewDeparture> & { managerId: string }): PreviewDeparture {
  return {
    playerId,
    playerName,
    managerId,
    price,
    at,
    ...(boughtFor === undefined ? {} : { boughtFor }),
  }
}

/** A whole league. `squads` is given per manager and the ids are filled in. */
export function league({
  day = 12,
  viewerId,
  isDuelMode = false,
  isLive = false,
  kickoff = '2026-12-04T19:30:00Z',
  managers = [],
  squads = {},
  teams,
  fixtures = [],
  freeAgents,
  onMarket = [],
  arrivals = [],
  departures = [],
  transferWindowFrom = '2026-11-29T16:30:00Z',
  duelHistory,
  opponentRecords = [],
}: {
  day?: number
  viewerId?: string
  isDuelMode?: boolean
  isLive?: boolean
  kickoff?: string
  managers?: PreviewManager[]
  squads?: Record<string, PreviewPlayer[]>
  teams?: PreviewTeam[]
  fixtures?: PreviewFixture[]
  freeAgents?: PreviewInput['freeAgents']
  onMarket?: string[]
  arrivals?: PreviewArrival[]
  departures?: PreviewDeparture[]
  /** `null` for matchday 1, which has no window. */
  transferWindowFrom?: string | null
  duelHistory?: PreviewDuelDay[]
  opponentRecords?: PreviewInput['opponentRecords']
} = {}): PreviewInput {
  const bySquad = new Map<string, PreviewPlayer[]>()
  for (const [managerId, entries] of Object.entries(squads)) {
    bySquad.set(
      managerId,
      entries.map((one) => ({ ...one, managerId })),
    )
  }

  const input: PreviewInput = {
    day,
    leagueId: 'l1',
    isDuelMode,
    isLive,
    kickoff,
    managers,
    squads: bySquad,
    teams: new Map(
      (
        teams ?? [
          { id: 't1', name: 'FC Eins', tablePlace: 1 },
          { id: 't2', name: 'SV Zwei', tablePlace: 2 },
          { id: 't3', name: 'TSG Drei', tablePlace: 3 },
        ]
      ).map((team) => [team.id, team]),
    ),
    fixtures,
    onMarket: new Set(onMarket),
    arrivals,
    departures,
    opponentRecords,
  }
  if (viewerId !== undefined) input.viewerId = viewerId
  if (freeAgents !== undefined) input.freeAgents = freeAgents
  if (transferWindowFrom !== null) input.transferWindowFrom = transferWindowFrom
  if (duelHistory !== undefined) input.duelHistory = duelHistory
  return input
}
