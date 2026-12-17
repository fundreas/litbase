import { BUCKET_LABEL, type PointBucket } from '@/lib/dritteHalbzeit/events'
import {
  activeManagers,
  allFielded,
  barOf,
  bucketTotals,
  countCategory,
  fieldedOf,
  firstHalfPoints,
  goalsOf,
  hasBreakdowns,
  lateePoints,
  managerFace,
  moneyLabel,
  playerFace,
  pointsLabel,
  leagueTable,
  tableValueOf,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  ReportInput,
  ReportManager,
  ReportPlayer,
  StatLine,
} from '@/lib/dritteHalbzeit/types'
import { delta, moneyShort, placement, points as fmtPoints } from '@/lib/format'

/**
 * **The second wave of [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md)
 * pages** — the ones that ask when in the match the points arrived, what they
 * were made of, who was picked and never played, and where the matchday sits
 * in the season.
 *
 * Same contract as [pages.ts](./pages.ts): pure, `null` when the data is too
 * thin, German copy, and **only fielded players count towards a manager**
 * unless a page says otherwise.
 *
 * Almost all of it is paid for by requests the report already makes. The one
 * exception is the season group, which needs every manager's matchday history
 * — see [`useDritteHalbzeit`](../../api/hooks/useDritteHalbzeit.ts) for why
 * that is one `/performance` call per manager rather than one `/ranking` call
 * per matchday.
 */

/* -------------------------------------------------------------------------- */
/* Timing                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **The table as it stood at the break.**
 *
 * Every action carries the minute it happened in, so the matchday can be
 * replayed to half-time and no further: sum each manager's starters' actions
 * up to the minute their own fixture's first half ended — added time
 * included, which is why that minute is read off the structural entries
 * rather than assumed to be 45.
 *
 * **The full-time awards belong to the second half.** Their minute is the
 * whistle rather than a minute of play, and the playing-time bonus is earned
 * by being on the pitch at the end, so crediting them to the first half would
 * hand a 45th-minute lead to whoever happened to make most substitutions.
 */
export const halbzeitmeister: PageBuilder = (input) => {
  const played = activeManagers(input)
  if (played.length < 2) return null
  if (!hasBreakdowns(allFielded(input))) return null

  const atBreak = played
    .map((manager) => ({
      manager,
      half: firstHalfPoints(input, manager.id),
    }))
    .sort((left, right) => right.half - left.half)

  const leaderAtBreak = atBreak[0]
  if (leaderAtBreak === undefined) return null

  const final = [...played].sort((left, right) => right.points - left.points)
  const placeAtBreak = new Map(
    atBreak.map((entry, index) => [entry.manager.id, index + 1]),
  )
  const placeAtEnd = new Map(final.map((entry, index) => [entry.id, index + 1]))

  const moved = played
    .map((manager) => ({
      manager,
      change:
        (placeAtBreak.get(manager.id) ?? 0) - (placeAtEnd.get(manager.id) ?? 0),
    }))
    .sort((left, right) => right.change - left.change)
  const climber = moved[0]
  const faller = moved[moved.length - 1]

  // Nobody moved and nobody gained: the second half changed nothing, and a
  // page whose whole point is the change has none to report.
  if (climber === undefined || climber.change === 0) return null

  const max = Math.max(...atBreak.map((entry) => Math.abs(entry.half)), 1)

  return {
    id: 'halbzeitmeister',
    shape: 'rank',
    scope: 'league',
    group: 'timing',
    emoji: '⏱️',
    tone: 'night',
    priority: 58 + Math.min(14, Math.abs(climber.change) * 4),
    spotlight:
      leaderAtBreak.manager.isViewer ||
      climber.manager.isViewer ||
      faller?.manager.isViewer === true,
    kicker: 'Die Tabelle zur Halbzeit aller Spiele',
    title: 'Halbzeitmeister',
    rows: atBreak.map((entry) => {
      const change =
        (placeAtBreak.get(entry.manager.id) ?? 0) -
        (placeAtEnd.get(entry.manager.id) ?? 0)
      return {
        id: entry.manager.id,
        face: managerFace(entry.manager),
        value: pointsLabel(entry.half),
        secondary:
          change === 0
            ? `blieb ${placement(placeAtEnd.get(entry.manager.id) ?? 0)}`
            : `${placement(placeAtBreak.get(entry.manager.id) ?? 0)} → ${placement(
                placeAtEnd.get(entry.manager.id) ?? 0,
              )}`,
        bar: barOf(Math.abs(entry.half), max),
        isViewer: entry.manager.isViewer,
        ...(change === 0
          ? {}
          : {
              tone: change > 0 ? ('positive' as const) : ('negative' as const),
            }),
      }
    }),
    note:
      faller === undefined || faller.change >= 0
        ? `${climber.manager.name} holte die zweite Halbzeit.`
        : `${climber.manager.name} kam nach der Pause am weitesten nach vorn, ${faller.manager.name} fiel am weitesten zurück.`,
  }
}

/** From this minute on, a point counts as a late one. */
const LATE_FROM = 85

/**
 * **What arrived after the 85th minute.**
 *
 * Full-time awards are excluded — they are credited at the whistle, so
 * counting them would make every manager a late hero in proportion to how many
 * players he had on the pitch.
 */
export const nachspielzeitHeld: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const byManager = activeManagers(input)
    .map((manager) => ({
      manager,
      late: lateePoints(fieldedOf(input, manager.id), LATE_FROM),
    }))
    .filter((entry) => entry.late !== 0)
    .sort((left, right) => right.late - left.late)

  const best = byManager[0]
  if (best === undefined || best.late <= 0) return null

  const players = fielded
    .map((player) => ({ player, late: lateePoints([player], LATE_FROM) }))
    .filter((entry) => entry.late > 0)
    .sort((left, right) => right.late - left.late)
  const topPlayer = players[0]

  const max = Math.max(...byManager.map((entry) => Math.abs(entry.late)), 1)

  return {
    id: 'nachspielzeit',
    shape: 'rank',
    scope: 'league',
    group: 'timing',
    emoji: '⏰',
    tone: 'grass',
    priority: 54 + Math.min(16, Math.round(best.late / 10)),
    spotlight: best.manager.isViewer,
    kicker: `Alles ab der ${String(LATE_FROM)}. Minute`,
    title: 'Nachspielzeit-Helden',
    rows: byManager.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: `${delta(entry.late)} Pkt`,
      bar: barOf(Math.abs(entry.late), max),
      isViewer: entry.manager.isViewer,
      tone: entry.late >= 0 ? ('positive' as const) : ('negative' as const),
    })),
    note:
      topPlayer === undefined
        ? undefined
        : `Spät am stärksten: ${topPlayer.player.name} mit ${fmtPoints(
            topPlayer.late,
          )} Pkt nach der ${String(LATE_FROM)}. Minute.`,
  }
}

