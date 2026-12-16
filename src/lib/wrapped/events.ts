import type { EventCategory } from '@/lib/dritteHalbzeit/events'
import type { PageTone } from '@/lib/story/types'
import {
  byScore,
  countOf,
  counted,
  fieldedDays,
  latestPlayers,
  leaderboard,
  managerFace,
  plainFigure,
  type Entry,
} from '@/lib/wrapped/helpers'
import type { WrappedBuilder, WrappedInput } from '@/lib/wrapped/types'

/**
 * **The event cards** — one per statistic, each a ranking of the managers by
 * what their elevens were credited with over the season.
 *
 * Counted off the breakdowns' [event categories](../dritteHalbzeit/events.ts),
 * only for fielded players. The catalogue has no category for every word on
 * the brief, so three of them are the nearest it does have — named in each
 * card's kicker, and in the docs:
 *
 *  - **Pässe** is *Schussvorlagen* plus *tödliche Pässe*. The breakdown
 *    scores a pass only when it led to a shot or a chance; a plain completed
 *    pass is not an event Kickbase credits.
 *  - **Fehlschüsse** is *große Chancen vergeben* plus *Elfmeter verschossen*.
 *    An ordinary shot off target is not credited either.
 *  - **Karten** counts yellow, second yellow and red one each, and says which.
 */

interface EventStat {
  id: string
  emoji: string
  title: string
  kicker: string
  tone: PageTone
  categories: readonly EventCategory[]
  unit: { one: string; many: string }
  /** The leader's caption under the big number. */
  caption: string
  /** The rare ones are a card with a single name on it too. */
  minRows?: number
  note?: string
}

export const EVENT_STATS: readonly EventStat[] = [
  {
    id: 'tore',
    emoji: '⚽️',
    title: 'Die Torfabrik',
    kicker: 'Tore der Startelf',
    tone: 'night',
    categories: ['goal', 'penaltyScored'],
    unit: { one: 'Tor', many: 'Tore' },
    caption: 'Tore aus der Startelf',
    note: 'Verwandelte Elfmeter zählen mit.',
  },
  {
    id: 'vorlagen',
    emoji: '🎯',
    title: 'Die Vorlagengeber',
    kicker: 'Torvorlagen der Startelf',
    tone: 'night',
    categories: ['assist'],
    unit: { one: 'Vorlage', many: 'Vorlagen' },
    caption: 'Vorlagen aus der Startelf',
  },
  {
    id: 'fouls',
    emoji: '🪓',
    title: 'Die Holzfäller-Saison',
    kicker: 'Fouls der Startelf',
    tone: 'rust',
    categories: ['foul'],
    unit: { one: 'Foul', many: 'Fouls' },
    caption: 'Fouls in einer Saison',
  },
  {
    id: 'karten',
    emoji: '🟨',
    title: 'Die Kartensammler',
    kicker: 'Gelbe, Gelb-Rote und Rote Karten der Startelf',
    tone: 'rust',
    categories: ['yellow', 'secondYellow', 'red'],
    unit: { one: 'Karte', many: 'Karten' },
    caption: 'Karten gesammelt',
  },
  {
    id: 'elfmeter-gehalten',
    emoji: '🧤',
    title: 'Die Elfmetertöter',
    kicker: 'Gehaltene Elfmeter der Startelf',
    tone: 'night',
    categories: ['penaltySaved'],
    unit: { one: 'gehaltener Elfmeter', many: 'gehaltene Elfmeter' },
    caption: 'Elfmeter gehalten',
    minRows: 1,
  },
  {
    id: 'paesse',
    emoji: '🪄',
    title: 'Die Passmaschinen',
    kicker: 'Schussvorlagen und tödliche Pässe der Startelf',
    tone: 'night',
    categories: ['shotAssist', 'deadlyPass'],
    unit: { one: 'Pass', many: 'Pässe' },
    caption: 'Pässe, die zum Abschluss führten',
    note: 'Kickbase wertet nur Pässe, die zu einem Abschluss führten.',
  },
  {
    id: 'aluminium',
    emoji: '🪵',
    title: 'Das Aluminium-Abo',
    kicker: 'Pfosten- und Lattentreffer der Startelf',
    tone: 'rust',
    categories: ['post'],
    unit: { one: 'Aluminiumtreffer', many: 'Aluminiumtreffer' },
    caption: 'Mal Pfosten oder Latte',
    minRows: 1,
  },
  {
    id: 'fehlschuesse',
    emoji: '🙈',
    title: 'Der Chancentod',
    kicker: 'Vergebene Großchancen und Elfmeter der Startelf',
    tone: 'rust',
    categories: ['bigChanceMissed', 'penaltyMissed'],
    unit: { one: 'Fehlschuss', many: 'Fehlschüsse' },
    caption: 'dicke Dinger vergeben',
  },
]

