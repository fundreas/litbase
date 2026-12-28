/**
 * Raw Kickbase API DTOs.
 *
 * The API uses heavily abbreviated keys. These types mirror the wire format
 * verbatim — every field name is exactly what the server sends. Where the
 * meaning was confirmed against live responses it is documented; anything
 * still unclear is marked `?`. Map these into readable shapes at the edge of
 * the app (see the `map*` helpers next to each query hook) rather than
 * spreading `p.mvt` through your components.
 */

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

export interface LoginRequest {
  /** Email address. */
  em: string
  /** Password. */
  pass: string
  /** "Loyalty" / stay-signed-in flag. The app sends false. */
  loy: boolean
  /** Device reporting payload. An empty object is accepted. */
  rep: Record<string, never>
}

export interface LoginResponse {
  /** Bearer token. */
  tkn: string
  /** Token expiry, ISO 8601. Roughly 7 days out. */
  tknex: string
  /** Firebase chat token — separate lifetime (~1h), only needed for chat. */
  chttkn: string
  /** Chat token expiry, ISO 8601. */
  chtknex: string
  /** Verified email. */
  emve: string
  u: LoginUser
  /** Leagues the user is a member of ("server list"). */
  srvl: LoginLeague[]
}

export interface RegisterRequest {
  /** Email address. Must be unique and well-formed. */
  em: string
  /** Desired username. Optional in practice — the server generates one
   *  (`KickbaseUser####`) when this is empty. */
  unm: string
  /** Password. Rejected as `PasswordTooWeak` if it does not meet the policy. */
  pass: string
  /** Invite/registration token. Empty for open registration. */
  tkn: string
  /** Terms and privacy accepted. */
  rek: boolean
  /** Opt-in to marketing/push notifications. */
  rept: boolean
  /** Device reporting payload. An empty object is accepted. */
  rep: Record<string, never>
}

/**
 * Registration response.
 *
 * Confirmed against a real registration: it carries a **usable bearer token**
 * and its expiry, so the new account is signed in without a second round trip.
 *
 * Differences from {@link LoginResponse}:
 *  - No `srvl` — a fresh account belongs to no leagues.
 *  - No `emve` or chat token.
 *  - `u` has no `profile`/`uim`, so the avatar falls back to initials.
 */
export interface RegisterResponse {
  u: LoginUser
  /** Bearer token, ready to use. */
  tkn: string
  /** Token expiry, ISO 8601 — same ~7 days as login. */
  tknex: string
  /** Is a new user. `true` on registration. */
  isnu?: boolean
}

export interface LoginUser {
  id: string
  name: string
  email: string
  /** Absolute avatar URL. */
  profile?: string
  /** Avatar path relative to the CDN root, e.g. `user/abc.png`. */
  uim?: string
  perms?: number[]
  proExpiry?: string
}

/**
 * `GET /v4/user/me` — the account the bearer token belongs to. Used to turn a
 * token from Kickbase's web app into a session, and to check whether a token
 * is still alive. A dead token gets 401 or 403.
 */
export interface UserMeResponse {
  u: LoginUser
}

export interface LoginLeague {
  id: string
  name: string
  /** Competition id — "1" is Bundesliga. */
  cpi: string
  /** League avatar path, relative to the CDN root. */
  uim?: string
  creator?: string
  creatorId?: string
  creation?: string
  /** Member count. */
  mu?: number
  /** Max players per lineup. */
  pl?: number
}

/* -------------------------------------------------------------------------- */
/* Leagues                                                                    */
/* -------------------------------------------------------------------------- */

export interface LeagueSelectionResponse {
  it: LeagueSelectionItem[]
  /** Number of open leagues available to join. */
  anol?: number
  anopl?: number
}

export interface LeagueSelectionItem {
  /** League id. */
  i: string
  /** League name. */
  n: string
  /** Competition id. */
  cpi: string
  /** Budget, in €. Can be negative. */
  b: number
  /** Unread notifications. */
  un?: number
  /** Own placement in the league. */
  pl?: number
  /** Team value, in €. */
  tv?: number
  /** Competition image path, relative to the CDN root. */
  cpim?: string
  /** Total member count. */
  bs?: number
  vr?: number
  adm?: boolean
}

/* --- Joining a league ----------------------------------------------------- */

/**
 * `GET /v4/leagues/recommended`.
 *
 * Note the item shape differs from {@link LeagueListItem}: the id is `i` (not
 * `li`), the competition arrives as a **name** (`cpn`) rather than an id, and
 * there is no game mode or member cap. Both are mapped into the same
 * `JoinableLeague` model.
 */
export interface RecommendedLeaguesResponse {
  it: RecommendedLeagueItem[]
}

export interface RecommendedLeagueItem {
  /** League id. */
  i: string
  /** League name. */
  lnm: string
  /** Competition name, already resolved, e.g. "Bundesliga". */
  cpn?: string
  /** Manager count. */
  mgc?: number
  /** League image path, relative to the CDN root. */
  lim?: string
  /** Member ids. */
  mid?: string[]
  /** Members (thin — id plus avatar path). */
  m?: Array<{ ui: string; uim?: string }>
  /** Is verified / featured. */
  isvf?: boolean
  /** Verification tier. */
  vft?: number
}

/** `GET /v4/leagues/list`, optionally filtered. */
export interface LeagueListResponse {
  /** The result list. */
  it: LeagueListItem[]
  /** Recommended leagues, returned alongside every query. */
  rml?: LeagueListItem[]
}

export interface LeagueListItem {
  /** League id. */
  li: string
  /** League name. */
  lnm: string
  /** Competition id. */
  cpi?: string
  /** Competition image path, relative to the CDN root. */
  cpim?: string
  /** League image path, relative to the CDN root. */
  lim?: string
  /** Manager count. */
  mgc?: number
  /** Maximum managers. */
  mgm?: number
  /** Meaning unconfirmed — `true` on arena-mode leagues. */
  hum?: boolean
  /** Is verified / featured. */
  isvf?: boolean
  /** Verification tier. */
  vft?: number
  /** Game mode, see GAME_PLAY_MODE. */
  gpm?: number
}

/**
 * Game modes, from the values `gamePlayMode` actually filters on.
 *
 * `3` returns nothing and `5` is ignored (it yields the unfiltered list), so
 * only these four are real. The labels are **inferred from the league names
 * each filter returns**, not supplied by the API — nothing in `/v4/config`
 * names them.
 */
export const GAME_PLAY_MODE = {
  /** Beginner — "liga Anfänger". */
  BEGINNER: 0,
  /** Classic — the default Kickbase mode. */
  CLASSIC: 1,
  /** High management — "High-Management". */
  HIGH_MANAGEMENT: 2,
  /** Arena — large open leagues. */
  ARENA: 4,
} as const

/** `GET /v4/competitions`. */
export interface CompetitionsResponse {
  it: CompetitionItem[]
}

export interface CompetitionItem {
  /** Competition id. `"1"` is Bundesliga. */
  i: string
  /** Display name. */
  n: string
  /** Competition icon path, relative to the CDN root. */
  cpim?: string
  /** Full-bleed background image path. */
  fb?: string
  /** Available feature ids. */
  fts?: number[]
}

export interface LeagueMeResponse {
  /** Budget, in €. */
  b: number
  /** Squad size. */
  bs?: number
  /** Max players per matchday? */
  mppu?: number
  /** Unread notifications. */
  un?: number
  /** Competition id. */
  cpi: string
  /** League name. */
  lnm: string
  adm?: boolean
  /** Per-team player counts in the squad. */
  tpc?: Array<{ tid: string; npt: number; tim?: string }>
}

export interface LeagueOverviewResponse {
  /** League id. */
  i: string
  /** League name. */
  lnm: string
  /** Competition id. */
  cpi: string
  /** Competition name, e.g. "Bundesliga". */
  cpn: string
  /** Created at, ISO 8601. */
  dt: string
  /** Member ids. */
  mid?: string[]
  /** Members (thin — id plus avatar path). */
  m?: Array<{ ui: string; uim?: string }>
  /** Matchday count? */
  mgc?: number
  isr?: boolean
  /**
   * **Underpaying allowed** — whether a bid may fall below the player's market
   * value.
   *
   * The one league rule the market page has to know, and the only place it is
   * exposed: `/leagues/{id}/settings` carries the league's configuration but
   * is **admin-only** (500 `NotFound` for everyone else), and neither `/me`
   * nor the market payload mentions it.
   *
   * Probed 2026-09-05 across two leagues that disagree on it, and the API
   * followed the flag exactly: `false` → anything below the market value is
   * refused with `UnderpayNotAllowed`, down to a single euro short; `true` →
   * the floor drops to 90 % of it (`NinetyPercentRuleExceeded` below that).
   * See [`offerRules.ts`](../lib/offerRules.ts).
   *
   * The two leagues also differed in `gpm` (Classic vs. Anfänger), so whether
   * the flag is a league *setting* or a consequence of the game mode is not
   * settled — but it is the field that reports the truth either way.
   */
  upe?: boolean
  /** Max players one manager may hold. `0` = no limit. */
  mppu?: number
  /** Max players from one real club. `0` = no limit. */
  mpst?: number
  /** Max managers the league takes. */
  mgm?: number
  /** League description, as the admin wrote it. */
  d?: string
  /** Starting budget of the league, in €. */
  b?: number
  /** Game play mode, see GAME_PLAY_MODE. */
  gpm?: number
  /** Whether the signed-in manager administers the league. */
  adm?: boolean
  /** League image, CDN-relative. */
  lim?: string
  /**
   * The members **with their names** — `m` above carries ids and avatars only.
   *
   * Present only with `?includeManagersAndBattles=true`, which the app now
   * always passes; see {@link btls}.
   */
  us?: Array<{ i: string; n: string; uim?: string }>
  /**
   * **The league's side competitions** — *Spieltagssieger*, *Transferkönig*,
   * *Sturm-Star* and the rest — each with the one manager currently leading
   * it.
   *
   * Present only with `?includeManagersAndBattles=true`. **The leader is all
   * there is**: no standings, no figure, not even the value that decided it.
   * Checked against a live league on 2026-09-09, and it is the whole reason
   * [Liga](../pages/LeaguePage.tsx) draws these as seven captioned faces
   * rather than as seven rankings.
   *
   * `n` and `d` arrive **already worded** — German, on the `Accept-Language`
   * the [client](./client.ts) sends — so the app prints them rather than
   * mapping `t` to copy of its own. `t` is the type code, and only observed
   * ones are known: see `BATTLE_LABEL` in [models](./models.ts) for the
   * fallback wording and `docs/api/codes.md` for the codes.
   */
  btls?: Array<{
    t: number
    n?: string
    d?: string
    u?: { i: string; n?: string; uim?: string; isvf?: boolean; st?: number }
  }>
}

/**
 * **One battle's standings** — `/leagues/{id}/battles/{type}/users`.
 *
 * The table behind a `btls` entry: every manager in the league, already in
 * placement order, with the figure that placed them. Unlike
 * {@link RankingResponse} this one **is** sorted, so `us` is taken as it
 * comes.
 *
 * An **unknown `type` still answers 200** — the endpoint does not validate the
 * code — and what is missing then is `n`, `d` and every row's `v`. So a
 * response without `n` is how "this battle does not exist" arrives.
 */
