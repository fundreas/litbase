import { date as formatDate, moneyShort } from '@/lib/format'
import {
  byScore,
  counted,
  leaderboard,
  managersById,
  moneyDeltaLabel,
  namesLabel,
  playerFace,
  pointsLabel,
  seasonDeals,
  type Entry,
} from '@/lib/wrapped/helpers'
import type {
  WrappedBuilder,
  WrappedDeal,
  WrappedInput,
} from '@/lib/wrapped/types'

/**
 * **The money cards** — what the market made and cost, out of every
 * manager's own transfer log.
 *
 * All of them drop out when the logs did not answer (`hasDeals: false`): a
 * season without the money is not a season in which nobody traded.
 */

/** A sale, closed against the same manager's last purchase of the player. */
interface ClosedSale {
  sale: WrappedDeal
  purchase: WrappedDeal
  profit: number
}

/**
 * Every sale of the season with something to stand against: the manager's
 * purchase of the player **since his previous sale of him**, or — for one
 * dealt out when the manager joined — his market value on that day, which the
 * fan-out puts into the deals as an `isGranted` entry. A sale with neither is
 * left out.
 *
 * **One purchase closes one sale.** The deals are a timeline: what a manager
 * did with a player immediately before selling him is either a purchase,
 * which is the one this sale stands against, or another sale — and then
 * nothing is known of how he came back, so the sale is left out rather than
 * booked against a purchase from before he was last sold.
 */
function closedSales(input: WrappedInput): ClosedSale[] {
  const season = new Set(seasonDeals(input))
  const result: ClosedSale[] = []
  input.deals.forEach((deal, index) => {
    if (deal.direction !== 'sold' || !season.has(deal)) return
    const purchase = input.deals
      .slice(0, index)
      .reverse()
      .find(
        (older) =>
          older.managerId === deal.managerId &&
          older.playerId === deal.playerId,
      )
    if (purchase === undefined || purchase.direction !== 'bought') return
    result.push({ sale: deal, purchase, profit: deal.price - purchase.price })
  })
  return result
}

function saleEntry(input: WrappedInput, closed: ClosedSale): Entry | undefined {
  const manager = managersById(input).get(closed.sale.managerId)
  if (manager === undefined) return undefined
  // The matchday he was sold ahead of — as on *Koste es, was es wolle*.
  const ahead = upcomingDay(input, closed.sale.at)
  return {
    id: `${closed.sale.managerId}-${closed.sale.playerId}-${closed.sale.at}`,
    face: playerFace(
      {
        name: closed.sale.playerName,
        ...(closed.sale.image === undefined
          ? {}
          : { image: closed.sale.image }),
        ...(closed.sale.teamId === undefined
          ? {}
          : { teamId: closed.sale.teamId }),
      },
      input,
      ahead === undefined
        ? manager.name
        : `${manager.name} · vor Spieltag ${String(ahead)}`,
    ),
    score: closed.profit,
    value: moneyDeltaLabel(closed.profit),
    // The day is named because the price is the app's reading, not a fee:
    // his market value when the squad was dealt out.
    secondary: `${closed.purchase.isGranted === true ? `Startkader ${formatDate(closed.purchase.at)} · ` : ''}${moneyShort(closed.purchase.price)} → ${moneyShort(closed.sale.price)}`,
    isViewer: manager.isViewer,
    tone: closed.profit >= 0 ? 'positive' : 'negative',
  }
}

const moneyFigure = (caption: string) => (entry: Entry) => ({
  value: entry.score,
  format: 'moneyDelta' as const,
  caption,
})

/** **Größte Transfergewinne** — realised profit, best deal first. */
export const transfergewinne: WrappedBuilder = (input) => {
  if (!input.hasDeals) return null
  const entries = closedSales(input)
    .filter((closed) => closed.profit > 0)
    .map((closed) => saleEntry(input, closed))
    .filter((entry): entry is Entry => entry !== undefined)
    .sort(byScore())
  return leaderboard(
    {
      id: 'transfergewinne',
      emoji: '🤑',
      title: 'Die Börsenhaie',
      kicker: 'Die größten Transfergewinne der Saison',
      tone: 'lager',
      group: 'money',
      note: 'Verkaufspreis minus das, was derselbe Manager bezahlt hatte.',
    },
    entries,
    { figure: moneyFigure('Gewinn mit einem Spieler') },
  )
}

/**
 * **Größte Transferverluste** — the same, worst deal first.
 *
 * **Starting-squad players are left out**, at Andreas's word: their "purchase
 * price" is the app's reading of a market value, not a fee anybody chose to
 * pay, and the figures it produced on this card were not ones he could trace.
 * A loss here is a loss on a real purchase.
 */
