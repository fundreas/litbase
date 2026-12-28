import type { ManagerSquadMember } from '@/api/models'
import type { ManagerTransferEntry } from '@/api/types'

/** `tty` on a transfer-log entry. */
const BOUGHT = 1
const SOLD = 2

/** One manager's dealing, summed out of their transfer log. */
export interface TradingSummary {
  /** Every completed deal, purchases and sales alike. */
  transfers: number
  purchases: number
  sales: number
  /**
   * What the **closed** deals made: for every sale with a purchase before it,
   * the fee taken minus the fee paid. In €.
   */
  realizedProfit: number
  /** How many sales that is — the ones `realizedProfit` is summed over. */
  closedDeals: number
}

/**
 * **A transfer log, as a count and a profit.**
 *
 * One purchase closes one sale, as on the
 * [Saison-Wrapped](./wrapped/money.ts)'s money cards: the log is walked oldest
 * first, a purchase opens a position in that player and his next sale closes
 * it. A manager who buys the same player twice has two deals, not one averaged
 * price.
 *
 * **A sale with no purchase before it is counted but not valued.** That is a
 * starting-squad player: the log holds buys and sales only, so he is sold out
 * of nowhere and there is no fee to set the sale against. Calling the whole
 * sale price "profit" would credit every manager with their starting squad.
 */
export function tradingSummary(
  entries: readonly ManagerTransferEntry[],
): TradingSummary {
  const ordered = [...entries].sort((a, b) => a.dt.localeCompare(b.dt))
  const paid = new Map<string, number>()

  let purchases = 0
  let sales = 0
  let realizedProfit = 0
  let closedDeals = 0

  for (const entry of ordered) {
    if (entry.tty === BOUGHT) {
      purchases += 1
      paid.set(entry.pi, entry.trp)
    } else if (entry.tty === SOLD) {
      sales += 1
      const fee = paid.get(entry.pi)
      if (fee === undefined) continue
      paid.delete(entry.pi)
      realizedProfit += entry.trp - fee
      closedDeals += 1
    }
  }

  return {
    transfers: purchases + sales,
    purchases,
    sales,
    realizedProfit,
    closedDeals,
  }
}

/** What the squad is worth, summed over its players. */
export interface SquadTotals {
  players: number
  /** `SUM(mv)` — today's market values. */
  value: number
  /** `SUM(tfhmvt)` — what the squad moved overnight. */
  changeDay: number
  /**
   * `SUM(mvgl)` — what the players still held have made since they were
   * bought. `undefined` when the payload says it for none of them, which is
   * "not told", not "no gain".
   */
  profitSincePurchase: number | undefined
}

export function squadTotals(squad: readonly ManagerSquadMember[]): SquadTotals {
  const told = squad.filter((player) => player.profitLoss !== undefined)
  return {
    players: squad.length,
    value: squad.reduce((sum, player) => sum + player.marketValue, 0),
    changeDay: squad.reduce(
      (sum, player) => sum + (player.marketValueChangeDay ?? 0),
      0,
    ),
    profitSincePurchase:
      told.length === 0
        ? undefined
        : told.reduce((sum, player) => sum + (player.profitLoss ?? 0), 0),
  }
}
