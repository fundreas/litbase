# Saison-Wrapped

[← Back to index](../README.md) ·
No route of its own — the banner on top of
[Dritte Halbzeit](dritte-halbzeit.md), `/leagues/:leagueId/dritte-halbzeit` ·
[`src/pages/DritteHalbzeitPage.tsx`](../../src/pages/DritteHalbzeitPage.tsx)

The league's first half of the season — matchdays 1 to 14, and only during
the winter break — told as a story of rankings: who
sat on top longest, whose favourite player was whose, who sold best, who
fouled most. The third story the app tells, after the
[report](dritte-halbzeit.md) of one matchday and the
[Vorglühen](vorgluehen.md) before one — and the only one about more than a
weekend.

## The shape of it

The same three layers as the two matchday stories:

| Layer | Where | What it does |
| ----- | ----- | ------------ |
| The fan-out | [`useSeasonWrapped.ts`](../../src/api/hooks/useSeasonWrapped.ts) | Fetches matchdays `1…X`, reports progress, assembles a `WrappedInput` |
| The builders | [`lib/wrapped/`](../../src/lib/wrapped/) | **Pure.** One function per card; each returns `null` when its data is too thin. `buildWrapped` runs them all in catalogue order |
| The player | [`components/dritte/`](../../src/components/dritte/) | The report's own player, with the identity `SAISON_WRAPPED` |

The builders are tested against a hand-written season in
[`wrapped.test.ts`](../../src/lib/wrapped/wrapped.test.ts) — every card's drop
rule and its ranking — and the wire mapping against captured shapes in
[`useSeasonWrapped.test.ts`](../../src/api/hooks/useSeasonWrapped.test.ts).

## Where it starts

```
  ┌────────────────────────────────────────────┐
  │ 🏆  Saison-Wrapped              ▶ Starten  │  ← the banner, in `lager`,
  │     Die Hinrunde, Spieltag 1–14 · nur bis… │    above the picker
  └────────────────────────────────────────────┘
  ‹   15. Spieltag ⌄                     ›     ← the picker, outside the pager
  ─────────────────────────────────────────
  ┌────────────────────────────────────────────┐
  │ 🔥  Der Spieltag, vorweggenommen          │  ← the matchday's card: the
  │ …                                          │    report, or the Vorglühen
  └────────────────────────────────────────────┘
```

Until 2026-12-21 it was the second card under the matchday's own, told up to
the selected matchday. Andreas moved it: it is **a banner above the picker**,
because it no longer depends on the picker at all.

### Always the first fourteen matchdays

**The cutoff `X`** is the latest closed matchday, **never past 14** —
[`wrappedCutoff`](../../src/lib/wrapped/cutoff.ts) and
[`WRAPPED_LAST_DAY`](../../src/lib/wrapped/release.ts). The wrapped is the
story of the *Hinrunde*, whichever matchday the picker is on and whatever has
been played since. In practice `X` is 14 for the whole time the banner is up;
the banner says *Die Hinrunde, Spieltag 1–14*.

### Only in the winter break, only in the Bundesliga

The banner has a window —
[`isWrappedOpen`](../../src/lib/wrapped/release.ts):

- **It opens** on Monday 21 December 2026 at 18:00 CET (`WRAPPED_RELEASE`).
  Before it nothing is drawn: no locked button, no date, nothing that gives
  the feature away.
- **It closes** at the first kick-off of matchday 15 as the schedule has it
  (`wrappedClosesAt`) — Friday 8 January 2027, which is also the fallback
  where the schedule does not list that matchday. Once the second half is
  being played the banner is taken down again; it says *nur bis Fr., 8. Jan.*
  while it is up.
- **Only where the pointcast is** — `isPointcastCompetition`, the Bundesliga.
  The minutes, the positions and every event card come out of pointcast
  files, so elsewhere the story would be half empty.

A page that is open when either moment comes follows within half a minute.
The check reads the app's [clock](../../src/lib/clock.ts), so
`VITE_NOW=2026-12-21T18:00:00+01:00 npm run dev` shows it early.

