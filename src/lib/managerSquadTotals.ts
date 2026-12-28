import type { ManagerSquadMember } from '@/api/models'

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
