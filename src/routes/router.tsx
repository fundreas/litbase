import { createBrowserRouter, Navigate, redirect } from 'react-router'

import { RedirectIfAuthenticated, RequireAuth } from '@/auth/RequireAuth'
import { AppShell } from '@/components/layout/AppShell'
import { LeagueProvider } from '@/league/LeagueProvider'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { legacyDuelsTarget, MATCHCENTER_VIEWS } from '@/lib/matchcenter'
import { HomeRedirect } from '@/routes/HomeRedirect'
import {
  DritteHalbzeitPage,
  DuelDetailPage,
  EventsPage,
  JoinLeaguePage,
  LeagueGate,
  LeaguePage,
  ManagerDetailPage,
  MarketPage,
  ManagerMatchdayPage,
  MatchcenterPage,
  MatchDetailPage,
  MatchdayPage,
  PlayerComparePage,
  PlayerDetailPage,
  PlayersPage,
  PreferencesPage,
  RankingPage,
  SeasonPage,
  SquadPage,
  TeamDetailPage,
  TokenLoginOpenPage,
  TokenLoginPage,
  VorgluehenPage,
  WhatIfPage,
} from '@/routes/lazyPages'

/**
 * Where the app is mounted, taken from Vite's `base`.
 *
 * `/` for `npm run dev` and for any deploy that serves the app at a domain
 * root. GitHub Pages serves a project site under `/<repo>/`, so the Pages
 * workflow builds with `--base=/litbase/` and every route has to resolve
 * beneath that prefix. The trailing slash `BASE_URL` carries is stripped:
 * react-router does tolerate it, but only via a special case in
 * `stripBasename`, and `/litbase` is what the option actually means.
 */
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

/**
 * Route table.
 *
 *   /login                       public
 *   /register                    public
 *   /token-login                 public, also while signed in: how to sign
 *                                in with a token from play.kickbase.com, by
 *                                bookmarklet
 *   /token-login/open            public, also while signed in: where the
 *                                bookmarklet lands, `#t=<Kickbase token>`
 *   /                            redirect to the last used league
 *   /leagues                     resolves to the first league; renders only
 *                                when the account has none
 *   /join                        browse and join leagues
 *   /leagues/:leagueId/<page>    every league-scoped page
 *   /leagues/:leagueId/events              the activity feed,
 *                                          `?filter=news|transfers`
 *   /leagues/:leagueId/league              the league itself: rules, members,
 *                                          battles
 *   /leagues/:leagueId/squad/lineup        the pitch, under the squad
 *   /leagues/:leagueId/squad/live          the running matchday, while it runs
 *   /leagues/:leagueId/squad/whatif        the squad after a round of sales,
 *                                          and `/lineup`
 *   /leagues/:leagueId/market              the transfer market, to buy from
 *   /leagues/:leagueId/market/managers     what the rest of the league is
 *                                          selling
 *   /leagues/:leagueId/market/scouted      the players you have scouted
 *   /leagues/:leagueId/market/lab          every player no manager owns, by
 *                                          predicted points, `?on=market`,
 *                                          `?own=mine`
 *   /leagues/:leagueId/market/offers       your own listings, and the bids on
 *                                          them
 *   /leagues/:leagueId/ranking             the league's season table
 *   /leagues/:leagueId/ranking/battles     one side competition's ranking,
 *                                          `?battle=<type>`
 *   /leagues/:leagueId/whatif/:playerId    a purchase, with the squad and the
 *                                          lineup rearranged around it:
 *                                          `/squad` and `/lineup`,
 *                                          `?bid=<amount>`
 *   /leagues/:leagueId/matchday            every fixture of a matchday
 *   /leagues/:leagueId/matchday/ranking    the matchday's 25 best players
 *   /leagues/:leagueId/dritte-halbzeit     the matchday's report, as a story
 *   /leagues/:leagueId/vorgluehen          the coming matchday, forecast
 *   /leagues/:leagueId/matchcenter         one matchday of the league: the
 *                                          duels in a duel league, its
 *                                          manager ranking everywhere else
 *   /leagues/:leagueId/matchcenter/ranking the matchday's manager ranking
 *   /leagues/:leagueId/matchcenter/managers/:managerId
 *                                          one manager's matchday: pitch,
 *                                          bench, and `/live`
 *   /leagues/:leagueId/duels               redirect to `matchcenter`, the
 *                                          query kept
 *   /leagues/:leagueId/duels/:duelId       one duel, four tabs
 *   /leagues/:leagueId/matchday/:matchId   one match, four tabs
 *   /leagues/:leagueId/preferences         the reader's own settings
 *   /leagues/:leagueId/players/:playerId   one player, four tabs
 *   /leagues/:leagueId/players/:playerId/news  …and LigaInsider's news, where
 *                                          a proxy in front of it is configured
 *   /leagues/:leagueId/compare/:playerId   pick the player to compare him
 *                                          with
 *   /leagues/:leagueId/compare/:playerId/:otherId
 *                                          the two of them, side by side
 *   /leagues/:leagueId/managers/:managerId one manager, six tabs
 *   /leagues/:leagueId/teams               the season: every club, as a table
 *   /leagues/:leagueId/teams/ranking       the season's 25 best players
 *   /leagues/:leagueId/teams/:teamId       one club, four tabs
 *   /leagues/:leagueId/teams/:teamId/news  …and its LigaInsider news, same terms
 *
 * The league id lives in the path, not in context alone, so a refresh, a
 * bookmark or a link shared between managers all resolve to the same view.
 *
 * To add a page: create it under `src/pages`, lazy-export it from
 * `lazyPages.tsx`, add a child route below, and add an entry to
 * `components/layout/navigation.ts`.
 */
