import {
  barOf,
  managerFace,
  seasonPlacements,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  RankRow,
  ReportInput,
  ReportManager,
} from '@/lib/dritteHalbzeit/types'

/**
 * **Serien** — one page about the runs this matchday extended, started and
 * broke.
 *
 * It replaces two pages that each told a third of the story: *Siegesserien*,
 * which listed everybody's running streak in a classic league, and the duel
 * league's *Serien*, which listed the same thing off the pairings. Both were
 * standings in disguise — a column of "4 Siege in Folge" and nothing about the
 * one that just snapped. Andreas singled this page out as the funny one, and
 * the funny part of a streak is the end of it.
 *
 * So the page answers five questions, and only shows the ones a weekend
 * actually produced:
 *
 *  1. the longest **running** winning streak;
 *  2. the longest **running** losing streak;
 *  3. a winning streak that **ended this matchday** — how long, and who ended
 *     it;
 *  4. a losing streak that ended — who finally won, and after how long;
 *  5. a streak that is now the **longest of the season**.
 *
 * ## What a win is
 *
 * In a **duel league** a win is a duel win, resolved by comparing the two
 * `mdp` values — the same rule as everywhere else in this folder, because
 * `hhmp` has one value nobody has observed. The manager who ended a streak is
 * simply the opponent who beat them, which is why the duel version is the
 * better half of this page.
 *
 * In a **classic league** a win is winning the matchday. That is rare enough
 * to be a weak streak — in a league of ten it happens to one manager a week —
 * so two softer runs are tracked beside it: finishing **on the podium**, and
 * finishing in the **bottom third**. The manager who "ended" a classic winning
 * streak is whoever took the matchday off them.
 *
 * Nothing here is new data: the duel half reads
 * [`duelHistory`](./types.ts), which the report already fetches for a duel
 * league, and the classic half reads `seasonByManagerId`, which it fetches for
 * every league.
 */

/** What one matchday did for one manager. */
type Outcome = 'win' | 'loss' | 'other'

/** A streak needs two to be a streak. One result is a result. */
const MIN_RUN = 2

/** …and this many to be worth leading the page with. */
const NOTABLE_RUN = 3

interface Series {
  /** `day → managerId → outcome`. */
  outcomes: Map<number, Map<string, Outcome>>
  /** `day → managerId → who took the win off them`, where that is knowable. */
  enders: Map<number, Map<string, string>>
  /** What a run of wins and a run of losses are called. */
  wins: { one: string; many: string }
  losses: { one: string; many: string }
  /** The matchdays it covers, oldest first. */
  days: number[]
}

/* -------------------------------------------------------------------------- */
/* Building the series                                                        */
/* -------------------------------------------------------------------------- */

/** A duel league's results, straight off the pairings of every played day. */
function duelSeries(input: ReportInput): Series | undefined {
  const history = input.duelHistory
  if (history === undefined || history.length < MIN_RUN + 1) return undefined

  const outcomes = new Map<number, Map<string, Outcome>>()
  const enders = new Map<number, Map<string, string>>()
  const days = [...history]
    .map((entry) => entry.day)
    .sort((left, right) => left - right)

  for (const day of history) {
    const byManager = new Map<string, Outcome>()
    const endedBy = new Map<string, string>()
    for (const [managerId, own] of day.byManagerId) {
      if (own.opponentId === undefined) continue
      const opponent = day.byManagerId.get(own.opponentId)
      if (opponent === undefined) continue
      byManager.set(
        managerId,
        own.points > opponent.points
          ? 'win'
          : own.points < opponent.points
            ? 'loss'
            : 'other',
      )
      endedBy.set(managerId, own.opponentId)
    }
    outcomes.set(day.day, byManager)
    enders.set(day.day, endedBy)
  }

  return {
    outcomes,
    enders,
    wins: { one: 'Duellsieg', many: 'Duellsiege' },
    losses: { one: 'Duellniederlage', many: 'Duellniederlagen' },
    days,
  }
}

/**
 * A classic league's results, from the placements derived per matchday.
 *
 * Three readings of the same table, because "winning the matchday" alone is
 * too rare to produce a page most weeks.
 */
