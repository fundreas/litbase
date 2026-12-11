/**
 * `GET /v4/leagues/{leagueId}/activitiesFeed?start=&max=` — the league's
 * activity feed, **without anything stamped after the instant**.
 *
 * The feed is newest first and every entry carries its time (`dt`), so the
 * cut is a filter. Paging has to survive it: the app asks for `max` entries
 * from `start` and stops when a page comes back short, so the rewinder reads
 * raw pages until it has `start + max` entries at or before the instant (or
 * the feed runs out) and answers with that window of the filtered feed.
 */

import type { ActivitiesFeedResponse, ActivityItem } from '@/api/types'

import { defineRewinder } from '../registry'

/** Raw pages read at most per request, so a replay far back stays bounded. */
const MAX_RAW_PAGES = 20
const DEFAULT_PAGE_SIZE = 25

export const activitiesRewinder = defineRewinder<ActivitiesFeedResponse>({
  name: 'Aktivitäten',
  pattern: /^\/v4\/leagues\/(?<leagueId>[^/]+)\/activitiesFeed$/,
  async rewind(raw, ctx, request) {
    const start = Number(request.query.start ?? 0) || 0
    const max =
      Number(request.query.max ?? DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE
    const extra: Record<string, string> = {}
    for (const [key, value] of Object.entries(request.query)) {
      if (key !== 'start' && key !== 'max') extra[key] = value
    }

    const kept: ActivityItem[] = []
    let rawStart = 0
    for (
      let page = 0;
      page < MAX_RAW_PAGES && kept.length < start + max;
      page += 1
    ) {
      const chunk =
        rawStart === start && page === 0 && start === 0
          ? raw
          : await ctx.read<ActivitiesFeedResponse>(request.path, {
              ...extra,
              start: rawStart,
              max,
            })
      const items = chunk.af ?? []
      kept.push(...items.filter((item) => isAtOrBefore(item.dt, ctx.instant)))
      if (items.length < max) break
      rawStart += items.length
    }

    return { ...raw, af: kept.slice(start, start + max) }
  },
})

function isAtOrBefore(at: string | undefined, instant: number): boolean {
  if (at === undefined) return true
  const time = Date.parse(at)
  return Number.isNaN(time) || time <= instant
}
