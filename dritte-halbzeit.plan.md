# Dritte Halbzeit — implementation plan

A "Spotify Wrapped" for one closed matchday of a league: a dedicated page with
the usual matchday picker, a start button, and a story of up to ~10 swipeable
pages mixing the viewer's own matchday with league-wide rankings and awards.

Nothing is implemented yet. This file is the hand-over: what was decided, what
the API was verified to deliver (probed live on 2026-12-03), and what to build.
Delete it when the feature is done (`/finalize-feature` does that).

## Decided with Andreas

- **Name: "Dritte Halbzeit"** — drawer entry, page heading, feed row.
- **Own page**, matchday chosen in the header with the existing
  [MatchdayPicker](src/components/MatchdayPicker.tsx), selection in `?day=`
  like Matchday and Duels.
- **A dedicated button starts the report.** Nothing is fetched before the tap;
  the tap fetches everything, computes the insights, then plays the story.
- **Only closed matchdays.** For a live or upcoming matchday the button is
  disabled with a line saying when it becomes available.
- **Up to ~10 pages, as many as the data gives.** A page without enough data
  is dropped, never shown empty.
- **Activity feed:** every "Spieltag N ist beendet" row (feed type `17`) gets a
  companion row that opens the report for that matchday directly.
- Insights for the viewer *and* for the league.

## Suggested shape

- Route `/leagues/:leagueId/dritte-halbzeit?day=N`, lazy-loaded like the other
  pages ([router.tsx](src/routes/router.tsx), [lazyPages.tsx](src/routes/lazyPages.tsx)),
  plus a drawer entry. `&play=1` starts the report at once — that is what the
  feed row links to.
- **Closed** = every fixture of the matchday has `st: 2`, i.e. the existing
  `matchdayState(...) === 'finished'` from [models.ts](src/api/models.ts).
  Scores are frozen at the final whistle (see below), so there is no need to
  wait for Kickbase's Monday scoring run. Do **not** use `lfmd` from `/ranking`
  — see the findings.
- Three layers, kept apart so the middle one is unit-testable:
  1. `useDritteHalbzeitData(leagueId, day, enabled)` — the fan-out below, via
     `useQueries`, `enabled` only after the button was tapped, reporting
     progress (`done / total`) for a loading screen. A closed matchday never
     changes: `staleTime: Infinity`, long `gcTime`.
  2. `buildReport(raw, viewerId): ReportPage[]` in `src/lib/` — pure. One
     builder per page, each returning `null` when its data is too thin. Tests
     next to it, like [mergeFlips.test.ts](src/api/mergeFlips.test.ts).
  3. The story player — full-height pages, progress segments on top, tap
     right/left and swipe to move, keyboard arrows on desktop, close button,
     "Nochmal" on the last page. No auto-advance. CSS transitions only, no new
     dependency; [useCountUp](src/components/matchday/useCountUp.ts) already
     exists for the numbers. Use the `frontend-design` skill for the look: this
     page is allowed to be louder than the rest of the app.
- Reuse, do not rebuild:
  [useMatchdaySquad](src/api/hooks/useMatchdaySquad.ts) (`mapMatchdaySquad`),
  [usePlayerMatchEvents](src/api/hooks/usePlayerMatchEvents.ts)
  (`toPlayerMatchBreakdown` nets the reversal pairs, `useEventTypeNames` loads
  the catalogue), [useDuels](src/api/hooks/useDuels.ts)
  (`rankingDayQueryOptions`), [usePlayerRanking](src/api/hooks/usePlayerRanking.ts)
  (pointcast), [lineup.ts](src/lib/lineup.ts) (`FORMATIONS`,
  `PENALTY_PER_EMPTY_SLOT`), [useActivities](src/api/hooks/useActivities.ts).

## The fetch plan

For matchday `N` in a league of `M` managers. All `GET`, all read-only.

