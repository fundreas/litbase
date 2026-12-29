# litbase documentation

A mobile-first single-page app on top of the Kickbase v4 API. These pages
explain how it is put together and what each screen does.

Start with [Infrastructure](infrastructure.md) for the shape of the codebase,
or jump straight to a screen in the [Pages](#pages) table.

## Foundations

| Page | What it covers |
| ---- | -------------- |
| [Infrastructure](infrastructure.md) | Stack, project layout, styling and design tokens, build output, tooling and scripts |
| [API layer](api-layer.md) | The axios instance, endpoint registry, wire DTOs → domain models, query keys and caching policy |
| [Kickbase API reference](api/README.md) | Every endpoint the app calls, by resource: parameters, response fields, and what is still guesswork |
| [pointcast](pointcast.md) | The second API: expected points and the player rankings, served as static JSON |
| [ligainsider](ligainsider.md) | ligainsider.de's news in the app: the proxy, the markup that is parsed, the link table and the fallback |
| [Routing and layout](routing-and-layout.md) | Route table, auth and league guards, the app shell, header and drawer |
| [Authentication](authentication.md) | Login, token persistence, silent renewal, why there is no refresh token, and the two kinds of session |
| [Building and deploying](deployment.md) | `npm run build`, the Docker image, and how nginx serves the SPA |

## Pages

| Route | Page | Status |
| ----- | ---- | ------ |
| `/login` | [Login](pages/login.md) | Implemented |
| `/register` | [Register](pages/register.md) | Implemented |
| `/token-login` | [Sign-in with a Kickbase token — instructions](pages/token-login.md#token-login--the-instructions) | Implemented — the phone steps are untried |
| `/token-login/open` | [Sign-in with a Kickbase token — landing](pages/token-login.md#token-loginopen--where-the-bookmarklet-lands) | Implemented |
| `/leagues` | [League gate](pages/league-gate.md) | Implemented |
| `/join` | [Join a league](pages/join-league.md) | Implemented |
|  `/leagues/:leagueId/events` | [Events](pages/events.md) | Implemented |
| `/leagues/:leagueId/league` | [Liga](pages/league.md) | Implemented |
| `/leagues/:leagueId/squad` | [Squad](pages/squad.md) | Implemented |
| `/leagues/:leagueId/squad/lineup` | [Squad — lineup tab](pages/squad.md#lineup-tab) | Implemented |
| `/leagues/:leagueId/squad/live` | [Squad — live tab](pages/squad.md#live-tab) | Implemented — only while a matchday runs |
| `/leagues/:leagueId/squad/whatif`, `…/lineup` | [Was wäre wenn — the sale scenario](pages/whatif.md#the-sale-scenario) | Implemented |
| `/leagues/:leagueId/ranking` | [Ranking](pages/ranking.md) | Implemented |
| `/leagues/:leagueId/ranking/battles` | [Ranking — Battles](pages/ranking.md#battles) | Implemented |
| `/leagues/:leagueId/matchcenter` | [Matchcenter](pages/matchcenter.md) | Implemented — Duelle in a duel league, Rangliste elsewhere |
| `/leagues/:leagueId/matchcenter/ranking` | [Matchcenter — Rangliste](pages/matchcenter.md#rangliste) | Implemented |
| `/leagues/:leagueId/matchcenter/managers/:managerId` | [Manager matchday](pages/manager-matchday.md) | Implemented |
| `/leagues/:leagueId/matchcenter/managers/:managerId/live` | [Manager matchday — Live](pages/manager-matchday.md#live) | Implemented — in the tab bar from kick-off |
| `/leagues/:leagueId/duels`, `…/duels/ranking` | [Matchcenter — old URLs](pages/matchcenter.md#old-urls) | Redirect to `matchcenter`, query kept |
| `/leagues/:leagueId/duels/:duelId` | [Duel detail](pages/duel-detail.md) | Implemented — duel leagues only |
| `/leagues/:leagueId/duels/:duelId/ranking` | [Duel detail — Rangliste](pages/duel-detail.md#the-ranking-tab) | Implemented — duel leagues only |
| `/leagues/:leagueId/duels/:duelId/h2h` | [Duel detail — Vergleich](pages/duel-detail.md#vergleich) | Implemented — duel leagues only |
| `/leagues/:leagueId/duels/:duelId/live` | [Duel detail — Live](pages/duel-detail.md#live) | Implemented — duel leagues only |
| `/leagues/:leagueId/matchday` | [Matchday](pages/matchday.md) | Implemented |
| `/leagues/:leagueId/matchday/ranking` | [Matchday — Rangliste](pages/matchday.md#rangliste) | Implemented |
| `/leagues/:leagueId/matchday/:matchId` | [Match detail](pages/match-detail.md) | Implemented |
| `/leagues/:leagueId/matchday/:matchId/live` | [Match detail — Live](pages/match-detail.md#live--the-kickbase-log) | Implemented |
| `/leagues/:leagueId/dritte-halbzeit` | [Dritte Halbzeit](pages/dritte-halbzeit.md) | Implemented — closed matchdays only; swipe between matchdays |
| `/leagues/:leagueId/dritte-halbzeit` — banner on top | [Saison-Wrapped](pages/saison-wrapped.md) | Implemented — matchdays 1–14, 21 Dec 2026 until matchday 15 kicks off, Bundesliga only; no route of its own |
| `/leagues/:leagueId/vorgluehen` | [Vorglühen](pages/vorgluehen.md) | Implemented — the current matchday only |
| `/leagues/:leagueId/market` | [Market](pages/market.md) | Implemented |
| `/leagues/:leagueId/market/managers` | [Market — Manager](pages/market.md#what-the-league-is-selling--manager) | Implemented — only while the league is selling |
| `/leagues/:leagueId/market/scouted` | [Market — Scouting](pages/market.md#the-scout-list--scouting) | Implemented — only with somebody on your scout list |
| `/leagues/:leagueId/market/offers` | [Market — Gebote](pages/market.md#the-selling-side-when-there-is-one--gebote) | Implemented — only with a listing of your own |
| `/leagues/:leagueId/whatif/:playerId`, `…/squad`, `…/lineup` | [Was wäre wenn — a purchase](pages/whatif.md) | Implemented |
| `/leagues/:leagueId/managers/:managerId` | [Manager](pages/manager-detail.md) | Implemented |
| `/leagues/:leagueId/managers/:managerId/squad` | [Manager — Kader](pages/manager-detail.md#kader) | Implemented |
| `/leagues/:leagueId/managers/:managerId/performance` | [Manager — Duelle / Leistung](pages/manager-detail.md#duelle--leistung) | Implemented |
| `/leagues/:leagueId/managers/:managerId/statistics` | [Manager — Statistik](pages/manager-detail.md#statistik) | Implemented |
| `/leagues/:leagueId/managers/:managerId/events` | [Manager — Verlauf](pages/manager-detail.md#verlauf) | Implemented |
| `/leagues/:leagueId/managers/:managerId/details` | Redirects to the manager — the Details tab became the [figures drawer](pages/manager-detail.md#kennzahlen) | Redirect |
| `/leagues/:leagueId/preferences` | [Einstellungen](pages/preferences.md) | Implemented |
| `/leagues/:leagueId/players` | [Spieler suchen](pages/players.md) | Implemented |
| `/leagues/:leagueId/players/:playerId` | [Player detail](pages/player-detail.md) | Implemented |
| `/leagues/:leagueId/compare/:playerId` | [Vergleich — the picker](pages/player-compare.md#the-picker) | Implemented |
| `/leagues/:leagueId/compare/:playerId/:otherId` | [Vergleich](pages/player-compare.md) | Implemented |
| `/leagues/:leagueId/teams` | [Saison — Tabelle](pages/season.md) | Implemented |
| `/leagues/:leagueId/teams/ranking` | [Saison — Rangliste](pages/season.md#rangliste) | Implemented |
| `/leagues/:leagueId/table` | → redirects to [Saison](pages/season.md) | Implemented |
| `/leagues/:leagueId/teams/:teamId` | [Club](pages/team.md) | Implemented |
| `/leagues/:leagueId/teams/:teamId/squad` | [Club — Kader](pages/team.md#kader) | Implemented |
| `/leagues/:leagueId/teams/:teamId/matches` | [Club — Spiele](pages/team.md#spiele) | Implemented |
| `/leagues/:leagueId/teams/:teamId/live` | [Club — Live](pages/team.md#live) | Implemented — only while that club plays |
| `*` | [Not found](pages/not-found.md) | Implemented |

A **stub** page already calls its real query hook and reports how many rows
came back — the API binding is proven, only the UI is missing. Stubs are
**not listed in the nav drawer**; their routes work, so they are reachable by
URL until the screen exists. See
[Navigation](routing-and-layout.md#navigation).

Neither are the three **detail** pages, and for a different reason: a player, a
club and a manager have no single subject a drawer entry could name. They are
reached by tapping the thing that names them — a squad row for a player, a
**crest** for a club (on the player header, on either side of a match's
scoreline, or a row on [Saison](pages/season.md)), and a **name or a face** for
a [manager](pages/manager-detail.md#getting-there): a standings row, a duel's
scoreline, a player's owner, a *joined* row in the feed. All three light an
entry anyway, because the drawer's match is a prefix one and each has a list
above it: *Teams* is the club page's parent route, the player page borrows
*Mannschaft*, and the manager page names *Rangliste* in `alsoMatches` — the
table every manager on it came out of.

The [manager matchday](pages/manager-matchday.md) is a fourth, and the one
detail page that lives **under** its list: tapping a manager in the
[Matchcenter](pages/matchcenter.md)'s ranking opens
`/matchcenter/managers/:managerId`, so the prefix match keeps *Matchcenter* lit
with no help. The [duel detail](pages/duel-detail.md) stayed at `/duels/…` when
its list moved, and *Matchcenter* names `duels` in `alsoMatches` to stay lit
there.

[Liga](pages/league.md) is unlisted for the same reason, and it is the one page
that lights **nothing** in the drawer — its way in is the league card above the
entries, which lights itself instead.

[Einstellungen](pages/preferences.md) is unlisted too, and lights nothing
either — but for the opposite reason to Liga's: it is not a page *of the
league* at all. Its way in is the avatar in the header, which is where
everything about the reader rather than about the league lives.

[Was wäre wenn](pages/whatif.md) is unlisted on the same grounds and lights
*Transfermarkt* the same way. It is reached from the **Durchrechnen** button in
a bid dialog, is about one purchase rather than a page's worth of them, and
every way out of it is a back press.

[Vergleich](pages/player-compare.md) is unlisted for the same reason and lights
*Mannschaft*, as the player page it is always opened from does. There is no
such thing as *the* comparison — it is always about a player you are already
looking at — so its two doors are both on one: the **Vergleichen** chip in a
[player's header](pages/player-detail.md#header) and the button of the same
name in a [bid dialog](pages/market.md#the-bid-dialog).

[Vorglühen](pages/vorgluehen.md) is unlisted on the same grounds and lights
*Dritte Halbzeit*, because that is where its card is: the two are the same
weekend from opposite sides, and a second drawer entry would make two features
out of one gesture.

The [Saison-Wrapped](pages/saison-wrapped.md) has no route and no entry at
all: it is the banner on top of *Dritte Halbzeit*, and its running state is
not in the URL. The activity feed's release row reaches it with one-shot
navigation state instead.

Its sale-only twin at `/squad/whatif` is unlisted for the same reason and
lights *Mannschaft* instead — not by a special case but because it lives
**under** `/squad`, which is what it is about and where the flask that opens it
sits.

## Conventions used throughout

- **UI copy is German.** Kickbase is a German product and the API returns
  German names, so the interface matches. Formatting helpers in
  [`src/lib/format.ts`](../src/lib/format.ts) are all `de-DE`.
- **Components never see wire keys.** The API sends abbreviated fields
  (`mv`, `mvt`, `spl`, `mvgl`). Query hooks map these into spelled-out models
  before anything renders. See [API layer](api-layer.md).
- **The URL is the source of truth for the active league.** Context is derived
  from it, never the other way round.
- **Football time comes from `nowMs()`**, not `Date.now()` — the one seam that
  lets [`npm run dev:live`](infrastructure.md#development-profiles) put the app
  inside a matchday. Auth time is deliberately exempt.
- **No global state library.** Server state lives in TanStack Query; the two
  pieces of client state that outlive a route (session, active league) are
  plain React contexts.

## Quick reference

```bash
nvm use          # Node 22, pinned in .nvmrc
npm install
npm run dev      # http://localhost:3011
npm run dev:host # reachable from a phone on the same Wi-Fi
npm run check    # typecheck + lint + format check
npm run build    # production build to dist/

docker build -t litbase:latest .              # image: nginx + the bundle
docker run --rm -p 8080:8080 litbase:latest   # http://localhost:8080
```

Adding a page or an endpoint is a short checklist — see
[Routing and layout](routing-and-layout.md#adding-a-page) and
[API layer](api-layer.md#adding-an-endpoint).
