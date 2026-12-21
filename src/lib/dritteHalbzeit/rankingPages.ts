import { CATEGORY_LABEL } from '@/lib/dritteHalbzeit/events'
import {
  activeManagers,
  barOf,
  countCategory,
  fieldedOf,
  goalsOf,
  hasBreakdowns,
  managerFace,
  marketValueOf,
  minutesPlayed,
  perMillionLabel,
  pointsLabel,
  pointsPerMillion,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  PageGroup,
  PageTone,
  RankRow,
  ReportInput,
  ReportManager,
} from '@/lib/dritteHalbzeit/types'
import { delta, moneyShort } from '@/lib/format'

/**
 * **Rankings of the whole league, not just its winner.**
 *
 * Most of this report's league pages name one manager and move on: the
 * *Sparfuchs* was a footnote under *Protzkader*, the *Kartenkönig* a line on
 * the closing page. Andreas' complaint was the obvious one — the figure is
 * worth seeing for everybody, in order, with his own row marked, because that
 * is the version you argue about.
 *
 * So the figures below are drawn as full tables. Every manager who has one is
 * a row; nobody is truncated; the reader's row is marked by the player, which
 * is what `isViewer` on a row is for. Long pages scroll (they have since
 * e17a54b) and the shared image caps its rows rather than growing without
 * limit — see [`share.ts`](./share.ts).
 *
 * **Which measure each one uses** is in
 * [the docs](../../../docs/pages/dritte-halbzeit.md#the-pages), per page, and
 * the rule is the one in [`standings.ts`](../story/standings.ts): a page about
 * the competition ranks by duel points in a duel league, and a page about
 * *scoring* — which is all of these — ranks by Kickbase points in every league.
 */

/** One full-league table, described rather than written out. */
interface LeagueRanking {
  id: string
  emoji: string
  title: string
  kicker: string
  tone: PageTone
  group: PageGroup
  /** Where it starts before the viewer and the figures move it. */
  priority: number
  /** The manager's figure, or `undefined` to leave them off the table. */
  value: (input: ReportInput, manager: ReportManager) => number | undefined
  /** How the figure is spelled on the row. */
  label: (value: number, manager: ReportManager, input: ReportInput) => string
  /** One line under the name. */
  secondary?: (
    value: number,
    manager: ReportManager,
    input: ReportInput,
  ) => string | undefined
  /** Low wins — a table of who gave away the most is still high-first. */
  ascending?: boolean
  /** Fewer rows than this and there is no ranking, only a fact. */
  minimum?: number
  /** Every row must clear this, or the page drops out as "nothing happened". */
  requiresNonZero?: boolean
  /** The page needs breakdowns to have come back at all. */
  needsBreakdowns?: boolean
  /** Always in the story — see `pinned` on the page. */
  pinned?: boolean
  note?: (
    rows: ReadonlyArray<{ manager: ReportManager; value: number }>,
  ) => string | undefined
}

/** The floor for every one of these: two rows is the shortest real ranking. */
const MIN_ROWS = 2

function leagueRanking(spec: LeagueRanking): PageBuilder {
  return (input) => {
    if (spec.needsBreakdowns === true && !hasBreakdowns(allFieldedOf(input))) {
      return null
    }

    const scored = activeManagers(input)
      .map((manager) => ({ manager, value: spec.value(input, manager) }))
      .filter(
        (entry): entry is { manager: ReportManager; value: number } =>
          entry.value !== undefined,
      )
      .sort((left, right) =>
        spec.ascending === true
          ? left.value - right.value
          : right.value - left.value,
      )

    if (scored.length < (spec.minimum ?? MIN_ROWS)) return null
    if (
      spec.requiresNonZero === true &&
      scored.every((entry) => entry.value === 0)
    ) {
      return null
    }

    const max = Math.max(...scored.map((entry) => Math.abs(entry.value)))
    const rows: RankRow[] = scored.map(({ manager, value }) => {
      const secondary = spec.secondary?.(value, manager, input)
      return {
        id: manager.id,
        face: managerFace(manager),
        value: spec.label(value, manager, input),
        ...(secondary === undefined ? {} : { secondary }),
        bar: barOf(
          spec.ascending === true ? max - Math.abs(value) : Math.abs(value),
          max,
        ),
        isViewer: manager.isViewer,
      }
    })

    const note = spec.note?.(scored)

    return {
      id: spec.id,
      shape: 'rank',
      scope: 'league',
      group: spec.group,
      emoji: spec.emoji,
      tone: spec.tone,
      priority: spec.priority + viewerEdge(rows),
      spotlight: rows[0]?.isViewer === true || rows.at(-1)?.isViewer === true,
      ...(spec.pinned === true ? { pinned: true } : {}),
      kicker: spec.kicker,
      title: spec.title,
      rows,
      ...(note === undefined ? {} : { note }),
    }
  }
}

