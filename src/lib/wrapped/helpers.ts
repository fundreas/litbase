import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import { moneyShort, points as formatPoints } from '@/lib/format'
import type {
  CardSplit,
  Face,
  Figure,
  FigureFormat,
  PageTone,
} from '@/lib/story/types'
import type {
  LeaderboardRow,
  WrappedDeal,
  WrappedGroup,
  WrappedInput,
  WrappedManager,
  WrappedPage,
  WrappedPlayer,
} from '@/lib/wrapped/types'

/**
 * The small questions every card of the
 * [Saison-Wrapped](../../../docs/pages/saison-wrapped.md) asks of the season,
 * and the one way every card is laid out.
 */

/** Place one, the two medals beside it, and seventeen lines after them. */
export const TOP = 20

/**
 * **How few rows a ranking may have and still be a card.** One manager who
 * scored is a fact rather than a ranking; the rare things — a saved penalty,
 * the woodwork, a reign at the top — pass a lower floor per card.
 */
export const MIN_ROWS = 2

/* -------------------------------------------------------------------------- */
/* The season, walked                                                         */
/* -------------------------------------------------------------------------- */

/** Manager id → manager. */
export function managersById(input: WrappedInput): Map<string, WrappedManager> {
  return new Map(input.managers.map((manager) => [manager.id, manager]))
}

/** One fielded player on one matchday, with whose he was. */
export interface FieldedDay {
  day: number
  managerId: string
  player: WrappedPlayer
}

/**
 * **Every fielded player-day of the season**, oldest first.
 *
 * The rule the whole wrapped rests on, as the report's: only a player in the
 * eleven counts towards his manager.
 */
export function fieldedDays(input: WrappedInput): FieldedDay[] {
  const out: FieldedDay[] = []
  for (const day of input.days) {
    for (const [managerId, squad] of day.squads) {
      for (const player of squad.fielded) {
        out.push({ day: day.day, managerId, player })
      }
    }
  }
  return out
}

/** How many of these kinds of action one player-day was credited with. */
export function countOf(
  player: WrappedPlayer,
  categories: readonly EventCategory[],
): number {
  let total = 0
  for (const category of categories) total += player.counts[category] ?? 0
  return total
}

/**
 * **A pick that came home with nothing** — on the pitch and nought or fewer,
 * or not on the pitch at all: the report's *Nullnummer* and *Tribünengast*,
 * counted together. Where no breakdown came back the two cannot be told apart
 * and the score alone decides, as in
 * [`isNullnummer`](../dritteHalbzeit/helpers.ts).
 */
export function isBlank(player: WrappedPlayer): boolean {
  return player.points <= 0 || (player.hasBreakdown && !player.didPlay)
}

/** The player's newest picture of himself, out of every day he appears on. */
export function latestPlayers(input: WrappedInput): Map<string, WrappedPlayer> {
  const latest = new Map<string, WrappedPlayer>()
  for (const day of input.days) {
    for (const squad of day.squads.values()) {
      for (const player of [...squad.fielded, ...squad.bench]) {
        latest.set(player.id, player)
      }
    }
  }
  return latest
}

/** Deals of this season, oldest first — older purchases are only references. */
export function seasonDeals(input: WrappedInput): WrappedDeal[] {
  const start = input.seasonStart
  return start === undefined
    ? input.deals.filter((deal) => deal.isGranted !== true)
    : input.deals.filter((deal) => deal.isGranted !== true && deal.at >= start)
}

/* -------------------------------------------------------------------------- */
/* Faces and words                                                            */
/* -------------------------------------------------------------------------- */