/**
 * **The starter who was off the pitch first** — substituted or sent off.
 *
 * Only players who actually **started** count: a substitute who came on and
 * went off again is a curiosity, not an early bath, and an unused substitute
 * never left anything.
 */
export const fruehGeduscht: PageBuilder = (input) => {
  const candidates = allFielded(input).filter(
    (player) => player.didStart && player.leftAtMinute !== undefined,
  )
  if (candidates.length === 0) return null

  const earliest = candidates.reduce((low, player) =>
    (player.leftAtMinute ?? 0) < (low.leftAtMinute ?? 0) ? player : low,
  )
  const minute = earliest.leftAtMinute ?? 0
  // Anything after the hour is an ordinary substitution, not a story.
  if (minute > 60) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const owner = managerById.get(earliest.managerId)
  const sentOff = earliest.events.some(
    (event) => event.category === 'red' || event.category === 'secondYellow',
  )

  return {
    id: 'frueh-geduscht',
    shape: 'stat',
    scope: 'league',
    group: 'timing',
    emoji: '🚿',
    tone: 'rust',
    priority: 48 + Math.max(0, Math.round((60 - minute) / 3)),
    spotlight: owner?.isViewer === true,
    kicker: sentOff ? 'Platzverweis' : 'Früh ausgewechselt',
    title: 'Früh geduscht',
    face: playerFace(earliest, input, owner?.name),
    figure: {
      value: minute,
      format: 'plain',
      caption: 'Minute — dann war Schluss',
      animate: true,
    },
    lines: [
      { label: 'Punkte bis dahin', value: pointsLabel(earliest.points) },
      ...(owner === undefined
        ? []
        : [{ label: 'Aufgestellt von', value: owner.name }]),
    ],
    note: sentOff
      ? 'Mit Rot oder Gelb-Rot vom Platz.'
      : 'Ausgewechselt, bevor die Stunde voll war.',
  }
}

/* -------------------------------------------------------------------------- */
/* Where the points came from                                                 */
/* -------------------------------------------------------------------------- */

/** The order the buckets are read in: earnings first, the bill last. */
const BUCKET_ORDER: readonly PointBucket[] = [
  'attack',
  'passing',
  'defence',
  'keeper',
  'bonus',
  'minus',
]

/**
 * **The viewer's score, taken apart.**
 *
 * Every action goes into exactly one of six buckets — see
 * [`bucketOf`](./events.ts) for the split and why *Minuspunkte* is decided by
 * sign rather than by subject — and the six add up to the matchday score with
 * no remainder.
 *
 * The **empty-slot penalty is part of the minus bucket**, because it is part
 * of what the reader scored: `sum(eleven) − 100 × gaps = mdp`, and a page
 * whose figures did not reconcile with the number on the opening page would be
 * worse than no page. If the arithmetic ever fails to close, the page drops
 * out rather than print a total that is not the reader's.
 */
export const punkteAnatomie: PageBuilder = (input) => {
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return null

  const fielded = fieldedOf(input, me.id)
  if (fielded.length === 0) return null
  // Every starter's breakdown, or the buckets cannot be made to add up.
  if (!fielded.every((player) => player.hasBreakdown)) return null

  const totals = bucketTotals(fielded)
  const gaps = Math.max(0, 11 - me.fieldedCount) * 100
  totals.minus -= gaps

  const sum = BUCKET_ORDER.reduce((carry, bucket) => carry + totals[bucket], 0)
  if (sum !== me.points) return null

  const scale = Math.max(
    ...BUCKET_ORDER.map((bucket) => Math.abs(totals[bucket])),
    1,
  )
  const earned = BUCKET_ORDER.filter((bucket) => bucket !== 'minus')
  const biggest = earned.reduce((best, bucket) =>
    totals[bucket] > totals[best] ? bucket : best,
  )

  return {
    id: 'punkte-anatomie',
    shape: 'rank',
    scope: 'me',
    group: 'anatomy',
    emoji: '🧬',
    tone: 'grass',
    priority: 70,
    spotlight: true,
    kicker: 'Woraus deine Punkte bestehen',
    title: 'Punkte-Anatomie',
    figure: {
      value: me.points,
      format: 'points',
      caption: 'Punkte, aufgeteilt',
      animate: true,
    },
    rows: BUCKET_ORDER.map((bucket) => ({
      id: bucket,
      face: { name: BUCKET_LABEL[bucket] },
      value: `${delta(totals[bucket])} Pkt`,
      bar: barOf(Math.abs(totals[bucket]), scale),
      tone:
        totals[bucket] > 0
          ? ('positive' as const)
          : totals[bucket] < 0
            ? ('negative' as const)
            : undefined,
    })),
    note:
      gaps > 0
        ? `Die ${String(gaps / 100)} leeren Plätze stecken in den Minuspunkten.`
        : `Am meisten kam aus: ${BUCKET_LABEL[biggest]}.`,
  }
}

/**
 * **The best player who neither scored nor set one up.**
 *
 * *Shot Assist* deliberately does not count as an assist here — it is a pass
 * that led to a shot, it is the commonest creative entry in the catalogue, and
 * counting it would leave almost nobody eligible. See
 * [`events.ts`](./events.ts).
 */
export const fleissbienchen: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const quiet = fielded.filter(
    (player) =>
      player.hasBreakdown &&
      player.points > 0 &&
      goalsOf([player]) === 0 &&
      countCategory([player], 'penaltyScored') === 0 &&
      countCategory([player], 'assist') === 0,
  )
  if (quiet.length === 0) return null

  const best = quiet.reduce((high, player) =>
    player.points > high.points ? player : high,
  )
  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const owner = managerById.get(best.managerId)

  const scorers = fielded.filter((player) => goalsOf([player]) > 0)
  const bestScorer = scorers.reduce<ReportPlayer | undefined>(
    (high, player) =>
      high === undefined || player.points > high.points ? player : high,
    undefined,
  )

  return {
    id: 'fleissbienchen',
    shape: 'stat',
    scope: 'league',
    group: 'anatomy',
    emoji: '🐝',
    tone: 'grass',
    priority: 46 + Math.min(16, Math.round(best.points / 15)),
    spotlight: owner?.isViewer === true,
    kicker: 'Kein Tor, keine Vorlage — trotzdem vorn',
    title: 'Fleißbienchen',
    face: playerFace(best, input, owner?.name),
    figure: {
      value: best.points,
      format: 'points',
      caption: 'Punkte aus reiner Arbeit',
      animate: true,
    },
    lines: [
      {
        label: 'Zweikämpfe gewonnen',
        value: String(countCategory([best], 'tackleWon')),
      },
      {
        label: 'Schussvorlagen',
        value: String(countCategory([best], 'shotAssist')),
      },
      ...(bestScorer === undefined
        ? []
        : [
            {
              label: `Bester Torschütze (${bestScorer.name})`,
              value: pointsLabel(bestScorer.points),
            },
          ]),
    ],
  }
}

