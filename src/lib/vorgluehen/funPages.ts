import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import {
  arrivalsOf,
  barOf,
  elevenOf,
  expectedOrZero,
  managerFace,
  moneyLabel,
  pointsLabel,
  squadOf,
} from '@/lib/vorgluehen/helpers'
import type {
  PreviewBuilder,
  PreviewInput,
  PreviewManager,
} from '@/lib/vorgluehen/types'
import type { RankRow } from '@/lib/story/types'

/**
 * **The pub half of the Vorglühen** — the streaks on the line this weekend,
 * and who spent the week pulling his squad apart.
 *
 * They are the forecast's counterparts to the report's `fun` group, and they
 * are here for the same reason that one exists: forty-odd builders competed
 * for eight middle slots, every one of these carries a lower priority than the
 * league table, and so none of them was ever read. The `fun` group has a floor
 * of three slots — see [`RESERVED_GROUPS`](../story/order.ts).
 *
 * Nothing here costs a request. The streaks come out of `season` on each
 * manager, which the fan-out fetches for the form pages anyway; the rebuilding
 * comes out of `arrivals` and `departures`, each manager's own transfer log
 * cut at the previous matchday's last kick-off.
 */

/* -------------------------------------------------------------------------- */
/* Serien auf dem Spiel                                                       */
/* -------------------------------------------------------------------------- */

/** A run of three is a streak; two is a pair of results. */
const MIN_RUN = 3

/**
 * **Serien auf dem Spiel** — the running streaks this matchday can extend or
 * end, and who has to do it.
 *
 * The counterpart of the report's [Serien](../dritteHalbzeit/streakPages.ts),
 * and it now names **the same streaks**: a win is a duel win in a duel league
 * and winning the matchday in a classic one, with the podium as the softer
 * question where nobody has won two in a row — which in a league of ten is
 * most weeks.
 *
 * It used to be a duel-league page only, and that was the bug: a classic
 * league has streaks too, the report had been reporting them since it was
 * written, and the forecast simply said nothing about them.
 *
 * A streak is only interesting while it is still alive, which is why this page
 * belongs here and its retrospective twin belongs in the report: afterwards a
 * run of four is a fact, beforehand it is a thing somebody is trying not to
 * lose.
 */
export const serienAufDemSpiel: PreviewBuilder = (input) => {
  const series = input.isDuelMode
    ? duelOutcomes(input)
    : (placementOutcomes(input, 1) ?? placementOutcomes(input, 3))
  if (series === undefined) return null

  const runs = input.managers
    .map((manager) => ({
      manager,
      run: runOf(series.outcomes, manager.id, input.day),
    }))
    .filter((entry) => Math.abs(entry.run) >= MIN_RUN)
    .sort((left, right) => Math.abs(right.run) - Math.abs(left.run))

  const best = runs[0]
  if (best === undefined) return null

  const pairs = input.isDuelMode ? duelPairs(input) : []
  const opponentOf = (managerId: string): PreviewManager | undefined => {
    const pair = pairs.find(
      (entry) => entry.a.id === managerId || entry.b.id === managerId,
    )
    if (pair === undefined) return undefined
    return pair.a.id === managerId ? pair.b : pair.a
  }

  const rows: RankRow[] = runs.map((entry) => {
    const opponent = opponentOf(entry.manager.id)
    const unit = entry.run > 0 ? series.wins : series.losses
    const length = Math.abs(entry.run)
    return {
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: `${String(length)} ${length === 1 ? unit.one : unit.many} in Folge`,
      secondary:
        opponent === undefined
          ? 'steht wieder auf dem Spiel'
          : `gegen ${opponent.name}`,
      bar: barOf(length, Math.abs(best.run)),
      isViewer: entry.manager.isViewer,
      tone: entry.run > 0 ? ('positive' as const) : ('negative' as const),
    }
  })

  return {
    id: 'serien-auf-dem-spiel',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🔥',
    tone: 'night',
    priority: 42 + Math.min(16, Math.abs(best.run) * 3),
    spotlight: runs.some((entry) => entry.manager.isViewer),
    kicker: 'Serien',
    title: 'Was heute reißen kann',
    rows,
    figure: {
      value: Math.abs(best.run),
      format: 'plain',
      caption:
        best.run > 0
          ? `${best.manager.name} gewinnt seit ${String(best.run)} Spieltagen`
          : `${best.manager.name} verliert seit ${String(-best.run)} Spieltagen`,
      animate: true,
    },
    note: input.isDuelMode
      ? 'Ein Sieg ist ein gewonnenes Duell.'
      : series.wins.one === 'Spieltagssieg'
        ? 'Ein Sieg ist ein gewonnener Spieltag.'
        : 'Gezählt wird, wer es aufs Podest geschafft hat.',
  }
}