export const transferverluste: WrappedBuilder = (input) => {
  if (!input.hasDeals) return null
  const entries = closedSales(input)
    .filter((closed) => closed.profit < 0 && closed.purchase.isGranted !== true)
    .map((closed) => saleEntry(input, closed))
    .filter((entry): entry is Entry => entry !== undefined)
    .map((entry) => ({ ...entry, score: -entry.score }))
    .sort(byScore())
  return leaderboard(
    {
      id: 'transferverluste',
      emoji: '📉',
      title: 'Teuer gekauft, billig vertickt',
      kicker: 'Die größten Transferverluste der Saison',
      tone: 'rust',
      group: 'money',
      note: 'Verkaufspreis minus das, was derselbe Manager bezahlt hatte.',
    },
    entries,
    {
      figure: (entry) => ({
        value: -entry.score,
        format: 'moneyDelta',
        caption: 'Verlust mit einem Spieler',
      }),
    },
  )
}

/**
 * **The matchday a deal was made for**: the first one to kick off after it.
 * Past the last matchday of the story it is the one after that.
 */
function upcomingDay(input: WrappedInput, at: string): number | undefined {
  const next = input.days.find(
    (day) => day.kickoff !== undefined && day.kickoff > at,
  )
  if (next !== undefined) return next.day
  const last = input.days.at(-1)
  return last?.kickoff === undefined ? undefined : last.day + 1
}

/**
 * **Größte Überzahlungen** — fee above the market value on the day.
 *
 * Each row names the matchday the purchase was made ahead of: before the
 * last matchday every manager spends what is left, so a fee from that week
 * is read differently from one in October.
 */
export const ueberzahlungen: WrappedBuilder = (input) => {
  if (!input.hasDeals) return null
  const byId = managersById(input)
  const entries: Entry[] = []
  for (const deal of seasonDeals(input)) {
    if (deal.direction !== 'bought' || deal.marketValue === undefined) continue
    const over = deal.price - deal.marketValue
    const manager = byId.get(deal.managerId)
    if (over <= 0 || manager === undefined || deal.marketValue <= 0) continue
    const ahead = upcomingDay(input, deal.at)
    entries.push({
      id: `${deal.managerId}-${deal.playerId}-${deal.at}`,
      face: playerFace(
        {
          name: deal.playerName,
          ...(deal.image === undefined ? {} : { image: deal.image }),
          ...(deal.teamId === undefined ? {} : { teamId: deal.teamId }),
        },
        input,
        ahead === undefined
          ? manager.name
          : `${manager.name} · vor Spieltag ${String(ahead)}`,
      ),
      score: over,
      value: moneyDeltaLabel(over),
      secondary: `${moneyShort(deal.price)} bei ${moneyShort(deal.marketValue)} Marktwert`,
      isViewer: manager.isViewer,
      tone: 'negative',
    })
  }
  return leaderboard(
    {
      id: 'ueberzahlungen',
      emoji: '🧾',
      title: 'Koste es, was es wolle',
      kicker: 'Am meisten über dem Marktwert bezahlt',
      tone: 'lager',
      group: 'money',
      note: 'Ablöse minus Marktwert am Tag des Kaufs.',
    },
    entries.sort(byScore()),
    { figure: moneyFigure('über dem Marktwert') },
  )
}

/* -------------------------------------------------------------------------- */
/* What a purchase then earned                                                */
/* -------------------------------------------------------------------------- */

/** A purchase of the season, with what the buyer got out of it. */
interface Return {
  deal: WrappedDeal
  /** Points the player scored while the buyer fielded him. */
  points: number
  /** How often the buyer fielded him. */
  appearances: number
  /** Matchdays the buyer held him on, fielded or not. */
  heldDays: number
  /** The buyer has sold him again, so the purchase is finished business. */
  isSold: boolean
  /** Every manager who fielded him this season, the buyer first. */
  users: string[]
}

/**
 * **Every purchase, followed to the buyer's next sale of the player** — or to
 * the cutoff — and the points he scored for the buyer in between.
 *
 * A matchday belongs to the purchase when it kicked off after the deal and
 * before the sale. Where the schedule gave no kick-off the matchday is placed
 * by whether the buyer's squad held him that day, which is the same answer
 * for every deal not reversed within one week.
 */
