/**
 * **Where the Matchcenter's views live, and which one a URL means.**
 *
 * Pure, and out of the [page](../pages/MatchcenterPage.tsx), because the rule
 * it encodes is the one that differs between league types and is easiest to
 * get subtly wrong:
 *
 *   /leagues/:id/matchcenter          duel league → Duelle, otherwise Rangliste
 *   /leagues/:id/matchcenter/ranking  Rangliste, in every league
 *
 * A league without duels has one view, so both URLs name it — no redirect
 * between them, because a hop would be all it bought. The page's own links in
 * such a league always use the bare one.
 *
 * The [manager matchday page](../pages/ManagerMatchdayPage.tsx) lives under
 * the same segment, so the drawer's prefix test lights *Matchcenter* there
 * without a special case.
 */

/** The path segment the page lives under, after `/leagues/:leagueId/`. */
export const MATCHCENTER_SEGMENT = 'matchcenter'

/** The page's two views. Their values are also the tab-bar values. */
export const MATCHCENTER_VIEWS = { duels: 'duels', ranking: 'ranking' } as const
export type MatchcenterView =
  (typeof MATCHCENTER_VIEWS)[keyof typeof MATCHCENTER_VIEWS]

/** The manager matchday page's two views, and the segment each is reached by. */
export const MANAGER_MATCHDAY_TABS = { lineup: 'lineup', live: 'live' } as const
export type ManagerMatchdayTab =
  (typeof MANAGER_MATCHDAY_TABS)[keyof typeof MANAGER_MATCHDAY_TABS]

/**
 * The view a Matchcenter URL shows. The pairings exist only in a duel league;
 * everywhere else every URL of the page is the Rangliste.
 */
export function matchcenterView(
  pathname: string,
  isDuelMode: boolean,
): MatchcenterView {
  if (!isDuelMode) return MATCHCENTER_VIEWS.ranking
  return pathname.endsWith(`/${MATCHCENTER_VIEWS.ranking}`)
    ? MATCHCENTER_VIEWS.ranking
    : MATCHCENTER_VIEWS.duels
}

/** `?day=N`, or nothing while the matchday is not known yet. */
function dayQuery(day: number | undefined): string {
  return day === undefined ? '' : `?day=${String(day)}`
}

/**
 * The URL of one Matchcenter view, `?day=` riding along. In a league without
 * duels the Rangliste is the bare URL — there is no other view for it to be
 * told apart from.
 */
export function matchcenterPath(
  leagueId: string,
  view: MatchcenterView,
  isDuelMode: boolean,
  day?: number,
): string {
  const base = `/leagues/${leagueId}/${MATCHCENTER_SEGMENT}`
  const segment =
    isDuelMode && view === MATCHCENTER_VIEWS.ranking
      ? `/${MATCHCENTER_VIEWS.ranking}`
      : ''
  return `${base}${segment}${dayQuery(day)}`
}

/** The [manager matchday page](../pages/ManagerMatchdayPage.tsx), one view of it. */
export function managerMatchdayPath(
  leagueId: string,
  managerId: string,
  day: number | undefined,
  tab: ManagerMatchdayTab = MANAGER_MATCHDAY_TABS.lineup,
): string {
  const segment = tab === MANAGER_MATCHDAY_TABS.live ? `/${tab}` : ''
  return `/leagues/${leagueId}/${MATCHCENTER_SEGMENT}/managers/${managerId}${segment}${dayQuery(day)}`
}

/** The manager matchday page's view, read off its path. */
export function managerMatchdayTab(pathname: string): ManagerMatchdayTab {
  return pathname.endsWith(`/${MANAGER_MATCHDAY_TABS.live}`)
    ? MANAGER_MATCHDAY_TABS.live
    : MANAGER_MATCHDAY_TABS.lineup
}

/**
 * **Where an old `/duels` URL goes now** — the page was `/duels` and
 * `/duels/ranking` until it became the Matchcenter. The query string is kept
 * whole, so a bookmarked `?day=11` still opens matchday 11.
 */
export function legacyDuelsTarget(
  leagueId: string,
  requestUrl: string,
  view: MatchcenterView,
): string {
  const { search } = new URL(requestUrl)
  const segment =
    view === MATCHCENTER_VIEWS.ranking ? `/${MATCHCENTER_VIEWS.ranking}` : ''
  return `/leagues/${leagueId}/${MATCHCENTER_SEGMENT}${segment}${search}`
}
