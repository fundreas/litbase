import type { PositionKey } from '@/api/models'
import {
  activeManagers,
  barOf,
  benchOf,
  emptySlotCostOf,
  emptySlotsOf,
  fieldedOf,
  managerFace,
  perfectEleven,
  playerFace,
  pointsLabel,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  LineupPage,
  LineupRow,
  PageBuilder,
  RankRow,
  ReportInput,
  ReportManager,
  ReportPlayer,
  StatLine,
} from '@/lib/dritteHalbzeit/types'
import { points as fmtPoints } from '@/lib/format'
import type { Formation } from '@/lib/lineup'

/**
 * **Hätte, hätte, Fahrradkette** — the best eleven every manager of the
 * league could have fielded, against what they did field.
 *
 * [*Was wäre wenn*](./pages.ts) asks the same question of the reader alone
 * and answers with a place in the table; [*Bankdrama*](./pages.ts) counts the
 * bench's points whether or not they could have played. This page is the
 * league's version of the first and the honest version of the second: only
 * what a legal formation could have used counts, and every manager's row opens
 * that manager's eleven on a pitch.
 *
 * Measured in **Kickbase points** in either kind of league, because it is a
 * question about scoring. Who the perfect eleven would have turned into a
 * winner is a card of its own, [*Sieg verschenkt*](#siegVerschenkt), rather
 * than a clause on these rows.
 */

/**
 * **The share of a squad whose positions must be known** before its perfect
 * eleven is worth printing — the same 70 % the line pages ask of the league's
 * elevens in [`lineSplits`](./insightPages.ts).
 */
export const POSITIONS_KNOWN_SHARE = 0.7

/** The fewest managers the page is a league table of, rather than a duel. */
const MIN_MANAGERS = 3

/** Top of the pitch first: the order a reader takes a team sheet in. */
const PITCH_ORDER: readonly PositionKey[] = ['fwd', 'mid', 'def', 'gk']

const LINE_LABEL: Record<PositionKey, string> = {
  fwd: 'Sturm',
  mid: 'Mittelfeld',
  def: 'Abwehr',
  gk: 'Tor',
}

/** One manager's best possible matchday, set against the real one. */
export interface PerfectElevenEntry {
  manager: ReportManager
  /** The eleven, from {@link perfectEleven}. */
  players: ReportPlayer[]
  formation: Formation
  /** What it would have scored. No empty slots, so no penalty. */
  best: number
  /** What the manager really scored — `mdp`, empty-slot penalties included. */
  actual: number
  /** `best − actual`, never negative. */
  gap: number
  /** The part of the gap that is −100 per empty slot. */
  emptyCost: number
  /** Players of the perfect eleven who sat on the bench, best first. */
  benchedIn: ReportPlayer[]
  /** Starters the perfect eleven has no place for. */
  madeWay: ReportPlayer[]
  /** The formation actually played, where every starter's position is known. */
  played?: Formation
  /** The win this eleven would have turned a draw or a defeat into. */
  winFlip?: WinFlip
}

/**
 * **A win the perfect eleven would have brought.** In a duel league the duel,
 * against its opponent; in a classic one the matchday, against whoever topped
 * it. `margin` is what the manager was behind by — nought for a draw or a
 * shared top — and always below the gap, so the perfect eleven wins outright.
 */
export interface WinFlip {
  kind: 'duel' | 'matchday'
  opponent: ReportManager
  margin: number
}

/**
 * **One manager's perfect eleven, or `undefined` when it cannot be trusted.**
 *
 * Two conditions on top of {@link perfectEleven}'s own:
 *
 *  - **70 % of the squad's positions known**, as on the line pages. A past
 *    matchday carries no `pos`; positions are filled in from the pointcast
 *    ranking, which only lists players who scored.
 *  - **Nobody with points has an unknown position.** A scorer the brute force
 *    cannot place might belong in the best eleven, and then the page would
 *    print a "perfect" total below the real one. A man on nought or fewer
 *    cannot change the answer by more than what he would replace, which is
 *    the error the 70 % rule already accepts.
 */