export const router = createBrowserRouter(
  [
    {
      path: '/login',
      element: (
        <RedirectIfAuthenticated>
          <LoginPage />
        </RedirectIfAuthenticated>
      ),
    },
    {
      path: '/register',
      element: (
        <RedirectIfAuthenticated>
          <RegisterPage />
        </RedirectIfAuthenticated>
      ),
    },
    // The sign-in with a token carried over from play.kickbase.com, for
    // accounts with Apple or Google sign-in; see docs/pages/token-login.md.
    // No guard on either: the instructions are useful to anyone, and a
    // signed-in user who runs the bookmarklet must end up in the account the
    // token names, not be sent on to the old one.
    { path: '/token-login', element: <TokenLoginPage /> },
    { path: '/token-login/open', element: <TokenLoginOpenPage /> },
    {
      element: <RequireAuth />,
      children: [
        { index: true, element: <HomeRedirect /> },
        { path: 'leagues', element: <LeagueGate /> },
        // Top level, not under /leagues/:leagueId: joining is not scoped to a
        // league, and a user with none has to be able to reach it.
        { path: 'join', element: <JoinLeaguePage /> },
        {
          path: 'leagues/:leagueId',
          element: <LeagueProvider />,
          children: [
            {
              element: <AppShell />,
              children: [
                { index: true, element: <Navigate to="events" replace /> },
                { path: 'events', element: <EventsPage /> },
                // The league itself — its rules, its members and the battles
                // running inside it. Reached by tapping the league card at
                // the top of the drawer and the sidebar, which is the one
                // thing on every screen that names the league; it has no
                // entry in NAV_ITEMS for the same reason a player or a club
                // has none — the way in is the thing that names it.
                { path: 'league', element: <LeaguePage /> },
                // The league's landing page was `/dashboard` until the stat
                // tiles and the standings preview came off it and the event
                // feed became the whole page. Kept as a redirect: it is the
                // URL every bookmark, every shared link and the old
                // league-switcher point at.
                {
                  path: 'dashboard',
                  element: <Navigate to="../events" replace relative="path" />,
                },
                // Three routes, one component: the active view is derived from
                // the segment, so each is linkable and refresh-safe. The pitch
                // is nested **under** the squad rather than a sibling, which is
                // what it always was conceptually and what keeps the drawer's
                // prefix match lighting "Mannschaft" for free.
                //
                // `squad/live` is registered unconditionally — the table is
                // built once, before any league or matchday is known — and the
                // page redirects to the Kader when no matchday is being
                // played, so the URL is a dead end exactly when its tab is
                // missing.
                { path: 'squad', element: <SquadPage /> },
                { path: 'squad/lineup', element: <SquadPage /> },
                { path: 'squad/live', element: <SquadPage /> },
                // "What if I sold them?" — the same scenario page as
                // `whatif/:playerId` below with the purchase taken out of it,
                // so it has two tabs rather than three. It lives **under**
                // `/squad` because that is what it is about and where it is
                // reached from: the Kader's own toolbar, at the left end of
                // it. Nesting it there also keeps the drawer's prefix
                // match lighting *Mannschaft* without a special case.
                { path: 'squad/whatif', element: <WhatIfPage /> },
                { path: 'squad/whatif/lineup', element: <WhatIfPage /> },
                // `/lineup` was the pitch's own route until it moved under
                // `/squad`. Kept as a redirect so an old bookmark lands on the
                // page rather than on the 404.
                //
                // A loader rather than `<Navigate to="../squad/lineup">`: the
                // relative form depends on how `..` counts a pathless layout
                // route, which is a subtlety to get wrong silently. Rebuilding
                // the path from `params` says exactly where it goes.
                {
                  path: 'lineup',
                  loader: ({ params }) =>
                    redirect(`/leagues/${params.leagueId ?? ''}/squad/lineup`),
                },
                // Five routes, one component: the view comes from the
                // segment, as on the squad and season pages. `market/managers`
                // is the rest of the league's listings, `market/scouted` the
                // players you have marked, `market/lab` the free players by
                // predicted points and `market/offers` the seller's
                // side — all registered unconditionally, since whether there
                // is anything in any of them depends on a payload no route can
                // know. The page renders an empty one with its bar intact
                // rather than bouncing the URL.
                { path: 'market', element: <MarketPage /> },
                { path: 'market/managers', element: <MarketPage /> },
                { path: 'market/scouted', element: <MarketPage /> },
                { path: 'market/lab', element: <MarketPage /> },
                { path: 'market/offers', element: <MarketPage /> },
                // "What if I bought him?" — the bid, the sales that would fund
                // it and the lineup it would change, on one page. The player
                // is in the path and **required**: the whole page is about one
                // purchase, and there is no scenario without a target.
                //
                // The tabs are segments, as on the squad page. These have to
                // stay **siblings with the same element**: React then keeps the
                // one page mounted across them, and the scenario — which lives
                // in memory only — survives the switch. `WhatIfPage.test.tsx`
                // holds that.
                { path: 'whatif/:playerId', element: <WhatIfPage /> },
                { path: 'whatif/:playerId/squad', element: <WhatIfPage /> },
                { path: 'whatif/:playerId/lineup', element: <WhatIfPage /> },
                // Two routes, one component — the view comes from the segment,
                // as on the market and season pages. `ranking/battles` is the
                // standings of one of the league's side competitions, the
                // battle itself in `?battle=<type>`; it is registered
                // unconditionally, because whether a league runs battles is in
                // a payload no route can see, and the view says so itself
                // rather than bouncing the URL.
                { path: 'ranking', element: <RankingPage /> },
                { path: 'ranking/battles', element: <RankingPage /> },
                // The competition's own fixtures, and one match in detail.
                // Four routes for the detail, one component — the tab comes
                // from the segment, as on the squad and duel-detail pages.
                //
                // `:matchId` alone is enough: the matchday is resolved from
                // the season's fixture list, so a link cannot carry a `?day=`
                // that disagrees with the match it names.
                { path: 'matchday', element: <MatchdayPage /> },
                // Declared before `:matchId` for readability only — React
                // Router ranks a static segment above a dynamic one whatever
                // the array order, and match ids are numeric, so `ranking`
                // can never be mistaken for one.
                { path: 'matchday/ranking', element: <MatchdayPage /> },
                { path: 'matchday/:matchId', element: <MatchDetailPage /> },
                {
                  path: 'matchday/:matchId/lineup',
                  element: <MatchDetailPage />,
                },
                {
                  path: 'matchday/:matchId/ranking',
                  element: <MatchDetailPage />,
                },
                // **Live** — the match's Kickbase actions as a log. Registered
                // unconditionally like `duels/:duelId/live`: before kick-off
                // the tab is off the bar and the page says so itself.
                {
                  path: 'matchday/:matchId/live',
                  element: <MatchDetailPage />,
                },
                // The matchday's report, as a swipeable story. `?day=N`
                // chooses the matchday; starting it is never in the URL, so a
                // refresh lands on the button (see useStartOnArrival).
                // No sub-routes: the story is a layer over this page rather
                // than a view of its own, so there is nothing else to address.
                { path: 'dritte-halbzeit', element: <DritteHalbzeitPage /> },
                // The **coming** matchday, forecast as the same kind of
                // story. No `?day=`: there is only ever one matchday it can
                // be about, the competition's current one, because Kickbase
                // holds one lineup per manager and it is this weekend's. A
                // closed matchday reached by URL redirects to its Dritte
                // Halbzeit, which is the page that can answer for it.
                //
                // Unlisted in the drawer on purpose: the *Dritte Halbzeit*
                // entry leads to the page that carries both cards, and a
                // second entry would make two features out of one gesture.
                { path: 'vorgluehen', element: <VorgluehenPage /> },
                // **Matchcenter** — one matchday of the league. Two views in a
                // duel league (the pairings, and the matchday's manager
                // ranking), the ranking alone everywhere else; the page reads
                // which one a URL means off the league's mode, see
                // `lib/matchcenter.ts`. Declared before the manager matchday
                // for readability only — `ranking` and `managers` are both
                // static, and the second is a segment deeper.
                { path: 'matchcenter', element: <MatchcenterPage /> },
                { path: 'matchcenter/ranking', element: <MatchcenterPage /> },
                // **One manager's matchday**, opened from a row of the
                // Matchcenter's ranking: summary, pitch and bench, and the live
                // log. Under `matchcenter` so the drawer's prefix test keeps
                // that entry lit; `?day=N` names the matchday, as on the duel.
                {
                  path: 'matchcenter/managers/:managerId',
                  element: <ManagerMatchdayPage />,
                },
                {
                  path: 'matchcenter/managers/:managerId/live',
                  element: <ManagerMatchdayPage />,
                },
                // The Matchcenter was `/duels` and `/duels/ranking`, duel
                // leagues only, until it became a page every league has. Kept
                // as redirects so a bookmark or a shared link lands where it
                // meant to, **query string and all** — a `?day=11` that was
                // dropped on the way would quietly open the wrong matchday.
                // Loaders rebuilding the path from `params`, as `lineup` and
                // `table` do. React Router ranks the static `duels/ranking`
                // above `duels/:duelId` whatever the order, and a duel id is
                // two user ids joined with `-`, so neither can catch a duel.
                {
                  path: 'duels',
                  loader: ({ params, request }) =>
                    redirect(
                      legacyDuelsTarget(
                        params.leagueId ?? '',
                        request.url,
                        MATCHCENTER_VIEWS.duels,
                      ),
                    ),
                },
                {
                  path: 'duels/ranking',
                  loader: ({ params, request }) =>
                    redirect(
                      legacyDuelsTarget(
                        params.leagueId ?? '',
                        request.url,
                        MATCHCENTER_VIEWS.ranking,
                      ),
                    ),
                },
                // `:duelId` is both manager ids joined with `-`. Four routes,
                // one component — the tab comes from the segment, so each view
                // is linkable and survives a refresh, as on the squad page.
                //
                // They stayed at `/duels` when the list moved to the
                // Matchcenter: every duel link and bookmark keeps working, and
                // `alsoMatches: ['duels']` keeps *Matchcenter* lit here.
                { path: 'duels/:duelId', element: <DuelDetailPage /> },
                { path: 'duels/:duelId/ranking', element: <DuelDetailPage /> },
                // **Vergleich** — the two squads compared, head to head.
                { path: 'duels/:duelId/h2h', element: <DuelDetailPage /> },
                // **Live** — both elevens' actions as they happen. In the tab
                // bar only while a fielded player's match runs; the URL itself
                // stays valid after the whistle and shows the finished log.
                { path: 'duels/:duelId/live', element: <DuelDetailPage /> },
                // The competition's clubs as a table, and one club in detail.
                // **Saison** — the table and the season's player ranking, two
                // views of one page as on the matchday and squad pages.
                //
                // The path is still `teams` after the page was renamed,
                // because the club page lives *under* it: moving the parent
                // would have meant either orphaning `/teams/:teamId` or
                // rewriting every crest link in the app for a word in the
                // drawer. The list being the **parent** of the detail route
                // rather than a sibling is also what keeps `isNavItemActive`'s
                // prefix test lighting *Saison* when you tap into a club.
                //
                // `teams/ranking` is registered before `teams/:teamId` for
                // readability only — React Router ranks a static segment above
                // a dynamic one however they are ordered, the same arrangement
                // `matchday/ranking` and `matchday/:matchId` already rely on.
                { path: 'teams', element: <SeasonPage /> },
                { path: 'teams/ranking', element: <SeasonPage /> },
                // `/table` was the Bundesliga-table stub's own route until the
                // page was built as `/teams` — the same table, finally
                // rendered, plus the Kickbase-points view and a way into each
                // club. Kept as a redirect so an old bookmark lands on the page
                // rather than on the 404, exactly as `/lineup` does above, and
                // rebuilt from `params` for the same reason.
                {
                  path: 'table',
                  loader: ({ params }) =>
                    redirect(`/leagues/${params.leagueId ?? ''}/teams`),
                },
                // One manager, five routes, one component — the tab comes
                // from the segment, as everywhere else. Reached by tapping a
                // manager's name or face: a row of either standings, a duel's
                // scoreline, a player's owner, a transfer in the feed. No
                // drawer entry of its own, but `alsoMatches` on *Rangliste*
                // keeps that entry lit, since the standings are the list every
                // manager on the page came out of.
                //
                // `?day=` selects the matchday the Aufstellung tab shows and
                // rides along on every tab link, exactly as on the duel
                // detail page.
                //
                // `…/performance` is the manager's season of duels. Registered
                // unconditionally, like `squad/live` above: whether
                // a league plays duels is in a payload no route can see, so the
                // page renders the view's own "this league plays no duels"
                // rather than bouncing a URL whose tab is simply missing.
                { path: 'managers/:managerId', element: <ManagerDetailPage /> },
                {
                  path: 'managers/:managerId/squad',
                  element: <ManagerDetailPage />,
                },
                {
                  path: 'managers/:managerId/performance',
                  element: <ManagerDetailPage />,
                },
                {
                  path: 'managers/:managerId/statistics',
                  element: <ManagerDetailPage />,
                },
                {
                  path: 'managers/:managerId/events',
                  element: <ManagerDetailPage />,
                },
                // The Details tab became a drawer off the header on
                // 2026-12-28. Kept as a redirect so an old link lands on the
                // manager rather than on the not-found page.
                {
                  path: 'managers/:managerId/details',
                  element: <Navigate to=".." replace relative="path" />,
                },
                // The reader's own settings — the theme, and which corner the
                // dots menu hangs in. Nothing about it is league-scoped; it
                // lives here because the header, the drawer and the way back
                // are all built from a league, and a route beside `/join`
                // would have none of them. Reached from the avatar in the
                // header, so it has no entry in NAV_ITEMS — the drawer and the
                // dots sheet list the league's pages, and this is not one.
                { path: 'preferences', element: <PreferencesPage /> },
                { path: 'players', element: <PlayersPage /> },
                // Four routes, one component, as on the squad and duel-detail
                // pages: the bottom bar's tab is read out of the segment, so
                // each view is linkable and survives a refresh.
                { path: 'players/:playerId', element: <PlayerDetailPage /> },
                {
                  path: 'players/:playerId/performance',
                  element: <PlayerDetailPage />,
                },
                {
                  path: 'players/:playerId/market',
                  element: <PlayerDetailPage />,
                },
                {
                  path: 'players/:playerId/transfers',
                  element: <PlayerDetailPage />,
                },
                // LigaInsider's news about this player, read through the
                // proxy in front of ligainsider.de. Registered
                // unconditionally, like `squad/live`: whether the
                // tab exists depends on a build-time variable *and* on a
                // table the app has to fetch, neither of which this file can
                // see. The page redirects to the player's Details when it
                // does not, so the URL is a dead end exactly where the tab is
                // missing.
                {
                  path: 'players/:playerId/news',
                  element: <PlayerDetailPage />,
                },
                // **Vergleich** — two players side by side. Two routes, one
                // component, as on the squad and player pages: the picker is
                // the route without a second id, and the comparison is the one
                // with it, so both are linkable and survive a refresh. Both
                // players are in the **path** rather than in a query, for the
                // same reason the league id is: a comparison sent to another
                // manager has to open as that comparison.
                //
                // No entry in NAV_ITEMS, like a player or a club: there is no
                // such thing as *the* comparison, and the way in is a player —
                // the chip in his header, or the bid dialog on Transfermarkt.
                { path: 'compare/:playerId', element: <PlayerComparePage /> },
                {
                  path: 'compare/:playerId/:otherId',
                  element: <PlayerComparePage />,
                },
                // One club, four routes, one component — the tab comes from
                // the segment, as everywhere else. Reached by tapping a crest
                // on a player or a match rather than from the drawer: a club
                // is a detail page, and its way in is the thing that names it.
                //
                // `teams/:teamId/live` is registered unconditionally, like
                // `squad/live`: the table is built once, before any matchday
                // is known, and the page redirects to the club's Übersicht
                // when none of its fixtures is running — so the URL is a dead
                // end exactly when its tab is missing.
                { path: 'teams/:teamId', element: <TeamDetailPage /> },
                { path: 'teams/:teamId/squad', element: <TeamDetailPage /> },
                { path: 'teams/:teamId/matches', element: <TeamDetailPage /> },
                { path: 'teams/:teamId/live', element: <TeamDetailPage /> },
                // The club's news on LigaInsider — the same arrangement as
                // the player's above, and the same redirect when there is no
                // proxy or no page for this club.
                { path: 'teams/:teamId/news', element: <TeamDetailPage /> },
              ],
            },
          ],
        },
      ],
    },
    { path: '*', element: <NotFoundPage /> },
  ],
  { basename },
)
