import { delta, kickoff as formatKickoff, placement } from '@/lib/format'
import type { RankRow, StatLine } from '@/lib/story/types'
import { LINEUP_SIZE } from '@/lib/lineup'
import {
  activeManagers,
  average,
  barOf,
  count,
  dealsOf,
  emptySlotCostOf,
  emptySlotsOf,
  elevenOf,
  expectedOrZero,
  expectedTotal,
  forecastNote,
  forecastTable,
  hasForecast,
  isDoubtful,
  managerFace,
  moneyLabel,
  playedBefore,
  pointsLabel,
  soleEnd,
  topRated,
  viewerOf,
  type ForecastRow,
} from '@/lib/vorgluehen/helpers'
import type { PreviewBuilder, PreviewInput } from '@/lib/vorgluehen/types'

/**
 * **The two pages that are always there** — the way in and the curtain.
 *
 * Neither competes for a slot and neither counts against a group, which is the
 * first of the [four ordering rules](../story/order.ts). They are in their own
 * file because they are the only two builders whose *absence* would change the
 * shape of the story rather than just its contents.
 */

/* -------------------------------------------------------------------------- */
/* Die Prognose                                                               */
/* -------------------------------------------------------------------------- */

/**
 * **Die Prognose** — what the reader's own weekend is expected to come to.
 *
 * The eleven's expected points with the band under it, the place that would
 * buy among the league's elevens, and the gap to the manager the model likes
 * most. In a duel league the duel leads instead, because the result is what
 * happens to the reader that weekend and the matchday place is a footnote to
 * it — the same swap the [report's opening](../dritteHalbzeit/report.ts)
 * makes.
 *
 * **It never drops out while the reader is a member of the league.** Without a
 * forecast it becomes a plain *Dein Spieltag*: the countdown to the first
 * kick-off and how many of the eleven slots are filled. A story that opened on
 * nothing would be a story that failed to start.
 */
export const prognose: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined) return null

  const eleven = elevenOf(input, me.id)
  const mine = expectedTotal(eleven)
  const table = forecastTable(input)
  const place = table.findIndex((row) => row.manager.id === me.id) + 1
  const leader = table[0]

  /* Two different "there is nothing to forecast" cases, one page.
     Without a model there are no numbers; without an eleven there is nothing
     to apply them to, and an opening page reading −1100 erwartete Punkte is a
     true figure that tells the reader the wrong thing — what they need to see
     first is that they have not picked a team. */
  if (!hasForecast(input) || eleven.length === 0) return deinSpieltag(input)

  const lines: StatLine[] = [
    {
      label: 'Spanne des Modells',
      value: `${pointsLabel(mine.low)} – ${pointsLabel(mine.high)}`,
    },
  ]

  const duel = duelOf(input, me.id)
  if (duel !== undefined) {
    const theirs = expectedTotal(elevenOf(input, duel.id))
    const gap = mine.total - theirs.total
    lines.unshift({
      label: `Dein Duell gegen ${duel.name}`,
      value: `${pointsLabel(theirs.total)} · ${delta(Math.round(gap))} Pkt`,
      tone: gap >= 0 ? 'positive' : 'negative',
    })
  } else if (place > 0) {
    lines.unshift({
      label: 'Vorhergesagter Platz',
      value: `${placement(place)} von ${String(table.length)}`,
    })
  }

  /* **Against the reader's own season**, which is the comparison a reader
     makes first: is this a good week for *me*? The running matchday is left
     out, so the line means the same before kick-off and once it is live. */
  const seasonAverage = average(
    playedBefore(input, me).map((entry) => entry.points),
  )
  if (seasonAverage !== undefined) {
    const versus = Math.round(mine.total - seasonAverage)
    lines.push({
      label: `Dein Schnitt: ${pointsLabel(seasonAverage)}`,
      value:
        versus >= 0
          ? `${delta(versus)} Pkt drüber`
          : `${String(Math.abs(versus))} Pkt drunter`,
      tone: versus >= 0 ? 'positive' : 'negative',
    })
  }
  const star = topRated(eleven)
  if (star !== undefined && expectedOrZero(star) > 0) {
    lines.push({
      label: `Dein Bester: ${star.name}`,
      value: pointsLabel(expectedOrZero(star)),
    })
  }

  if (leader !== undefined && leader.manager.id !== me.id) {
    lines.push({
      label: `Rückstand auf ${leader.manager.name}`,
      value: pointsLabel(leader.expected.total - mine.total),
    })
  }
  if (mine.penalty > 0) {
    lines.push({
      label:
        eleven.length === 10
          ? 'Ein Platz leer'
          : `${String(11 - eleven.length)} Plätze leer`,
      value: `−${pointsLabel(mine.penalty)}`,
      tone: 'negative',
    })
  }
  if (mine.unrated > 0) {
    lines.push({
      label: 'Ohne Prognose',
      value: `${String(mine.unrated)} von ${String(eleven.length)}`,
    })
  }

  return {
    id: 'prognose',
    shape: 'stat',
    scope: 'me',
    group: 'opening',
    emoji: '🔮',
    tone: 'grass',
    priority: 100,
    kicker: `${String(input.day)}. Spieltag`,
    title: duel === undefined ? 'Dein Wochenende' : 'Dein Duell',
    face: managerFace(me),
    figure: {
      value: Math.round(mine.total),
      format: 'points',
      caption: 'erwartete Punkte',
      animate: true,
    },
    lines,
    note: forecastNote(input),
  }
}