export function managerFace(manager: WrappedManager, sub?: string): Face {
  return {
    name: manager.name,
    ...(manager.image === undefined ? {} : { image: manager.image }),
    isViewer: manager.isViewer,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** A player — his portrait where the squad carried one, his crest otherwise. */
export function playerFace(
  player: { name: string; image?: string; teamId?: string },
  input: WrappedInput,
  sub?: string,
): Face {
  const club =
    player.teamId === undefined ? undefined : input.teams.get(player.teamId)
  const image = player.image ?? club?.image
  return {
    name: player.name,
    ...(image === undefined ? {} : { image }),
    square: player.image === undefined,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** A club, by its crest. */
export function clubFace(
  teamId: string,
  input: WrappedInput,
  sub?: string,
): Face | undefined {
  const club = input.teams.get(teamId)
  if (club === undefined) return undefined
  return {
    name: club.name,
    ...(club.image === undefined ? {} : { image: club.image }),
    square: true,
    ...(sub === undefined ? {} : { sub }),
  }
}

/** `1 Tor`, `3 Tore`. */
export function counted(
  count: number,
  unit: { one: string; many: string },
): string {
  return `${formatPoints(count)} ${count === 1 ? unit.one : unit.many}`
}

/** `1.234 Pkt`. */
export function pointsLabel(value: number): string {
  return `${formatPoints(value)} Pkt`
}

/** `+3,2 Mio. €`, `−1,1 Mio. €`. */
export function moneyDeltaLabel(value: number): string {
  return `${value >= 0 ? '+' : '−'}${moneyShort(Math.abs(value))}`
}

/**
 * **Names in a row**: `Anna`, `Anna und Bernd`, `Anna, Bernd und Carla`, and
 * past three `Anna, Bernd und 3 weitere` — a row has one line for them.
 */
export function namesLabel(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length <= 3) {
    return `${names.slice(0, -1).join(', ')} und ${names.at(-1) ?? ''}`
  }
  return `${names.slice(0, 2).join(', ')} und ${String(names.length - 2)} weitere`
}

/** `Spieltag 3–7`, or `Spieltag 4` for one. */
export function dayRange(from: number, to: number): string {
  return from === to
    ? `Spieltag ${String(from)}`
    : `Spieltag ${String(from)}–${String(to)}`
}

/* -------------------------------------------------------------------------- */
/* The card                                                                   */
/* -------------------------------------------------------------------------- */

/** One thing a card ranks, before it is cut to ten and placed. */
export interface Entry {
  id: string
  face: Face
  /** What it is ranked by — higher is better placed, unless told otherwise. */
  score: number
  /** The figure as a row spells it. */
  value: string
  secondary?: string
  /** Bookings by colour, drawn as cards in place of `secondary`. */
  cards?: CardSplit
  isViewer?: boolean
  tone?: 'positive' | 'negative'
}

export interface CardMeta {
  id: string
  emoji: string
  title: string
  kicker: string
  tone: PageTone
  group: WrappedGroup
  note?: string
}

/**
 * **A card out of a ranked list**: place one big, places two to ten small,
 * ties sharing a place. `null` when fewer than `minRows` entries are left,
 * which is every card's drop rule.
 *
 * The entries arrive **already sorted** — each card knows its own tie-break —
 * and the places are handed out on `score` alone, so two managers level on
 * goals are both third whatever the tie-break put first.
 */
export function leaderboard(
  meta: CardMeta,
  entries: readonly Entry[],
  {
    figure,
    minRows = MIN_ROWS,
    limit = TOP,
  }: {
    /** The leader's big number, out of their entry. */
    figure: (entry: Entry) => Figure
    minRows?: number
    /** A card that is a short list on purpose — the five closest duels. */
    limit?: number
  },
): WrappedPage | null {
  if (entries.length < minRows) return null
  const top = entries.slice(0, limit)

  let place = 0
  let previous: number | undefined
  const rows: LeaderboardRow[] = top.map((entry, index) => {
    if (previous === undefined || entry.score !== previous) {
      place = index + 1
      previous = entry.score
    }
    return {
      id: entry.id,
      rank: place,
      face: entry.face,
      value: entry.value,
      ...(entry.secondary === undefined ? {} : { secondary: entry.secondary }),
      ...(entry.cards === undefined ? {} : { cards: entry.cards }),
      ...(entry.isViewer === true ? { isViewer: true } : {}),
      ...(entry.tone === undefined ? {} : { tone: entry.tone }),
    }
  })

  const [first, ...rest] = rows
  const firstEntry = top[0]
  if (first === undefined || firstEntry === undefined) return null

  return {
    id: meta.id,
    shape: 'leaderboard',
    scope: 'league',
    group: meta.group,
    emoji: meta.emoji,
    tone: meta.tone,
    priority: 0,
    kicker: meta.kicker,
    title: meta.title,
    ...(meta.note === undefined ? {} : { note: meta.note }),
    leader: { ...first, figure: { ...figure(firstEntry), animate: true } },
    rows: rest,
  }
}

/** A figure counting whole things — `14`, captioned with what they are. */
export function plainFigure(
  caption: string | ((value: number) => string),
): (entry: Entry) => Figure {
  return (entry) => ({
    value: entry.score,
    format: 'plain' satisfies FigureFormat,
    caption: typeof caption === 'string' ? caption : caption(entry.score),
  })
}

/** Sort by score, highest first, with a stable secondary key. */
export function byScore<T extends { score: number }>(
  tieBreak?: (left: T, right: T) => number,
): (left: T, right: T) => number {
  return (left, right) =>
    right.score - left.score || (tieBreak?.(left, right) ?? 0)
}
