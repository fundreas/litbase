import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { toActivity } from '@/api/hooks/useActivities'
import type { TransferActivity } from '@/api/models'
import { qk } from '@/api/queryKeys'
import { ACTIVITY_TYPE, type ActivitiesFeedResponse } from '@/api/types'

/**
 * How many entries one request asks for.
 *
 * Small on purpose: this is asked every few seconds and only ever read for
 * deals struck in the last minute. Several listings can settle in the same
 * minute — a busy league clears four or five at once — and the request is
 * already narrowed to transfers, so eight is a comfortable margin over the
 * most that has been seen settling together.
 */
export const SETTLED_TRANSFERS_PAGE_SIZE = 8

/**
 * How often it is asked while a row is waiting for its buyer.
 *
 * Settlement was measured landing in the feed within about 15 seconds of
 * expiry, and the row holds its *settling* state until the answer comes, so
 * this is the resolution of that wait: five or so polls across the window a
 * sale normally arrives in, and none at all the rest of the time.
 */
export const SETTLED_TRANSFERS_POLL_MS = 3_000

/**
 * **The last few transfers in the league**, for the market rows whose clock
 * has just run out.
 *
 * The market payload never names a buyer — a settled listing is simply gone
 * from the next response — so [the market page](../../pages/MarketPage.tsx)
 * asks the event log instead and matches the entries against the listing it is
 * holding on screen. See [`settlementOf`](../settlement.ts), which is where
 * the matching lives and where it is tested.
 *
 * **Deliberately not [`useActivities`](./useActivities.ts).** That is the
 * events page's infinite query, keyed by its pages, cached for a minute and
 * read by a feed somebody is scrolling. This one asks for a single short page
 * of transfers only, holds nothing, and polls hard for a few seconds at a
 * time; pointing a poll at the feed's cache entry would drop the reader's
 * loaded pages under them every three seconds. The *mapper* is shared, because
 * a transfer entry is a transfer entry.
 *
 * `enabled` is the whole cost control: the query exists only while at least
 * one row on screen is settling, and the page passes `false` the moment the
 * last of them has been resolved. `staleTime: 0` so each settlement starts
 * from a fresh read rather than from whatever the last one left behind.
 */
export function useSettledTransfers(
  leagueId: string | undefined,
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<TransferActivity[]> {
  return useQuery({
    queryKey: qk.marketSettlement(leagueId ?? 'none'),
    enabled: enabled && leagueId !== undefined,
    staleTime: 0,
    refetchInterval: SETTLED_TRANSFERS_POLL_MS,
    queryFn: async () => {
      const data = await get<ActivitiesFeedResponse>(
        endpoints.leagues.activitiesFeed(leagueId as string),
        {
          params: {
            start: 0,
            max: SETTLED_TRANSFERS_PAGE_SIZE,
            // Transfers and nothing else: a league's feed is nine parts
            // listings, and a page of those would answer no question here.
            filter: String(ACTIVITY_TYPE.TRANSFER),
          },
        },
      )
      return (data.af ?? [])
        .map(toActivity)
        .filter((activity) => activity.kind === 'transfer')
    },
  })
}
