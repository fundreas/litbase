import { delta, placement } from '@/lib/format'
import type { StatLine } from '@/lib/story/types'
import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import {
  average,
  elevenOf,
  expectedTotal,
  forecastNote,
  hasForecast,
  managerFace,
  moneyLabel,
  pointsLabel,
} from '@/lib/vorgluehen/helpers'
import type {
  PreviewBuilder,
  PreviewInput,
  PreviewManager,
} from '@/lib/vorgluehen/types'

/**
 * **The four pages a duel league gets**, and nothing else does.
 *
 * They join the catalogue only when the standings carry `hhpl`, which is how
 * the whole app detects the mode — see
 * [`useRanking`](../../api/hooks/useRanking.ts).
 *
 * > **Untested against a real duel league, for the second time.** Neither
 * > league the probing token reaches plays duels, the same gap
 * > [the report](../../../docs/pages/dritte-halbzeit.md#duel-leagues) records.
 * > Worse here than there: it is not even established that `hhoui` carries a
 * > pairing for a matchday that has *not* been played, only that it does for
 * > one that has. Every builder below therefore starts from
 * > [`duelPairs`](./fixedPages.ts), which returns an empty list when nothing
 * > names an opponent — so a league where the field turns out to be absent
 * > before kick-off loses these four pages and keeps the rest of the story,
 * > rather than drawing four pages about nobody.
 */

/**
 * **Das Wiegen** — the reader and their opponent, face to face, the way two
 * fighters are weighed in the day before.
 *
 * Everything that is knowable before a punch is thrown and nothing that is
 * not: the two forecasts, the two squad values, the form of the last five
 * matchdays. It is the duel league's version of the opening page's job, which
 * is why it carries the highest priority here.
 */
export const dasWiegen: PreviewBuilder = (input) => {
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return null

  const pair = duelPairs(input).find(
    (entry) => entry.a.id === me.id || entry.b.id === me.id,
  )
  if (pair === undefined) return null
  const opponent = pair.a.id === me.id ? pair.b : pair.a

  const mine = expectedTotal(elevenOf(input, me.id))
  const theirs = expectedTotal(elevenOf(input, opponent.id))
  const gap = mine.total - theirs.total

  const lines: StatLine[] = [
    {
      label: 'Kaderwert',
      value: `${moneyLabel(me.teamValue)} · ${moneyLabel(opponent.teamValue)}`,
    },
  ]
  const myForm = formOf(me)
  const theirForm = formOf(opponent)
  if (myForm !== undefined && theirForm !== undefined) {
    lines.push({
      label: 'Form der letzten fünf',
      value: `${pointsLabel(myForm)} · ${pointsLabel(theirForm)}`,
      tone: myForm >= theirForm ? 'positive' : 'negative',
    })
  }
  if (
    me.duel?.placement !== undefined &&
    opponent.duel?.placement !== undefined
  ) {
    lines.push({
      label: 'In der Duell-Tabelle',
      value: `${placement(me.duel.placement)} · ${placement(opponent.duel.placement)}`,
    })
  }
  if (hasForecast(input)) {
    lines.push({
      label: 'Spanne des Modells',
      value: `${pointsLabel(mine.low)}–${pointsLabel(mine.high)} gegen ${pointsLabel(theirs.low)}–${pointsLabel(theirs.high)}`,
    })
  }

  return {
    id: 'das-wiegen',
    shape: 'duo',
    scope: 'me',
    group: 'duel',
    emoji: '⚖️',
    tone: 'grass',
    priority: 85,
    spotlight: true,
    kicker: `${String(input.day)}. Spieltag`,
    title: 'Das Wiegen',
    left: {
      face: managerFace(me),
      figure: { value: Math.round(mine.total), format: 'points' },
      label: 'Du',
      verdict: gap > 0 ? 'win' : gap < 0 ? 'loss' : 'draw',
    },
    right: {
      face: managerFace(opponent),
      figure: { value: Math.round(theirs.total), format: 'points' },
      label: 'Gegner',
      verdict: gap < 0 ? 'win' : gap > 0 ? 'loss' : 'draw',
    },
    middle:
      Math.abs(gap) < 1
        ? 'zu knapp zum Tippen'
        : `${delta(Math.round(gap))} Pkt`,
    lines,
    note: forecastNote(input),
  }
}

/** Points per matchday over the last five played, or `undefined` below two. */
function formOf(manager: PreviewManager): number | undefined {
  const last = manager.season.slice(-FORM_WINDOW)
  if (last.length < 2) return undefined
  return average(last.map((entry) => entry.points))
}

/** How many matchdays a weigh-in calls "form". */
const FORM_WINDOW = 5

