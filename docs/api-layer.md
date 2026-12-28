# API layer

[← Back to index](README.md)

Everything that speaks to Kickbase lives under [`src/api/`](../src/api/). The
layer has one job beyond fetching: **translate**. Kickbase's v4 API uses
heavily abbreviated field names, and none of them reach a component.

This page is about **the layer**. For the API itself — every endpoint, its
parameters and every field of its response — see the
[Kickbase API reference](api/README.md).

## The request path

```
component
   └─ useSquad(leagueId)                 api/hooks/useSquad.ts
        └─ get<SquadResponse>(...)       api/client.ts
             └─ request interceptor      attaches Bearer token
             └─ axios
             └─ response interceptor     403 → renew + retry once
                                         any error → ApiError
        └─ mapSquad(response)            SquadResponse → SquadMember[]
```

## The axios instance

[`client.ts`](../src/api/client.ts) exports exactly one `api` instance —
20 s timeout, JSON headers, base URL from `env`. It contains **no React**,
which is what lets the auth layer depend on it without a circular import.

It also sends **`Accept-Language: de-DE`**. Kickbase localises the prose it
serves from that header, and the one field it matters for is `stxt`, the reason
a player is unavailable: without it you get "Training deficit - misses
DFB-Pokal match" in the middle of an otherwise German UI, with it
"Trainingsrückstand - verpasst DFB-Pokal-Spiel". Everything else in the
payloads is codes and numbers, so that is the only thing the header changes.

The auth layer injects two functions at startup:

```ts
setTokenProvider(() => tokenRef.current)  // where to read the current token
setReauthHandler(renewSession)            // what to do about a dead token
```

Requests can opt out of the `Authorization` header by passing the exported
`anonymousRequest` config — only login does this, because a stale token on the
login call makes Kickbase reject it.

Per-request flags travel in a `meta` field, added to axios's own
`AxiosRequestConfig` via module augmentation:

```ts
interface RequestMeta {
  skipAuth?: boolean            // set by anonymousRequest
  retriedAfterReauth?: boolean  // set internally, caps the retry at one
}
```

`get<T>()` and `post<T>()` helpers unwrap `response.data`, so hooks never
touch the axios response envelope.