/** **What the weekend cost**, and how much of it was cards. */
export const minuspunkteKoenig: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const rows = activeManagers(input)
    .map((manager) => {
      const own = fieldedOf(input, manager.id)
      const minus = own
        .flatMap((player) => player.events)
        .filter((event) => event.points < 0)
        .reduce((sum, event) => sum + event.points, 0)
      const cards = own
        .flatMap((player) => player.events)
        .filter(
          (event) =>
            event.category === 'yellow' ||
            event.category === 'secondYellow' ||
            event.category === 'red',
        )
        .reduce((sum, event) => sum + event.points, 0)
      return { manager, minus, cards }
    })
    .filter((entry) => entry.minus < 0)
    .sort((left, right) => left.minus - right.minus)

  const worst = rows[0]
  if (worst === undefined) return null

  const max = Math.abs(worst.minus)

  return {
    id: 'minuspunkte-koenig',
    shape: 'rank',
    scope: 'league',
    group: 'anatomy',
    emoji: '📉',
    tone: 'rust',
    priority: 50 + Math.min(16, Math.round(max / 20)),
    spotlight: worst.manager.isViewer,
    kicker: 'Was die Startelf verschenkt hat',
    title: 'Minuspunkte-König',
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: `${fmtPoints(entry.minus)} Pkt`,
      ...(entry.cards < 0
        ? { secondary: `davon ${fmtPoints(entry.cards)} durch Karten` }
        : {}),
      bar: barOf(Math.abs(entry.minus), max),
      isViewer: entry.manager.isViewer,
      tone: 'negative' as const,
    })),
    note:
      worst.cards < 0
        ? `Karten allein kosteten ${worst.manager.name} ${fmtPoints(worst.cards)} Punkte.`
        : 'Keine einzige Karte — die Minuspunkte kamen aus dem Spiel.',
  }
}

/** The four lines, in the order they stand on a pitch. */
const LINES = ['gk', 'def', 'mid', 'fwd'] as const
type Line = (typeof LINES)[number]

/** What each line is called when it is somebody's pride or somebody's problem. */
const LINE_NOUN: Record<Line, string> = {
  gk: 'Tor',
  def: 'Abwehr',
  mid: 'Mittelfeld',
  fwd: 'Sturm',
}

export interface LineSplit {
  manager: ReportManager
  /** Points and head count per line, and the line's best man. */
  lines: Record<Line, { points: number; count: number; best?: ReportPlayer }>
  total: number
}

/**
 * **Every manager's eleven, cut into its four lines.**
 *
 * Needs positions, which a past matchday does not carry — they are back-filled
 * from the pointcast ranking and the viewer's own squad, so a league where too
 * many are unknown gets no line page at all rather than three built on a third
 * of the eleven.
 */
export function lineSplits(input: ReportInput): LineSplit[] | undefined {
  const played = activeManagers(input)
  if (played.length < 2) return undefined

  const all = allFielded(input)
  const known = all.filter((player) => player.position !== undefined)
  if (all.length === 0 || known.length < all.length * 0.7) return undefined

  return played.map((manager) => {
    const own = fieldedOf(input, manager.id)
    const lines = Object.fromEntries(
      LINES.map((line) => {
        const men = own.filter((player) => player.position === line)
        const best = men.reduce<ReportPlayer | undefined>(
          (high, player) =>
            high === undefined || player.points > high.points ? player : high,
          undefined,
        )
        return [
          line,
          {
            points: men.reduce((sum, player) => sum + player.points, 0),
            count: men.length,
            ...(best === undefined ? {} : { best }),
          },
        ]
      }),
    ) as LineSplit['lines']
    return {
      manager,
      lines,
      total: own.reduce((sum, player) => sum + player.points, 0),
    }
  })
}

/** Points per head of a line — what makes a 3-4-3 comparable with a 5-4-1. */
export function perHead(entry: { points: number; count: number }): number {
  return entry.count === 0 ? 0 : entry.points / entry.count
}

/**
 * **One line of the pitch as a league table.**
 *
 * The page this replaced printed four numbers per manager — *12 · 148 · 201 ·
 * 77* — and left the reader to work out which was which. Three tables say it
 * instead, each with a joke of its own: the wall, the engine room and the
 * attack that never arrived. Ranked **per player of that line**, because a
 * manager fielding five defenders would otherwise win the defence by turning
 * up.
 */
function linePage({
  id,
  line,
  emoji,
  tone,
  kicker,
  title,
  unit,
  ascending = false,
  priority,
  note,
}: {
  id: string
  line: Line
  emoji: string
  tone: 'night' | 'grass' | 'rust'
  kicker: string
  title: string
  /** `Verteidiger`, `Stürmer` — the same in the singular and the plural. */
  unit: string
  /** Worst first: the page is about who had the least. */
  ascending?: boolean
  priority: number
  note: (first: LineSplit, splits: LineSplit[], input: ReportInput) => string
}): PageBuilder {
  return (input) => {
    const splits = lineSplits(input)
    if (splits === undefined) return null

    const ranked = splits
      .filter((entry) => entry.lines[line].count > 0)
      .sort((left, right) =>
        ascending
          ? perHead(left.lines[line]) - perHead(right.lines[line])
          : perHead(right.lines[line]) - perHead(left.lines[line]),
      )
    const first = ranked[0]
    if (first === undefined || ranked.length < 2) return null

    const scale = Math.max(
      ...ranked.map((entry) => Math.abs(entry.lines[line].points)),
      1,
    )
    const spread = Math.abs(
      perHead(first.lines[line]) - perHead(ranked.at(-1)!.lines[line]),
    )

    return {
      id,
      shape: 'rank',
      scope: 'league',
      group: 'anatomy',
      emoji,
      tone,
      priority: priority + Math.min(14, Math.round(spread / 10)),
      spotlight: first.manager.isViewer || ranked.at(-1)?.manager.isViewer,
      kicker,
      title,
      rows: ranked.map((entry) => {
        const own = entry.lines[line]
        return {
          id: entry.manager.id,
          face: managerFace(
            entry.manager,
            own.best === undefined
              ? undefined
              : `${own.best.name} · ${pointsLabel(own.best.points)}`,
          ),
          value: pointsLabel(own.points),
          secondary: `${String(own.count)} ${unit} · ${fmtPoints(
            Math.round(perHead(own)),
          )} im Schnitt`,
          bar: barOf(Math.max(own.points, 0), scale),
          isViewer: entry.manager.isViewer,
          ...(own.points < 0 ? { tone: 'negative' as const } : {}),
        }
      }),
      note: note(first, ranked, input),
    }
  }
}

