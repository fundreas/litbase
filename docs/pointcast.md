# pointcast — the second API

Everything on screen that Kickbase cannot answer comes from
[litbase-pointcast](https://github.com/fundreas/litbase-pointcast): a static
JSON tree on GitHub Pages, rebuilt **four times a day** (nightly at 22:30 UTC
until December 2026), read-only and unauthenticated. Every operation is a plain `GET` of a file.

```
https://fundreas.github.io/litbase-pointcast/v1/…
```

| | |
| --- | --- |
| Base URL | `VITE_POINTCAST_BASE_URL`, see [Infrastructure](infrastructure.md#configuration) |
| Auth | **None.** No token, no league, CORS open to anyone |
| Spec | [`/v1/openapi.json`](https://fundreas.github.io/litbase-pointcast/v1/openapi.json) |
| Competition | **Bundesliga only** (`competitionId` `1`) |
| Cache | Ten minutes at Pages; an hour in the app, and a **frozen** matchday forecast for the whole session |

**The axios instance is deliberately not used.** Every interceptor on it —
bearer token, 401 re-auth, Kickbase error mapping — is wrong for a foreign
static host, so these hooks call `fetch` directly. The same arrangement as the
[foresight API](pages/player-detail.md#the-forecast-on-top), which serves
market-value forecasts the same way.

**Fields are only ever added within `/v1/`.** A breaking change moves to a new
version prefix, so an unknown field is to be ignored rather than guarded
against.

## What the app reads

| Group | File | Used by |
| ----- | ---- | ------- |
| Predictions | `/v1/matchday/{md}.json` | [Erwartete Punkte](pages/squad.md#erwartete-punkte) before kick-off and [the prediction marked](pages/squad.md#die-prognose-nachgerechnet) after the whistle; the expectation beside the real points in the [match](pages/match-detail.md#after-kick-off-the-expectation-stays-beside-the-points) and [duel](pages/duel-detail.md#expected-points-beside-the-real-ones) rankings; [3. Halbzeit — Plansoll](pages/dritte-halbzeit.md#plansoll) — [`usePointcast`](../src/api/hooks/usePointcast.ts) |
| [Rankings](#rankings) | `/v1/rankings/matchday/{md}.json` | [Spieltag — Rangliste](pages/matchday.md#rangliste) |
| [Rankings](#rankings) | `/v1/rankings/season/{md\|current}.json` | [Saison — Rangliste](pages/season.md#rangliste) |
| [Rankings](#rankings) | `/v1/rankings/index.json` | The Saison picker — which matchdays it may offer |
| [Match events](#match-events) | `/v1/events/matchday/{md}.json` | [Saison-Wrapped](pages/saison-wrapped.md#the-fan-out) — the event counts; [Verein — Spiele](pages/team.md#spiele) — each club's points per matchday |
| [Lineups](#expected-lineups) | `/v1/lineups/{md}/{teamId}.json` | [Spiel — Aufstellung](pages/match-detail.md#when-there-is-no-lineup-yet) before the sheets are out, and the [club](pages/team.md#tapping-the-strip-the-projected-eleven-or-the-match) page's second projected XI |
| Player index | `/v1/players/index.json` | [3. Halbzeit](pages/dritte-halbzeit.md) — the position of every player a past matchday's squads do not place, for the perfect elevens |

The spec also publishes `/v1/index.json`, `/v1/players/{playerId}.json` and
`/v1/lineups/index.json`. The app calls none of them: it already knows the
matchday it wants from the season schedule, and asking an index first would be
a round trip to learn something it can simply try.

`rankings/index.json` is the exception, and only on Saison. There the matchday
is a **stopping point** for a cumulative total, so the picker has to know which
matchdays have a file *before* it offers them — the fixture list cannot say,
because a matchday played on Sunday has no file until the next run after its
last whistle.

### Frozen forecasts and the archive

**Since December 2026 the run freezes each matchday's forecast at its first
kick-off and keeps publishing it** — `/v1/matchday/{md}.json` exists for every
matchday of the season, not only the one being predicted. Three top-level
fields say what a file is:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `frozen` | bool | **Final.** Set from the matchday's first kick-off; the file is never rewritten after it. `false` for the matchday still being predicted, which the four daily runs keep refreshing |
| `firstKickoff` | string \| null | That kick-off, ISO 8601 UTC — the moment the forecast froze |
| `backfilled` | bool | **Recreated afterwards** rather than what was served at the time. True for matchdays 1–13 of 2026/27, rebuilt once the run started keeping its forecasts; a fair yardstick, but not a forecast anyone could have read before kick-off |

[`usePointcast`](../src/api/hooks/usePointcast.ts) maps all three onto
[`PointcastMatchday`](../src/api/models.ts) beside `byPlayerId` — a file
without them reads as `frozen: false`, `backfilled: false`, which is what such
a file was. **A frozen file is fetched once per session**: its stale time is
`Infinity` and its cache entry is never collected. An unfrozen one keeps the
one-hour stale time.

What reads the archive:

- The [match](pages/match-detail.md#after-kick-off-the-expectation-stays-beside-the-points)
  and [duel](pages/duel-detail.md#expected-points-beside-the-real-ones)
  rankings draw each player's expectation beside his real points once his
  match has kicked off, and the expected total beside the real one. A
  backfilled forecast gets one line under the list.
- [3. Halbzeit — Plansoll](pages/dritte-halbzeit.md#plansoll) holds every
  manager's eleven to the frozen forecast — only when `frozen` is true, since
  a file still being rewritten may already know the result.

**Not deployed everywhere yet, and built to degrade.** Re-probed 2026-12-18
with matchday 14 being predicted: `matchday/10` and `15` still answered `404`,
`14` resolved without the three fields. So the old behaviour is still what is
served, and every reader treats a past matchday's 404 as "no expected points
shown" — never an error. The app was built against the published schema and
the test fixtures, not against a live archive.

#### Before the archive: the file was the coming matchday, and only that one

Until the change, `/v1/matchday/{md}.json` existed only for the matchday the
run was currently predicting; every matchday behind it was a plain 404 once
the next rebuild moved on. That is why the
[marked pair](pages/squad.md#die-prognose-nachgerechnet) on a settled plate
can be missing: the window in which the app could hold the model to a result
ran from the final whistle to the next run. **Probed 2026-12-04**, with
matchday 11 played and 12 being predicted: `matchday/9`, `10` and `11` all
answered `404` and only `12` resolved, under both its number and `current` —
which settled the question [Vorglühen](pages/vorgluehen.md#phase-2-is-not-buildable)
asked of it at the time. The frozen archive is what lifts that limit.

### The matchday file carries far more than the app reads

[`usePointcast`](../src/api/hooks/usePointcast.ts) maps seven of the
twenty-three fields on an entry. The rest were probed on 2026-12-04 (matchday
12, 474 players, **no nulls anywhere**):

| Field | Type | Description |
| ----- | ---- | ----------- |
| `playerId` · `name` | string | Kickbase's id, and the short name |
| `teamId` · `teamName` | string | His club |
| `opponentTeamId` · `isHome` | string · bool | **Who he plays and where** — the fixture, without the fixture list |
| `position` | string | `GK` · `DEF` · `MID` · `FWD` |
| `matchday` | int | Echoes the file's own |
| `xP` · `p20` · `p50` · `p80` | number | The prediction and its band |
| `pStart` · `pPlay` · `pSquad` | number | `0…1`, **capped by the status**; the `…Raw` twins are the same before the cap |
| `pointsGivenPlay` | number | The second stage's own output — points if he appears |
| `status` | string | `fit` · `questionable` · `injured` · `suspended` · `absent` |
| `marketValue` | int | |
| `kickoff` | string | His fixture's kick-off, ISO 8601 |
| `generatedAt` | string | The run's stamp, repeated per entry |

Three of those make [Vorglühen](pages/vorgluehen.md) possible at all:

- **`status` and `pStart` for every player in the competition**, which is the
  only affordable answer to "is that rival's starter actually going to play"
  — Kickbase charges one request per player for the equivalent, and
  [serves a rival no `prob` at all](api/squad-and-lineup.md#a-rivals-squad-carries-his-status-but-not-his-prob).
- **`kickoff` per player**, which turns "when does your eleven play" into a
  group-by rather than a join against the fixture list.
- **`opponentTeamId` and `isHome`**, which do the same for "who does he face".

**The cap is already applied, and `xP` is already discounted.** Matchday 12's
27 suspended players all read `pStart: 0.0` and `xP: 0.0` against a
`pStartRaw` of up to `0.468`; the 22 injured read `pStart ≤ 0.02` against a raw
`0.651`; the 31 questionable are capped at `0.5`. So **nothing may multiply
`xP` by `pPlay`** — that discounts a discounted figure a second time. The
`…Raw` twins are the only way to ask what the model thought before the
availability was known, and nothing in the app asks.

**Not everyone Kickbase knows about is in the file.** One of the sixteen
players in the probed squad had no entry: a player carrying Kickbase's
undecoded `st: 128` and no `prob`. Fifteen of sixteen joined cleanly on
`playerId`. A missing player is a missing default, never an error — the same
contract the rest of this file has.

## Expected lineups

**One file per club per matchday**, and only for the matchday the run is
currently predicting. Everything else is a 404, which is what
[`useExpectedLineup`](../src/api/hooks/useExpectedLineup.ts) turns into a
`null` — the prediction is an extra on screens that are complete without it.

| | |
| --- | --- |
| `GET /v1/lineups/{matchday}/{teamId}.json` | One club's expected eleven, bench and absentees |
| `GET /v1/lineups/current/{teamId}.json` | The same file under a stable name |
| `GET /v1/lineups/index.json` | Every club with a fixture, its shape and its file |

The app asks for the **numbered** spelling, never `current`. Both callers
already know the matchday they are drawing — a match page from the fixture
list, a club page from the club's next fixture — and `current` would answer
with a *different* matchday's eleven under the one the screen is claiming to
show. The index is not read for the same reason the ranking index is not read
by Spieltag: asking which clubs have a file, in order to then ask for the two
you want, is a round trip to avoid a 404 that costs nothing.

### Response `200`

```json
{
  "apiVersion": "v1", "seasonId": "42", "matchday": 5,
  "generatedAt": "2026-10-09T17:38:37Z", "predictor": "two_stage_lgbm",
  "teamId": "2", "teamName": "Bayern",
  "opponentTeamId": "13", "opponentTeamName": "Augsburg",
  "isHome": false, "kickoff": "2026-10-10T13:30:00Z",
  "summary": {
    "formation": "4-4-2", "counts": { "GK": 1, "DEF": 4, "MID": 4, "FWD": 2 },
    "formationSource": "team", "usualFormation": "4-4-2",
    "formationHistory": ["4-4-2", "4-4-2", "5-3-2"],
    "squadSize": 23, "confidence": 0.749,
    "tiers": { "sure": 1, "likely": 10, "coin_flip": 6, "bench": 3, "out": 3 }
  },
  "lineup": { "GK": [ … ], "DEF": [ … ], "MID": [ … ], "FWD": [ … ] },
  "bench": [ … ], "out": [ … ]
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `summary.formation` | string | The expected starters as `DEF-MID-FWD`; the keeper is implied |
| `summary.usualFormation` | string | The club's most common recent shape — `formation` only leaves it on evidence |
| `summary.formationSource` | string | `team` · `league` · `default`, where that shape came from |
| `summary.confidence` | number \| null | Mean `pStart` over the expected eleven |
| `summary.tiers` | object | How many players fall in each tier |
| `lineup` | object | The expected XI by position, in depth order |
| `bench` | array | Expected in the squad but not the XI, best first |
| `out` | array | Not expected in the squad at all, best first |

One entry:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `playerId` · `name` | string | Kickbase's id, and the short name |
| `position` | string | `GK` · `DEF` · `MID` · `FWD` |
| `tier` | string | `sure` · `likely` · `coin_flip` · `bench` · `out` — see below |
| `status` | string \| null | `fit` for nearly everyone; `injured`, `questionable`, `rehab`, `suspended`, `absent`, `unknown` |
| `depthRank` | int | Place in the pecking order at this position, starters first |
| `inLineup` | bool | In the expected XI. The pitch draws exactly these |
| `pStart` · `pPlay` · `pSquad` | number \| null | `0…1`, each **capped by the status**; the `…Raw` twins are the same figures before the cap |
| `replaces` | object \| null | *Bench only.* The expected starter at his position with the lowest `pStart` — the man he is nearest to displacing |
| `replacedBy` | object \| null | *Starters only.* The next man up behind him |
| `xP` · `p20` · `p80` | number \| null | The same prediction `matchday/{md}.json` carries for him |
| `marketValue` | int \| null | |

### The tier is the file's, not a threshold on `pStart`

`sure` means the XI and very likely to start; `likely`, the XI but not
certainly; `coin_flip`, the boundary either way; `bench`, the squad but not the
XI; `out`, not expected in the squad at all. The run publishes the tier
*beside* the probability because the boundary is not one number — a `0.63` at
left-back behind two injured rivals is a different claim from a `0.63` among
four fit strikers. Nothing in the app re-derives it.

### `replaces` is what makes the bench worth drawing

It turns a list of names into a list of **changes**: *Díaz → für Saibari*, with
the substitute's own `pStart` beside it. That is the half of a predicted lineup
worth more than the eleven itself — the eleven is one guess, and `replaces`
says where that guess is soft. A bench entry with no counterpart (a
third-choice keeper displaces nobody in particular) is still drawn, without an
arrow.

### Not every club has a file

Eighteen teams had one on matchday 5, but a club with too little history or a
build that failed has none, and the two screens are written for it: the match
page draws the one eleven it has rather than an eleven against an empty half,
and says plainly that the other side has no prediction.

## Rankings

**Actual Kickbase points, not predictions.** The run reads every player's
performance history to train its model, and these files are that history
folded the other way: ranked tables of what was actually scored.

They exist because **Kickbase serves exactly one player ranking and it is
always the current matchday's** — see
[competitions](api/competitions.md#get-v4competitionscompetitionidplayers),
where nine spellings of "which matchday" were each probed and each answered the
identical rows.

| | |
| --- | --- |
| `GET /v1/rankings/matchday/{matchday}.json` | One matchday's points |
| `GET /v1/rankings/matchday/current.json` | The latest matchday that has kicked off |
| `GET /v1/rankings/season/{matchday}.json` | Season totals **through** that matchday — one file per matchday, each cumulative |
| `GET /v1/rankings/season/current.json` | Season totals so far |
| `GET /v1/rankings/index.json` | Which matchdays have a ranking, and `latestMatchday` |

A file that does not exist is a **404**, which the app reads as "not published
yet" rather than as an error. Before the season's first kickoff there are none
at all.

**`current.json` is not the same as the newest matchday by number.** It is the
only file of its scope guaranteed to exist, which is why it is what the app
asks for when nobody has picked a matchday: between a matchday's last whistle
and the next run, the newest matchday the fixture list knows about has no
file, and a page defaulting to its number would greet the reader with "not
published yet" on the one view that always has an answer.

The cumulative files are real history, not a rolling window. `season/2.json`
read on 2026-10-03 still had Kimmich top on `557` — exactly the figure
Kickbase's own `sorting=1` list returned on 2026-09-06, when matchday 2 was
the newest there was.

### Response `200`

```json
{
  "apiVersion": "v1",
  "seasonId": "42",
  "scope": "matchday",
  "matchday": 4,
  "complete": true,
  "matchesPlayed": 9,
  "matchesTotal": 9,
  "top": 100,
  "generatedAt": "2026-10-03T11:03:08Z",
  "overall": [
    { "rank": 1, "playerId": "8329", "name": "Olise", "teamId": "2",
      "teamName": "Bayern", "position": "MID", "points": 663, "minutes": 96 }
  ],
  "byPosition": { "GK": [], "DEF": [], "MID": [], "FWD": [] }
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `scope` | string | `matchday` or `season` |
| `matchday` | int | The matchday ranked, or the one season totals run **through** |
| `complete` | bool | **False while matches of this matchday are scheduled or live** — the points are then partial |
| `matchesPlayed` · `matchesTotal` | int | Kicked off, of the matchday's fixtures |
| `top` | int | `100`, the published depth of every list |
| `overall` | array | The top 100 of the whole competition, best first |
| `byPosition` | object | `GK` · `DEF` · `MID` · `FWD`, each its **own** top 100 |

One entry — and unlike the [Kickbase reference](api/README.md#confidence),
nothing here is guesswork: the fields are
[the published spec](https://fundreas.github.io/litbase-pointcast/v1/openapi.json),
and `| null` is where the spec says so.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `rank` | int | Placement **within this list**, ties sharing a place: 1, 1, 3 |
| `playerId` · `name` | string | Kickbase's id, and the short name |
| `teamId` · `teamName` | string \| null | On a matchday list, the club he played for; on a season list, his club **now**. Null for a player who has left |
| `position` | string \| null | `GK` · `DEF` · `MID` · `FWD` |
| `points` | int | Kickbase points — roughly −100…600 per matchday |
| `minutes` | int \| null | Minutes played |
| `appearances` | int | *Season lists only.* Matchdays he scored points on |
| `pointsPerAppearance` | number \| null | *Season lists only.* `points / appearances` |

### Four position lists, not one filtered one

`byPosition.DEF` is the hundred best **defenders**, not the defenders among the
hundred best players — overall, four or five rows would be defenders. So the
position chips on the Rangliste are neither four more requests (as they must be
against Kickbase, where the position is the only way past the 25-row cap) nor a
`.filter()` over rows already in hand. They are five readings of one file, which
is why they cost nothing.

**A short list is not a truncated one.** `GK` came back with 18 rows for a
nine-fixture matchday — every keeper who played. The cap is simply above the
population.

**A tie at the hundredth place is kept whole**, so a list can run a row or two
past 100. Nothing in the app trims it back.

### What the files do not carry

**No portrait.** Kickbase's own payloads carry a content-hashed image path
(`content/file/….png`) that nothing derives from a player id, and these files
carry no image at all.

The app used to reach for the CDN's id-keyed pool,
`pool/playersbig/{playerId}.png` — and **that pool is frozen**. Re-probed
2026-12-02 over the season's best hundred: 21 have no file, and of the 79 that
do, 72 were last written in 2024, three in 2022 and four in 2025. Nothing
since. It was serving kits two to four seasons old next to a market and a Kader
showing this season's. The helper that built those URLs is gone; the finding is
written up at the foot of [`cdn.ts`](../src/api/cdn.ts).

The faces now come from the clubs instead — one `teamprofile` response per
club, carrying a current `pim` for every player in it, and eighteen of them
cover the whole Bundesliga. See
[`usePlayerPortraits`](../src/api/hooks/usePlayerPortraits.ts) and
[Spieltag](pages/matchday.md#the-faces-come-from-the-clubs). **The expected
lineups read the same map**, for the same reason: those files name players
without picturing them too.

**No goals, assists or fixture.** Nothing on the Rangliste renders them; the
mapped rows carry zeroes so that one row type serves both sources.

**No ownership.** That is a fact about *your league*, not about the Bundesliga,
and it is resolved separately — see
[the owner badge](pages/matchday.md#the-owner-badge-across-matchdays).

### Freshness, and where the live list still wins

The run rebuilds four times a day (once a night until December 2026). So from
the moment a matchday kicks off until the next run, the newest ranking file is
**behind**: `current.json`
either stops at the previous matchday or holds a partial one with
`complete: false`.

That is why [`usePlayerRanking`](../src/api/hooks/usePlayerRanking.ts) splits
by *time* rather than by preference:

| Selection | Source | Rows |
| --------- | ------ | ---- |
| The matchday being played | Kickbase, live | 25 |
| Any earlier matchday | pointcast | 100 |
| The season | pointcast | 100 |

The season list is the one judgement call. It moves during a matchday too, but
nobody watches a season total move, and a hundred rows with real placements
beats twenty-five rows current to the minute — the footnote under it names the
matchday it runs through, so being a day behind is on screen rather than
implied.

**A settled matchday's points still move**, which is why nothing here is cached
forever. Kimmich's matchday 2 read `253` on 2026-09-07 and `254` a day later,
his season total moving `556` → `557` to match — Kickbase revising a score. The
run rebuilds the whole season for exactly that reason, and the app's
one-hour `staleTime` is what lets a revision reach the screen.

## Match events

**Everybody's scoring actions of a finished matchday, in one file.** Kickbase
serves these only as `playercenter` — one request per player per matchday — so
the run fetches every player who was on the pitch once and publishes the
counts. The [Saison-Wrapped](pages/saison-wrapped.md#the-fan-out) is the
reader; [`usePointcastEvents.ts`](../src/api/hooks/usePointcastEvents.ts) the
mapper.

| | |
| --- | --- |
| `GET /v1/events/index.json` | Which matchdays have a file, and whether each is `final` |
| `GET /v1/events/matchday/{matchday}.json` | One finished matchday |

A matchday still being played, or finished today and not yet through the
next run, is a **404** — the app's cue to fall back to `playercenter` for
that matchday. The app does not read the index: it asks for the matchdays it
needs and takes the 404.

### Response `200`

```json
{
  "apiVersion": "v1",
  "seasonId": "42",
  "matchday": 1,
  "final": true,
  "generatedAt": "2026-12-16T15:24:18Z",
  "eventFields": ["count", "points"],
  "count": 284,
  "players": {
    "32": {
      "teamId": "8",
      "matchId": "11929",
      "points": 142,
      "minutes": 93,
      "started": true,
      "cameOn": false,
      "leftAt": null,
      "events": { "4003": [3, 3], "4111": [2, 30], "4240": [19, -19] }
    }
  }
}
```

| Field | Meaning |
| ----- | ------- |
| `players` | Keyed by player id. **Only players who were on the pitch** — a fielded player missing here did not play |
| `teamId` | The club he played for that day |
| `points` | His Kickbase points for the matchday |
| `minutes` | Computed from event minutes, the first half clocked at 45: usually 0–4 below Kickbase's own, up to ~10 after long stoppages |
| `started`, `cameOn` | Starting eleven, or on from the bench |
| `leftAt` | The minute he was substituted off or sent off; `null` if on at the whistle |
| `events` | `{ "<eti>": [count, points] }` on the **big** scale of `/v4/live/eventtypes` — raw ids, no names, classified by the app's own [catalogue rules](../src/lib/dritteHalbzeit/events.ts) |
| `eventFields` | What the positions of that tuple mean. The app finds `count` by name, since `/v1/` only ever adds fields |
| `final` | `false` while Kickbase may still correct points — the file is rebuilt with every run; `true` from three days after the matchday's last kick-off, and then it never changes |

Read 2026-12-16: matchdays 1–13, all final, 275–285 players and ≈ 93 KB each
(≈ 10 KB over the wire).

### Already cleaned, the same way the app cleans

Reversal pairs are removed and zero-point entries are not counted, so the
per-`eti` points sum to `points` and a count here is what
[`toPlayerMatchBreakdown`](../src/api/hooks/usePlayerMatchEvents.ts) counts off
a raw breakdown.

**Chains are paired once each, in `ei` order.** Kickbase sometimes awards,
withdraws and re-awards one action: A +3, B −3 taking back A, C +3 taking back
B. B pairs with A and C stands. The app's mapper used to drop all three —
every entry that was in *any* zero-sum pair — and so disagreed with Kickbase's
total on about a tenth of player-matchdays this season, by pointcast's count.
It was changed on 2026-12-16 to pair the way the files do.

### Caching

A `final` file is cached for the session; one still inside the correction
window for an hour. One known hole: player `6217` is missing from matchday 1 —
he has changed clubs and Kickbase no longer serves that breakdown.