| # | Request | Count | Gives |
| - | ------- | ----- | ----- |
| 1 | `/v4/competitions/1/matchdays` (cached already) | 1 | Closed check, first kick-off of `N` |
| 2 | `/v4/leagues/{l}/ranking?dayNumber=N` and `…=N-1` | 2 | Per manager: `mdp`, `mdpl`, `sp`, `spl`, `tv`; duel pairing in duel leagues |
| 3 | `/v4/leagues/{l}/users/{u}/teamcenter?dayNumber=N` and `…=N-1` | 2·M | Squad and lineup of each manager on both matchdays, with points per player |
| 4 | `/v4/leagues/{l}/playercenter/{p}?dayNumber=N` | ≈ 15·M | Every scoring action of every squad player (and of the few players sold since `N-1`) |
| 5 | `/v4/leagues/{l}/players/{p}/marketvalue/92` (or `/365` for a matchday older than 92 days) | ≈ 15·M | Each player's market value at kick-off |
| 6 | `/v4/leagues/{l}/activitiesFeed?filter=15&max=…` | 1+ | Transfer fees |
| 7 | pointcast `/v1/rankings/matchday/N.json` | 1 | All Bundesliga scorers of the matchday, with positions |
| 8 | `/v4/live/eventtypes` (cached already) | 1 | Event names |

A 10-manager league is roughly 320 requests. Run them through a small
concurrency limit (6–8). Probed: 43 `playercenter` calls at 6 in parallel
finished in 0.5 s with no throttling; a bigger league is **untested**.

## What the live probes established

League `13145405` (5 managers, 3 active), matchday 11 (closed), on 2026-12-03.

**`/ranking?dayNumber=N` is a full historical snapshot — including `tv`.**
- `sp` is cumulative through `N`, `spl` the season place after `N`, `mdp`/`mdpl`
  the matchday's. Day 10 → 11 for one manager: `sp` 3857 → 4110, `mdp` 253. ✔
- **`tv` is the team value at the matchday's kick-off, not today's.** It read
  82,040,990 for day 11, 84,782,695 for day 10 and 80,192,914 for the upcoming
  day 12 (= today). Cross-checked: the 16 players that manager held on
  matchday 11, summed from their `marketvalue/92` series, give exactly
  82,040,990 on the stamp **2026-11-26** — the value in force at Friday's
  19:30 UTC kick-off (a stamp `D` is in force from `D` 20:00 UTC, see
  [leagues.md](docs/api/leagues.md)). One manager, one matchday; treat as
  confirmed for that case.
- So "most expensive squad" and "points per million" cost nothing extra, and a
  player's value at kick-off is his series entry stamped *the day before the
  first kick-off*.
- `ppc` (placement change) read `0` everywhere — compute the change from `spl`
  of `N` and `N-1` instead.
- **`lfmd` is not the last finished matchday**: it read `2` with eleven
  matchdays played. `day` without a parameter read `11` correctly. The row in
  [leagues.md](docs/api/leagues.md) is wrong.
- Day 1 returned no `sp`/`mdp` and `tv: 0` for everyone (league founded later)
  — a matchday before the league existed must produce "kein Report", not NaN.

**`teamcenter?dayNumber=N` on a closed matchday carries points for the bench
too.** `nlp` entries have `p` like `lp` ones: one manager benched a 160-pointer
while fielding eleven players worth 253 in total.
- `sum(lp.p) − 100 × empty slots = mdp`, exactly, for all three active
  managers: 253 = 253; 466 − 100 (ten fielded) = 366; 227 − 200 (nine fielded)
  = 27. The empty-slot penalty is itself an insight.
- `p` is absent (not `0`) for a player who did not score; `mi` (fixture) and
  `k` (goal/card codes) are on every entry.
- **`pos` was absent on both lists** for the past matchday. Positions have to
  come from elsewhere: the pointcast ranking carries `position` per `playerId`
  for everyone who scored; `useMatchdaySquad` already back-fills from the
  current squad.

**`playercenter?dayNumber=N` serves the full action breakdown for a closed
matchday.** 43 of 43 players: the events' `p` summed exactly to the payload's
`p`. Every event resolved against the catalogue except the structural negative
ids and `0`. Titles seen on one matchday of three squads, with counts:
Possession lost 224, Pass final Third 106, Forward zone pass 105, Goal conceded
37, Tackle won 19, Foul 15, Shot Assist 15, Corner won 14, Shot saved (GK) 8,
Offside 4, Hand Ball 2, Yellow Card 2, Mistake before Goal 2, Big Chance
Created 2, Penalty scored 1, Big Chance missed 1, Goal (Striker/Midfielder) 2.
- The catalogue also lists `Deadly Pass`, `Penalty saved (GK)`, `Penalty
  missed`, `Penalty conceded`, `Penalty won`, `Red Card`, `2nd Yellow`, `Post`,
  `Own goal`, `Bonus: long range`, `Cleared on the Line` — not seen that day,
  so their pages must tolerate zero.