export interface BattleRankingResponse {
  /**
   * The battle's name, **already worded** — `"Transferkönig"`, the same string
   * as on `btls`. Absent for a `type` the league does not run.
   */
  n?: string
  /** What it rewards, one line, also worded by the API. Absent likewise. */
  d?: string
  /** The managers, **already sorted by place**. */
  us?: Array<{
    /** The manager — the same shape as `btls[].u`. */
    u: {
      i: string
      n?: string
      uim?: string
      isvf?: boolean
      vft?: number
      st?: number
    }
    /**
     * Place, `1`-based. **Ties are not shared**: four managers on `v: "0"`
     * came back as places 2, 3, 4, 5, the tiebreak looking like user-id order.
     */
    pl: number
    /**
     * The figure that placed them, **as text** — `"12"` transfers, `"543"`
     * points, `"1"` matchday win. Not a number, so it has to be parsed, and
     * it **can be negative** (`"-10"` midfield points). Absent for an unknown
     * `type`.
     */
    v?: string
  }>
  /** Managers in the battle, i.e. the league's member count. Ignores `max`. */
  tc?: number
}

export interface RankingResponse {
  /** League name. */
  ti: string
  cpi: string
  /**
   * Users — **not** in placement order. The API returns them in some other
   * order entirely (a real response led with a manager sitting 6th), so the
   * client must sort. See `useRanking`.
   */
  us: RankingUser[]
  /** Game play mode, see GAME_PLAY_MODE. */
  gpm?: number
  /**
   * The matchday this response describes — it echoes back `?dayNumber=` when
   * one was passed, including nonsense values.
   *
   * Without the parameter it is the **last scored** matchday, which is *not*
   * the competition's current one: with matchday 1 played and matchday 2 not
   * yet kicked off, this reads `1` while `/competitions/{id}/matchdays`
   * reports `2`. Anything that means "the matchday being played now" has to
   * come from the competition, not from here.
   */
  day?: number
  /** Season label, e.g. "26/27". */
  sn?: string
  /** Number of matchdays in the season. */
  nd?: number
  /** Last finished matchday. */
  lfmd?: number
  ish?: boolean
}

export interface RankingUser {
  /** User id. */
  i: string
  /** Display name. */
  n: string
  /** Avatar path, relative to the CDN root. */
  uim?: string
  /** Season points. */
  sp: number
  /** Season placement. */
  spl: number
  /**
   * Points for the matchday this response describes — live while it is being
   * played. `0` for a matchday that has not kicked off yet.
   */
  mdp: number
  /** Placement on that matchday. `0` before it has been played. */
  mdpl: number
  /** Team value, in €. */
  tv: number
  /**
   * **The fielded eleven, as player ids by lineup slot** — `null` for an empty
   * slot. Not points: verified 2026-09-08 against `/managers/{id}/squad`,
   * where every fielded player's `lo` indexes his own `pi` here, for three of
   * four managers (the fourth had presumably changed his lineup between the
   * two requests). Eleven entries on matchday 2 of a 34-day season, and the
   * spec's example has eleven too. This file said "points per matchday" until
   * that probe, and the manager page drew eleven "matchdays" from it.
   *
   * Per-matchday points are on `/managers/{id}/performance` — see
   * {@link ManagerPerformanceResponse}.
   */
  lp?: Array<number | null>
  /** Is admin. */
  adm?: boolean
  /**
   * **Taking part.** `false` on the two managers of a probed league
   * (2026-12-11) whose `sp` and `mdp` were `0` on every matchday although
   * their `lp` named nine or eleven players who scored — so a manager with
   * `pa: false` is not scored at all. Read by the dev time machine, which
   * derives `mdp` from the eleven and must give these managers `0` too.
   */
  pa?: boolean
  /** Placement change vs. previous matchday. */
  ppc?: number

  /* --- Duel ("Duell") mode ------------------------------------------- */

  /**
   * Head-to-head **season** points — the running duel total.
   *
   * Named after the same convention as `sp`/`mdp`: `hh` + `sp` season, `hh` +
   * `mp` matchday. Present as `0` in leagues without duels.
   */
  hhsp?: number
  /**
   * Head-to-head **matchday** points — the duel result for this matchday.
   *
   * The scale is **confirmed against live data**: across all five duels of a
   * played matchday the manager with the higher `mdp` carried `3` and the
   * other `0`. A draw is presumably `1`; no drawn duel has been observed.
   *
   * Absent entirely for a matchday that has not been played yet.
   */
  hhmp?: number
  /**
   * Head-to-head placement — the duel table position.
   *
   * **Only present in duel leagues**, which is what the app uses to detect the
   * mode: a normal league carries no `hhpl` at all.
   */
  hhpl?: number
  /**
   * Opponent user id for the duel on **this response's matchday**.
   *
   * The pairing is per matchday and changes with `?dayNumber=`, which is what
   * makes the [Matchcenter](../../docs/pages/matchcenter.md) page possible. Verified
   * mutual: every `hhoui` points back at the manager naming it, and ten
   * managers resolve to exactly five duels with none left over.
   */
  hhoui?: string
  hll?: boolean
  /**
   * **Season wins — how often this manager has won the league.** Pointed out
   * by Andreas from the app (2026-09-08); absent from the spec's example and
   * from every manager of two first-season leagues, so it is **omitted at
   * zero** rather than sent as `0`. Drives the gold stars on the avatar.
   */
  swc?: number
}

/* -------------------------------------------------------------------------- */
/* Players                                                                    */
/* -------------------------------------------------------------------------- */

/** Position codes used across every player payload. */
export const PLAYER_POSITION = {
  GOALKEEPER: 1,
  DEFENDER: 2,
  MIDFIELDER: 3,
  FORWARD: 4,
} as const

export type PlayerPosition =
  (typeof PLAYER_POSITION)[keyof typeof PLAYER_POSITION]

/** Market-value trend: 0 = flat, 1 = up, 2 = down. */
export const MARKET_VALUE_TREND = { FLAT: 0, UP: 1, DOWN: 2 } as const

export interface SquadResponse {
  it: SquadPlayer[]
}

/**
 * `POST /v4/leagues/{leagueId}/lineup` — replaces the lineup wholesale.
 *
 * The published docs show only `{ "type": "4-4-2", "players": ["1235"] }` and
 * say nothing about the rules. These were established against the live API:
 *
 *  - **`players` must have exactly 11 entries.** Fewer →
 *    `LineupNotEnoughPlayers` (err 4020, served as HTTP 500).
 *  - **It is positional.** The array index *is* the slot that comes back as
 *    `lo`. `type` defines the layout: slot 0 keeper, then `def` defender
 *    slots, then `mid`, then `fwd`.
 *  - **`type` must be one of the ten real formations.** `"5-3-1"`, `"2-1-0"`
 *    and `""` are all rejected, so even a partial lineup has to be declared
 *    inside a legal formation that can hold it.
 *  - **`""` marks an empty slot** — a gap at index *n* leaves slot *n* empty.
 *    `null` and `"NULL"` also work; `"0"` and `"-1"` are rejected as invalid
 *    player ids.
 *  - **A player in a slot of the wrong position is silently dropped** — HTTP
 *    200, but he is not in the lineup afterwards. Grouping by position is
 *    therefore mandatory, not stylistic.
 *  - **An all-empty array is a no-op**, not a clear; use `/lineup/clear`.
 */
export interface SaveLineupRequest {
  /** Formation label, e.g. `"4-4-2"`. */
  type: string
  /** Player ids in the starting eleven. */
  players: string[]
}

export interface SquadPlayer {
  /** Player id. */
  i: string
  /** Last name. */
  n: string
  /** First name. */
  fn?: string
  /** Team id. */
  tid: string
  /** Position, see PLAYER_POSITION. */
  pos: number
  /** Market value, in €. */
  mv: number
  /** Market-value trend, see MARKET_VALUE_TREND. */
  mvt: number
  /** Market-value gain/loss since purchase, in €. */
  mvgl?: number
  /**
   * Change over the **last 24 hours**, in €, signed — see
   * {@link PlayerDetailResponse.tfhmvt}, the same measure on the player
   * endpoint.
   *
   * Not in the published docs for this endpoint, so it is optional and the
   * squad row degrades to `–` if it ever stops arriving.
   */
  tfhmvt?: number
  /** The same measure over **seven days**, in €, signed. Unused. */
  sdmvt?: number
  /** Total points this season. */
  p: number
  /** Average points. */
  ap: number
  /** Status: 0 = fit, others = injured/suspended/away. */
  st: number
  /** Additional status list. */
  stl?: number[]
  /** Lineup order slot. */
  lo?: number
  /** Player image path, relative to the CDN root. */
  pim?: string
  /**
   * Lineup probability, **1..5, lower means more likely** — see
   * {@link PlayerDetailResponse.prob} for the tier meanings.
   *
   * Not documented on this endpoint. Declared so a consumer can prefer it and
   * skip the per-player detail request when it *is* present.
   */
  prob?: number
  /**
   * The player's team's probable-lineup poster, CDN-relative.
   *
   * **Not a per-player value** — see {@link PlayerDetailResponse.plpim}. Use
   * {@link prob} for anything per-player.
   */
  plpim?: string
  /** Offer count. */
  ofc?: number
  /** Is player of the match. */
  iotm?: boolean
}

export interface MarketResponse {
  it: MarketPlayer[]
  /** Players in the signed-in manager's squad. */
  nps?: number
  /** The manager's team value, in €. */
  tv?: number
  /** When market values are next recalculated, ISO 8601 — nightly, 20:00 UTC. */
  mvud?: string
  /** The next matchday's deadline, ISO 8601. */
  dt?: string
  /** Current matchday. */
  day?: number
  /** Season, e.g. `"26/27"`. */
  sn?: string
}

export interface MarketPlayer {
  i: string
  n: string
  fn?: string
  tid: string
  pos: number
  /** Market value, in €. */
  mv: number
  mvt: number
  /** Asking price, in €. */
  prc: number
  /**
   * Seconds until the listing expires — a real countdown, decrementing one per
   * second between polls.
   *
   * **Only computer listings carry it.** A listing put up by a manager ({@link
   * u} present) has no `exs` at all: it stands until the seller withdraws it
   * or accepts an offer.
   */
  exs?: number
  /** Listed at, ISO 8601. */
  dt?: string
  /** Status. */
  st: number
  /**
   * Offers standing on the listing — but **only the ones this account may
   * see**, which on a computer listing means its own and nothing else. A
   * listing showing `0` up to expiry was then bought by another manager over
   * the asking price, so `0` means "you have not bid", not "nobody has".
   */
  ofc?: number
  /**
   * **New to the market today**, i.e. `dt` after the most recent 00:00 UTC.
   * Not "listed by a user" — the marker for that is {@link u}.
   */
  isn?: boolean
  /** Seller. Absent for computer listings, which is what identifies them. */
  u?: { i: string; n: string; uim?: string; isvf?: boolean; vft?: number }
  /** This account's own offer, in € — present only while one stands. */
  uop?: number
  /** Id of this account's own offer, needed to withdraw it. Equals the uid. */
  uoid?: string
  /** The offers this account may see. Same visibility rule as {@link ofc}. */
  ofs?: MarketOffer[]
  /** Season points and average. Absent for a player yet to appear. */
  p?: number
  ap?: number
  /** Position locked. `false` on every listing observed. */
  iposl?: boolean
  pim?: string
  prob?: number
  /** Lineup-probability icon, CDN-relative. See {@link PlayerDetailResponse}. */
  plpim?: string
  /** Last update of the lineup-probability assessment, ISO 8601. */
  ts?: string
}

