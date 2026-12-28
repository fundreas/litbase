/**
 * Central query-key factory.
 *
 * Keys are hierarchical so invalidation can be coarse or precise:
 *   queryClient.invalidateQueries({ queryKey: qk.league(leagueId) })  // all of one league
 *   queryClient.invalidateQueries({ queryKey: qk.squad(leagueId) })   // just the squad
 *
 * Every league-scoped key starts with `['league', leagueId]`, which is what
 * lets the app drop a whole league's cache when the user switches leagues.
 */
export const qk = {
  user: {
    all: ['user'] as const,
    settings: () => [...qk.user.all, 'settings'] as const,
  },

  leagues: {
    all: ['leagues'] as const,
    selection: () => [...qk.leagues.all, 'selection'] as const,
  },

  /** Joinable-league browsing. Separate from `leagues`, which is membership. */
  joinable: {
    all: ['joinable'] as const,
    recommended: () => [...qk.joinable.all, 'recommended'] as const,
    /** Filters are part of the key, so each combination caches separately. */
    list: (filters: {
      query?: string
      competitionId?: string
      gameMode?: number
    }) =>
      [
        ...qk.joinable.all,
        'list',
        filters.query ?? '',
        filters.competitionId ?? '',
        filters.gameMode ?? '',
      ] as const,
  },

  competitions: {
    all: ['competitions'] as const,
    list: () => [...qk.competitions.all, 'list'] as const,
  },

  /**
   * The ligainsider link table — one static file shipped with the app, see
   * [`useLigainsider`](./hooks/useLigainsider.ts). Scoped to nothing: it is a
   * property of the build, not of a league or a competition.
   */
  ligainsider: ['ligainsider'] as const,

  /**
   * One ligainsider news list, by the **path of its first page** — a player's
   * page or a club's `verein/news/`. The path, not the Kickbase id, because
   * the path is what is fetched and what the pagination hands back; two
   * Kickbase ids never share one.
   *
   * A child of {@link ligainsider} for the same reason the table is scoped to
   * nothing: it belongs to the site being read, not to a league.
   */
  ligainsiderNews: (path: string) => [...qk.ligainsider, 'news', path] as const,

  /**
   * **One player's first page of ligainsider news**, by that page's path —
   * what [`useSquadNews`](./hooks/useSquadNews.ts) reads for the
   * [activity feed](./hooks/useActivities.ts).
   *
   * A **sibling** of {@link ligainsiderNews} and deliberately not the same
   * key, though it fetches the same URL: that one holds an *infinite* query,
   * whose cache entry is `{ pages, pageParams }`, and a plain query writing a
   * single page under it would leave the news tab reading a shape it does not
   * have. One page is also all this one ever wants, so there is nothing to
   * share but a request.
   */
  squadNewsPage: (path: string) =>
    [...qk.ligainsider, 'squadNews', path] as const,

  league: (leagueId: string) => ['league', leagueId] as const,
  leagueMe: (leagueId: string) => [...qk.league(leagueId), 'me'] as const,
  leagueOverview: (leagueId: string) =>
    [...qk.league(leagueId), 'overview'] as const,
  ranking: (leagueId: string) => [...qk.league(leagueId), 'ranking'] as const,
  /**
   * The same endpoint scoped to one matchday (`?dayNumber=`). Kept as a child
   * of `ranking` so invalidating the standings drops every matchday with it.
   */
  rankingDay: (leagueId: string, day: number) =>
    [...qk.ranking(leagueId), 'day', day] as const,
  /**
   * One battle's standings, by type code.
   *
   * A sibling of {@link ranking} rather than a child of it: the two are
   * different endpoints ranking the same managers by different figures, and
   * dropping the league table should not drop seven battle tables with it.
   * Each type is its own entry — one request per battle, there is no call
   * that answers for all of them.
   */
  battle: (leagueId: string, type: number) =>
    [...qk.league(leagueId), 'battle', type] as const,
  squad: (leagueId: string) => [...qk.league(leagueId), 'squad'] as const,
  /** Another manager's squad, including which players they have fielded. */
  managerSquad: (leagueId: string, userId: string) =>
    [...qk.league(leagueId), 'manager', userId, 'squad'] as const,
  /**
   * One manager's squad **as it stood on one matchday**.
   *
   * Keyed by matchday, unlike {@link managerSquad} — this endpoint answers
   * differently per `dayNumber`, so each day is its own entry. Hung under the
   * same `manager` prefix, so invalidating a manager drops every matchday of
   * theirs with it.
   */
  matchdaySquad: (leagueId: string, userId: string, day: number) =>
    [...qk.managerSquad(leagueId, userId), 'day', day] as const,
  /**
   * One manager's every season in the league. Under the same `manager` prefix
   * as their squad, so dropping a manager drops their history too.
   */
  managerPerformance: (leagueId: string, userId: string) =>
    [...qk.league(leagueId), 'manager', userId, 'performance'] as const,
  /** One manager's season at a glance — `/dashboard`. */
  managerDashboard: (leagueId: string, userId: string) =>
    [...qk.league(leagueId), 'manager', userId, 'dashboard'] as const,
  managerBudgetEstimate: (leagueId: string, userId: string) =>
    [...qk.league(leagueId), 'manager', userId, 'budgetEstimate'] as const,
  /** One manager's completed deals, every page of them. */
  managerTransfers: (leagueId: string, userId: string) =>
    [...qk.league(leagueId), 'manager', userId, 'transfers'] as const,
  /**
   * One player's detail. **Not scoped to a matchday** — the response carries
   * every matchday's points in `ph`, so one cache entry serves them all.
   */
  playerDetail: (leagueId: string, playerId: string) =>
    [...qk.league(leagueId), 'player', playerId] as const,
  /**
   * Everything else about one player, hung under {@link playerDetail} so a
   * single `invalidateQueries` on that key drops the whole detail page.
   */
  playerPerformance: (leagueId: string, playerId: string) =>
    [...qk.playerDetail(leagueId, playerId), 'performance'] as const,
  /**
   * Market-value history. **Not keyed by window** — only `/365` returns data
   * and the shorter windows are slices of it, so all four share one entry.
   */
  playerMarketValue: (leagueId: string, playerId: string) =>
    [...qk.playerDetail(leagueId, playerId), 'marketValue'] as const,
  playerTransfers: (leagueId: string, playerId: string) =>
    [...qk.playerDetail(leagueId, playerId), 'transfers'] as const,
  /**
   * The player's market state and the viewer's bid on him — a **different**
   * endpoint to {@link playerTransfers}, despite the neighbouring paths.
   */
  playerOffers: (leagueId: string, playerId: string) =>
    [...qk.playerDetail(leagueId, playerId), 'offers'] as const,
  /**
   * One player in **one matchday's** match — the live score and its breakdown.
   *
   * Keyed by the matchday *and the season*, unlike {@link playerDetail}: this
   * response describes a single fixture, and `?dayNumber=` with `?seasonId=`
   * is what chooses which, so the entries cannot be shared across either.
   * `seasonId` is omitted for the running season, which is what the endpoint
   * defaults to — so the key it produces is the one the live pages already use.
   */
  playerCenter: (
    leagueId: string,
    playerId: string,
    day: number,
    seasonId?: string,
  ) =>
    [
      ...qk.playerDetail(leagueId, playerId),
      'center',
      day,
      seasonId ?? 'current',
    ] as const,
  /**
   * A player-name search, by term.
   *
   * **League-scoped although the endpoint is competition-scoped**: the answer
   * carries who owns each player *here*, so two leagues in the same
   * competition must not share an entry. Each term is its own entry, which is
   * what makes backspacing through a word instant — the shorter term was
   * fetched on the way in and is still cached.
   */
  playerSearch: (leagueId: string, term: string) =>
    [...qk.league(leagueId), 'playerSearch', term] as const,
  /** The scoring-event catalogue. Global — not scoped to a league or season. */
  eventTypes: () => ['eventTypes'] as const,
  market: (leagueId: string) => [...qk.league(leagueId), 'market'] as const,
  /**
   * **The last few transfers, for the rows settling on the market page** —
   * the newest page of the activities feed, transfers only, polled every few
   * seconds while a listing's clock has run out and stopped the rest of the
   * time. See [`useSettledTransfers`](./hooks/useSettledTransfers.ts).
   *
   * A child of {@link market} rather than of {@link activities}, though it
   * reads the feed: it belongs to the market page's settlement, it is polled
   * on a market page's schedule, and invalidating the feed after a winner is
   * found must not restart the very query that found him.
   */
  marketSettlement: (leagueId: string) =>
    [...qk.market(leagueId), 'settlement'] as const,
  /**
   * **The scout list** — one entry per league, holding the ids of the players
   * this account has marked there.
   *
   * A sibling of {@link market} rather than a child of it: the mark outlives
   * the listing it was made from, and the market's thirty-second poll has no
   * business dropping it. Every row that draws a star reads this one entry,
   * and the toggle on a player's page writes it.
   */
  /**
   * **Six weeks of listings and transfers**, for the Lab's "zuletzt gelistet"
   * line — see [`useMarketHistory`](./hooks/useMarketHistory.ts).
   *
   * A sibling of {@link activities} and {@link market}, not a child of
   * either: both are invalidated whenever a listing settles, and a look back
   * over six weeks does not change by one auction.
   */
  marketHistory: (leagueId: string) =>
    [...qk.league(leagueId), 'marketHistory'] as const,
  scoutedPlayers: (leagueId: string) =>
    [...qk.league(leagueId), 'scoutedPlayers'] as const,
  /**
   * The league's event log, as an infinite query — one entry holds every page
   * fetched so far. Not keyed by page: the pages are the entry's own
   * structure, and `?start=` is the page parameter.
   */
  activities: (leagueId: string) =>
    [...qk.league(leagueId), 'activities'] as const,
  /**
   * The feed itself, **by the type filter it was asked with**.
   *
   * The filter is a server-side `?filter=` of type codes, so two selections
   * are two different sequences of pages and cannot share one entry — see
   * [`useActivities`](./hooks/useActivities.ts). A child of {@link activities}
   * rather than a replacement for it, so invalidating the feed still drops
   * every filter's pages, the comment threads and the entry details with it.
   */
  activitiesFeed: (leagueId: string, filter: string) =>
    [...qk.activities(leagueId), 'feed', filter] as const,
  /**
   * One feed entry's comment thread. Hung under {@link activities}, so
   * invalidating the feed drops every thread read from it — which is what
   * posting a comment wants, since the entry's own count moves with it.
   */
  activityComments: (leagueId: string, activityId: string) =>
    [...qk.activities(leagueId), activityId, 'comments'] as const,
  /**
   * One feed entry read singly — the fuller payload, and the only place the
   * viewer's beaten bid on a transfer survives. Hung under {@link activities}
   * like the comment threads, so refreshing the feed drops the details too.
   */
  activityDetail: (leagueId: string, activityId: string) =>
    [...qk.activities(leagueId), activityId, 'detail'] as const,
  /** One of the viewer's achievements in this league, by type code. */
  achievement: (leagueId: string, type: number) =>
    [...qk.league(leagueId), 'achievement', type] as const,
  /**
   * One club's squad, in the context of a league.
   *
   * League-scoped rather than competition-scoped because the response carries
   * `oui` — who owns each player *here* — so two leagues watching the same club
   * must not share it. The competition-scoped twin exists and is deliberately
   * not used; see {@link endpoints.leagues.teamProfile}.
   */
  teamProfile: (leagueId: string, teamId: string) =>
    [...qk.league(leagueId), 'team', teamId] as const,

  /**
   * One match's live detail. **Not league-scoped** — a match belongs to the
   * competition, and two managers in different leagues watching the same
   * fixture should share the one cache entry and the one poll.
   */
  match: (matchId: string) => ['match', matchId] as const,
  matchDetails: (matchId: string) => [...qk.match(matchId), 'details'] as const,

  competition: (competitionId: string) =>
    ['competition', competitionId] as const,
  /**
   * The scope and the position are part of the key, not a `select`: each
   * combination is a separate request answering a separate top-25, so ten
   * entries is exactly right — going back to one already looked at is instant
   * and costs nothing.
   */
  competitionPlayers: (
    competitionId: string,
    scope: string,
    position: string = 'all',
  ) => [...qk.competition(competitionId), 'players', scope, position] as const,
  /**
   * One points-ranking file from the
   * [pointcast API](./hooks/usePlayerRanking.ts) — a matchday's or the
   * season's.
   *
   * Not keyed by position: the file carries the overall list *and* a top 100
   * per position, so the chips are five readings of one fetch rather than
   * five requests. `scope` is, because a matchday and the season through it
   * are two different files.
   *
   * `'current'` is a key of its own rather than resolving to the matchday it
   * stands for: that is the one file whose contents change under a fixed URL,
   * and keying it by a number would pin a season total to the matchday it
   * happened to be through when it was first read.
   */
  /**
   * Which matchdays have a ranking file at all — one tiny document, read by
   * the [Saison](./hooks/usePlayerRanking.ts) picker so it cannot offer a
   * matchday that would 404.
   */
  pointcastRankingsIndex: (competitionId: string) =>
    [...qk.competition(competitionId), 'pointcastRankingsIndex'] as const,
  /** One matchday's [events file](./hooks/usePointcastEvents.ts). */
  pointcastEvents: (competitionId: string, matchday: number) =>
    [...qk.competition(competitionId), 'pointcastEvents', matchday] as const,
  pointcastRanking: (
    competitionId: string,
    scope: string,
    matchday: number | 'current',
  ) =>
    [
      ...qk.competition(competitionId),
      'pointcastRanking',
      scope,
      matchday,
    ] as const,
  /**
   * One player's market-value forecast, from the
   * [foresight API](./hooks/usePlayerForecast.ts) rather than Kickbase.
   *
   * Keyed by competition and **not** by league: the file is a property of the
   * competition, so every league of the same competition reads one entry and
   * switching leagues does not re-fetch it.
   */
  playerForecast: (competitionId: string, playerId: string) =>
    [...qk.competition(competitionId), 'playerForecast', playerId] as const,
  /**
   * **One matchday's expected points for every player**, from the
   * [pointcast API](./hooks/usePointcast.ts) rather than Kickbase.
   *
   * Keyed by competition and matchday, and by nothing else: the file is one
   * per matchday for the whole competition, so every screen that wants a
   * prediction — one's own Kader, a rival's, a club's roster — shares a single
   * entry and a single request.
   */
  pointcast: (competitionId: string, matchday: number) =>
    [...qk.competition(competitionId), 'pointcast', matchday] as const,
  /**
   * **Every predicted player's position**, from the pointcast's compact
   * [player index](./hooks/usePointcast.ts) — one file, not per matchday.
   */
  pointcastPositions: (competitionId: string) =>
    [...qk.competition(competitionId), 'pointcastPositions'] as const,
  /**
   * **One club's expected lineup for one matchday**, from the
   * [pointcast API](./hooks/useExpectedLineup.ts).
   *
   * One file per club per matchday, so the key is both — and no league: the
   * prediction is a fact about the Bundesliga, not about who owns whom. The
   * match page asks for two clubs and the club page for one, and where they
   * meet on the same matchday they share the entry.
   */
  pointcastLineup: (competitionId: string, matchday: number, teamId: string) =>
    [
      ...qk.competition(competitionId),
      'pointcastLineup',
      matchday,
      teamId,
    ] as const,
  competitionTable: (competitionId: string) =>
    [...qk.competition(competitionId), 'table'] as const,
  competitionMatchdays: (competitionId: string) =>
    [...qk.competition(competitionId), 'matchdays'] as const,
} as const
