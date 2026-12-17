import { activityHonours } from '@/lib/dritteHalbzeit/activityPages'
import { duelsOf } from '@/lib/dritteHalbzeit/duelPages'
import {
  activeManagers,
  allFielded,
  benchPointsOf,
  cardWeightOf,
  countCategory,
  emptySlotsOf,
  fieldedOf,
  firstHalfPoints,
  goalsOf,
  hasBreakdowns,
  isNullnummer,
  lateePoints,
  managerFace,
  marketValueOf,
  matchdayWinners,
  moneyLabel,
  perMillionLabel,
  pointsLabel,
  pointsPerMillion,
} from '@/lib/dritteHalbzeit/helpers'
import { lineSplits, perHead } from '@/lib/dritteHalbzeit/insightPages'
import {
  nonsenseLasts,
  nonsenseLeaders,
} from '@/lib/dritteHalbzeit/nonsensePages'
import { streakHonours } from '@/lib/dritteHalbzeit/streakPages'
import type {
  FinaleTitle,
  PageBuilder,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'
import { moneyShort, points as fmtPoints } from '@/lib/format'

/**
 * **The closing page: one honour each — and only for those who earned one.**
 *
 * ## Where the honours come from
 *
 * From *every statistic the report holds*: {@link honoursOf} walks all of
 * them and names whoever is **alone at the top — or alone at the bottom** — of
 * each. The best score and the worst, the fullest bench, the most cards, the
 * strongest defence and the laziest attack, the half-time lead, the best and
 * the worst transfer business of the week, sixteen nonsense tables from both
 * ends. Sixty-odd honours for a league of ten or so, most of them ridiculous.
 *
 * A manager gets **exactly one** of them, and it is chosen, not merely found:
 * {@link appealOf} scores every honour they hold by how good the title is and
 * by how clearly they won it, and the best one is read out. The rest are not
 * shown at all — a list of five titles under one name is a table, and the
 * tables are on the other pages.
 *
 * ## Why not simply *Duellsieger*
 *
 * It used to be the first honour handed out in a duel league, to everybody who
 * won their pairing — which is half the field, every week, with the same word.
 * Andreas: *"too often just the Duellsieger label"*. Winning a duel is still
 * on the list, but **last**: it is what a winner is called when nothing more
 * particular can be said about their weekend, and nearly always something can.
 * The highest score of the round is *Spieltagssieger* in both kinds of league —
 * it decides nothing in a duel league and is still the thing people ask about.
 *
 * ## The rules that did not change
 *
 *  - **A tie is not a title.** Two managers level at the top of a ranking have
 *    each done exactly as much as somebody else.
 *  - **No consolation prize.** A manager who is alone at neither end of
 *    anything is left off the page; the footnote counts them. A certificate
 *    for turning up makes the others worth less.
 *  - **Only fielded players count**, as everywhere in this report.
 */

/** One honour, for one manager. */
export interface Honour {
  managerId: string
  title: string
  detail: string
  /**
   * **How clearly it was won**, `0…1`: the lead over the runner-up as a share
   * of the bigger figure. Absent where the honour is not the end of a ranking
   * — a duel result, a streak — and read as {@link PLAIN_MARGIN} there.
   */
  margin?: number
}

/** A ranking needs at least this many managers before its *last* place is a fact. */
const MIN_FOR_LAST = 3

type Scored = { manager: ReportManager; value: number; margin?: number }

/** The manager alone at the top of a figure, or nobody. */
function soleLeader(
  managers: readonly ReportManager[],
  value: (manager: ReportManager) => number | undefined,
): Scored | undefined {
  return soleEnd(managers, value, 'top')
}

/** The manager alone at the bottom of a figure, or nobody. */
function soleLast(
  managers: readonly ReportManager[],
  value: (manager: ReportManager) => number | undefined,
): Scored | undefined {
  return soleEnd(managers, value, 'bottom')
}

function soleEnd(
  managers: readonly ReportManager[],
  value: (manager: ReportManager) => number | undefined,
  end: 'top' | 'bottom',
): Scored | undefined {
  const scored = managers
    .map((manager) => ({ manager, value: value(manager) }))
    .filter((entry): entry is Scored => entry.value !== undefined)
    .sort((left, right) =>
      end === 'top' ? right.value - left.value : left.value - right.value,
    )
  const first = scored[0]
  if (first === undefined) return undefined
  if (end === 'bottom' && scored.length < MIN_FOR_LAST) return undefined
  const second = scored[1]
  if (second === undefined) return { ...first, margin: 1 }
  if (second.value === first.value) return undefined
  const scale = Math.max(Math.abs(first.value), Math.abs(second.value))
  return {
    ...first,
    margin: Math.min(1, Math.abs(first.value - second.value) / scale),
  }
}

/**
 * **Every honour the matchday produced, most valuable first.**
 *
 * Exported for the tests, and because the order *is* the feature: it is the
 * whole answer to "why did she get that one and not the other".
 */
export function honoursOf(input: ReportInput): Honour[] {
  const played = activeManagers(input)
  const honours: Honour[] = []
  const give = (
    winner: ReportManager | Scored | undefined,
    title: string,
    detail: string,
  ) => {
    if (winner === undefined) return
    const scored = 'manager' in winner ? winner : undefined
    const manager = scored?.manager ?? (winner as ReportManager)
    honours.push({
      managerId: manager.id,
      title,
      detail,
      ...(scored?.margin === undefined ? {} : { margin: scored.margin }),
    })
  }
  const elevenOf = (manager: ReportManager) => fieldedOf(input, manager.id)

  /* -- the score itself ---------------------------------------------------- */

  const best = soleLeader(played, (manager) => manager.points)
  give(best, 'Spieltagssieger', pointsLabel(best?.value ?? 0))

  if (played.length > 1) {
    const last = [...played].sort((a, b) => a.points - b.points)[0]
    give(last, 'Rote Laterne', `Letzter · ${pointsLabel(last?.points ?? 0)}`)
  }

  /* -- the duels, each one a statistic of its own -------------------------- */

  if (input.isDuelMode) {
    const decided = duelsOf(input).filter((duel) => duel.result === 'won')
    if (decided.length > 1) {
      const byMargin = [...decided].sort((a, b) => b.margin - a.margin)
      const rout = byMargin[0]
      const squeak = byMargin.at(-1)
      if (rout !== undefined && rout.margin > (byMargin[1]?.margin ?? 0)) {
        give(
          rout.a,
          'Abrissbirne',
          `${fmtPoints(rout.margin)} Pkt Vorsprung gegen ${rout.b.name}`,
        )
        give(
          rout.b,
          'Watschenmann',
          `${fmtPoints(rout.margin)} Pkt Rückstand gegen ${rout.a.name}`,
        )
      }
      if (
        squeak !== undefined &&
        squeak !== rout &&
        squeak.margin < (byMargin.at(-2)?.margin ?? Infinity)
      ) {
        give(
          squeak.a,
          'Zittersieger',
          `nur ${fmtPoints(squeak.margin)} Pkt vor ${squeak.b.name}`,
        )
      }

      // The loser who would have beaten most of the field, and the winner
      // most of the field would have beaten.
      const unlucky = soleLeader(
        decided.map((duel) => duel.b),
        (manager) => manager.points,
      )
      const lowestWinner = soleLast(
        decided.map((duel) => duel.a),
        (manager) => manager.points,
      )
      if (unlucky !== undefined) {
        const beaten = decided.filter(
          (duel) => duel.a.points < unlucky.value,
        ).length
        if (beaten > 0) {
          give(
            unlucky,
            'Pechvogel',
            `verlor mit ${pointsLabel(unlucky.value)} — genug für ${String(beaten)} andere ${beaten === 1 ? 'Sieger' : 'Sieger'}`,
          )
        }
      }
      if (lowestWinner !== undefined) {
        give(
          lowestWinner,
          'Dusel-Sieger',
          `gewann mit nur ${pointsLabel(lowestWinner.value)}`,
        )
      }
    }
  }

  /* -- streaks: the one honour nobody could have bought this week ---------- */

  for (const honour of streakHonours(input)) honours.push(honour)

  /* -- the players --------------------------------------------------------- */

  const fielded = allFielded(input)
  const managerById = new Map(played.map((manager) => [manager.id, manager]))
  const byPlayerPoints = [...fielded].sort((a, b) => b.points - a.points)
  const star = byPlayerPoints[0]
  if (star !== undefined && star.points > (byPlayerPoints[1]?.points ?? 0)) {
    give(
      managerById.get(star.managerId),
      'Glücksgriff',
      `${star.name} · ${pointsLabel(star.points)}`,
    )
  }
  const dud = byPlayerPoints.at(-1)
  if (
    dud !== undefined &&
    dud.points < 0 &&
    dud.points < (byPlayerPoints.at(-2)?.points ?? 0)
  ) {
    give(
      managerById.get(dud.managerId),
      'Rohrkrepierer-Halter',
      `${dud.name} · ${pointsLabel(dud.points)}`,
    )
  }

  const carried = soleLeader(played, (manager) => {
    const own = elevenOf(manager)
    const total = own.reduce((sum, player) => sum + player.points, 0)
    const top = Math.max(...own.map((player) => player.points), 0)
    return total <= 0 ? undefined : top / total
  })
  if (carried !== undefined && carried.value >= 0.3) {
    const man = [...elevenOf(carried.manager)].sort(
      (a, b) => b.points - a.points,
    )[0]
    give(
      carried,
      'Ein-Mann-Show',
      `${man?.name ?? 'Einer'} holte ${String(Math.round(carried.value * 100))} % der Punkte`,
    )
  }

  const hundreds = soleLeader(
    played,
    (manager) =>
      elevenOf(manager).filter((player) => player.points >= 100).length,
  )
  if (hundreds !== undefined && hundreds.value >= 2) {
    give(
      hundreds,
      'Hunderter-Sammler',
      `${String(hundreds.value)} Spieler mit 100 Punkten oder mehr`,
    )
  }

  const zeros = soleLeader(
    played,
    (manager) => elevenOf(manager).filter(isNullnummer).length,
  )
  if (zeros !== undefined && zeros.value >= 2) {
    give(
      zeros,
      'Nullnummern-Sammler',
      `${String(zeros.value)} Spieler auf dem Platz, null Punkte`,
    )
  }

  /* -- the bench and the gaps ---------------------------------------------- */

  const bench = soleLeader(played, (manager) =>
    benchPointsOf(input, manager.id),
  )
  if (bench !== undefined && bench.value > 0) {
    give(bench, 'Bankdrücker', `${pointsLabel(bench.value)} draußen gelassen`)
  }

  const gaps = soleLeader(played, (manager) => emptySlotsOf(manager))
  if (gaps !== undefined && gaps.value > 0) {
    give(
      gaps,
      'Lückenbüßer',
      `${String(gaps.value)} ${gaps.value === 1 ? 'leerer Platz' : 'leere Plätze'}`,
    )
  }

  /* -- what the breakdowns say --------------------------------------------- */

  if (hasBreakdowns(fielded)) {
    /* **Every card, not only the yellow ones** — a red is worth three
       bookings in the count, which is roughly what it costs. */
    const cards = soleLeader(played, (manager) =>
      cardWeightOf(elevenOf(manager)),
    )
    if (cards !== undefined && cards.value > 0) {
      give(cards, 'Kartenkönig', cardDetail(elevenOf(cards.manager)))
    }

    const scorer = soleLeader(played, (manager) => goalsOf(elevenOf(manager)))
    if (scorer !== undefined && scorer.value > 0) {
      give(
        scorer,
        'Torjäger',
        `${String(scorer.value)} ${scorer.value === 1 ? 'Tor' : 'Tore'} in der Elf`,
      )
    }

    const provider = soleLeader(played, (manager) =>
      countCategory(elevenOf(manager), 'assist'),
    )
    if (provider !== undefined && provider.value > 0) {
      give(
        provider,
        'Vorlagengeber',
        `${String(provider.value)} ${provider.value === 1 ? 'Vorlage' : 'Vorlagen'} in der Elf`,
      )
    }

    const atBreak = soleLeader(played, (manager) =>
      firstHalfPoints(input, manager.id),
    )
    if (atBreak !== undefined && atBreak.manager.id !== best?.manager.id) {
      give(
        atBreak,
        'Halbzeitmeister',
        `${pointsLabel(atBreak.value)} zur Pause — danach kam weniger`,
      )
    }

    const secondHalf = soleLeader(
      played,
      (manager) => manager.points - firstHalfPoints(input, manager.id),
    )
    if (secondHalf !== undefined && secondHalf.value > 0) {
      give(
        secondHalf,
        'Spätzünder',
        `${pointsLabel(secondHalf.value)} nach der Pause`,
      )
    }

    const late = soleLeader(played, (manager) =>
      lateePoints(elevenOf(manager), 85),
    )
    if (late !== undefined && late.value > 0) {
      give(
        late,
        'Nachspielzeit-Held',
        `${pointsLabel(late.value)} nach der 85. Minute`,
      )
    }

    const minus = soleLast(played, (manager) =>
      elevenOf(manager)
        .flatMap((player) => player.events)
        .filter((event) => event.points < 0)
        .reduce((sum, event) => sum + event.points, 0),
    )
    if (minus !== undefined && minus.value < 0) {
      give(
        minus,
        'Minuspunkte-König',
        `${fmtPoints(minus.value)} Pkt verschenkt`,
      )
    }

    const sieve = soleLeader(played, (manager) =>
      countCategory(
        elevenOf(manager).filter((player) => player.position === 'gk'),
        'goalConceded',
      ),
    )
    if (sieve !== undefined && sieve.value >= 3) {
      give(
        sieve,
        'Schießbude',
        `Sein Torwart kassierte ${String(sieve.value)} Stück`,
      )
    }
  }

  /* -- the lines of the pitch ---------------------------------------------- */

  const splits = lineSplits(input)
  if (splits !== undefined) {
    const withLine = (line: 'def' | 'mid' | 'fwd') =>
      splits.filter((entry) => entry.lines[line].count > 0)
    const lineValue =
      (line: 'def' | 'mid' | 'fwd') => (manager: ReportManager) => {
        const entry = splits.find((split) => split.manager.id === manager.id)
        return entry === undefined || entry.lines[line].count === 0
          ? undefined
          : perHead(entry.lines[line])
      }
    const totalOf = (manager: ReportManager, line: 'def' | 'mid' | 'fwd') =>
      splits.find((split) => split.manager.id === manager.id)?.lines[line]
        .points ?? 0

    const wall = soleLeader(
      withLine('def').map((entry) => entry.manager),
      lineValue('def'),
    )
    if (wall !== undefined) {
      give(
        wall,
        'Abwehrbollwerk',
        `${pointsLabel(totalOf(wall.manager, 'def'))} aus der Abwehr`,
      )
    }
    const calm = soleLast(
      withLine('fwd').map((entry) => entry.manager),
      lineValue('fwd'),
    )
    if (calm !== undefined) {
      give(
        calm,
        'Sturmflaute',
        `${pointsLabel(totalOf(calm.manager, 'fwd'))} aus dem Sturm`,
      )
    }
    const engine = soleLeader(
      withLine('mid').map((entry) => entry.manager),
      lineValue('mid'),
    )
    if (engine !== undefined) {
      give(
        engine,
        'Mittelfeldmotor',
        `${pointsLabel(totalOf(engine.manager, 'mid'))} aus dem Mittelfeld`,
      )
    }
    const storm = soleLeader(
      withLine('fwd').map((entry) => entry.manager),
      lineValue('fwd'),
    )
    if (storm !== undefined) {
      give(
        storm,
        'Sturmtank',
        `${pointsLabel(totalOf(storm.manager, 'fwd'))} aus dem Sturm`,
      )
    }
    const door = soleLast(
      withLine('def').map((entry) => entry.manager),
      lineValue('def'),
    )
    if (door !== undefined) {
      give(
        door,
        'Tag der offenen Tür',
        `${pointsLabel(totalOf(door.manager, 'def'))} aus der Abwehr`,
      )
    }
  }

  /* -- money --------------------------------------------------------------- */

  const fieldedValue = (manager: ReportManager) =>
    marketValueOf(elevenOf(manager))

  const thrifty = soleLeader(played, (manager) =>
    pointsPerMillion(manager.points, fieldedValue(manager)),
  )
  if (thrifty !== undefined) {
    give(thrifty, 'Sparfuchs', perMillionLabel(thrifty.value))
  }
  const wasteful = soleLast(played, (manager) =>
    pointsPerMillion(manager.points, fieldedValue(manager)),
  )
  if (wasteful !== undefined) {
    give(wasteful, 'Geldverbrenner', `nur ${perMillionLabel(wasteful.value)}`)
  }
  const lavish = soleLeader(played, fieldedValue)
  if (lavish !== undefined) {
    give(lavish, 'Luxuself', moneyLabel(lavish.value))
  }
  const cheap = soleLast(played, fieldedValue)
  if (cheap !== undefined) {
    give(cheap, 'Billigheimer', `Elf für ${moneyLabel(cheap.value)}`)
  }

  const valueMove = (manager: ReportManager) =>
    manager.previous === undefined ||
    manager.previous.teamValue <= 0 ||
    manager.teamValue <= 0
      ? undefined
      : manager.teamValue - manager.previous.teamValue
  const rocket = soleLeader(played, valueMove)
  if (rocket !== undefined && rocket.value > 0) {
    give(
      rocket,
      'Kursrakete',
      `Kaderwert +${moneyShort(rocket.value)} seit dem letzten Spieltag`,
    )
  }
  const crash = soleLast(played, valueMove)
  if (crash !== undefined && crash.value < 0) {
    give(
      crash,
      'Kurssturz',
      `Kaderwert −${moneyShort(Math.abs(crash.value))} seit dem letzten Spieltag`,
    )
  }

  /* -- the window ---------------------------------------------------------- */

  if (input.sales !== undefined && input.sales.length > 0) {
    const profitOf = (manager: ReportManager) => {
      const own = (input.sales ?? []).filter(
        (sale) => sale.managerId === manager.id,
      )
      return own.length === 0
        ? undefined
        : own.reduce((sum, sale) => sum + sale.profit, 0)
    }
    const guru = soleLeader(played, profitOf)
    if (guru !== undefined && guru.value > 0) {
      give(
        guru,
        'Börsenguru',
        `+${moneyShort(guru.value)} Transfergewinn seit dem letzten Spieltag`,
      )
    }
    const gambler = [...played]
      .map((manager) => ({ manager, value: profitOf(manager) }))
      .filter((entry): entry is Scored => entry.value !== undefined)
      .sort((a, b) => a.value - b.value)[0]
    if (
      gambler !== undefined &&
      gambler.value < 0 &&
      gambler.manager.id !== guru?.manager.id
    ) {
      give(
        gambler,
        'Verzocker',
        `−${moneyShort(Math.abs(gambler.value))} Transferverlust seit dem letzten Spieltag`,
      )
    }
  }
  for (const honour of activityHonours(input)) honours.push(honour)

  /* -- the ridiculous half, from both ends --------------------------------- */

  for (const honour of nonsenseLeaders(input)) honours.push(honour)
  for (const honour of nonsenseLasts(input)) honours.push(honour)

  /* -- and, when nothing more particular can be said ----------------------- */

  if (input.isDuelMode) {
    const byId = new Map(input.managers.map((manager) => [manager.id, manager]))
    const winners = matchdayWinners(input)
      .map((manager) => ({
        manager,
        opponent: byId.get(manager.duel?.opponentId ?? ''),
      }))
      .sort(
        (left, right) =>
          right.manager.points -
          (right.opponent?.points ?? 0) -
          (left.manager.points - (left.opponent?.points ?? 0)),
      )
    for (const { manager, opponent } of winners) {
      give(
        manager,
        'Duellsieger',
        `${fmtPoints(manager.points - (opponent?.points ?? 0))} Pkt Vorsprung${
          opponent === undefined ? '' : ` gegen ${opponent.name}`
        }`,
      )
    }
  }

  return honours
}

function cardDetail(players: readonly ReportPlayer[]): string {
  const yellow = countCategory(players, 'yellow')
  const second = countCategory(players, 'secondYellow')
  const red = countCategory(players, 'red')
  return [
    ...(yellow > 0 ? [`${String(yellow)}× Gelb`] : []),
    ...(second > 0 ? [`${String(second)}× Gelb-Rot`] : []),
    ...(red > 0 ? [`${String(red)}× Rot`] : []),
  ].join(' · ')
}

/**
 * **How good a title is, before anybody has won it** — the editorial half of
 * {@link appealOf}.
 *
 * Three things raise a title: it is about the *result* (those two are pinned
 * at the top and nothing can outbid them), it is **rare** (a streak, a rout,
 * an empty slot — most weekends nobody earns it), or it is a **joke at
 * somebody's expense** that the table will repeat on Monday. What lowers one
 * is being a plain fact with a number on it: *Luxuself* says a manager is
 * rich, which everybody already knew.
 *
 * A title missing from here is one of the nonsense tables, which share
 * {@link NONSENSE_APPEAL}: individually silly, collectively the fallback.
 */
const APPEAL: Record<string, number> = {
  Spieltagssieger: 1000,
  'Rote Laterne': 900,

  // Rare, and nobody could have bought them this week.
  Serientäter: 86,
  Dauerleidender: 85,
  Pechvogel: 84,
  'Dusel-Sieger': 82,
  Abrissbirne: 80,
  Watschenmann: 79,
  Zittersieger: 74,
  Lückenbüßer: 78,

  // Jokes at somebody's expense.
  Verzocker: 76,
  Schießbude: 74,
  Bankdrücker: 72,
  Kartenkönig: 72,
  Börsenguru: 72,
  'Ein-Mann-Show': 70,
  'Rohrkrepierer-Halter': 68,
  'Nullnummern-Sammler': 68,
  Geldverbrenner: 68,
  Sturmflaute: 68,
  'Tag der offenen Tür': 66,
  'Minuspunkte-König': 66,
  Halbzeitmeister: 66,

  // Real achievements, said plainly.
  Glücksgriff: 66,
  Torjäger: 66,
  'Nachspielzeit-Held': 64,
  'Hunderter-Sammler': 64,
  Abwehrbollwerk: 62,
  Sparfuchs: 62,
  Kurssturz: 60,
  Sturmtank: 58,
  Vorlagengeber: 58,
  Kursrakete: 58,
  Spätzünder: 56,
  Mittelfeldmotor: 56,
  Billigheimer: 56,
  Luxuself: 52,

  // The window's head counts.
  Shoppingkönig: 54,
  Ausmister: 52,
  Umbauleiter: 52,

  // What a winner is called when nothing else can be said.
  Duellsieger: 10,
}

/** Every nonsense table, top or bottom. */
const NONSENSE_APPEAL = 50

/** How much a runaway win is worth on top of the title's own appeal. */
const MARGIN_WORTH = 30

/** The margin assumed where an honour is not the end of a ranking. */
const PLAIN_MARGIN = 0.4

/**
 * **Which of a manager's honours is the one to read out.**
 *
 * Two parts, added: what the title is worth ({@link APPEAL}) and **how
 * emphatically this manager won it** — the lead over the runner-up, as a
 * share. So the choice is made per manager and per weekend: *Sparfuchs* by a
 * tenth of a point loses to *Holzfäller* with twice anybody else's fouls,
 * because the second one is the thing that actually happened to them, and a
 * narrow *Kartenkönig* still beats a narrow *Luxuself*, because it is the
 * better title.
 *
 * The margin can move a title by {@link MARGIN_WORTH}, which is about the
 * spread between a plain fact and a good joke — enough to reorder neighbours,
 * never enough to lift a nonsense table over a streak.
 */
export function appealOf(honour: Honour): number {
  return (
    (APPEAL[honour.title] ?? NONSENSE_APPEAL) +
    (honour.margin ?? PLAIN_MARGIN) * MARGIN_WORTH
  )
}

export const siegerehrung: PageBuilder = (input) => {
  const played = activeManagers(input)
  if (played.length === 0) return null

  const byId = new Map(input.managers.map((manager) => [manager.id, manager]))

  /* **One title each, and it is the best one they have** — not the first on
     the list, and not a list. A manager who led five things is told the one
     worth telling; see {@link appealOf}. Level scores keep the list's order,
     which runs from the serious to the silly. */
  const chosen = new Map<string, { honour: Honour; appeal: number }>()
  for (const honour of honoursOf(input)) {
    if (!byId.has(honour.managerId)) continue
    const appeal = appealOf(honour)
    const held = chosen.get(honour.managerId)
    if (held === undefined || appeal > held.appeal) {
      chosen.set(honour.managerId, { honour, appeal })
    }
  }

  if (chosen.size === 0) return null

  /* Read out best first, so the podium's three medals land on the three
     strongest titles — and the *Rote Laterne* last, where a ceremony puts it
     and where no medal can reach it. */
  const ordered = [...chosen.values()].sort((left, right) => {
    const lantern = (entry: { honour: Honour }) =>
      entry.honour.title === 'Rote Laterne' ? 1 : 0
    return lantern(left) - lantern(right) || right.appeal - left.appeal
  })

  const titles: FinaleTitle[] = ordered.map(({ honour }) => ({
    managerId: honour.managerId,
    face: managerFace(byId.get(honour.managerId) as ReportManager),
    title: honour.title,
    detail: honour.detail,
  }))

  const empty = played.length - titles.length

  return {
    id: 'siegerehrung',
    shape: 'finale',
    scope: 'league',
    group: 'finale',
    emoji: '🏆',
    tone: 'lager',
    priority: 100,
    kicker: `${String(input.day)}. Spieltag`,
    title: 'Siegerehrung',
    titles,
    note:
      empty > 0
        ? `${String(empty)} ${empty === 1 ? 'Manager geht' : 'Manager gehen'} leer aus. Bis zum nächsten Spieltag.`
        : 'Bis zum nächsten Spieltag.',
  }
}