export function perfectElevenOf(
  input: ReportInput,
  manager: ReportManager,
): PerfectElevenEntry | undefined {
  const fielded = fieldedOf(input, manager.id)
  if (fielded.length === 0) return undefined
  // Fielded first, so a benched man level with a starter stays benched.
  const squad = [...fielded, ...benchOf(input, manager.id)]

  const known = squad.filter((player) => player.position !== undefined)
  if (known.length < squad.length * POSITIONS_KNOWN_SHARE) return undefined
  if (
    squad.some((player) => player.position === undefined && player.points > 0)
  )
    return undefined

  const played = formationOf(fielded)
  const perfect = perfectEleven(squad, played)
  if (perfect === undefined) return undefined

  const actual = manager.points
  const gap = perfect.points - actual
  // A best eleven below the real score means the squad and the score disagree
  // — a player the payload lost, say. That is not a finding to print.
  if (gap < 0) return undefined

  const chosen = new Set(perfect.players.map((player) => player.id))
  const benchedIn = perfect.players
    .filter((player) => !player.wasFielded)
    .sort((a, b) => b.points - a.points)
  const madeWay = fielded
    .filter((player) => !chosen.has(player.id))
    .sort((a, b) => a.points - b.points)

  const entry: PerfectElevenEntry = {
    manager,
    players: perfect.players,
    formation: perfect.formation,
    best: perfect.points,
    actual,
    gap,
    emptyCost: emptySlotCostOf(manager),
    benchedIn,
    madeWay,
  }
  if (played !== undefined) entry.played = played
  const flip = winFlipOf(input, manager, gap)
  if (flip !== undefined) entry.winFlip = flip
  return entry
}

/**
 * The formation of an eleven, where every one of them has a known position
 * and there is exactly one keeper. A lineup with empty slots still has one —
 * 3-4-2 is what nine outfielders and a keeper look like.
 */
function formationOf(players: readonly ReportPlayer[]): Formation | undefined {
  if (players.some((player) => player.position === undefined)) return undefined
  const count = (position: PositionKey) =>
    players.filter((player) => player.position === position).length
  if (count('gk') !== 1) return undefined
  return { def: count('def'), mid: count('mid'), fwd: count('fwd') }
}

export function formationLabel(formation: Formation): string {
  return `${String(formation.def)}-${String(formation.mid)}-${String(formation.fwd)}`
}

/** `4-4-1 mit zehn Mann` — a formation with a hole in it says so. */
function playedLabel(formation: Formation): string {
  const men = 1 + formation.def + formation.mid + formation.fwd
  const label = formationLabel(formation)
  if (men >= 11) return label
  const words = [
    '',
    'einem',
    'zwei',
    'drei',
    'vier',
    'fünf',
    'sechs',
    'sieben',
    'acht',
    'neun',
    'zehn',
  ]
  return `${label} mit ${words[men] ?? String(men)} Mann`
}

function sameFormation(a: Formation, b: Formation): boolean {
  return a.def === b.def && a.mid === b.mid && a.fwd === b.fwd
}

/**
 * **The win the perfect eleven would have brought**, if any. In a duel league
 * only with a known pairing and an opponent in the standings; in a classic
 * league against the best score of everyone else who played. A duel or a
 * matchday not won outright — lost, drawn or shared — whose margin is smaller
 * than the gap. The other side's score stays as it was: they had their own
 * bench.
 */
function winFlipOf(
  input: ReportInput,
  manager: ReportManager,
  gap: number,
): WinFlip | undefined {
  const rival = input.isDuelMode
    ? duelOpponentOf(input, manager)
    : matchdayTopOf(input, manager)
  if (rival === undefined) return undefined
  const margin = rival.points - manager.points
  if (margin < 0 || margin >= gap) return undefined
  return {
    kind: input.isDuelMode ? 'duel' : 'matchday',
    opponent: rival,
    margin,
  }
}

