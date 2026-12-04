import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { transferDetail, type TransferDetail } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { ActivityDetailResponse } from '@/api/types'

/**
 * **One feed entry read singly**, for the two things the list leaves out: the
 * bid the viewer lost with on a transfer somebody else won (`data.do`), and
 * **the market value in force when the deal went through** (`data.mv`).
 *
 * `data.do` is the only place a beaten bid survives. While a listing stands, a
 * bid is readable per player from
 * [`usePlayerOffers`](./usePlayerOffers.ts); the moment the listing settles
 * that endpoint answers `ofs: []` with no `uop`, and the beaten bid is kept
 * here instead — see [`activity`](../endpoints.ts) for how that was measured.
 *
 * ## It is asked per purchase row
 *
 * It used to be a dialog's request alone, on the reasoning that a feed of
 * transfers would otherwise fan out into one request per row. It now fans
 * out — deliberately: every purchase row shows what the buyer paid **over or
 * under the market value**, and `data.mv` is the cheapest honest source of
 * that number. One small response per purchase, against a year of daily
 * values per player for the alternative, and the figure is Kickbase's own for
 * the day rather than one read back off a series.
 *
 * `enabled` is still the caller's, because the sale rows and the sale sheet
 * have no use for it.
 *
 * Held for five minutes. A settled transfer's record does not change.
 */
export function useActivityTransferDetail(
  leagueId: string | undefined,
  activityId: string | undefined,
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<TransferDetail> {
  return useQuery({
    queryKey: qk.activityDetail(leagueId ?? 'none', activityId ?? 'none'),
    enabled: enabled && leagueId !== undefined && activityId !== undefined,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      transferDetail(
        await get<ActivityDetailResponse>(
          endpoints.leagues.activity(leagueId as string, activityId as string),
        ),
      ),
  })
}
