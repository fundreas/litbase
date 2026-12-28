import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import type { ManagerDashboardResponse } from '@/api/types'

/** One manager's season, as Kickbase sums it. */
export interface ManagerDashboard {
  /** Purchases and sales this season, together. */
  transfers: number
  /** What those deals made, in €. `undefined` if the payload does not say. */
  transferProfit: number | undefined
  averagePoints: number | undefined
  matchdayWins: number | undefined
}

function toDashboard(data: ManagerDashboardResponse): ManagerDashboard {
  return {
    // Absent on a manager who has not dealt, so absent is nought.
    transfers: data.t ?? 0,
    transferProfit: data.prft,
    averagePoints: data.ap,
    matchdayWins: data.mdw,
  }
}

/**
 * **A manager's season figures in one request** — for the manager page's
 * [figures drawer](../../components/manager/ManagerInsightsDrawer.tsx).
 *
 * `/dashboard` is the only endpoint that carries the transfer count and the
 * transfer profit pre-summed. Working them out from the transfer log instead
 * is a walk over every page of it — 1,500 entries for a busy trader, seasons
 * back — which is what this drawer did for a few hours on 2026-12-28.
 */
export function useManagerDashboard(
  leagueId: string | undefined,
  /** `undefined` switches the hook off. */
  managerId: string | undefined,
): UseQueryResult<ManagerDashboard> {
  return useQuery({
    queryKey: qk.managerDashboard(leagueId ?? 'none', managerId ?? 'none'),
    enabled: leagueId !== undefined && managerId !== undefined,
    staleTime: 5 * 60_000,
    select: toDashboard,
    queryFn: () =>
      get<ManagerDashboardResponse>(
        endpoints.leagues.managerDashboard(
          leagueId as string,
          managerId as string,
        ),
      ),
  })
}