export interface MarketOffer {
  /** Bidding manager's user id. */
  u: string
  /** Bidding manager's display name. */
  unm: string
  /** Offer id — for one's own offer this is the user id again. */
  uoid: string
  /** Offer price, in €. */
  uop: number
  /** Offer status. `0` on every offer observed. */
  st: number
}

/**
 * `POST /v4/leagues/{leagueId}/market/{playerId}/offers`.
 *
 * Spelled out, unlike almost everything else on the wire — the abbreviated
 * `{ prc }` is rejected with 400 `InvalidData`. Listing a player takes the
 * opposite convention; see {@link endpoints.leagues.market}.
 */
export interface PlaceOfferRequest {
  /** Offer price, in €. */
  price: number
}

export interface PlaceOfferResponse {
  /** The new offer's id. For one's own offer this is the user id. */
  ofi?: string
}

/**
 * `POST /v4/leagues/{leagueId}/market` — put one of your own players up.
 *
 * **The abbreviated convention**, the opposite of {@link PlaceOfferRequest}
 * one path segment away: `{ playerId, price }` answers 500 `NotFound`.
 *
 * Sending it again for a player already listed **re-prices** the standing
 * listing. Answers `{}` either way.
 */
export interface ListPlayerRequest {
  /** Player id. Must be one of yours — anybody else's answers 500 `NotFound`. */
  pi: string
  /**
   * Asking price, in €. Accepted across the whole of `0 … 2_147_483_647`;
   * outside it, 500 `InvalidMarketValue`. Probed 2026-09-08 — there is no
   * floor at the market value and no ceiling below the wire's own.
   */
  prc: number
}

/**
 * Availability, as `st` on any player payload and as the entries of `stl`.
 *
 * Probed live across all 18 Bundesliga squads (467 players) and confirmed
 * against the German `stxt` each one carries:
 *
 * | `st` | `stxt` seen on it |
 * | ---- | ----------------- |
 * | 0 | *(none — fit)* |
 * | 1 | "Schulterverletzung – fällt 2-3 Wochen aus" |
 * | 2 | "Nach muskulären Problemen – verpasst M05 (H)" |
 * | 4 | "Nach Fußverletzung – absolviert erste Laufeinheit" |
 * | 8 | *(none)* — the two players carrying it had both been sent off in
 *       their club's last fixture (`k` contained a red card), so it is a
 *       **suspension** |
 *
 * `stl` is the same information as a list, and every player observed had at
 * most one entry in it. Codes above 8 exist in the wire format but none has
 * been seen, so anything unrecognised falls back to `stxt`, which the API
 * always supplies for a player who is not fit.
 */
export const PLAYER_AVAILABILITY = {
  FIT: 0,
  INJURED: 1,
  /** Knock — training individually, likely to miss the next match. */
  DOUBTFUL: 2,
  /** Working back to fitness after an injury. */
  BUILDING_UP: 4,
  /** Inferred from a red card in the preceding fixture; carries no `stxt`. */
  SUSPENDED: 8,
} as const

