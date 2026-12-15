import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import { PENALTY_PER_EMPTY_SLOT } from '@/lib/lineup'
import {
  AVAILABILITY_LABEL,
  activeManagers,
  arrivalsOf,
  availabilityOf,
  barOf,
  benchOf,
  count,
  elevenOf,
  emptySlotsOf,
  expectedOrZero,
  hasForecast,
  isOut,
  managerFace,
  marketValueOf,
  moneyLabel,
  opponentTeamOf,
  percentLabel,
  playersForecast,
  pointsLabel,
  squadOf,
  topRated,
} from '@/lib/vorgluehen/helpers'
import type {
  PreviewBuilder,
  PreviewInput,
  PreviewManager,
  PreviewPlayer,
} from '@/lib/vorgluehen/types'
import { DUEL_HISTORY_WINDOW } from '@/lib/vorgluehen/types'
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
  /* A duel league reads its real past pairings; where they could not be had
     it falls back to the classic reading — winning the matchday — rather
     than inventing duel results. */
  const runsOf = (candidate: Outcomes, winsOnly: boolean) =>
    input.managers
      .map((manager) => ({
        manager,
        run: runOf(candidate.outcomes, manager.id, input.day),
      }))
      .filter((entry) => Math.abs(entry.run) >= MIN_RUN)
      .filter((entry) => !winsOnly || entry.run > 0)
      .sort((left, right) => Math.abs(right.run) - Math.abs(left.run))

  /* **Not winning the matchday is not a streak** — in any league all but one
     manager do it every week, so the strong reading only counts its winning
     runs, and the page falls through to the podium when there are none. */
  const duel = input.isDuelMode ? duelOutcomes(input) : undefined
  const winners = duel === undefined ? placementOutcomes(input, 1) : undefined
  const podium = duel === undefined ? placementOutcomes(input, 3) : undefined
  const picked =
    duel !== undefined
      ? { series: duel, runs: runsOf(duel, false) }
      : winners !== undefined && runsOf(winners, true).length > 0
        ? { series: winners, runs: runsOf(winners, true) }
        : podium !== undefined
          ? { series: podium, runs: runsOf(podium, false) }
          : undefined
  if (picked === undefined) return null
  const { series, runs } = picked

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
      value: `${
        series.capped !== undefined && length >= series.capped
          ? 'mindestens '
          : ''
      }${String(length)} ${length === 1 ? unit.one : unit.many} in Folge`,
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
          ? `${best.manager.name}: ${series.wins.many} in Folge`
          : `${best.manager.name}: ${series.losses.many} in Folge`,
      animate: true,
    },
    note:
      series.wins.one === 'Duellsieg'
        ? series.capped
          ? `Ein Sieg ist ein gewonnenes Duell. Zurückgeschaut wird ${String(series.capped)} Spieltage weit.`
          : 'Ein Sieg ist ein gewonnenes Duell.'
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
  /**
   * How many matchdays the series reaches back, where that is a limit rather
   * than the season — the duel history is fetched for a window, so a run as
   * long as the window may be longer.
   */
  capped?: number
}

/**
 * **Every fetched matchday's duel results**, as `day → managerId → won`,
 * off the pairings those matchdays **actually had**.
 *
 * This used to replay every past score against *this* week's pairing, which
 * produced runs that never happened — a manager "beat" this week's opponent
 * on matchdays the two never met. The real pairings come off each past
 * matchday's standings, which the fan-out fetches in a duel league for the
 * last five matchdays; see [`duelHistory`](./types.ts). Undefined without
 * them, and the page falls back to the classic reading.
 *
 * A result is the two scores compared rather than `hhmp`, for the reason the
 * report gives: `hhmp` has one value nobody has ever observed. A draw has no
 * entry, and so ends a run either way.
 */