/** What a run is made of, and what its two directions are called. */
interface Outcomes {
  /** `day → managerId → won`. A manager with no entry breaks the run. */
  outcomes: Map<number, Map<string, boolean>>
  wins: { one: string; many: string }
  losses: { one: string; many: string }
}

/**
 * **Every played matchday's duel results**, as `day → managerId → won`.
 *
 * Derived from the two managers' points rather than read off `hhmp`, for the
 * reason the report gives: `hhmp` has one value nobody has ever observed, and
 * a draw is only *presumably* `1`. Comparing the scores is a comparison the
 * app can defend.
 *
 * The pairings of *earlier* matchdays are not fetched here — the standings
 * carry only this matchday's `hhoui` — so the run is measured against the
 * pairing that stands today. That is right for "can this streak continue",
 * which is what the page asks, and wrong for a historical record, which it
 * does not claim to be.
 */
function duelOutcomes(input: PreviewInput): Outcomes | undefined {
  const pairs = duelPairs(input)
  if (pairs.length === 0) return undefined

  const byDay = new Map<number, Map<string, number>>()
  for (const manager of input.managers) {
    for (const entry of manager.season) {
      const day = byDay.get(entry.day) ?? new Map<string, number>()
      day.set(manager.id, entry.points)
      byDay.set(entry.day, day)
    }
  }

  const outcomes = new Map<number, Map<string, boolean>>()
  for (const [day, points] of byDay) {
    const result = new Map<string, boolean>()
    for (const pair of pairs) {
      const a = points.get(pair.a.id)
      const b = points.get(pair.b.id)
      if (a === undefined || b === undefined || a === b) continue
      result.set(pair.a.id, a > b)
      result.set(pair.b.id, b > a)
    }
    outcomes.set(day, result)
  }

  return {
    outcomes,
    wins: { one: 'Duellsieg', many: 'Duellsiege' },
    losses: { one: 'Duellniederlage', many: 'Duellniederlagen' },
  }
}

/**
 * A classic league's runs: finishing `within` places or better, matchday by
 * matchday, with the placements **derived** by ranking each day's scores.
 *
 * `within: 1` is winning the matchday, which is the strong reading and rare.
 * `within: 3` is the podium, which is what a league of ten actually produces
 * runs of, and the page falls through to it when the strong reading is silent.
 */
function placementOutcomes(
  input: PreviewInput,
  within: number,
): Outcomes | undefined {
  const byDay = new Map<number, Array<{ id: string; points: number }>>()
  for (const manager of input.managers) {
    for (const entry of manager.season) {
      const list = byDay.get(entry.day) ?? []
      list.push({ id: manager.id, points: entry.points })
      byDay.set(entry.day, list)
    }
  }
  if (byDay.size < MIN_RUN) return undefined

  // A podium in a league of three is everybody, and every run it reports is
  // the size of the field rather than a streak.
  const field = Math.max(...[...byDay.values()].map((list) => list.length), 0)
  if (within > 1 && field <= within) return undefined

  const outcomes = new Map<number, Map<string, boolean>>()
  for (const [day, list] of byDay) {
    list.sort((left, right) => right.points - left.points)
    const result = new Map<string, boolean>()
    let place = 0
    let previous: number | undefined
    list.forEach((entry, index) => {
      if (previous === undefined || entry.points !== previous) {
        place = index + 1
        previous = entry.points
      }
      result.set(entry.id, place <= within)
    })
    outcomes.set(day, result)
  }

  return within === 1
    ? {
        outcomes,
        wins: { one: 'Spieltagssieg', many: 'Spieltagssiege' },
        losses: { one: 'Spieltag ohne Sieg', many: 'Spieltage ohne Sieg' },
      }
    : {
        outcomes,
        wins: { one: 'Podestplatz', many: 'Podestplätze' },
        losses: {
          one: 'Spieltag neben dem Podest',
          many: 'Spieltage neben dem Podest',
        },
      }
}

/**
 * How many matchdays in a row, counting back from the one before `day`, this
 * manager won — positive for a winning run, negative for a losing one, `0` for
 * neither.
 */
function runOf(
  outcomes: ReadonlyMap<number, ReadonlyMap<string, boolean>>,
  managerId: string,
  day: number,
): number {
  let run = 0
  let winning: boolean | undefined
  for (let current = day - 1; current >= 1; current -= 1) {
    const won = outcomes.get(current)?.get(managerId)
    if (won === undefined) break
    winning ??= won
    if (won !== winning) break
    run += 1
  }
  if (winning === undefined) return 0
  return winning ? run : -run
}

/* -------------------------------------------------------------------------- */
/* Kaderumbau                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * **Kaderumbau** — who rebuilt his squad this week, and by how much of it.
 *
 * The pre-match counterpart of the report's *Der große Umbau*: that one counts
 * places of the eleven that changed between two matchdays, which cannot be
 * asked before a matchday has been played. What *can* be asked is how much of
 * the squad standing here is new since the last whistle, which is the same
 * question with the answer still open.
 *
 * Drops out when nobody signed anybody, which in a quiet league is most weeks.
 */
