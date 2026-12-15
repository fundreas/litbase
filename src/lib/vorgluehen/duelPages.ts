import { delta, placement } from '@/lib/format'
import type { StatLine } from '@/lib/story/types'
import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import {
  average,
  elevenOf,
  expectedTotal,
  forecastNote,
  hasForecast,
  leaguePlacements,
  managerFace,
  moneyLabel,
  pointsLabel,
  tableValueLabel,
} from '@/lib/vorgluehen/helpers'
import type { PreviewBuilder, PreviewManager } from '@/lib/vorgluehen/types'

/**
 * **The three pages a duel league gets**, and nothing else does.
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
  const myForm = formOf(me, input.day)
  const theirForm = formOf(opponent, input.day)
  if (myForm !== undefined && theirForm !== undefined) {
    lines.push({
      label: 'Form der letzten fünf',
      value: `${pointsLabel(myForm)} · ${pointsLabel(theirForm)}`,
      tone: myForm >= theirForm ? 'positive' : 'negative',
    })
  }
  /* **The duel table, ranked the way the league ranks it** — duel points
     first, Kickbase points as the tie-break. The places are derived through
     [`compareTable`](../story/standings.ts) rather than read off `hhpl`, so
     a league whose standings have not placed everybody still gets the line. */
  const places = leaguePlacements(input)
  const myPlace = places.get(me.id)
  const theirPlace = places.get(opponent.id)
  if (myPlace !== undefined && theirPlace !== undefined) {
    lines.push({
      label: 'In der Duell-Tabelle',
      value: `${placement(myPlace)} · ${placement(theirPlace)}`,
    })
    lines.push({
      label: 'Duellpunkte',
      value: `${tableValueLabel(input, me.duel?.points ?? 0)} · ${tableValueLabel(
        input,
        opponent.duel?.points ?? 0,
      )}`,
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

/**
 * Points per matchday over the last five **played before this one**, or
 * `undefined` below two.
 *
 * Filtered on the day, as *Formbarometer* is: once the matchday is live the
 * season carries a row for it, and a slice off the end would count the running
 * score as form.
 */
function formOf(manager: PreviewManager, day: number): number | undefined {
  const last = manager.season
    .filter((entry) => entry.day < day)
    .slice(-FORM_WINDOW)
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

  // The table is the duel table — duel points, Kickbase points as the
  // tie-break — so the tie-break on "which close duel matters most" is the
  // league's own ranking rather than the Kickbase-points one.
  const places = leaguePlacements(input)
  const ranked = pairs
    .map((pair) => {
      const a = expectedTotal(elevenOf(input, pair.a.id)).total
      const b = expectedTotal(elevenOf(input, pair.b.id)).total
      const place = Math.min(
        places.get(pair.a.id) ?? pair.a.seasonPlacement,
        places.get(pair.b.id) ?? pair.b.seasonPlacement,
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
        placement(places.get(best.pair.a.id) ?? best.pair.a.seasonPlacement),
      ),
      figure: { value: Math.round(best.a), format: 'points' },
    },
    right: {
      face: managerFace(
        best.pair.b,
        placement(places.get(best.pair.b.id) ?? best.pair.b.seasonPlacement),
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
 * **Serien auf dem Spiel has moved**, and grown.
 *
 * It was a duel-league page, and that was the bug: a classic league has
 * streaks too, the report had been reporting them since it was written, and
 * the forecast simply said nothing about them. It now lives in
 * [`funPages`](./funPages.ts), works in both kinds of league, and names the
 * same streaks the report's [Serien](../dritteHalbzeit/streakPages.ts) does.
 */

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

  /* **The favourite is the one higher up the league's own table** — duel
     points, Kickbase points as the tie-break. Reading `seasonPlacement`
     here would have called the manager with more Kickbase points the
     favourite in a league that does not rank on them. */
  const places = leaguePlacements(input)
  const candidates = duelPairs(input)
    .map((pair) => {
      const aPlace = places.get(pair.a.id) ?? pair.a.seasonPlacement
      const bPlace = places.get(pair.b.id) ?? pair.b.seasonPlacement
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
          places.get(best.outsider.id) ?? best.outsider.seasonPlacement,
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
          places.get(best.favourite.id) ?? best.favourite.seasonPlacement,
        ),
      ),
      figure: { value: Math.round(best.favouriteTotal), format: 'points' },
      label: 'der Favorit',
      verdict: 'loss',
    },
    middle: `${pointsLabel(best.gap)} für den Außenseiter`,
    lines: [
      {
        label: 'In der Duell-Tabelle',
        value: `${placement(places.get(best.favourite.id) ?? best.favourite.seasonPlacement)} gegen ${placement(places.get(best.outsider.id) ?? best.outsider.seasonPlacement)}`,
      },
    ],
    note: forecastNote(input),
  }
}

/** The catalogue, in the order the story replays it. */
export const DUEL_PREVIEW_BUILDERS: readonly PreviewBuilder[] = [
  dasWiegen,
  topduell,
  favoritensturz,
]