/**
 * The opening page with no model behind it — a different competition, or a
 * matchday the run has not reached.
 *
 * It says what it can actually see: when the weekend starts, and whether the
 * reader has finished picking a team. Nothing here is a prediction, so nothing
 * here carries the forecast footnote.
 */
function deinSpieltag(input: PreviewInput): ReturnType<PreviewBuilder> {
  const me = viewerOf(input)
  if (me === undefined) return null

  const lines: StatLine[] = []
  if (input.kickoff !== undefined) {
    lines.push({ label: 'Anpfiff', value: formatKickoff(input.kickoff) })
  }
  lines.push({
    label: 'Aufgestellt',
    value: `${String(me.fieldedCount)} von 11`,
    tone: me.fieldedCount >= 11 ? 'positive' : 'negative',
  })
  if (me.fieldedCount < LINEUP_SIZE) {
    lines.push({
      label: 'Das kostet',
      value: `−${pointsLabel(emptySlotCostOf(me))}`,
      tone: 'negative',
    })
  }
  lines.push({
    label: 'Spiele am Spieltag',
    value: String(input.fixtures.length),
  })

  return {
    id: 'prognose',
    shape: 'stat',
    scope: 'me',
    group: 'opening',
    emoji: '⚽️',
    tone: 'grass',
    priority: 100,
    kicker: `${String(input.day)}. Spieltag`,
    title:
      me.fieldedCount === 0 ? 'Du hast niemanden aufgestellt' : 'Dein Spieltag',
    face: managerFace(me),
    figure: {
      value: me.fieldedCount,
      format: 'plain',
      caption: 'Spieler aufgestellt',
      animate: true,
    },
    lines,
    note:
      me.fieldedCount === 0
        ? 'Ohne Elf keine Prognose — jeder leere Platz kostet 100 Punkte.'
        : 'Für diesen Spieltag gibt es keine Prognose.',
  }
}

/** The reader's duel opponent, where the league plays duels and names one. */
function duelOf(
  input: PreviewInput,
  managerId: string,
): { id: string; name: string } | undefined {
  if (!input.isDuelMode) return undefined
  const me = input.managers.find((manager) => manager.id === managerId)
  const opponentId = me?.duel?.opponentId
  if (opponentId === undefined) return undefined
  const opponent = input.managers.find((manager) => manager.id === opponentId)
  if (opponent === undefined) return undefined
  return { id: opponent.id, name: opponent.name }
}