function classicSeries(
  input: ReportInput,
  kind: 'win' | 'podium' | 'bottom',
): Series | undefined {
  const placements = seasonPlacements(input)
  if (placements.size < MIN_RUN + 1) return undefined

  const field = Math.max(...[...placements.values()].map((day) => day.size), 0)
  // A podium in a league of three is everybody, and a bottom third of fewer
  // than six managers is one or two of them — neither is a run worth naming.
  if (kind === 'podium' && field <= 3) return undefined
  if (kind === 'bottom' && field < 6) return undefined
  const bottomFrom = field - Math.floor(field / 3) + 1

  const outcomes = new Map<number, Map<string, Outcome>>()
  const enders = new Map<number, Map<string, string>>()
  const days = [...placements.keys()].sort((left, right) => left - right)

  for (const [day, places] of placements) {
    const byManager = new Map<string, Outcome>()
    const endedBy = new Map<string, string>()
    const winner = [...places.entries()].find(([, place]) => place === 1)?.[0]
    for (const [managerId, place] of places) {
      const good =
        kind === 'win'
          ? place === 1
          : kind === 'podium'
            ? place <= 3
            : place < bottomFrom
      byManager.set(managerId, good ? 'win' : 'loss')
      if (winner !== undefined && winner !== managerId) {
        endedBy.set(managerId, winner)
      }
    }
    outcomes.set(day, byManager)
    enders.set(day, endedBy)
  }

  const labels = {
    win: {
      wins: { one: 'Spieltagssieg', many: 'Spieltagssiege' },
      losses: { one: 'Spieltag ohne Sieg', many: 'Spieltage ohne Sieg' },
    },
    podium: {
      wins: { one: 'Podestplatz', many: 'Podestplätze' },
      losses: {
        one: 'Spieltag neben dem Podest',
        many: 'Spieltage neben dem Podest',
      },
    },
    bottom: {
      wins: {
        one: 'Spieltag außerhalb des Kellers',
        many: 'Spieltage außerhalb des Kellers',
      },
      losses: { one: 'Spieltag im Keller', many: 'Spieltage im Keller' },
    },
  }[kind]

  return { outcomes, enders, ...labels, days }
}

/* -------------------------------------------------------------------------- */
/* Reading a series                                                           */
/* -------------------------------------------------------------------------- */

/**
 * How many matchdays in a row, counting back from and including `day`, this
 * manager's outcome was `want`.
 *
 * A matchday they have no entry for ends the run rather than being skipped:
 * they did not play it, so the streak is not still going.
 */
function runEndingAt(
  series: Series,
  managerId: string,
  day: number,
  want: Outcome,
): number {
  let run = 0
  for (const current of [...series.days].reverse()) {
    if (current > day) continue
    if (series.outcomes.get(current)?.get(managerId) !== want) break
    run += 1
  }
  return run
}

/** The longest run of `want` anywhere in the season, for one manager. */
function longestRun(
  series: Series,
  managerId: string,
  want: Outcome,
): { length: number; endsOn: number } {
  let best = { length: 0, endsOn: 0 }
  let run = 0
  for (const day of series.days) {
    if (series.outcomes.get(day)?.get(managerId) === want) {
      run += 1
      if (run > best.length) best = { length: run, endsOn: day }
    } else {
      run = 0
    }
  }
  return best
}

/** The matchday before `day` in this series, or `undefined` at the start. */
function dayBefore(series: Series, day: number): number | undefined {
  return [...series.days].reverse().find((entry) => entry < day)
}

/* -------------------------------------------------------------------------- */
/* The page                                                                   */
/* -------------------------------------------------------------------------- */

interface Fact {
  id: string
  manager: ReportManager
  emoji: string
  value: string
  secondary?: string
  tone?: 'positive' | 'negative'
  length: number
}

function factsOf(input: ReportInput, series: Series): Fact[] {
  const managers = input.managers
  const byId = new Map(managers.map((manager) => [manager.id, manager]))
  const facts: Fact[] = []
  const previous = dayBefore(series, input.day)

  const spell = (count: number, unit: { one: string; many: string }) =>
    `${String(count)} ${count === 1 ? unit.one : unit.many} in Folge`

  /* 1 + 2 — what is still running. */
  for (const want of ['win', 'loss'] as const) {
    let best: { manager: ReportManager; run: number } | undefined
    for (const manager of managers) {
      const run = runEndingAt(series, manager.id, input.day, want)
      if (run < MIN_RUN) continue
      if (best === undefined || run > best.run) best = { manager, run }
    }
    if (best === undefined) continue
    facts.push({
      id: `running-${want}`,
      manager: best.manager,
      emoji: want === 'win' ? '🔥' : '🧊',
      value: spell(best.run, want === 'win' ? series.wins : series.losses),
      secondary: want === 'win' ? 'läuft noch' : 'und kein Ende in Sicht',
      tone: want === 'win' ? 'positive' : 'negative',
      length: best.run,
    })
  }

  /* 3 + 4 — what snapped this weekend. */
  if (previous !== undefined) {
    let brokenWin: { manager: ReportManager; run: number } | undefined
    let brokenLoss: { manager: ReportManager; run: number } | undefined
    for (const manager of managers) {
      const today = series.outcomes.get(input.day)?.get(manager.id)
      if (today === undefined) continue
      if (today !== 'win') {
        const run = runEndingAt(series, manager.id, previous, 'win')
        if (
          run >= MIN_RUN &&
          (brokenWin === undefined || run > brokenWin.run)
        ) {
          brokenWin = { manager, run }
        }
      }
      if (today === 'win') {
        const run = runEndingAt(series, manager.id, previous, 'loss')
        if (
          run >= MIN_RUN &&
          (brokenLoss === undefined || run > brokenLoss.run)
        ) {
          brokenLoss = { manager, run }
        }
      }
    }

    if (brokenWin !== undefined) {
      const enderId = series.enders.get(input.day)?.get(brokenWin.manager.id)
      const ender = enderId === undefined ? undefined : byId.get(enderId)
      facts.push({
        id: 'broken-win',
        manager: brokenWin.manager,
        emoji: '💔',
        value: `Serie gerissen nach ${spell(brokenWin.run, series.wins)}`,
        secondary:
          ender === undefined
            ? 'an diesem Spieltag vorbei'
            : `beendet von ${ender.name}`,
        tone: 'negative',
        length: brokenWin.run,
      })
    }
    if (brokenLoss !== undefined) {
      facts.push({
        id: 'broken-loss',
        manager: brokenLoss.manager,
        emoji: '🎉',
        value: `Endlich wieder — nach ${spell(brokenLoss.run, series.losses)}`,
        secondary: 'die Durststrecke ist vorbei',
        tone: 'positive',
        length: brokenLoss.run,
      })
    }
  }

  /* 5 — the season's longest, if it is the one standing now. */
  let record:
    { manager: ReportManager; run: number; endsOn: number } | undefined
  for (const manager of managers) {
    const best = longestRun(series, manager.id, 'win')
    if (best.length < NOTABLE_RUN) continue
    if (record === undefined || best.length > record.run) {
      record = { manager, run: best.length, endsOn: best.endsOn }
    }
  }
  if (record !== undefined && record.endsOn === input.day) {
    facts.push({
      id: 'season-record',
      manager: record.manager,
      emoji: '🏅',
      value: `Längste Serie der Saison: ${spell(record.run, series.wins)}`,
      secondary: 'so lange war noch niemand dran',
      tone: 'positive',
      length: record.run + 100,
    })
  }

  return facts
}

