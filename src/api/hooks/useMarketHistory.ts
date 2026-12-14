import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { ACTIVITY_TYPE, type ActivitiesFeedResponse } from '@/api/types'
import {
  MARKET_HISTORY_DAYS,
  type MarketHistory,
  type MarketHistoryEntry,
} from '@/components/market/scoutingLab'
import { nowMs } from '@/lib/clock'

/**
 * Entries per request. Six weeks of a league's listings and transfers were
 * 359 and 482 entries in the two leagues probed on 2026-12-14 — Kickbase
 * lists about ten players a day — so this is one request, and two in a busy
 * league. `max` has no cap; this is a size, not a limit.
 */
const PAGE_SIZE = 500

/** A last resort against a feed that never ends: 5 × 500 entries. */
const MAX_PAGES = 5

/**
 * Held for an hour: the line it feeds counts days, and a listing that went up
 * this morning is already on the row as a countdown, from the market.
 */
const STALE_MS = 60 * 60_000

/** `"3,15"` — listings and transfers, and nothing else. */
const FILTER = `${String(ACTIVITY_TYPE.PLAYER_LISTED)},${String(ACTIVITY_TYPE.TRANSFER)}`

/**
 * **When each player was last on the market, as far back as six weeks** — the
 * league feed's listings (type `3`) and transfers (type `15`), paged with
 * `start`/`max` until the oldest entry is older than the window or the feed
 * ends. See [the feed](../../../docs/api/leagues.md#get-v4leaguesleagueidactivitiesfeed).
 *
 * The verdict per player is the Lab's pure module's —
 * [`lastOnMarket`](../../components/market/scoutingLab.ts) — and this only
 * fetches and maps. `enabled` is the Lab being open: nobody else reads it.
 *
 * A failure is nobody's problem: the line is an extra on a row that is
 * complete without it, so a caller draws nothing and says nothing.
 */
export function useMarketHistory(
  leagueId: string | undefined,
  enabled: boolean,
): UseQueryResult<MarketHistory> {
  return useQuery({
    queryKey: qk.marketHistory(leagueId ?? 'none'),
    enabled: enabled && leagueId !== undefined,
    staleTime: STALE_MS,
    queryFn: async (): Promise<MarketHistory> => {
      const cutoff = nowMs() - MARKET_HISTORY_DAYS * 24 * 60 * 60_000
      const entries: MarketHistoryEntry[] = []
      let oldest: number | undefined

      for (let page = 0; page < MAX_PAGES; page += 1) {
        const data = await get<ActivitiesFeedResponse>(
          endpoints.leagues.activitiesFeed(leagueId as string),
          {
            params: {
              start: page * PAGE_SIZE,
              max: PAGE_SIZE,
              filter: FILTER,
            },
          },
        )
        const items = data.af ?? []
        for (const item of items) {
          const at = Date.parse(item.dt)
          if (Number.isNaN(at)) continue
          oldest = at
          if (at < cutoff) continue
          const entry = toEntry(item.t, item.data, at)
          if (entry !== undefined) entries.push(entry)
        }
        // The end of the feed — a short page is the only end-of-feed signal
        // the response gives — or past the window: either way, done.
        if (items.length < PAGE_SIZE) break
        if (oldest !== undefined && oldest < cutoff) break
      }

      return {
        entries,
        /* Complete back to the window when the feed reached past it; when it
           ended sooner (a young league) or the page cap struck first, only
           back to the oldest entry it held — absence before that is not
           "not listed", it is not known. */
        coveredFrom:
          oldest === undefined ? undefined : Math.max(oldest, cutoff),
      }
    },
  })
}

/** One feed entry as a history entry, or `undefined` for anything else. */
function toEntry(
  type: number,
  data: Record<string, unknown> | undefined,
  at: number,
): MarketHistoryEntry | undefined {
  const playerId = data?.pi
  if (typeof playerId !== 'string' || playerId === '') return undefined
  if (type === ACTIVITY_TYPE.PLAYER_LISTED) {
    return { playerId, at, kind: 'listed' }
  }
  if (type === ACTIVITY_TYPE.TRANSFER) {
    if (data?.t === 1) return { playerId, at, kind: 'bought' }
    if (data?.t === 2) return { playerId, at, kind: 'returned' }
  }
  return undefined
}