/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}` — one player, in full.
 *
 * Everything the [player detail page](../../docs/pages/player-detail.md)
 * renders on its first tab. The competition-scoped
 * `/v4/competitions/{id}/players/{id}` returns the same body **minus `oui`**,
 * so the league-scoped spelling is the one to use whenever ownership matters.
 *
 * **Zeroed counters are omitted, not sent as `0`.** A player who has not
 * featured this season carries no `tp`, `ap`, `sec`, `g`, `a`, `y`, `r` or
 * `cs` at all, while one who has played carries all of them, `0` included.
 * Every counter below is therefore optional and every consumer defaults it.
 *
 * This is also where the **Startelf-Wahrscheinlichkeit** lives, as two separate
 * fields that are easy to confuse:
 *
 *  - **{@link prob} is the per-player tier**, an integer 1..5. This block used
 *    to claim there was no numeric probability and that `plpim` pointed at one
 *    of five static icons. Both halves were wrong — see the two fields below.
 *  - **{@link plpim} is the whole team's projected XI as one poster**, the same
 *    image for all 25 players at a club.
 *  - **It is a Membership feature**, supplied by Ligainsider (`plpt`) rather
 *    than by Kickbase. An account without Membership, the off-season, or a
 *    player nobody has assessed yet all produce neither field, so every
 *    consumer has to treat both as optional.
 */
export interface PlayerDetailResponse {
  /** Player id. */
  i: string
  /**
   * Last name.
   *
   * Note this endpoint spells it **`ln`**, not `n` as everywhere else. It was
   * declared as `n` while nothing fetched it, which no compiler could catch;
   * a real response has `fn`/`ln` and no `n` at all.
   */
  ln: string
  /** First name. */
  fn?: string
  /** Squad number. */
  shn?: number
  /** Team id. */
  tid?: string
  /** Team name, spelled out. */
  tn?: string
  /** Team crest, CDN-relative (an SVG). */
  tim?: string
  /** Player photo, CDN-relative. */
  pim?: string
  /**
   * Owning manager's user id. **`"0"` when nobody owns the player** — it is
   * not omitted, so an emptiness test has to check the string, not presence.
   */
  oui?: string
  /** The matchday this response is "current" for. */
  day?: number

  /* --- Season totals. Omitted entirely when the player has not featured. --- */

  /** Total points this season. */
  tp?: number
  /** Average points per appearance. */
  ap?: number
  /** **Seconds** played this season — not minutes. */
  sec?: number
  /** Goals. */
  g?: number
  /** Assists. */
  a?: number
  /** Yellow cards. */
  y?: number
  /** Red cards — straight reds and second yellows together. */
  r?: number
  /** Clean sheets. */
  cs?: number
  /**
   * Penalties, but **which side of one is unresolved**: it sits beside `cs`
   * in the goalkeeper group, which argues for "saved", while the name argues
   * for "scored". Every player probed had `0` (the season was one matchday
   * old), so nothing could separate the two. Deliberately not rendered — the
   * per-match event for a saved penalty (`MATCH_EVENT.PENALTY_SAVED`) covers
   * the case that is confirmed.
   */
  pes?: number

  /* --- Market value ------------------------------------------------------ */

  /** Market value, in €. */
  mv?: number
  /** Market-value trend, see MARKET_VALUE_TREND. */
  mvt?: number
  /**
   * Change over the **last 24 hours**, in €, signed.
   *
   * Named for "twenty-four-hour market-value trend", and the reading is
   * confirmed arithmetically: it is the difference between the last two daily
   * points of `/marketvalue/365`. Its sibling `sdmvt` on the squad payload is
   * the same measure over seven days.
   */
  tfhmvt?: number
  /**
   * A rounded market value — `59.800.000` against an `mv` of `59.866.450`.
   * What Kickbase rounds it *for* is unknown, and it is never the figure to
   * show; `mv` is. Declared only so it is not mistaken for something else.
   */
  cv?: number

  /**
   * The club's fixtures either side of the current matchday — three in
   * practice: the one just played and the next two. Ordered by matchday.
   */
  mdsum?: PlayerFixtureSummary[]
  /**
   * Points per matchday, **newest first** — `ph[0]` is {@link day}, the
   * matchday this response is current for.
   *
   * **A window of the last five matchdays**, not the season (probed at
   * matchday 13: five entries, 13 back to 9), and dense within it: a player
   * who missed a matchday gets `{ hp: false }` with no `p` rather than being
   * skipped, and so does one whose club has not kicked off yet.
   *
   * The order was documented as oldest-first until 2026-09-05 and is not: see
   * [`matchdayEntry`](./hooks/useMatchdayPoints.ts) for the measurement and for
   * the index that follows from it.
   */
  ph?: PlayerMatchdayPoints[]
  /** Position, see PLAYER_POSITION. */
  pos?: number
  /**
   * **The player's team's probable-lineup poster**, CDN-relative
   * (`content/file/<hash>.png`).
   *
   * Not a per-player icon, despite the name and despite what the community
   * docs suggest. Probed live 2026-09-03: it is a 1280×1809 Ligainsider
   * graphic of the whole projected XI, **identical for every player on the
   * same team** — `GET /v4/base/predictions/teams/{competitionId}` serves the
   * very same hashes keyed by `tid`. Rendering it per player shows the same
   * picture 25 times. Use {@link prob} instead.
   */
  plpim?: string
  /**
   * Lineup probability as a **per-player tier, 1..5. Lower is more likely.**
   *
   * Undocumented, and the one field that actually varies per player. Verified
   * against the badges drawn inside the {@link plpim} poster:
   *
   * | `prob` | Poster badge | Meaning |
   * | ------ | ------------ | ------- |
   * | 1 | blue star | Sicher dabei |
   * | 2 | green check | Wahrscheinlich |
   * | 3 | orange ? | Fraglich |
   * | 4 | red ! | Unrealistisch |
   * | 5 | black ✕ | Ausgeschlossen |
   *
   * Absent for an account without Membership, in the off-season, and for a
   * player nobody has assessed — all indistinguishable on the wire, and all
   * the normal case rather than an error.
   */
  prob?: number
  /** Who assessed it — `"Ligainsider"` in practice. */
  plpt?: string
  /** The provider's logo, CDN-relative. */
  plpurl?: string
  /** Status: 0 = fit, others = injured / suspended / away. */
  st?: number
  /** Additional status list. */
  stl?: number[]
  /** Status text, e.g. `"Wadenprobleme – verpasst BMG (H)"`. */
  stxt?: string
  /**
   * Last update of the assessment, ISO 8601. Ligainsider revises it several
   * times before kick-off, so anything caching a tier should keep it briefly.
   */
  ts?: string
}

/** One matchday's entry in {@link PlayerDetailResponse.ph}. */
export interface PlayerMatchdayPoints {
  /** Whether the player featured. `false` means `p` is absent, not zero. */
  hp: boolean
  /** Points scored — only present when `hp` is true. */
  p?: number
}

/**
 * `GET /v4/leagues/{leagueId}/playercenter/{playerId}?dayNumber={n}` — one
 * player in one matchday's match, and **the only live source of his score.**
 *
 * The competition-scoped twin
 * (`/v4/competitions/{cid}/playercenter/{pid}`) returns the same payload; the
 * league-scoped spelling is used because every caller holds a league id.
 */
export interface PlayerCenterResponse {
  /** Player id. */
  i: string
  /** Last name. */
  n?: string
  /** Club id. */
  tid?: string
  /**
   * The fixture this response is about — **a number here**, as on a match's
   * lineup entries, and a string on a fixture list. Checked against the match
   * the caller asked about before its `p` is believed.
   */
  mi?: string | number
  /** Kick-off of that fixture, ISO 8601. */
  md?: string
  /**
   * Match status. `0` not started and `2` played to the end, as `st` is on a
   * fixture — but with **in-play values between them**: `8` was observed
   * throughout a running match and `1` and `4` during it, so anything reading
   * this must test for `0` and `2` rather than assume a two-value scale.
   */
  mst?: number
  /** The player's involvement — see {@link PLAYER_MATCH_STATUS}. */
  st?: number
  /**
   * Points in that match **as they stand**. Absent — not `0` — for a player
   * who has accrued nothing, including one on his club's bench.
   *
   * It moves in **both directions** while a match runs (48 → 51 → 49 observed
   * over six minutes), so nothing may assume it only climbs.
   */
  p?: number
  /** The minute, and its display string. */
  mt?: number
  mtd?: string
  /** Home and away club ids, goals and crests for the fixture. */
  t1?: string | number
  t2?: string | number
  t1g?: number
  t2g?: number
  t1im?: string
  t2im?: string
  /** Portrait, CDN-relative. */
  pim?: string
  /** Event codes on the {@link MATCH_EVENT} scale, as `k` on a performance entry. */
  k?: number[]
  /** The score broken down per scoring action. */
  events?: PlayerCenterEvent[]
}

/**
 * One line of a player's points breakdown.
 *
 * **`eti` is on the big `/v4/live/eventtypes` scale**, not the `ke` scale a
 * match's event feed uses — see [Codes](../../docs/api/codes.md). `ke`, when
 * present, is on the small one.
 *
 * The breakdown is **complete**: the `p` values sum exactly to
 * {@link PlayerCenterResponse.p} — 129 entries totalling 239 against a stated
 * `239` — so anything rendering it needs no remainder row.
 */
export interface PlayerCenterEvent {
  /** Event id. */
  ei?: string
  /**
   * Event **type** id, on the `/v4/live/eventtypes` scale.
   *
   * **Negative values are the match's own structure** — kick-off, the halves,
   * added time, full time — and carry a {@link ke} alongside. Read those by
   * `ke`: the catalogue is an incomplete index of the negatives (full time
   * arrived as `-12`, which is not in it at all), so a lookup miss means the
   * catalogue is short rather than the event unknown.
   */
  eti?: number
  /** Points this action was worth. */
  p?: number
  /** Event kind on the small `ke` scale, on structural events. */
  ke?: number
  /** The minute. */
  mt?: number
  /** Template data for the sub-line, e.g. `{ goalBy: "Schick" }`. */
  ddp?: Record<string, string>
  /** Which template — the key into `dds` on `/v4/live/eventtypes`. */
  ddi?: string
  /**
   * **The event this one takes back**, as an {@link ei}.
   *
   * Kickbase re-classifies its own scoring while and after a match, and it
   * does so by *appending a reversal* rather than editing the original: the
   * new entry repeats the `eti` with the sign of `p` flipped and points `cei`
   * at the entry it cancels. Measured on a settled match: five such pairs, all
   * exact negations, the ten members summing to zero.
   *
   * So a breakdown read raw contains "Ball intercepted +5" and "Ball
   * intercepted −5" a line apart. Netting the pairs out is what
   * [`toPlayerMatchBreakdown`](./hooks/usePlayerMatchEvents.ts) does, and
   * because they negate exactly, the total survives it.
   */
  cei?: string
  /**
   * **The attribution phase** — *when Kickbase decided this entry*, which is
   * not the same question as `mt`, *when the thing happened*.
   *
   * Read as a counter until 2026-09-20, on the observation that the non-zero
   * values cluster on the reversal pairs. Half right: `1` and `3` do land
   * there, because a revision pass is exactly when a takeback is appended. But
   * the cluster is a consequence, not the meaning, and reading it that way
   * missed `2` entirely — which is the one value that changes what may be
   * drawn.
   *
   * Measured over all 129 entries of `playercenter-2141-day2.json` (Baku, a
   * settled matchday 2, netting to the stated 239):
   *
   * | `att` | What it is | n | Is `mt` a real minute? |
   * | ----- | ---------- | - | ---------------------- |
   * | absent | Structural — all `p: 0`, all `eti ≤ 0` | 8 | yes |
   * | `0` | In play, credited as it happened | 109 | yes |
   * | `1` | Decided **during** the match | 6 | yes — of the action decided |
   * | `2` | Awarded **at the final whistle** | 2 | **no** — `mt: 96` is the whistle |
   * | `3` | Decided **after** the whistle | 4 | yes — of the action decided |
   *
   * **`2` is the one with teeth.** Its `mt` is the whistle rather than a
   * moment in the match, so those entries sort to the top of a newest-first
   * list and push the 94th-minute goal — the actual headline — underneath a
   * playing-time bonus. They are lifted out of the timeline entirely; see
   * [`PlayerMatchEvent.kind`](./hooks/usePlayerMatchEvents.ts).
   *
   * **`1` and `3` are not all takebacks.** Five of the ten survive the
   * {@link cei} netting, and what survives is a real action credited late — a
   * Shot Assist at 27′ granted mid-match, a Contest won at 70′ granted after
   * the whistle. Their minute is genuine, so they stay in the timeline and are
   * marked rather than moved.
   *
   * **?** on the *labels*, not the grouping: one player, one match. That `2` is
   * end-of-match is as certain as a two-entry sample gets — both were the
   * fixture's own awards — but whether `1` and `3` split on the whistle exactly,
   * rather than on some other pass, rests on six and four entries.
   */
  att?: number
}

/** One fixture in {@link PlayerDetailResponse.mdsum}. */
export interface PlayerFixtureSummary {
  /** Matchday number. */
  day: number
  /** Kick-off, ISO 8601. */
  md: string
  /** **Home** team id. */
  t1: string
  /** **Away** team id. */
  t2: string
  /** Home goals. `0` before kick-off, so `mdst` is what says whether it counts. */
  t1g?: number
  /** Away goals. */
  t2g?: number
  /** Home crest, CDN-relative. */
  t1im?: string
  /** Away crest, CDN-relative. */
  t2im?: string
  /** Matchday status: 0 = not played, 2 = finished. Same scale as `st` on a fixture. */
  mdst?: number
  /** True on the competition's current matchday. */
  cur?: boolean
  /** Display name, e.g. `"2 Match Day"`. */
  mdln?: string
}

/* --- Per-match performance ------------------------------------------------ */

/**
 * What happened to a player in one match, as the entries of
 * {@link PlayerPerformanceMatch.k}.
 *
 * **Decoded by correlation, not from documentation.** Season counters on
 * `/players/{id}` (`g`, `a`, `y`, `r`, `cs`) were compared against the number
 * of times each code appears across the same season for 60 players; the four
 * marked *exact* matched on every single player with no exceptions. The
 * others were pinned individually:
 *
 * | Code | How it was established |
 * | ---- | ---------------------- |
 * | 1 `GOAL` | exact match with `g` |
 * | 2 `OWN_GOAL` | **inferred** — 8 occurrences, all defenders; no counter exposes own goals, so nothing could confirm it |
 * | 3 `ASSIST` | exact match with `a` |
 * | 4 `YELLOW_CARD` | exact match with `y` |
 * | 5 `SECOND_YELLOW` | never appears without a `4` beside it |
 * | 6 `RED_CARD` | heavily negative points, player off early, and both players carrying `PLAYER_AVAILABILITY.SUSPENDED` had one in their last match |
 * | 7 `PENALTY_SAVED` | only ever on goalkeepers |
 * | 8 `SUBSTITUTED_IN` | present on all 266 matches with `st: 3` and on no other; median 29 minutes played against 72 without it |
 * | 9 `SUBSTITUTED_OFF` | only ever alongside `8` or a start, never on a non-appearance |
 * | 25 `CLEAN_SHEET` | exact match with `cs` |
 */
/**
 * Event codes, as `k` on {@link PlayerPerformanceMatch} — **and as `ke` on a
 * match's live `events` feed**, which turned out to use the identical scale
 * (verified on a finished 5:1: five `1`s and one `2`, four `4`s, ten `8`s).
 * One decode serves the player page and the live rows.
 */
export const MATCH_EVENT = {
  GOAL: 1,
  /** Inferred — see the table above. */
  OWN_GOAL: 2,
  ASSIST: 3,
  YELLOW_CARD: 4,
  /** Always accompanied by a {@link MATCH_EVENT.YELLOW_CARD} in the same match. */
  SECOND_YELLOW: 5,
  RED_CARD: 6,
  PENALTY_SAVED: 7,
  SUBSTITUTED_IN: 8,
  SUBSTITUTED_OFF: 9,
  CLEAN_SHEET: 25,
} as const

/**
 * A player's involvement in one match, as `st` on
 * {@link PlayerPerformanceMatch}.
 *
 * **A different scale to {@link PLAYER_AVAILABILITY}**, despite the shared
 * key name. Established from the payload's own internal agreement:
 *
 *  - `0` carries no `mp` and no `p` at all — the fixture is in the future.
 *  - `5` is a start: `MATCH_EVENT.SUBSTITUTED_IN` never appears on it, and
 *    it is the only value whose minutes routinely reach 90+.
 *  - `3` is an appearance off the bench: all 266 observed carry
 *    `SUBSTITUTED_IN`, and the median is 29 minutes.
 *  - `1` and `4` both mean **did not play** — `0'` and no points. They are
 *    separated by availability at the time: every currently-injured player
 *    probed (an ACL tear, a shoulder injury) carries `1` for the matchday
 *    they missed, while players who were merely rested, doubtful or left out
 *    carry `4`. So `1` is "out injured" and `4` is everything else.
 *
 * The one thing `4` deliberately does *not* claim is a place on the bench.
 * Counting a full squad's statuses per matchday put `3 + 4` at up to eleven
 * players on a matchday, which is more than a bench holds — so `4` covers the
 * unused substitute and the player left out of the squad alike, and the two
 * are not distinguishable here.
 */
export const PLAYER_MATCH_STATUS = {
  /** Fixture has not been played. */
  UPCOMING: 0,
  /** Missed the match through injury. */
  INJURED: 1,
  /** Came on as a substitute. */
  SUBSTITUTE: 3,
  /** Did not play — bench or not in the squad; the two are indistinguishable. */
  DID_NOT_PLAY: 4,
  /** Started. */
  STARTED: 5,
} as const

/** `GET /v4/leagues/{leagueId}/players/{playerId}/performance`. */
export interface PlayerPerformanceResponse {
  /** Seasons, **oldest first**, one per competition season played. */
  it: PlayerPerformanceSeason[]
}

export interface PlayerPerformanceSeason {
  /** Season id, e.g. `"42"`. Unique, and what a picker should key on. */
  sid: string
  /** Season label, e.g. `"2026/2027"`. */
  ti: string
  /** Competition name, e.g. `"Bundesliga"`. */
  n: string
  /**
   * Every fixture of the player's club that season, ascending by matchday —
   * including the ones they took no part in.
   *
   * The club is **the club they were at that season**, so a player who moved
   * has another Bundesliga side's fixtures in the earlier entries. `pt` names
   * which of `t1`/`t2` they were on, but only for matches they played.
   */
  ph: PlayerPerformanceMatch[]
}