/**
 * The page, in whichever league it finds itself.
 *
 * A duel league gets the duel series. A classic league tries matchday wins
 * first, then the podium, then the cellar, and keeps the **first reading that
 * produced anything** — a league where somebody is on three straight wins has
 * a better page than the same league's podium runs, and a quiet league falls
 * through to the softer questions rather than dropping the page.
 */
export const serien: PageBuilder = (input) => {
  const series = input.isDuelMode
    ? duelSeries(input)
    : (classicSeries(input, 'win') ??
      classicSeries(input, 'podium') ??
      classicSeries(input, 'bottom'))
  if (series === undefined) return null

  let facts = factsOf(input, series)
  // A classic league's matchday-win series is thin by construction. If it says
  // nothing, ask the softer questions before giving up on the page.
  if (facts.length === 0 && !input.isDuelMode) {
    for (const kind of ['podium', 'bottom'] as const) {
      const fallback = classicSeries(input, kind)
      if (fallback === undefined) continue
      facts = factsOf(input, fallback)
      if (facts.length > 0) break
    }
  }
  if (facts.length === 0) return null

  facts.sort((left, right) => right.length - left.length)
  const max = Math.max(...facts.map((fact) => fact.length))

  const rows: RankRow[] = facts.map((fact) => ({
    id: fact.id,
    face: managerFace(
      fact.manager,
      `${fact.emoji} ${fact.secondary ?? ''}`.trim(),
    ),
    value: fact.value,
    bar: barOf(fact.length, max),
    isViewer: fact.manager.isViewer,
    ...(fact.tone === undefined ? {} : { tone: fact.tone }),
  }))

  return {
    id: 'serien',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🔥',
    tone: 'grass',
    priority:
      52 +
      Math.min(16, max) +
      (rows.some((row) => row.isViewer === true) ? 8 : 0),
    spotlight: rows.some((row) => row.isViewer === true),
    kicker: `Stand nach dem ${String(input.day)}. Spieltag`,
    title: 'Serien',
    rows,
    note: input.isDuelMode
      ? 'Ein Sieg ist ein gewonnenes Duell.'
      : 'Ein Sieg ist ein gewonnener Spieltag — und weil das selten ist, zählen auch Podest und Keller.',
  }
}

/**
 * **The streak honours**, for the closing page — the manager on the longest
 * running winning run, and the one on the longest losing run.
 *
 * Exported so the [Siegerehrung](./pages.ts) can draw from the same numbers
 * the page draws from, rather than recomputing a streak with a slightly
 * different rule and contradicting it two pages later.
 */
export function streakHonours(
  input: ReportInput,
): Array<{ managerId: string; title: string; detail: string }> {
  const series = input.isDuelMode
    ? duelSeries(input)
    : (classicSeries(input, 'win') ?? classicSeries(input, 'podium'))
  if (series === undefined) return []

  const honours: Array<{ managerId: string; title: string; detail: string }> =
    []
  for (const want of ['win', 'loss'] as const) {
    let best: { manager: ReportManager; run: number } | undefined
    for (const manager of input.managers) {
      const run = runEndingAt(series, manager.id, input.day, want)
      if (run < NOTABLE_RUN) continue
      if (best === undefined || run > best.run) best = { manager, run }
    }
    if (best === undefined) continue
    const unit = want === 'win' ? series.wins : series.losses
    honours.push({
      managerId: best.manager.id,
      title: want === 'win' ? 'Serientäter' : 'Dauerleidender',
      detail: `${String(best.run)} ${
        best.run === 1 ? unit.one : unit.many
      } in Folge`,
    })
  }
  return honours
}
