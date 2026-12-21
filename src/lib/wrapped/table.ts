import { tablePlacements, type TableManager } from '@/lib/story/standings'
import {
  byScore,
  dayRange,
  leaderboard,
  managerFace,
  managersById,
  plainFigure,
  pointsLabel,
  type Entry,
} from '@/lib/wrapped/helpers'
import type { WrappedBuilder, WrappedInput } from '@/lib/wrapped/types'

/**
 * **The table cards** — who sat where, for how long, and who moved most.
 *
 * Every place here comes out of [`compareTable`](../story/standings.ts), so a
 * duel league is ranked by duel points with Kickbase points as the tie-break,
 * exactly as the Tabelle ranks it.
 */

/** `day → managerId → place after that matchday`. */
export function tableByDay(
  input: WrappedInput,
): Map<number, Map<string, number>> {
  const result = new Map<number, Map<string, number>>()
  for (const day of input.days) {
    if (day.table.length === 0) continue
    const entries: TableManager[] = day.table.map((line) => ({
      id: line.managerId,
      seasonPoints: line.seasonPoints,
      ...(line.duelPoints === undefined ? {} : { duelPoints: line.duelPoints }),
    }))
    result.set(day.day, tablePlacements(entries, input.isDuelMode))
  }
  return result
}

/** A table of three is the smallest one where first and last are not the same thing twice. */
const MIN_FIELD = 3

/** The longest unbroken run of `matches` for one manager, over the table's days. */
function longestRun(
  days: readonly number[],
  matches: (day: number) => boolean,
): { length: number; from: number; to: number } {
  let best = { length: 0, from: 0, to: 0 }
  let run = 0
  let from = 0
  for (const day of days) {
    if (matches(day)) {
      if (run === 0) from = day
      run += 1
      if (run > best.length) best = { length: run, from, to: day }
    } else {
      run = 0
    }
  }
  return best
}

/** Matchdays spent at one end of the table. */
function endOfTable(input: WrappedInput, end: 'top' | 'bottom'): Entry[] {
  const table = tableByDay(input)
  const days = [...table.keys()].sort((left, right) => left - right)
  if (days.length < 2) return []

  const byId = managersById(input)
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const holds = (day: number) => {
      const places = table.get(day)
      if (places === undefined || places.size < MIN_FIELD) return false
      const place = places.get(manager.id)
      if (place === undefined) return false
      return end === 'top'
        ? place === 1
        : place === Math.max(...places.values())
    }
    const count = days.filter(holds).length
    if (count === 0) continue
    const run = longestRun(days, holds)
    entries.push({
      id: manager.id,
      face: managerFace(byId.get(manager.id) ?? manager),
      score: count,
      value: `${String(count)} ${count === 1 ? 'Spieltag' : 'Spieltage'}`,
      secondary:
        run.length > 1
          ? `am längsten ${dayRange(run.from, run.to)}`
          : `nach ${dayRange(run.from, run.to)}`,
      isViewer: manager.isViewer,
    })
  }
  return entries.sort(byScore())
}

/**
 * **Platz an der Sonne** — matchdays spent top of the table.
 *
 * Ties share the top: two managers level on everything the table compares
 * were both first that day. One manager alone at the top all season is still
 * a card, so the floor is one row.
 */
export const tabellenfuehrer: WrappedBuilder = (input) =>
  leaderboard(
    {
      id: 'tabellenfuehrer',
      emoji: '☀️',
      title: 'Platz an der Sonne',
      kicker: 'Spieltage an der Tabellenspitze',
      tone: 'grass',
      group: 'table',
      note: input.isDuelMode
        ? 'Gezählt nach der Duell-Tabelle, nach jedem Spieltag.'
        : 'Gezählt nach der Tabelle, nach jedem Spieltag.',
    },
    endOfTable(input, 'top'),
    { figure: plainFigure('Spieltage auf Platz 1'), minRows: 1 },
  )