function duelOpponentOf(
  input: ReportInput,
  manager: ReportManager,
): ReportManager | undefined {
  const opponentId = manager.duel?.opponentId
  if (opponentId === undefined) return undefined
  return input.managers.find((other) => other.id === opponentId)
}

/** The best score of the matchday among everyone else who played. */
function matchdayTopOf(
  input: ReportInput,
  manager: ReportManager,
): ReportManager | undefined {
  return activeManagers(input)
    .filter((other) => other.id !== manager.id)
    .reduce<ReportManager | undefined>(
      (top, other) =>
        top === undefined || other.points > top.points ? other : top,
      undefined,
    )
}

/* -------------------------------------------------------------------------- */
/* The league card                                                            */
/* -------------------------------------------------------------------------- */

export const haetteHaette: PageBuilder = (input) => {
  const entries = activeManagers(input)
    .map((manager) => perfectElevenOf(input, manager))
    .filter((entry): entry is PerfectElevenEntry => entry !== undefined)
  if (entries.length < MIN_MANAGERS) return null

  // Best perfect eleven first; level ones by who got closer to it.
  entries.sort((a, b) => b.best - a.best || a.gap - b.gap)

  const most = entries.reduce((top, entry) =>
    entry.gap > top.gap ? entry : top,
  )
  const least = Math.min(...entries.map((entry) => entry.gap))
  const closest = entries.filter((entry) => entry.gap === least)
  const max = entries[0]?.best ?? 0

  const rows: RankRow[] = entries.map((entry) => ({
    id: entry.manager.id,
    face: managerFace(entry.manager, reasonOf(entry)),
    value: pointsLabel(entry.best),
    secondary: secondaryOf(entry),
    bar: barOf(entry.best, max),
    isViewer: entry.manager.isViewer,
    detail: lineupPage(input, entry),
  }))

  const viewer = entries.find((entry) => entry.manager.isViewer)
  const viewerAtAnEnd =
    viewer !== undefined &&
    ((most.gap > 0 && viewer.gap === most.gap) || viewer.gap === least)

  return {
    id: 'haette-haette',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🚲',
    tone: 'night',
    spotlight: viewerAtAnEnd,
    priority:
      56 +
      Math.min(20, Math.round(most.gap / 20)) +
      (viewerAtAnEnd ? 10 : viewer === undefined ? 0 : 4),
    kicker: 'Die beste Elf aus jedem Kader',
    title: 'Hätte, hätte, Fahrradkette',
    figure:
      most.gap > 0
        ? {
            value: most.gap,
            format: 'points',
            caption: `ließ ${most.manager.name} liegen, mehr als alle anderen`,
            animate: true,
          }
        : {
            value: 0,
            format: 'points',
            caption: 'liegen gelassen — die ganze Liga stellte perfekt auf',
          },
    rows,
    ...optional('note', noteOf(closest, most)),
  }
}

/** Under the name: *why* the gap is what it is, in one telling detail. */
function reasonOf(entry: PerfectElevenEntry): string | undefined {
  if (entry.gap === 0) return 'alles richtig gemacht'
  const empty = emptySlotsOf(entry.manager)
  const star = entry.benchedIn[0]
  const benched =
    star === undefined
      ? undefined
      : `${star.name} mit ${fmtPoints(star.points)} auf der Bank`
  if (empty === 0) return benched
  const holes = empty === 1 ? '1 Platz leer' : `${String(empty)} Plätze leer`
  return benched === undefined ? `${holes} gelassen` : `${holes}, ${benched}`
}

/** Under the value: the real score and the distance to the perfect one. */
function secondaryOf(entry: PerfectElevenEntry): string {
  const played = `${fmtPoints(entry.actual)} gespielt`
  const left =
    entry.gap === 0
      ? 'nichts liegen gelassen'
      : `${fmtPoints(entry.gap)} liegen gelassen`
  return `${played} · ${left}`
}

