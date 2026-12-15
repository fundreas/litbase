import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import {
  activeManagers,
  allFielded,
  barOf,
  countCategory,
  fieldedOf,
  hasBreakdowns,
  managerFace,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  PageTone,
  RankRow,
  ReportInput,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'

/**
 * **The Unsinns-Tabellen** — a family of deliberately silly league tables.
 *
 * One question each, asked of the whole league and answered as a ranking: whose
 * eleven lost the most balls, whose spent the most time being substituted,
 * whose hit the woodwork most often. None of them means anything. That is the
 * point — Andreas' complaint about the report was that it was *too serious*,
 * and a weekend produces far more countable nonsense than it does insight.
 *
 * ## One builder, a list of definitions
 *
 * Adding a statistic is **one entry in {@link NONSENSE_STATS}**: a label, a
 * title in the report's voice, an emoji, what to count and whether high or low
 * is the joke. There is no second place to touch — the builder, the drop rule,
 * the bars, the viewer's row and the catalogue all come off the list.
 *
 * ## The two rules that still apply
 *
 *  - **Only fielded players count towards a manager.** A benched man's lost
 *    balls did not happen to his manager, here as everywhere else.
 *  - **Kickbase points are not involved.** These are counts of things, so they
 *    are the same question in a classic and a duel league and the duel-points
 *    rule in [`standings.ts`](../story/standings.ts) does not apply to them.
 *
 * ## Why they are in the `fun` group
 *
 * They would otherwise never be read. A nonsense table cannot honestly claim a
 * priority above *Abstand zur Spitze*, so under a straight priority sort it
 * lost every week. The `fun` group has a floor of three slots; see
 * [`RESERVED_GROUPS`](../story/order.ts).
 */

/** One silly ranking, described. */
export interface NonsenseStat {
  id: string
  emoji: string
  /** The page's title, in the report's voice. */
  title: string
  kicker: string
  tone: PageTone
  /** How the count is spelled on a row: `4 Ballverluste`. */
  unit: { one: string; many: string }
  /** What one manager's eleven was credited with. */
  count: (players: readonly ReportPlayer[]) => number
  /**
   * **Low wins.** For the handful where the joke is the other way round —
   * fewest minutes on the pitch, say — the table is drawn smallest-first.
   */
  ascending?: boolean
  /** The whole league has to produce at least this many, or there is no page. */
  minimum?: number
  /** It is counted off the breakdowns, so it needs them to have arrived. */
  needsBreakdowns?: boolean
  /** The line at the foot, given the winner's name and count. */
  note?: (name: string, count: number) => string
  /**
   * **What the manager with the fewest is called**, where the bottom of the
   * table is as much a fact as the top: the eleven that never fouled, the one
   * that never lost the ball. Only the [Siegerehrung](./siegerehrung.ts) reads
   * it; a stat without one has no honour for its last place.
   */
  last?: { title: string; detail: (count: number) => string }
}

/** Counting one event category over a set of players. */
function category(name: EventCategory) {
  return (players: readonly ReportPlayer[]) => countCategory(players, name)
}

/**
 * **The catalogue.** Every one of them is countable off what the report
 * already fetches: the categories come out of the breakdowns
 * ([`events.ts`](./events.ts)) and the rest off the structural entries that
 * say who started, who came on and who went off.
 */
export const NONSENSE_STATS: readonly NonsenseStat[] = [
  {
    id: 'ballverlierer',
    emoji: '🫳',
    title: 'Die Ballabgabe-Meister',
    kicker: 'Ballverluste der Startelf',
    tone: 'rust',
    unit: { one: 'Ballverlust', many: 'Ballverluste' },
    count: category('possessionLost'),
    needsBreakdowns: true,
    minimum: 4,
    last: {
      title: 'Klebefuß',
      detail: (count) => `nur ${String(count)} Ballverluste in der ganzen Elf`,
    },
    note: (name, count) =>
      `${name}s Elf gab den Ball ${String(count)}× her — freiwillig.`,
  },
  {
    id: 'holzfaeller',
    emoji: '🪓',
    title: 'Die Holzfäller-Liga',
    kicker: 'Fouls der Startelf',
    tone: 'rust',
    unit: { one: 'Foul', many: 'Fouls' },
    count: category('foul'),
    needsBreakdowns: true,
    minimum: 3,
    last: {
      title: 'Chorknabe',
      detail: (count) =>
        count === 0
          ? 'kein einziges Foul in der ganzen Elf'
          : `nur ${String(count)} ${count === 1 ? 'Foul' : 'Fouls'} in der ganzen Elf`,
    },
    note: (name, count) =>
      `${String(count)} Fouls aus einer Elf. Respekt, ${name}.`,
  },
  {
    id: 'abseitsfalle',
    emoji: '🚩',
    title: 'Die Abseitsfalle',
    kicker: 'Wer am häufigsten zu früh los war',
    tone: 'rust',
    unit: { one: 'Abseits', many: 'Abseits' },
    count: category('offside'),
    needsBreakdowns: true,
    minimum: 2,
    note: (name) => `${name} spielt mit elf Stürmern und einer Stoppuhr.`,
  },
  {
    id: 'aluminium',
    emoji: '🪵',
    title: 'Die Aluminium-Wertung',
    kicker: 'Pfosten und Latte',
    tone: 'rust',
    unit: { one: 'Aluminiumtreffer', many: 'Aluminiumtreffer' },
    count: category('post'),
    needsBreakdowns: true,
    minimum: 1,
    note: (name) => `${name} hätte Punkte haben können. Hatte aber Aluminium.`,
  },
  {
    id: 'chancentod-liga',
    emoji: '🙈',
    title: 'Die Chancentod-Liga',
    kicker: 'Große Chancen, vergeben',
    tone: 'rust',
    unit: { one: 'vergebene Großchance', many: 'vergebene Großchancen' },
    count: category('bigChanceMissed'),
    needsBreakdowns: true,
    minimum: 2,
    note: (name, count) =>
      `${String(count)}× stand es vor dem Tor — und ${name} schaute zu.`,
  },
  {
    id: 'paradenkoenig',
    emoji: '🧤',
    title: 'Die Paradenwertung',
    kicker: 'Was die Torhüter der Liga gehalten haben',
    tone: 'night',
    unit: { one: 'Parade', many: 'Paraden' },
    count: (players) =>
      countCategory(players, 'save') + countCategory(players, 'penaltySaved'),
    needsBreakdowns: true,
    minimum: 3,
    note: (name, count) =>
      `${name}s Torwart hielt ${String(count)}× — und bekam dafür ungefähr nichts.`,
  },
  {
    id: 'zweikaempfer',
    emoji: '🤼',
    title: 'Die Zweikampf-Tabelle',
    kicker: 'Gewonnene Zweikämpfe der Startelf',
    tone: 'night',
    unit: { one: 'Zweikampf', many: 'Zweikämpfe' },
    count: category('tackleWon'),
    needsBreakdowns: true,
    minimum: 5,
    last: {
      title: 'Zweikampf-Allergiker',
      detail: (count) => `nur ${String(count)} gewonnene Zweikämpfe`,
    },
    note: (name) => `${name} gewinnt alles außer dem Spieltag.`,
  },
  {
    id: 'gefoult-worden',
    emoji: '🤕',
    title: 'Die Prügelknaben',
    kicker: 'Wie oft die Startelf umgetreten wurde',
    tone: 'rust',
    unit: { one: 'Foul kassiert', many: 'Fouls kassiert' },
    count: category('fouled'),
    needsBreakdowns: true,
    minimum: 3,
    last: {
      title: 'Der Unberührbare',
      detail: (count) => `nur ${String(count)}× gefoult worden`,
    },
    note: (name) => `${name} stellt die meistgefoulte Elf der Liga.`,
  },
  {
    id: 'eckenwertung',
    emoji: '🚩',
    title: 'Die Eckenwertung',
    kicker: 'Herausgeholte Ecken',
    tone: 'night',
    unit: { one: 'Ecke', many: 'Ecken' },
    count: category('cornerWon'),
    needsBreakdowns: true,
    minimum: 3,
    note: (name) => `Niemand holt so viele Ecken heraus wie ${name}.`,
  },
  {
    id: 'patzer',
    emoji: '🫣',
    title: 'Die Patzer-Tabelle',
    kicker: 'Fehler vor dem Gegentor',
    tone: 'rust',
    unit: { one: 'Patzer', many: 'Patzer' },
    count: category('mistakeBeforeGoal'),
    needsBreakdowns: true,
    minimum: 1,
    note: (name) => `${name} hat einen Spieler, der lieber nichts sagt.`,
  },
  {
    id: 'handspiel',
    emoji: '🤲',
    title: 'Die Handspiel-Wertung',
    kicker: 'Was die Startelf mit der Hand geregelt hat',
    tone: 'rust',
    unit: { one: 'Handspiel', many: 'Handspiele' },
    count: category('handBall'),
    needsBreakdowns: true,
    minimum: 1,
    note: (name) => `${name} spielt Handball, und zwar aus Versehen.`,
  },
  {
    id: 'schussvorlagen',
    emoji: '🎯',
    title: 'Die Vorarbeiter',
    kicker: 'Schussvorlagen — die Vorlage zur Vorlage',
    tone: 'grass',
    unit: { one: 'Schussvorlage', many: 'Schussvorlagen' },
    count: category('shotAssist'),
    needsBreakdowns: true,
    minimum: 4,
    last: {
      title: 'Egoistentruppe',
      detail: (count) => `nur ${String(count)} Schussvorlagen — jeder für sich`,
    },
    note: (name) =>
      `${name}s Elf legt auf. Ob jemand trifft, ist eine andere Tabelle.`,
  },
  {
    id: 'einwechslungen',
    emoji: '🔁',
    title: 'Die Jokerbank',
    kicker: 'Aufgestellte, die erst eingewechselt wurden',
    tone: 'night',
    unit: { one: 'Einwechslung', many: 'Einwechslungen' },
    count: (players) => players.filter((player) => player.cameOnAsSub).length,
    minimum: 2,
    note: (name, count) =>
      `${name} stellte ${String(count)} Spieler auf, die erst später durften.`,
  },
  {
    id: 'auswechslungen',
    emoji: '🚪',
    title: 'Die Frühschicht',
    kicker: 'Aufgestellte, die vorzeitig vom Platz gingen',
    tone: 'rust',
    unit: { one: 'Auswechslung', many: 'Auswechslungen' },
    count: (players) =>
      players.filter((player) => player.leftAtMinute !== undefined).length,
    minimum: 3,
    note: (name) => `Bei ${name} machte die halbe Elf vorzeitig Feierabend.`,
  },
  {
    id: 'spielminuten',
    emoji: '⏱️',
    title: 'Die Minutentabelle',
    kicker: 'Gespielte Minuten der Startelf, grob gerechnet',
    tone: 'night',
    unit: { one: 'Minute', many: 'Minuten' },
    count: (players) =>
      players.reduce((sum, player) => sum + minutesOf(player), 0),
    minimum: 180,
    last: {
      title: 'Kurzarbeiter',
      detail: (count) => `nur ${String(count)} Minuten auf dem Platz`,
    },
    note: (name, count) =>
      `${String(count)} Minuten Fußball für ${name}. Ein ganzer Nachmittag.`,
  },
  {
    id: 'tribuene',
    emoji: '🪧',
    title: 'Die Tribünen-Wertung',
    kicker: 'Aufgestellte, die ihr Verein gar nicht brachte',
    tone: 'rust',
    unit: { one: 'Zuschauer', many: 'Zuschauer' },
    count: (players) => players.filter((player) => !player.didPlay).length,
    minimum: 1,
    note: (name, count) =>
      `${String(count)} von ${name}s Aufgestellten sahen das Spiel von oben.`,
  },
]

/**
 * **How long a fielded player was on the pitch**, as closely as the structural
 * entries allow: a starter who was not substituted played ninety, one who went
 * off played up to his exit, one who came on played the rest, and a man his
 * club never used played none.
 *
 * It is an approximation — added time is not on the wire — and the page says
 * *grob gerechnet* for exactly that reason. A silly table is allowed to be
 * approximate; it is not allowed to pretend not to be.
 */
const FULL_MATCH = 90

function minutesOf(player: ReportPlayer): number {
  if (!player.didPlay) return 0
  if (player.cameOnAsSub) {
    return Math.max(0, FULL_MATCH - (player.leftAtMinute ?? 0))
  }
  return Math.min(FULL_MATCH, player.leftAtMinute ?? FULL_MATCH)
}

/* -------------------------------------------------------------------------- */

function nonsensePage(stat: NonsenseStat): PageBuilder {
  return (input) => {
    if (stat.needsBreakdowns === true && !hasBreakdowns(allFielded(input))) {
      return null
    }

    const scored = activeManagers(input).map((manager) => ({
      manager,
      count: stat.count(fieldedOf(input, manager.id)),
    }))
    if (scored.length < 2) return null

    const total = scored.reduce((sum, entry) => sum + entry.count, 0)
    if (total < (stat.minimum ?? 1)) return null

    scored.sort((left, right) =>
      stat.ascending === true
        ? left.count - right.count
        : right.count - left.count,
    )
    const leader = scored[0]
    if (leader === undefined) return null

    const max = Math.max(...scored.map((entry) => entry.count), 1)
    const rows: RankRow[] = scored.map(({ manager, count }) => ({
      id: manager.id,
      face: managerFace(manager),
      value: `${String(count)} ${count === 1 ? stat.unit.one : stat.unit.many}`,
      bar: barOf(count, max),
      isViewer: manager.isViewer,
    }))

    return {
      id: `unsinn-${stat.id}`,
      shape: 'rank',
      scope: 'league',
      group: 'fun',
      emoji: stat.emoji,
      tone: stat.tone,
      /* Modest, and on purpose: the `fun` group's floor is what gets these
         into the story, and the priority only sorts them against each other.
         Busier tables win, and a table the reader tops wins harder. */
      priority: 30 + Math.min(16, Math.round(total / 4)) + viewerEdge(rows),
      spotlight: rows[0]?.isViewer === true,
      kicker: stat.kicker,
      title: stat.title,
      rows,
      ...(stat.note === undefined
        ? {}
        : { note: stat.note(leader.manager.name, leader.count) }),
    }
  }
}

function viewerEdge(rows: readonly RankRow[]): number {
  if (rows[0]?.isViewer === true || rows.at(-1)?.isViewer === true) return 10
  return rows.some((row) => row.isViewer === true) ? 4 : 0
}

/**
 * **What each nonsense table would say about one manager**, for the closing
 * page: the stat's own title and the count, where that manager tops it.
 *
 * The [Siegerehrung](./pages.ts) draws on this so that a manager who tops
 * nothing serious still walks out of the pub with something — see
 * [the docs](../../../docs/pages/dritte-halbzeit.md#something-for-everyone).
 */
export function nonsenseLeaders(input: ReportInput): Array<{
  managerId: string
  title: string
  detail: string
  margin: number
}> {
  const leaders: ReturnType<typeof nonsenseLeaders> = []
  const breakdowns = hasBreakdowns(allFielded(input))

  for (const stat of NONSENSE_STATS) {
    if (stat.needsBreakdowns === true && !breakdowns) continue
    const scored = activeManagers(input)
      .map((manager) => ({
        manager,
        count: stat.count(fieldedOf(input, manager.id)),
      }))
      .sort((left, right) => right.count - left.count)
    const leader = scored[0]
    if (leader === undefined || leader.count === 0) continue
    // A tie is not a title. Two managers level on lost balls have each lost
    // exactly as many as somebody else, which is the opposite of an honour.
    if (scored[1] !== undefined && scored[1].count === leader.count) continue
    leaders.push({
      managerId: leader.manager.id,
      margin:
        scored[1] === undefined
          ? 1
          : (leader.count - scored[1].count) / leader.count,
      title: HONOUR_TITLE[stat.id] ?? stat.title,
      detail: `${String(leader.count)} ${
        leader.count === 1 ? stat.unit.one : stat.unit.many
      }`,
    })
  }

  return leaders
}

/**
 * **The other end of the same tables**: the manager alone at the *bottom* of
 * a nonsense statistic, for the stats where that is worth a title.
 *
 * Same rules as the leaders — a tie is not a title — plus two of its own: the
 * league must have produced enough of the thing for a table to exist at all,
 * and there must be at least three managers, because last of two is second.
 */
export function nonsenseLasts(input: ReportInput): Array<{
  managerId: string
  title: string
  detail: string
  margin: number
}> {
  const lasts: ReturnType<typeof nonsenseLasts> = []
  const breakdowns = hasBreakdowns(allFielded(input))

  for (const stat of NONSENSE_STATS) {
    if (stat.last === undefined) continue
    if (stat.needsBreakdowns === true && !breakdowns) continue
    const scored = activeManagers(input)
      // An eleven with no breakdown at all has no count, not a count of zero.
      .filter(
        (manager) =>
          stat.needsBreakdowns !== true ||
          hasBreakdowns(fieldedOf(input, manager.id)),
      )
      .map((manager) => ({
        manager,
        count: stat.count(fieldedOf(input, manager.id)),
      }))
      .sort((left, right) => left.count - right.count)
    if (scored.length < 3) continue
    const total = scored.reduce((sum, entry) => sum + entry.count, 0)
    if (total < (stat.minimum ?? 1)) continue
    const last = scored[0]
    if (last === undefined) continue
    if (scored[1] !== undefined && scored[1].count === last.count) continue
    lasts.push({
      managerId: last.manager.id,
      margin:
        scored[1] === undefined || scored[1].count === 0
          ? 1
          : (scored[1].count - last.count) / scored[1].count,
      title: stat.last.title,
      detail: stat.last.detail(last.count),
    })
  }

  return lasts
}

/**
 * The honour's name, where it differs from the page's.
 *
 * A page is a table and wants a plural; an honour is pinned to one person and
 * wants a title they could be introduced with.
 */
const HONOUR_TITLE: Record<string, string> = {
  ballverlierer: 'Ballverlust-Beauftragter',
  holzfaeller: 'Holzfäller',
  abseitsfalle: 'Abseitskönig',
  aluminium: 'Aluminium-Beauftragter',
  'chancentod-liga': 'Chancentod',
  paradenkoenig: 'Paradenkönig',
  zweikaempfer: 'Zweikampfmonster',
  'gefoult-worden': 'Prügelknabe',
  eckenwertung: 'Eckenlieferant',
  patzer: 'Patzer-Pate',
  handspiel: 'Handwerker',
  schussvorlagen: 'Vorarbeiter',
  einwechslungen: 'Jokerbankhalter',
  auswechslungen: 'Frühschichtler',
  spielminuten: 'Dauerläufer',
  tribuene: 'Tribünenwirt',
}

/** Every nonsense table, in catalogue order. */
export const NONSENSE_PAGE_BUILDERS: readonly PageBuilder[] =
  NONSENSE_STATS.map(nonsensePage)