export interface PlayerPerformanceMatch {
  /** Match id. */
  mi: string
  /** Matchday number. */
  day: number
  /** Kick-off, ISO 8601. */
  md: string
  /** **Home** team id. */
  t1: string
  /** **Away** team id. */
  t2: string
  /** Home goals — absent until the match is played. */
  t1g?: number
  /** Away goals. */
  t2g?: number
  /** Home crest, CDN-relative. */
  t1im?: string
  /** Away crest, CDN-relative. */
  t2im?: string
  /**
   * The player's own team id for this match — `t1` or `t2`.
   *
   * **Only present when they played.** For a match they sat out, which side
   * they were on has to be inferred from the season's other entries.
   */
  pt?: string
  /**
   * Points scored. Absent — not `0` — for any match the player did not
   * appear in, which is what separates "played and scored nothing" from
   * "did not play".
   */
  p?: number
  /**
   * Minutes played, as a string with a trailing apostrophe: `"96'"`. Reaches
   * past 90 because stoppage time counts. `"0'"` for a non-appearance, and
   * absent entirely for a fixture still to come.
   */
  mp?: string
  /** Events, see {@link MATCH_EVENT}. Repeats — two assists arrive as `[3, 3]`. */
  k?: number[]
  /** The player's involvement, see {@link PLAYER_MATCH_STATUS}. */
  st?: number
  /** Matchday status: 0 = not played, 2 = finished. */
  mdst?: number
  /** True on the competition's current matchday. */
  cur?: boolean
  /** Season points **to date**, i.e. after this match. */
  tp?: number
  /** Season average **to date**. */
  ap?: number
  /** Season seconds played **to date**. */
  asp?: number
  /** Short matchday label, e.g. `"#1"` for the current one. */
  mdsn?: string
}

/* --- Market value --------------------------------------------------------- */

/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}/marketvalue/365`.
 *
 * One entry per day for the last year, plus what the current owner paid.
 */
export interface PlayerMarketValueResponse {
  /** Daily values, oldest first, no gaps. Empty for any window but 365. */
  it: MarketValuePoint[]
  /**
   * What the **current owner** paid, in €. `0` when nobody owns the player.
   *
   * Confirmed against two real purchases in a live league: a player bought
   * for 80.000.000 € reports exactly that, and `mv - trp` reproduces `prlo`
   * here and `mvgl` on the squad row to the euro.
   *
   * For a player *handed out* at league start (see {@link idp}) it is not a
   * price anybody paid — Kickbase books the basis at the market value of the
   * day instead, and `prlo` stays `0`. The UI has to say "Startkader" rather
   * than quote it as a purchase.
   */
  trp: number
  /** Profit or loss for the owner, in €. Exactly `mv - trp`. */
  prlo: number
  /**
   * Lowest value in the returned window, in €.
   *
   * **Can be `0`, and often is**: days before the player entered the
   * competition are still returned, carrying `mv: 0`, and this is the plain
   * minimum over all of them. A meaningful low has to ignore those — see
   * `marketValueExtremes` in `models.ts`.
   */
  lmv: number
  /** Highest value in the returned window, in €. */
  hmv: number
  /** True when the signed-in user is the owner. Absent when nobody owns them. */
  iso?: boolean
  /**
   * "Is default player" — handed out when a manager joined rather than
   * bought. Inferred, and it lines up on every player checked: it is true for
   * exactly those whose transfer history is a single `TRANSFER_TYPE.GRANTED`
   * entry, and false for both real purchases and unowned players.
   */
  idp?: boolean
}

export interface MarketValuePoint {
  /**
   * **Days since the Unix epoch**, not a timestamp — `20698` is 2026-09-02.
   * Whole days in UTC, so a plain `dt * 86_400_000` reconstructs the date.
   */
  dt: number
  /** Market value that day, in €. `0` before the player entered the league. */
  mv: number
}

/* --- Transfer history ----------------------------------------------------- */

/**
 * What kind of ownership event a {@link PlayerTransferItem} describes.
 *
 * **The type alone does not say which way the money went** — `u` does.
 * `TRANSFER_TYPE.TRADED` is stamped on both halves of a deal: with a `u` a
 * manager took the player on for `trp`, and *without* one the owner sold them
 * back to Kickbase for `trp`. Probed on 2026-09-08 against the league's
 * activity feed, whose `t: 15` entries name the direction outright: every
 * `u`-less `2` here matched a feed sale, seller and fee to the euro.
 *
 * Only these three values have been observed. `1` and anything above `3`
 * presumably exist, so unknown ones are rendered as a neutral "Wechsel" rather
 * than guessed at.
 */
export const TRANSFER_TYPE = {
  /** Handed to a manager without a fee — the squad dealt at league start. */
  GRANTED: 0,
  /**
   * Money changed hands. **Both directions**: a purchase when `u` names the
   * manager who received the player, a sale back to Kickbase when it does not.
   * The only type observed with a non-zero `trp`, whichever way it points.
   */
  TRADED: 2,
  /**
   * Given up for nothing — `trp: 0` and no `u`, because nobody received them.
   * Observed a minute after a `GRANTED`, i.e. a manager leaving the league.
   */
  RELEASED: 3,
} as const

/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}/transferHistory`.
 *
 * The whole chain in one response: the spec's `start` is a **page index**, not
 * an offset, and page 1 is already empty for a three-entry history. Nothing
 * pages it, and no `max` or `seasonId` is honoured.
 */
export interface PlayerTransferHistoryResponse {
  /**
   * Ownership events, **oldest first**. Empty for a player nobody has ever
   * owned — and for an unknown player id, which is not an error either.
   */
  it: PlayerTransferItem[]
}

export interface PlayerTransferItem {
  /**
   * The manager who **received** the player. Absent whenever nobody did — a
   * `TRANSFER_TYPE.RELEASED` entry, and equally a `TRANSFER_TYPE.TRADED` sale
   * back to Kickbase. Who gave them up is never named here; it is the owner
   * the entries before this one left in place.
   */
  u?: string
  /** Manager's display name. */
  unm?: string
  /** Manager's avatar, CDN-relative. Usually absent — see `withManagerFromRanking`. */
  uim?: string
  /** When it happened, ISO 8601. */
  dt: string
  /**
   * The fee, in €. `0` on `GRANTED` and `RELEASED`, a real figure on both
   * directions of a `TRADED` entry — paid by the buyer when `u` is there,
   * received by the seller when it is not.
   */
  trp: number
  /** See {@link TRANSFER_TYPE}. */
  t: number
}

/**
 * `GET /v4/leagues/{leagueId}/managers/{userId}/squad` — another manager's
 * players. Same rows as the signed-in user's own squad, minus the fields that
 * only make sense for your own team (offers).
 */
export interface ManagerSquadResponse {
  /** Manager's user id. */
  u: string
  /** Manager's display name. */
  unm: string
  /** Manager's avatar, CDN-relative. */
  uim?: string
  /** Manager status. */
  st?: number
  /** Number of players in the squad. */
  nps?: number
  it: ManagerSquadPlayer[]
}

export interface ManagerSquadPlayer {
  /** Player id. */
  pi: string
  /** Last name. */
  pn: string
  /** Team id. */
  tid: string
  /**
   * Lineup slot, **0-based**, or absent when the player is benched.
   *
   * Confirmed on a real opponent: 11 of 15 players carried `lo` `0…10` and the
   * remaining 4 carried none. Because `0` is a valid slot, membership must be
   * tested with `lo !== undefined` — the same trap as `SquadMember`.
   */
  lo?: number
  /** Observed as `0` on every player so far; meaning unknown. */
  lst?: number
  /** Position, see PLAYER_POSITION. */
  pos: number
  /** Status: 0 = fit, others = injured / suspended / away. */
  st: number
  /** Additional status codes. */
  stl?: number[]
  /** **Season** total points — not this matchday's. */
  p?: number
  /** Average points per matchday. */
  ap?: number
  /** Market value, in €. */
  mv: number
  mvt?: number
  /** Gain or loss since purchase, in €. */
  mvgl?: number
  /**
   * Change over the **last 24 hours**, in €, signed. **On this payload** —
   * present on every player of every squad probed 2026-09-08 — although the
   * model claimed otherwise for months and the Kader drew only the arrow.
   */
  tfhmvt?: number
  /** Change over the last 7 days, in €, signed. */
  sdmvt?: number
  /** What this manager paid, in €. Not on every player. */
  prc?: number
  /**
   * Lineup-probability tier, 1..5 — see {@link PlayerDetailResponse.prob}.
   * **Not observed on this payload** (2026-09-08: absent on every player,
   * while the viewer's own `/squad` carries it), so the Kader fetches it per
   * player. Declared so the gap-filling hook is a no-op if it ever arrives.
   */
  prob?: number
  pim?: string
  iotm?: boolean
}

export interface CompetitionPlayersResponse {
  /** The 25 best players of the matchday, points descending. */
  it: CompetitionPlayer[]
  /** The matchday the list is for. Always the competition's current one. */
  day: number
  /** Season label, e.g. `"26/27"`. */
  sn?: string
  /** Short matchday label, e.g. `"2"`. */
  mdsn?: string
}

export interface CompetitionPlayer {
  /** Player id. */
  pi: string
  /** Last name. */
  n: string
  /** Team id. */
  tid: string
  /** Match id of the next/current fixture. */
  mi?: string
  /** Points. */
  p: number
  /** Position, see PLAYER_POSITION. */
  pos: number
  /** Is injured / listed out. */
  il?: boolean
  /** Status. */
  st: number
  /** Minutes played. */
  mt?: number
  /** Goals. */
  g?: number
  /** Assists. */
  a?: number
  /** Penalties scored? */
  pes?: number
  /** Clean sheets. */
  cs?: number
  pim?: string
  /** Opponent team of the next fixture. */
  ot?: { i: string; tim?: string }
}

/**
 * `GET /v4/competitions/{competitionId}/players/search` — **players whose
 * name matches, across the whole competition**, scoped to one league.
 *
 * The only known way to reach a player who is neither in a squad, on the
 * market nor in a top-25 list. Nine fields, no paging metadata: the rows are
 * `it` and the caller counts them itself.
 *
 * The shape is taken from the published spec's captured example (`query=Kane`)
 * and not yet re-probed here, so every field but `pi` and `n` is marked **?**
 * — the example carries all nine, but says nothing about which of them are
 * omitted for, say, an unowned player. See
 * [docs/api/competitions.md](../../docs/api/competitions.md#get-v4competitionscompetitionidplayerssearch).
 */
export interface PlayerSearchResponse {
  /** The matches. Absent rather than empty when nothing matched (**?**). */
  it?: PlayerSearchPlayer[]
}

export interface PlayerSearchPlayer {
  /** Player id. */
  pi: string
  /** Last name — the same `n` the top-25 list serves, not a full name. */
  n: string
  /** **?** Market value, in €. */
  mv?: number
  /** **?** Position, see {@link PLAYER_POSITION}. */
  pos?: number
  /** **?** Availability: `0` is fit. See {@link PLAYER_AVAILABILITY}. */
  st?: number
  /**
   * **?** The owning manager's display name — `"Kickbase"` for a player
   * nobody in the league holds, which is how the game words an unowned
   * player elsewhere too. No id and no avatar travel with it, so a search row
   * can name an owner but not link to them.
   */
  onm?: string
  /** **?** He is listed on the transfer market. */
  iotm?: boolean
  /** **?** Team id. */
  tid?: string
  /** **?** Portrait, CDN-relative. */
  pim?: string
}

/* -------------------------------------------------------------------------- */
/* Competition                                                               */
/* -------------------------------------------------------------------------- */