export const kaderumbau: PreviewBuilder = (input) => {
  if (input.transferWindowFrom === undefined) return null
  if (input.arrivals.length === 0) return null

  const scored = input.managers
    .map((manager) => {
      const newIds = new Set(arrivalsOf(input, manager))
      const squad = squadOf(input, manager.id)
      return {
        manager,
        count: squad.filter((player) => newIds.has(player.id)).length,
        squad: squad.length,
        spent: input.arrivals
          .filter((arrival) => newIds.has(arrival.playerId))
          .reduce((sum, arrival) => sum + arrival.price, 0),
      }
    })
    .filter((entry) => entry.squad > 0)
  if (scored.length < 2) return null
  if (scored.every((entry) => entry.count === 0)) return null

  scored.sort(
    (left, right) => right.count - left.count || right.spent - left.spent,
  )
  const busiest = scored[0]
  if (busiest === undefined) return null
  const max = busiest.count

  const rows: RankRow[] = scored.map(({ manager, count, squad, spent }) => ({
    id: manager.id,
    face: managerFace(manager),
    value:
      count === 0 ? 'unverändert' : `${String(count)} von ${String(squad)} neu`,
    ...(spent > 0 ? { secondary: `${moneyLabel(spent)} ausgegeben` } : {}),
    bar: barOf(count, max),
    isViewer: manager.isViewer,
  }))

  return {
    id: 'kaderumbau',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🔨',
    tone: 'lager',
    priority:
      36 +
      Math.min(14, max * 3) +
      (rows.some((row) => row.isViewer === true) ? 8 : 0),
    spotlight: rows[0]?.isViewer === true,
    kicker: `Seit dem ${String(input.day - 1)}. Spieltag`,
    title: 'Der Kaderumbau',
    rows,
    note: `${busiest.manager.name} hat diese Woche am meisten angefasst.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Neu in der Elf                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **Neu in der Elf** — how many of this week's signings are already in the
 * likely eleven, and what the model expects from them.
 *
 * The question the page is actually about is nerve: a player bought on
 * Thursday and fielded on Friday is a decision, and here it is still a
 * decision rather than a result. The report's *Direkteinsteiger* marks the
 * same bet afterwards.
 *
 * Ranked by what the newcomers are expected to bring, so the boldest bet and
 * the most cautious one are the two ends of the same table.
 */
export const neuInDerElf: PreviewBuilder = (input) => {
  if (input.transferWindowFrom === undefined) return null
  if (input.arrivals.length === 0) return null

  const scored = input.managers
    .map((manager) => {
      const newIds = new Set(arrivalsOf(input, manager))
      const newcomers = elevenOf(input, manager.id).filter((player) =>
        newIds.has(player.id),
      )
      return {
        manager,
        newcomers,
        expected: newcomers.reduce(
          (sum, player) => sum + expectedOrZero(player),
          0,
        ),
      }
    })
    .filter((entry) => entry.newcomers.length > 0)
  if (scored.length === 0) return null

  scored.sort((left, right) => right.expected - left.expected)
  const max = Math.max(...scored.map((entry) => entry.expected), 1)
  const boldest = scored[0]
  if (boldest === undefined) return null

  const rows: RankRow[] = scored.map(({ manager, newcomers, expected }) => {
    const best = [...newcomers].sort(
      (left, right) => expectedOrZero(right) - expectedOrZero(left),
    )[0]
    return {
      id: manager.id,
      face:
        best === undefined
          ? managerFace(manager)
          : managerFace(manager, `u. a. ${best.name}`),
      value: `${String(newcomers.length)} neu in der Elf`,
      secondary: `${pointsLabel(expected)} erwartet`,
      bar: barOf(expected, max),
      isViewer: manager.isViewer,
      tone: 'positive',
    }
  })

  const star = [...boldest.newcomers].sort(
    (left, right) => expectedOrZero(right) - expectedOrZero(left),
  )[0]

  return {
    id: 'neu-in-der-elf',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🎰',
    tone: 'grass',
    priority:
      38 +
      Math.min(14, scored.length * 4) +
      (rows.some((row) => row.isViewer === true) ? 8 : 0),
    spotlight: rows[0]?.isViewer === true,
    kicker: 'Frisch gekauft, sofort aufgestellt',
    title: 'Neu in der Elf',
    rows,
    note:
      star === undefined
        ? undefined
        : `${boldest.manager.name} setzt auf ${star.name} — ${pointsLabel(
            expectedOrZero(star),
          )} traut ihm das Modell zu.`,
  }
}

/** The forecast's pub pages, in catalogue order. */
export const FUN_PREVIEW_BUILDERS: readonly PreviewBuilder[] = [
  serienAufDemSpiel,
  kaderumbau,
  neuInDerElf,
]