/** **Abwehrbollwerk** — the defence, best first. */
export const abwehrbollwerk = linePage({
  id: 'abwehrbollwerk',
  line: 'def',
  emoji: '🧱',
  tone: 'night',
  kicker: 'Die Abwehrreihen der Liga',
  title: 'Abwehrbollwerk',
  unit: 'Verteidiger',
  priority: 46,
  note: (first, ranked) => {
    const last = ranked.at(-1)
    const wall = `${first.manager.name} mauert am besten`
    if (last === undefined || last === first) return `${wall}.`
    return last.lines.def.points < 0
      ? `${wall}. Bei ${last.manager.name} stand hinten die Tür offen: ${pointsLabel(last.lines.def.points)}.`
      : `${wall} — ${last.manager.name}s Abwehr war eher ein Vorschlag.`
  },
})

/** **Sturmflaute** — the attack, *worst* first. */
export const sturmflaute = linePage({
  id: 'sturmflaute',
  line: 'fwd',
  emoji: '🌬️',
  tone: 'rust',
  kicker: 'Die Angriffe der Liga, der laueste zuerst',
  title: 'Sturmflaute',
  unit: 'Stürmer',
  ascending: true,
  priority: 46,
  note: (first, _ranked, input) => {
    const goals = goalsOf(
      fieldedOf(input, first.manager.id).filter(
        (player) => player.position === 'fwd',
      ),
    )
    const keeper = first.lines.gk
    if (keeper.count > 0 && keeper.points > first.lines.fwd.points) {
      return `${first.manager.name}s Torwart holte mehr Punkte als sein kompletter Sturm.`
    }
    return goals === 0
      ? `${first.manager.name}s Sturm blieb ohne Tor. Windstille.`
      : `${first.manager.name}s Sturm traf ${String(goals)}× — und war trotzdem der laueste der Liga.`
  },
})

/** **Mittelfeldmotor** — the engine room, best first. */
export const mittelfeldmotor = linePage({
  id: 'mittelfeldmotor',
  line: 'mid',
  emoji: '⚙️',
  tone: 'grass',
  kicker: 'Die Mittelfelder der Liga',
  title: 'Mittelfeldmotor',
  unit: 'Mittelfeldspieler',
  priority: 42,
  note: (first) => {
    const share =
      first.total <= 0
        ? undefined
        : Math.round((first.lines.mid.points / first.total) * 100)
    return share === undefined
      ? `Bei ${first.manager.name} läuft alles durch die Mitte.`
      : `Bei ${first.manager.name} kamen ${String(share)} % aller Punkte aus dem Mittelfeld.`
  },
})

/**
 * **Prunkstück und Baustelle** — each manager's best line and worst line, by
 * name.
 *
 * The one page that still looks at all four lines at once, and it reports the
 * two that matter instead of all four: which part of the team carried the
 * weekend, and which part needs the transfer market. Per player, so a lone
 * goalkeeper can be a showpiece and a five-man defence cannot win on numbers.
 */
