# Players

[← API index](README.md)

One player, nine endpoints, all league-scoped. Four of them have an identical
competition-scoped twin under `/v4/competitions/{competitionId}/…`; the
league-scoped spelling is used throughout so the whole detail page caches under
one league key — and because only the league-scoped detail carries `oui`, the
owning manager.

The last four are a different thing from the rest: not a *reading* of a player
but a **mark on him**, the scout list the viewer keeps per league.

| Method | Path | Auth | Used |
| ------ | ---- | ---- | ---- |
| `GET` | [`/v4/leagues/{leagueId}/players/{playerId}`](#get-v4leaguesleagueidplayersplayerid) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/playercenter/{playerId}`](#get-v4leaguesleagueidplayercenterplayerid) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/players/{playerId}/performance`](#get-v4leaguesleagueidplayersplayeridperformance) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/players/{playerId}/marketvalue/{timeframe}`](#get-v4leaguesleagueidplayersplayeridmarketvaluetimeframe) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/players/{playerId}/transferHistory`](#get-v4leaguesleagueidplayersplayeridtransferhistory) | Bearer | yes |
| `GET` | [`/v4/leagues/{leagueId}/scoutedplayers`](#the-scout-list) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/scoutedplayers/{playerId}`](#the-scout-list) | Bearer | yes |
| `DELETE` | [`/v4/leagues/{leagueId}/scoutedplayers/{playerId}`](#the-scout-list) | Bearer | yes |
| `DELETE` | [`/v4/leagues/{leagueId}/scoutedplayers`](#the-scout-list) | Bearer | yes |

> **Note the spelling of the live one**: `playercenter/{playerId}`, with the
> player id *after* a singular segment — not `players/{playerId}/center`. It is
> the same shape as `teamcenter`, and it is the only source of a score while a
> match is being played.

---

## `GET /v4/leagues/{leagueId}/players/{playerId}`

Everything the [player detail page](../pages/player-detail.md) renders on its
first tab — and two things nothing else in the API supplies: **per-matchday
points** and the **lineup-probability tier**.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `playerId` | string | Player id |

### Response `200`

**Zeroed counters are omitted, not sent as `0`.** A player who has not featured
this season carries no `tp`, `ap`, `sec`, `g`, `a`, `y`, `r` or `cs` at all,
while one who has played carries all of them, `0` included. Every counter below
is therefore optional and every consumer defaults it.

#### Identity

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | Player id |
| `ln` | string | **Last name.** Note this endpoint spells it `ln`, not `n` as everywhere else — a real response has `fn`/`ln` and no `n` at all |
| `fn` | string | First name |
| `shn` | number | Squad number |
| `tid` | string | Club id |
| `tn` | string | Club name, spelled out |
| `tim` | string | Club crest, CDN-relative (an SVG) |
| `pim` | string | Player photo, CDN-relative |
| `pos` | number | Position — see [Codes](codes.md#position-pos) |
| `oui` | string | **Owning manager's user id. `"0"` when nobody owns the player** — it is not omitted, so an emptiness test has to check the string, not presence. **Only on the league-scoped endpoint** |
| `uim` · `ua` | string | **?** The owner's avatar, CDN-relative, under two keys |
| `day` | number | The matchday this response is "current" for |

#### Season totals

| Field | Type | Description |
| ----- | ---- | ----------- |
| `tp` | number | Total points this season |
| `ap` | number | Average points per appearance |
| `sec` | number | **Seconds** played this season — not minutes |
| `g` | number | Goals |
| `a` | number | Assists |
| `y` | number | Yellow cards |
| `r` | number | Red cards — straight reds and second yellows together |
| `cs` | number | Clean sheets |
| `pes` | number | **?** Penalties — but **which side of one is unresolved**: it sits beside `cs` in the goalkeeper group, arguing for "saved", while the name argues for "scored". Every player probed had `0`. Deliberately not rendered |

**`y` is on this payload and on no cheaper one.** Probed 2026-12-04: neither
[`/squad`](squad-and-lineup.md#get-v4leaguesleagueidsquad) nor
[`/managers/{id}/squad`](squad-and-lineup.md#get-v4leaguesleagueidmanagersuseridsquad)
nor the [market](market.md) carries a card count, and the
[pointcast](../pointcast.md) file carries none either. So a *"one yellow from a
ban"* warning costs **one `/players/{id}` per player** — eleven requests for an
eleven, and the whole league's worth for a league page. That is why
[Vorglühen](../pages/vorgluehen.md) has no suspension-warning page: the
threshold its plan set was "only if it is on a payload already being fetched",
and it is not.

A player who is *already* suspended is a different question and is free: the
pointcast's `status` reads `suspended` for him, and Kickbase's `st` has a code
for it too — see [Codes](codes.md#availability-st-and-the-entries-of-stl).

#### Market value

| Field | Type | Description |
| ----- | ---- | ----------- |
| `mv` | number | Market value, in € |
| `mvt` | number | Market-value trend — see [Codes](codes.md#market-value-trend-mvt) |
| `tfhmvt` | number | **Change over the last 24 hours**, in €, signed. Named for "twenty-four-hour market-value trend", and confirmed arithmetically: it is the difference between the last two daily points of `/marketvalue/365` |
| `cv` | number | **?** A rounded market value — `59.800.000` against an `mv` of `59.866.450`. What Kickbase rounds it *for* is unknown, and it is never the figure to show. Documented only so it is not mistaken for something else |

#### Availability and lineup probability

| Field | Type | Description |
| ----- | ---- | ----------- |
| `st` | number | Availability — see [Codes](codes.md#availability-st-and-the-entries-of-stl) |
| `stl` | number[] | Additional status codes |
| `stxt` | string | Status text in the request's language, e.g. `"Wadenprobleme – verpasst BMG (H)"`. **Always supplied for a player who is not fit**, which is what makes it the safe fallback for an unrecognised `st` |
| `prob` | number | **The per-player lineup-probability tier, 1..5** — see [Codes](codes.md#lineup-probability-prob) |
| `plpim` | string | The **team's** probable-XI poster, CDN-relative. Not a per-player icon |
| `plpt` | string | Who assessed it — `"Ligainsider"` in practice |
| `plpurl` | string | The provider's logo, CDN-relative |
| `ts` | string | Last update of the assessment, ISO 8601. Ligainsider revises it several times before kick-off, so anything caching a tier should keep it briefly |

#### `ph` — points per matchday

The source of a **settled** per-player, per-matchday score. There is no bulk
equivalent: `/leagues/{id}/players` and `?ids=` are both 404, which is why
[Duel detail](../pages/duel-detail.md#where-the-points-come-from) fans
out one request per player.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `hp` | boolean | **?** Read as "has points" rather than "has played" — see below |
| `p` | number | Points scored. Absent, **not zero**, when there are none |

**Newest first.** `ph[0]` is `day`, the matchday this response is current for,
and the index counts back from there. It is **dense** — a player who missed a
matchday gets `{ hp: false }` rather than being skipped, and so does one whose
club has not kicked off yet — but it is **a window of the last five
matchdays**, not the season: probed 2026-12-17 at matchday 13, every player
carried exactly five entries, 13 back to 9. Anchor on `day`, never on the
array's length. For a whole season use `/performance`, or pointcast's
[event files](../pointcast.md#match-events) for every player at once.

> This was documented as oldest-first until 2026-09-05 and is not. See
> [`matchdayEntry`](../../src/api/hooks/useMatchdayPoints.ts) for the
> measurement and the index that follows from it.

> ### **`ph` is empty for the whole duration of a match.**
>
> Probed live on 2026-09-05 during matchday 2, on players who were on the pitch
> at the time: `ph[0]` — the current matchday's own entry — reads
> `{"hp": false}` with **no `p` key at all**, unchanged across reads minutes
> apart, while the same player's score was climbing 23 → 105 → 110 on
> [the player centre](#get-v4leaguesleagueidplayercenterplayerid). `tp` does not
> move either. So `hp` is closer to "has points" than "has played": a player
> currently playing has `hp: false`.
>
> This is the single fact that had every live page in the app showing `–`. Use
> the player centre while a matchday is being played, and `ph` once it is over.
>
> The two **agree once a matchday is fully settled** — matchday 1 returned `50`
> from both — but *not* at the end of an individual match: a player whose fixture
> had finished while the matchday ran read `-8` on the player centre against
> `-14` here. Which of those to show is not a free choice; see
> [Which one wins](#which-one-wins).

#### `mdsum` — fixtures around the current matchday

The club's fixtures either side of the current matchday — three in practice:
the one just played and the next two. Ordered by matchday.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `day` | number | Matchday number |
| `md` | string | Kick-off, ISO 8601 |
| `t1` · `t2` | string | **Home** and **away** club ids |
| `t1g` · `t2g` | number | Goals. `0` before kick-off, so `mdst` is what says whether they count |
| `t1im` · `t2im` | string | Crests, CDN-relative |
| `mdst` | number | Matchday status — `0` not played, `2` finished |
| `cur` | boolean | True on the competition's current matchday |
| `mdln` | string | Display name, e.g. `"2 Match Day"` |

#### Unknown

`stud`, `smc`, `ismc`, `smdc` (numbers), `sl` (boolean), `opl` (array, empty on
every response observed), `dt` (a timestamp that is neither kick-off nor the
probability update) — all **✗**. `iposl` is **?** "is position locked".

`sl` was once guessed at as *scouted list*. It is **not** — see
[the scout list](#sl-on-the-player-detail-is-not-the-scout-flag).

### Used by

[`usePlayerDetail`](../../src/api/hooks/usePlayer.ts) →
[Player detail](../pages/player-detail.md), and — because it is the only source
of `tfhmvt`, `prob`, `stxt` and `ph` — by four fan-out hooks:
[`useMarketValueChanges`](../../src/api/hooks/useMarketValueChanges.ts),
[`useStartProbabilities`](../../src/api/hooks/useStartProbabilities.ts),
[`useStatusReasons`](../../src/api/hooks/useStatusReasons.ts) and
[`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts). All four share
one cache entry per player, so a manager arriving from their own squad pays for
the overlap once.

---

## `GET /v4/leagues/{leagueId}/playercenter/{playerId}`

One player in **one matchday's match** — and the **only live source of a
score**. Everything else in this API reports a player's matchday points only
after the fact.

Probed live on 2026-09-05 during matchday 2's 15:30 block. The
competition-scoped twin `/v4/competitions/{competitionId}/playercenter/{playerId}`
returns the same payload.

**Auth** Bearer.

### Query parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `dayNumber` | number | The matchday. **Honoured** — verified: `?dayNumber=1` during matchday 2 returned matchday 1's fixture and its score. Omitted, the current matchday is served |
| `seasonId` | string | **The season**, as `sid` on [`/performance`](#get-v4leaguesleagueidplayersplayeridperformance). Undocumented and honoured: `?dayNumber=1&seasonId=34` served the 2025/2026 opener while 2026/2027 was running. Omitted, the running season is served |

> **`seasonId` opens the whole archive**, which is what makes a per-match
> breakdown worth building: every season a player has appeared in resolves, back
> to 2017/2018 in the squad probed. Cross-checked against `/performance`, which
> states an `mi` and a `p` per fixture — season 34, matchday 1 answered
> `mi: 8310, p: 39` from both, so the pair `(seasonId, dayNumber)` addresses
> exactly the fixture a performance row represents.
>
> An out-of-range `dayNumber` is not an error: `?dayNumber=34` mid-season
> returned that fixture with `mst: 0`, no `p` and no events.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` · `n` · `tid` | string | Player id, last name, club id |
| `mi` | number | **The fixture this response is about** — a number here, a string on a fixture list. Worth checking against the match you asked about, since `dayNumber` is the only thing that selected it |
| `md` | string | Kick-off, ISO 8601 |
| `mst` | number | Match status — `0` not started, `2` played to the end, and **in-play values between**: `8` throughout a running match, `1` and `4` also observed. Do not read it as a two-value scale |
| `st` | number | The player's involvement — see [Codes](codes.md#match-involvement-st-on-a-performance-entry) |
| `p` | number | **His points as they stand.** Absent — not `0` — for a player who has accrued nothing, including one on his club's bench in a match under way |
| `mt` · `mtd` | number · string | The minute, and its display string |
| `t1` · `t2` · `t1g` · `t2g` · `t1im` · `t2im` | | The fixture: clubs, goals, crests |
| `k` | number[] | Event codes on the small `ke` scale, as on a performance entry |
| `events` | array | **The score, broken down per scoring action** |

#### `events[]` — one line of the breakdown

| Field | Type | Description |
| ----- | ---- | ----------- |
| `eti` | number | Event **type** id, on the big [`/v4/live/eventtypes`](matches.md#get-v4liveeventtypes) scale — *not* the `ke` scale. This is the join that catalogue exists for |
| `p` | number | Points this action was worth |
| `ke` | number | The small-scale kind — on the structural events, **and on the scoring entries that are also match events**: goals, own goals, cards, saved penalties, substitutions. See [below](#ei-is-one-clock-for-the-whole-matchday-and-ke-rides-on-the-big-events) |
| `mt` | number | The minute |
| `ddp` | object | Template data for the sub-line, e.g. `{ "goalBy": "Schick" }` |
| `ddi` | string | Which template — the key into `dds` on `/v4/live/eventtypes`. Observed `"100"` on a goal, resolving against that object |
| `ei` | string | This entry's own id — **one global, time-ordered sequence across every match**, not a per-match counter. See [below](#ei-is-one-clock-for-the-whole-matchday-and-ke-rides-on-the-big-events) |
| `cei` | string | **The `ei` this entry takes back** — see below |
| `att` | number | **The attribution phase** — *when Kickbase decided the entry*, not when it happened. `0` in play, `1` during the match, `2` **at the final whistle**, `3` after it; absent on structural entries. See below |

> **`att` says when Kickbase decided an entry, not when it happened.** Read as
> a revision counter until 2026-09-20, on the observation that its non-zero
> values cluster on the reversal pairs below. Half right — `1` and `3` do land
> there, because a revision pass is exactly when a takeback is appended — but
> the cluster is a consequence rather than the meaning, and reading it that way
> missed `2` altogether. Over all 129 entries of the settled match above:
>
> | `att` | What it is | n | Is `mt` a real minute? |
> | ----- | ---------- | - | ---------------------- |
> | *absent* | Structural — all `p: 0`, all `eti ≤ 0`, six of eight carry a `ke` | 8 | yes |
> | `0` | In play, credited as it happened | 109 | yes |
> | `1` | Decided **during** the match | 6 | yes — the minute of the action decided |
> | `2` | Awarded **at the final whistle** | 2 | **no** — `mt: 96` is the whistle |
> | `3` | Decided **after** the whistle | 4 | yes — the minute of the action decided |
>
> **`2` is the one that changes what may be drawn.** Its `mt` is the whistle, so
> in a newest-first list those entries sort above the 94th-minute goal that is
> the actual headline. The
> [breakdown dialog](../pages/player-detail.md#full-time-awards-come-out-of-the-timeline)
> lifts them out of the timeline into a block of their own. Two were observed,
> both the fixture's own awards: `eti 4270` *Minuten gespielt* (+10) and
> `eti 4267` *Spiel verloren* (−15). `eti 4264` *Spiel gewonnen* is in the
> catalogue and has **never been observed** (**?**), and a clean-sheet award is
> a plausible fourth member that has not been seen either — so the set is
> treated as open, not closed.
>
> **`1` and `3` are not all takebacks.** Five of those ten survive the `cei`
> netting, and what survives is a real action *credited late* — a Shot Assist at
> 27′ granted mid-match, a Contest won at 70′ granted after the whistle. Their
> minute is genuine, so they stay in the timeline and are marked rather than
> moved.
>
> **?** on the labels, not the grouping: one player, one match. That `2` is
> end-of-match is as certain as a two-entry sample gets; whether `1` and `3`
> split on the whistle exactly rests on six entries and four.

> **Kickbase re-scores by appending a reversal, not by editing.** When it
> re-classifies an action it leaves the original entry alone and adds a new one
> that repeats the `eti` with the sign of `p` flipped, pointing `cei` at the
> entry it cancels. Measured on a settled match: five such pairs, every one an
> exact negation, the ten members summing to zero.
>
> Read raw, a breakdown therefore says *Ball intercepted +5* and *Ball
> intercepted −5* a line apart — Kickbase's revision history rather than an
> account of the match. Netting the pairs out is safe precisely because they
> negate exactly: 129 raw entries became 111 rows still summing to the stated
> total. [`toPlayerMatchBreakdown`](../../src/api/hooks/usePlayerMatchEvents.ts)
> does it, and only for pairs that cancel to the point.

**The breakdown is complete**, not a selection: the `p` values sum **exactly**
to the payload's own `p` — 129 entries totalling 239 against a stated `p: 239`
during the matchday, and 131 totalling 238 against `238` once it had settled.
So "why did he score 238?" has an answer with no remainder row and no rounding
to explain, which is what the
[player page's match breakdown](../pages/player-detail.md#the-match-breakdown)
draws.

**Every scoring event resolves against the catalogue.** All 121 of them in the
probed match; only the negative structural ids miss, and those all carry
`p: 0`. A player who came on and scored nothing has a payload of *nothing but*
that structure — seven entries, all zero — which is a real case and not an
error.

**Any player, owned or not.** The match's scorer, whom nobody in the probed
league owned, answered `p: 180` with 45 breakdown entries. That is what makes it
usable for the [match lineup](../pages/match-detail.md), where most of the
twenty-two belong to nobody.

> **Negative `eti` are the match's own structure**, not the player's doing —
> kick-off, the halves, added time, full time — and they are the one place the
> two event scales meet: they carry a `ke` on the small scale alongside, which is
> what identified those codes. See
> [Match-level `ke`](codes.md#match-level-ke-pi-0).
>
> **Resolve them by `ke`, not by looking `eti` up.** The catalogue is an
> incomplete index of the negatives: it names `-17` as the end of the second
> half, but the real full-time event carried `eti: -12`, which is not in the
> catalogue at all. A lookup miss there means the catalogue is short, not that
> the event is unknown.

### `ei` is one clock for the whole matchday, and `ke` rides on the big events

Probed **2026-12-11** against a settled matchday 12 — five players in four
matches spread over three days (Friday 20:30, Saturday 15:30 and 18:30,
Sunday 17:30), five reads:

| Player | Match | Kick-off (UTC) | `ei` range |
| ------ | ----- | -------------- | ---------- |
| Olise, Ito | `12235` | Fri 19:30 | `23132188` – `23146912`, one revision at `23273752` |
| Rönnow | `12217` | Sat 14:30 | `23160976` – `23207173` |
| Friedl | `12223` | Sat 17:30 | `23191660` – `23213239` |
| Undav | `12211` | Sun 16:30 | `23243068` – `23261200` |

- **`ei` is a global sequence**, the order Kickbase wrote the entries in. Each
  match's ids sit in their own band, the bands follow kick-off, two matches
  playing at once interleave, and **the structural entries of one match carry
  the same `ei` on every player in it** — kick-off `23136892` and full time
  `23144506` on both Olise and Ito. Within a match the in-play (`att: 0`)
  entries follow the minute with one inversion in roughly a hundred. So
  sorting on `ei` orders a Saturday's parallel matches with no kick-off
  arithmetic, and a revision credited after the whistle sorts where it moved
  the score. The [duel's live log](../pages/duel-detail.md#live) is ordered on
  it.
- **`ke` is not only on the structure.** The entries that are also match
  events carry the small-scale code beside their `eti`:

  | `ke` | `eti` | `p` | Entry |
  | ---- | ----- | --- | ----- |
  | `1` | `4288` · `4294` | +90 · +80 | Goal (Midfielder), Goal (Striker) |
  | `2` | `4168` | −60 | Own goal |
  | `4` | `4234` | −10 | Yellow card |
  | `7` | `4174` | +100 | Penalty saved (GK) |
  | `8` | `-1` | 0 | Substituted on (*Eingewechselt*), preceded by an `eti: 0` entry in the same minute |
  | `9` | `-2` | 0 | Substituted off (*Ausgewechselt*) |
  | `13` | `-12` | 0 | Full time |

  `-7` *Auf Bank* and `-8` *Von Anfang an gespielt* carry no `ke`. An assist
  (`ke` 3) and the red cards (`5`, `6`) were not in the sample (**?**); the app
  falls back to their `eti` for those.
- **Substitutions and the whistle are in this payload.** No match feed is
  needed to say who went off when, or when a match ended — and the awards
  (`att: 2`) are written *after* the full-time entry, a few ids later.
- **A goal conceded is booked at the scorer's minute.** Rönnow's two
  `eti 4282`/`4249` entries (−5 each) sit at minutes 16 and 91, the minutes
  the opposing goals were scored; Friedl's own goal at 28 has his
  goal-conceded at 28 too.
- The response carries a key **`mc`** not documented before (**✗**, unread).

### Reading it as a live feed

This is the **only** source of fine-grained actions during a match — see
[Matches](matches.md#there-is-no-live-player-event-endpoint) — and
[the full-screen pitch's ticker](../pages/match-detail.md#the-event-stream)
reads it as a stream rather than as a report. Three properties of the payload
are what make that possible:

- **Entries are appended, never edited.** Established by the reversal
  behaviour documented above: when Kickbase re-classifies an action it adds a
  new entry pointing `cei` at the old one rather than changing it. So an
  action, once served, keeps its `ei` and its `p` for the rest of the match.
- **`ei` is stable and unique within the match**, which makes a diff possible:
  poll, subtract the ids seen last time, and what is left is what happened
  since. The app keys on `<playerId>:<ei>` — `ei` has only ever been observed
  unique across the whole fixture, and scoping it to the player costs nothing
  and cannot collide.
- **The whole match is in every response.** A read in the 70th minute carries
  everything since kick-off, not a delta, so a consumer has to establish its
  own baseline. The ticker's first payload is a *seed*: recorded, not
  announced.

**Nothing here has been diffed across a live poll yet.** The properties above
are inferences from payloads captured in
[`test-data/live-points`](../../test-data/live-points/README.md) and from the
verified reversal behaviour — sound ones, and still inferences. What has not
been watched is the *arrival*: whether a batch of actions lands on the tick
after they happen, how far Kickbase's scoring lags the ball, and whether a
reversal can arrive in the same payload as the entry it cancels. The next live
matchday settles all three; until then the ticker's ten-second resolution is a
ceiling, not a measurement.

### Which one wins

`p` here is a **running tally, and it is never reconciled to the settled
score.** A player whose fixture had already finished read `-8` here against
`-14` in `ph`, `tp` and `/performance` alike.

Three sources against one looks decisive and is not, because **Kickbase is
still counting the `-8`**: the manager totals in the standings sum these
tallies exactly — 291 against a published `mdp` of 291, and again 430 against
430 twenty minutes later. So during a matchday this *is* the official number,
and a page showing the settled score instead disagrees with the app it is
mirroring.

The rule that follows, and what
[`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) implements:

| Matchday | Source | Why |
| -------- | ------ | --- |
| Any fixture still to come or in play | **this endpoint** | it is what the standings are summing |
| Every fixture finished | **`ph`** | the reconciled score, and the two agree by then — matchday 1 returned `50` from both |

The switch is by **matchday**, not by match: a fixture that finishes early still
contributes its running tally to a total that is still moving.

`p` also moves in **both directions** while a match runs — 48 → 51 → 49 over six
minutes — so nothing may assume it only climbs.

### On a closed matchday the breakdown is complete

Probed 2026-12-03 against matchday 11, over the 43 players three squads held:
for **every one of them**, the `events[]` summed to exactly the payload's own
`p`, and every `eti` resolved against the
[catalogue](matches.md#get-v4liveeventtypes) except the structural negative ids
and `0`. So "why did he score 253?" has an answer with no remainder row, and
[Dritte Halbzeit](../pages/dritte-halbzeit.md) can price a category — *what did
the lost balls cost* — as cheaply as it counts one.

Titles seen on that one matchday, with counts: Possession lost 224, Pass final
Third 106, Forward zone pass 105, Goal conceded 37, Tackle won 19, Foul 15,
Shot Assist 15, Corner won 14, Shot saved (GK) 8, Offside 4, Hand Ball 2,
Yellow Card 2, Mistake before Goal 2, Big Chance Created 2, Penalty scored 1,
Big Chance missed 1, Goal 2. The catalogue also lists *Deadly Pass*, *Penalty
saved (GK)*, *Penalty missed*, *Penalty conceded*, *Penalty won*, *Red Card*,
*2nd Yellow*, *Post*, *Own goal*, *Bonus: long range* and *Cleared on the Line*,
none of which that matchday produced — so anything reading them has to tolerate
zero.

(Those titles are English because the probe sent no `Accept-Language`; the app
sends `de-DE` and gets German. See
[the catalogue](matches.md#get-v4liveeventtypes).)

43 requests at six in parallel finished in **half a second** with no
throttling, which is where Dritte Halbzeit's
[concurrency limit](../../src/lib/limiter.ts) comes from.

### Used by

[`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) → the
[squad's live view](../pages/squad.md#live-tab),
[Duel detail](../pages/duel-detail.md) and
[Match detail](../pages/match-detail.md), polled every **ten seconds** for
players whose own match is under way.

[`useSeasonWrappedData`](../../src/api/hooks/useSeasonWrapped.ts) → the
[Saison-Wrapped](../pages/saison-wrapped.md): every **fielded** player of
every matchday up to the cutoff, ≈ `11·M·X` requests and the largest fan-out in
the app. Checked against `/performance` and the match feed first: neither has
fouls, passes, the woodwork or missed chances. Same keys as the report, so a
matchday whose report was opened costs nothing.

[`useDuelLiveEvents`](../../src/api/hooks/useDuelLiveEvents.ts) → the
[duel's Live tab](../pages/duel-detail.md#live): both elevens, polled at the
same rate **only while that tab is open** — the rest of the duel page reads
points from the matchday snapshot and never asks this endpoint. Same cache
key, so the breakdown a row opens costs nothing.

The two squad-shaped pages mostly do **not** reach it: the same running tally
arrives per-squad on
[`teamcenter`](squad-and-lineup.md#get-v4leaguesleagueidusersuseridteamcenter),
which they fetch anyway, so they spend one request per manager where this would
be one per player. The match lineup has no such shortcut and uses this directly.

---

## `GET /v4/leagues/{leagueId}/players/{playerId}/performance`

Every season the player has appeared in, each with **one entry per fixture of
their club's season** — played or not. The only source of per-match detail:
minutes, the events that happened, and whether they started, came on or sat
out.

Identical byte-for-byte to the competition-scoped
`/v4/competitions/{competitionId}/players/{playerId}/performance`.

**Auth** Bearer.

### Response `200`

`it[]` — one season, **oldest first**:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `sid` | string | Season id, e.g. `"42"`. Unique, and what a picker should key on |
| `ti` | string | Season label, e.g. `"2026/2027"` |
| `n` | string | Competition name, e.g. `"Bundesliga"` |
| `ph` | array | Every fixture of the player's club that season, ascending by matchday |

**The club is the club they were at that season**, so a player who moved has
another side's fixtures in the earlier entries.

#### `ph[]` — one fixture

| Field | Type | Description |
| ----- | ---- | ----------- |
| `mi` | string | Match id |
| `day` | number | Matchday number |
| `md` | string | Kick-off, ISO 8601 |
| `t1` · `t2` | string | **Home** and **away** club ids |
| `t1g` · `t2g` | number | Goals — absent until the match is played |
| `t1im` · `t2im` | string | Crests, CDN-relative |
| `pt` | string | The player's **own** club for this match — `t1` or `t2`. **Only present when they played**; for a match they sat out, which side they were on has to be inferred from the season's other entries |
| `p` | number | Points scored. **Absent — not `0` — for any match the player did not appear in**, which is what separates "played and scored nothing" from "did not play" |
| `mp` | string | Minutes played, as a string with a trailing apostrophe: `"96'"`. Reaches past 90 because stoppage time counts. `"0'"` for a non-appearance, absent entirely for a fixture still to come |
| `k` | number[] | Events — see [Codes](codes.md#match-events-k-and-ke). **Repeats**: two assists arrive as `[3, 3]` |
| `st` | number | The player's involvement — see [Codes](codes.md#match-involvement-st-on-a-performance-entry) |
| `mdst` | number | Matchday status — `0` not played, `2` finished |
| `cur` | boolean | True on the competition's current matchday |
| `tp` · `ap` · `asp` | number | Season points, average and seconds played **to date**, i.e. after this match |
| `mdsn` | string | Short matchday label, e.g. `"#1"` |

### Points by opponent, across seasons, from one request

`t1`, `t2` and `pt` together name the **opposition** of every fixture in the
player's career, and `p` says what he scored in it — so a record against one
club is a fold over this response and costs nothing else. Probed 2026-12-04 on
Grifo (`118`): twelve seasons, 34 entries each, 100 kB, and his average against
club `24` came out of eight meetings.

Two things have to be handled or the fold lies:

- **`pt` is absent for a match the player sat out**, so those entries carry no
  side and must be skipped rather than guessed. They have no `p` either, which
  is the same skip.
- **The club in `t1`/`t2` is the club as it was that season.** A side that was
  promoted, renamed or relegated keeps the id, so a two-meeting "record" is a
  record of two meetings and nothing more — which is why
  [Vorglühen](../pages/vorgluehen.md)'s *Angstgegner* needs three before it
  will say anything.

It is **one request per player**, which is the constraint that shapes the page:
affordable for the reader's own eleven, not for a league's worth of squads.

### Used by

[`usePlayerPerformance`](../../src/api/hooks/usePlayer.ts) →
[Player detail](../pages/player-detail.md).

[`useVorgluehenData`](../../src/api/hooks/useVorgluehen.ts) →
[Vorglühen](../pages/vorgluehen.md), for the reader's eleven only.

---

## `GET /v4/leagues/{leagueId}/players/{playerId}/marketvalue/{timeframe}`

Daily market values, plus what the owning manager paid.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `playerId` | string | Player id |
| `timeframe` | number | Days of history. **See the warning** |

> **`timeframe` is not a free parameter — only `365` returns anything.**
> The published spec declares it as "92 or 365 — 3 Months or 1 Year". Probed
> live, every value other than 365 — including 92, and 1, 7, 30, 90, 180, 366,
> 1000, and 0…6 read as an enum — answers `200` with an **empty `it` and zeroed
> metadata**, which is easy to mistake for "this player has no history".
>
> The shorter windows the UI offers are therefore **sliced client-side** out of
> the one response. Either the spec is stale or 92 was withdrawn; nothing has
> separated the two.

The path segment is spelled **`marketvalue`**, lower case. The spec lists both
`marketValue` and `marketvalue` as separate operations, which is an artefact of
the collection it was generated from — the app uses the lower-case spelling and
it resolves.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `it` | array | Daily values, **oldest first, no gaps**. Empty for any window but 365 |
| `trp` | number | **What the current owner paid**, in €. `0` when nobody owns the player |
| `prlo` | number | Profit or loss for the owner, in €. Exactly `mv − trp` |
| `lmv` | number | Lowest value in the returned window, in € — **see below** |
| `hmv` | number | Highest value in the returned window, in € |
| `iso` | boolean | True when the signed-in user is the owner. Absent when nobody owns them |
| `idp` | boolean | **?** "Is default player" — handed out when a manager joined rather than bought. Inferred, and it lines up on every player checked: true for exactly those whose transfer history is a single `GRANTED` entry, false for real purchases and unowned players |
| `sprmv` | object | **?** A sponsor block — `{ url, lf, durl }`: a `go.kickbase.com` link and two CDN-relative logos, light and dark. Not rendered |

#### `it[]`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `dt` | number | **Days since the Unix epoch, not a timestamp** — `20698` is 2026-09-02. Whole days in UTC, so `dt × 86_400_000` reconstructs the date |
| `mv` | number | Market value that day, in €. **`0` before the player entered the competition** |

**`lmv` can be `0`, and often is**: days before the player entered the
competition are still returned carrying `mv: 0`, and `lmv` is the plain minimum
over all of them. A meaningful low has to ignore those — see
`marketValueExtremes` in [`models.ts`](../../src/api/models.ts).

**`trp` is not always a price anybody paid.** For a player handed out at league
start (`idp`), Kickbase books the basis at the market value of the day and
`prlo` stays `0`; the UI has to say "Startkader" rather than quote it as a
purchase. `trp` here is nonetheless the *right* source for a purchase price —
the `trp` on a [transfer-history](#get-v4leaguesleagueidplayersplayeridtransferhistory)
entry is `0` for anything but a real buy.

### Used by

[`usePlayerMarketValue`](../../src/api/hooks/usePlayer.ts) →
[Player detail](../pages/player-detail.md). One cache entry serves all four UI
windows.

[`useSeasonWrappedData`](../../src/api/hooks/useSeasonWrapped.ts) → the
[Saison-Wrapped](../pages/saison-wrapped.md), once per player bought this
season, for the value on the purchase date (*Überzahlungen*).

---

## `GET /v4/leagues/{leagueId}/players/{playerId}/transferHistory`

Who has owned the player **in this league**, oldest first. The whole chain in
one response — a buy, a sale back to Kickbase, a manager leaving and dropping
their squad, all of it.

**There is no season parameter and no season field**, and `seasonId` is ignored
(see below). Whether entries survive a season change is **untested** (**?**):
both probed leagues were founded inside the running season, so their whole
history is this season's. The app does not wait to find out — the
[player page](../pages/player-detail.md#the-season-cut-and-why-it-is-1-july)
cuts the mapped list at the 1 July before the current season's first kick-off,
which is a no-op for a league like these and the right answer for one that has
been going a while.

**Auth** Bearer. Note the **camelCase path segment** — `transferHistory`.

Re-probed on 2026-09-08 across two leagues, and cross-checked entry by entry
against the [activity feed](leagues.md#get-v4leaguesleagueidactivitiesfeed)'s
`t: 15` transfers, which name the direction and the parties outright. That
comparison corrected two things this page had wrong; both are called out below.

### Query parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `start` | number | **A page index, not an offset.** `start=1` answers `{"it": []}` for a three-entry history, so it counts pages and not entries; the page size is therefore at least 3 and has not been pinned down. `start=0` and a non-numeric value both serve the whole list, which is what the app relies on by omitting it |

`max` and `seasonId` are **not** honoured — both were accepted and ignored,
whole list returned.

### Response `200`

`it[]` — one **ownership event**, not a purchase:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `t` | number | What kind of event — see [Codes](codes.md#transfer-type-t) |
| `u` | string | The manager who **received** the player. **Absent whenever nobody did** — a `RELEASED` entry, and equally a sale back to Kickbase. See below |
| `unm` | string | The manager's display name |
| `uim` | string | The manager's avatar, CDN-relative. **Usually absent** — one manager in five carried it across the leagues probed, so anything drawing faces has to fall back to the [standings](leagues.md#get-v4leaguesleagueidranking) |
| `dt` | string | When it happened, ISO 8601 |
| `trp` | number | The fee, in €. `0` on `GRANTED` and `RELEASED`, **a real figure on both directions of a sale** |

Empty `it` for a player nobody has ever owned — **and for an unknown player
id**, which is not an error either, so an empty history cannot be read as
proof the player exists.

> ### The type does not say which way the money went. `u` does.
>
> `t: 2` is stamped on **both halves of a deal**. With a `u` a manager took the
> player on for `trp`; *without* one the owner sold them back to Kickbase for
> `trp`. This page previously called `2` "bought" and said `trp` was `0` for
> anything but a buy — both wrong, and the second one materially: a sale
> carries the full sale price.
>
> Measured on Güther (`13629`), granted to *yo-yo* and then sold:
>
> ```json
> [{ "u": "4477454", "unm": "yo-yo", "dt": "2026-09-02T18:24:13Z", "trp": 0, "t": 0 },
>  { "dt": "2026-09-05T09:43:02Z", "trp": 2369292, "t": 2 }]
> ```
>
> The feed's own entry for that second line reads
> `{"t": 15, "data": {"t": 2, "slr": "yo-yo", "trp": 2369292}}` — a sale, the
> same seller, the same fee to the euro. Every `u`-less `2` in both leagues
> paired with a feed sale this way.

> ### The seller is never named — it is the previous entry's owner.
>
> An entry says who received the player and nothing else, so *who gave them up*
> only exists as the state the earlier entries leave behind. Reading the list
> as a fold, carrying the current holder forward, is what recovers it — and it
> is also the only way to tell a purchase **off Kickbase's market** from one
> **out of a manager's squad**, which the payload does not distinguish.
>
> Maksimovic (`9776`) is the case that makes the difference visible:
>
> ```json
> [{ "u": "4169134", "unm": "aufderLauer", "dt": "2026-09-02T19:32:28Z", "trp": 0, "t": 0 },
>  { "dt": "2026-09-02T19:33:23Z", "trp": 0, "t": 3 },
>  { "u": "4477454", "unm": "yo-yo", "dt": "2026-09-05T19:43:38Z", "trp": 3342526, "t": 2 }]
> ```
>
> *yo-yo* did not buy him from *aufderLauer*: the release three days earlier had
> already put him back on the market. Only the fold gets that right.
>
> **What a manager-to-manager sale looks like is still unproven** (**?**) — one
> entry naming the buyer, or a sale followed by a purchase. Neither league
> produced one, and forcing one costs a listing's full run. The fold names the
> right seller under both readings, because under both the holder before the buy
> is the manager who had them.

**`trp` here is still not the current owner's purchase price.** A squad dealt
out at league start is a single `GRANTED` entry with `trp: 0`, so the figure the
owner panel quotes comes from
[`/marketvalue`'s `trp`](#get-v4leaguesleagueidplayersplayeridmarketvaluetimeframe)
instead. What this endpoint has that `/marketvalue` does not is every deal
*before* the current one.

### Used by

[`useOwnership`](../../src/api/hooks/usePlayer.ts) for the current owner, and
[`usePlayerTransfers`](../../src/api/hooks/usePlayer.ts) for the whole chain →
[Player detail](../pages/player-detail.md#transfers). One cache entry serves
both.

---

## The scout list

**The players this account has marked in one league** — Kickbase's own
wishlist, and the thing the app calls *Scoutliste*. Four paths, one list:

| Method | Path | Does | Used |
| ------ | ---- | ---- | ---- |
| `GET` | `/v4/leagues/{leagueId}/scoutedplayers` | Reads the list | yes |
| `POST` | `/v4/leagues/{leagueId}/scoutedplayers/{playerId}` | Marks one player. **No body** | yes |
| `DELETE` | `/v4/leagues/{leagueId}/scoutedplayers/{playerId}` | Takes the mark off | yes |
| `DELETE` | `/v4/leagues/{leagueId}/scoutedplayers` | **Clears the whole list** | yes |

**Auth** Bearer on all four.

**Note the spelling.** `scoutedplayers`, all lower case, where its neighbour
`transferHistory` is camel-cased. The list is scoped to the **league**, not to
the account: the same player marked in two leagues is two entries, which is why
the query key hangs under the league.

The bulk `DELETE` empties the list in one request with nothing to undo it, so
it went uncalled until there was a screen that could ask for it safely. The
market page's [Scouting view](../pages/market.md#emptying-the-whole-list) is
that screen, and it asks behind a two-second hold.

> **Probed live on 2026-12-07.** This section used to say the response was
> unknown — the published spec declares all four paths and documents none of
> them, with empty schemas and Apidog's auto-generated prose. It was read off a
> real account instead: the list was captured empty, players were marked in a
> known sequence, every field below was observed, and the list was emptied
> again afterwards.

### `GET` — the list

```json
{
  "it": [
    {
      "pi": "2015",
      "tid": "29",
      "n": "Obermair",
      "st": 2,
      "pos": 3,
      "mv": 11253146.0,
      "onm": "Marvin",
      "iotm": false,
      "pim": "content/file/0d9820e6e0904252b629770883bf6ed2.png"
    }
  ]
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `pi` | string | **Player id** — spelled `pi`, not the `i` most of this API uses |
| `n` | string | Last name. There is no first name on this payload |
| `tid` | string | Club id |
| `st` | number | Availability — 0 fit, otherwise injured / suspended / away |
| `pos` | number | Position code |
| `mv` | number | Market value in €, as a **float** |
| `onm` | string | **Owner's display name**, or the literal `Kickbase` when nobody owns him |
| `iotm` | boolean | **Is he on the transfer market right now** |
| `pim` | string | Portrait, CDN-relative |

An empty list is `{"it":[]}`, not a 404.

#### `onm` and `iotm` are two different questions

`iotm` says **listed**, not **unowned**. All four combinations occur and they
are four different situations to a buyer:

| `onm` | `iotm` | What it is |
| ----- | ------ | ---------- |
| `Kickbase` | `true` | On Kickbase's own market, with a clock |
| `Kickbase` | `false` | Free agent — nobody owns him, nobody has listed him |
| a manager | `true` | That manager is selling him |
| a manager | `false` | That manager owns him and is not selling |

There is **no owner id**, only the name, so putting a face on a row means
matching the name against the standings — what the
[scout list](../pages/market.md#the-scout-list--scouting) does.

#### No price, no expiry — and no date of any kind

The payload carries neither what a listed player is going for nor when his
listing ends. Both are on the **market response**, which any page showing this
list has already fetched, so the app joins them rather than asking again.

More consequentially there is **no timestamp anywhere on this endpoint** —
not on the list, not on the writes, no "scouted at", no market value as of
the mark. So a *market-value change since the player was scouted* cannot be
computed from this API: there is no instant to measure from. The
[`marketvalue/{timeframe}`](#get-v4leaguesleagueidplayersplayeridmarketvaluetimeframe)
history would supply the other half, and the half that is missing is the one
that cannot be invented.

#### The order is newest-first, and it is the only date there is

Verified rather than assumed, because a sort in the app is named after it:

- marked `1996`, then `2522`, then `54`, then `2015`, each a few seconds apart;
- the list came back `2015`, `54`, `1996`, `2522`.

`54` is a lower id than `1996` and still sorts after `2015` — so this is not an
id sort. A second run confirmed it directly: `3450` marked, then `157` five
seconds later, and `157` came back first. The only tie-break ever seen is
**player id ascending among marks made inside the same second** (`1996` before
`2522`, both marked in the same request batch).

That order is what the app's *Zuletzt hinzugefügt* ordering is: it is not
sorting by a date, it is leaving the response alone.

### The writes

Both answer **`200`** with an empty object `{}`:

| Call | Answer |
| ---- | ------ |
| `POST` a player not on the list | `200 {}` — he is now on it |
| `POST` a player **already** on the list | `200 {}`, a no-op — not a `409` |
| `DELETE` a player on the list | `200 {}` — he is off it |
| `DELETE` a player **not** on the list | `200 {}`, a no-op |
| `DELETE` the whole collection | `200 {}` — the list is empty afterwards |
| `DELETE` the collection when already empty | `200 {}`, a no-op |

Nothing reads the response, which is why: any 2xx is success, the list is
re-read afterwards, and both verbs are idempotent.

### `sl` on the player detail is **not** the scout flag

The [detail response](#get-v4leaguesleagueidplayersplayerid) carries
a boolean `sl`, and this reference previously suggested it might mean *scouted
list* and be worth a probe. **It was probed and it is not that**: six players
who were definitively *not* on the list all carried `sl: true`, alongside a
player who was. Whatever `sl` is, it is not this, and a row must not draw its
scout mark from it.

### Used by

[`useScoutedPlayers`](../../src/api/hooks/useScoutedPlayers.ts) — the list, as
rows — `useScoutedSet`, the same entry as a set of ids, and `useScoutPlayer`,
the toggle's write. Drawn by the
[player page](../pages/player-detail.md#the-scout-toggle)'s chip, by every
[market](../pages/market.md#the-scout-mark) row, and in full by the market
page's [Scouting view](../pages/market.md#the-scout-list--scouting).

---

## The competition-scoped twins

| League-scoped | Competition-scoped | Difference |
| ------------- | ------------------ | ---------- |
| `/leagues/{id}/players/{pid}` | `/competitions/{cid}/players/{pid}` | **The competition one has no `oui`** — no ownership outside a league |
| `…/performance` | `/competitions/{cid}/players/{pid}/performance` | None; identical byte-for-byte |
| `…/marketvalue/{n}` | `/competitions/{cid}/players/{pid}/marketvalue/{n}` | **?** Presumably no `trp`/`prlo`/`iso`; not probed |

There is no competition-scoped transfer history — ownership is a league
concept. The spec also lists
`GET /v4/competitions/{competitionId}/playercenter/{playerId}`, which has not
been probed (**✗**).