export interface CompetitionTableResponse {
  it: CompetitionTableRow[]
}

export interface CompetitionTableRow {
  /** Team id. */
  tid: string
  /** Team name. */
  tn: string
  /** Team image path, relative to the CDN root. */
  tim?: string
  /** Current points. */
  cp: number
  /** Current placement. */
  cpl: number
  /** Previous placement. */
  pcpl?: number
  /** Matches played. */
  mc: number
  /** Goal difference. */
  gd: number
  /** Kickbase points scored by the team. */
  sp?: number
  il?: boolean
}

/* -------------------------------------------------------------------------- */
/* One club's profile — the whole squad in one response                       */
/* -------------------------------------------------------------------------- */

/**
 * `GET /v4/leagues/{leagueId}/teams/{teamId}/teamprofile` — a club, its
 * standing, and **every player it has**, with market values, lineup
 * probabilities and who owns them.
 *
 * Probed live 2026-09-05 across all 18 Bundesliga clubs (23–29 players each).
 * It is the only bulk source of a club's squad, and it replaces a fan-out of
 * one request per player that the [club page](../../docs/pages/team.md) paid
 * until it was found.
 *
 * **`/v4/competitions/{competitionId}/players` is not that source**, whatever
 * its name and its published documentation say. It returns the matchday's
 * **twenty-five best players**, points descending, so a club with nobody in
 * that top 25 resolves to nothing at all. That is what made the club page's
 * Kader render empty for seventeen clubs out of eighteen.
 *
 * ## Two spellings, and only one of them knows your league
 *
 * The competition-scoped `/v4/competitions/{competitionId}/teams/{teamId}/teamprofile`
 * answers 200 with a **byte-identical body minus four fields**. The
 * league-scoped spelling above is the one to use whenever ownership matters:
 * verified by diffing the two responses for the same club, it alone adds
 * {@link TeamProfilePlayer.oui}, {@link TeamProfilePlayer.onm},
 * {@link TeamProfilePlayer.lo} and a real {@link TeamProfilePlayer.mvgl}, and
 * fills in `iotm`/`ofc` rather than sending them zeroed.
 *
 * Neither `/v4/competitions/{id}/teams` nor `…/teams/{tid}` nor
 * `…/teams/{tid}/players` exists — all 404. Only the `teamprofile` suffix
 * resolves, which is why an earlier round of probing concluded there was no
 * per-club endpoint at all.
 */
export interface TeamProfileResponse {
  /** Team id. */
  tid: string
  /** Club name, spelled out. */
  tn: string
  /** Crest, CDN-relative (an SVG). */
  tim?: string
  /** Current placement in the real table. */
  pl?: number
  /** **The club's total market value**, in €. */
  tv?: number
  /** Wins, draws, losses this season. */
  tw?: number
  td?: number
  tl?: number
  /** The squad. */
  it?: TeamProfilePlayer[]
  /** How many players are in `it` — it has always matched `it.length`. */
  npt?: number
  /**
   * The club's projected starting eleven as one poster, CDN-relative.
   *
   * The same image `plpim` on a player detail carries, and the reason that
   * field is useless per player: it is a fact about the **club**. Here it is
   * served once, where it belongs.
   */
  plpim?: string
  /** The assessment source's logo (Ligainsider), CDN-relative. */
  plpurl?: string
  /** ✗ A second logo. Unidentified; not rendered. */
  pclpurl?: string
  /** ✗ `true` on every club probed. Presumably "a projected lineup exists". */
  avpcl?: boolean
  /** When the lineup assessment was last revised, ISO 8601. */
  ts?: string
}

/**
 * One player in a club's profile.
 *
 * **Zeroed counters are omitted**, as everywhere in this API: `ap` is absent
 * for a player who has not featured, and `oui`/`onm` are absent — not `"0"` —
 * for a player nobody owns. That last difference matters, because `oui` on a
 * [player detail](#PlayerDetailResponse) *is* the string `"0"` when unowned;
 * here absence is the signal and there is no placeholder to filter out.
 */
export interface TeamProfilePlayer {
  /** Player id. Spelled `i`, as on the squad payload. */
  i: string
  /** Last name. No first name is served here. */
  n: string
  /** Team id — the club whose profile this is, repeated on every row. */
  tid?: string
  /** Position, see {@link PLAYER_POSITION}. */
  pos: number
  /** Availability, see {@link PLAYER_AVAILABILITY}. `0` is fit. */
  st: number
  /** Portrait, CDN-relative. */
  pim?: string
  /** Market value, in €. */
  mv?: number
  /** Market-value trend, see {@link MARKET_VALUE_TREND}. */
  mvt?: number
  /**
   * Change over the **last seven days**, in €, signed.
   *
   * Confirmed arithmetically 2026-09-05 against `/marketvalue/365`: for a
   * player on `mv: 34781516`, `sdmvt` was `349459` and the daily series read
   * `34432057` exactly seven points earlier. The **24-hour** figure is
   * `tfhmvt`, and it is **not on this payload** — 6799 for the same player —
   * so a one-day change still costs one request per player.
   */
  sdmvt?: number
  /**
   * Profit or loss against what the owner paid, in €.
   *
   * Only meaningful on the league-scoped spelling; the competition-scoped one
   * sends `0` for everybody.
   */
  mvgl?: number
  /** Average points per appearance. Absent for a player who has not featured. */
  ap?: number
  /** Lineup-probability tier, 1..5. See {@link PlayerDetailResponse.prob}. */
  prob?: number
  /**
   * Owning manager's user id — **a number here**, where every other payload
   * spells an id as a string, and **absent** rather than `"0"` when nobody
   * owns the player.
   */
  oui?: number
  /** The owning manager's display name. Absent with `oui`. */
  onm?: string
  /** That manager's lineup slot for the player (`lo` elsewhere), if fielded. */
  lo?: number
  /** The player is listed on the transfer market. */
  iotm?: boolean
  /** Offers standing on him. */
  ofc?: number
  /** ✗ `1` on every player probed. Unidentified. */
  lst?: number
}

/* -------------------------------------------------------------------------- */
/* Matchdays and fixtures                                                     */
/* -------------------------------------------------------------------------- */

/** `GET /v4/competitions/{competitionId}/matchdays`. */
export interface MatchdaysResponse {
  /** The **current** matchday number. */
  day: number
  /** Every matchday of the season. */
  it: MatchdayItem[]
}

export interface MatchdayItem {
  /** Matchday number. */
  day: number
  /** Display name, e.g. `"2 Match Day"`. */
  mdln?: string
  /** Fixtures. A team appears at most once per matchday. */
  it: FixtureItem[]
}

export interface FixtureItem {
  /** Match id. */
  mi: string
  day: number
  /** Kick-off, ISO 8601. */
  dt: string
  /** **Home** team id. */
  t1: string
  /** **Away** team id. */
  t2: string
  /** Home team short symbol, e.g. `"FCB"`. */
  t1sy?: string
  /** Away team short symbol. */
  t2sy?: string
  /** Home team crest, CDN-relative (an SVG). */
  t1im?: string
  /** Away team crest, CDN-relative. */
  t2im?: string
  /** Home goals — present once played. */
  t1g?: number
  /** Away goals. */
  t2g?: number
  /** Match status: 0 = upcoming, 2 = finished (others unconfirmed). */
  st?: number
  il?: boolean
}

/* -------------------------------------------------------------------------- */
/* One match, live                                                            */
/* -------------------------------------------------------------------------- */

/**
 * `GET /v4/matches/{matchId}/details` — the live state of one match.
 *
 * Verified against a finished Bundesliga fixture. **There is no `mi`**: the
 * response does not name the match it describes, so a caller fanning out over
 * a matchday has to remember which request each answer belongs to.
 */
export interface MatchDetailsResponse {
  /** Home team id. */
  t1: string
  /** Away team id. */
  t2: string
  /** Home team name, and its short symbol. */
  t1n?: string
  t1sy?: string
  t2n?: string
  t2sy?: string
  /** Goals. Present from kick-off, `0` before either side scores. */
  t1g?: number
  t2g?: number
  /** Crests, CDN-relative. */
  t1im?: string
  t2im?: string
  /**
   * The **minute**, as the API counts it — observed `95` on a finished match
   * whose `mtd` read `"90"`, so this runs past 90 with stoppage time.
   */
  mt: number
  /** Kick-off, ISO 8601. */
  md?: string
  /** Match status. `2` is played to the end, as `st` is elsewhere. */
  mst?: number
  /** Minute as a display string, e.g. `"90"`. */
  mtd?: string
  /**
   * **Not the "lineups are official" flag it was read as.** `false` in every
   * state observed — nineteen hours before kick-off with no sheet, twenty
   * minutes before it with both sheets out, and on a finished match — and
   * `false` on all 306 fixtures of the season. Nothing reads it; the populated
   * lineup arrays are the signal. See
   * [the API notes](../../docs/api/matches.md#il-means-nothing-here-the-sheet-itself-is-the-signal).
   */
  il?: boolean
  /**
   * Home starting eleven, and the rest of the squad. **Empty until that club
   * names its team**, roughly an hour before kick-off; never a prediction.
   */
  t1lp?: MatchLineupPlayer[]
  t1nlp?: MatchLineupPlayer[]
  t2lp?: MatchLineupPlayer[]
  t2nlp?: MatchLineupPlayer[]
  /**
   * Each club's **team-sheet publication time**, ISO 8601 — home and away, a
   * minute or two apart, absent until that club names its team. Documented
   * here as formation strings (`"4-2-3-1"`) until 2026-09-11; they are dates.
   */
  ts1?: string
  ts2?: string
  /** Bookmaker odds — home, draw, away. Present before the match, then gone. */
  bo?: { o1?: number; ox?: number; o2?: number }
  /**
   * Each club's **projected-lineup poster**, CDN-relative — the team-level
   * image `plpim` also carries on a player. Upcoming matches only. Unused.
   */
  t1pli?: string
  t2pli?: string
  /** Everything that happened, newest first. */
  events?: MatchEventItem[]
}

/** One player in a match's real-world lineup. Carries **no points**. */
export interface MatchLineupPlayer {
  /** Player id — a **number** here, unlike everywhere else. */
  i: number
  /** Last name. */
  n: string
  /** Position code, see {@link PLAYER_POSITION}. */
  pos?: number
  /** Portrait, CDN-relative. */
  pim?: string
}

/** One thing that happened in a match. */
export interface MatchEventItem {
  /** Player id, or `"0"` for a match-level event (kick-off, half-time, …). */
  pi?: string
  /** Player name. Absent on match-level events. */
  pn?: string
  /** Team id. */
  tid?: string
  /**
   * Event kind, on the **same scale as `k`** on the player-performance
   * endpoint — see {@link MATCH_EVENT}. Verified on a 5:1: five `1`s and one
   * `2`, four `4`s, ten `8`s.
   */
  ke: number
  /** Minute it happened. */
  mt: number
  /**
   * A related event, e.g. the assist folded into a goal.
   *
   * **Its `pi` is `"0"` even though `pn` names somebody**, so the related
   * player cannot be identified by id. Unused for that reason.
   */
  rev?: MatchEventItem
  /** Portrait, CDN-relative. */
  pim?: string
}