export const prunkstueck: PageBuilder = (input) => {
  const splits = lineSplits(input)
  if (splits === undefined) return null

  const rows = splits
    .map((entry) => {
      const fielded = LINES.filter((line) => entry.lines[line].count > 0)
      if (fielded.length < 2) return undefined
      const sorted = [...fielded].sort(
        (left, right) =>
          perHead(entry.lines[right]) - perHead(entry.lines[left]),
      )
      const best = sorted[0] as Line
      const worst = sorted.at(-1) as Line
      return {
        entry,
        best,
        worst,
        gap: perHead(entry.lines[best]) - perHead(entry.lines[worst]),
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== undefined)
    .sort((left, right) => right.gap - left.gap)
  const widest = rows[0]
  if (widest === undefined || rows.length < 2) return null

  const max = Math.max(...rows.map((row) => row.gap), 1)

  // The league's favourite problem: the line most managers have as theirs.
  const problems = new Map<Line, number>()
  for (const row of rows) {
    problems.set(row.worst, (problems.get(row.worst) ?? 0) + 1)
  }
  const common = [...problems.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0]

  return {
    id: 'prunkstueck',
    shape: 'rank',
    scope: 'league',
    group: 'anatomy',
    emoji: '🏗️',
    tone: 'night',
    priority: 44 + Math.min(14, Math.round(max / 12)),
    spotlight: widest.entry.manager.isViewer,
    kicker: 'Bester und schwächster Mannschaftsteil, je Spieler',
    title: 'Prunkstück und Baustelle',
    rows: rows.map((row) => ({
      id: row.entry.manager.id,
      face: managerFace(
        row.entry.manager,
        `Baustelle: ${LINE_NOUN[row.worst]} · ${pointsLabel(
          row.entry.lines[row.worst].points,
        )}`,
      ),
      value: `${LINE_NOUN[row.best]} · ${fmtPoints(row.entry.lines[row.best].points)}`,
      secondary: `${fmtPoints(Math.round(row.gap))} Pkt je Spieler Gefälle`,
      bar: barOf(row.gap, max),
      isViewer: row.entry.manager.isViewer,
    })),
    note:
      common !== undefined && common[1] > 1
        ? `${String(common[1])} von ${String(rows.length)} Managern haben dieselbe Baustelle: ${LINE_NOUN[common[0]]}.`
        : `Das größte Gefälle hat ${widest.entry.manager.name}: ${LINE_NOUN[widest.best]} top, ${LINE_NOUN[widest.worst]} Flop.`,
  }
}

/** **Goals off the bench** — the club's bench, not the manager's. */
export const jokerTor: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const jokers = fielded
    .filter(
      (player) =>
        player.cameOnAsSub && !player.didStart && goalsOf([player]) > 0,
    )
    .sort((left, right) => right.points - left.points)
  if (jokers.length === 0) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const max = jokers[0]?.points ?? 1

  return {
    id: 'joker-tor',
    shape: 'rank',
    scope: 'league',
    group: 'anatomy',
    emoji: '🎭',
    tone: 'grass',
    priority: 52 + Math.min(14, jokers.length * 5),
    spotlight: jokers.some(
      (player) => managerById.get(player.managerId)?.isViewer === true,
    ),
    kicker: 'Eingewechselt und getroffen',
    title: 'Joker stechen',
    rows: jokers.map((player) => {
      const owner = managerById.get(player.managerId)
      return {
        id: player.id,
        face: playerFace(player, input, owner?.name),
        value: `${String(goalsOf([player]))}× Tor`,
        secondary: pointsLabel(player.points),
        bar: barOf(player.points, max),
        isViewer: owner?.isViewer,
      }
    }),
    note:
      jokers.length === 1
        ? 'Ein einziger Joker traf an diesem Spieltag.'
        : `${String(jokers.length)} Joker trafen — von der Bank ihres Vereins.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Lineup luck                                                                */
/* -------------------------------------------------------------------------- */

/**
 * **Starters who never got on the pitch.**
 *
 * The one page where a manager's own lineup and the real world disagree: he
 * picked eleven, the clubs picked who played, and whoever was in both lists
 * and in neither eleven sat in the stand for nothing.
 */
export const tribuenengast: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const rows = activeManagers(input)
    .map((manager) => {
      const idle = fieldedOf(input, manager.id).filter(
        (player) => player.hasBreakdown && !player.didPlay,
      )
      return { manager, idle }
    })
    .filter((entry) => entry.idle.length > 0)
    .sort((left, right) => right.idle.length - left.idle.length)
  if (rows.length === 0) return null

  const max = rows[0]?.idle.length ?? 1
  const total = rows.reduce((sum, entry) => sum + entry.idle.length, 0)

  return {
    id: 'tribuenengast',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🪧',
    tone: 'rust',
    priority: 50 + Math.min(16, total * 4),
    spotlight: rows[0]?.manager.isViewer === true,
    kicker: 'Aufgestellt, aber keine Minute gespielt',
    title: 'Tribünengäste',
    figure: {
      value: total,
      format: 'plain',
      caption: 'Spieler saßen umsonst in der Aufstellung',
      animate: true,
    },
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        entry.idle.map((player) => player.name).join(', '),
      ),
      value: String(entry.idle.length),
      bar: barOf(entry.idle.length, max),
      isViewer: entry.manager.isViewer,
      tone: 'negative' as const,
    })),
  }
}

/** Below this a market value is not "expensive" enough to be a flop. */
const FLOP_FLOOR = 2_000_000

/**
 * **Euros per point** — the most expensive starter who returned the least.
 *
 * A player on nought or fewer points has no euros-per-point at all, so the
 * divisor is floored at one. That is a fiction, but it is the same fiction for
 * everyone and it keeps the worst case — a very expensive player on a negative
 * score — where a reader expects it, at the top.
 */
export const teuersterFlop: PageBuilder = (input) => {
  const priced = allFielded(input).filter(
    (player) =>
      player.marketValue !== undefined && player.marketValue >= FLOP_FLOOR,
  )
  if (priced.length < 3) return null

  const costOf = (player: ReportPlayer) =>
    (player.marketValue ?? 0) / Math.max(player.points, 1)

  const ranked = [...priced].sort((left, right) => costOf(right) - costOf(left))
  const flop = ranked[0]
  if (flop === undefined) return null
  // Everybody delivered: no page.
  if (flop.points > 40) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const owner = managerById.get(flop.managerId)

  /* **Places two to five.** The page is still about one man — he keeps the
     face and the figure — but the next four are who the argument is actually
     about, so they follow as a short list. Only players who really flopped:
     a starter who delivered is not a runner-up to anything. */
  const next = ranked
    .slice(1)
    .filter((player) => player.points <= 40)
    .slice(0, 4)
  const scale = costOf(flop)

  return {
    id: 'teuerster-flop',
    shape: 'stat',
    scope: 'league',
    group: 'lineup',
    emoji: '💔',
    tone: 'lager',
    priority:
      48 + Math.min(16, Math.round((flop.marketValue ?? 0) / 3_000_000)),
    spotlight: owner?.isViewer === true,
    kicker: 'Teuer eingekauft, wenig geliefert',
    title: 'Teuerster Flop',
    face: playerFace(flop, input, owner?.name),
    figure: {
      value: Math.round(costOf(flop)),
      format: 'money',
      caption: flop.points > 0 ? 'pro Punkt' : 'für keinen einzigen Punkt',
      animate: true,
    },
    lines: [
      { label: 'Marktwert beim Anpfiff', value: moneyLabel(flop.marketValue) },
      {
        label: 'Punkte',
        value: pointsLabel(flop.points),
        tone: flop.points >= 0 ? 'positive' : 'negative',
      },
    ],
    ...(next.length === 0
      ? {}
      : {
          runnersUp: {
            label: 'Die nächsten Flops',
            rows: next.map((player) => {
              const holder = managerById.get(player.managerId)
              return {
                id: player.id,
                face: playerFace(player, input, holder?.name),
                value:
                  player.points > 0
                    ? `${moneyShort(Math.round(costOf(player)))} je Pkt`
                    : moneyLabel(player.marketValue),
                secondary:
                  player.points > 0
                    ? `${moneyLabel(player.marketValue)} · ${pointsLabel(player.points)}`
                    : `für ${pointsLabel(player.points)}`,
                bar: barOf(costOf(player), scale),
                isViewer: holder?.isViewer,
                tone: 'negative' as const,
              }
            }),
          },
        }),
  }
}

/**
 * **Shooting at your own goalkeeper.**
 *
 * A manager fielded an attacker who scored, and in the very same fixture
 * fielded the opposing keeper or a defender — so the goal that paid him also
 * cost him at the other end. Needs positions and the fixture list, both of
 * which the report already holds.
 */
export const eigenbeschuss: PageBuilder = (input) => {
  const byMatch = new Map<string, Map<string, ReportPlayer[]>>()
  for (const player of allFielded(input)) {
    if (player.matchId === undefined || player.position === undefined) continue
    const perManager = byMatch.get(player.matchId) ?? new Map()
    const list = perManager.get(player.managerId) ?? []
    list.push(player)
    perManager.set(player.managerId, list)
    byMatch.set(player.matchId, perManager)
  }

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )

  let best:
    | {
        manager: ReportManager
        scorer: ReportPlayer
        victim: ReportPlayer
        goals: number
      }
    | undefined

  for (const [matchId, perManager] of byMatch) {
    const fixture = input.fixtures.find((match) => match.matchId === matchId)
    if (fixture === undefined) continue
    for (const [managerId, players] of perManager) {
      const manager = managerById.get(managerId)
      if (manager === undefined) continue
      for (const scorer of players) {
        const goals = goalsOf([scorer])
        if (goals === 0 || scorer.position !== 'fwd') continue
        const otherTeam =
          fixture.home.id === scorer.teamId ? fixture.away.id : fixture.home.id
        const victim = players.find(
          (player) =>
            player.teamId === otherTeam &&
            (player.position === 'gk' || player.position === 'def'),
        )
        if (victim === undefined) continue
        if (best === undefined || goals > best.goals) {
          best = { manager, scorer, victim, goals }
        }
      }
    }
  }

  if (best === undefined) return null

  return {
    id: 'eigenbeschuss',
    shape: 'duo',
    scope: 'league',
    group: 'lineup',
    emoji: '🤦',
    tone: 'rust',
    priority: 54 + best.goals * 4,
    spotlight: best.manager.isViewer,
    kicker: `${best.manager.name} hatte beide aufgestellt`,
    title: 'Eigenbeschuss',
    left: {
      face: playerFace(
        best.scorer,
        input,
        input.teams.get(best.scorer.teamId)?.name,
      ),
      figure: { value: best.scorer.points, format: 'points', animate: true },
      label: best.goals === 1 ? 'traf' : `traf ${String(best.goals)}×`,
      verdict: 'win',
    },
    right: {
      face: playerFace(
        best.victim,
        input,
        input.teams.get(best.victim.teamId)?.name,
      ),
      figure: { value: best.victim.points, format: 'points', animate: true },
      label:
        best.victim.position === 'gk' ? 'musste halten' : 'musste verteidigen',
      verdict: 'loss',
    },
    middle: 'im selben Spiel',
    lines: [
      {
        label: 'Unterm Strich',
        value: pointsLabel(best.scorer.points + best.victim.points),
        tone:
          best.scorer.points + best.victim.points >= 0
            ? 'positive'
            : 'negative',
      },
    ],
  }
}

/** **The club the whole league earned most from.** */
export const lieblingsverein: PageBuilder = (input) => {
  const byTeam = new Map<string, { points: number; players: number }>()
  for (const player of allFielded(input)) {
    const entry = byTeam.get(player.teamId) ?? { points: 0, players: 0 }
    entry.points += player.points
    entry.players += 1
    byTeam.set(player.teamId, entry)
  }
  if (byTeam.size < 3) return null

  const ranked = [...byTeam.entries()].sort(
    (left, right) => right[1].points - left[1].points,
  )
  const top = ranked[0]
  const bottom = ranked[ranked.length - 1]
  if (top === undefined || top[1].points <= 0) return null

  const max = top[1].points

  return {
    id: 'lieblingsverein',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '❤️',
    tone: 'night',
    priority: 40 + Math.min(14, Math.round(top[1].points / 80)),
    kicker: 'Punkte für die ganze Liga',
    title: 'Lieblingsverein der Liga',
    rows: ranked.slice(0, 6).map(([teamId, entry]) => {
      const club = input.teams.get(teamId)
      return {
        id: teamId,
        face: {
          name: club?.name ?? teamId,
          image: club?.image,
          square: true,
          sub: `${String(entry.players)} Mal aufgestellt`,
        },
        value: pointsLabel(entry.points),
        bar: barOf(entry.points, max),
        tone: entry.points >= 0 ? ('positive' as const) : ('negative' as const),
      }
    }),
    note:
      bottom === undefined || bottom === top
        ? undefined
        : `Am wenigsten brachte ${input.teams.get(bottom[0])?.name ?? bottom[0]}: ${pointsLabel(
            bottom[1].points,
          )}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Season context                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **A record, if one was set.**
 *
 * Two of them, in order: the reader's own best matchday of the season, and the
 * league's. Nothing else is a record, so when neither was beaten there is no
 * page — which is the point, and what makes it worth something when it
 * appears.
 */
export const rekordjagd: PageBuilder = (input) => {
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  const own = me === undefined ? undefined : input.seasonByManagerId.get(me.id)

  const before = (own ?? []).filter((entry) => entry.day < input.day)
  const previousBest = before.reduce(
    (high, entry) => Math.max(high, entry.points),
    Number.NEGATIVE_INFINITY,
  )
  const isPersonalBest =
    me !== undefined &&
    before.length >= 2 &&
    me.points > previousBest &&
    Number.isFinite(previousBest)

  // The league's own record, across every manager and every matchday played.
  let leagueBest = { points: Number.NEGATIVE_INFINITY, day: 0, id: '' }
  for (const [managerId, season] of input.seasonByManagerId) {
    for (const entry of season) {
      if (entry.day > input.day) continue
      if (entry.points > leagueBest.points) {
        leagueBest = { points: entry.points, day: entry.day, id: managerId }
      }
    }
  }
  const recordHolder = input.managers.find(
    (manager) => manager.id === leagueBest.id,
  )
  const isLeagueRecord =
    leagueBest.day === input.day && Number.isFinite(leagueBest.points)

  if (!isPersonalBest && !isLeagueRecord) return null

  const subject = isPersonalBest && me !== undefined ? me : recordHolder
  if (subject === undefined) return null

  return {
    id: 'rekordjagd',
    shape: 'stat',
    scope: isPersonalBest ? 'me' : 'league',
    group: 'season',
    emoji: '🥇',
    tone: 'lager',
    priority: 74 + (isLeagueRecord ? 10 : 0),
    spotlight: isPersonalBest || subject.isViewer,
    kicker: isLeagueRecord
      ? 'Bestmarke der Liga in dieser Saison'
      : 'Deine beste Ausbeute der Saison',
    title: 'Rekordjagd',
    face: managerFace(subject),
    figure: {
      value: subject.points,
      format: 'points',
      caption: isLeagueRecord
        ? 'so viel hatte niemand'
        : 'persönliche Bestmarke',
      animate: true,
    },
    lines: [
      ...(isPersonalBest
        ? [
            {
              label: 'Bisherige Bestmarke',
              value: pointsLabel(previousBest),
            },
            {
              label: 'Verbessert um',
              value: `${delta((me?.points ?? 0) - previousBest)} Pkt`,
              tone: 'positive' as const,
            },
          ]
        : []),
      ...(isLeagueRecord && !isPersonalBest
        ? [{ label: 'Spieltage gespielt', value: String(input.day) }]
        : []),
      /* **A record score and a lost duel are both true.** The record itself
         is measured in Kickbase points in every league — it is a question
         about scoring, not about the table — but in a duel league the number
         decided one thing and one thing only, and leaving that off would be
         the page congratulating somebody who lost. */
      ...duelOutcomeLine(input, subject),
    ],
    note:
      isPersonalBest && isLeagueRecord
        ? 'Persönliche Bestmarke — und gleich die beste der ganzen Liga.'
        : undefined,
  }
}

/**
 * **How the gap to the top moved**, and the one player who moved it.
 *
 * The leader's lead and the two managers either side of the reader in the
 * table, before this matchday and after it. The player credited is the
 * reader's highest-scoring starter: his points are the difference between the
 * gap as it stands and the gap without him, which is the honest reading of
 * "made the difference" when every other manager's weekend is fixed.
 */
export const abstandZurSpitze: PageBuilder = (input) => {
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined || me.previous === undefined) return null

  /* **The table, as this league actually ranks itself.** In a duel league
     that is duel points with Kickbase points as the tie-break, so the leader
     and the neighbours are found in duel-table order — see
     [`compareTable`](../story/standings.ts). */
  const table = leagueTable(input)
  const leader = table[0]
  if (leader === undefined || table.length < 3) return null

  const myIndex = table.findIndex((manager) => manager.id === me.id)
  if (myIndex < 0) return null
  const above = table[myIndex - 1]
  const below = table[myIndex + 1]

  const isLeader = leader.id === me.id
  /* The manager the headline measures against. The leader's own lead is over
     the **runner-up** — it used to be measured against the leader, i.e.
     against himself, and so always read nought. */
  const rival = isLeader ? table[1] : leader
  if (rival === undefined) return null

  const headline = gapBetween(
    input,
    isLeader ? me : rival,
    isLeader ? rival : me,
  )
  const before = gapBefore(input, isLeader ? me : rival, isLeader ? rival : me)
  // Positive when the reader's position improved: the lead grew, or the
  // deficit shrank. Only comparable when both gaps are in the same currency.
  const moved =
    before.inKickbasePoints !== headline.inKickbasePoints
      ? undefined
      : isLeader
        ? headline.value - before.value
        : before.value - headline.value

  const topPlayer = fieldedOf(input, me.id).reduce<ReportPlayer | undefined>(
    (high, player) =>
      high === undefined || player.points > high.points ? player : high,
    undefined,
  )

  const myPlace = myIndex + 1
  const unit = headline.inKickbasePoints ? 'Pkt' : 'Duellpunkte'

  return {
    id: 'abstand-zur-spitze',
    shape: 'stat',
    scope: 'me',
    group: 'season',
    emoji: '🔭',
    tone: 'night',
    priority: 60 + Math.min(16, Math.round(Math.abs(moved ?? 0) / 15)),
    spotlight: true,
    kicker: isLeader
      ? `${input.isDuelMode ? 'Du führst die Duell-Tabelle an' : 'Du führst die Tabelle an'} — vor ${rival.name}`
      : `Rückstand auf ${leader.name}`,
    title: isLeader ? 'Dein Vorsprung' : 'Abstand zur Spitze',
    figure: {
      value: headline.value,
      format: headline.inKickbasePoints ? 'points' : 'plain',
      caption: headline.levelOnDuelPoints
        ? isLeader
          ? 'Punkte Vorsprung — nach Duellpunkten gleichauf'
          : 'Punkte Rückstand — nach Duellpunkten gleichauf'
        : headline.inKickbasePoints
          ? isLeader
            ? 'Punkte Vorsprung'
            : 'Punkte Rückstand'
          : isLeader
            ? 'Duellpunkte Vorsprung'
            : 'Duellpunkte Rückstand',
      animate: true,
    },
    lines: [
      {
        label: 'Dein Platz',
        value: `${placement(myPlace)} von ${String(table.length)}`,
      },
      ...(moved === undefined
        ? []
        : [
            {
              label: 'Gegen den letzten Spieltag',
              value: `${delta(moved)} ${unit}`,
              tone: moved >= 0 ? ('positive' as const) : ('negative' as const),
            },
          ]),
      ...(above === undefined
        ? []
        : [
            {
              label: `Auf ${above.name} (${placement(myPlace - 1)})`,
              value: gapLabel(gapBetween(input, above, me)),
            },
          ]),
      ...(below === undefined
        ? []
        : [
            {
              label: `Vor ${below.name} (${placement(myPlace + 1)})`,
              value: gapLabel(gapBetween(input, me, below)),
            },
          ]),
      ...(topPlayer === undefined
        ? []
        : [
            {
              label: 'Ohne ihn sähe es anders aus',
              value: `${topPlayer.name} · ${pointsLabel(topPlayer.points)}`,
            },
          ]),
    ],
  }
}

/** A gap between two table neighbours, in whichever currency says something. */
interface TableGap {
  value: number
  /** Measured in Kickbase points rather than duel points. */
  inKickbasePoints: boolean
  /** A duel league where the two are level on duel points. */
  levelOnDuelPoints: boolean
}

/**
 * **How far `ahead` is in front of `behind`.**
 *
 * In a classic league that is Kickbase points and nothing else. In a duel
 * league it is duel points — **unless the two are level on them**, which
 * between table neighbours is the usual case: duel points come three at a
 * time, so half the table sits in clusters. "0 Duellpunkte" between two
 * managers is true and useless; what separates them is the tie-break, so the
 * gap is given in Kickbase points instead, which is exactly what the table
 * itself falls back to.
 */
function gapBetween(
  input: ReportInput,
  ahead: ReportManager,
  behind: ReportManager,
): TableGap {
  if (!input.isDuelMode) {
    return {
      value: ahead.seasonPoints - behind.seasonPoints,
      inKickbasePoints: true,
      levelOnDuelPoints: false,
    }
  }
  const duel = tableValueOf(input, ahead) - tableValueOf(input, behind)
  if (duel !== 0) {
    return { value: duel, inKickbasePoints: false, levelOnDuelPoints: false }
  }
  return {
    value: ahead.seasonPoints - behind.seasonPoints,
    inKickbasePoints: true,
    levelOnDuelPoints: true,
  }
}

/** The same gap one matchday earlier, where both managers were there. */
function gapBefore(
  input: ReportInput,
  ahead: ReportManager,
  behind: ReportManager,
): TableGap {
  // `sp` of `N-1` where the previous standings carried the manager; otherwise
  // this matchday's points taken back off the running total, which is the
  // same number by definition.
  const pointsBefore = (manager: ReportManager) =>
    manager.previous?.seasonPoints ?? manager.seasonPoints - manager.points
  const points = pointsBefore(ahead) - pointsBefore(behind)
  if (!input.isDuelMode) {
    return { value: points, inKickbasePoints: true, levelOnDuelPoints: false }
  }
  // `hhsp` of `N-1` where the previous standings carried it; otherwise this
  // matchday's duel points taken back off the running total.
  const duelBefore = (manager: ReportManager) =>
    manager.duel?.previousSeasonPoints ??
    tableValueOf(input, manager) - (manager.duel?.duelPoints ?? 0)
  const duel = duelBefore(ahead) - duelBefore(behind)
  if (duel !== 0) {
    return { value: duel, inKickbasePoints: false, levelOnDuelPoints: false }
  }
  return { value: points, inKickbasePoints: true, levelOnDuelPoints: true }
}

function gapLabel(gap: TableGap): string {
  if (!gap.inKickbasePoints) {
    return `${String(gap.value)} ${gap.value === 1 ? 'Duellpunkt' : 'Duellpunkte'}`
  }
  return gap.levelOnDuelPoints
    ? `${pointsLabel(gap.value)} · duellpunktgleich`
    : pointsLabel(gap.value)
}

/**
 * **Siegesserien has moved.**
 *
 * It and the duel league's *Serien* were the same page asked twice, and
 * neither of them said the interesting half: which run just ended, and who
 * ended it. Both are now [one page](./streakPages.ts) that works in either
 * kind of league. Nothing was lost — the running streaks it listed are the
 * first two rows of the new one.
 */

/* -------------------------------------------------------------------------- */
/* Market                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **Who was busiest between the two matchdays**, what it cost, and the best
 * quick flip of the window.
 *
 * A flip is a player bought and sold back inside the same window by the same
 * manager — the window's own version of what
 * [`mergeFlips`](../../api/models.ts) does for the feed. The transfers are
 * matched to managers by display name, which is all the feed carries.
 */
export const transferfieber: PageBuilder = (input) => {
  if (input.transfers.length === 0) return null

  const byManager = new Map<
    string,
    { name: string; count: number; spent: number; isViewer: boolean }
  >()
  for (const transfer of input.transfers) {
    const key = transfer.managerId ?? transfer.managerName
    const manager = input.managers.find(
      (entry) => entry.id === transfer.managerId,
    )
    const current = byManager.get(key) ?? {
      name: transfer.managerName,
      count: 0,
      spent: 0,
      isViewer: manager?.isViewer === true,
    }
    current.count += 1
    if (transfer.direction === 'bought') current.spent += transfer.price
    byManager.set(key, current)
  }

  const rows = [...byManager.entries()].sort(
    (left, right) =>
      right[1].count - left[1].count || right[1].spent - left[1].spent,
  )
  const busiest = rows[0]
  if (busiest === undefined || busiest[1].count < 2) return null

  // The best round trip of the window, by what it made.
  let flip: { name: string; manager: string; margin: number } | undefined
  for (const sale of input.transfers) {
    if (sale.direction !== 'sold') continue
    const buy = input.transfers.find(
      (entry) =>
        entry.direction === 'bought' &&
        entry.playerId === sale.playerId &&
        entry.managerName === sale.managerName &&
        entry.at < sale.at,
    )
    if (buy === undefined) continue
    const margin = sale.price - buy.price
    if (flip === undefined || margin > flip.margin) {
      flip = { name: sale.playerName, manager: sale.managerName, margin }
    }
  }

  const max = busiest[1].count

  return {
    id: 'transferfieber',
    shape: 'rank',
    scope: 'league',
    group: 'market',
    emoji: '🤝',
    tone: 'lager',
    priority: 46 + Math.min(16, busiest[1].count * 3),
    spotlight: busiest[1].isViewer,
    kicker: `Zwischen dem ${String(input.day - 1)}. und dem ${String(input.day)}. Spieltag`,
    title: 'Transferfieber',
    rows: rows.map(([key, entry]) => ({
      id: key,
      face: { name: entry.name, isViewer: entry.isViewer },
      value: `${String(entry.count)} Transfers`,
      ...(entry.spent > 0
        ? { secondary: `${moneyShort(entry.spent)} ausgegeben` }
        : {}),
      bar: barOf(entry.count, max),
      isViewer: entry.isViewer,
    })),
    note:
      flip === undefined || flip.margin <= 0
        ? undefined
        : `Bester schneller Weiterverkauf: ${flip.manager} machte ${moneyShort(
            flip.margin,
          )} an ${flip.name}.`,
  }
}

/** A value needs at least this many daily stamps after the whistle to count. */
const AFTER_DAYS = 2

/**
 * **What the matchday did to a player's price.**
 *
 * Kickbase re-values overnight, so a big score shows up in the days after the
 * whistle. The page needs at least two daily stamps after the last kick-off —
 * a matchday that ended this evening has none yet, and one stamp is a value,
 * not a movement.
 */
export const kurssprung: PageBuilder = (input) => {
  const movers = allFielded(input).filter(
    (player) => (player.valueAfter?.days ?? 0) >= AFTER_DAYS,
  )
  if (movers.length < 3) return null

  const ranked = [...movers].sort(
    (left, right) =>
      (right.valueAfter?.change ?? 0) - (left.valueAfter?.change ?? 0),
  )
  const top = ranked[0]
  const bottom = ranked[ranked.length - 1]
  if (top === undefined || (top.valueAfter?.change ?? 0) <= 0) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const owner = managerById.get(top.managerId)
  const max = Math.abs(top.valueAfter?.change ?? 1)

  return {
    id: 'kurssprung',
    shape: 'rank',
    scope: 'league',
    group: 'market',
    emoji: '📊',
    tone: 'lager',
    priority: 44 + Math.min(16, Math.round(max / 400_000)),
    spotlight: owner?.isViewer === true,
    kicker: `Marktwert in den ${String(top.valueAfter?.days ?? 0)} Tagen nach dem Abpfiff`,
    title: 'Kurssprung nach Abpfiff',
    rows: ranked.slice(0, 6).map((player) => {
      const holder = managerById.get(player.managerId)
      const change = player.valueAfter?.change ?? 0
      return {
        id: player.id,
        face: playerFace(player, input, holder?.name),
        value: `${change >= 0 ? '+' : '−'}${moneyShort(Math.abs(change))}`,
        secondary: pointsLabel(player.points),
        bar: barOf(Math.abs(change), max),
        isViewer: holder?.isViewer,
        tone: change >= 0 ? ('positive' as const) : ('negative' as const),
      }
    }),
    note:
      bottom === undefined || (bottom.valueAfter?.change ?? 0) >= 0
        ? undefined
        : `${bottom.name} verlor am meisten: ${moneyShort(
            Math.abs(bottom.valueAfter?.change ?? 0),
          )}.`,
  }
}

/** Every builder added in the second wave, in storyline order. */
export const INSIGHT_PAGE_BUILDERS: readonly PageBuilder[] = [
  punkteAnatomie,
  halbzeitmeister,
  nachspielzeitHeld,
  fruehGeduscht,
  fleissbienchen,
  minuspunkteKoenig,
  abwehrbollwerk,
  sturmflaute,
  mittelfeldmotor,
  prunkstueck,
  jokerTor,
  tribuenengast,
  teuersterFlop,
  eigenbeschuss,
  lieblingsverein,
  rekordjagd,
  abstandZurSpitze,
  transferfieber,
  kurssprung,
]

/* -------------------------------------------------------------------------- */

/**
 * **What this matchday's score was actually worth**, in a duel league: the
 * pairing it won or lost.
 *
 * Resolved by comparing the two `mdp` values rather than by reading `hhmp`,
 * the rule the whole feature follows — see [`duelPages`](./duelPages.ts).
 * Empty in a classic league, and empty where the manager has no opponent.
 */
function duelOutcomeLine(
  input: ReportInput,
  manager: ReportManager,
): StatLine[] {
  if (!input.isDuelMode) return []
  const opponentId = manager.duel?.opponentId
  if (opponentId === undefined) return []
  const opponent = input.managers.find((entry) => entry.id === opponentId)
  if (opponent === undefined) return []

  const won = manager.points > opponent.points
  const drawn = manager.points === opponent.points
  return [
    {
      label: `Duell gegen ${opponent.name}`,
      value: drawn
        ? `unentschieden · ${pointsLabel(opponent.points)}`
        : `${won ? 'gewonnen' : 'verloren'} · ${pointsLabel(opponent.points)}`,
      ...(drawn
        ? {}
        : { tone: won ? ('positive' as const) : ('negative' as const) }),
    },
  ]
}
