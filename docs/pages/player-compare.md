# Vergleich — two players, side by side

[← Back to index](../README.md)

```
/leagues/:leagueId/compare/:playerId            pick the other one
/leagues/:leagueId/compare/:playerId/:otherId   the comparison
```

[`PlayerComparePage`](../../src/pages/PlayerComparePage.tsx) — **one player
measured against another**, from the Fazit at the top to who owns which of
them in your league at the bottom.

Everything else in this app describes **one** thing: a player's page, a club's
page, a market row. The question that is actually asked before a bid is never
about one player — it is *him or the one I already have*, *him or the other
one on the market* — and until this page every answer to it was a tab switch,
a scroll and a memory. Two routes, one component, with the view read out of
the path, the same arrangement the squad, market and duel pages use.

## Getting there

No entry in the nav drawer, for the reason a [player](player-detail.md), a
[club](team.md) or a [manager](manager-detail.md) has none: there is no such
thing as *the* comparison, and the way in is always a player you are already
looking at. Two doors, both on one:

| Where | What it is |
| ----- | ---------- |
| [Player detail](player-detail.md#header) | the **Vergleichen** chip in the header, beside *Scouten*, on all four tabs |
| [Transfermarkt](market.md#the-bid-dialog) | the second ghost button in the bid dialog, beside *Durchrechnen* |

Both set the player they came from as **A**, and A stays A: the picker only
ever chooses B, and the comparison's own swap control is the one thing that
reverses them.

The market's door navigates with `replace`, exactly as *Durchrechnen* does and
for the same reason — the page it opens is where the decision is now being
made, so a back press should find the market rather than the sheet it was
opened from. The player header's is an ordinary push: the comparison is a page
of its own and back belongs on the player.

## Both players are in the path

Not a query, and not one id with the other in state. A comparison sent to
another manager, or reloaded an hour later, has to come back as **that**
comparison — the same argument that puts the league id in the path. It also
makes the two states of this page two URLs rather than one URL with a mode:
`compare/:playerId` is the picker and `compare/:playerId/:otherId` is the
comparison, and both are linkable and refresh-safe.

`:otherId` equal to `:playerId` is **not an error** and not an empty page. It
is a URL that has not finished saying what it wants, which a hand-edited
address or a stale link easily produces, so it falls through to the picker
with A kept — the screen that can do something about it.

## The picker

[`PlayerComparePicker`](../../src/components/compare/PlayerComparePicker.tsx).
Player A compactly at the top — portrait, club, position, value, enough to
confirm the reader is comparing who they think they are, and nothing to act on
— then a scrolling row of five source chips, a row of position chips, and the
list.

| Chip | Hook | Shape |
| ---- | ---- | ----- |
| **Mein Kader** | [`useSquad`](../../src/api/hooks/useSquad.ts) | one list |
| **Transfermarkt** | [`useMarket`](../../src/api/hooks/useMarket.ts) | one list |
| **Manager** | [`useRanking`](../../src/api/hooks/useRanking.ts), then [`useManagerSquadMembers`](../../src/api/hooks/useManagerRoster.ts) | two steps |
| **Vereine** | [`useTeamDirectory`](../../src/api/hooks/useCompetition.ts), then [`useTeamProfile`](../../src/api/hooks/useTeam.ts) | two steps |
| **Suche** | [`usePlayerSearch`](../../src/api/hooks/usePlayerSearch.ts) | one list, debounced |

**Mein Kader is the default**, because the commonest reason to open a
comparison is *should I swap him for this one*, and the player being swapped
out is in the reader's own eleven.

**Each source is its own component.** A hook cannot be called conditionally, so
one component with five branches would fetch a rival's squad, a club's roster
*and* run a search on every render whatever chip was lit. One mounted at a
time means the chips cost exactly the requests the reader asked for. The
club's roster goes one step further and is a component of its own again:
`useTeamProfile` is not one request — it reads every manager's squad to resolve
ownership, and that fan-out is gated on the league rather than on the club, so
left in the parent it would fire the moment the *Vereine* chip was tapped.

**The step is in the URL.** `?manager=` and `?team=` are **pushed**, so the
back gesture steps out of a rival's squad and back to the list of rivals
rather than leaving the page — which is what back means everywhere else on a
phone. The chip itself (`?src=`) and the search term (`?q=`) are written with
`replace`: they are where you are looking, not a place you have been.

**The chips scroll sideways** with [`CHIP_ROW`](../../src/components/ui/FilterChip.tsx)'s
classes, including the `overscroll-x-contain` and `touch-pan-x` that took a
real phone to get right. They never wrap.

**Player A's position leads the list.** With no position filtered, the
candidates who play where A plays come first and the rest follow under a
visible *Andere Positionen* divider — hidden would be a restriction, and
comparing a keeper with a striker is allowed, just never the suggestion. The
position chips default to A's own position; within every group the order is by
market value, descending, because a picker is scanned for a name somebody
already has in mind and failing that for the players worth comparing at all.
The ordering is [`arrangeOptions`](../../src/lib/playerCompare/picker.ts),
tested.

**Five payloads, one row.** Each source maps into a `CompareOption` — id,
name, and whatever else it happens to carry — and
[`ComparePlayerRow`](../../src/components/compare/ComparePlayerRow.tsx) draws
it in the same shape a [Spieler suchen](players.md) row has: portrait, name
over crest and position, money at the right-hand end. Every figure is optional
because every one of them is genuinely missing from at least one of the five,
and a row leaves out what it was not given rather than printing a nought.

Every source has its own loading (`SkeletonList`), empty (`EmptyState`) and
error (`ErrorState`) states, and the empty one is worded for the source: *gerade
steht hier kein Spieler dieser Position zum Verkauf* is a different sentence
from *dieser Manager hat hier niemanden*.

**Picking replaces.** The comparison takes the picker's history entry rather
than stacking on it, so the way back out of the comparison is the player the
reader came from and not the list they passed through.

## The comparison

[`PlayerCompareView`](../../src/components/compare/PlayerCompareView.tsx).

### The header

Sticky under the app header: both portraits, names, clubs, positions, the
owner in this league (or *frei*) and the market value. The cards below are a
dozen mirrored rows with no portraits on them, and a reader four cards down
has nothing else on screen saying which half is whose.

Each name is a **link to that player's page** — the rule everywhere in this
app — and between the two portraits sit the only two controls: **swap sides**
and **change the opponent** (back to the picker, A kept). Both are small and
at the axis of the comparison, because they are adjustments to something
already on screen rather than the point of the screen.

Each side carries its **colour**, and keeps it on every bar and both chart
lines. A takes the app's accent, because A is the player the reader came from;
B takes the warning amber, the only other saturated token in
[`index.css`](../../src/index.css) that reads at a glance in both themes and
is not already spoken for by a judgement — `positive` and `negative` say *good*
and *bad*, which is exactly what a side's identity must not say. See
[`sides.ts`](../../src/components/compare/sides.ts).

### The request budget

Per player, and every one of them a cache entry the
[player page](player-detail.md) fills under the same key — so arriving from
either man's page is largely free:

| Request | What it feeds |
| ------- | ------------- |
| `usePlayerDetail` | the header, the counters, the fixtures |
| `usePlayerPerformance` | Saison, Form, Konstanz, Gemeinsame Spieltage, Karriere |
| `usePlayerMarketValue` | Preis-Leistung, Marktwertverlauf |
| `usePlayerTransfers` (via `useOwnership`) | who owns him and what that cost |
| `usePlayerForecast` | the predicted move under the chart |

Plus **three shared** for the pair: the [pointcast](../pointcast.md) matchday
file (one file for the whole competition, so one request for both), the market
(already polling on every page of the league for the
[offer notice](../routing-and-layout.md#the-notification-row)) and the
standings, for the owners' names.

That is the whole budget. **There is no fan-out anywhere on this page** and no
card may add one; a figure that would need a sixth request per player is a
figure the page does without.

**Nothing waits on everything.** The header renders as soon as the profiles
land and each card waits only on its own data — the performance history is the
app's largest response, and gating the page on it would blank the screen for
as long as it takes.

### The rules every card follows

They are the [duel Vergleich](duel-detail.md#vergleich)'s rules, and they apply
here for the same reasons:

- **A is left, B is right**, on every card, always.
- A figure that is not known draws a **dash and no bar**. Never a nought.
- A card with nothing to say **for either player** returns `null` rather than a
  grid of dashes: twelve dashes under twelve headings read as a page that
  failed to load.
- Where **less is better** — euros per point, cards, the spread — the row marks
  the smaller figure *and* scales the bars against the best one, so the longer
  bar is never the worse one. That is `lowerIsBetter` on
  [`MirrorRow`](../../src/components/compare/CompareCard.tsx).
- `xP` is **never** multiplied by `pPlay`: pointcast has already discounted it
  (see [pointcast](../pointcast.md)).
- A player missing from the pointcast file is **normal**, not an error.

### The cards

| # | Card | Figures | Where they come from |
| - | ---- | ------- | -------------------- |
| 1 | **Fazit** | two or three German sentences | [`verdict.ts`](../../src/lib/playerCompare/verdict.ts), generated from the cards below |
| 2 | **Saison** | points, ⌀ per appearance, appearances, minutes, points per 90, share of matchdays started | [`season.ts`](../../src/lib/playerCompare/season.ts) over the performance history |
| 3 | **Form** | the last five matchdays as two aligned strips, ⌀ of those five against the season, a trend arrow | [`form.ts`](../../src/lib/playerCompare/form.ts) |
| 4 | **Konstanz** | best and worst match, median, standard deviation, share above 100 and at nought or below, plus a one-word reading | [`consistency.ts`](../../src/lib/playerCompare/consistency.ts) |
| 5 | **Preis-Leistung** | market value, € per point (season and last five), 24-hour, 7-day and 30-day moves, place between season low and high | [`value.ts`](../../src/lib/playerCompare/value.ts) over the market-value history |
| 6 | **Marktwertverlauf** | both histories on one chart, indexed to 100 or in euros, and the forecast move per player | [`series.ts`](../../src/lib/playerCompare/series.ts) + [`forecastAhead`](../../src/api/models.ts) |
| 7 | **Nächster Spieltag** | expected points with the p20–p80 band, start chance, status, opponent and venue; then the next fixtures side by side | pointcast, plus `prob`/`stxt`/`mdsum` off each profile |
| 8 | **Torgefahr und Disziplin** | goals, assists, clean sheets, yellow and red cards, with per-90 rates | the profile's counters |
| 9 | **Heim und Auswärts** | ⌀ at home against away, with the match count behind each | `venueSplitOf` in [`season.ts`](../../src/lib/playerCompare/season.ts) |
| 10 | **Gemeinsame Spieltage** | `7 : 4` over the matchdays both played, the average gap, and any direct meetings with both scores | [`shared.ts`](../../src/lib/playerCompare/shared.ts) |
| 11 | **Karriere** | seasons with appearances, career ⌀, best season ⌀ | [`career.ts`](../../src/lib/playerCompare/career.ts) |
| 12 | **In deiner Liga** | owner, what he paid and when, the open listing with price and expiry, and the what-if link | `useOwnership`, the market payload, the standings |

Everything derived is a **pure function with vitest beside it**, in the shape
[`src/lib/duelCompare/`](../../src/lib/duelCompare/) established: the page is
a page of divisions, and a division written inside JSX is one nobody can
check.

### Decisions worth recording

**The Fazit is at the top, not the bottom.** It is the answer to the question
that opened the page; everything under it is the working. Near-ties say
*gleichauf* and name both figures rather than declaring a winner, because a
generated sentence is exactly where false precision is easy — the reader has
no way of knowing the difference was two points unless the sentence says so.
Differing positions lead the card when they apply, since that is the caveat
the sentences under it have to be read through. At most three sentences; the
position caveat costs the weakest of the others.

**The form strips are aligned on matchday numbers**, picked for both players
at once. The Bundesliga plays its matchdays in lockstep, so column three is
the same weekend on both strips even when one club has a game in hand. Without
that the rows would merely be the same length — which looks aligned and is
not. A matchday a player did not appear on is an **empty** cell, never a
nought: the difference between an injury and a disaster.

**Konstanz exists because two players on the same average are not the same
signing.** One turns in 90 every week, the other alternates 300 with a blank,
and no other card separates them. The spread is a standard deviation over his
appearances; the word under it is that spread relative to his own average,
which is the only form of the question that survives comparing a defender with
a striker. Under four appearances the card states the figures and refuses the
word — a spread over three games is arithmetic about three games.

**The chart is indexed by default.** Absolute euros put a 40 M line across the
top and a 5 M line along the bottom, and neither of them appears to move; the
index rebases each side to 100 at its own first day of the window, so what is
drawn is *how much each has moved*. Both modes share one vertical scale,
because two series each scaled to their own range cross and touch at points
that mean nothing. The toggle is the app's own
[`PairToggle`](../../src/components/ui/PairToggle.tsx).

**The forecast is a figure, not a line.** [foresight](../../src/api/hooks/usePlayerForecast.ts)
publishes five days ahead; drawn on a 90-day chart that is three pixels, and
drawn on a 30-day one it invites the reader to mistake a prediction for
history. `forecastAhead` drops the predicted days Kickbase has since stamped
for real, so the printed move is the one still ahead.

**Clean sheets are shown only when both players are keepers or defenders.** The
figure is a statement about what his team conceded — a credit to a back four
and noise on a striker — so a row comparing the two would be a row about which
of them plays further back. The card says so in a line rather than silently
dropping it.

**Gemeinsame Spieltage throws both season averages away.** They are two sums
over two different sets of matches, and comparing them quietly compares a
player who missed the three easiest fixtures of the autumn with one who did
not. The intersection is only the matchdays both **appeared** on. A *meeting*
— the same fixture, one against the other — is found on the match id both
histories carry, so there is no fixture list to join against and no chance of
pairing two different matches that happen to share a matchday.

**Karriere needs two seasons on both sides.** A card where one column is a
decade and the other is a single line is not a comparison; it is a biography
with a control group.

**The what-if link only appears when the question is real** — the reader owns
exactly one of the two and the other is actually on the market. That is the
one arrangement in which "swap him for the other one" is something that can be
done this afternoon, and [Was wäre wenn](whatif.md) already answers it with the
whole squad behind it.

### What was left out, and why

- **Expected points from the reader's own guesses.** The squad pages let a
  reader overrule the model per player
  ([`useExpectedPoints`](../../src/lib/expectedPoints.ts)); the comparison
  shows pointcast's figure alone. A guess is a statement about one's own
  lineup, not about a player, and a card where one side carried a typed number
  and the other the model's would be comparing two different kinds of claim.
- **A rival's lineup-probability tier.** Kickbase serves `prob` for the
  reader's own players and
  [for nobody else's](../api/squad-and-lineup.md#a-rivals-squad-carries-his-status-but-not-his-prob),
  so on most comparisons one side has a tier and the other does not. The slot
  is simply empty — pointcast's `pStart` is the figure both sides always have,
  and it is what the Fazit reasons from.
- **The 24-hour market-value move inside the picker's rows.** `tfhmvt` lives
  only on a player's own detail, so a list of twenty candidates would be twenty
  requests per chip — the cap [Spieler suchen](players.md) documents, applied
  here by leaving the column out entirely. The comparison itself has the figure
  for the two players that matter.
- **A points-per-million row.** The duel's Vergleich has one; here it is the
  same information as *€ je Punkt* with the division turned over, and two rows
  saying one thing is how a page of twelve cards stops being readable.

## States

| State | What is on screen |
| ----- | ----------------- |
| Player A loading | `SkeletonList` — the page cannot say whose comparison it is yet |
| Player A failed | `ErrorState` with a retry |
| No `:otherId`, or it equals `:playerId` | the picker |
| Player B loading | the header's left half, a skeleton on its right, `SkeletonList` below |
| Player B failed | `ErrorState` with a retry |
| Performance still arriving | the header and the Fazit stand; Saison, Form and Konstanz are a skeleton |
| Market values still arriving | every other card stands; the chart card carries a skeleton |
| No pointcast for this matchday | *Nächster Spieltag* drops to the fixtures alone and says so in its hint |
| Neither player has featured | Saison, Form, Konstanz, Heim/Auswärts and Gemeinsame Spieltage are **absent**, not empty |