/** `GET /v4/live/eventtypes` — names for every scoring event. */
export interface LiveEventTypesResponse {
  /** Last updated, ISO 8601. */
  lcud?: string
  it: Array<{ i: number; ti: string }>
}

/* -------------------------------------------------------------------------- */
/* Team center — one manager's squad on one matchday                          */
/* -------------------------------------------------------------------------- */

/**
 * `GET /v4/leagues/{leagueId}/users/{userId}/teamcenter?dayNumber={n}` — the
 * **matchday snapshot**: a manager's squad and lineup as they stood then.
 *
 * The only historical source in the API, and the only way to see *any*
 * manager's lineup for a matchday other than the current one. See
 * {@link endpoints.leagues.managerTeamcenter} for the spelling trap that hid
 * it, and [duel detail](../../docs/pages/duel-detail.md#the-squad-it-shows-is-the-matchdays)
 * for what it fixes.
 *
 * **`dayNumber` is required.** Omitted, out of range (`0`, `99`), or naming a
 * matchday from before the league existed, it answers 200 with both player
 * lists empty rather than erroring — so "empty" has to be read as "nothing to
 * show", never as "no players".
 */
export interface TeamcenterResponse {
  /** The requested manager's display name. */
  n?: string
  /** Fielded players — the eleven that was in the lineup that matchday. */
  lp?: TeamcenterPlayer[]
  /** Everyone else in the squad that matchday. */
  nlp?: TeamcenterPlayer[]
  /**
   * Every manager in the league, each with the players they have fielded.
   *
   * **It ignores `dayNumber`.** It looks like the one bulk source of historical
   * ownership in the API and it is not: whatever matchday is asked for, the
   * lineups come back as they stand **today**. It was used for the
   * [match lineup](../../docs/pages/match-detail.md#it-is-the-matchdays-lineup-not-todays-squad)'s
   * ownership badges for exactly one round, and a past matchday duly showed the
   * current elevens.
   *
   * Only the addressed manager's own {@link lp}/{@link nlp} honour the
   * parameter, which is why `useMatchdayLineups` fans out one request per
   * manager instead of reading this. **Unused.**
   *
   * Fielded players only either way: there is no `nlp` per manager here.
   */
  us?: TeamcenterUser[]
  /** Count of the current lineup, observed as `11`. */
  clpc?: number
  /** Meaning unknown; observed as `0`. */
  ppc?: number
}

/** One league member as the team center lists them. */
export interface TeamcenterUser {
  /** User id. */
  i: string
  /** Display name. */
  unm: string
  /** Meaning unconfirmed; observed as `true` for every member. */
  pa?: boolean
  /** That manager's fielded players. Observed empty before kick-off. */
  lp?: TeamcenterPlayer[]
  /** Player images for {@link lp}. Observed empty before kick-off. */
  lpi?: string[]
}

/**
 * One player in a team-center list.
 *
 * Verified on a real response for an upcoming matchday: `i`, `n`, `tid`, `st`,
 * `mi`, `md`, `mst`, `pim`. Everything below beyond those is marked optional
 * because a **played** matchday has not been mapped field-by-field yet — the
 * account available for probing had no played matchday in its league. That is
 * also why the app does not read points from here: `ph` on the player endpoint
 * is the proven source, and `p` below is a candidate to switch to once seen.
 */
export interface TeamcenterPlayer {
  /** Player id. */
  i: string
  /** Last name. */
  n: string
  /** Team id. */
  tid: string | number
  /** Availability (`0` fit), as elsewhere. */
  st?: number
  /**
   * Position code, as {@link PLAYER_POSITION}.
   *
   * Present on `teamcenter/myeleven`'s `lp` entries, **absent** from the
   * day-scoped variant's `nlp` entries. Treated as optional and back-filled
   * from the squad the caller already holds — see `useMatchdaySquad`.
   */
  pos?: number
  /** The player's club fixture that matchday. */
  mi?: string | number
  /** Kick-off of that fixture, ISO 8601. */
  md?: string
  /** Per-player match status. Observed `0` before kick-off; scale unconfirmed. */
  mst?: number
  /** Portrait, CDN-relative. */
  pim?: string
  /** Points that matchday — **unconfirmed**, see the note above. */
  p?: number
}

/* -------------------------------------------------------------------------- */
/* Scout list                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * `GET /v4/leagues/{leagueId}/scoutedplayers` — **the players this account has
 * marked in this league**.
 *
 * Read off a **live response** (probed 2026-12-07 against a real league), which
 * replaced a guess: this file used to carry a house-style shape with every
 * field marked **?**, and the reader used to dig ids out of `unknown`. The
 * payload is the usual `it` envelope, and each entry is a small player row
 * carrying rather more than an id — enough for the
 * [scout list](../components/market/ScoutedListTab.tsx) to draw a row without
 * a second request per player.
 *
 * **The order is the list's own and it is newest-first.** Verified by adding
 * players in a known sequence and re-reading: a player marked five seconds
 * after one with a lower id still comes back first, so this is not an id sort.
 * Marks made inside the same second come back **id-ascending**, which is the
 * only tie-break ever observed. There is no timestamp on the wire — the order
 * *is* the timestamp, and it is the only thing the app has to date a mark by.
 */
export interface ScoutedPlayersResponse {
  /** The marked players, **most recently marked first**. */
  it?: ScoutedPlayer[]
}

/**
 * One entry of the scout list.
 *
 * Note `pi` for the player id, not the `i` the rest of this API uses for one —
 * the same spelling a squad member has, and the reason this type is read
 * rather than assumed.
 */
export interface ScoutedPlayer {
  /** Player id. Spelled `pi`, not `i`. */
  pi: string
  /** Last name — the payload carries no first name. */
  n?: string
  /** Club id. */
  tid?: string
  /** Availability: 0 is fit, anything else is injured / suspended / away. */
  st?: number
  /** Position code, see POSITION. */
  pos?: number
  /** Market value, in €. Arrives as a float. */
  mv?: number
  /**
   * **Who owns him**, by display name — a manager in this league, or the
   * literal string `Kickbase` when nobody does.
   *
   * There is no owner *id* on this payload, only the name, which is why the
   * scout list resolves a face by matching it against the standings rather
   * than by looking a manager up.
   */
  onm?: string
  /**
   * **Is he on the transfer market right now?**
   *
   * True both for a Kickbase listing (`onm: "Kickbase"`) and for one a manager
   * has put up (`onm` naming him) — the flag says *listed*, not *unowned*. It
   * carries neither price nor expiry; those are joined from the market
   * response, which the same page has already fetched.
   */
  iotm?: boolean
  /** Portrait, CDN-relative. */
  pim?: string
}

/* -------------------------------------------------------------------------- */
/* Activities feed                                                            */
/* -------------------------------------------------------------------------- */

/**
 * `t` on an activities-feed entry — what kind of event it records.
 *
 * Established 2026-09-07 from 620 entries across two leagues, each type's
 * `data` read against what the league had actually done. Unlisted codes exist
 * (`16` arrived with an empty `data`, and the spec's example shows `22`); the
 * mapper hands them through as `unknown` and the UI skips them.
 */
export const ACTIVITY_TYPE = {
  /** A player was put on the transfer market — by Kickbase or by a manager. */
  PLAYER_LISTED: 3,
  /** A manager joined the league. */
  MANAGER_JOINED: 5,
  /**
   * A manager left the league. Every user carrying it had a `5` before and is
   * missing from the current member list.
   */
  MANAGER_LEFT: 13,
  /** A transfer went through — `data.t` says in which direction. */
  TRANSFER: 15,
  /** A matchday was scored. Carries the **viewer's** placement. */
  MATCHDAY_FINISHED: 17,
  /**
   * The daily login bonus (*Auflaufprämie*), **from the spec's example
   * only**: `{ bn: 10000, day: 1 }`. Never observed live — the test account
   * has not collected one — so the reading is unconfirmed.
   */
  LOGIN_BONUS: 22,
  /** The **viewer** earned an achievement. */
  ACHIEVEMENT: 26,
  /** The league was founded. The oldest entry of every feed. */
  LEAGUE_FOUNDED: 28,
} as const

/** `GET /v4/leagues/{leagueId}/activitiesFeed`. */
export interface ActivitiesFeedResponse {
  /** The entries, **newest first**. `af` = activities feed. */
  af: ActivityItem[]
  /** An image path, identical across leagues. Purpose unknown. */
  onbft?: string
}

export interface ActivityItem {
  /** Entry id. Numeric strings, descending with `dt`. */
  i: string
  /** Event type — see {@link ACTIVITY_TYPE}. */
  t: number
  /** ISO 8601. */
  dt: string
  /** Comment count. `0` on every entry observed. */
  coc?: number
  /** Type-specific payload — see the `Activity*Data` shapes. Can be `{}`. */
  data?: Record<string, unknown>
}

/**
 * `GET /v4/leagues/{leagueId}/activitiesFeed/{activityId}/comments`.
 *
 * The envelope is measured — `{"coc": 0, "it": []}` on every entry of both
 * probed leagues. What is *inside* `it` is not, and could not be: nobody has
 * ever commented in either league, and the published spec leaves the item
 * schema empty (`items: {}`).
 */
export interface ActivityCommentsResponse {
  /** Comment count, the same figure the feed entry carries as `coc`. */
  coc?: number
  it?: ActivityCommentItem[]
}

/**
 * One comment — **every field here is a guess**, and marked so.
 *
 * There is no live example and no schema. The spellings below are the ones
 * this API uses for the same things everywhere else: `comm` is the field name
 * the `POST` body takes for the text, and `ui`/`unm`/`uim`/`dt` are how a user
 * and a timestamp are named on the ranking, the feed and the chat payloads
 * alike. [`toActivityComment`](./hooks/useActivityComments.ts) reads several
 * spellings per field rather than betting on one.
 *
 * Delete this hedging the moment a real comment is seen.
 */
export interface ActivityCommentItem {
  /** **?** Comment id. */
  i?: string
  /** **?** The text. `comm` is what the `POST` body calls it. */
  comm?: string
  /** **?** Other spellings seen for a message body elsewhere in this API. */
  c?: string
  cmt?: string
  /** **?** Author id, name and avatar. */
  ui?: string
  unm?: string
  uim?: string
  /** **?** Written at, ISO 8601. */
  dt?: string
}

/**
 * `GET /v4/leagues/{leagueId}/players/{playerId}/transfers` — the player's
 * market state and **the viewer's own bid on him**.
 *
 * Not `transferHistory`; see {@link PlayerTransferHistoryResponse} for that.
 * Probed 2026-09-07 with and without a standing offer.
 */
export interface PlayerOffersResponse {
  /** Player's last name. */
  n: string
  /** Current owner's user id. `null` when nobody owns him. */
  oui?: string | null
  /**
   * The owner's display name. **Only while he is listed** — it appeared the
   * moment a listing went up and was gone again when it was withdrawn.
   */
  onm?: string
  /** Market value, in €. Also served for a player who is not listed. */
  mv?: number
  /** Listing price, in €. `0` when he is not on the market. */
  prc?: number
  /** Is he on the transfer market right now. */
  iotm?: boolean
  /** Seconds left on the listing. */
  exs?: number
  /**
   * **What the viewer offered**, in €. Absent when they have not bid — which
   * is also how it reads for every *completed* transfer probed, though no
   * losing bid has been observed to test it against.
   */
  uop?: number | null
  /** The viewer's offer id — their own user id. */
  uoid?: string | null
  /**
   * The offers this account may see: **its own bid on somebody else's
   * listing, and — presumably — every bid on its own** (**?**). The second
   * half is the reading the seller panel is built on and is *not* proven: the
   * probe put a player up and got `ofs: []` back, because no second account
   * bid on him. The market payload's `ofs` follows the same visibility rule.
   */
  ofs?: PlayerOffer[] | null
  iposl?: boolean
  ipl?: boolean
  plpim?: string
  ts?: string
}