/* -------------------------------------------------------------------------- */
/* Das Orakel                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * **Das Orakel** — the whole league's matchday, predicted, and the page the
 * story closes on.
 *
 * Every manager's eleven ranked by what the model expects of it, the reader's
 * row marked, and **one pre-match title each** — chosen the way the report's
 * [Siegerehrung](../dritteHalbzeit/siegerehrung.ts) chooses its honours: every
 * title a manager holds is weighed by how good it is plus how clearly they
 * hold it, and the best one is read out. See {@link oracleTitles}.
 *
 * A manager who named no team stays in the table, at the bottom, marked as
 * not having picked one — leaving them out made the league look smaller than
 * it is and let the absentee off.
 *
 * When the top two are inside each other's bands, the caption says it is a
 * coin toss instead of naming a winner the model cannot actually separate.
 *
 * It used to sign off promising that the Dritte Halbzeit would mark it on
 * Sunday. The report cannot: the pointcast file for a matchday is gone the
 * night after (see the docs' *Phase 2 is not buildable*), so the promise is
 * gone too until the forecast is frozen somewhere a report can read it.
 *
 * Drops out when there is no forecast, or fewer than two managers named a
 * team.
 */
export const orakel: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const table = forecastTable(input)
  if (table.length < 2) return null

  const best = table[0]
  const second = table[1]
  const worst = table.at(-1)
  if (best === undefined || second === undefined || worst === undefined) {
    return null
  }

  const titles = oracleTitles(input, table)

  const rows: RankRow[] = table.map((row, index) => {
    const title = titles.get(row.manager.id)
    return {
      id: row.manager.id,
      face: managerFace(row.manager, title?.title),
      value: pointsLabel(row.expected.total),
      secondary:
        title?.detail ??
        (row.expected.penalty > 0
          ? `−${pointsLabel(row.expected.penalty)} für leere Plätze`
          : `Spanne ${spanLabel(row)}`),
      bar: barOf(row.expected.total, Math.max(best.expected.total, 1)),
      isViewer: row.manager.isViewer,
      ...(index === 0
        ? { tone: 'positive' as const }
        : index === table.length - 1
          ? { tone: 'negative' as const }
          : {}),
    }
  })

  const absent = input.managers.filter(
    (manager) => elevenOf(input, manager.id).length === 0,
  )
  for (const manager of absent) {
    rows.push({
      id: manager.id,
      face: managerFace(manager),
      value: 'keine Elf',
      secondary: 'hat niemanden aufgestellt',
      isViewer: manager.isViewer,
      tone: 'negative',
    })
  }

  /* **A toss-up is said out loud.** The two are inside each other's bands
     when each one's expected total reaches the other's range. */
  const tossUp =
    second.expected.total >= best.expected.low &&
    best.expected.total <= second.expected.high

  return {
    id: 'orakel',
    shape: 'rank',
    scope: 'league',
    group: 'finale',
    emoji: '🧙',
    tone: 'night',
    priority: 95,
    kicker: 'Das Orakel',
    title: 'So geht der Spieltag aus',
    rows,
    figure: {
      value: Math.round(best.expected.total),
      format: 'points',
      caption: tossUp
        ? `Münzwurf zwischen ${best.manager.name} und ${second.manager.name}`
        : `${best.manager.name} wird Spieltagssieger`,
      animate: true,
    },
    note: forecastNote(
      input,
      absent.length === 0
        ? undefined
        : `${count(absent.length, 'Manager hat', 'Manager haben')} keine Elf`,
    ),
  }
}

function spanLabel(row: ForecastRow): string {
  return `${pointsLabel(row.expected.low)}–${pointsLabel(row.expected.high)}`
}

/** One pre-match title, for one manager. */
interface OracleTitle {
  managerId: string
  title: string
  detail: string
  margin: number
}