- **Classify by title, not by id.** The same title exists under many ids (one
  per game mode) and with suffixes (`"3 Play"`, `"PlusOne"`, `"1-ON-1"`,
  `(Defender)`…). Build an `eti → category` map from the catalogue once, with
  prefix matching; titles are English regardless of app language.
- Each event has its own `p`, so "points lost through lost balls" is as cheap
  as "number of lost balls".

**Transfers.** `activitiesFeed?filter=15&max=1000` returns every transfer in
one call (6 in this league; 952 feed entries in total, reaching back to
2026-09-13). The list entry has the buyer/seller **name** only; ids come from
matching names against `/ranking` (the events page does this already) or from
the single-entry endpoint. No manager-to-manager transfer has ever been
observed — unverified shape.
- **Who is new is better read from the squads than from the feed:** in the
  squad on `N` and not on `N-1` = new signing; the reverse = gone. The feed
  then only adds the fee (`trp`). This also catches players who arrived any
  other way.

**The closing event.** Feed type `17` appears once per matchday, the Monday
after (17:00–18:15 UTC observed), with `data.day`. That is the row the
companion row attaches to.

**Pointcast** `rankings/matchday/11.json`: `complete: true`, top 100 per
position (GK 18, DEF 91, MID 100, FWD 61) with `playerId`, `position`,
`points`, `minutes`, `teamId`. Rebuilt nightly ~22:30 UTC, so a matchday that
ended this evening may have no complete file yet — the pages depending on it
drop out.

**Not tested:** a duel league (the test league has none; `hhoui`/`hhmp` with
`dayNumber` are documented in [leagues.md](docs/api/leagues.md) and used by the
Duels page), leagues above 5 managers, a matchday older than 92 days.

## The pages

Order is the storyline. *Me* = about the viewer, *League* = a ranking of all
managers. Each lists its source by fetch-plan number. German copy is a
suggestion.

| # | Page | Scope | What it shows | Source | Drop when |
| - | ---- | ----- | ------------- | ------ | --------- |
| 1 | **Anpfiff** | Me | Points, matchday place, gap to league average and to the winner; season place before → after | 2 | never (viewer without a lineup gets a "nicht angetreten" variant) |
| 2 | **Held & Depp des Spieltags** | Me | Best and worst fielded player, each with his three biggest scoring actions | 3, 4 | fewer than 2 fielded scorers |
| 3 | **Ein-Mann-Show** | League | Largest share of a manager's points from one player | 3 | fewer than 2 managers scored |
| 4 | **Bankdrama** | League + me | Points left on the bench per manager; the worst single benching (benched player vs. the weakest starter at a position he could have replaced) | 3, 7 | nobody benched a scorer |
| 5 | **Was wäre wenn** | Me + league | Points and matchday place with the perfect eleven from the own squad (best total over `FORMATIONS`); who would have won if everyone had fielded perfectly | 3, 7 | positions unresolved |
| 6 | **Lückenbüßer** | League | Points given away to empty slots (−100 each) | 3 | every lineup full |
| 7 | **Protzkader & Sparfüchse** | League | Team value ranking at kick-off, and points per million | 2 | — |
| 8 | **Kursrakete** | League | Team value change `N-1` → `N`, biggest rise and crash | 2 | no previous matchday |
| 9 | **Schnäppchen & Fehlkauf** | League | Signings since the last matchday ranked by points, with fee and points per million; worst signing | 3, 6 | no new players |
| 10 | **Verkauft und explodiert** | League | Players sold since `N-1` and what they scored on `N` | 3, 4, 6 | no departures that scored |
| 11 | **Der, der entkam** | League | Best-scoring Bundesliga players nobody in the league owned | 3, 7 | no pointcast file |
| 12 | **Joker** | League | Cheapest fielded player to outscore the most expensive one; best points per million of a single player | 3, 5 | — |
| 13 | **Sünderkartei** | League | Fouls, yellow/red cards, hand balls, penalties conceded — per manager's fielded players, with the worst offender | 4 | no such events |
| 14 | **Chancentod & Ballverlierer** | League | Big chances missed, woodwork, offsides, possessions lost (and the points they cost) | 4 | — |
| 15 | **Zauberfüße** | League | Goals, assists, deadly passes, big chances created, long-range bonus | 4 | — |
| 16 | **Elfmeterkrimi** | League | Penalties scored, missed, saved, won | 4 | no penalty event |
| 17 | **Die Wand** | League | Goalkeepers: saves, penalties saved, goals conceded | 4 | — |
| 18 | **Vereinsbrille** | League | Manager with the most fielded players from one club, and how that club's fixture went | 1, 3 | nobody with ≥ 3 from one club |
| 19 | **Spiel des Spieltags** | League | The real fixture that produced the most league points (sum of `p` by `mi`) | 1, 3 | — |
| 20 | **Glückspilz & Pechvogel** | League | Narrowest margin between two neighbours in the matchday table; in a duel league the closest and the most lopsided duel, and the loser who would have beaten everyone else | 2 | fewer than 3 active managers |
| 21 | **Form-Kurve** | Me | This matchday against the own season average and best/worst matchday so far | 2 (`sp ÷ N`), or `/managers/{id}/performance` | `N < 3` |
| 22 | **Siegerehrung** | League | Final page: one title per manager, picked from whichever ranking above they led (Spieltagssieger, Bankdrücker, Kartenkönig, Sparfuchs, Rote Laterne …) | all | never |

