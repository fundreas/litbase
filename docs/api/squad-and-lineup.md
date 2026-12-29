# Squad and lineup

[← API index](README.md)

Who you own, who you field, and — the awkward part — who you owned and fielded
*then*. Kickbase splits that across four differently-spelled endpoints with
four different player shapes, and the differences are the whole reason this
page is long.

| Method | Path | Auth | Used |
| ------ | ---- | ---- | ---- |
| `GET` | [`/v4/leagues/{leagueId}/squad`](#get-v4leaguesleagueidsquad) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/managers/{userId}/squad`](#get-v4leaguesleagueidmanagersuseridsquad) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/users/{userId}/teamcenter`](#get-v4leaguesleagueidusersuseridteamcenter) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/teamcenter/myeleven`](#get-v4leaguesleagueidteamcentermyeleven) | Bearer | no |
| `GET` | [`/v4/leagues/{leagueId}/lineup`](#get-v4leaguesleagueidlineup) | Bearer | no |
| `POST` | [`/v4/leagues/{leagueId}/lineup`](#post-v4leaguesleagueidlineup) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/lineup/clear`](#post-v4leaguesleagueidlineupclear) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/lineup/fill`](#post-v4leaguesleagueidlineupfill) | Bearer | no |
| `GET` | [`/v4/leagues/{leagueId}/lineup/overview`](#get-v4leaguesleagueidlineupoverview) | Bearer | no |

## Which one answers which question

| Question | Endpoint |
| -------- | -------- |
| Who do **I** own, right now? | `/squad` |
| Who does **another manager** own, right now? | `/managers/{userId}/squad` |
| Who did **anyone** own and field **on matchday N**? | `/users/{userId}/teamcenter?dayNumber=N` |
| Who am I fielding right now, with fixtures? | `/teamcenter/myeleven` |

**`/managers/{userId}/squad` takes no matchday parameter** — `?dayNumber=` is
accepted and silently ignored — so it is always the squad *as it stands now*.
For a past matchday that is today's players, not the ones fielded then.

**Note the spelling of the historical one**: `users/{userId}/teamcenter`, not
`managers/{userId}/…`. Both segments differ from the neighbouring endpoints,
which is why an earlier round of probing concluded — wrongly, for two months —
that no historical lineup existed anywhere in this API.
`users/{userId}/squad` really is a 404; only that spelling resolves.

---

## `GET /v4/leagues/{leagueId}/squad`

The signed-in manager's players.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `it` | array | The players |
| `ua` | string | **?** The manager's avatar, CDN-relative |

#### `it[]` — one owned player

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | Player id |
| `n` | string | **Last** name |
| `fn` | string | First name |
| `tid` | string | Club id |
| `pos` | number | Position — see [Codes](codes.md#position-pos) |
| `mv` | number | Market value, in € |
| `mvt` | number | Market-value **trend** — see [Codes](codes.md#market-value-trend-mvt) |
| `mvgl` | number | Market-value gain/loss since purchase, in €, signed |
| `tfhmvt` | number | Change over the **last 24 hours**, in €, signed. Not in the published spec for this endpoint, so treat as optional |
| `sdmvt` | number | The same measure over **seven days**, in €, signed |
| `p` | number | Total points this season |
| `ap` | number | Average points |
| `st` | number | Availability — see [Codes](codes.md#availability-st-and-the-entries-of-stl) |
| `stl` | number[] | Additional status codes |
| `lo` | number | **Lineup slot, 0-based**, or absent when benched. Because `0` is a valid slot, membership must be tested with `lo !== undefined` |
| `ofc` | number | Offers standing on this player |
| `pim` | string | Portrait, CDN-relative |
| `iotm` | boolean | **?** Is player of the match |
| `prob` | number | Lineup-probability tier — see [Codes](codes.md#lineup-probability-prob). Not documented on this endpoint; when present it saves a per-player detail request |
| `plpim` | string | The **team's** probable-XI poster, CDN-relative. Not a per-player value |
| `mdst` | number | **?** Matchday status of this player's club fixture — same `0`/`2` scale as elsewhere |
| `lst` | number | **✗** Observed `0` and `1` |

### Used by

[`useSquad`](../../src/api/hooks/useSquad.ts) → [Squad](../pages/squad.md),
including the lineup tab, which re-seeds itself from `lo`.

---

## `GET /v4/leagues/{leagueId}/managers/{userId}/squad`

Another manager's players, **including which of them are fielded**. The same
information as your own squad, minus the fields that only make sense for your
own team (offers) — and with **every key renamed**: `pi`/`pn` here where your
own squad says `i`/`n`.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `userId` | string | The manager. The spec calls it `managerId` |

`?dayNumber=` is accepted and **silently ignored**. Use
[`/users/{userId}/teamcenter`](#get-v4leaguesleagueidusersuseridteamcenter) for
a matchday snapshot.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `u` | string | The manager's user id |
| `unm` | string | The manager's display name |
| `uim` | string | The manager's avatar, CDN-relative |
| `st` | number | **✗** Manager status |
| `nps` | number | Number of players in the squad |
| `it` | array | The players |

#### `it[]`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `pi` | string | Player id |
| `pn` | string | Last name. **No first name on this endpoint** |
| `tid` | string | Club id |
| `pos` | number | Position — see [Codes](codes.md#position-pos) |
| `lo` | number | Lineup slot, **0-based**, or absent when benched. Confirmed on a real opponent: 11 of 15 players carried `lo` `0…10`, the other 4 carried none |
| `st` | number | Availability — see [Codes](codes.md#availability-st-and-the-entries-of-stl) |
| `stl` | number[] | Additional status codes |
| `p` | number | **Season** total points — not this matchday's |
| `ap` | number | Average points per matchday |
| `mv` | number | Market value, in € |
| `mvt` | number | Market-value trend |
| `mvgl` | number | Gain/loss since purchase, in € |
| `tfhmvt` · `sdmvt` | number | 24-hour and 7-day change, in €, signed |
| `prc` | number | **?** What this manager paid — the spec's example has `prc` ≈ `mv − mvgl`, which is consistent with a purchase price |
| `pim` | string | Portrait, CDN-relative |
| `iotm` | boolean | **?** Is player of the match |
| `lst` | number | **✗** Observed `0` on every player |

### Used by

[`useDuelRosters`](../../src/api/hooks/useDuelRosters.ts) →
[Duel detail](../pages/duel-detail.md) for the **current** matchday.

[`useMatchdayPlayerCounts`](../../src/api/hooks/useMatchdayPlayerCounts.ts) →
the [Matchcenter](../pages/matchcenter.md)'s *playing / open* figures.

[`useLeagueOwnership`](../../src/api/hooks/useLeagueOwnership.ts) → asked of
**every manager in the league at once** and inverted into a player → manager
map, which is **the authority on who owns whom**: a player is owned iff some
manager's squad lists him. The [club page](../pages/team.md)'s Kader reads it
because `teamprofile`'s own `oui`/`onm` disagree with the league — see
[the caveat](competitions.md#-ouionm-do-not-match-the-leagues-current-state).

---

## `GET /v4/leagues/{leagueId}/users/{userId}/teamcenter`

**The matchday snapshot** — one manager's squad and lineup as they stood then.
The only historical source in this API, and the only way to see *any* manager's
lineup for a matchday other than the current one.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `userId` | string | **Any** manager in the league, not just the signed-in one |

### Query parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `dayNumber` | number | **Required, and honoured.** The player set and the lineup come back as they were that matchday |

Verified on 2026-09-04 against a league with played matchdays. **Out-of-range
days (`0`, `99`), an omitted parameter, and matchdays from before the league
existed all answer `200` with both lists empty** rather than erroring — so
"empty" has to be read as "nothing to show", never as "no players".

The spec's own path-variable mapping wires `userId` to `{{playerId}}`, which is
a mistake in the published collection; it is a **user** id.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `n` | string | The requested manager's display name |
| `lp` | array | **Fielded players** — the eleven in the lineup that matchday |
| `nlp` | array | Everyone else in the squad that matchday |
| `us` | array | Every manager in the league with the players they have fielded — **see the warning below** |
| `clpc` | number | **?** Count of the current lineup; observed `11` |
| `ppc` | number | **✗** Observed `0` |

> **`us` ignores `dayNumber`.** It looks like the one bulk source of historical
> ownership in this API and it is not: whatever matchday is asked for, those
> lineups come back **as they stand today**. It was used for the
> [match lineup](../pages/match-detail.md#it-is-the-matchdays-lineup-not-todays-squad)'s
> ownership badges for exactly one round, and a past matchday duly showed the
> current elevens. Only the addressed manager's own `lp`/`nlp` honour the
> parameter, which is why the app fans out one request per manager instead.

#### `lp[]` / `nlp[]` — one player

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | Player id |
| `n` | string | Last name |
| `tid` | string \| number | Club id. **The type varies** between the two lists |
| `st` | number | Availability — see [Codes](codes.md#availability-st-and-the-entries-of-stl) |
| `pos` | number | Position. **Present on `lp`, absent from the day-scoped variant's `nlp`** — and on a **past** matchday absent from *both* lists (probed 2026-12-03, matchday 11 of 34). The app back-fills it from the squad it already holds; see [the note below](#a-closed-matchday-carries-points-for-the-bench-and-no-positions) |
| `mi` | string \| number | The player's club fixture that matchday |
| `md` | string | Kick-off of that fixture, ISO 8601 |
| `mst` | number | **?** Per-player match status. Observed `0` before kick-off; scale unconfirmed |
| `pim` | string | Portrait, CDN-relative |
| `p` | number | **The live score for that matchday** — see below. Absent, not `0`, for a player accruing nothing |
| `ictp` | boolean | **✗** `false` on everything observed |
| `ot` | object | **?** The opponent club — `{ i, tim }` |

#### `us[]` — one league member

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | User id |
| `unm` | string | Display name |
| `mdp` | number | **?** That manager's matchday points |
| `lp` | array | That manager's fielded players. **Observed empty before kick-off.** The spec's example has bare player ids here; live responses carry objects |
| `lpi` | array | Portraits for `lp` — `{ i, pim, ictp }`. Declared as `string[]` in [`types.ts`](../../src/api/types.ts), which the spec's example contradicts; **unresolved**, and unused either way |
| `pa` | boolean | **✗** `true` for every member observed |

### An unplayed matchday has no lineup, only a squad

Probed 2026-12-04, matchday 12 upcoming. For **another** manager,
`?dayNumber=12` answers `lp: []` and puts his whole squad — all eleven of his
players — in `nlp`, each entry reduced to `{ i, n, tid, st, mi, md, mst }`: no
`pos`, no `p`, no `pim`. `?dayNumber=13` answers the same way with the next
fixture's `mi`/`md`. The signed-in manager's own request behaves identically,
`lp: []` and sixteen players in `nlp`.

So this endpoint is **history and nothing else**: a lineup appears in `lp` at
or after kick-off, which is the same boundary
[`canUseMatchdaySquad`](../../src/api/models.ts) already draws for the
[duel roster](../pages/duel-detail.md).

That makes it the **wrong source for a forecast**, and two others are the right
ones:

| Want | Ask | Cost |
| ---- | --- | ---- |
| Every manager's eleven for the coming matchday | [`/ranking?dayNumber=N`](leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now)'s `lp` | 1 for the league |
| One manager's squad with positions and values | [`/managers/{id}/squad`](#get-v4leaguesleagueidmanagersuseridsquad)'s `lo` | 1 per manager |

[Vorglühen](../pages/vorgluehen.md) reads the second, because it needs the
bench and the positions anyway and `lo` carries the eleven for free.

### A rival's squad carries his status but not his `prob`

Probed 2026-12-04 across all four other managers of the league:
`/managers/{id}/squad` answers with `st` on every row — so an injury or a
suspension in somebody else's squad is visible — and **`prob` on none of them**,
where the signed-in manager's own [`/squad`](#get-v4leaguesleagueidsquad)
carries it for every player.

`prob` is the ligainsider lineup tier
([Squad](../pages/squad.md#lineup-probability-prob)); the gap-filling route
[`useStartProbabilities`](../../src/api/hooks/useStartProbabilities.ts) takes —
one `/players/{id}` per missing player — would be eleven requests per rival, so
nothing that needs a start probability for the whole league can use it.

The [pointcast](../pointcast.md#the-matchday-file-carries-far-more-than-the-app-reads)
file answers it instead: `pStart`, `pPlay` and a `status` for all 474 players in
one unauthenticated request, already capped by the status. That is what
Vorglühen uses, for rivals and for the reader alike, so one comparison is never
half model and half ligainsider.

### `p` is the live score, and it is the cheap one

Confirmed on 2026-09-05 during matchday 2, having been marked **?** here since
it was first seen:

- It **moves while a match runs**, in both directions — one player went
  48 → 51 → 49 over six minutes — and it is the same figure
  [`/playercenter/{playerId}`](players.md#get-v4leaguesleagueidplayercenterplayerid)
  serves for that player.
- The fielded eleven's values **sum exactly to that manager's `mdp`** in the
  same payload: 291 against 291, and 430 against 430 twenty minutes later.
- It is **frozen at the final whistle and never reconciled**: a player whose
  fixture had finished read `-8` here against `-14` from `ph`, `tp` and
  `/performance`.

That makes this the **cheap live source**: one request carries a whole squad's
running scores, where the player endpoints charge one request each. It is what
the [squad's live view](../pages/squad.md#live-tab) and
[Duel detail](../pages/duel-detail.md) read, and why a live duel costs two
requests a tick rather than thirty.

The freezing is not a reason to distrust it, only to rank it — see
[Which one wins](players.md#which-one-wins) for the handover to `ph` once a
matchday is fully played.

`mst` on these entries is the **match** status on the richer scale
(`0` upcoming, `2` finished, `8` and others in play), not a per-player one.

### A closed matchday carries points for the bench, and no positions

Probed 2026-12-03 against matchday 11 of a five-manager league, three of whom
played:

- **`nlp` entries carry `p` just as `lp` entries do.** One manager had a
  160-point player on the bench while the eleven he fielded was worth 253 in
  total. That is the whole of what
  [Dritte Halbzeit](../pages/dritte-halbzeit.md)'s *Bankdrama* page needs, and
  it means the bench costs no request of its own.
- **`sum(lp.p) − 100 × empty slots = mdp`, exactly**, for all three: 253 = 253;
  466 − 100 (ten fielded) = 366; 227 − 200 (nine fielded) = 27. So the
  empty-slot penalty is not only real, it is the only thing between the eleven
  and the published total — and
  [`PENALTY_PER_EMPTY_SLOT`](../../src/lib/lineup.ts) is confirmed at 100.
- **`p` is absent, not `0`,** for a player who scored nothing; `mi` (the
  fixture) and `md` (its kick-off) are on every entry, which is what lets the
  report add points up per real fixture without asking anything else.
- **`pos` was absent from both lists.** On a past matchday positions have to
  come from elsewhere: the app uses the
  [pointcast ranking](../pointcast.md), which carries a `position` for every
  player who scored, plus the viewer's current squad. A player who scored
  nothing and is in neither keeps no position, and the pages that need one —
  the perfect eleven, the legality check on a benching — drop out rather than
  guess.

### Used by

[`useDritteHalbzeitData`](../../src/api/hooks/useDritteHalbzeit.ts) → the
[Dritte Halbzeit](../pages/dritte-halbzeit.md) report, two days per manager at
once, through the same cache entries.

[`useMatchdaySquad`](../../src/api/hooks/useMatchdaySquad.ts) →
[Duel detail](../pages/duel-detail.md), the
[squad's live view](../pages/squad.md#live-tab) and
[Match detail](../pages/match-detail.md), one request per manager — polled at
the live rate while a match is running, since that is where the scores come
from.

---

## `GET /v4/leagues/{leagueId}/teamcenter/myeleven`

Your own current eleven with each player's next fixture attached. Same player
shape as the day-scoped team center, `pos` always present, plus `ot` naming the
opponent club.

**Auth** Bearer. **Unused** — the app derives the same thing from `/squad` plus
the fixture list, which it already holds.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `lp` | array | Fielded players — the shape above, with `ot` |
| `nlp` | array | Everyone else |
| `p` | number | **?** Points; observed `0` before kick-off |
| `lpc` | number | **?** Lineup player count |
| `clpc` | number | **?** Confirmed lineup player count |
| `pa` | boolean | **✗** |

**It cannot be asked about another manager** — that is what
`/users/{userId}/teamcenter` is for.

---

## `GET /v4/leagues/{leagueId}/lineup`

Reads the current lineup. **Unused** — the app re-seeds the lineup editor from
`lo` on `/squad`, which it fetches anyway. Response shape not probed (**✗**);
see `/lineup/overview` below, which is the richer of the two.

---

## `POST /v4/leagues/{leagueId}/lineup`

Replaces the lineup **wholesale**, not as a delta. Every write is the complete
intended state, so a write that lands late is merely stale, never corrupting.

`PUT` answers `405`.

**Auth** Bearer.

### Request body

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `type` | string | yes | Formation label, e.g. `"4-4-2"` |
| `players` | string[] | yes | Player ids in the starting eleven, **in slot order** |

```json
{ "type": "4-4-2", "players": ["1235", "…"] }
```

### The rules the spec does not state

The published documentation shows only the example above. These were
established against the live API:

- **`players` must have exactly 11 entries.** Fewer →
  `LineupNotEnoughPlayers` (`err: 4020`, served as HTTP 500).
- **It is positional.** The array index *is* the slot that comes back as `lo`.
  `type` defines the layout: slot 0 keeper, then the defender slots, then
  midfield, then forwards.
- **`type` must be one of the ten real formations** — see
  [Codes](codes.md#formations). `"5-3-1"`, `"2-1-0"` and `""` are all rejected,
  so even a partial lineup has to be declared inside a legal formation that can
  hold it.
- **`""` marks an empty slot** — a gap at index *n* leaves slot *n* empty.
  `null` and `"NULL"` also work; `"0"` and `"-1"` are rejected as invalid
  player ids.
- **A player in a slot of the wrong position is silently dropped** — HTTP 200,
  but he is not in the lineup afterwards. Grouping by position is mandatory,
  not stylistic.
- **An all-empty array is a no-op**, not a clear. Use `/lineup/clear`.

### Response `200`

Empty.

### Used by

[`useSaveLineup`](../../src/api/hooks/useLineup.ts) →
[Squad — lineup tab](../pages/squad.md#lineup-tab) and
[What-if — saving the eleven](../pages/whatif.md#saving-the-eleven-for-real).

---

## `POST /v4/leagues/{leagueId}/lineup/clear`

Empties the lineup. **No request body**, and no body in the response.

Exists because the plain `POST /lineup` expects a formation, and there is no
formation that describes "nobody".

### Used by

[`useSaveLineup`](../../src/api/hooks/useLineup.ts), for the `clear` variant.

---

## `POST /v4/leagues/{leagueId}/lineup/fill`

Auto-fills the lineup. **Unused.**

### Request body

Note the **different field names** to `POST /lineup`'s `{ type, players }`:

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `lud` | string | yes | **?** Formation label — the example sends `"4-4-2"` |
| `pls` | string[] | yes | **?** Player ids |

Whether it fills *around* the ids given or replaces with them has not been
probed (**✗**).

---

## `GET /v4/leagues/{leagueId}/lineup/overview`

The lineup with slot assignments and each player's fixture, plus the **lineup
deadline** — which nothing else exposes. **Unused**, and the most interesting
of the unused endpoints for that reason.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `mdln` | string | Current matchday number, as a string |
| `lis` | string | **Lineup lock**, ISO 8601 — when the lineup can no longer be changed. Nothing else in this API carries it; the app approximates it with the matchday's first kick-off (`dt` on the [market](market.md) payload) |
| `t` | string | Active formation, e.g. `"4-2-4"` |
| `b` | number | **?** Budget/balance indicator; observed `0` |
| `lpc` | number | Total players in the lineup |
| `clpc` | number | **?** Count of players with a confirmed lineup status |
| `ua` | string | The manager's avatar, CDN-relative |
| `cpte` | boolean | **✗** |
| `lp` | array | The lineup — see below |
| `lt` | array | **✗** Empty on the observed response |

#### `lp[]`

Player id `pi`, last name `n`, club `tid`, position `pos`, **slot `lo`**,
availability `st`, average points `ap`, market value `mv`, portrait `pim`, and
the club's fixture that matchday as `t1`/`t2` with crests `t1im`/`t2im`. Plus
`mdst` (matchday status), `lst` (**✗**) and `ictp` (**✗**).