export interface PlayerOffer {
  /** Bidder's user id. */
  u: string
  /**
   * Bidder's display name. Carried by the market payload's `ofs`; **not seen
   * on this one**, where the only observed entry was the viewer's own — so
   * anything drawing a name falls back to the standings.
   */
  unm?: string
  /** Bidder's avatar, CDN-relative. Same caveat as {@link PlayerOffer.unm}. */
  uim?: string
  /** Offer id — the same as `u` for one's own offer. */
  uoid: string
  /** Offered price, in €. */
  uop: number
  /** Offer status. `0` on every offer observed. */
  st?: number
}

/** `data` on a `PLAYER_LISTED` entry. */
export interface ActivityListingData {
  /** Player id. */
  pi: string
  /** Club id. */
  tid: string
  /** First name. Present but empty for single-name players. */
  fn?: string
  /** Last name. */
  ln: string
  /** Nickname, on the rare player who has one (`"Bernardo"`). */
  nin?: string
  /** Market value at listing, in €. */
  mv: number
  /** Portrait, CDN-relative. */
  pim?: string
  /** Club crest, CDN-relative. Absent on about a quarter of entries. */
  tim?: string
}

/** `data` on a `TRANSFER` entry. */
export interface ActivityTransferData {
  /** Player id. */
  pi: string
  /** Player's **last** name. */
  pn: string
  /** Club id. */
  tid: string
  /**
   * Direction: `1` a manager **bought** (`byr` names them, no `slr`), `2` a
   * manager **sold** back to Kickbase (`slr`, no `byr`). Only these two seen,
   * and never both names on one entry.
   */
  t: number
  /** Fee paid, in €. */
  trp: number
  /** Buyer's display name. */
  byr?: string
  /** Seller's display name. */
  slr?: string
  pim?: string
  tim?: string
}

/**
 * `GET /v4/leagues/{leagueId}/activitiesFeed/{activityId}` for a `TRANSFER`
 * entry — the single-entry read, which carries **more than the list does**.
 */
export interface ActivityDetailResponse {
  /** ISO 8601, the same instant the list entry carries. */
  dt: string
  /** Event type — see {@link ACTIVITY_TYPE}. */
  t: number
  data?: Record<string, unknown>
}

/**
 * `data` on a `TRANSFER` entry **read singly**. Not the list's shape: the
 * name comes split, the buyer comes as an object, and the market value and
 * the viewer's beaten bid are here and nowhere else.
 */
export interface ActivityTransferDetailData {
  /** Player id. */
  pi: string
  /** First name. */
  fn?: string
  /** Last name. */
  ln: string
  /** Club id. */
  tid: string
  /** Fee paid, in €. */
  trp: number
  /** Market value at the time of the deal, in €. */
  mv?: number
  /**
   * **What the viewer bid and lost with**, in €. Absent on every transfer
   * they did not bid on and on every one they won — see
   * [`activity`](../endpoints.ts) for how it was established.
   */
  do?: number
  /** The buyer, as an object — the list gives the name only. */
  byr?: { i: string; n: string; uim?: string }
  /** The seller, likewise. */
  slr?: { i: string; n: string; uim?: string }
  /** Direction flag. `true` on buys, `false` on sales — not an offer flag. */
  isop?: boolean
  pim?: string
}

/** `data` on a `MANAGER_JOINED` or `MANAGER_LEFT` entry. */
export interface ActivityManagerData {
  /** User id. */
  i: string
  /** Display name. */
  n: string
  /** Avatar, CDN-relative. Only for users who have one. */
  uim?: string
}

/**
 * `data` on a `MATCHDAY_FINISHED` entry. **Empty** when the viewer took no
 * part in the matchday (a league they joined without fielding a team).
 */
export interface ActivityMatchdayData {
  day: number
  /** `"Spieltag 2"` — already localised. */
  mdln: string
  /** The **viewer's** user id. */
  i: string
  /** The viewer's placement on that matchday. */
  pl: number
}

/** `data` on an `ACHIEVEMENT` entry. */
export interface ActivityAchievementData {
  /** Achievement type, on the `/user/achievements` scale (`5`, `100`, `7502`). */
  t: number
  /** Name — `"Spieltagssieger"`. Localised by `Accept-Language`. */
  n: string
  /** Description — `"Werde Spieltagssieger"`. */
  d: string
}

/**
 * `GET /v4/leagues/{leagueId}/managers/{managerId}/transfer` — one manager's
 * completed deals, newest first. Probed 2026-12-15: sixteen entries came back
 * in one page and `?start=16` answered an empty `it`.
 */
export interface ManagerTransfersResponse {
  /** The manager's id and display name. */
  u?: string
  unm?: string
  it?: ManagerTransferEntry[]
}

export interface ManagerTransferEntry {
  /** Player id. */
  pi: string
  /** Player's last name. */
  pn: string
  tid?: string
  /** `1` bought, `2` sold. */
  tty: number
  /** The fee, in €. */
  trp: number
  /** ISO 8601. */
  dt: string
  pim?: string
  /** The other manager, when the deal was not with Kickbase. */
  othnm?: string
}

/**
 * `GET /v4/leagues/{leagueId}/managers/{managerId}/dashboard` — the fields the
 * app reads. Probed 2026-12-28 for all ten managers of a duel league.
 */
export interface ManagerDashboardResponse {
  u?: string
  /**
   * **Transfers this season**, purchases and sales together. Absent for a
   * manager who has made none. For the five managers whose transfer log is
   * this season's alone it matched the log's length (one was off by two); for
   * the five with earlier seasons in the log it is far smaller.
   */
  t?: number
  /** **Transfer profit this season**, in €. Kickbase's own sum. */
  prft?: number
  /** Season points, average per matchday, matchday wins. */
  tp?: number
  ap?: number
  mdw?: number
  /** Today's squad value — equal to `SUM(mv)` over `/squad` to the euro. */
  tv?: number
}

/**
 * `GET /v4/leagues/{leagueId}/managers/{managerId}/performance`.
 *
 * Probed 2026-09-08 for every manager of a first-season league; the shape of
 * finished seasons is from the spec's captured example, which carries four.
 */
export interface ManagerPerformanceResponse {
  /** User id. */
  u: string
  /** Display name. */
  unm: string
  /** Unknown — `1` in the spec, `3` live. */
  st?: number
  /**
   * One entry per season, **oldest first**. Absent for a manager who joined
   * this season and has not played yet — observed `[]`.
   */
  it?: ManagerPerformanceSeason[]
}

export interface ManagerPerformanceSeason {
  /** Season id — `"15"`, `"20"`, … `"42"`. Steps by five; not a year. */
  sid: string
  /** Season label, the long form — `"2026/2027"`. */
  sn: string
  /**
   * Final placement. **`0` for a season still running**, for every manager —
   * the leader, whose `/dashboard` reads `pl: 1`, included. Finished seasons
   * are expected to read 1-based like the rest of the API, but none has been
   * observed live; see docs/api/leagues.md#how-often-has-a-manager-won-the-league.
   */
  pl: number
  /** Total points — the sum of the season's `mdp`. */
  tp: number
  /** Average points, truncated; a sat-out matchday counts as `0`. */
  ap: number
  /** Matchday wins — the count of `tw: true` below. */
  mdw: number
  /**
   * Every matchday of the season **from where the manager joined**, played or
   * not — the running season lists them all the way to day 34.
   */
  it: ManagerPerformanceMatchday[]
}

export interface ManagerPerformanceMatchday {
  day: number
  /** Points that matchday; `0` when sat out, **absent** when not yet played. */
  mdp?: number
  /** Won the matchday. */
  tw: boolean
  /** Kick-off, ISO 8601. Only on the running season. */
  md?: string
  /**
   * Unknown — stamped `true` on the live matchday's index across every
   * season, finished ones included. Do not render.
   */
  cur?: boolean
}

/**
 * `GET /v4/leagues/{leagueId}/user/achievements/{type}`.
 *
 * Probed 2026-09-07 for six earned and three unearned types. The earned ones
 * carry `ac` and `dt`; the unearned ones neither.
 */
export interface AchievementResponse {
  /** Achievement type — see docs/api/codes.md#achievement-type. */
  t: number
  /** Name — `"Spieltagssieger"`. */
  n: string
  /** Description — `"Werde Spieltagssieger"`. */
  d: string
  /** How often it has been earned. Absent until the first time. */
  ac?: number
  /** Earned at least once. */
  ise: boolean
  /**
   * The reward, in €. `1000000` for Spieltagssieger, `100000` for Erster
   * Deal, `0` for Managerlizenz. Present on unearned types too — it is what
   * the achievement *pays*, not what was paid.
   */
  er: number
  /** When it was last earned, ISO 8601. Absent until then. */
  dt?: string
  /** Unknown — `true` on three of six earned, `false` on the rest. */
  isrp?: boolean
}

/** `data` on a `LOGIN_BONUS` entry — from the spec only, see {@link ACTIVITY_TYPE}. */
export interface ActivityBonusData {
  /** Bonus paid, in €. */
  bn: number
  /** Consecutive day. */
  day: number
}

/** `data` on a `LEAGUE_FOUNDED` entry. */
export interface ActivityLeagueData {
  /** League name. */
  lnm: string
}

/* -------------------------------------------------------------------------- */
/* User                                                                      */
/* -------------------------------------------------------------------------- */

export interface UserSettingsResponse {
  u: {
    /** User id. */
    i: string
    /** Email. */
    em: string
    /** Username. */
    unm: string
    /** Avatar path, relative to the CDN root. */
    uim?: string
  }
}

/**
 * `GET /v4/bonus/collect` — the daily login bonus, **collected by asking**.
 *
 * One entry in `it` per league the user is in, followed by seven fields that
 * are a house ad and have nothing to do with the bonus (`fb`, `lf`, `url`,
 * `btt`, `dtc`, `bstc`, `btc`) — none of them typed here, because nothing in
 * the app renders that ad.
 *
 * What an **already-collected** day answers — an empty `it`, a `4xx`, or the
 * same payload again — is unknown; it cannot be established without spending a
 * day's bonus to find out. Callers must treat a missing `it` as "nothing was
 * paid". See [docs/api/user.md](../../docs/api/user.md#get-v4bonuscollect).
 */
export interface BonusCollectResponse {
  it?: BonusCollectItem[]
}

export interface BonusCollectItem {
  /** League id. */
  li: string
  /** League name. */
  lnm: string
  /** What was just paid, in €. `10000` on day 1. */
  v: number
  /** The streak day, counting from 1. Resets when a day is missed. */
  day: number
  /** Budget **after** the credit, in € — the same figure `/leagues/{id}/me` answers with `b`. */
  b: number
  /** League avatar, relative to the CDN root. */
  lim?: string
}