### The row in the activity feed

While the window is open the [feed](events.md) carries one row of the app's
own, **dated at the release**: *Saison-Wrapped ist da*. Tapping it goes to
Dritte Halbzeit with one-shot navigation state (`START_WRAPPED_ON_ARRIVAL`)
and **starts the story on arrival**. See
[events](events.md#the-saison-wrapped-row).

### The running state is not in the URL

The same rule as the [report](dritte-halbzeit.md#the-running-state-is-not-in-the-url)
and the Vorglühen. It is the most expensive thing the app does: a refresh
that replayed it would refetch a season. So the tap sets component state — a
boolean — which enables the fetch, swaps the banner for the progress bar and
then opens the story. A refresh lands on the banner with nothing fetched and
nothing playing; the feed row's flag is wiped from the history entry on
arrival for the same reason. Closing the story clears it. Changing the
matchday does **not** stop it any more — the wrapped is not about the picker.
**Nothing is fetched before the tap.**

## The cards

Every card is a ranking of up to **twenty** (*Auf Messers Schneide* stops at ten): **place one on a stage, places two
and three as medal tiles, everybody else one dense line each**. Where a card ranks players, each row names the manager or
managers involved. The reader's row is marked wherever it appears.

There is **no selection and no cap** — unlike the two matchday stories, every
card that builds is shown, in a fixed order: the table, the lineups, the
events, the money. Two readers in one league see the same card at the same
place. `dropped` is empty, so there is no *Alle Karten* at the end.

Only fielded players count towards a manager, except where a card is about
the squad itself.

| # | Card | Working title | Ranks | Definition | Drops out when |
| - | ---- | ------------- | ----- | ---------- | -------------- |
| 1 | **Platz an der Sonne** ☀️ | Tabellenführer-Tage | managers | Matchdays at the top of the table after the matchday — duel points first in a duel league, via [`compareTable`](../../src/lib/story/standings.ts). Ties share the top. The line under each names the longest reign | fewer than two matchdays, or a table of under three |
| 2 | **Die Rote Laterne** 🏮 | — | managers | The same for last place | as above |
| 3 | **Der Fahrstuhl** 🛗 | biggest climb and crash | moves | Every manager's place change between two consecutive matchdays, ranked by size; climbs green, crashes red, a tie goes to the climb | fewer than two moves |
| 4 | **Nicht zu stoppen** 🔥 | Längste Siegesserie | managers | The **season's longest** run of wins, not the current one; *läuft noch* where it is still going. Duel league: duel wins. Classic: matchday wins, and if nobody won two in a row, podium places — the report's *Serien* rules | nobody has a run of two |
| 5 | **Der lange Winter** 🧊 | Längste Niederlagenserie | managers | Duel league: lost duels. Classic: matchdays in the bottom third (from six managers), else matchdays off the podium (four or five). *Not winning the matchday* is what almost everybody does almost every week, so it is not used | as above, or a classic league of three |
| 6 | **Auf Messers Schneide** 🔪 | Knappste Duelle | duels | The season's **ten** smallest margins between the two `mdp` values of a pairing, a draw first, level margins to the later matchday. One row per duel, under the winner's face with the loser named beneath and the score in the line under the figure; the reader's row is marked whichever side they were on. The one card cut to ten rather than twenty | a classic league, or fewer than two duels |
| 7 | **Die Dauerbrenner** 🔋 | Dauerbrenner der Liga | players | Lineup appearances summed over every manager who fielded him, the managers named with their share | fewer than two players |
| 8 | **Treue Liebe** 💘 | Lieblingsspieler (Einsätze) | manager + player | Per manager the player fielded most often (ties: more points) | fewer than two managers fielded anybody |
| 9 | **Der Goldesel** 💰 | Lieblingsspieler (Punkte) | manager + player | Per manager the player with the most points in their eleven | as above |
| 10 | **Der richtige Riecher** 👑 | MVP-Sammler | managers | Matchdays on which the manager **fielded the MVP** — the highest scorer of the whole competition that day, off the pointcast ranking file ([`mvpsOf`](../../src/api/hooks/useSeasonWrapped.ts)); level players are all MVPs. The line under it names them, and counts the matchdays the MVP sat on that manager's bench | no ranking file for any matchday, or nobody ever fielded one |
| 11 | **Bis dass der Markt euch scheidet** 🪢 | Am längsten gehalten | manager + player | Per manager the longest unbroken stay of one player in the squad, fielded or not, in matchdays. A sale by that manager between two matchdays breaks it, even when he was bought straight back. Held from the league's first matchday counts from there | fewer than two managers held anybody two matchdays running |
| 12 | **Die Marathonläufer** ⏱️ | Meiste Spielminuten | managers | Minutes of the fielded players, summed. The line under it is the average **per player per matchday**, over the fielded players who were on the pitch at all — a figure to hold against ninety; a man his club never used and an empty slot in the eleven are not averaged over | no minutes known at all |
| 13 | **Die Effizienzmaschine** ⚡️ | Punkte je Minute | managers | Points of the fielded players divided by the minutes those players spent on the pitch, to two places. A player-day without known minutes counts on neither side | fewer than two managers with minutes |
| 14 | **Das Rotationsprinzip** 🔄 | Eingesetzte Spieler | managers | Different players fielded | fewer than two managers |
| 15 | **Liegen gelassen** 🪑 | Punkte auf der Bank | managers | Per matchday the best legal eleven of the squad ([`perfectEleven`](../../src/lib/dritteHalbzeit/helpers.ts), all ten formations) minus `mdp`, summed. A matchday with a scorer of unknown position is skipped for that manager, and the note counts them | fewer than two managers left anything |
| 16 | **Die Eierlieferanten** 🥚 | Nullnummern | managers | Fielded players who scored nought or fewer, or whom their club never used — [`isNullnummer`](../../src/lib/dritteHalbzeit/helpers.ts) and the *Tribünengast* rule together. The note names the single worst pick of the season | fewer than two managers |
| 17 | **Das lange Nachspiel** 🧾 | Nachträgliche Korrekturen | managers | What Kickbase credited or took off the fielded players **after the final whistle** (the `att: 3` entries of each `playercenter` breakdown, via [`toPlayerMatchBreakdown`](../../src/api/hooks/usePlayerMatchEvents.ts)) — the report's *Das Nachspiel*, over the season. Ranked by the **absolute** correction per player-day, summed, so a credit and a deduction never cancel across players or matchdays; *86 Pkt bewegt*. The line under it is the net with its sign and the corrected player-days, *netto +12 · 23 Korrekturen*. A takeback and re-credit on the same player-day net to nought and count as nothing. The note says Kickbase keeps correcting for about three days | no breakdown came back, or fewer than two managers had a correction |
| 18 | **Die Lieblingsvereine der Liga** ❤️ | — | clubs | Points the club's players earned in the league's elevens; each names the manager it paid most | fewer than three clubs |
| 19 | **Die Vereinsbrille** 👓 | — | manager + club | Per manager the one club that paid them most, and its share of their points | fewer than two managers |
| 20–27 | **Torfabrik** ⚽️ · **Vorlagengeber** 🎯 · **Holzfäller-Saison** 🪓 · **Kartensammler** 🟨 · **Elfmetertöter** 🧤 · **Passmaschinen** 🪄 · **Aluminium-Abo** 🪵 · **Chancentod** 🙈 | one card per stat | managers | Counted over the fielded players' breakdowns; each row names its manager's top contributor (*Karten*: the split by colour, drawn as card marks) | no breakdowns came back, or fewer than two managers had any — **one** for the two rare ones, saved penalties and the woodwork |
| 28 | **Die Börsenhaie** 🤑 | Größte Transfergewinne | deals | Realised profit: a sale against **that manager's** last purchase of the player Under the player's name, beside the manager's: *vor Spieltag N*, the first matchday to kick off after the **sale** | transfer logs missing, or fewer than two profitable sales |
| 29 | **Teuer gekauft, billig vertickt** 📉 | Größte Transferverluste | deals | The same, worst first — **without starting-squad players** (since 2026-12-21, Andreas): their stand-in price is a market value nobody paid, so a loss here is a loss on a real purchase. *Börsenhaie* still counts them | as above, for losses |
| 30 | **Koste es, was es wolle** 🧾 | Größte Überzahlungen | purchases | Fee minus the market value on the purchase date ([`marketValueAt`](../../src/api/models.ts), the value in force at that moment) Under the player's name, beside the manager's: *vor Spieltag N*, the first matchday to kick off after the purchase — before the last matchday everybody spends what is left, so the week a fee was paid in says how to read it | fewer than two purchases above value |
| 31 | **Die teuersten Flops** 💸 | Teuerste Flops | purchases | Euros per point the player then scored **in the buyer's eleven**, from the purchase to the buyer's next sale of him or the cutoff. Fees from 3 Mio. €. A purchase that returned no points is priced as if it had returned one, so its whole fee is its price per point and the dearest blank leads. A purchase the buyer **still holds** needs three matchdays behind it — one week on a bench is not a verdict; one sold again is judged whatever its length. Every manager who fielded him this season is named, the buyer first | fewer than two purchases held over a matchday |
| 32 | **Die Schnäppchen** 🏷️ | Schnäppchen des Halbjahrs | purchases | Points per million paid, same window; fees from 0,5 Mio. € | fewer than two purchases scored |
| 33 | **Der Wanderpokal** 🏆 | Wanderhure | players | Different managers who held him on a matchday or bought him this season, in the order they had him | fewer than two players had two owners |

### Where the catalogue has no clean match

The event catalogue ([`events.ts`](../../src/lib/dritteHalbzeit/events.ts))
was built for the report, and three words of the brief are not categories in
it:

| Card | Counts | Why |
| ---- | ------ | --- |
| **Pässe** | `shotAssist` + `deadlyPass` — *Schussvorlage* and *Pass des Todes* | Kickbase credits a pass only when it led to a shot or a chance. A plain completed pass is not an event in the breakdown |
| **Fehlschüsse** | `bigChanceMissed` + `penaltyMissed` | An ordinary shot off target is not credited either; a missed big chance is the nearest thing that is |
| **Karten** | `yellow` + `secondYellow` + `red`, one each | The report's *Kartenlese* weights them 1/2/3; here the row shows the split instead, as a count beside the app's yellow, yellow-red and red card marks with a dot between |

*Tore* counts `goal` plus `penaltyScored`, as everywhere in the report.

### What a win is

Duel league: a duel won, by comparing the two `mdp` values of the pairing.
Classic league: winning the matchday, placed by `mdp` among the managers who
had a squad that day, ties sharing a place. These are the report's
[*Serien*](dritte-halbzeit.md#the-pages) rules.

## The look

**One new page shape, `leaderboard`**
([`LeaderboardPage`](../../src/lib/story/types.ts)), drawn in
[`StoryPage.tsx`](../../src/components/dritte/StoryPage.tsx) and therefore in
the shared PNG too. Neither existing shape could carry a long ranking:

- a `rank` row is a 36 px face and two lines — about 52 px — so ten of them are
  520 px on their own and scroll on any phone;
- a `stat` page's `runnersUp` are the same rows again under a figure.

It is three tiers, because twenty equal lines are a spreadsheet:

1. **Place one, centred** — a 96 px face inside two rings and a glow in the
   page's accent, a 🥇, the name under it, the big figure (counting up) and
   the line under it as a pill. The stage takes **whatever height the list
   leaves**: a card of four managers gives it most of the page, a card of
   twenty players only what it needs.
2. **Places two and three as tiles**, side by side. The medal is read off the
   place, so two managers level on second both wear silver.
3. **Places four to twenty one dense line each**: place, a 22 px face, the
   name with its manager beside it, the figure, and a small second line only
   where a row has one.

The masthead goes compact on this shape — the emoji tile moves beside the
title instead of above it — and the body's padding halves.

Until 2026-12-16 the card was a top ten with the leader as an ordinary row at
the foot of the page, which on a ten-manager card left a third of the screen
empty above it. A long list scrolls together with the stage, as every other
page's body does; it is never cut to fit. **The new layout has not been
looked at in a browser by the agent** — only type-checked and tested.

The player's heading, the share text, the exported card's footer and the file
name say **bis Spieltag X** rather than *X. Spieltag*: `SAISON_WRAPPED` sets
`cumulative`, and [`dayLabel`/`daySlug`](../../src/lib/story/identity.ts) spell
it for all four.

## The fan-out

For `X` matchdays and `M` managers, all `GET`, all read-only, through the same
[limiter of six](../../src/lib/limiter.ts) as the report:

| # | Request | Count | Gives |
| - | ------- | ----- | ----- |
| 1 | `/v4/leagues/{l}/ranking?dayNumber=N`, `N = 1…X` | `X` | the table, `mdp`, duel pairings, **who was in the league yet** |
| 2 | pointcast `/v1/rankings/matchday/N.json` | `X` | minutes played, positions |
| 3 | pointcast [`/v1/events/matchday/N.json`](../pointcast.md#match-events) | `X` | the event counts, who played |
| 4 | `/v4/leagues/{l}/users/{u}/teamcenter?dayNumber=N` — only where row 1 placed the manager | ≤ `M·X` | squads, elevens, points per player |
| 5 | `/v4/leagues/{l}/playercenter/{p}?dayNumber=N` — fielded players, **only on a matchday row 3 had no file for** | ≈ `11·M` per such matchday | the same counts, the slow way |
| 6 | `/v4/leagues/{l}/playercenter/{p}?dayNumber=N` — **every** fielded player on **every** matchday; on a matchday without a file these are row 5's requests, asked once | ≈ `11·M·X` | the correction after the final whistle, for *Das lange Nachspiel* |
| 7 | `/v4/leagues/{l}/managers/{u}/transfer?start=…`, paged until empty | ≥ `2·M` | every deal with its fee |
| 8 | `/v4/leagues/{l}/players/{p}/marketvalue/365` — each player **bought** this season, once | one per player | the value on the purchase date |
| 9 | `/v4/leagues/{l}/managers/{u}/squad` | `M` | positions the pointcast files missed |
| 10 | `/v4/live/eventtypes`, `/v4/competitions/1/table` | cached | names, crests |

**A ten-manager league at matchday 14 is roughly 1,900 requests to
Kickbase**: 14 + 140 + ≈ 1,540 + ≈ 20 + ≈ 150 (purchases vary) + 10, plus 28
static files from pointcast. Without row 6 it was about 350.

Every entry is under the app's existing query key with `FOREVER`
caching for closed matchdays, so a second wrapped is instant.

### The event counts come from pointcast, not from Kickbase

Kickbase serves a player's scoring actions only as `playercenter` — one
request per player per matchday. Fouls, passes, the woodwork and missed
chances exist nowhere else
([`players.md`](../api/players.md),
[`matches.md`](../api/matches.md#there-is-no-live-player-event-endpoint)):
`/players/{p}/performance`, the club teamcenter and `/matches/{m}/details` all
carry only the small `k` scale of goals, assists, cards and saved penalties.

Asked from the phone, that was ≈ `11·M·X` requests — about 1,540 for ten
managers at matchday 14, **more than the 1,200 a minute Cloudflare lets
through** before it blocks for sixty seconds
([measured](../api/README.md#the-rate-limit-1200-requests-a-minute-then-60-seconds-out)),
and long enough for a phone to fall asleep over.

The counts are the same for every league. So the nightly pointcast run fetches
each finished matchday once and publishes it as
[one file](../pointcast.md#match-events), and the wrapped reads `X` files.

**`playercenter` is the fallback for the counts, per matchday.** A matchday
whose file is a 404 — played today, not yet through tonight's run — or whose
fetch failed, or any matchday of a competition pointcast does not cover, has
its counts read off the breakdowns of its fielded players instead. Those
breakdowns are fetched for every matchday anyway, for the correction (below).
**The bench is never broken down** either way.

A player missing from a matchday's file was not on the pitch: no counts, no
minutes, and he is one of the *nicht eingesetzt*.

Minutes come from the pointcast **ranking** file of each matchday (Kickbase's
own figure, top hundred per position — in practice everybody who played). For
anybody missing from it the events file's `minutes` stand in — computed from
event minutes, up to a few short — and on the fallback road the breakdown's
substitution entries: a starter is on until he went off or until 90, a
substitute from the minute he came on.

### The correction after the whistle still needs `playercenter`

The events files carry counts per event type and **no `att`**, so they cannot
say which entries Kickbase decided after the final whistle. *Das lange
Nachspiel* needs exactly that, so since 2026-12-21 the breakdown stage asks
`playercenter` for **every fielded player-day**, not only for the matchdays
without a file (row 6): ≈ `11·M·X`, about 1,540 for ten managers at
matchday 14 — the very cost the files were brought in to avoid, accepted by
Andreas for this card.

**The stage is paced to fifteen requests a second** (`BREAKDOWNS_PER_SECOND`),
before the limiter. The limiter of six alone runs at about 130 a second, and
Cloudflare blocks for sixty seconds after 1,200 in a rolling minute
([measured](../api/README.md#the-rate-limit-1200-requests-a-minute-then-60-seconds-out)):
fifteen hundred unpaced breakdowns would lose everything after the twelve
hundredth. Fifteen a second was probed for two and a half minutes without a
`429`, and leaves room for the other stages beside it; the cost is time —
about 1 min 45 s for a ten-manager season the first time. A breakdown already
in the cache is not paced.

Nothing else moves: **the counts and minutes still come off the pointcast
files** wherever there is one, and off a breakdown only the correction is read
(`WrappedPlayer.correction`, the net of the `att: 3` entries; absent where
there were none or no breakdown came back). The requests sit under the
report's `playercenter` keys, so a matchday whose report was opened this
session costs nothing, and the bench is still never asked.

**The breakdown stage is one query, not an observer per entry.** Every other
stage is a `useQueries` list, as in the report. This one is fifteen hundred
long, which would re-render the page once per answer and re-read every
observer each time; so it is a single query whose function walks the pairs
through `queryClient.fetchQuery` under the report's keys and options, and
ticks the progress bar at most four times a second.

### Absences

- **A matchday from before the league existed** answers the standings with no
  `sp` for anybody. It is skipped: no teamcenter is fetched for it and it is
  not a day of the season.
- **A manager before they joined** has no `sp` on that matchday's standings
  (or `pa: false`), so their teamcenter is not fetched and the day is an
  absence for them — never a zero, never a lost streak. A squad of nobody is
  treated the same way.
- The league is the membership **at the cutoff**. A manager who left before it
  is not in the story.

### What counts as this season's deal

Deals up to the cutoff matchday's last kick-off, and from **sixty days before
the first matchday** — the pre-season market is open weeks before kick-off,
and the previous season ended about three months before it. An older purchase
still closes a sale in the season; it is just not one of the season's deals.

### A sold starting-squad player is priced at the day he was dealt out

The transfer log holds buys and sales only. A player dealt out when the
manager joined is therefore sold out of nowhere, and the transfer cards
(*Börsenhaie* and its losing twin) used to leave him out for want of a
purchase price.

Now his **market value on the day he was dealt out** stands in for one. The
row reads like any other, *4,0 Mio. → 9,0 Mio.*: the *Startkader* label and
its date were taken off again on 2026-12-21, at Andreas's word.

**Each such player answers for himself**, since 2026-12-21. The day comes from
his own
[`transferHistory`](../api/players.md#get-v4leaguesleagueidplayersplayeridtransferhistory):
the last entry before the sale that names the manager as the one who received
him ([`acquisitionOf`](../../src/api/hooks/useSeasonWrapped.ts)). A `GRANTED`
entry is the starting squad, priced off his market-value series on that day; a
paid one is a purchase the manager's log did not carry, and its own fee is
used, as an ordinary purchase; a history that never names the manager leaves
the sale out.

Before that, **one** history per manager dated the whole squad — "a squad is
dealt out in one go". That priced every unexplained sale at the manager's
joining day, whatever way the player had actually reached the squad, and
Andreas saw values on *Teuer gekauft, billig vertickt* that matched nothing.
It costs one history per sold starting-squad player instead of one per
manager.

### One purchase closes one sale

The deals are a **timeline**, and both places that pair a sale with a
purchase read them as one since 2026-12-21:

- [`grantedSaleEntries`](../../src/api/hooks/useSeasonWrapped.ts) walks a
  manager's log oldest first: a purchase puts the player in the squad, the
  next sale takes him out. Every sale made while the log does not have him
  held is *unexplained* and is looked up in the player's own history — not
  just the first one per player. `acquisitionOf` then only accepts a receipt
  **after the manager's previous sale** of him.
- [`closedSales`](../../src/lib/wrapped/money.ts) stands a sale against what
  the manager did with the player immediately before it. If that was a
  purchase, that is the one; if it was another sale, nothing is known of how
  he came back and the sale is left out.

Before that a sale was closed against *the last purchase before it*, however
long ago. Andreas found the case: a player dealt out to manager A, sold,
traded round the league, bought back by A and sold again — and, the
re-purchase not being in A's log, the second sale was booked against the
starting-squad value: a twelve-million loss on a player who was never sold
below what was paid for him.

Checked on 2026-12-21 against league `13145405`: all twenty unexplained sales
there are `GRANTED` players, and the value in force on the grant day is the
figure Kickbase paid for a same-day sale, to the euro (Karaman, 9.224.644 €).
The league in which the wrong values were seen is not one this account is in,
so the fix is reasoned from the shape of the bug, not reproduced.

The stand-in is marked `isGranted` and **only closes sales**: it is no
purchase for the overpay, flop or bargain cards. Where the value series does
not reach back to that day, the sale is left out as before.

The log itself is read to its end — the first empty page — since 2026-12-16;
before that it was cut after eight pages, which could cost a busy trader the
pre-season deals.

## Not verified against a real league

- **Nothing here has been run against live data or seen in a browser.** It
  was built from [the API notes](../api/) and the fixtures; the agent's token
  is the usual reason, and the brief said to prefer the docs over probing.
  `npm run check` passes.
- **How the standings answer for a matchday before the league existed, or
  before a manager joined**, is read off one line of the report's docs (*no
  `sp`/`mdp` and `tv: 0`*). If a late joiner turns out to carry `sp: 0`
  instead of none, they will be counted present with an empty squad — which
  the squad check then still treats as an absence.
- **Das lange Nachspiel** has only been run against the fixtures, not a real
  season: neither how many player-days Kickbase corrects nor how long the
  paced breakdown stage takes on a phone has been seen.
- **The request count** is arithmetic, not a measurement. The events files
  were read live on 2026-12-16 (matchdays 1–13, every `eti` in them resolves
  in the catalogue); the wrapped itself has not been run over them in a
  browser.
- **The leaderboard on a real phone.** The height budget is reasoned, not
  measured; the long German titles (*Bis dass der Markt euch scheidet*) wrap
  to two lines and are the first thing to look at on a small screen.
- **Whether a transfer log reaches back across seasons** is unknown — hence
  the sixty-day guard.
- **Duel leagues** — as for the report, the account has none.

## Swiping between matchdays

The cards below the picker turn with a swipe, exactly as on
[Spieltag](matchday.md) and [Matchcenter](matchcenter.md): see
[Dritte Halbzeit](dritte-halbzeit.md#swiping-between-matchdays).
