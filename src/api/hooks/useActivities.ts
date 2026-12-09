import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import type { LeagueActivity } from '@/api/models'
import { qk } from '@/api/queryKeys'
import {
  ACTIVITY_TYPE,
  type ActivitiesFeedResponse,
  type ActivityAchievementData,
  type ActivityBonusData,
  type ActivityItem,
  type ActivityLeagueData,
  type ActivityListingData,
  type ActivityManagerData,
  type ActivityMatchdayData,
  type ActivityTransferData,
} from '@/api/types'

/**
 * How many entries one request asks for.
 *
 * The API's own default, and about two screens of rows. A page that is
 * **shorter than this** is the end of the feed — the response carries no
 * total and no cursor, so that is the only signal there is.
 */
export const ACTIVITIES_PAGE_SIZE = 25

/**
 * The event types the feed asks for — **everything but a player being
 * listed** (`3`).
 *
 * Listings are nine entries in ten: Kickbase puts a player on the market about
 * once an hour, so a feed that carried them was a market log with the odd
 * transfer in it, and the market page already shows the same players. Sent as
 * the API's `filter`, so the pages that arrive are the rows that render — a
 * page filtered client-side could come back empty and stop the scroll while
 * the feed still had entries.
 *
 * Only decoded types are listed; a code this list does not name will never
 * arrive, which is also why `unknown` is a mapper fallback rather than a row.
 */
const FEED_TYPES = [
  ACTIVITY_TYPE.MANAGER_JOINED,
  ACTIVITY_TYPE.MANAGER_LEFT,
  ACTIVITY_TYPE.TRANSFER,
  ACTIVITY_TYPE.MATCHDAY_FINISHED,
  ACTIVITY_TYPE.LOGIN_BONUS,
  ACTIVITY_TYPE.ACHIEVEMENT,
  ACTIVITY_TYPE.LEAGUE_FOUNDED,
].join(',')

/**
 * **Transfers and nothing else**, for the feed's *Transfers* chip.
 *
 * Sent as the API's `filter` for exactly the reason the list above is: a page
 * narrowed *here* is a page of rows that render, and the sentinel at the
 * bottom can trust that a short page is the end of the feed. Picking transfers
 * out of a full page client-side would produce empty screens that stop the
 * scroll while the league's history goes on below them — the same trap the
 * [manager page](../../components/events/ActivityFeed.tsx)'s Verlauf tab lives
 * with, and only lives with because the API has no manager filter at all.
 */
const TRANSFER_TYPES = String(ACTIVITY_TYPE.TRANSFER)

/** Which slice of the feed is being read — see {@link useActivities}. */
export type ActivityScope = 'all' | 'transfers'

const SCOPE_FILTER: Record<ActivityScope, string> = {
  all: FEED_TYPES,
  transfers: TRANSFER_TYPES,
}

/**
 * The league's event log, one page at a time.
 *
 * An **infinite query**: `?start=` is the page parameter, the offset of the
 * first entry wanted, and the next offset is simply the number of entries
 * fetched so far. The cache entry is the pages themselves, so scrolling back
 * to the events page shows everything already loaded rather than the first page
 * again; `select` flattens and maps them, and — as everywhere — is a
 * module-level constant so it is memoised on identity.
 *
 * The first page goes stale after a minute rather than the default two: the
 * feed is the one place a transfer someone else just made shows up, and it is
 * read right after making one's own.
 */
export function useActivities(
  leagueId: string | undefined,
  options: {
    /**
     * Which type codes to ask for. **Part of the query key**, because two
     * scopes are two different sequences of pages: entry 25 of the whole feed
     * and entry 25 of the transfers are different entries, and `?start=` is
     * an offset into whichever list the server built.
     */
    scope?: ActivityScope
    /**
     * Off entirely. The feed's *News* chip shows ligainsider articles and
     * nothing from Kickbase, so it does not page this feed at all — and a
     * query left running under it would keep loading pages nobody is looking
     * at.
     */
    enabled?: boolean
  } = {},
): UseInfiniteQueryResult<LeagueActivity[]> {
  const scope = options.scope ?? 'all'

  return useInfiniteQuery({
    queryKey: qk.activitiesFeed(leagueId ?? 'none', scope),
    enabled: leagueId !== undefined && options.enabled !== false,
    staleTime: 60_000,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      get<ActivitiesFeedResponse>(
        endpoints.leagues.activitiesFeed(leagueId as string),
        {
          params: {
            start: pageParam,
            max: ACTIVITIES_PAGE_SIZE,
            filter: SCOPE_FILTER[scope],
          },
        },
      ),
    getNextPageParam: (lastPage, pages) =>
      (lastPage.af ?? []).length < ACTIVITIES_PAGE_SIZE
        ? undefined
        : pages.reduce((count, page) => count + (page.af ?? []).length, 0),
    select: selectActivities,
  })
}

