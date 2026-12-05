import { POSITION_NAME } from '@/api/models'
import { BUCKET_LABEL, type PointBucket } from '@/lib/dritteHalbzeit/events'
import {
  activeManagers,
  allFielded,
  barOf,
  bucketTotals,
  countCategory,
  fieldedOf,
  firstHalfPoints,
  hasBreakdowns,
  lateePoints,
  managerFace,
  moneyLabel,
  playerFace,
  pointsLabel,
  leagueTable,
  tableValueLabel,
  tableValueOf,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  ReportInput,
  ReportManager,
  ReportPlayer,
  StatLine,
} from '@/lib/dritteHalbzeit/types'
import { delta, money, placement, points as fmtPoints } from '@/lib/format'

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
      countCategory([player], 'goal') === 0 &&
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

  const scorers = fielded.filter(
    (player) => countCategory([player], 'goal') > 0,
  )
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

/**
 * **Points per line, and the best and worst line in the league.**
 *
 * Needs positions, which a past matchday does not carry — they are back-filled
 * from the pointcast ranking and the viewer's own squad, so a league where too
 * many are unknown gets no page rather than a table built on a third of the
 * eleven.
 */
export const abwehrbollwerk: PageBuilder = (input) => {
  const played = activeManagers(input)
  if (played.length < 2) return null

  const known = allFielded(input).filter(
    (player) => player.position !== undefined,
  )
  const all = allFielded(input)
  if (all.length === 0 || known.length < all.length * 0.7) return null

  const byManager = played.map((manager) => {
    const own = fieldedOf(input, manager.id)
    const perLine = Object.fromEntries(
      LINES.map((line) => [
        line,
        own
          .filter((player) => player.position === line)
          .reduce((sum, player) => sum + player.points, 0),
      ]),
    ) as Record<(typeof LINES)[number], number>
    return { manager, perLine }
  })

  let strongest:
    | { manager: ReportManager; line: (typeof LINES)[number]; points: number }
    | undefined
  let weakest: typeof strongest
  for (const entry of byManager) {
    for (const line of LINES) {
      const points = entry.perLine[line]
      if (strongest === undefined || points > strongest.points) {
        strongest = { manager: entry.manager, line, points }
      }
      if (weakest === undefined || points < weakest.points) {
        weakest = { manager: entry.manager, line, points }
      }
    }
  }
  if (strongest === undefined || weakest === undefined) return null

  const scale = Math.max(
    ...byManager.flatMap((entry) =>
      LINES.map((line) => Math.abs(entry.perLine[line])),
    ),
    1,
  )

  return {
    id: 'abwehrbollwerk',
    shape: 'rank',
    scope: 'league',
    group: 'anatomy',
    emoji: '🧱',
    tone: 'night',
    priority: 44 + Math.min(14, Math.round(strongest.points / 25)),
    spotlight: strongest.manager.isViewer || weakest.manager.isViewer,
    kicker: 'Punkte je Mannschaftsteil',
    title: 'Abwehrbollwerk und Sturmflaute',
    rows: byManager.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: LINES.map((line) => fmtPoints(entry.perLine[line])).join(' · '),
      secondary: LINES.map((line) => POSITION_NAME[line]).join(' · '),
      bar: barOf(Math.max(...LINES.map((line) => entry.perLine[line])), scale),
      isViewer: entry.manager.isViewer,
    })),
    note: `Stärkste Reihe: ${POSITION_NAME[strongest.line]} von ${
      strongest.manager.name
    } mit ${pointsLabel(strongest.points)}. Schwächste: ${
      POSITION_NAME[weakest.line]
    } von ${weakest.manager.name} mit ${pointsLabel(weakest.points)}.`,
  }
}