/**
 * **Topduell** — the pairing with the most at stake.
 *
 * "Most at stake" is the pairing the model cannot call: the smallest predicted
 * margin, tie-broken by how high up the duel table the two sit. A forecast
 * that already knows the answer is not a duel worth a page.
 *
 * Drops out below two pairings, where the top duel is the only duel.
 */
export const topduell: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null
  const pairs = duelPairs(input)
  if (pairs.length < 2) return null

  const ranked = pairs
    .map((pair) => {
      const a = expectedTotal(elevenOf(input, pair.a.id)).total
      const b = expectedTotal(elevenOf(input, pair.b.id)).total
      const place = Math.min(
        pair.a.duel?.placement ?? pair.a.seasonPlacement,
        pair.b.duel?.placement ?? pair.b.seasonPlacement,
      )
      return { pair, a, b, margin: Math.abs(a - b), place }
    })
    .sort(
      (left, right) => left.margin - right.margin || left.place - right.place,
    )

  const best = ranked[0]
  if (best === undefined) return null

  return {
    id: 'topduell',
    shape: 'duo',
    scope: 'league',
    group: 'duel',
    emoji: '🥊',
    tone: 'night',
    priority: 55,
    spotlight: best.pair.a.isViewer || best.pair.b.isViewer,
    kicker: 'Das Topduell',
    title: 'Zu nah dran zum Tippen',
    left: {
      face: managerFace(
        best.pair.a,
        placement(best.pair.a.duel?.placement ?? best.pair.a.seasonPlacement),
      ),
      figure: { value: Math.round(best.a), format: 'points' },
    },
    right: {
      face: managerFace(
        best.pair.b,
        placement(best.pair.b.duel?.placement ?? best.pair.b.seasonPlacement),
      ),
      figure: { value: Math.round(best.b), format: 'points' },
    },
    middle: `${pointsLabel(best.margin)} Unterschied`,
    lines: [
      {
        label: 'Engstes Duell des Spieltags',
        value: `von ${String(pairs.length)} Paarungen`,
      },
    ],
    note: forecastNote(input),
  }
}

/**
 * **Serien auf dem Spiel** — the running streaks this matchday can extend or
 * end, and who has to do it.
 *
 * A streak is only interesting while it is still alive, which is why this page
 * belongs here and its retrospective twin belongs in the report: afterwards a
 * run of four is a fact, beforehand it is a thing somebody is trying not to
 * lose.
 *
 * Three in a row is the floor — two is a pair of results.
 */
export const serienAufDemSpiel: PreviewBuilder = (input) => {
  const pairs = duelPairs(input)
  if (pairs.length === 0) return null

  const results = duelResults(input)
  const runs = input.managers
    .map((manager) => ({ manager, run: runOf(results, manager.id, input.day) }))
    .filter((entry) => Math.abs(entry.run) >= MIN_RUN)
    .sort((left, right) => Math.abs(right.run) - Math.abs(left.run))

  const best = runs[0]
  if (best === undefined) return null

  const opponentOf = (managerId: string) => {
    const pair = pairs.find(
      (entry) => entry.a.id === managerId || entry.b.id === managerId,
    )
    if (pair === undefined) return undefined
    return pair.a.id === managerId ? pair.b : pair.a
  }

  return {
    id: 'serien-auf-dem-spiel',
    shape: 'rank',
    scope: 'league',
    group: 'duel',
    emoji: '🔥',
    tone: 'night',
    priority: 45 + Math.abs(best.run) * 3,
    spotlight: runs.some((entry) => entry.manager.isViewer),
    kicker: 'Serien',
    title: 'Was heute reißen kann',
    rows: runs.map((entry) => {
      const opponent = opponentOf(entry.manager.id)
      return {
        id: entry.manager.id,
        face: managerFace(entry.manager),
        value:
          entry.run > 0
            ? `${String(entry.run)} Siege in Folge`
            : `${String(-entry.run)} Niederlagen in Folge`,
        secondary:
          opponent === undefined
            ? 'ohne Gegner an diesem Spieltag'
            : `gegen ${opponent.name}`,
        isViewer: entry.manager.isViewer,
        tone: entry.run > 0 ? 'positive' : 'negative',
      }
    }),
    figure: {
      value: Math.abs(best.run),
      format: 'plain',
      caption:
        best.run > 0
          ? `${best.manager.name} gewinnt seit ${String(best.run)} Spieltagen`
          : `${best.manager.name} verliert seit ${String(-best.run)} Spieltagen`,
      animate: true,
    },
  }
}

/** A run of three is a streak; two is a pair of results. */
const MIN_RUN = 3

/**
 * **Favoritensturz?** — the pairing where the table says one thing and the
 * forecast says the other.
 *
 * The better-placed manager being the model's underdog is the one shape of
 * upset that can be named before it happens, and it is the page a duel league
 * actually argues about on a Friday.
 */