/** **Rote Laterne** — matchdays spent bottom of the table. */
export const roteLaterne: WrappedBuilder = (input) =>
  leaderboard(
    {
      id: 'rote-laterne',
      emoji: '🏮',
      title: 'Die Rote Laterne',
      kicker: 'Spieltage auf dem letzten Platz',
      tone: 'rust',
      group: 'table',
      note: 'Wer ganz unten stand, nach jedem Spieltag gezählt.',
    },
    endOfTable(input, 'bottom'),
    { figure: plainFigure('Spieltage ganz unten'), minRows: 1 },
  )

/**
 * **Fahrstuhl** — the biggest climbs and crashes between two consecutive
 * matchdays, both on one card, ranked by how many places changed.
 */
export const fahrstuhl: WrappedBuilder = (input) => {
  const table = tableByDay(input)
  const days = [...table.keys()].sort((left, right) => left - right)
  const byId = managersById(input)
  const moves: Entry[] = []
  for (let index = 1; index < days.length; index += 1) {
    const before = table.get(days[index - 1] ?? 0)
    const after = table.get(days[index] ?? 0)
    if (before === undefined || after === undefined) continue
    for (const [managerId, place] of after) {
      const was = before.get(managerId)
      const manager = byId.get(managerId)
      if (was === undefined || manager === undefined || was === place) continue
      const change = was - place
      moves.push({
        id: `${managerId}-${String(days[index])}`,
        face: managerFace(manager),
        score: Math.abs(change),
        value: `${change > 0 ? '+' : '−'}${String(Math.abs(change))} ${
          Math.abs(change) === 1 ? 'Platz' : 'Plätze'
        }`,
        secondary: `Spieltag ${String(days[index])} · ${String(was)}. → ${String(place)}.`,
        isViewer: manager.isViewer,
        tone: change > 0 ? 'positive' : 'negative',
      })
    }
  }
  // Ties go to the climb, then to the later matchday: the fresher story.
  moves.sort(
    byScore(
      (left, right) =>
        (left.tone === 'positive' ? 0 : 1) -
          (right.tone === 'positive' ? 0 : 1) ||
        right.id.localeCompare(left.id),
    ),
  )
  return leaderboard(
    {
      id: 'fahrstuhl',
      emoji: '🛗',
      title: 'Der Fahrstuhl',
      kicker: 'Die größten Sprünge und Stürze von einem Spieltag zum nächsten',
      tone: 'night',
      group: 'table',
    },
    moves,
    {
      figure: (entry) => ({
        value: entry.tone === 'negative' ? -entry.score : entry.score,
        format: 'signed',
        caption: 'Plätze an einem Spieltag',
      }),
    },
  )
}

/* -------------------------------------------------------------------------- */
/* Streaks                                                                    */
/* -------------------------------------------------------------------------- */

type Outcome = 'win' | 'loss' | 'other'

interface Series {
  /** `day → managerId → outcome`, for managers who played that day. */
  outcomes: Map<number, Map<string, Outcome>>
  days: number[]
  unit: { one: string; many: string }
  note: string
}

/** A duel league's results, off each day's pairings. */
function duelSeries(input: WrappedInput, want: 'win' | 'loss'): Series {
  const outcomes = new Map<number, Map<string, Outcome>>()
  for (const day of input.days) {
    const points = new Map(
      day.table.map((line) => [line.managerId, line.points]),
    )
    const byManager = new Map<string, Outcome>()
    for (const line of day.table) {
      if (line.opponentId === undefined) continue
      const theirs = points.get(line.opponentId)
      if (theirs === undefined) continue
      byManager.set(
        line.managerId,
        line.points > theirs ? 'win' : line.points < theirs ? 'loss' : 'other',
      )
    }
    if (byManager.size > 0) outcomes.set(day.day, byManager)
  }
  return {
    outcomes,
    days: [...outcomes.keys()].sort((left, right) => left - right),
    unit:
      want === 'win'
        ? { one: 'Duellsieg', many: 'Duellsiege' }
        : { one: 'Duellniederlage', many: 'Duellniederlagen' },
    note:
      want === 'win'
        ? 'Ein Sieg ist ein gewonnenes Duell.'
        : 'Eine Niederlage ist ein verlorenes Duell.',
  }
}