function duelOutcomes(input: PreviewInput): Outcomes | undefined {
  const history = input.duelHistory
  if (history === undefined || history.length < MIN_RUN) return undefined

  const outcomes = new Map<number, Map<string, boolean>>()
  for (const day of history) {
    if (day.day >= input.day) continue
    const result = new Map<string, boolean>()
    for (const [managerId, own] of day.byManagerId) {
      if (own.opponentId === undefined) continue
      const opponent = day.byManagerId.get(own.opponentId)
      if (opponent === undefined || opponent.points === own.points) continue
      result.set(managerId, own.points > opponent.points)
    }
    outcomes.set(day.day, result)
  }
  if (outcomes.size < MIN_RUN) return undefined

  return {
    outcomes,
    wins: { one: 'Duellsieg', many: 'Duellsiege' },
    losses: { one: 'Duellniederlage', many: 'Duellniederlagen' },
    /* Only a limit when the window was full and the season is longer than
       it: a run as long as the window may have started before it. */
    ...(outcomes.size >= DUEL_HISTORY_WINDOW && Math.min(...outcomes.keys()) > 1
      ? { capped: outcomes.size }
      : {}),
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
 * the squad standing here is new since the last whistle, and who left it —
 * the same question with the answer still open.
 *
 * Both directions count. It used to count arrivals only, so a manager who
 * sold four and bought one read as having barely touched anything.
 *
 * Drops out when nobody signed or sold anybody, which in a quiet league is
 * most weeks.
 */
export const kaderumbau: PreviewBuilder = (input) => {
  if (input.transferWindowFrom === undefined) return null
  if (input.arrivals.length === 0 && input.departures.length === 0) return null

  const scored = input.managers
    .map((manager) => {
      const newIds = new Set(arrivalsOf(input, manager))
      const squad = squadOf(input, manager.id)
      const incoming = squad
        .filter((player) => newIds.has(player.id))
        .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
      const goneIds = new Set<string>()
      const gone = input.departures.filter((entry) => {
        if (entry.managerId !== manager.id || goneIds.has(entry.playerId)) {
          return false
        }
        goneIds.add(entry.playerId)
        return true
      })
      return { manager, incoming, gone, squad: squad.length }
    })
    .filter((entry) => entry.squad > 0)
  if (scored.length < 2) return null

  const moves = (entry: (typeof scored)[number]) =>
    entry.incoming.length + entry.gone.length
  if (scored.every((entry) => moves(entry) === 0)) return null

  scored.sort(
    (left, right) =>
      moves(right) - moves(left) ||
      right.incoming.length - left.incoming.length,
  )
  const busiest = scored[0]
  if (busiest === undefined) return null
  const max = moves(busiest)

  const names = (list: ReadonlyArray<{ name?: string; playerName?: string }>) =>
    list
      .slice(0, 3)
      .map((entry) => entry.name ?? entry.playerName ?? '')
      .join(', ')

  const rows: RankRow[] = scored.map((entry) => ({
    id: entry.manager.id,
    face: managerFace(
      entry.manager,
      entry.incoming.length > 0
        ? `neu: ${names(entry.incoming)}`
        : entry.gone.length > 0
          ? `weg: ${names(entry.gone)}`
          : undefined,
    ),
    value:
      moves(entry) === 0
        ? 'unverändert'
        : `${String(entry.incoming.length)} rein · ${String(entry.gone.length)} raus`,
    ...(entry.incoming.length > 0 && entry.gone.length > 0
      ? { secondary: `weg: ${names(entry.gone)}` }
      : entry.incoming.length > 0
        ? {
            secondary: `${String(entry.incoming.length)} von ${String(entry.squad)} im Kader neu`,
          }
        : {}),
    bar: barOf(moves(entry), max),
    isViewer: entry.manager.isViewer,
  }))

  const share = Math.round((busiest.incoming.length / busiest.squad) * 100)
  const idle = scored.filter((entry) => moves(entry) === 0)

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
    kicker: `Seit dem ${String(input.day - 1)}. Spieltag`,
    title: 'Der Kaderumbau',
    rows,
    note:
      busiest.incoming.length === 0
        ? `${busiest.manager.name} verkauft nur — ${count(busiest.gone.length, 'Spieler', 'Spieler')} weg, keiner dazu.`
        : `Bei ${busiest.manager.name} sind ${String(share)} % des Kaders neu.${
            idle.length > 0
              ? ` ${idle.map((entry) => entry.manager.name).join(', ')} ${idle.length === 1 ? 'hat' : 'haben'} nichts angefasst.`
              : ''
          }`,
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

/* -------------------------------------------------------------------------- */
/* Geisterelf                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * **Geisterelf** — the shame card: who leaves slots empty, and who has
 * fielded a man who will not play.
 *
 * League-wide and by name. An empty slot is a flat −100 that everybody can
 * see coming; a suspended striker in the eleven is the same −100 with a
 * player's face on it. Both are free points handed to the rest of the league,
 * which is why the page names them rather than counting them.
 *
 * *Lücken im Kader* tells the reader about their own gaps while they can still
 * fix them. This one tells the league about everybody's, which is a different
 * job — so it stays once the matchday is live.
 *
 * Drops out when every eleven is full and fit.
 */
export const geisterelf: PreviewBuilder = (input) => {
  const rows = input.managers
    .map((manager) => {
      const eleven = elevenOf(input, manager.id)
      return {
        manager,
        empty: emptySlotsOf(manager),
        none: eleven.length === 0,
        ghosts: eleven.filter(isOut),
      }
    })
    .filter((entry) => entry.empty > 0 || entry.ghosts.length > 0)
    .sort(
      (left, right) =>
        right.empty + right.ghosts.length - (left.empty + left.ghosts.length) ||
        right.empty - left.empty,
    )

  const worst = rows[0]
  if (worst === undefined) return null
  const total = rows.reduce(
    (sum, entry) => sum + entry.empty + entry.ghosts.length,
    0,
  )
  const max = worst.empty + worst.ghosts.length

  const ghostLabel = (player: PreviewPlayer) =>
    `${player.name} (${AVAILABILITY_LABEL[availabilityOf(player)]})`

  const firstGhost = worst.ghosts[0]

  return {
    id: 'geisterelf',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '👻',
    tone: 'rust',
    priority: 40 + Math.min(20, total * 3),
    spotlight: worst.manager.isViewer,
    kicker: 'Leere Plätze und Spieler, die nicht spielen',
    title: 'Die Geisterelf',
    rows: rows.map((entry) => {
      const parts = [
        ...(entry.none
          ? ['keine Elf']
          : entry.empty > 0
            ? [`${String(entry.empty)} leer`]
            : []),
        ...(entry.ghosts.length > 0
          ? [
              `${String(entry.ghosts.length)} ${entry.ghosts.length === 1 ? 'fällt' : 'fallen'} aus`,
            ]
          : []),
      ]
      return {
        id: entry.manager.id,
        face: managerFace(
          entry.manager,
          entry.none ? 'hat niemanden aufgestellt' : undefined,
        ),
        value: parts.join(' · '),
        secondary:
          entry.ghosts.length > 0
            ? entry.ghosts.map(ghostLabel).join(', ')
            : `kostet −${pointsLabel(entry.empty * PENALTY_PER_EMPTY_SLOT)}`,
        bar: barOf(entry.empty + entry.ghosts.length, max),
        isViewer: entry.manager.isViewer,
        tone: 'negative' as const,
      }
    }),
    figure: {
      value: total,
      format: 'plain',
      caption:
        total === 1
          ? 'Geist in den Elfen der Liga'
          : 'Geister in den Elfen der Liga',
      animate: true,
    },
    note: worst.none
      ? `${worst.manager.name} hat gar keine Elf aufgestellt — ${pointsLabel(worst.empty * PENALTY_PER_EMPTY_SLOT)} Strafe, wenn das so bleibt.`
      : firstGhost !== undefined
        ? `${worst.manager.name} schickt ${ghostLabel(firstGhost)} aufs Feld${
            worst.empty > 0
              ? ` und lässt ${count(worst.empty, 'Platz', 'Plätze')} frei`
              : ''
          }.`
        : `${worst.manager.name} lässt ${count(worst.empty, 'Platz', 'Plätze')} frei — ${pointsLabel(worst.empty * PENALTY_PER_EMPTY_SLOT)} geschenkt.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Kanonenfutter und Schützenfest                                             */
/* -------------------------------------------------------------------------- */

/**
 * **Kanonenfutter und Schützenfest** — who has sent the most players against
 * the Bundesliga leader this weekend, and who the most against the bottom
 * club.
 *
 * Nothing about it is a forecast, which is the point: a defender away at the
 * leader is cannon fodder whatever the model says, and a striker at home to
 * the bottom club is the one fixture everybody wishes they had more of. Read
 * off `tablePlace` and the fixtures, so it costs nothing.
 *
 * Drops out unless both ends have somebody facing them, or when the table is
 * not known.
 */
export const kanonenfutter: PreviewBuilder = (input) => {
  const placed = [...input.teams.values()].filter(
    (team) => team.tablePlace !== undefined,
  )
  const leader = placed.find((team) => team.tablePlace === 1)
  const bottom = [...placed].sort(
    (left, right) => (right.tablePlace ?? 0) - (left.tablePlace ?? 0),
  )[0]
  if (leader === undefined || bottom === undefined || leader === bottom) {
    return null
  }

  const against = (teamId: string) =>
    activeManagers(input)
      .map((manager) => {
        const players = elevenOf(input, manager.id)
          .filter((player) => opponentTeamOf(player, input) === teamId)
          .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
        return { manager, players }
      })
      .filter((entry) => entry.players.length > 0)
      .sort(
        (left, right) =>
          right.players.length - left.players.length ||
          playersForecast(right.players) - playersForecast(left.players),
      )

  const fodder = against(leader.id)
  const feast = against(bottom.id)
  const cannon = fodder[0]
  const party = feast[0]
  if (cannon === undefined || party === undefined) return null

  const names = (players: PreviewPlayer[]) =>
    players.map((player) => player.name).join(', ')

  return {
    id: 'kanonenfutter',
    shape: 'duo',
    scope: 'league',
    group: 'fun',
    emoji: '💣',
    tone: 'night',
    priority:
      38 + Math.min(16, (cannon.players.length + party.players.length) * 2),
    spotlight: cannon.manager.isViewer || party.manager.isViewer,
    kicker: `Gegen den Ersten und gegen den Letzten`,
    title: 'Kanonenfutter und Schützenfest',
    left: {
      face: managerFace(party.manager, 'Schützenfest'),
      figure: { value: party.players.length, format: 'plain' },
      label: `gegen ${bottom.name}`,
      verdict: 'win',
    },
    right: {
      face: managerFace(cannon.manager, 'Kanonenfutter'),
      figure: { value: cannon.players.length, format: 'plain' },
      label: `gegen ${leader.name}`,
      verdict: 'loss',
    },
    middle: `1. gegen ${String(bottom.tablePlace)}.`,
    lines: [
      { label: `Gegen ${bottom.name}`, value: names(party.players) },
      { label: `Gegen ${leader.name}`, value: names(cannon.players) },
      ...(fodder[1] === undefined
        ? []
        : [
            {
              label: 'Auch gegen den Tabellenführer',
              value: `${fodder[1].manager.name} · ${count(fodder[1].players.length, 'Spieler', 'Spieler')}`,
            },
          ]),
    ],
    note:
      cannon.manager.id === party.manager.id
        ? `${cannon.manager.name} hat beides — Kanonenfutter beim Ersten und Gäste beim Schützenfest.`
        : `${cannon.manager.name} schickt ${count(cannon.players.length, 'Mann', 'Mann')} zum Tabellenführer. ${party.manager.name} darf zum Schützenfest.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Klumpenrisiko                                                              */
/* -------------------------------------------------------------------------- */

/**
 * **Klumpenrisiko** — per manager, the one player carrying the biggest share
 * of the eleven's forecast.
 *
 * The question a manager does not like being asked: if he gets a knock in the
 * warm-up, what is left? The share is of the players' own forecast, without
 * the empty-slot penalty, so a nine-man eleven is not made to look
 * concentrated by a −200 nobody is standing in.
 *
 * Drops out without a forecast, or with fewer than two elevens to compare.
 */
export const klumpenrisiko: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const rows = activeManagers(input)
    .map((manager) => {
      const eleven = elevenOf(input, manager.id)
      const total = playersForecast(eleven)
      const top = topRated(eleven)
      return { manager, total, top }
    })
    .filter(
      (entry): entry is typeof entry & { top: PreviewPlayer } =>
        entry.top !== undefined && entry.total > 0,
    )
    .map((entry) => ({
      ...entry,
      share: Math.max(expectedOrZero(entry.top), 0) / entry.total,
    }))
    .sort((left, right) => right.share - left.share)

  const heaviest = rows[0]
  const lightest = rows.at(-1)
  if (heaviest === undefined || lightest === undefined || rows.length < 2) {
    return null
  }

  return {
    id: 'klumpenrisiko',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🎳',
    tone: 'night',
    priority: 36 + Math.min(16, Math.round((heaviest.share - 0.12) * 100)),
    spotlight: heaviest.manager.isViewer,
    kicker: 'Wer an einem Spieler hängt',
    title: 'Klumpenrisiko',
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        `${entry.top.name} · ${pointsLabel(expectedOrZero(entry.top))}`,
      ),
      value: percentLabel(entry.share),
      secondary: `der ${pointsLabel(entry.total)} seiner Elf`,
      bar: barOf(entry.share, heaviest.share),
      isViewer: entry.manager.isViewer,
    })),
    figure: {
      value: Math.round(heaviest.share * 100),
      format: 'plain',
      caption: `Prozent von ${heaviest.manager.name}s Prognose hängen an ${heaviest.top.name}`,
      animate: true,
    },
    note: `Knickt ${heaviest.top.name} beim Aufwärmen um, ist ${heaviest.manager.name}s Wochenende gelaufen. Am breitesten aufgestellt: ${lightest.manager.name}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Teuerste Bank                                                              */
/* -------------------------------------------------------------------------- */

/**
 * **Teuerste Bank** — the forecast and the market value each manager is
 * leaving on the bench.
 *
 * The forecast twin of the report's *Bankdrücker*: that one counts points
 * that were scored on the bench, this one the points the model expects to
 * watch from it. Ranked by the forecast, because those are the points that
 * could have counted; the money is the second line, because that is what the
 * group chat will quote.
 *
 * Drops out with fewer than two benches, or when nobody's bench is expected
 * to score.
 */
export const teuersteBank: PreviewBuilder = (input) => {
  const forecast = hasForecast(input)
  const rows = activeManagers(input)
    .map((manager) => {
      const bench = benchOf(input, manager.id)
      return {
        manager,
        bench,
        value: marketValueOf(bench),
        expected: playersForecast(bench.filter((player) => !isOut(player))),
        best: topRated(bench.filter((player) => !isOut(player))),
      }
    })
    .filter((entry) => entry.bench.length > 0)
    .sort((left, right) =>
      forecast
        ? right.expected - left.expected || right.value - left.value
        : right.value - left.value,
    )

  const top = rows[0]
  if (top === undefined || rows.length < 2) return null
  if (forecast ? top.expected <= 0 : top.value <= 0) return null

  const richest = [...rows].sort((left, right) => right.value - left.value)[0]
  const max = forecast ? top.expected : top.value

  return {
    id: 'teuerste-bank',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🛋️',
    tone: 'lager',
    priority: 36 + Math.min(16, Math.round((forecast ? top.expected : 0) / 25)),
    spotlight: top.manager.isViewer,
    kicker: 'Was draußen sitzt',
    title: 'Die teuerste Bank',
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        entry.best === undefined
          ? undefined
          : forecast
            ? `${entry.best.name} · ${pointsLabel(expectedOrZero(entry.best))}`
            : entry.best.name,
      ),
      value: forecast ? pointsLabel(entry.expected) : moneyLabel(entry.value),
      secondary: forecast
        ? `${moneyLabel(entry.value)} auf der Bank`
        : count(entry.bench.length, 'Spieler', 'Spieler'),
      bar: barOf(forecast ? entry.expected : entry.value, max),
      isViewer: entry.manager.isViewer,
    })),
    ...(forecast
      ? {
          figure: {
            value: Math.round(top.expected),
            format: 'points' as const,
            caption: `sieht ${top.manager.name} von der Bank aus`,
            animate: true,
          },
        }
      : {}),
    note:
      emptySlotsOf(top.manager) > 0
        ? `${top.manager.name} lässt ${pointsLabel(top.expected)} draußen — und ${count(emptySlotsOf(top.manager), 'Platz', 'Plätze')} frei.`
        : richest !== undefined && richest.manager.id !== top.manager.id
          ? `Am meisten Geld parkt ${richest.manager.name}: ${moneyLabel(richest.value)}.`
          : `${top.manager.name} parkt ${moneyLabel(top.value)} auf der Bank.`,
  }
}

/** The forecast's pub pages, in catalogue order. */
export const FUN_PREVIEW_BUILDERS: readonly PreviewBuilder[] = [
  serienAufDemSpiel,
  geisterelf,
  kanonenfutter,
  klumpenrisiko,
  teuersteBank,
  kaderumbau,
  neuInDerElf,
]
