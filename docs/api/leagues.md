# Leagues

[← API index](README.md)

Which leagues you are in, what one league is, where everyone stands in it, and
how to join another. Squads, lineups, the market and players are all
league-scoped too and have their own pages:
[Squad and lineup](squad-and-lineup.md) · [Market](market.md) ·
[Players](players.md).

| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| `GET` | [`/v4/leagues/selection`](#get-v4leaguesselection) | Bearer | Leagues you belong to |
| `GET` | [`/v4/leagues/{leagueId}/me`](#get-v4leaguesleagueidme) | Bearer | You, inside one league |
| `GET` | [`/v4/leagues/{leagueId}/overview`](#get-v4leaguesleagueidoverview) | Bearer | League metadata, rules and members |
| `GET` | [`/v4/leagues/{leagueId}/battles/{type}/users`](#get-v4leaguesleagueidbattlestypeusers) | Bearer | The standings of **one battle** — every manager, placed, with the figure |
| `GET` | [`/v4/leagues/{leagueId}/ranking`](#get-v4leaguesleagueidranking) | Bearer | Standings, optionally for one matchday |
| `GET` | [`/v4/leagues/{leagueId}/managers/{managerId}/performance`](#get-v4leaguesleagueidmanagersmanageridperformance) | Bearer | A manager's every season — the only route past the current one |
| `GET` | [`/v4/leagues/{leagueId}/managers/{managerId}/dashboard`](#get-v4leaguesleagueidmanagersmanageriddashboard) | Bearer | One manager's current season at a glance |
| `GET` | [`/v4/leagues/recommended`](#get-v4leaguesrecommended) | Bearer | Leagues Kickbase suggests |
| `GET` | [`/v4/leagues/list`](#get-v4leagueslist) | Bearer | Browsable / searchable joinable leagues |
| `POST` | [`/v4/leagues/{leagueId}/join`](#post-v4leaguesleagueidjoin) | Bearer | Join one |
| `GET` | [`/v4/leagues/{leagueId}/activitiesFeed`](#get-v4leaguesleagueidactivitiesfeed) | Bearer | The league's event log — *Aktivitäten* |
| `GET` | [`/v4/leagues/{leagueId}/activitiesFeed/{activityId}`](#get-v4leaguesleagueidactivitiesfeedactivityid) | Bearer | One entry, in full |

---

## `GET /v4/leagues/selection`

Every league the signed-in user belongs to, with the two figures a league
switcher wants: budget and placement.

**Auth** Bearer. No parameters.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `it` | array | The leagues — see below |
| `anol` | number | **?** "Amount of open leagues" — how many joinable leagues exist. The [League gate](../pages/league-gate.md) uses it to decide whether to offer joining |
| `anopl` | number | **✗** A second count alongside `anol` |

#### `it[]`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | League id |
| `n` | string | League name |
| `cpi` | string | Competition id — `"1"` is Bundesliga |
| `b` | number | **Budget, in €. Can be negative** — Kickbase lends against team value |
| `tv` | number | **Team value at that matchday's kick-off**, in € — not today's. See below |
| `pl` | number | Your placement in the league |
| `un` | number | Unread notifications |
| `bs` | number | **?** Total member count |
| `lpc` | number | **?** Lineup player count — how many of the eleven slots are filled |
| `cpim` | string | Competition icon, CDN-relative |
| `lim` | string | League avatar, CDN-relative |
| `f` | string | **?** The league avatar again, under a second key |
| `gpm` | number | Game mode — see [Codes](codes.md#game-modes-gpm) |
| `adm` | boolean | Whether you administer this league |
| `vr` | number | **✗** Verification tier |
| `idf` | boolean | **✗** |
| `rnkm` | number | **✗** "Ranking mode"? Observed `1` |

### Used by

[`useLeagues`](../../src/api/hooks/useLeagues.ts) → [League gate](../pages/league-gate.md).
Cached ten minutes — membership does not change while you look at it.

---

## `GET /v4/leagues/{leagueId}/me`

The signed-in manager inside one league. This is where the **budget in the
header** comes from.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `b` | number | Budget, in €. Negative when you have borrowed |
| `bs` | number | **?** Squad size |
| `lnm` | string | League name |
| `cpi` | string | Competition id |
| `un` | number | Unread notifications |
| `adm` | boolean | Whether you administer the league |
| `mppu` | number | **Max players one manager may hold.** `0` = no limit |
| `mpst` | number | **Max players from one real club.** `0` = no limit |
| `tpc` | array | Per-club counts in your squad — `{ tid, npt, tim }`: club id, number of players, crest. What a "you already have 3 from Bayern" warning would read |
| `lim` | string | League avatar, CDN-relative |
| `gpm` | number | Game mode — see [Codes](codes.md#game-modes-gpm) |
| `rnkm` | number | **✗** Observed `1` |

`mppu`, `mpst` and `gpm` are **also on `/overview`**, which is where the app
reads them; `/me` is fetched for the budget.

### Used by

[`useLeagueMe`](../../src/api/hooks/useLeague.ts) → the app header, and the
[Market](../pages/market.md) page's budget line.

---

## `GET /v4/leagues/{leagueId}/overview`

League metadata, the member list, and — crucially — the **league rules**.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Query parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `includeManagersAndBattles` | boolean | Declared **required** by the published spec, and it is not: the app omitted it for months and got a usable response. With `true` the response additionally carries `us` (the managers **with their names**) and `btls` (the league's side competitions). **Now always passed** — the extras are free, one request either way, and [Liga](../pages/league.md) is built out of them |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | League id |
| `lnm` | string | League name |
| `cpi` | string | Competition id |
| `cpn` | string | Competition name, already resolved — `"Bundesliga"` |
| `dt` | string | Created at, ISO 8601 — **or the last reset**: in a league reset on 2026-12-18 it read `2026-12-18T20:00:16Z`, the second of the feed's type-`23` entry, not the founding years earlier |
| `d` | string | League description, as the admin wrote it |
| `b` | number | **Starting** budget of the league, in € |
| `mid` | string[] | Member user ids |
| `m` | array | Members, thin — `{ ui, uim }`: user id and avatar path. **No names**; the app resolves those from `/ranking` |
| `mgc` | number | Manager count |
| `mgm` | number | Max managers the league takes |
| `mppu` | number | Max players one manager may hold. `0` = no limit |
| `mpst` | number | Max players from one real club. `0` = no limit |
| **`upe`** | boolean | **Underpaying allowed** — see below |
| `gpm` | number | Game mode — see [Codes](codes.md#game-modes-gpm) |
| `isr` | boolean | **?** The league has been reset — `true` in the one league that had been (with `rsn: 1`), `false` with `rsn: 0` in one that had not |
| `amd`, `isp`, `ism` | boolean | **✗** From the spec's example; not observed live |
| `adm` | boolean | Whether you administer the league |
| `us` | array | Managers **with names** — `{ i, n, uim }`. Only with `includeManagersAndBattles=true`, and the reason the app passes it: `m` above has ids and avatars but no names, so a member list drawn from it is a row of anonymous faces |
| `btls` | array | **The league's side competitions** — see below. Only with `includeManagersAndBattles=true` |
| `lim` | string | League image, CDN-relative |
| `clpc` | number | **?** Current lineup player count — observed `11`, as on `/ranking` |
| `rnkm` | number | **✗** Observed `1` |

### `btls` — the battles, and only who leads them

*Spieltagssieger*, *Transferkönig*, one per position: season-long superlatives
running inside the league alongside the table. Each entry names the **one
manager currently ahead** and nothing else — no standings, no runner-up, and
**not even the figure that decided it**. Confirmed live on 2026-09-09.

That is the *overview's* shape, not the API's limit: the full standings of
each battle live one endpoint over, on
[`/battles/{type}/users`](#get-v4leaguesleagueidbattlestypeusers), keyed by
the very `t` below — which is what the Kickbase app opens when a battle is
tapped. [Liga](../pages/league.md) was drawn as seven captioned faces on the
earlier reading that no second row existed; that reading was wrong, and the
faces stayed anyway — each row of them is now the link into
[the battle's ranking](../pages/ranking.md#battles), see
[the page's note](../pages/league.md#wettkämpfe-seven-faces-and-a-way-into-each-table).

| Field | Type | Description |
| ----- | ---- | ----------- |
| `t` | number | Battle type — the codes are the spec's: `1` Spieltagssieger, `2` Transferkönig, `4`–`7` keeper/defence/midfield/attack, `8` most points on one matchday. **`3` has never been observed**, so treat the set as open |
| `n` | string | The battle's name, **already worded** — German on the `Accept-Language` the app sends |
| `d` | string | What it rewards, one line, also worded by the API |
| `u` | object | The manager leading it — `{ i, n, uim, isvf, st }`. `isvf` and `st` are **✗** (observed `false` and `0`). Absent before anyone leads |

Because `n` and `d` arrive as prose, the app **prints them** rather than
mapping `t` to copy of its own; `BATTLE_LABEL` in
[`models.ts`](../../src/api/models.ts) is only the fallback for a code whose
wording is missing, and the icon per code is the one thing that is ours.

### `upe` — the one rule the market has to know

Whether a bid may fall **below the player's market value**, and this is the
only place it is exposed: `/v4/leagues/{leagueId}/settings` carries the
league's configuration but is **admin-only** (500 `NotFound` for everyone
else), and neither `/me` nor the market payload mentions it.

Probed on 2026-09-05 across two leagues that disagree on it, and the API
followed the flag exactly:

- **`false`** → anything below the market value is refused with
  `UnderpayNotAllowed`, down to a single euro short.
- **`true`** → the floor drops to `floor(mv × 0.9)`, below which it is
  `NinetyPercentRuleExceeded`.

The two leagues also differed in `gpm` (Classic vs. Anfänger), so whether `upe`
is a setting an admin can flip or a **consequence of the game mode** is not
settled — but it is the field that reports the truth either way. See
[`offerRules.ts`](../../src/lib/offerRules.ts) and
[Market](market.md#what-kickbase-refuses).

### Used by

[`useLeagueDetails`](../../src/api/hooks/useLeague.ts) → the whole of
[Liga](../pages/league.md) — rules, members and battles — and `upe` on
[Market](../pages/market.md) and [Was wäre wenn](../pages/whatif.md). One
ten-minute cache entry shared by all of them, which is why the Liga page
usually costs no request at all.

---

## `GET /v4/leagues/{leagueId}/battles/{type}/users`

The **standings of one battle**: every manager in the league, placed, with the
number that placed them. This is the view the Kickbase app opens when a
battle on the league overview is tapped, and the endpoint `btls` above is a
teaser for.

It is in the published spec, but easy to miss: the slug reads *battles type
users*, the description is boilerplate ("users participating in or associated
with a battle"), and the example response has **no value field at all** — so
nothing in the doc says *ranking*. Found on 2026-09-09 by listing the spec's
endpoint ids and grepping for `battle`, after a sweep of the obvious guesses
(`/battles`, `/battles/{type}`, `/battles/{type}/ranking`, `/overview/battles`,
`/ranking?battle=`) had all come back 404 or been silently ignored.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `type` | number | The battle — the same code as `t` on `btls`, see [Battle type](codes.md#battle-type-t-on-btls). **Not validated**: an unknown value (`0`, `3`, `9`, `100`, `-1`, even `abc`) still answers `200`, with the members in id order, no `n`/`d`, and no `v` per row. The only sign that a battle does not exist is the missing name |

### Query parameters

Neither is in the spec; both were tried because `/ranking` and the market
take them, and both work.

| Name | Type | Description |
| ---- | ---- | ----------- |
| `start` | number | Zero-based offset into the placed list. `start=4` on five managers returns only place 5 |
| `max` | number | Page size. `max=2` returns places 1–2; `start=2&max=2` places 3–4. `tc` stays the full count either way. `offset`/`limit` are **ignored** |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `n` | string | The battle's name, already worded — `"Transferkönig"`. Same string as on `btls`. **Absent** for an unknown `type` |
| `d` | string | What it rewards, one line — `"Die meisten Transfers der Saison"`. Absent for an unknown `type` |
| `us` | array | The managers, **already sorted by place** — see below |
| `tc` | number | Total count of managers in the battle, i.e. the league's member count; unaffected by `max` |

#### `us[]`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `u` | object | The manager — `{ i, n, uim, isvf, vft, st }`, the same shape as `btls[].u`. `uim` is absent when the manager has no avatar. `isvf`, `vft`, `st` **✗** (observed `false`, `0`, `0`) |
| `pl` | number | Place, `1`-based. Ties are **not** shared: four managers on `v: "0"` were placed 2, 3, 4, 5, and three on `"1"` were placed 3, 4, 5 — the tiebreak looks like user-id order, i.e. arbitrary |
| `v` | **string** | The figure that placed them, as text — `"12"` transfers, `"543"` points, `"1"` matchday win. Not a number: parse it. **Can be negative** (`"-10"` midfield points), and is **absent** for an unknown `type` |

Every manager appears, including those on zero — the list is the whole league
re-sorted, not the set of those who scored. The leader here is always the `u`
on the matching `btls` entry.

Observed on 2026-09-09, league `13145405`, five managers:

| `type` | `n` | Top `v` | Unit |
| ------ | --- | ------- | ---- |
| `1` | Spieltagsdominator | `"1"` | Matchday wins |
| `2` | Transferkönig | `"12"` | Transfers |
| `4` | Saubermann | `"90"` | Goalkeeper points |
| `5` | Abwehrbollwerk | `"543"` | Defender points |
| `6` | Fädenzieher | `"220"` | Midfielder points |
| `7` | Angriffslustig | `"27"` | Forward points |
| `8` | Punktejäger | `"650"` | Points on one matchday |

The names differ from the spec's table (*Spieltagssieger* → *Spieltagsdominator*,
*Torwart-Wertung* → *Saubermann*, …): Kickbase reworded the battles, which is
exactly why the app prints `n` rather than mapping `t`.

### Not there

`/battles`, `/battles/{type}`, `/battles/{type}/ranking`, `/battles/{type}/table`,
`/battles/{type}/users/{userId}`, `/overview/battles`, `/overview/{type}`,
`/ranking/battles/{type}` — all `404`. `/ranking?battle=`, `?battleType=`,
`?bt=` answer `200` with the ordinary ranking, the parameter ignored. So there
is no per-manager battle detail and no single call for all battles at once:
seven battles is seven requests, or the overview's leaders plus one request
for the battle actually opened.

### Used by

[`useBattleRanking`](../../src/api/hooks/useBattleRanking.ts) → the
[Rangliste's Battles view](../pages/ranking.md#battles) — a chip per battle,
the selected one's table under it. **One request per battle opened**, keyed by
type, held five minutes: there is no call that answers for all of them, so the
chips come from the overview's `btls` (already cached) and only the active one
is fetched.

`title` is left `undefined` when `n` is missing, which is the app's only way to
tell "this battle does not exist" from "this battle is empty" — the endpoint
answers `200` either way. `v` is parsed off the string, and anything
unparseable is treated as absent rather than as `0`.

This is the endpoint the chip-per-battle ranking abandoned on
[Liga](../pages/league.md#wettkämpfe-seven-faces-and-a-way-into-each-table) was
waiting for; every row of that card now links into it.

---

## `GET /v4/leagues/{leagueId}/ranking`

The standings of every manager. Also — via `?dayNumber=` — **the only known
source of duel pairings** for a matchday other than the current one.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Query parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `dayNumber` | number | Scope the response to one matchday. **camelCase**, like the `/leagues/list` filters. Omitted, the response describes the last *scored* matchday |

**Out-of-range values do not error.** `dayNumber=0`, `35` and `99` all answer
`200` with the managers stripped of their per-matchday fields, so the caller has
to clamp to `1…nd` itself.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `ti` | string | League name ("title") |
| `cpi` | string | Competition id |
| `us` | array | The managers — **not in placement order**, see below |
| `day` | number | The matchday this response describes — echoes `?dayNumber=` back, nonsense values included. Without the parameter it is the **last scored** matchday, which is *not* the competition's current one |
| `sn` | string | Season label, e.g. `"26/27"` |
| `nd` | number | Number of matchdays in the season |
| `lfmd` | number | **✗ Not the last finished matchday.** Probed 2026-12-03 with eleven matchdays played: it read `2`. Whatever it counts, it is not that. Anything that means "the newest matchday with a result" has to come from the competition's fixtures — see [Dritte Halbzeit](../pages/dritte-halbzeit.md#only-closed-matchdays--and-the-other-card-for-the-rest), which needs exactly that and uses `matchdayState(...)` instead. Without the parameter, `day` *does* read the last scored matchday correctly |
| `gpm` | number | Game mode — see [Codes](codes.md#game-modes-gpm) |
| `clpc` | number | **?** Current lineup player count — observed `11` |
| `shmdn` | number | **✗** |
| `ish`, `il`, `ia` | boolean | **✗** |

**`us` is not sorted.** The API returns the managers in some other order
entirely — a real response led with the manager sitting 6th — so the client
must sort by `spl`. See [`useRanking`](../../src/api/hooks/useRanking.ts).

With matchday 1 played and matchday 2 not yet kicked off, `day` reads `1` while
`/competitions/{id}/matchdays` reports `2`. **Anything that means "the matchday
being played now" has to come from the competition, not from here.**

#### `us[]` — one manager

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | User id |
| `n` | string | Display name |
| `uim` | string | Avatar, CDN-relative |
| `sp` | number | Season points |
| `spl` | number | Season placement |
| `mdp` | number | Points for **this response's matchday** — live while it is being played, `0` before kick-off |
| `mdpl` | number | Placement on that matchday. `0` before it has been played |
| `tv` | number | **Team value at that matchday's kick-off**, in € — not today's. See below |
| `lp` | (number\|null)[] | **The fielded eleven as player ids by lineup slot**, `null` for an empty slot — the spec's example was right. Verified 2026-09-08: for three of four managers every fielded player's `lo` on `/managers/{id}/squad` indexed his own `pi` here (the fourth had presumably re-arranged in between). Eleven entries on matchday 2 of 34. This row said "points per matchday" for months, and the manager page drew eleven matchdays from it. Points per matchday: [`/performance`](#get-v4leaguesleagueidmanagersmanageridperformance) |
| `ppc` | number | Placement change vs. the previous matchday. **Read `0` for every manager on every matchday probed** (2026-12-03), so it cannot be trusted. Compute the change from `spl` of `N` and of `N-1` instead, which is what [Dritte Halbzeit](../pages/dritte-halbzeit.md) does |
| `adm` | boolean | Is a league admin |
| `pa` | boolean | **✗** `true` for every member observed |
| `iapl`, `hll` | boolean | **✗** |
| `swc` | number | **Season wins — how often the manager has won this league.** Pointed out by Andreas from the app (2026-09-08). **Omitted at zero**: absent from the spec's example and from every manager of two first-season leagues, so it has not been observed live; read it as `swc ?? 0`. The source of the gold stars on manager avatars — [Ranking](../pages/ranking.md#title-stars), [Matchcenter](../pages/matchcenter.md#title-stars) |
| `lipc` | number | **✗** |
| `shp` | number | **✗** |

#### `?dayNumber=N` is a full historical snapshot — `tv` included

Probed 2026-12-03 in a five-manager league, matchday 11:

- `sp` is cumulative **through** `N` and `spl` the season place after it;
  `mdp`/`mdpl` are that matchday's. Day 10 → 11 for one manager: `sp` 3857 →
  4110, `mdp` 253.
- **`tv` is the team value in force at that matchday's kick-off.** It read
  82,040,990 for day 11, 84,782,695 for day 10 and 80,192,914 for the upcoming
  day 12 (= today). Cross-checked: the sixteen players that manager held on
  matchday 11, summed from their
  [`marketvalue`](players.md) series, give exactly 82,040,990 on the stamp
  **2026-11-26** — the value in force at that Friday's 19:30 UTC kick-off, a
  stamp `D` being in force from `D` 20:00 UTC. One manager, one matchday;
  treat as confirmed for that case.

So a squad's value on a past matchday, and points per million for it, cost
**nothing** beyond this call — which is why
[Dritte Halbzeit](../pages/dritte-halbzeit.md#the-fetch-plan) gets two of its
pages for free.

A matchday from **before the league existed** answers `200` with no `sp`/`mdp`
at all and `tv: 0` for everyone. That has to produce "no report", not `NaN`.

#### …and for an **unplayed** matchday `lp` is the lineup as it stands now

Probed 2026-12-04, matchday 12 upcoming and 11 the last one played, in the same
five-manager league. `?dayNumber=12`, `13` and `14` each answer with **every
manager's `lp` filled** — and all three answer the *same* eleven. For the
signed-in manager that eleven is, slot for slot, the `lo` order on
[`/squad`](squad-and-lineup.md#get-v4leaguesleagueidsquad):

    /ranking?dayNumber=12  lp  [2279, 7963, 2065, 2141, 14899, 15262, …]
    /squad                 lo   2279=0, 7963=1, 2065=2, 2141=3, 14899=4, …

So `lp` on a matchday that has not kicked off is **not a snapshot of anything**
— Kickbase stores one current lineup per manager, and this field serves it
under whichever future day number is asked for. That makes it exactly right for
the matchday about to be played and a lie for any matchday after it, which is
why [Vorglühen](../pages/vorgluehen.md) is only ever about the current one.

**It is also the whole league's elevens for one request**, rivals included,
before a ball is kicked. That contradicts what
[`teamcenter`](squad-and-lineup.md#an-unplayed-matchday-has-no-lineup-only-a-squad)
does with the same question, and it is the reason the Vorglühen needs no
"likely eleven" guesswork: there is nothing left to guess.

`tv` tracks the same way — it read 80,676,078 for the upcoming day 12 and `0`
for days 13 and 14, which is the out-of-range answer. So the *value* stops at
the current matchday even though the *lineup* does not.

> **Duel pairings before kick-off are unverified.** `hhoui` is what the
> pairings are read from, and neither league this token reaches plays duels —
> the same limitation [Dritte Halbzeit](../pages/dritte-halbzeit.md#duel-leagues)
> records. `?dayNumber=` plainly scopes the rest of the payload to a future
> matchday, and the [Matchcenter](../pages/matchcenter.md) page already shows upcoming
> duels from this endpoint, so a pairing is expected to be there; it has not
> been seen. Every duel page of the Vorglühen therefore drops out on a missing
> pairing rather than assuming one.

#### Duel ("Duell") mode

Present only in duel leagues, and how the app **detects the mode**: a normal
league carries no `hhpl` at all.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `hhpl` | number | Head-to-head placement — the duel table position. **Its presence is the mode flag** |
| `hhsp` | number | Head-to-head **season** points — the running duel total. Present as `0` in leagues without duels |
| `hhmp` | number | Head-to-head **matchday** points — the duel result. Confirmed against live data: across all five duels of a played matchday, the manager with the higher `mdp` carried `3` and the other `0`. **A draw is presumably `1`** (**?**); none has been observed. Absent for a matchday not yet played |
| `hhoui` | string | **Opponent's user id for the duel on this response's matchday.** The pairing changes with `?dayNumber=`, which is what makes the [Matchcenter](../pages/matchcenter.md) page possible. Verified mutual: every `hhoui` points back at the manager naming it, and ten managers resolve to exactly five duels with none left over |

### Used by

[`useRanking`](../../src/api/hooks/useRanking.ts) → [Ranking](../pages/ranking.md),
and the league's mode (`isDuelMode`) for the [Matchcenter](../pages/matchcenter.md)
and the [manager matchday](../pages/manager-matchday.md). With `dayNumber`, one
cached response read two ways —
[`useDuels`](../../src/api/hooks/useDuels.ts) for the pairings plus
`useMatchdayStandings` for that matchday's manager ranking, both →
[Matchcenter](../pages/matchcenter.md); the second also heads the
[manager matchday](../pages/manager-matchday.md).

**Leagues without duels answer the same way, minus the duel fields.** The
matchday-scoped `mdp` / `mdpl` the Matchcenter's ranking is built on were
probed in exactly such a league (the five-manager one above, 2026-12-03), and
the capture in `test-data/time-machine/matchday-12.json` is from it too —
[`useDuels.test.ts`](../../src/api/hooks/useDuels.test.ts) holds the mapping to
it. **Not observed there: `mdp` moving during a running matchday.** That was
seen in a duel league; that a normal league's ranking is live in the same way
is inferred, not captured.

[`useDritteHalbzeitData`](../../src/api/hooks/useDritteHalbzeit.ts) reads the
same cache entries for `N` and `N-1` — and, in a duel league, one per earlier
matchday for the streaks — →
[Dritte Halbzeit](../pages/dritte-halbzeit.md#the-fetch-plan).

---

## `GET /v4/leagues/{leagueId}/managers/{managerId}/performance`

A named manager's **whole history in the league** — one entry per season, each
carrying that season's final placement, and inside it every matchday they
played. Everything else in this reference stops at the current season; this is
the only endpoint that does not.

**Auth** Bearer. **Used** by
[`useManagerPerformance`](../../src/api/hooks/useManagerPerformance.ts) for the
manager page's [figures drawer](../pages/manager-detail.md#kennzahlen): the running
season's played matchdays, its average and its matchday wins. It is the **only
per-manager source of points per matchday** — `/ranking`'s `lp` is the lineup.
(It also carried the title stars for a few hours on 2026-09-08, until `swc` on
[`/ranking`](#us--one-manager) turned out to answer that outright.) Probed live
that day for every manager of two first-season leagues; the readings of
*finished* seasons below are still from the spec's captured example, so several
are arithmetic (stated as such) and the rest are marked.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `managerId` | string | The manager. **Any member** — unlike the achievements endpoints, which only ever describe the viewer |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `u` | string | User id |
| `unm` | string | Display name |
| `st` | number | **✗** Observed `1` |
| `it` | array | One entry per season, **oldest first** |

#### `it[]` — one season

| Field | Type | Description |
| ----- | ---- | ----------- |
| `sid` | string | Season id — `"15"`, `"20"`, `"25"`, `"30"` for 2022/23…2025/26. Steps by five, and is **neither** a year nor the `sn` label |
| `sn` | string | Season label, `"2022/2023"`. The long form — the ranking's `sn` is `"26/27"` |
| `pl` | number | **?** Final placement — see [How often has a manager won?](#how-often-has-a-manager-won-the-league) |
| `tp` | number | Total points. **Confirmed arithmetically**: equals the sum of the season's `mdp` exactly, in all four sample seasons |
| `ap` | number | Average points, truncated. `tp ÷ n` where *n* counts the matchdays actually scored — 33, 34, 34 for the finished seasons and 23 for the running one, matching to the unit each time. A matchday the manager **sat out still counts as a 0 in the denominator** |
| `mdw` | number | Matchday wins. **Confirmed arithmetically**: equals the count of `tw: true` below, in all four sample seasons |
| `it` | array | Every matchday of that season, nested |

**The array starts where the manager joined**, not at matchday 1 — the sample's
first season runs day 2…34, 33 entries.

#### `it[].it[]` — one matchday

| Field | Type | Description |
| ----- | ---- | ----------- |
| `day` | number | Matchday number |
| `mdp` | number | Points that matchday. `0` where the manager sat it out. **Absent entirely** for a matchday not yet played |
| `tw` | boolean | Won the matchday. Confirmed by the `mdw` sum above |
| `md` | string | Kick-off, ISO. **Only on the running season**; finished seasons carry no `md` at all |
| `cur` | boolean | **✗** Nominally the current matchday, but it reads `true` on **day 23 of all four seasons**, finished ones included — so it is the live matchday index stamped across the history rather than a per-season fact. Do not render it |

### How often has a manager won the league?

**`swc` on `/ranking`** — see [`us[]`](#us--one-manager). One number per
manager, for every member of the league, in a payload the app already holds.
Andreas pointed it out from the app on 2026-09-08; it is omitted at zero, which
is why a sweep of two first-season leagues never surfaced it.

This endpoint can derive the same count, by counting the `it[]` entries whose
`pl` is first place, and was the app's source for an afternoon. What the probe
of it established still stands:

**`pl: 0` is "not settled", not a placement.** In a league on matchday 2 of
its first season, **every** manager's running season read `pl: 0`: the one
sitting 1st by `spl`, whose own `/dashboard` said `pl: 1` at the same moment,
and the one sitting 5th alike. A zero-based placement would have put `4` on the
fifth; a live placement would have put `1` on the leader. So the running
season carries no placement at all — which also explains the spec's sample,
where the running season reads `0` like the other three. **A finished season
has not been observed live**, so whether a settled `pl` is 1-based rests on the
rest of the API rather than on a probe.

**For the viewer only there is a third source.** Achievement type `2001` is
*Meister* and `2002` *Vizemeister* — see
[Achievement type](codes.md#achievement-type) — so
`GET /v4/leagues/{leagueId}/user/achievements` carries the viewer's count in
that achievement's `ac`. It takes **no `managerId`**, so it cannot be asked
about anyone else.

Ruled out, all current-season only: `/ranking` (takes `dayNumber`, no season
parameter), `/managers/{id}/dashboard`, and the `btls` battles on
`/overview` — *Matchday Master*, *Transfer King* and the rest are side
competitions, not the title.

And there is **no cross-league endpoint at all**. Every path is scoped to one
`leagueId`, so "won the league" can only ever mean *this* league; a manager's
record in their other leagues is not reachable.

---

## `GET /v4/leagues/{leagueId}/managers/{managerId}/dashboard`

One manager's current season at a glance, with the league they are in attached.

**Auth** Bearer. **Used** since 2026-12-28 by
[`useManagerDashboard`](../../src/api/hooks/useManagerDashboard.ts) for the
manager page's [figures drawer](../pages/manager-detail.md#kennzahlen): `t`,
`prft`, `ap` and `mdw`. Probed live 2026-09-08 for all five managers of a
first-season league, and again 2026-12-28 for all ten of a long-running duel
league; the shape matched the spec, with one extra field (`t`,
below).

**It does not carry a title count.** Asked whether a manager's league wins
could be read here instead of from `/performance` (2026-09-08): every field
was checked against the achievements endpoint's `2001` *Meister* counter for
the viewer, and none matches — see the `t` row for the one undocumented
candidate. `/ranking` has none either; its unmapped fields (`shp`, `lipc`,
`iapl`, `hll`, `pa`) all read `0`/`false` for a manager who has won nothing and
were checked against the spec's example, where the manager sitting 1st reads
the same.

**It is the running season of `/performance`, pre-sliced.** In the spec's
examples the two describe the same account and agree exactly — `ap` 544, `tp`
12520, `mdw` 4 — and `ph` is that season's last five `mdp` values.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `u` · `unm` · `uim` | string | The manager — id, name, avatar |
| `li` · `lnm` · `lim` | string | The league — id, name, avatar |
| `pl` | number | Placement, 1-based — `1` for the manager `/ranking` puts 1st by `spl`. **Skips managers who have never scored**: one who sat 5th by `spl` with an `lp` of `[]` read `pl: 0`, and the 5th-placed scorer read `4`. Also `0` for the viewer in a league they have not played in |
| `t` | number | **Transfers this season**, purchases and sales together — not in the spec's example, and **absent on a manager who has made none**. Settled 2026-12-28 against each manager's `/transfer` log, ten managers: for the four whose log holds this season only it equalled the log's length exactly (133, 268, 1242) or within two (385 against 383); for the six with earlier seasons in the log it was a fraction of it (173 of 1186, 351 of 1517). It read as a favourite-club id in September, when the only values seen were `5` and `12` |
| `tp` · `ap` · `mdw` | number | Season points, average and matchday wins — same meanings as `/performance` |
| `tv` | number | **Today's squad value**, in € — equal to `SUM(mv)` over `/managers/{id}/squad` to the euro for all ten managers probed 2026-12-28. `/ranking`'s `tv` was a different figure that day and far off it (330 M € against 181 M €, 151 M € against 179 M €) |
| `prft` | number | **Transfer profit this season**, in €, negative for a loss. `0` on matchday 2 of a first season; −9.7 M to +171.8 M across ten managers on 2026-12-28. Not reproducible from the `/transfer` log by pairing sales with purchases (the log has no price for starting-squad players and spans seasons), so it is taken as Kickbase's own figure |
| `ph` | (number\|null)[] | The **last five** matchdays' points, oldest first. `null` for one not yet played — where `/performance` reports the same matchday as `mdp: 0` |
| `adm` | boolean | Is a league admin |
| `st` | number | **✗** Observed `1` |
| `fp` · `mds` | array | **✗** Both empty in the example |

---

## `GET /v4/leagues/recommended`

Leagues Kickbase suggests. **Note the item shape differs from `/leagues/list`**
— the id is `i` (not `li`), the competition arrives as a resolved **name**
(`cpn`) rather than an id, and there is no game mode or member cap. The app
maps both into one `JoinableLeague` model.

**Auth** Bearer. No parameters.

### Response `200`

`it[]`:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | League id |
| `lnm` | string | League name |
| `cpn` | string | Competition **name**, already resolved — `"Bundesliga"`, `"La Liga"` |
| `mgc` | number | Manager count |
| `lim` | string | League avatar, CDN-relative |
| `mid` | string[] | Member user ids |
| `m` | array | Members, thin — `{ ui, uim }` |
| `isvf` | boolean | **?** Is verified / featured |
| `vft` | number | **✗** Verification tier |

### Used by

[`useRecommendedLeagues`](../../src/api/hooks/useJoinableLeagues.ts) →
[Join a league](../pages/join-league.md).

---

## `GET /v4/leagues/list`

Browsable and searchable joinable leagues.

**Auth** Bearer.

### Query parameters

All optional; with none, the unfiltered list comes back.

| Name | Type | Description |
| ---- | ---- | ----------- |
| `query` | string | Search string, matched against the league name |
| `competitionId` | string | Restrict to one competition — `"1"` Bundesliga, `"3"` La Liga |
| `gamePlayMode` | number | Restrict to one game mode — see [Codes](codes.md#game-modes-gpm) |
| `start` | number | **?** Pagination offset. Declared by the spec, not probed |
| `max` | number | **?** Page size. Declared by the spec, not probed |

**The spellings are camelCase, and a wrong one is silently ignored** rather
than rejected — it returns the unfiltered list, which is easy to mistake for a
filter that simply does not narrow anything. `cpi`, `gpm` and `gameMode` are
all ignored.

> **Unresolved:** the app sends **`gamePlayMode`** (probed, and it filters);
> the published spec declares **`gameplayMode`**, lower-case *p*. Either the
> server accepts both, or one of the two claims is stale. Nothing has separated
> them — a single probe comparing the two would.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `it` | array | The result list |
| `rml` | array | Recommended leagues, returned alongside **every** query, in the same item shape |

#### `it[]`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `li` | string | League id — **`li`, not `i`** |
| `lnm` | string | League name |
| `cpi` | string | Competition id |
| `cpim` | string | Competition icon, CDN-relative |
| `lim` | string | League avatar, CDN-relative |
| `mgc` | number | Manager count |
| `mgm` | number | Maximum managers |
| `gpm` | number | Game mode — see [Codes](codes.md#game-modes-gpm) |
| `hum` | boolean | **?** `true` on arena-mode leagues |
| `isvf` | boolean | **?** Is verified / featured |
| `vft` | number | **✗** Verification tier |

The spec's own field table reads `mgc` as "matchdays played", which contradicts
the response — the value tracks the member list, not the season. Treat it as
the manager count.

### Used by

[`useJoinableLeagues`](../../src/api/hooks/useJoinableLeagues.ts) →
[Join a league](../pages/join-league.md).

---

## `POST /v4/leagues/{leagueId}/join`

Join a league. **No request body.**

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Response `200`

Empty. On success the app invalidates both `/leagues/selection` and the
browsable lists — membership changed, and the league you just joined is no
longer joinable.

### Errors

| Status | `errMsg` | Cause |
| ------ | -------- | ----- |
| `500` | `NotFound` | The league no longer exists — note the 5xx |

What happens on a **full** league, or one that has already started, has not
been probed (**✗**).

### Used by

[`useJoinLeague`](../../src/api/hooks/useJoinableLeagues.ts) →
[Join a league](../pages/join-league.md).

---

## `GET /v4/leagues/{leagueId}/activitiesFeed`

The league's event log — what the Kickbase app shows under **Aktivitäten**:
players put up for sale, completed transfers, managers joining and leaving,
matchdays being scored, and achievements. **Newest first** — and, as of
2026-12-28, **not back to the founding any more**: a busy ten-manager league
answered 750 entries reaching three weeks back, the two test leagues 943 and
985 reaching to mid-September and mid-August, none with its type-`28` entry.
The feed is a recent window, so nothing season-long can be summed from it.

Probed on 2026-09-07 against two leagues (131 and 489 entries), with every
parameter spelling below tried against both.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Query parameters

All optional. The spec declares all three *required*; the bare path answers the
first 25.

| Name | Type | Description |
| ---- | ---- | ----------- |
| `start` | number | **Zero-based offset** of the first entry. `start=10&max=10` returns exactly entries 10–19 of `start=0&max=200`, and `start=5` the five-shifted window. Past the end → `200` with an empty `af` |
| `max` | number | **Page size.** Default **25**. **No cap found**: `max=500` and `max=1000` both returned all 489 entries the larger league had, and `max=201` returned 201. `0` and `-1` answer one entry; a non-number is ignored |
| `filter` | string | **The event type**, one code or a comma-separated list of codes — `filter=15` is transfers only, `filter=15,26` transfers and achievements. See [the type table](codes.md#activity-type-t) and the notes below |

### What `filter` can and cannot do

It filters on **`t` and nothing else**. Established by elimination:

- **A list works, a repeat does not.** `filter=15,26` (or `15%2C26`) returns
  both types; `filter=15&filter=26` keeps only the first. `filter=[15,26]` is
  ignored.
- **Codes that match nothing return an empty list**, not an error — `0`, `1`,
  `2`, `4`, `8`, `22`, `-1`. Every integer 1–120, 200, 500 and 1000 was tried:
  only the codes that actually occur in the feed return anything, plus one
  oddity — **`filter=34` returns the type-`17` entries**, the same ids as
  `filter=17`. Whether `34` is an alias or a category containing `17` is
  unresolved (**?**).
- **A non-numeric value is ignored** and returns the unfiltered feed — `all`,
  `transfer`, `transfers`, `abc`. This is the failure mode to watch for: it
  looks like a filter that "does not narrow much".
- **There is no other filter.** Every spelling of a type filter (`type`,
  `types`, `t`, `activityType`, `activityTypes`, `category`), of a manager
  filter (`userId`, `managerId`, `user`, `uid`, `ui`, `byr`), of a date window
  (`from`, `to`, `since`, `until`, `dateFrom`, `dateTo`, `startDate`,
  `endDate`), of a cursor (`before`, `after`, `beforeId`, `lastId`) and of a
  matchday (`dayNumber`, `matchday`, `day`) answered `200` with the identical
  unfiltered first page. **Filtering by manager or by period has to happen on
  the client**, over pages fetched with `start`/`max`.

`OPTIONS` answers `405` with `allow: GET` — read-only.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `af` | array | The entries, newest first — "activities feed". Both `dt` and the numeric `i` are strictly descending in every page observed |
| `onbft` | string | **✗** An image path, identical across both leagues |

#### `af[]` — one entry

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | Entry id |
| `t` | number | Event type — see [Codes](codes.md#activity-type-t) |
| `dt` | string | When, ISO 8601 |
| `coc` | number | **Comment count** — `0` on all 620 entries across two leagues, so never observed non-zero. Read as the count because it is the one field beside `it` on the comments endpoint itself (`{ coc, it: [] }`), and `it` is always "the list". Proving it needs a `POST`, and **a comment cannot be taken back**: `OPTIONS` on the collection answers `allow: GET, POST`, and there is no single-comment route, so a test comment would stand in the league feed for good. The comments live at `…/activitiesFeed/{activityId}/comments?start=&max=`; `POST` there with `{ comm }` adds one (declared by the spec, not tried) |
| `data` | object | **Depends on `t`** — the shapes follow. `{}` on some entries |

#### `data` by type

**`3` — a player was listed** (both Kickbase's daily listings and managers')

| Field | Type | Description |
| ----- | ---- | ----------- |
| `pi` | string | Player id |
| `tid` | string | Club id |
| `fn` | string | First name. Present but **empty** for single-name players |
| `ln` | string | Last name |
| `nin` | string | Nickname, on the rare player who has one (`"Bernardo"`) |
| `mv` | number | Market value at listing, in € |
| `pim` | string | Portrait, CDN-relative |
| `tim` | string | Club crest, CDN-relative. **Absent on about a quarter** of the entries |
| `prurl` | string | **✗** `pool/players/{pi}.jpg` — a second portrait path, on some entries only |
| `iposl` | boolean | **?** `false` throughout — as on the market listing |

Nothing says *who* listed the player. A manager's listing and Kickbase's look
the same here.

**`15` — a transfer went through**

| Field | Type | Description |
| ----- | ---- | ----------- |
| `pi` | string | Player id |
| `pn` | string | Player's **last name** only |
| `tid` | string | Club id |
| `t` | number | **Direction.** `1` a manager **bought** — `byr` is set, no `slr`. `2` a manager **sold back to Kickbase** — `slr` is set, no `byr`. 28 entries, 9 and 19, never both names |
| `trp` | number | The fee, in € |
| `byr` | string | Buyer's display name |
| `slr` | string | Seller's display name |
| `pim`, `tim` | string | Portrait and crest |

A **manager-to-manager** sale has not been observed (**✗**) — presumably both
names on one entry.

**A sale to Kickbase leaves no listing before it.** All 4 `t: 2` entries in
the test league (probed 2026-12-14, `filter=3,15` back to 2026-09-17) have no
type-`3` entry for the same player before them: selling to Kickbase is
immediate, not a listing that Kickbase then buys. Each of the four was listed
again by Kickbase 37–52 days later.

**The missing name is how Kickbase is identified.** Nothing on the entry says
"Kickbase" in words: the counterparty is *the side that is absent*. The
[feed's flip merging](../pages/events.md#two-rows-that-are-one-move) is the one
reader that depends on it — it requires a buy with no `slr` and a sale with no
`byr` — so a manager-to-manager entry, whenever one turns up, falls out of it
by the same test.

**`5` — a manager joined** · **`13` — a manager left**

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | User id |
| `n` | string | Display name |
| `uim` | string | Avatar, CDN-relative — only for users who have one |

`13` as *left* is read off the membership: all three users carrying it in the
test league had a `5` earlier and are absent from `/ranking` today, while every
`5`-only user is a current member.

**`17` — a matchday was scored.** The feed is **personalised** here: `data`
describes the **viewer**.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `day` | number | Matchday |
| `mdln` | string | `"Spieltag 2"` — already localised (`"2 Match Day"` in English) |
| `i` | string | The **viewer's** user id |
| `pl` | number | The viewer's placement on that matchday |

**`data` is `{}`** when the viewer took no part — both entries in a league the
account had joined without fielding a team.

**`26` — the viewer earned an achievement.** Also personalised: the six
entries in the test league are exactly the six achievements
`/v4/leagues/{leagueId}/user/achievements` lists as earned (`ise: true`), and
a league where the account has earned none shows no `26` at all. Other
managers' achievements do not appear.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `t` | number | Achievement type — see [Codes](codes.md#achievement-type) |
| `n` | string | Name — `"Spieltagssieger"`, localised by `Accept-Language` |
| `d` | string | Description — `"Werde Spieltagssieger"` |

**`28` — the league was founded.** The oldest entry of every feed.
`{ lnm }`, the league name.

**`16`** — one entry per league, `data: {}`, timestamped to the second with the
viewer's first achievement (**✗**). **`22`** — the daily login bonus
(*Auflaufprämie*) according to the spec's example for the single-entry
endpoint, `{ bn: 10000, day: 1 }`; **not observed live** — the test account has
never collected one, and `filter=22` is empty in both leagues (**?**). The
bonus itself is claimed with `GET /v4/bonus/collect`, which answers one
`{ li, lnm, v, day, b, lim }` per league — not called, because it is a write
dressed as a `GET`.

### Used by

[`useActivities`](../../src/api/hooks/useActivities.ts) →
[Events](../pages/events.md), as an infinite query paged
with `start`/`max` at 25 a page.

---

## `GET /v4/leagues/{leagueId}/activitiesFeed/{activityId}`

One entry, with **more than the list carries** — and for some types nothing at
all.

**Auth** Bearer.

### Response `200`

`{ t, dt, data }` — no `i`, no `coc`. The `data` is the fuller reading:

| `t` | What the single entry adds |
| --- | -------------------------- |
| `3` | The player's stats — `tp`, `ap`, `pos`, `st`, `shn`, `tfhmvt` (the 24-hour market-value change), `smc`/`ismc`/`smdc` (**✗**) — and `mv` as it stands **now**, not at listing |
| `15` | `byr` / `slr` become objects `{ i, n, uim }`, plus `fn`, `ln`, **`mv` frozen at the deal** — see below — and **`do`, the bid the viewer lost with**, on the purchases where there was one. `isop` is **`true` on every buy and `false` on every sale** (9 and 19) — it tracks the direction, not the viewer's involvement; it is *not* "the viewer bid on this" |
| `17` | **The whole matchday table**: `us[]` of `{ i, n, pl, p }` — every manager's placement and points — and `fp` (**✗**, empty). Note it listed **four of the five** members; the one missing had joined the day before the matchday (**?**) |
| `5` | `uc` (**✗** `5`), `spld` (**?** `1` — starting players dealt), `ibun` (**✗** the name again) |
| `13` | `uc`, `ds` (**✗** `1`) |

| `t` | Answer |
| --- | ------ |
| `26`, `28`, `16` | **`500 NotFound`** — there is no detail view for these |

### On a transfer, `mv` is the value **at the moment of the deal**

The two types disagree about which `mv` they mean, and the difference is the
whole reason the detail is worth fetching for a transfer:

| Type | `mv` is |
| ---- | ------- |
| `3` a listing | **Today's value.** Ten listing entries from 2026-09-04 all read back exactly the player's current `mv` — and exactly what the *list* row already carried, so the detail adds nothing here |
| `15` a transfer | **The value that stood when the deal settled**, frozen. Across the 28 transfers in the test league it matched the current value **zero** times |

Probed 2026-09-08 against the daily series from
[`/players/{id}/marketvalue/365`](players.md): 25 of the 28 pinned an exact
day, the other three were players whose value had not moved either side of the
transfer. **Not one contradiction.**

This is the number the [events page](../pages/events.md)'s purchase sheet
reconstructs by walking a year of daily values to the transfer date. The server
already knows it, in the same response as the rest of the sheet.

#### Which resolves the `dt` stamp on the market-value series

The 28 transfers pin it, because a transfer is a market value with a timestamp
on it:

> **A value stamped `dt = D` is the one the 20:00 UTC recalc on day `D`
> produced, and it is in force from then until `D+1` 20:00 UTC.**

Every transfer settled *before* that day's recalc matched `dt = D-1` (16 of 16
decisive), every one settled *after* it matched `dt = D` (6 of 6). The boundary
shows up to the minute in one batch of sales on 2026-09-02: the three at
**20:02–20:03** read `D-1`, the six at **20:04** read `D`.

That closes the open question in
[events.md](../pages/events.md). Walking the series to "the last day stamped no
later than the transfer" lands **a day late** for any transfer before 20:00
UTC, which is nearly all of them — so
[`marketValueAt`](../../src/api/models.ts) does not walk to the transfer's own
date any more. It walks to the date of the **last recalc before the transfer**,
which is the previous day's stamp until the evening's run has gone through.

**The recalc is read as 22:00 on the German clock, not as a fixed 20:00 UTC**
(**?**). Every transfer above was settled in September, when the two are the
same instant; which of them Kickbase holds to once the clocks go back is
untested, and an hour of winter evenings is what hangs on it.

### `do` — the bid the viewer was outbid with

On a `15` purchase, and **only** there, the payload carries one more number
than the list entry does:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `do` | number | **What the viewer bid on this player**, in €, when another manager won him. Absent on every purchase they did not bid on and on every one they won. Always below that entry's `trp` |

This is the only place a *losing* bid survives — see
[Where a bid of your own can be read back](#where-a-bid-of-your-own-can-be-read-back)
for the measurement.

### Used by

[`useActivityTransferDetail`](../../src/api/hooks/useActivityDetail.ts) →
the [events page](../pages/events.md)'s purchase sheet, for `do`. Asked when
the sheet opens, one request per sheet.

The `17` reading is what a "matchday result" row would expand into; the events
page reads `/ranking?dayNumber=` for that instead, which has avatars.

### Where a bid of your own can be read back

> **The question this section exists to answer.** The Kickbase app, on a
> transfer opened from the league feed, shows the fee and the winning manager
> **and — when the viewer bid on that player and lost — the losing bid, marked
> as exceeded.** Which request produces that number?
>
> **Answered, on 2026-12-03: `data.do` on the
> [transfer detail](#get-v4leaguesleagueidactivitiesfeedactivityid).**
>
> There is no third endpoint. All 149 paths in the published spec were
> enumerated on 2026-09-08 and only two can carry a bid at all: this section's
> `/players/{playerId}/transfers`, and the transfer detail itself.
> `…/activitiesFeed/{id}/offers`, `/offer`, `/bids`, `/transfers` and `/detail`
> are all `404`. No activity type announces an exceeded bid either: 652 feed
> entries across two leagues carry only types `3`, `5`, `13`, `15`, `17`, `26`
> and `28`.
>
> Of those two, **the detail is the one that keeps a losing bid** and this
> section's endpoint is the one that keeps a *standing* one. They do not
> overlap: once a listing settles, `/players/{pi}/transfers` answers `ofs: []`
> with no `uop` whoever won it. So the app's transfer sheet is **two requests
> for a settled deal** — the detail by `activityId`, the offers by `data.pi` —
> and it shows the standing bid when there is one and the beaten bid
> otherwise.

**Not from the feed list.** Neither the list entry nor the single-entry detail
names anyone but the parties to the deal, and `isop` on the detail looks like
the flag and is not: it is `true` on all nine buys and `false` on all nineteen
sales, so it tracks the direction.

**Not from the manager's transfer log** either.
`GET /v4/leagues/{leagueId}/managers/{managerId}/transfer` answers **completed**
deals only — `{ u, unm, it: [{ pi, pn, tid, tty, trp, dt, pim, othnm? }] }`,
`tty` `1` bought / `2` sold, `othnm` the other party when there was one, paged
with `?start=`. League-level `/market/history`, `/user/offers`, `/me/offers`,
`/transfers` and `/user/transfers` are all 404 or 405.

**One endpoint does carry it, per player:**

```
GET /v4/leagues/{leagueId}/players/{playerId}/transfers
```

Note the spelling — `transfers`, *not* the `transferHistory` documented under
[Players](players.md). It answers
`{ n, oui, onm?, mv, prc, iotm, exs, uop, uoid, ofs[], iposl, ipl, plpim, ts }`,
where **`uop` is what the viewer offered**, `uoid` their offer id (their own
user id), and `ofs[]` the offers this account may see — `{ u, uoid, uop, st }`,
`st` `0` on every one observed.

Verified on 2026-09-07 by placing an offer on a live listing and withdrawing it
again: with no bid the response carries `ofs: []` and no `uop` at all, and with
one both appear. The market listing shows the same pair, but only while the
listing stands and only inside a list of twenty.

**It is also the per-player read of one's own listing**, which is what the
[player page's seller panel](../pages/player-detail.md#what-the-owner-can-do)
runs on: `iotm` says whether he is up, `prc` at what — `0`, not absent, when he
is not — and `mv` comes even for a player nobody has listed. Probed 2026-09-08
by listing a player of the test account's and withdrawing him again:

- **`onm`, the owner's display name, appears with the listing** and is gone
  again with it. `oui` is there either way.
- **No `exs`.** A manager's listing has no countdown; it stands until it is
  withdrawn or a bid is accepted, which the market payload says too.
- `ofs` stayed `[]` throughout, because no second account bid.

> **That `ofs` carries *other* managers' bids on your own listing is the
> documented reading, not a probed one** (**?**). The market payload's `ofs`
> follows the same "offers this account may see" rule and is where the phrasing
> comes from; producing a real one here costs a second account bidding. The
> seller panel is built on it and renders an empty list as "none Kickbase is
> showing you".

> **A *losing* bid does not survive the sale here — it survives on the feed
> entry.** Settled on **2026-12-03** against a real account (`Danger`, uid
> `3212306`) in league `4127831`, which had been outbid on Ndiaye (`pi`
> `12314`, bought by `GOATstaller` for 3 752 680 € on 3 December). Read within
> the day, this endpoint answered
>
> ```json
> { "n": "Ndiaye", "oui": "3276626", "iposl": false, "iotm": false,
>   "mv": 2672779, "prc": 0, "ipl": false, "ofs": [], "mi": "12235" }
> ```
>
> — `ofs` empty and no `uop`, exactly as for a transfer nobody from this
> account bid on. The bid itself was on the
> [transfer detail](#get-v4leaguesleagueidactivitiesfeedactivityid) as
> `data.do`, 3 532 779 €, which the account's owner confirmed was the figure
> they had bid.
>
> **It is not swept with time.** Every `15` purchase in the feed's last ten
> days was read singly — 111 entries — and **18 carried `do`**, the oldest
> dated 25 November, nine days back and the oldest purchase of any kind in the
> window but one day. All 18 were won by another manager and every `do` sat
> below that entry's `trp`; none of the purchases this account won carried one.
>
> The 2026-09-08 attempt that produced nothing is still worth recording,
> because it explains an API behaviour nothing else documents. Minimum bids
> (`mv + 1`) were placed from the test account on two Kickbase listings due to
> expire in seven minutes — Koch at 24 413 363 and Bellingham at 18 267 264 —
> both accepted, both readable in `ofs[]` while they stood. At expiry
> **neither settled**: no `15` entry in the feed, budget unmoved to the euro,
> squad unchanged, and both players left the market **unowned**. The account
> sat at **16 of `mppu: 16`**, so **an offer from a full squad is accepted by
> the API and then silently discarded at settlement** — no error, no
> notification, no trace. Which also makes a capped squad the safe way to run
> such an experiment: it can lose an auction but cannot win one.