/**
 * A classic league's results, by **matchday placement** among the managers
 * who played — the three readings the report's
 * [Serien](../dritteHalbzeit/streakPages.ts) page uses: winning the matchday,
 * the podium, and the bottom third.
 */
function classicSeries(
  input: WrappedInput,
  kind: 'win' | 'podium' | 'bottom',
): Series | undefined {
  const outcomes = new Map<number, Map<string, Outcome>>()
  let field = 0
  for (const day of input.days) {
    const scores = [...day.squads.entries()].map(([managerId, squad]) => ({
      managerId,
      points: squad.points,
    }))
    if (scores.length === 0) continue
    field = Math.max(field, scores.length)
    const places = new Map<string, number>()
    const sorted = [...scores].sort((left, right) => right.points - left.points)
    let place = 0
    let previous: number | undefined
    sorted.forEach((entry, index) => {
      if (previous === undefined || entry.points !== previous) {
        place = index + 1
        previous = entry.points
      }
      places.set(entry.managerId, place)
    })
    const bottomFrom = scores.length - Math.floor(scores.length / 3) + 1
    const byManager = new Map<string, Outcome>()
    for (const [managerId, at] of places) {
      const good =
        kind === 'win'
          ? at === 1
          : kind === 'podium'
            ? at <= 3
            : at < bottomFrom
      byManager.set(managerId, good ? 'win' : 'loss')
    }
    outcomes.set(day.day, byManager)
  }
  if (kind === 'podium' && field <= 3) return undefined
  if (kind === 'bottom' && field < 6) return undefined

  const labels = {
    win: {
      unit: { one: 'Spieltagssieg', many: 'Spieltagssiege' },
      note: 'Ein Sieg ist ein gewonnener Spieltag.',
    },
    podium: {
      unit: { one: 'Podestplatz', many: 'Podestplätze' },
      note: 'Spieltagssiege in Serie gab es nicht — also zählt das Podest.',
    },
    bottom: {
      unit: { one: 'Spieltag im Keller', many: 'Spieltage im Keller' },
      note: 'Eine Niederlage ist ein Spieltag im unteren Drittel.',
    },
  }[kind]
  return {
    outcomes,
    days: [...outcomes.keys()].sort((left, right) => left - right),
    ...labels,
  }
}

/** A run needs two to be a run. */
const MIN_RUN = 2

function streakEntries(
  input: WrappedInput,
  series: Series,
  want: Outcome,
): Entry[] {
  const lastDay = series.days.at(-1)
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const run = longestRun(
      series.days,
      (day) => series.outcomes.get(day)?.get(manager.id) === want,
    )
    if (run.length < MIN_RUN) continue
    const running = run.to === lastDay
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: run.length,
      value: `${String(run.length)} in Folge`,
      secondary: `${dayRange(run.from, run.to)}${running ? ' · läuft noch' : ''}`,
      isViewer: manager.isViewer,
      tone: want === 'win' ? 'positive' : 'negative',
    })
  }
  // Level runs: the one still going first, then the more recent one.
  return entries.sort(
    byScore((left, right) =>
      (right.secondary ?? '').localeCompare(left.secondary ?? ''),
    ),
  )
}

/**
 * **Die längste Siegesserie** — the season's longest run, not the current one.
 *
 * A duel league counts duel wins. A classic league counts matchday wins, and
 * where nobody won two in a row it falls back to podium places — the same
 * order of readings the report's *Serien* page tries.
 */
export const siegesserie: WrappedBuilder = (input) => {
  const candidates = input.isDuelMode
    ? [duelSeries(input, 'win')]
    : [classicSeries(input, 'win'), classicSeries(input, 'podium')]
  for (const series of candidates) {
    if (series === undefined) continue
    const entries = streakEntries(input, series, 'win')
    if (entries.length === 0) continue
    return leaderboard(
      {
        id: 'siegesserie',
        emoji: '🔥',
        title: 'Nicht zu stoppen',
        kicker: 'Die längste Siegesserie der Saison',
        tone: 'grass',
        group: 'table',
        note: series.note,
      },
      entries,
      { figure: plainFigure(`${series.unit.many} am Stück`), minRows: 1 },
    )
  }
  return null
}