function returns(input: WrappedInput): Return[] {
  const byId = managersById(input)
  const fieldedBy = new Map<string, string[]>()
  for (const day of input.days) {
    for (const [managerId, squad] of day.squads) {
      for (const player of squad.fielded) {
        const list = fieldedBy.get(player.id) ?? []
        if (!list.includes(managerId)) list.push(managerId)
        fieldedBy.set(player.id, list)
      }
    }
  }

  const result: Return[] = []
  for (const deal of seasonDeals(input)) {
    if (deal.direction !== 'bought') continue
    const sale = input.deals.find(
      (later) =>
        later.direction === 'sold' &&
        later.managerId === deal.managerId &&
        later.playerId === deal.playerId &&
        later.at > deal.at,
    )
    let points = 0
    let appearances = 0
    let heldDays = 0
    for (const day of input.days) {
      if (day.kickoff !== undefined) {
        if (day.kickoff <= deal.at) continue
        if (sale !== undefined && day.kickoff >= sale.at) continue
      }
      const squad = day.squads.get(deal.managerId)
      if (squad === undefined) continue
      const fielded = squad.fielded.find(
        (player) => player.id === deal.playerId,
      )
      const held =
        fielded !== undefined ||
        squad.bench.some((player) => player.id === deal.playerId)
      if (!held) continue
      heldDays += 1
      if (fielded !== undefined) {
        points += fielded.points
        appearances += 1
      }
    }
    const users = [
      deal.managerId,
      ...(fieldedBy.get(deal.playerId) ?? []).filter(
        (managerId) => managerId !== deal.managerId,
      ),
    ]
      .map((managerId) => byId.get(managerId)?.name)
      .filter((name): name is string => name !== undefined)
    result.push({
      deal,
      points,
      appearances,
      heldDays,
      isSold: sale !== undefined,
      users,
    })
  }
  return result
}

/** Fees below this are too small to be anybody's flop. */
export const FLOP_MIN_FEE = 3_000_000

/**
 * **How many matchdays a purchase the buyer still holds needs before it can
 * be called a flop.** A man bought last week has sat on one bench and scored
 * nothing, which is not a verdict; a man sold again after one matchday is,
 * so a finished purchase is judged whatever its length.
 */
export const FLOP_MIN_HELD_DAYS = 3

/** …and below this too small to divide by: a free player is not a bargain, he is a rounding error. */
export const BARGAIN_MIN_FEE = 500_000

function returnFace(input: WrappedInput, entry: Return) {
  return playerFace(
    {
      name: entry.deal.playerName,
      ...(entry.deal.image === undefined ? {} : { image: entry.deal.image }),
      ...(entry.deal.teamId === undefined ? {} : { teamId: entry.deal.teamId }),
    },
    input,
    namesLabel(entry.users),
  )
}

/**
 * **Teuerste Flops** — euros paid per point the player then scored for the
 * buyer.
 *
 * A purchase that returned nothing is priced **as if it had returned one
 * point**, so its price per point is its whole fee. That keeps every score
 * finite and distinct — the places are handed out on the score, and a shared
 * infinity made every pointless purchase a joint first — and it puts a
 * 20 Mio. € blank above a 5 Mio. € one without a second rule. A negative total
 * is treated the same way.
 *
 * A purchase still held needs {@link FLOP_MIN_HELD_DAYS} matchdays behind it.
 */
export const teuersteFlops: WrappedBuilder = (input) => {
  if (!input.hasDeals) return null
  const byId = managersById(input)
  const blankIds = new Set<string>()
  const entries: Entry[] = []
  for (const own of returns(input)) {
    if (own.deal.price < FLOP_MIN_FEE || own.heldDays === 0) continue
    if (!own.isSold && own.heldDays < FLOP_MIN_HELD_DAYS) continue
    const id = `${own.deal.managerId}-${own.deal.playerId}-${own.deal.at}`
    const isBlank = own.points <= 0
    if (isBlank) blankIds.add(id)
    const perPoint = own.deal.price / Math.max(1, own.points)
    entries.push({
      id,
      face: returnFace(input, own),
      score: perPoint,
      value: isBlank ? pointsLabel(own.points) : `${moneyShort(perPoint)}/Pkt`,
      secondary: `${moneyShort(own.deal.price)} · ${pointsLabel(own.points)} in ${counted(own.appearances, { one: 'Einsatz', many: 'Einsätzen' })}`,
      isViewer: byId.get(own.deal.managerId)?.isViewer === true,
      tone: 'negative',
    })
  }
  return leaderboard(
    {
      id: 'teuerste-flops',
      emoji: '💸',
      title: 'Die teuersten Flops',
      kicker: 'Euro pro Punkt, den der Einkauf danach brachte',
      tone: 'rust',
      group: 'money',
      note: `Käufe ab ${moneyShort(FLOP_MIN_FEE)}; gezählt nur die Punkte in der Startelf des Käufers. Wer noch im Kader ist, zählt ab ${String(FLOP_MIN_HELD_DAYS)} Spieltagen.`,
    },
    entries.sort(byScore()),
    {
      figure: (entry) =>
        blankIds.has(entry.id)
          ? {
              value: entry.score,
              format: 'money',
              caption: 'für keinen einzigen Punkt',
            }
          : { value: entry.score, format: 'money', caption: 'pro Punkt' },
    },
  )
}