/** `davon 3 Gelb, 1 Rot` — only the card stat needs the split spelled out. */
function cardSplit(yellow: number, secondYellow: number, red: number): string {
  const parts = [
    yellow > 0 ? `${String(yellow)}× Gelb` : '',
    secondYellow > 0 ? `${String(secondYellow)}× Gelb-Rot` : '',
    red > 0 ? `${String(red)}× Rot` : '',
  ].filter((part) => part !== '')
  return parts.join(' · ')
}

function eventCard(stat: EventStat): WrappedBuilder {
  return (input: WrappedInput) => {
    const fielded = fieldedDays(input)
    if (!fielded.some(({ player }) => player.hasBreakdown)) return null

    const totals = new Map<
      string,
      {
        count: number
        byPlayer: Map<string, number>
        split: [number, number, number]
      }
    >()
    for (const { managerId, player } of fielded) {
      const count = countOf(player, stat.categories)
      if (count === 0) continue
      const own = totals.get(managerId) ?? {
        count: 0,
        byPlayer: new Map<string, number>(),
        split: [0, 0, 0] as [number, number, number],
      }
      own.count += count
      own.byPlayer.set(player.id, (own.byPlayer.get(player.id) ?? 0) + count)
      own.split[0] += player.counts.yellow ?? 0
      own.split[1] += player.counts.secondYellow ?? 0
      own.split[2] += player.counts.red ?? 0
      totals.set(managerId, own)
    }

    const players = latestPlayers(input)
    const entries: Entry[] = []
    for (const manager of input.managers) {
      const own = totals.get(manager.id)
      if (own === undefined) continue
      const [topId, topCount] = [...own.byPlayer.entries()].sort(
        (left, right) => right[1] - left[1],
      )[0] ?? ['', 0]
      const top = players.get(topId)
      const secondary =
        stat.id === 'karten'
          ? cardSplit(...own.split)
          : top === undefined || own.byPlayer.size < 2
            ? top === undefined
              ? undefined
              : `alle von ${top.name}`
            : `davon ${String(topCount)} ${top.name}`
      entries.push({
        id: manager.id,
        face: managerFace(manager),
        score: own.count,
        value: counted(own.count, stat.unit),
        ...(secondary === undefined ? {} : { secondary }),
        isViewer: manager.isViewer,
        ...(stat.tone === 'rust' ? { tone: 'negative' as const } : {}),
      })
    }

    return leaderboard(
      {
        id: stat.id,
        emoji: stat.emoji,
        title: stat.title,
        kicker: stat.kicker,
        tone: stat.tone,
        group: 'events',
        ...(stat.note === undefined ? {} : { note: stat.note }),
      },
      entries.sort(byScore()),
      {
        figure: plainFigure(stat.caption),
        ...(stat.minRows === undefined ? {} : { minRows: stat.minRows }),
      },
    )
  }
}

/** One builder per statistic, in the order of {@link EVENT_STATS}. */
export const EVENT_BUILDERS: readonly WrappedBuilder[] =
  EVENT_STATS.map(eventCard)