### Duel leagues only

Asked for by Andreas, **not probed** — the test league plays no duels. The
pairing and result per matchday are on `/ranking?dayNumber=N` (`hhoui`, `hhmp`,
with `mdp` of both sides), so one matchday's duels cost nothing beyond fetch 2.
Anything across matchdays (streaks, head-to-head history) needs one `/ranking`
call per earlier matchday; check what [useDuels](src/api/hooks/useDuels.ts),
[useManagerDuels](src/api/hooks/useManagerDuels.ts) and
[useDuelForm](src/api/hooks/useDuelForm.ts) already fetch and cache before
adding requests, and find the cheapest route yourself.

| Page | What it shows | Drop when |
| ---- | ------------- | --------- |
| **Klatsche des Spieltags** | The biggest defeat: largest points margin in a duel, winner and loser face to face | no duels |
| **Dominator** | The manager who would have beaten *every* other manager this matchday (or beat the most), and his margin over his actual opponent | — |
| **Krimi** | The closest duel, and the single player or action that decided it | margin not small |
| **Losglück & Lospech** | Won the duel with a score that would have lost against most others; lost with a score that would have won most other duels | — |
| **Serie** | Longest running winning and losing streak in duels after this matchday | fewer than 3 matchdays played |
| **Duell-Tabelle** | Movement in the duel table `N-1` → `N` (`hhpl`) | no previous matchday |

In a duel league these take precedence over page 20, and page 1 leads with the
viewer's own duel (opponent, result, margin) before the matchday place.

More candidates than fit. Pages 1 and 22 are fixed; the rest are picked by
priority until the story has ~10, preferring pages where the **viewer** is at
either end of a ranking and pages with the most striking numbers. Count only
**fielded** players towards a manager's event tallies — the bench did not play
for them.

## The feed row

In [ActivityFeed.tsx](src/components/events/ActivityFeed.tsx), directly under
each type-`17` row whose matchday is closed: a visually distinct row —
"**Dritte Halbzeit** · Der Report zu Spieltag 11" — linking to
`dritte-halbzeit?day=11&play=1`. It is a derived row, not a feed entry: no
timestamp of its own, no detail sheet.

## Working rules for this repo

- The unattended container exposes `$KICKBASE_TOKEN` and `$KICKBASE_LEAGUE_ID`
  for API checks. Never log in as Andreas; no Playwright unless he asks.
  Everything here is read-only, so there is no state to restore.
- Verify with `tsc -b`, `oxlint`, `npm run build` and the unit tests.
- Docs are part of the feature: a new `docs/pages/dritte-halbzeit.md`, the
  feed row in [events.md](docs/pages/events.md), the route in
  [routing-and-layout.md](docs/routing-and-layout.md), and the API findings
  above folded into [leagues.md](docs/api/leagues.md) (`tv` per `dayNumber`,
  `ppc`, `lfmd`) and [squad-and-lineup.md](docs/api/squad-and-lineup.md)
  (bench `p`, the empty-slot identity, missing `pos` on past days).
- Commit when done, staging only your own files; never push.

## Open points for Andreas

- Whether the report should also unlock right at the final whistle (as planned
  here) or only once Kickbase's Monday scoring entry is in the feed.
- A duel league needs a look on a real one before the duel variants of pages
  1 and 20 can be trusted.