/**
 * **How good a pre-match title is**, before anybody has it — the Orakel's
 * half of the report's `APPEAL`.
 *
 * *Favorit* first, because it is the one thing the page is for. Then the ones
 * at somebody's expense — a manager asleep at the lineup, the outsider, the
 * one whose starters are all on crutches, the one who spent the week
 * shopping — and last the two that describe the band, which are true about
 * everybody and interesting about few.
 */
const ORACLE_APPEAL: Record<string, number> = {
  Favorit: 95,
  Schlafmütze: 88,
  Außenseiter: 84,
  Sorgenkind: 80,
  Großeinkäufer: 76,
  Wundertüte: 70,
  Beamter: 62,
}

/** How much a clear lead is worth on top, as in the Siegerehrung. */
const ORACLE_MARGIN_WORTH = 30

/**
 * **One title per manager**: every candidate they hold alone, the best one
 * kept. A tie is nobody's title, and the bottom of a ranking needs three
 * entries before it is a fact — {@link soleEnd} enforces both.
 */
export function oracleTitles(
  input: PreviewInput,
  table: readonly ForecastRow[],
): Map<string, OracleTitle> {
  const titles: OracleTitle[] = []
  const give = (
    found: { entry: ForecastRow; value: number; margin: number } | undefined,
    title: string,
    detail: (value: number, row: ForecastRow) => string,
    floor = Number.NEGATIVE_INFINITY,
  ) => {
    if (found === undefined || found.value <= floor) return
    titles.push({
      managerId: found.entry.manager.id,
      title,
      detail: detail(found.value, found.entry),
      margin: found.margin,
    })
  }

  const total = (row: ForecastRow) => row.expected.total
  const width = (row: ForecastRow) => row.expected.high - row.expected.low

  give(
    soleEnd(table, total, 'top'),
    'Favorit',
    (_value, row) => `Spanne ${spanLabel(row)}`,
  )
  give(
    soleEnd(table, total, 'bottom'),
    'Außenseiter',
    (_value, row) => `Spanne ${spanLabel(row)}`,
  )
  give(
    soleEnd(table, width, 'top'),
    'Wundertüte',
    (_value, row) => `alles zwischen ${spanLabel(row)}`,
  )
  give(
    soleEnd(table, width, 'bottom'),
    'Beamter',
    (value) => `Spanne nur ${pointsLabel(value)} breit`,
  )
  give(
    soleEnd(
      table,
      (row) => elevenOf(input, row.manager.id).filter(isDoubtful).length,
      'top',
    ),
    'Sorgenkind',
    (value) => `${count(value, 'fraglicher Starter', 'fragliche Starter')}`,
    0,
  )
  give(
    soleEnd(table, (row) => emptySlotsOf(row.manager), 'top'),
    'Schlafmütze',
    (value) => `${count(value, 'Platz', 'Plätze')} leer`,
    0,
  )
  give(
    soleEnd(table, (row) => dealsOf(input, row.manager.id).spent, 'top'),
    'Großeinkäufer',
    (value) => `${moneyLabel(value)} diese Woche ausgegeben`,
    0,
  )

  const chosen = new Map<string, { title: OracleTitle; appeal: number }>()
  for (const title of titles) {
    const appeal =
      (ORACLE_APPEAL[title.title] ?? 0) + title.margin * ORACLE_MARGIN_WORTH
    const held = chosen.get(title.managerId)
    if (held === undefined || appeal > held.appeal) {
      chosen.set(title.managerId, { title, appeal })
    }
  }
  const result = new Map(
    [...chosen.entries()].map(([managerId, entry]) => [managerId, entry.title]),
  )

  /* **Nobody leaves without one.** The titles above are won alone, so a
     manager who leads nothing and trails nothing would stand in the table
     bare — the Siegerehrung's fallback, before the fact: the runner-up is
     chasing, and whoever is left is simply there. */
  const favourite = table[0]
  table.forEach((row, index) => {
    if (result.has(row.manager.id)) return
    if (index === 1 && favourite !== undefined) {
      result.set(row.manager.id, {
        managerId: row.manager.id,
        title: 'Verfolger',
        detail: `${pointsLabel(favourite.expected.total - row.expected.total)} hinter ${favourite.manager.name}`,
        margin: 0,
      })
      return
    }
    if (index === 0) return
    result.set(row.manager.id, {
      managerId: row.manager.id,
      title: 'Graue Maus',
      detail:
        row.expected.penalty > 0
          ? `−${pointsLabel(row.expected.penalty)} für leere Plätze`
          : `Spanne ${spanLabel(row)}`,
      margin: 0,
    })
  })
  return result
}

