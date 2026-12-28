import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { fetchTransferLog } from '@/api/hooks/useDritteHalbzeit'
import { qk } from '@/api/queryKeys'
import type { ManagerTransfersResponse } from '@/api/types'
import { tradingSummary, type TradingSummary } from '@/lib/managerTrading'

function selectSummary(data: ManagerTransfersResponse): TradingSummary {
  return tradingSummary(data.it ?? [])
}

/**
 * **How much one manager has dealt, and what it made** — their whole transfer
 * log, summed by [`tradingSummary`](../../lib/managerTrading.ts).
 *
 * The log is `/managers/{id}/transfer`, walked to its last page by the
 * stories' own [`fetchTransferLog`](./useDritteHalbzeit.ts) and kept under the
 * cache entry they fill, so a reader who has been through the Dritte Halbzeit
 * or the Saison-Wrapped pays nothing here. Usually two requests: the log and
 * the empty page that ends it.
 *
 * Not `/dashboard`'s `t` and `prft`, which may be the same two figures
 * pre-summed: neither has been confirmed against a log — see
 * [Leagues](../../../docs/api/leagues.md#get-v4leaguesleagueidmanagersmanageriddashboard).
 */
export function useManagerTrading(
  leagueId: string | undefined,
  /** `undefined` switches the hook off. */
  managerId: string | undefined,
): UseQueryResult<TradingSummary> {
  return useQuery({
    queryKey: qk.managerTransfers(leagueId ?? 'none', managerId ?? 'none'),
    enabled: leagueId !== undefined && managerId !== undefined,
    staleTime: 5 * 60_000,
    select: selectSummary,
    queryFn: () => fetchTransferLog(leagueId as string, managerId as string),
  })
}