/** **Schnäppchen** — points per million paid, the mirror of the flops. */
export const schnaeppchen: WrappedBuilder = (input) => {
  if (!input.hasDeals) return null
  const byId = managersById(input)
  const entries: Entry[] = []
  for (const entry of returns(input)) {
    if (entry.deal.price < BARGAIN_MIN_FEE || entry.points <= 0) continue
    const perMillion = entry.points / (entry.deal.price / 1_000_000)
    entries.push({
      id: `${entry.deal.managerId}-${entry.deal.playerId}-${entry.deal.at}`,
      face: returnFace(input, entry),
      score: perMillion,
      value: `${perMillion.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Pkt/Mio.`,
      secondary: `${moneyShort(entry.deal.price)} · ${pointsLabel(entry.points)}`,
      isViewer: byId.get(entry.deal.managerId)?.isViewer === true,
      tone: 'positive',
    })
  }
  return leaderboard(
    {
      id: 'schnaeppchen',
      emoji: '🏷️',
      title: 'Die Schnäppchen',
      kicker: 'Punkte pro Million Ablöse',
      tone: 'lager',
      group: 'money',
      note: `Käufe ab ${moneyShort(BARGAIN_MIN_FEE)}; gezählt nur die Punkte in der Startelf des Käufers.`,
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: Math.round(entry.score),
        format: 'plain',
        caption: 'Punkte pro Million',
      }),
    },
  )
}

/**
 * **Der Wanderpokal** — the players who passed through the most hands: every
 * manager who held him on a matchday, or bought him, this season.
 */
export const wanderpokal: WrappedBuilder = (input) => {
  const byId = managersById(input)
  /** player id → owners in the order they first had him. */
  const owners = new Map<
    string,
    {
      order: Array<{ id: string; at: string }>
      name: string
      image?: string
      teamId?: string
    }
  >()
  const note = (
    playerId: string,
    managerId: string,
    at: string,
    player: { name: string; image?: string; teamId?: string },
  ) => {
    const entry = owners.get(playerId) ?? { order: [], ...player }
    if (!entry.order.some((owner) => owner.id === managerId)) {
      entry.order.push({ id: managerId, at })
    }
    owners.set(playerId, entry)
  }
  for (const day of input.days) {
    // Before the first deal of the day: a held player was had by kick-off.
    const at = day.kickoff ?? `day-${String(day.day).padStart(3, '0')}`
    for (const [managerId, squad] of day.squads) {
      for (const player of [...squad.fielded, ...squad.bench]) {
        note(player.id, managerId, at, player)
      }
    }
  }
  for (const deal of seasonDeals(input)) {
    if (deal.direction !== 'bought') continue
    note(deal.playerId, deal.managerId, deal.at, {
      name: deal.playerName,
      ...(deal.image === undefined ? {} : { image: deal.image }),
      ...(deal.teamId === undefined ? {} : { teamId: deal.teamId }),
    })
  }
  const entries: Entry[] = []
  for (const [playerId, entry] of owners) {
    const ordered = [...entry.order]
      .sort((left, right) => left.at.localeCompare(right.at))
      .map((owner) => byId.get(owner.id))
      .filter((manager) => manager !== undefined)
    if (ordered.length < 2) continue
    entries.push({
      id: playerId,
      face: playerFace(
        entry,
        input,
        ordered.map((manager) => manager.name).join(' → '),
      ),
      score: ordered.length,
      value: `${String(ordered.length)} Besitzer`,
      isViewer: ordered.some((manager) => manager.isViewer),
    })
  }
  entries.sort(
    byScore((left, right) => left.face.name.localeCompare(right.face.name)),
  )
  return leaderboard(
    {
      id: 'wanderpokal',
      emoji: '🏆',
      title: 'Der Wanderpokal',
      kicker: 'Durch die meisten Hände gegangen',
      tone: 'lager',
      group: 'money',
      note: 'Jeder Manager, der ihn in dieser Saison im Kader hatte.',
    },
    entries,
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'plain',
        caption: 'Manager hatten ihn',
      }),
    },
  )
}