/**
 * **Die längste Niederlagenserie.** A duel league counts lost duels. In a
 * classic league *not winning the matchday* is what almost everybody does
 * almost every week, so it reads the bottom third instead, and in a league
 * too small for one, the places off the podium.
 */
export const niederlagenserie: WrappedBuilder = (input) => {
  const candidates = input.isDuelMode
    ? [duelSeries(input, 'loss')]
    : [classicSeries(input, 'bottom'), classicSeries(input, 'podium')]
  for (const series of candidates) {
    if (series === undefined) continue
    const entries = streakEntries(input, series, 'loss')
    if (entries.length === 0) continue
    const offPodium = series.unit.one === 'Podestplatz'
    const note = offPodium
      ? 'Eine Niederlage ist ein Spieltag neben dem Podest.'
      : series.note
    const caption = offPodium
      ? 'Spieltage neben dem Podest am Stück'
      : `${series.unit.many} am Stück`
    return leaderboard(
      {
        id: 'niederlagenserie',
        emoji: '🧊',
        title: 'Der lange Winter',
        kicker: 'Die längste Niederlagenserie der Saison',
        tone: 'rust',
        group: 'table',
        note,
      },
      entries,
      { figure: plainFigure(caption), minRows: 1 },
    )
  }
  return null
}

/** The card is a short list on purpose: five duels, not twenty. */
const CLOSEST_DUELS = 5

/**
 * **Die knappsten Duelle** — the season's five smallest margins, a draw
 * first. Duel leagues only: a classic league has no pairings to measure.
 *
 * Each duel is one row, under its winner's face with the loser named beneath;
 * a draw has no winner and stands under whichever of the two the table lists
 * first. The reader's row is marked whichever side they were on.
 */
export const knappsteDuelle: WrappedBuilder = (input) => {
  if (!input.isDuelMode) return null
  const byId = managersById(input)
  const entries: (Entry & { day: number })[] = []
  for (const day of input.days) {
    const points = new Map(
      day.table.map((line) => [line.managerId, line.points]),
    )
    const seen = new Set<string>()
    for (const line of day.table) {
      if (line.opponentId === undefined || seen.has(line.managerId)) continue
      const theirs = points.get(line.opponentId)
      const own = byId.get(line.managerId)
      const other = byId.get(line.opponentId)
      if (theirs === undefined || own === undefined || other === undefined) {
        continue
      }
      seen.add(line.managerId).add(line.opponentId)
      const ownWon = line.points >= theirs
      const winner = ownWon ? own : other
      const loser = ownWon ? other : own
      const high = Math.max(line.points, theirs)
      const low = Math.min(line.points, theirs)
      const margin = high - low
      entries.push({
        id: `${winner.id}-${loser.id}-${String(day.day)}`,
        day: day.day,
        face: managerFace(winner, `gegen ${loser.name}`),
        score: margin,
        value: margin === 0 ? 'Unentschieden' : pointsLabel(margin),
        secondary: `Spieltag ${String(day.day)} · ${high.toLocaleString('de-DE')} : ${low.toLocaleString('de-DE')}`,
        isViewer: winner.isViewer || loser.isViewer,
      })
    }
  }
  // Smallest margin first; level margins go to the later matchday.
  entries.sort(
    (left, right) => left.score - right.score || right.day - left.day,
  )
  return leaderboard(
    {
      id: 'knappste-duelle',
      emoji: '🔪',
      title: 'Auf Messers Schneide',
      kicker: 'Die fünf knappsten Duelle der Saison',
      tone: 'night',
      group: 'table',
    },
    entries,
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: entry.score === 1 ? 'Punkt Unterschied' : 'Punkte Unterschied',
      }),
      limit: CLOSEST_DUELS,
    },
  )
}
