import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { transferDetail, type TransferDetail } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { ActivityDetailResponse } from '@/api/types'

/**
 * **One feed entry read singly**, for the one thing the list leaves out: the
 * bid the viewer lost with on a transfer somebody else won, `data.do`.
 *
 * It is the only place that number survives. While a listing stands, a bid is
 * readable per player from
 * [`usePlayerOffers`](./usePlayerOffers.ts); the moment the listing settles
 * that endpoint answers `ofs: []` with no `uop`, and the beaten bid is kept
 * here instead — see [`activity`](../endpoints.ts) for how that was measured.
 *
 * `enabled` is the caller's, and the caller is a dialog: this is asked **when
 * a transfer sheet opens**, never per feed row. A feed is mostly other
 * people's deals and would otherwise fan out into one request per row for a
 * field that is set on about one purchase in six.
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