function selectActivities(
  data: InfiniteData<ActivitiesFeedResponse>,
): LeagueActivity[] {
  return data.pages.flatMap((page) => (page.af ?? []).map(toActivity))
}

/**
 * Decode one entry by its type code. `data` is typed loosely on the wire
 * because its shape depends on `t`; the cast happens here, once, against the
 * shapes documented in `types.ts`.
 */
export function toActivity(item: ActivityItem): LeagueActivity {
  const base = { id: item.i, at: item.dt, commentCount: item.coc ?? 0 }
  const data = item.data ?? {}

  switch (item.t) {
    case ACTIVITY_TYPE.PLAYER_LISTED: {
      const listing = data as unknown as ActivityListingData
      return {
        ...base,
        kind: 'listed',
        playerId: listing.pi,
        playerName: playerName(listing.fn, listing.ln),
        teamId: listing.tid,
        marketValue: listing.mv,
        playerImage: listing.pim,
        teamImage: listing.tim,
      }
    }
    case ACTIVITY_TYPE.TRANSFER: {
      const transfer = data as unknown as ActivityTransferData
      const isSale = transfer.t === 2
      return {
        ...base,
        kind: 'transfer',
        playerId: transfer.pi,
        playerName: transfer.pn,
        teamId: transfer.tid,
        direction: isSale ? 'sold' : 'bought',
        managerName: (isSale ? transfer.slr : transfer.byr) ?? '',
        // Carried through as they arrive, missing side and all: the side the
        // payload leaves out *is* Kickbase, and that is what tells a flip
        // from a deal with another manager.
        buyerName: transfer.byr,
        sellerName: transfer.slr,
        price: transfer.trp,
        playerImage: transfer.pim,
        teamImage: transfer.tim,
      }
    }
    case ACTIVITY_TYPE.MANAGER_JOINED:
    case ACTIVITY_TYPE.MANAGER_LEFT: {
      const manager = data as unknown as ActivityManagerData
      return {
        ...base,
        kind: item.t === ACTIVITY_TYPE.MANAGER_JOINED ? 'joined' : 'left',
        managerId: manager.i,
        managerName: manager.n,
        managerImage: manager.uim,
      }
    }
    case ACTIVITY_TYPE.MATCHDAY_FINISHED: {
      const matchday = data as unknown as Partial<ActivityMatchdayData>
      // `data` is `{}` when the viewer sat the matchday out; the entry still
      // marks the moment the matchday was scored, so it is kept — without a
      // day the label falls back to the generic form.
      return {
        ...base,
        kind: 'matchday',
        day: matchday.day ?? 0,
        label: matchday.mdln ?? 'Spieltag',
        placement: matchday.pl,
      }
    }
    case ACTIVITY_TYPE.ACHIEVEMENT: {
      const achievement = data as unknown as ActivityAchievementData
      return {
        ...base,
        kind: 'achievement',
        achievementType: achievement.t,
        title: achievement.n,
        description: achievement.d,
      }
    }
    case ACTIVITY_TYPE.LOGIN_BONUS: {
      const bonus = data as unknown as ActivityBonusData
      return { ...base, kind: 'bonus', amount: bonus.bn, day: bonus.day }
    }
    case ACTIVITY_TYPE.LEAGUE_FOUNDED: {
      const league = data as unknown as ActivityLeagueData
      return { ...base, kind: 'founded', leagueName: league.lnm }
    }
    default:
      return { ...base, kind: 'unknown', type: item.t }
  }
}

/** `"Tom Bischof"`, or just `"Bernardo"` for a player with no first name. */
function playerName(first: string | undefined, last: string): string {
  return first === undefined || first === '' ? last : `${first} ${last}`
}