export const favoritensturz: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const candidates = duelPairs(input)
    .map((pair) => {
      const aPlace = pair.a.duel?.placement ?? pair.a.seasonPlacement
      const bPlace = pair.b.duel?.placement ?? pair.b.seasonPlacement
      const favourite = aPlace <= bPlace ? pair.a : pair.b
      const outsider = aPlace <= bPlace ? pair.b : pair.a
      const favouriteTotal = expectedTotal(elevenOf(input, favourite.id)).total
      const outsiderTotal = expectedTotal(elevenOf(input, outsider.id)).total
      return {
        favourite,
        outsider,
        favouriteTotal,
        outsiderTotal,
        gap: outsiderTotal - favouriteTotal,
      }
    })
    .filter((entry) => entry.gap > 0)
    .sort((left, right) => right.gap - left.gap)

  const best = candidates[0]
  if (best === undefined) return null

  return {
    id: 'favoritensturz',
    shape: 'duo',
    scope: 'league',
    group: 'duel',
    emoji: '🪤',
    tone: 'rust',
    priority: 50,
    spotlight: best.favourite.isViewer || best.outsider.isViewer,
    kicker: 'Favoritensturz?',
    title: 'Die Tabelle lügt heute',
    left: {
      face: managerFace(
        best.outsider,
        placement(
          best.outsider.duel?.placement ?? best.outsider.seasonPlacement,
        ),
      ),
      figure: { value: Math.round(best.outsiderTotal), format: 'points' },
      label: 'der Außenseiter',
      verdict: 'win',
    },
    right: {
      face: managerFace(
        best.favourite,
        placement(
          best.favourite.duel?.placement ?? best.favourite.seasonPlacement,
        ),
      ),
      figure: { value: Math.round(best.favouriteTotal), format: 'points' },
      label: 'der Favorit',
      verdict: 'loss',
    },
    middle: `${pointsLabel(best.gap)} für den Außenseiter`,
    lines: [
      {
        label: 'In der Tabelle',
        value: `${placement(best.favourite.duel?.placement ?? best.favourite.seasonPlacement)} gegen ${placement(best.outsider.duel?.placement ?? best.outsider.seasonPlacement)}`,
      },
    ],
    note: forecastNote(input),
  }
}

/* -------------------------------------------------------------------------- */

/**
 * **Every played matchday's duel results**, as `day → managerId → won`.
 *
 * Derived from the two managers' points rather than read off `hhmp`, for the
 * reason the report gives: `hhmp` has one value nobody has ever observed, and
 * a draw is only *presumably* `1`. Comparing the scores is a comparison the
 * app can defend.
 *
 * A manager with no opponent on a matchday has no entry, which ends their run
 * rather than extending it — they did not win it either.
 */
function duelResults(input: PreviewInput): Map<number, Map<string, boolean>> {
  const byDay = new Map<number, Map<string, number>>()
  for (const manager of input.managers) {
    for (const entry of manager.season) {
      const day = byDay.get(entry.day) ?? new Map<string, number>()
      day.set(manager.id, entry.points)
      byDay.set(entry.day, day)
    }
  }

  // The pairings of *earlier* matchdays are not fetched here — the standings
  // carry only this matchday's `hhoui` — so the run is measured against the
  // pairing that stands today. That is right for "can this streak continue",
  // which is what the page asks, and wrong for a historical record, which it
  // does not claim to be.
  const pairs = duelPairs(input)
  const results = new Map<number, Map<string, boolean>>()
  for (const [day, points] of byDay) {
    const outcome = new Map<string, boolean>()
    for (const pair of pairs) {
      const a = points.get(pair.a.id)
      const b = points.get(pair.b.id)
      if (a === undefined || b === undefined || a === b) continue
      outcome.set(pair.a.id, a > b)
      outcome.set(pair.b.id, b > a)
    }
    results.set(day, outcome)
  }
  return results
}

/**
 * How many matchdays in a row, counting back from the one before `day`, this
 * manager won — positive for a winning run, negative for a losing one, `0` for
 * neither.
 */
function runOf(
  results: ReadonlyMap<number, ReadonlyMap<string, boolean>>,
  managerId: string,
  day: number,
): number {
  let run = 0
  let winning: boolean | undefined
  for (let current = day - 1; current >= 1; current -= 1) {
    const won = results.get(current)?.get(managerId)
    if (won === undefined) break
    winning ??= won
    if (won !== winning) break
    run += 1
  }
  if (winning === undefined) return 0
  return winning ? run : -run
}

/** The catalogue, in the order the story replays it. */
export const DUEL_PREVIEW_BUILDERS: readonly PreviewBuilder[] = [
  dasWiegen,
  topduell,
  favoritensturz,
  serienAufDemSpiel,
]