function noteOf(
  closest: readonly PerfectElevenEntry[],
  most: PerfectElevenEntry,
): string | undefined {
  const parts: string[] = []
  const first = closest[0]
  if (first !== undefined && first.gap === 0) {
    if (closest.length < 4 && most.gap > 0) {
      const names = joinNames(closest.map((entry) => entry.manager.name))
      parts.push(
        closest.length === 1
          ? `${names} stellte die perfekte Elf auf.`
          : `${names} stellten die perfekte Elf auf.`,
      )
    }
  } else if (first !== undefined && first.manager.id !== most.manager.id) {
    parts.push(
      `Am nächsten dran: ${first.manager.name}, ${fmtPoints(first.gap)} Pkt daneben.`,
    )
  }
  return parts.length === 0 ? undefined : parts.join(' ')
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} und ${names.at(-1) ?? ''}`
}

/* -------------------------------------------------------------------------- */
/* Sieg verschenkt                                                            */
/* -------------------------------------------------------------------------- */

/**
 * **Sieg verschenkt** — every manager the perfect eleven would have turned
 * into a winner: of their duel in a duel league, of the matchday in a classic
 * one. The narrowest miss first, since that is the one that stings; each row
 * opens the eleven that would have done it. No such manager, no card.
 */
export const siegVerschenkt: PageBuilder = (input) => {
  const entries = activeManagers(input)
    .map((manager) => perfectElevenOf(input, manager))
    .filter(
      (entry): entry is PerfectElevenEntry & { winFlip: WinFlip } =>
        entry?.winFlip !== undefined,
    )
  if (entries.length === 0) return null

  entries.sort((a, b) => a.winFlip.margin - b.winFlip.margin || b.gap - a.gap)

  const rows: RankRow[] = entries.map((entry) => ({
    id: entry.manager.id,
    face: managerFace(entry.manager, rivalLabel(entry.winFlip)),
    value: pointsLabel(entry.best),
    secondary: `${fmtPoints(entry.actual)} gespielt · ${missedLabel(entry.winFlip)}`,
    isViewer: entry.manager.isViewer,
    detail: lineupPage(input, entry),
  }))

  const isDuel = input.isDuelMode
  const viewer = entries.some((entry) => entry.manager.isViewer)
  const count = entries.length

  return {
    id: 'sieg-verschenkt',
    // Played straight after the perfect elevens, never on its own.
    follows: 'haette-haette',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🎁',
    tone: 'night',
    hero: false,
    spotlight: viewer,
    priority: 58 + Math.min(12, count * 3) + (viewer ? 10 : 0),
    kicker: 'Mit der perfekten Elf hätten gewonnen',
    title: 'Sieg verschenkt',
    figure: {
      value: count,
      format: 'plain',
      caption: isDuel
        ? count === 1
          ? 'Duell hätte die perfekte Elf gedreht'
          : 'Duelle hätte die perfekte Elf gedreht'
        : count === 1
          ? 'Manager hätte mit der perfekten Elf den Spieltag gewonnen'
          : 'Manager hätten mit der perfekten Elf den Spieltag gewonnen',
      animate: true,
    },
    rows,
  }
}

/** Under the name: who the win would have come against. */
function rivalLabel(flip: WinFlip): string {
  return flip.kind === 'duel'
    ? `gegen ${flip.opponent.name}`
    : `vor ${flip.opponent.name}`
}

/** `Duell um 12 verloren`, `Unentschieden`, `Spieltagssieg um 8 verpasst`. */
function missedLabel(flip: WinFlip): string {
  if (flip.kind === 'duel') {
    return flip.margin === 0
      ? `Unentschieden gegen ${flip.opponent.name}`
      : `Duell gegen ${flip.opponent.name} um ${fmtPoints(flip.margin)} verloren`
  }
  return flip.margin === 0
    ? `Spieltagssieg mit ${flip.opponent.name} geteilt`
    : `Spieltagssieg um ${fmtPoints(flip.margin)} verpasst`
}

/* -------------------------------------------------------------------------- */
/* The page behind a row                                                      */
/* -------------------------------------------------------------------------- */

/**
 * **One manager's perfect eleven, on a pitch.** Opened by a tap on their row,
 * never a page of the story by itself. The men who sat on the bench are
 * tagged — they are why the page exists — and the starters who would have had
 * to make way are listed under it.
 */
export function lineupPage(
  input: ReportInput,
  entry: PerfectElevenEntry,
): LineupPage {
  const rows: LineupRow[] = PITCH_ORDER.map((position) => ({
    label: LINE_LABEL[position],
    slots: entry.players
      .filter((player) => player.position === position)
      .map((player) => ({
        id: player.id,
        face: playerFace(player, input),
        value: fmtPoints(player.points),
        ...(player.wasFielded ? {} : { tag: 'Bank' }),
      })),
  })).filter((row) => row.slots.length > 0)

  const formation = formationLabel(entry.formation)
  const lines: StatLine[] = [
    {
      label: 'Formation',
      value:
        entry.played === undefined
          ? formation
          : sameFormation(entry.played, entry.formation)
            ? `${formation}, wie gespielt`
            : `${formation} statt ${playedLabel(entry.played)}`,
    },
    {
      label: 'Liegen gelassen',
      value: entry.gap === 0 ? 'nichts' : pointsLabel(entry.gap),
      ...(entry.gap > 0 ? { tone: 'negative' as const } : {}),
    },
  ]
  const empty = emptySlotsOf(entry.manager)
  if (empty > 0) {
    lines.push({
      label: empty === 1 ? 'Leerer Platz' : 'Leere Plätze',
      value: `${String(empty)} · −${fmtPoints(entry.emptyCost)} Pkt`,
      tone: 'negative',
    })
  }

  const madeWay: RankRow[] = entry.madeWay.map((player) => ({
    id: player.id,
    face: playerFace(player, input, positionName(player.position)),
    value: pointsLabel(player.points),
    ...(player.points <= 0 ? { tone: 'negative' as const } : {}),
  }))

  return {
    id: `haette-haette:${entry.manager.id}`,
    shape: 'lineup',
    scope: entry.manager.isViewer ? 'me' : 'league',
    group: 'lineup',
    emoji: '🚲',
    tone: 'night',
    priority: 0,
    kicker: 'Die perfekte Elf von',
    title: entry.manager.name,
    figure: {
      value: entry.best,
      format: 'points',
      caption: `statt ${fmtPoints(entry.actual)} gespielt`,
      animate: true,
    },
    formation,
    rows,
    lines,
    ...(madeWay.length === 0
      ? {}
      : {
          out: {
            label:
              madeWay.length === 1
                ? 'Hätte Platz machen müssen'
                : 'Hätten Platz machen müssen',
            rows: madeWay,
          },
        }),
    ...detailNote(entry),
  }
}

function positionName(position: PositionKey | undefined): string | undefined {
  return position === undefined ? undefined : LINE_LABEL[position]
}

function detailNote(entry: PerfectElevenEntry): { note?: string } {
  if (entry.winFlip !== undefined) {
    return {
      note: `${missedLabel(entry.winFlip)}. Mit dieser Elf wäre es gewonnen gewesen.`,
    }
  }
  if (entry.gap === 0) {
    return { note: 'Genau diese Elf stand auf dem Platz. Mehr ging nicht.' }
  }
  const empty = emptySlotsOf(entry.manager)
  if (empty > 0 && entry.madeWay.length === 0) {
    return {
      note: `Wer spielte, gehörte hinein. Nur ${empty === 1 ? 'ein Platz blieb' : `${String(empty)} Plätze blieben`} leer, und das allein kostete ${fmtPoints(entry.emptyCost)} Punkte.`,
    }
  }
  return {}
}

function optional<K extends string, V>(
  key: K,
  value: V | undefined,
): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, V>)
}