function allFieldedOf(input: ReportInput) {
  return [...input.squads.values()].flatMap((squad) => squad.fielded)
}

/** A ranking the reader tops or props up is worth showing them. */
function viewerEdge(rows: readonly RankRow[]): number {
  if (rows[0]?.isViewer === true || rows.at(-1)?.isViewer === true) return 10
  return rows.some((row) => row.isViewer === true) ? 4 : 0
}

/* -------------------------------------------------------------------------- */

/**
 * **Sparfuchs** — Kickbase points per million euros of the **eleven he
 * actually fielded**, which is the honest version of the figure.
 *
 * The old line under *Protzkader* divided by the whole squad's value, bench
 * included, so a manager carrying two expensive reserves was punished for
 * players who could not score for him. Fielded value only, which is the rule
 * the rest of the report runs on anyway.
 *
 * Kickbase points in every league: this is a question about scoring, not about
 * the table.
 */
export const sparfuchs = leagueRanking({
  id: 'sparfuchs',
  emoji: '🦊',
  title: 'Sparfüchse',
  kicker: 'Punkte je Million aufgestellten Marktwerts',
  tone: 'lager',
  group: 'money',
  priority: 52,
  value: (input, manager) =>
    pointsPerMillion(
      manager.points,
      marketValueOf(fieldedOf(input, manager.id)),
    ),
  label: (value) => perMillionLabel(value),
  secondary: (_value, manager, input) => {
    const spent = marketValueOf(fieldedOf(input, manager.id))
    return spent === undefined ? undefined : moneyShort(spent)
  },
  note: (rows) =>
    rows[0] === undefined
      ? undefined
      : `${rows[0].manager.name} holt am meisten aus dem Geld — ${perMillionLabel(rows[0].value)}.`,
})

/**
 * **Die teuerste Elf** — what each manager put on the pitch, in euros.
 *
 * Not the squad: the eleven. *Protzkader* already ranks the squad, and the two
 * disagree often enough to be worth both — a manager can field his cheap half
 * and sit on the expensive one.
 */
export const teuersteElf = leagueRanking({
  id: 'teuerste-elf',
  emoji: '💎',
  title: 'Die teuerste Elf',
  kicker: 'Marktwert der Startelf beim Anpfiff',
  tone: 'lager',
  group: 'money',
  priority: 46,
  value: (input, manager) => marketValueOf(fieldedOf(input, manager.id)),
  label: (value) => moneyShort(value),
  secondary: (value, manager) =>
    perMillionLabel(pointsPerMillion(manager.points, value)),
  note: (rows) => {
    const top = rows[0]
    const bottom = rows.at(-1)
    if (top === undefined || bottom === undefined || top === bottom) {
      return undefined
    }
    return `${top.manager.name} stellt ${moneyShort(top.value - bottom.value)} mehr auf als ${bottom.manager.name}.`
  },
})

/**
 * **Die Torjäger-Tabelle** — goals scored by a manager's starters.
 *
 * The honour *Torjäger* on the closing page named one manager; this is the
 * whole column, which is the thing that settles the argument.
 */
export const torjaegerTabelle = leagueRanking({
  id: 'torjaeger-tabelle',
  emoji: '⚽️',
  title: 'Torjäger-Tabelle',
  kicker: `${CATEGORY_LABEL.goal} aus der Startelf`,
  tone: 'grass',
  group: 'anatomy',
  priority: 50,
  needsBreakdowns: true,
  requiresNonZero: true,
  value: (input, manager) => goalsOf(fieldedOf(input, manager.id)),
  label: (value) => `${String(value)} ${value === 1 ? 'Tor' : 'Tore'}`,
  secondary: (_value, manager, input) => {
    const assists = countCategory(fieldedOf(input, manager.id), 'assist')
    return assists === 0
      ? undefined
      : `${String(assists)} ${assists === 1 ? 'Vorlage' : 'Vorlagen'}`
  },
  note: (rows) =>
    rows.filter((entry) => entry.value === 0).length === 0
      ? undefined
      : `${String(rows.filter((entry) => entry.value === 0).length)} Manager blieben ohne Tor.`,
})

/**
 * **Die Kartenlese** — bookings collected by a manager's starters, a red
 * weighted as three and a second yellow as two.
 *
 * The same weighting the *Kartenkönig* honour uses, for the same reason: one
 * sending-off outranks two yellows in the order a reader would put them in.
 */
export const kartenlese = leagueRanking({
  id: 'kartenlese',
  emoji: '🟥',
  title: 'Die Kartenlese',
  kicker: 'Was sich die Startelf eingefangen hat',
  tone: 'rust',
  group: 'anatomy',
  priority: 48,
  needsBreakdowns: true,
  requiresNonZero: true,
  value: (input, manager) => cardWeightOf(input, manager),
  label: (_value, manager, input) => cardLabelOf(input, manager),
  secondary: (value) => `${String(value)} Strafpunkte im Vergleich`,
  note: (rows) => {
    const clean = rows.filter((entry) => entry.value === 0).length
    return clean === 0
      ? undefined
      : `${String(clean)} Manager kamen ohne Karte durch — eine davon ist Glück.`
  },
})