/**
 * The duel-league variant of the Orakel: the same prediction, read as
 * pairings.
 *
 * It replaces the table rather than joining it, because in a duel league the
 * table is not what the weekend decides — five results are. Each row is one
 * pairing with the predicted winner first and the predicted margin beside him.
 */
export const orakelDuelle: PreviewBuilder = (input) => {
  if (!input.isDuelMode || !hasForecast(input)) return null

  const pairs = duelPairs(input)
  if (pairs.length === 0) return null

  const rows: RankRow[] = pairs.map((pair) => {
    const home = expectedTotal(elevenOf(input, pair.a.id))
    const away = expectedTotal(elevenOf(input, pair.b.id))
    const favourite = home.total >= away.total ? pair.a : pair.b
    const margin = Math.abs(home.total - away.total)
    return {
      id: `${pair.a.id}-${pair.b.id}`,
      face: managerFace(
        favourite,
        `gegen ${(favourite.id === pair.a.id ? pair.b : pair.a).name}`,
      ),
      value: `${pointsLabel(Math.max(home.total, away.total))} : ${pointsLabel(Math.min(home.total, away.total))}`,
      secondary:
        margin < 1 ? 'zu knapp zum Tippen' : `${pointsLabel(margin)} Vorsprung`,
      isViewer: pair.a.isViewer || pair.b.isViewer,
    }
  })

  return {
    id: 'orakel-duelle',
    shape: 'rank',
    scope: 'league',
    group: 'finale',
    emoji: '🧙',
    tone: 'night',
    priority: 95,
    kicker: 'Das Orakel',
    title: 'So gehen die Duelle aus',
    rows,
    note: forecastNote(input),
  }
}

/**
 * **This matchday's pairings**, each returned once.
 *
 * `hhoui` is mutual, but the pairing is still built defensively — a manager is
 * consumed once and one whose opponent is missing from the payload is simply
 * left out, which is the same rule [`useDuels`](../../api/hooks/useDuels.ts)
 * applies to the live page.
 *
 * Whether `hhoui` is even set for a matchday that has not kicked off is
 * **unverified**: neither league the token reaches plays duels. Every page
 * built on this therefore drops out on an empty list rather than assuming one.
 */
export function duelPairs(input: PreviewInput): Array<{
  a: PreviewInput['managers'][number]
  b: PreviewInput['managers'][number]
}> {
  if (!input.isDuelMode) return []
  const byId = new Map(input.managers.map((manager) => [manager.id, manager]))
  const seen = new Set<string>()
  const pairs: Array<{
    a: PreviewInput['managers'][number]
    b: PreviewInput['managers'][number]
  }> = []

  for (const manager of input.managers) {
    if (seen.has(manager.id)) continue
    const opponentId = manager.duel?.opponentId
    if (opponentId === undefined || opponentId === manager.id) continue
    const opponent = byId.get(opponentId)
    if (opponent === undefined || seen.has(opponent.id)) continue
    seen.add(manager.id)
    seen.add(opponent.id)
    pairs.push({ a: manager, b: opponent })
  }

  return pairs
}

/** Managers who named a team, for the pages that rank them. */
export { activeManagers }
