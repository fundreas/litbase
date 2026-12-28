import {
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useLeagueDetails } from '@/api/hooks/useLeague'
import { toManagerHistory } from '@/api/hooks/useManagerPerformance'
import { fetchTeamcenter } from '@/api/hooks/useMatchdaySquad'
import type { SeasonMatchday } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type {
  ManagerDashboardResponse,
  ManagerPerformanceResponse,
  ManagerTransferEntry,
  ManagerTransfersResponse,
} from '@/api/types'
import {
  estimateBudget,
  type BudgetEstimate,
  type BudgetTransfer,
} from '@/lib/budgetEstimate'
import { Limiter } from '@/lib/limiter'

const STALE_MS = 5 * 60_000

const BOUGHT = 1

const MAX_PAGES = 40
const MAX_PAGES_PAST_RESET = 8

const limiter = new Limiter(6)

function toTransfer(entry: ManagerTransferEntry): BudgetTransfer {
  return {
    playerId: entry.pi,
    isPurchase: entry.tty === BOUGHT,
    fee: entry.trp,
    at: entry.dt,
    isBetweenManagers: entry.othnm !== undefined,
  }
}

function hasOpenSale(deals: readonly BudgetTransfer[], since: string): boolean {
  return deals.some(
    (sale) =>
      !sale.isPurchase &&
      sale.at >= since &&
      !deals.some(
        (other) =>
          other.isPurchase &&
          other.playerId === sale.playerId &&
          other.at < sale.at,
      ),
  )
}

async function fetchTransfersSince(
  leagueId: string,
  managerId: string,
  since: string,
): Promise<BudgetTransfer[]> {
  const deals: BudgetTransfer[] = []
  let pagesPastReset = 0
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await get<ManagerTransfersResponse>(
      endpoints.leagues.managerTransfers(leagueId, managerId),
      { params: { start: deals.length } },
    )
    const items = data.it ?? []
    if (items.length === 0) break
    deals.push(...items.map(toTransfer))

    const oldest = deals.at(-1)
    if (oldest === undefined || oldest.at >= since) continue
    pagesPastReset += 1
    if (pagesPastReset >= MAX_PAGES_PAST_RESET || !hasOpenSale(deals, since)) {
      break
    }
  }
  return deals
}

async function estimate(
  queryClient: QueryClient,
  leagueId: string,
  managerId: string,
  league: { startingBudget: number; since: string },
  schedule: readonly SeasonMatchday[],
): Promise<BudgetEstimate> {
  const { since } = league

  const [dashboard, history, transfers] = await Promise.all([
    queryClient.fetchQuery({
      queryKey: qk.managerDashboard(leagueId, managerId),
      staleTime: STALE_MS,
      queryFn: () =>
        get<ManagerDashboardResponse>(
          endpoints.leagues.managerDashboard(leagueId, managerId),
        ),
    }),
    queryClient.fetchQuery({
      queryKey: qk.managerPerformance(leagueId, managerId),
      staleTime: STALE_MS,
      queryFn: async () =>
        toManagerHistory(
          await get<ManagerPerformanceResponse>(
            endpoints.leagues.managerPerformance(leagueId, managerId),
          ),
        ),
    }),
    fetchTransfersSince(leagueId, managerId, since),
  ])

  const paidDays = new Set(
    schedule
      .filter((matchday) => matchday.isFinished && matchday.end > since)
      .map((matchday) => matchday.day),
  )

  const played = history.current?.matchdays ?? []
  const matchdays = await Promise.all(
    played.map(async (matchday) => {
      const isPaid = paidDays.has(matchday.day)
      const base = {
        day: matchday.day,
        points: matchday.points,
        isWin: matchday.isMatchdayWin,
        isPaid,
      }
      if (!isPaid || matchday.points < 200) return base

      const lineup = await limiter.run(() =>
        queryClient.fetchQuery({
          queryKey: qk.matchdaySquad(leagueId, managerId, matchday.day),
          staleTime: STALE_MS,
          queryFn: () => fetchTeamcenter(leagueId, managerId, matchday.day),
        }),
      )
      return {
        ...base,
        bestPlayerPoints: Math.max(
          0,
          ...(lineup.lp ?? []).map((player) => player.p ?? 0),
        ),
      }
    }),
  )

  return estimateBudget({
    startingBudget: league.startingBudget,
    since,
    now: Date.now(),
    transfers,
    seasonTransfers: dashboard.t ?? 0,
    matchdays,
  })
}

export function useBudgetEstimate(
  leagueId: string | undefined,
  managerId: string | undefined,
  schedule: readonly SeasonMatchday[] | undefined,
): UseQueryResult<BudgetEstimate> {
  const queryClient = useQueryClient()
  const league = useLeagueDetails(
    managerId === undefined ? undefined : leagueId,
  )
  const details = league.data

  return useQuery({
    queryKey: qk.managerBudgetEstimate(leagueId ?? 'none', managerId ?? 'none'),
    enabled:
      leagueId !== undefined &&
      managerId !== undefined &&
      schedule !== undefined &&
      details?.createdAt !== undefined,
    staleTime: STALE_MS,
    queryFn: () =>
      estimate(
        queryClient,
        leagueId as string,
        managerId as string,
        {
          startingBudget: details?.startingBudget ?? 0,
          since: details?.createdAt as string,
        },
        schedule ?? [],
      ),
  })
}