/**
 * **Die Effizienzmaschine** — what the eleven scored, divided by the minutes
 * those players actually spent on the pitch. The matchday's cut of the
 * [Saison-Wrapped](../wrapped/lineups.ts)'s card of the same name.
 *
 * Only a player whose minutes are known counts, on both sides of the
 * division — see [`minutesPlayed`](./helpers.ts).
 */
export const punkteProMinute = leagueRanking({
  id: 'punkte-pro-minute',
  emoji: '⚡️',
  title: 'Die Effizienzmaschine',
  kicker: 'Punkte je gespielter Minute',
  tone: 'night',
  group: 'anatomy',
  priority: 47,
  pinned: true,
  value: (input, manager) => {
    const { points, minutes } = timedOf(input, manager)
    // Ranked on what the row shows: level to the second place is level.
    return minutes <= 0 ? undefined : Math.round((points / minutes) * 100) / 100
  },
  label: (value) =>
    `${value.toLocaleString('de-DE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} Pkt/Min.`,
  secondary: (_value, manager, input) => {
    const { points, minutes } = timedOf(input, manager)
    return `${pointsLabel(points)} in ${minutes.toLocaleString('de-DE')} Min.`
  },
  note: () =>
    'Punkte der Startelf, geteilt durch die Minuten, die sie wirklich auf dem Platz stand.',
})

/** Points and minutes of the fielded players whose minutes are known. */
function timedOf(
  input: ReportInput,
  manager: ReportManager,
): { points: number; minutes: number } {
  let points = 0
  let minutes = 0
  for (const player of fieldedOf(input, manager.id)) {
    const played = minutesPlayed(player)
    if (played === undefined) continue
    points += player.points
    minutes += played
  }
  return { points, minutes }
}

/**
 * **Das Nachspiel** — what Kickbase added to or took from a manager's eleven
 * *after* the final whistle, net.
 *
 * The same figure the [breakdown dialog](../../components/player/PlayerMatchEventsDialog.tsx)
 * closes a player's account with, summed over the eleven. Kickbase keeps
 * correcting for about three days, so the table read on Sunday night is not
 * yet the one read on Wednesday — the note says so.
 */
export const nachspiel = leagueRanking({
  id: 'nachspiel',
  emoji: '🧾',
  title: 'Das Nachspiel',
  kicker: 'Was Kickbase nach Abpfiff korrigiert hat',
  tone: 'lager',
  group: 'anatomy',
  priority: 44,
  needsBreakdowns: true,
  requiresNonZero: true,
  value: (input, manager) => {
    const own = fieldedOf(input, manager.id).filter(
      (player) => player.hasBreakdown,
    )
    if (own.length === 0) return undefined
    return own.reduce((sum, player) => sum + (player.correction ?? 0), 0)
  },
  label: (value) => `${delta(value)} Pkt`,
  secondary: (_value, manager, input) => {
    const touched = fieldedOf(input, manager.id).filter(
      (player) => player.correction !== undefined,
    ).length
    if (touched === 0) return 'Keine Korrektur'
    return touched === 1
      ? '1 Spieler korrigiert'
      : `${String(touched)} Spieler korrigiert`
  },
  note: () =>
    'Punkte, die der Startelf nach dem Schlusspfiff gutgeschrieben oder abgezogen wurden. Kickbase korrigiert noch etwa drei Tage nach.',
})

function cardWeightOf(input: ReportInput, manager: ReportManager): number {
  const own = fieldedOf(input, manager.id)
  return (
    countCategory(own, 'yellow') +
    countCategory(own, 'secondYellow') * 2 +
    countCategory(own, 'red') * 3
  )
}

function cardLabelOf(input: ReportInput, manager: ReportManager): string {
  const own = fieldedOf(input, manager.id)
  const yellow = countCategory(own, 'yellow')
  const second = countCategory(own, 'secondYellow')
  const red = countCategory(own, 'red')
  const parts = [
    ...(yellow > 0 ? [`${String(yellow)}× 🟨`] : []),
    ...(second > 0 ? [`${String(second)}× 🟨🟥`] : []),
    ...(red > 0 ? [`${String(red)}× 🟥`] : []),
  ]
  return parts.length === 0 ? 'blütenweiß' : parts.join(' · ')
}

/** The full-league tables, in storyline order. */
export const RANKING_PAGE_BUILDERS: readonly PageBuilder[] = [
  sparfuchs,
  teuersteElf,
  torjaegerTabelle,
  kartenlese,
  punkteProMinute,
  nachspiel,
]