/** **Goals off the bench** — the club's bench, not the manager's. */
export const jokerTor: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (!hasBreakdowns(fielded)) return null

  const jokers = fielded
    .filter(
      (player) =>
        player.cameOnAsSub &&
        !player.didStart &&
        countCategory([player], 'goal') > 0,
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
        value: `${String(countCategory([player], 'goal'))}× Tor`,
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
      ...(ranked[1] === undefined
        ? []
        : [
            {
              label: 'Knapp dahinter',
              value: `${ranked[1].name} · ${money(Math.round(costOf(ranked[1])))}`,
            },
          ]),
    ],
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
        const goals = countCategory([scorer], 'goal')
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
     that is duel points with Kickbase points as the tie-break, so the leader,
     the neighbours and every gap on this page are measured in duel points —
     see [`compareTable`](../story/standings.ts). A page that said "48 Punkte
     Rückstand" to a manager who is in fact three duel points behind would be
     describing a table the app does not have. */
  const table = leagueTable(input)
  const leader = table[0]
  if (leader === undefined || table.length < 3) return null

  const myIndex = table.findIndex((manager) => manager.id === me.id)
  if (myIndex < 0) return null
  const above = table[myIndex - 1]
  const below = table[myIndex + 1]

  const mine = tableValueOf(input, me)
  const gapNow = tableValueOf(input, leader) - mine
  // The leader's total before this matchday: their own, less what this
  // matchday was worth to them. In a duel league that is `hhsp` of `N-1`,
  // which the previous standings carry; in a classic one it is the same
  // arithmetic on Kickbase points.
  const leaderBefore = input.isDuelMode
    ? (leader.duel?.previousSeasonPoints ??
      tableValueOf(input, leader) - (leader.duel?.duelPoints ?? 0))
    : leader.seasonPoints - leader.points
  const myBefore = input.isDuelMode
    ? (me.duel?.previousSeasonPoints ?? mine - (me.duel?.duelPoints ?? 0))
    : me.previous.seasonPoints
  const gapBefore = leaderBefore - myBefore
  const moved = gapBefore - gapNow

  const topPlayer = fieldedOf(input, me.id).reduce<ReportPlayer | undefined>(
    (high, player) =>
      high === undefined || player.points > high.points ? player : high,
    undefined,
  )

  const isLeader = leader.id === me.id
  const myPlace = myIndex + 1

  return {
    id: 'abstand-zur-spitze',
    shape: 'stat',
    scope: 'me',
    group: 'season',
    emoji: '🔭',
    tone: 'night',
    priority: 60 + Math.min(16, Math.round(Math.abs(moved) / 15)),
    spotlight: true,
    kicker: isLeader
      ? input.isDuelMode
        ? 'Du führst die Duell-Tabelle an'
        : 'Du führst die Tabelle an'
      : `Rückstand auf ${leader.name}`,
    title: isLeader ? 'Dein Vorsprung' : 'Abstand zur Spitze',
    figure: {
      value: Math.abs(gapNow),
      format: input.isDuelMode ? 'plain' : 'points',
      caption: input.isDuelMode
        ? isLeader
          ? 'Duellpunkte Vorsprung'
          : 'Duellpunkte Rückstand'
        : isLeader
          ? 'Vorsprung'
          : 'Punkte Rückstand',
      animate: true,
    },
    lines: [
      {
        label: 'Dein Platz',
        value: `${placement(myPlace)} von ${String(table.length)}`,
      },
      {
        label: 'Gegen den letzten Spieltag',
        value: input.isDuelMode
          ? `${delta(moved)} Duellpunkte`
          : `${delta(moved)} Pkt`,
        tone: moved >= 0 ? 'positive' : 'negative',
      },
      ...(above === undefined
        ? []
        : [
            {
              label: `Auf ${above.name} (${placement(myPlace - 1)})`,
              value: tableValueLabel(input, tableValueOf(input, above) - mine),
            },
          ]),
      ...(below === undefined
        ? []
        : [
            {
              label: `Vor ${below.name} (${placement(myPlace + 1)})`,
              value: tableValueLabel(input, mine - tableValueOf(input, below)),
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
        ? { secondary: `${money(entry.spent)} ausgegeben` }
        : {}),
      bar: barOf(entry.count, max),
      isViewer: entry.isViewer,
    })),
    note:
      flip === undefined || flip.margin <= 0
        ? undefined
        : `Bester schneller Weiterverkauf: ${flip.manager} machte ${money(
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
        value: `${change >= 0 ? '+' : '−'}${money(Math.abs(change))}`,
        secondary: pointsLabel(player.points),
        bar: barOf(Math.abs(change), max),
        isViewer: holder?.isViewer,
        tone: change >= 0 ? ('positive' as const) : ('negative' as const),
      }
    }),
    note:
      bottom === undefined || (bottom.valueAfter?.change ?? 0) >= 0
        ? undefined
        : `${bottom.name} verlor am meisten: ${money(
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
