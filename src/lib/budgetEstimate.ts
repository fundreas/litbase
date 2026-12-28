export const EURO_PER_POINT = 1_000

const BONUS_STEP = 10_000
const BONUS_CAP = 100_000

const DAY_MS = 24 * 60 * 60 * 1_000

const REWARD = {
  matchdayWin: 1_000_000,
  matchdayWinSteps: [
    [3, 500_000],
    [5, 1_000_000],
    [10, 1_500_000],
    [25, 2_000_000],
  ],
  matchdayPointSteps: [
    [1_000, 250_000],
    [1_500, 1_000_000],
    [2_000, 2_000_000],
  ],
  seasonPointSteps: [
    [1_000, 100_000],
    [5_000, 250_000],
    [15_000, 500_000],
    [30_000, 1_000_000],
    [40_000, 2_000_000],
  ],
  playerPointSteps: [
    [200, 100_000],
    [300, 500_000],
    [400, 1_000_000],
    [500, 2_000_000],
  ],
  transferSteps: [
    [1, 100_000],
    [50, 250_000],
    [250, 500_000],
    [500, 1_000_000],
    [1_000, 2_000_000],
  ],
  profitSteps: [
    [3_000_000, 250_000],
    [5_000_000, 500_000],
    [10_000_000, 1_000_000],
    [25_000_000, 2_000_000],
  ],
} as const satisfies Record<string, number | readonly (readonly number[])[]>

type Steps = readonly (readonly [number, number])[]

function reached(steps: Steps, value: number): number {
  return steps.reduce(
    (sum, [threshold, reward]) => (value >= threshold ? sum + reward : sum),
    0,
  )
}

function crossed(steps: Steps, before: number, after: number): number {
  return steps.reduce(
    (sum, [threshold, reward]) =>
      before < threshold && after >= threshold ? sum + reward : sum,
    0,
  )
}

export interface BudgetTransfer {
  playerId: string
  isPurchase: boolean
  fee: number
  at: string
  isBetweenManagers: boolean
}

export interface BudgetMatchday {
  day: number
  points: number
  isWin: boolean
  isPaid: boolean
  bestPlayerPoints?: number
}

export interface BudgetEstimateInput {
  startingBudget: number
  since: string
  now: number
  transfers: readonly BudgetTransfer[]
  seasonTransfers: number
  matchdays: readonly BudgetMatchday[]
}

export interface BudgetEstimate {
  budget: number
  startingBudget: number
  since: string
  transfers: number
  transferCount: number
  points: number
  paidMatchdays: number
  loginBonus: number
  bonusDays: number
  achievements: number
}

export function loginBonus(days: number): number {
  let sum = 0
  for (let day = 1; day <= days; day += 1) {
    sum += Math.min(day * BONUS_STEP, BONUS_CAP)
  }
  return sum
}

function profitRewards(
  transfers: readonly BudgetTransfer[],
  since: string,
): number {
  const ordered = [...transfers].sort((a, b) => a.at.localeCompare(b.at))
  const boughtFor = new Map<string, number | undefined>()
  let sum = 0
  for (const deal of ordered) {
    if (deal.isPurchase) {
      boughtFor.set(
        deal.playerId,
        deal.isBetweenManagers ? undefined : deal.fee,
      )
      continue
    }
    const cost = boughtFor.get(deal.playerId)
    boughtFor.delete(deal.playerId)
    if (cost === undefined || deal.isBetweenManagers || deal.at < since) {
      continue
    }
    sum += reached(REWARD.profitSteps, deal.fee - cost)
  }
  return sum
}

export function estimateBudget(input: BudgetEstimateInput): BudgetEstimate {
  const { since, startingBudget } = input

  const recent = input.transfers.filter((deal) => deal.at >= since)
  const transfers = recent.reduce(
    (sum, deal) => sum + (deal.isPurchase ? -deal.fee : deal.fee),
    0,
  )

  let points = 0
  let paidMatchdays = 0
  let achievements = 0
  let seasonPoints = 0
  let seasonWins = 0
  for (const matchday of input.matchdays) {
    const pointsBefore = seasonPoints
    const winsBefore = seasonWins
    seasonPoints += matchday.points
    if (matchday.isWin) seasonWins += 1
    if (!matchday.isPaid) continue

    paidMatchdays += 1
    points += matchday.points * EURO_PER_POINT
    if (matchday.isWin) achievements += REWARD.matchdayWin
    achievements +=
      crossed(REWARD.matchdayWinSteps, winsBefore, seasonWins) +
      reached(REWARD.matchdayPointSteps, matchday.points) +
      crossed(REWARD.seasonPointSteps, pointsBefore, seasonPoints) +
      reached(REWARD.playerPointSteps, matchday.bestPlayerPoints ?? 0)
  }

  achievements +=
    crossed(
      REWARD.transferSteps,
      Math.max(0, input.seasonTransfers - recent.length),
      input.seasonTransfers,
    ) + profitRewards(input.transfers, since)

  const bonusDays = Math.max(
    0,
    Math.floor((input.now - Date.parse(since)) / DAY_MS),
  )
  const bonus = loginBonus(bonusDays)

  return {
    budget: startingBudget + transfers + points + bonus + achievements,
    startingBudget,
    since,
    transfers,
    transferCount: recent.length,
    points,
    paidMatchdays,
    loginBonus: bonus,
    bonusDays,
    achievements,
  }
}