The recovery path is documented in full in
[Authentication](authentication.md#renewal-two-paths).

## The time machine (dev only)

In a dev build with any time-machine variable set (see
[Development profiles](infrastructure.md#development-profiles)),
[`src/dev/timeMachine/middleware.ts`](../src/dev/timeMachine/middleware.ts)
replaces `api.defaults.adapter` with a wrapper around the real one. It is
installed by [`main.tsx`](../src/main.tsx) before the first render and never
reaches a production build.

The adapter is the last step before the network: the request interceptor has
already attached the token, the response interceptor (re-authentication,
`ApiError`) has not run yet. So one place sees every request before it leaves
and every response before any hook does — **no hook knows about the time
machine**, and a new hook cannot forget it.

```
axios ─ request interceptor ─ adapter wrapper ─────────────── real adapter ─ Kickbase
                                 │ machine off → pass through
                                 │ non-GET     → ApiError (login allowlisted)
                                 │ GET         → raw payload: cache / in flight / network
                                 │             → rewinder for the path, on a copy
      ─ response interceptor ◄───┘
```

- **The registry** — [`transforms/index.ts`](../src/dev/timeMachine/transforms/index.ts)
  lists one `Rewinder` per endpoint: an anchored path pattern and
  `rewind(raw, ctx, request)`. `ctx.instant` is the instant to rewind to,
  `ctx.read(path, params)` reads another **raw** payload through the same
  cache and auth (a request flagged `meta.raw`, at most six at a time), and
  `ctx.fixtures()` is the raw season fixture list. Rewinders may be async and
  must not mutate the raw payload.
- **The raw cache** keys by method, path and sorted query (URL and `params`
  merged), holds only GETs, and only while no match is really being played.
  The real `bonus/collect` GET is never cached.
- **A rewinder that throws fails the request** with an `ApiError` — it never
  falls back to the raw payload, which would show the future.
- **Parsing.** The adapter hands back text; axios parses JSON after it. The
  wrapper parses itself and returns an object, which `transformResponse`
  leaves alone.

A recorder for live matchdays would hook into `fetchRaw`, the single seam
between the wrapper and the network. None is built.

## Endpoint registry

[`endpoints.ts`](../src/api/endpoints.ts) is the single source of truth for
paths. Nothing else in the codebase contains a URL string.

```ts
endpoints.leagues.squad(leagueId)   // /v4/leagues/{id}/squad
endpoints.competitions.table(cid)   // /v4/competitions/{cid}/table
```

Grouped as `auth`, `user`, `leagues`, `competitions`. `"1"` is the
competition id for Bundesliga.

## Two type layers

This is the core convention of the whole app.

**[`types.ts`](../src/api/types.ts) mirrors the wire exactly.** Every field
name is what the server actually sends. Meanings were confirmed against live
responses and documented inline; the few still uncertain (`mppu`, `pes`, `vr`)
are marked as guesses.

```ts
export interface SquadPlayer {
  i: string      // player id
  n: string      // last name
  mv: number     // market value, in €
  mvt: number    // market-value trend: 0 flat, 1 up, 2 down
  mvgl?: number  // gain/loss since purchase, in €
  // …
}
```

**[`models.ts`](../src/api/models.ts) is what components consume.**

```ts
export interface SquadMember {
  id: string
  lastName: string
  marketValue: number
  marketValueTrend: MarketValueTrend  // 'up' | 'down' | 'flat'
  profitLoss: number
  // …
}
```

`models.ts` also holds the shared enum-ish conversions — `toPosition()` maps
the numeric position code to `'gk' | 'def' | 'mid' | 'fwd'`, `toTrend()` maps
the trend integer to a string union, and `POSITION_LABEL` supplies the German
abbreviations (TW / ABW / MF / ANG). Because `erasableSyntaxOnly` is on, these
are `as const` objects rather than TypeScript `enum`s.

Mapping happens inside each query hook's `queryFn`, so the cache stores
already-mapped data and no component ever re-derives it.

That is also the layer the [live development profile](infrastructure.md#development-profiles)
hooks into: `useMatchdaysQuery` passes the raw `MatchdaysResponse` through
`simulateMatchdays()` before mapping, so a matchday that has been played can be
made to report itself as running. One wrapper, at the one place that payload
enters the app, and it returns its input untouched outside `npm run dev:live`.
Time itself comes from `nowMs()` in [`clock.ts`](../src/lib/clock.ts) rather
than `Date.now()` for the same reason.

## Query hooks

One file per resource in [`api/hooks/`](../src/api/hooks/). Every hook takes a
possibly-undefined id and uses `enabled` to stay idle until it has one, which
is what makes them safe to call before context has resolved.

| Hook | Endpoint | staleTime |
| ---- | -------- | --------- |
| `useLeagues()` | `/leagues/selection` | 10 min |
| `useLeagueManager(id)` | `/leagues/{id}/me` | 2 min (default) |
| `useLeagueDetails(id)` | `/leagues/{id}/overview?includeManagersAndBattles=true` | 10 min |
| `useRanking(id)` | `/leagues/{id}/ranking` | 2 min (default) |
| `useBattleRanking(id, type)` | `/leagues/{id}/battles/{type}/users` | 5 min — one entry per battle |
| `useDuels(id, day)` | `/leagues/{id}/ranking?dayNumber=` | 5 min — 0 + poll while the matchday runs |
| `useMatchdayStandings(id, day)` | same entry, mapped as a manager ranking | as above |
| `useSquad(id)` | `/leagues/{id}/squad` | 2 min (default) |
| `useMarket(id)` | `/leagues/{id}/market` | 30 s |
| `useActivities(id)` | `/leagues/{id}/activitiesFeed?start=&max=&filter=` | 1 min — an **infinite query**, see below |
| `useAchievement(id, type)` | `/leagues/{id}/user/achievements/{type}` | 1 hour |
| `usePlayerOffers(id, pid)` | `/leagues/{id}/players/{pid}/transfers` | 5 min — the viewer's own bid on one player |
| `useScoutedPlayers(id)` | `/leagues/{id}/scoutedplayers` | 10 min — the viewer's scout list as player rows, newest mark first; `useScoutedSet` is the same entry as a `Set` of ids and `useIsScouted` asks about one player |
| `useCompetitionTable(cid)` | `/competitions/{cid}/table` | 10 min |
| `useCompetitionPlayers(cid)` | `/competitions/{cid}/players` | 1 hour — 0 + 10 s poll while a matchday runs |
| `useRecommendedLeagues()` | `/leagues/recommended` | 5 min |
| `useJoinableLeagues(f)` | `/leagues/list` | 2 min |
| `useCompetitions()` | `/competitions` | 1 hour |
| `useCurrentMatchday(cid)` | `/competitions/{cid}/matchdays` | 1 hour |
| `useUpcomingMatchday(cid)` | `/competitions/{cid}/matchdays` | 1 hour — same entry; the first matchday **not yet kicked off**, which is what every player row's opponent comes from |
| `useSeasonFixtures(cid)` | `/competitions/{cid}/matchdays` | 1 hour — same entry; every matchday's fixtures **and** when each one starts |
| `useMatchdayMatches(cid, day)` | `/competitions/{cid}/matchdays` | 1 hour — same entry |
| `useSeasonMatch(cid, mi)` | `/competitions/{cid}/matchdays` | 1 hour — same entry |
| `useMatchdaySquad(…)` | `/leagues/{id}/users/{uid}/teamcenter?dayNumber=` | 5 min |
| `useMatchdayLineups(…)` | same endpoint × one per manager — league-wide ownership | 5 min |
| `useLiveMatches(…)` | `/matches/{matchId}/details` × N | ∞ once over, 0 + 10 s poll while playing |
| `useMatchDetails(match)` | `/matches/{matchId}/details` | as above, plus 5 min before kick-off |
| `useMatchdayPoints(…)` | `/leagues/{id}/players/{pid}` × N | ∞ once settled, 0 + 10 s poll while playing |
| `useMatchLineup(…)` | `useMatchdayLineups` + `useMatchdayPoints` + `useRanking` | — composes the three |

Every live rate is the one constant in [`polling.ts`](../src/api/polling.ts) —
**10 s** — gated per running subject (a match, a player, the matchday ranking)
rather than per page. The season fixture list is the deliberate exception at
60 s: it is the whole season fetched for one boolean, `st`.

`useBattleRanking` is the one hook that **keeps the order it was given.**
`/battles/{type}/users` returns the managers already placed, unlike `/ranking`
whose `us` arrives in some internal order — so `pl` is read for the number
printed and the array order for the sequence, and there is no client-side sort
to disagree with either. It is also keyed **per battle**: no call answers for
all of them, so the [Battles view](pages/ranking.md#battles) fetches the chip
that is active and nothing else.

`useMatchdaySquad` is the API's only **historical** source: a manager's squad
and lineup as they stood on a given matchday, for any manager in the league.
It is what makes the duel page honest for past matchdays and what the squad
page's live view reads — see
[duel detail](pages/duel-detail.md#the-squad-it-shows-is-the-matchdays).
Note its key includes the matchday, unlike `managerSquad`, because the endpoint
answers differently per `dayNumber`.

`useMatchdayLineups` is the **league-wide** reading of the same endpoint: one
request per manager, zipped into a player → manager lookup, which is what the
[match lineup](pages/match-detail.md#it-is-the-matchdays-lineup-not-todays-squad)
needs for its ownership badges. Every entry is one `useMatchdaySquad` would fill,
so the two share the cache.

It is a fan-out because the two cheaper answers are both **wrong**, and both look
right. `oui` on the player detail is who owns the player *today*, so a past
matchday credits everyone transferred since to his new manager. `us` on this very
payload lists every manager with the players in their lineup — and **ignores
`dayNumber`**, reporting the current elevens whatever day is asked for. Only the
addressed manager's own `lp`/`nlp` honours the parameter.

`useLiveMatches` is where a **running match** comes from: the score, the
minute (`mt`), and an `events` feed of who did what. One request per match —
nine for a Bundesliga matchday — not one per player, and only for matches that
have kicked off; a finished one is fetched once and held for the session.

Its cache key is deliberately **not league-scoped**: a match belongs to the
competition, so two managers in different leagues watching the same fixture
share one entry and one poll.

`useMatchDetails` reads **that same entry** with a fuller mapping — club names,
formations, both real-world team sheets, the whole event feed. The raw response
is what sits in the cache and each hook maps it in `select`, which is why
opening a match from the [matchday list](pages/matchday.md) issues no request at
all. It adds one policy the list has no use for: an upcoming match *is* fetched,
held for five minutes, because the team sheets appear about an hour before
kick-off. See [Match detail](pages/match-detail.md#opening-a-match-costs-no-request).

`useDuels` and `useMatchdayStandings` are that same arrangement on the
standings. `/leagues/{id}/ranking?dayNumber=` carries the duel pairings *and*
the matchday's points — one `us` array read two ways — so the response is what
sits in the cache and each hook maps it in `select`, which is what makes the
[Matchcenter](pages/matchcenter.md#one-response-two-readings)'s two tabs one request.
Both selectors are memoised on the matchday rather than written inline: React
Query memoises `select` on the function's identity, so an arrow created during
render would re-map on every render and hand back fresh objects.

`useLiveMatches` takes **any sequence** of things carrying a match id, a
kick-off and a finished flag. A matchday's fixtures arrive keyed by team (so
every match is in there twice, and it dedupes); a fixture *list* arrives as
matches already. Both are the same question.

It also fixed a hole. A score used to be read from the *matchdays* payload,
which is the whole season and cached for an hour — so a live page could put an
hour-old number next to a pulsing "live" dot. That payload is still the source
of every match's **state**, and it now goes stale immediately and polls once a
minute from shortly before the current matchday's first kick-off until its last
final whistle, because `st` is what tells the app a matchday is over.

The "shortly before" is ten minutes and it is not padding. `staleTime` and
`refetchInterval` are re-evaluated only on a refetch or an observer re-render,
so a poll that waits for something to be running never starts: nothing re-reads
the clock, and the page that would have noticed is asleep too. Watching the
minutes before a kick-off is what makes every live view in the app
self-starting — see
[match detail](pages/match-detail.md#getting-from-upcoming-to-live-without-a-reload).

The event codes (`ke`) turned out to be **the same scale as `k`** on the
player-performance endpoint, so they go straight through `toEventTallies()` and
render as the glyphs the player page already draws. Verified against a finished
5:1: five `1`s and one `2` (four goals plus an own goal for one side, one goal
for the other — which is exactly that scoreline), four `4`s for the yellow
cards, ten `8`s for the substitutions. Match-level entries (`pi: "0"`) use a
separate band of the same scale — `10`–`13` and `26` — identified on
2026-09-05; the app still drops them, deliberately.

`/v4/live/eventtypes` is a *different*, 621-entry catalogue of Kickbase's
scoring events (*Deadly Pass*, *Big Chance Created*). Nothing reads it, but it
is no longer a dead end: it is the lookup table for `eti` on the player
centre's `events[]`, whose per-event `p` values sum exactly to a player's
matchday points. It is also, despite the path, **not live** — seven polls
across a running matchday returned byte-identical payloads.

`useMatchdayPoints` is the one **fan-out** in the app: there is no bulk source
of per-player matchday points, so it issues one request per player — but only
for players whose match has actually kicked off (plus any the caller flags with
`needsPosition`, since the same response carries `pos` and is the only source
of a position for a player nobody owns any more), and it polls only the ones
still on the pitch. It returns `positionByPlayerId` and `ownerIdByPlayerId`
alongside the points for that reason — both are by-products of a response
already on the wire.

It backs three views: the [duel detail](pages/duel-detail.md) page, the squad
page's [live view](pages/squad.md#live-tab), and the
[match lineup](pages/match-detail.md#what-the-lineup-costs) — the biggest caller
at ~36 players, and the only one that sets `needsOwner` to fetch *before*
kick-off, because the ownership badges are that view's whole point. It shares
the `qk.playerDetail` cache entry with `useStartProbabilities`, so a page
showing both pays for each player once, and the key carries no matchday, so
stepping through a season re-reads nothing.

`useMatchLineup` is the composition on top: `useMatchdayLineups` for who owned
whom on the matchday, `useMatchdayPoints` for points and positions (and `oui` as
a last-resort owner), `useRanking` for turning a manager id into a name and an
avatar, and the match's own event feed for who came on and who went off.

`useActivities` is the app's one **`useInfiniteQuery`**. The feed has no total
and no cursor — just `start` and `max` — so the page parameter is the offset,
the next offset is the count of entries fetched so far, and a page shorter than
the page size (25, the API's default) ends the sequence. The cache entry is the
list of raw pages under one key, `qk.activities(leagueId)`, and `select`
flattens and maps them — module-level, as the rule below requires — so
returning to the events page shows every page already loaded rather than the
first one again. See [Events](pages/events.md#it-loads-as-you-scroll).

Mutations:

| Hook | Endpoint | Invalidates |
| ---- | -------- | ----------- |
| `useJoinLeague()` | `POST /leagues/{id}/join` | `qk.leagues.all`, `qk.joinable.all` |
| `useSaveLineup(id)` | `POST /leagues/{id}/lineup` or `…/lineup/clear` | `qk.squad(id)` |
| `usePlaceOffer(id)` | `POST /leagues/{id}/market/{pid}/offers` | `qk.market(id)` |
| `useWithdrawOffer(id)` | `DELETE /leagues/{id}/market/{pid}/offers/{oid}` | `qk.market(id)` |
| `useScoutPlayer(id)` | `POST`/`DELETE /leagues/{id}/scoutedplayers/{pid}` | `qk.scoutedPlayers(id)` — a removal is **written optimistically first**; an add rides on the pending mutation, see below |
| `useClearScoutList(id)` | `DELETE /leagues/{id}/scoutedplayers` | `qk.scoutedPlayers(id)` — emptied optimistically, behind a [two-second hold](pages/market.md#emptying-the-whole-list) |

See [Join a league](pages/join-league.md),
[Squad](pages/squad.md#persistence) and [Market](pages/market.md).

`useWithdrawOffer` and `useScoutPlayer` are the app's only **`DELETE`s**, so
they call the axios instance directly rather than growing a `del()` helper
beside `get()` and `post()` for two callers.

`useScoutPlayer` is also the only mutation that **writes the cache before the
request** and rolls it back on failure. It is the one write that costs nothing,
changes nothing anybody else sees and is undone by repeating it — and its
entire feedback is a glyph changing state, which a round trip would make feel
broken. Everything else that writes moves money, so it waits for the server and
invalidates. See [the toggle](pages/player-detail.md#the-scout-toggle).

**Only the removal is written into the cache**, because only the removal
invents nothing — with one exception, the **undo** on the scout list, which
passes the row it just removed back as `entry` and so restores a thing the
server itself answered with rather than a guess at one. An entry on the scout list carries a club, a position, a
market value, an owner and whether he is listed — none of which a player id is
enough to produce, and three of which would be a *claim* if filled with a
plausible zero. So an add is not written into the list at all: the mutation is
tagged with a `['scout', leagueId]` key and `useScoutedSet` / `useIsScouted`
union the **pending** writes over the list via `useMutationState`. Every mark
in the app flips instantly; the row that needs the missing fields waits for the
refetch that brings them. It is the app's only use of `useMutationState`, and
the reason is that the toggle and the marks it governs never share a tree —
the toggle is on a player's page, the marks are on the market, in the Kader and
in the player list.

The market is the shortest because prices and expiry countdowns are the most
time-sensitive data in the app. The competition player list is the longest
because it is a large payload that barely changes within a matchday.

### Neither a query nor a mutation: the daily bonus

[`useDailyBonus`](../src/api/hooks/useDailyBonus.ts) is the one caller that is
neither. `GET /v4/bonus/collect` is **a write dressed as a `GET`** — asking for
it *is* collecting the daily login bonus, and nothing reads the pending state —
so it can be neither cached (a refetch would be a second collect) nor triggered
by a user action (there is no button; the money is simply owed). It is a timed
effect instead: one call when the app boots with a session, one more at each
midnight the tab survives, guarded by a module-level day key so a remount asks
once. It runs from [`RequireAuth`](../src/auth/RequireAuth.tsx), because the
credit is per account, not per league. It invalidates `qk.leagues.selection()`
plus each credited league's `qk.leagueMe` and `qk.activities`, and swallows its
own failures. See [User](api/user.md#get-v4bonuscollect).

## Query keys

[`queryKeys.ts`](../src/api/queryKeys.ts) builds hierarchical keys so
invalidation can be coarse or precise:

```ts
qk.squad(leagueId)        // ['league', '4127831', 'squad']
qk.league(leagueId)       // ['league', '4127831']  → the whole league
```

Every league-scoped key starts with `['league', leagueId]`. That prefix is
what lets `LeagueProvider` drop one league's entire cache when the user
switches away from it:

```ts
queryClient.removeQueries({ queryKey: ['league', leagueId] })
```

So a stale squad can never flash under a different league's name.

### A shared key means the cache holds the *raw* payload

Several endpoints are read more than one way — the season fixtures four ways,
a match two, the league table two, a player's detail five. When two hooks key
on the same thing they get **one cache entry** between them, and an entry can
only hold one shape. So the rule is absolute:

> **`queryFn` returns the wire DTO. Every mapping happens in `select`.**

Mapping inside `queryFn` works perfectly until a second hook shares the key,
and then it fails on whichever query happens to resolve *first*. Both outcomes
were live in `useCompetition.ts` until 2026-09-05, when the
[club page](pages/team.md) became the first screen to want the table and the
club-name directory at once:

| Resolves first | What the other hook reads | Symptom |
| -------------- | ------------------------- | ------- |
| the directory | the raw `{ it: [...] }`, handed out as a `TableRow[]` | `table.find is not a function` |
| the table | `data.it` off an array → `undefined` | **no error**; every club silently loses its name |

The second is the dangerous one. Both hooks were correct in isolation, and the
bug did not exist until a page called both — so the rule has to hold for hooks
that do not yet have a second reader.

`select` is memoised on the function's **identity**, so a selector must be a
module-level constant, not an arrow created during render — otherwise it
re-maps on every render and hands out a fresh array or `Map` each time, quietly
breaking every `useMemo` downstream. Where a selector has to close over a
parameter (a matchday number, a team id), memoise it with `useCallback` on that
parameter — see [`useMatchday.ts`](../src/api/hooks/useMatchday.ts).

## Cache and retry policy

[`queryClient.ts`](../src/api/queryClient.ts):

- `staleTime` 2 min, `gcTime` 30 min by default.
- `refetchOnWindowFocus` and `refetchOnReconnect` both **on** — on a phone the
  app is backgrounded constantly, and refetching on return is what makes it
  feel live.
- Retries are selective: an **auth failure never retries** (the auth layer owns that
  recovery), and neither does any other 4xx, since it will not fix itself.
  Transient failures retry twice with exponential backoff capped at 8 s.
- Mutations do not retry.

The client is created inside `useState` in [`App.tsx`](../src/App.tsx) rather
than at module scope, so Fast Refresh cannot hand a stale client to a fresh
tree.

## Error normalisation

[`errors.ts`](../src/api/errors.ts) converts anything thrown into an
`ApiError` carrying `status`, `code`, `apiCode`, `apiError`, `isNetwork`,
`isUnauthenticated` and `isPermanent`, plus a message that is safe to render.

**Kickbase's HTTP status is not a reliable signal**, which is why this layer
exists in the shape it does. Observed behaviour:

| Status | Means |
| ------ | ----- |
| `403` | Missing, malformed or expired token — **the "re-authenticate" status** |
| `401` | Wrong email or password, on `/v4/user/login` only |
| `500` | Includes *validation* errors such as `PasswordTooWeak` and `InvalidEMailAddress`, and **every rejected bid** (`UnderpayNotAllowed`, `NinetyPercentRuleExceeded`, `ThirtyThreePercentRuleExceeded` — see [Market](pages/market.md#what-kickbase-refuses)) |
| `400` | Other semantic errors, e.g. `EMailAddressAlreadyTaken` |

The body is `{ err: <number>, errMsg: <string>, svcs: [] }`. Note `err` is a
**number** (`2020`), not a message — rendering it directly would put "2020" in
front of the user. `errMsg` is the trustworthy field, and known names are
mapped to German copy in `MESSAGE_BY_API_ERROR`.

`isPermanent` therefore checks `apiError` *before* falling back to
`status < 500`, so a validation error served as 500 is correctly treated as
final and not retried.

This is also why [`ErrorState`](../src/components/ui/States.tsx) can show a
wifi-off icon for a network failure and a warning triangle otherwise, without
any component importing axios.

## Images

Kickbase is inconsistent: the login user's `profile` is an absolute URL, while
almost everything else (`pim`, `uim`, `tim`, `cpim`) is a CDN-relative path
like `content/file/abc.png`. [`cdn.ts`](../src/api/cdn.ts) handles both and
returns `undefined` for empty values, so `Avatar` can fall back to initials.

## Adding an endpoint

1. Add the path to [`endpoints.ts`](../src/api/endpoints.ts).
2. Add the raw DTO to [`types.ts`](../src/api/types.ts), keeping the wire key
   names and documenting what each means.
3. Add a readable model to [`models.ts`](../src/api/models.ts).
4. Add a key to [`queryKeys.ts`](../src/api/queryKeys.ts) — league-scoped keys
   must start with `qk.league(leagueId)`.
5. Write a hook in [`api/hooks/`](../src/api/hooks/) that fetches and maps.

Components should never see `mvt` or `spl`.

## Endpoints probed but unused

- `/v4/user/settings` and `/v4/user/me` — both 200, redundant with the login
  response for now. `/v4/bonus/collect`, their neighbour, **is** called — see
  the daily bonus above.
- `/v4/leagues/{id}/settings` — the league's own configuration, and
  **admin-only**: a member who is not an admin gets 500 `NotFound`, so nothing
  in the app may depend on it. The one league rule the market page needs
  (`upe`, whether bids may fall below the market value) is on `/overview`
  instead, which every member can read. `/v4/leagues/{id}/me/budget` is 200 for
  everyone and answers `{ b, bs, pbas }`, where `pbas` equalled `b` in both
  leagues probed and is **not** the 33 % ceiling — that has to be computed.
- `/v4/competitions/{cid}/players/{pid}` — the **league-free** twin of
  `/v4/leagues/{id}/players/{pid}`, carrying the same `prob`/`plpim`/`stxt`
  fields. Unused by the app, but it is how the lineup probability was probed
  from an account belonging to no league. `/v4/competitions/{cid}/teams/{tid}/teamprofile`
  pairs with it to enumerate a club's roster. See
  [Squad](pages/squad.md#lineup-probability-prob).
- `/v4/chat/refreshtoken` — 200. Refreshes the Firebase chat token
  (`chttkn`, ~1 h). Nothing needs chat yet.
- `/v4/user/refresh`, `/v4/user/refreshtoken`, `/v4/user/token` — all **404**.
  This is why [Authentication](authentication.md) works the way it does.
- `/v4/leagues/{id}/duels`, `/duels/{day}`, `/ranking/{day}`,
  `/matchdays/{day}`, `/battles`, `/h2h`, `/ranking/duels` — all **404**.
  There is no duel endpoint; `?dayNumber=` on the standings is the only source
  of per-matchday pairings. See [Matchcenter](pages/matchcenter.md#data).
- `/v4/leagues/{id}/live`, `/livepitch`, `/ranking/live`, `/v4/live/leagues/{id}`
  — all **404**. Live matchday points come from `mdp` on the standings, which
  updates during a matchday; nothing richer is exposed.
- **No opponent eleven.** `/v4/leagues/{id}/teamcenter/myeleven` is 200 and
  carries per-player match state plus a `mu` block naming both duel managers,
  but only ever for the signed-in user — `userId`, `uid`, `u` and `dayNumber`
  are ignored, and `opponenteleven`, `theireleven`, `oppeleven`,
  `teamcenter/{uid}`, `managers/{uid}/eleven` and a dozen more answer 404.
  Another manager's lineup comes from `/managers/{uid}/squad` instead.
- **No bulk player detail.** `/v4/leagues/{id}/players`,
  `/leagues/{id}/players?ids=` and `/competitions/{id}/players?ids=` are 404 or
  ignore the filter, so per-player matchday points are one request each. See
  [Duel detail](pages/duel-detail.md#where-the-points-come-from).
- `/v4/matches/{matchId}` — 200, and the only source of goal-by-goal highlights
  (`hl`) and the match clock (`mt`, `mph`). Nothing uses it yet.
- `/v4/leagues/{id}/managers/{uid}/dashboard` and `/performance` — both 200.
  `performance` carries a manager's points for every matchday of every season
  they have played; `dashboard` has duel counts (`hhw`, `hhl`) and a points
  history. Neither is fetched — the standings already answer what the duel
  pages ask.

## Query parameters that answer 200 for nonsense

Two endpoints take filters that fail **silently** rather than erroring, which
is easy to mistake for a working filter:

- `/v4/leagues/list` ignores wire-style spellings (`cpi`, `gpm`, `gameMode`)
  and returns the unfiltered list. The working names are `query`,
  `competitionId`, `gamePlayMode`.
- `/v4/leagues/{id}/ranking?dayNumber=` accepts `0`, `35` and `99` with a 200,
  echoing the value back as `day` and stripping every per-matchday field from
  the managers. Callers must validate the day against the real schedule — see
  [Matchcenter](pages/matchcenter.md#the-matchday-lives-in-the-url).
