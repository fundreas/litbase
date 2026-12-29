# Was wäre wenn — the transfer calculator

[← Back to index](../README.md) · Routes
`/leagues/:leagueId/whatif/:playerId` and `/leagues/:leagueId/squad/whatif`,
each with [a segment per tab](#one-scenario-three-tabs) ·
[`src/pages/WhatIfPage.tsx`](../../src/pages/WhatIfPage.tsx)

**Status: implemented.**

## Two scenarios, one page

The path picks which:

| Route | Question | Tabs | Reached from |
| ----- | -------- | ---- | ------------ |
| `/whatif/:playerId` | *What if I bought him?* | Gebot · Kader · Aufstellung | the [bid dialog](market.md#the-bid-dialog)'s *Durchrechnen* |
| `/squad/whatif` | *What if I sold them?* | Kader · Aufstellung | **⚗ Szenario** on the [Kader toolbar](squad.md#was-wäre-wenn--the-sale-scenario) |

**The second is the first minus its target.** One component, one set of state,
one subtraction: no player on the bench who is not yet yours, no *Gebot* tab,
no bid term in the projection. Everything else — marking players as sold, the
sandbox pitch the sales empty, the swap dialog, the legend, the ✕ — is the same
code with one fewer thing in it. The sale scenario is written up at the
[end of this page](#the-sale-scenario); everything between here and there
describes the purchase, which is the fuller of the two.

## What it does

One player, and the squad rearranged around buying him.

A bid is three questions, and the [bid dialog](market.md#the-bid-dialog) could
only ask the first:

| Question | Where it is answered |
| -------- | -------------------- |
| What will I pay? | *Gebot* — the dialog's own fields, on a page |
| Can I afford it? | *Kader* — mark the players you would sell to fund it |
| Is he worth it? | *Aufstellung* — put him in the eleven and see who leaves |

The answers move each other, which is why they are on one page: a sale raises
the budget the bid is spent from, and a purchase only earns its fee if it
changes the XI. The figure that ties them together sits **under the header** —
the budget as it would stand once the transfer went through — on every view
except the pitch, which wants the height and changes nothing about the money.

## The header, and what pins

```
┌──────┬────────────────────────────────────┐
│ img  │ Szenario   +22 Pkt. [⚖ 2/3 ⌄] ✓  ✕ │
│      │ Kevin Be… 1.163 11/11              │
├──────┴────────────────────────────────────┤
│  Budget nach dem Transfer  [Optimieren]   │   not on Aufstellung
│  −5.900.000 €                             │
└───────────────────────────────────────────┘
```

The header is one bar of the app header's height, on **every** tab, and says
**Szenario** first: the tabs below it look exactly like the real squad page's,
and nothing done on them is real until a button says so. A purchase adds whom it is about — his
portrait, flush on the left as every list in the app draws a player, and his
name. A sale is about the squad, which has no one face, so it wears the flask
of the link that opened it. The ✕ at the right-hand end leaves the scenario
from any tab. The ✓ beside it is there only while there is
[an eleven to save](#saving-the-eleven-for-real).

**Header and budget are one sticky block**, pinned at `--header-total`. A squad
of twenty is a page you scroll, and the answer has to stay legible while you
are marking the eleventh player at the bottom of it. They are one block rather
than two because both change height — the header when its
[bids panel](#the-bids-already-standing) opens, the budget with its working —
and a second block pinned under the first would have to know that height at
every moment. Stacked inside one, they cannot overlap.

The block bleeds `-mx-3` to the column's edges and starts at `-mt-4`, where it
will pin, so it does not jump on the first scroll. The space under the budget
card belongs to it, so rows disappear behind canvas instead of showing around
the card's rounded corners.

On a phone under 400 px the portrait narrows and the bids chip loses its
chevron, so that *Szenario* is never the word that gets cut. Beside the save
button the portrait or the flask goes altogether below 384 px.

## The points verdict

The projected budget answers *can I afford it*. The figure beside the title
answers *is it worth it*:

> **+22 Pkt.**
> 1.163 11/11

| | |
| - | - |
| **Scenario** | the expected points of the sandbox eleven on the third tab |
| **Baseline** | the expected points of the eleven Kickbase really has saved, read off the squad's `lo` slots by [`savedLineup`](../../src/lib/lineup.ts) — what the sandbox is seeded from |
| **Main figure** | scenario minus baseline: green above zero, red below, neutral at it |
| **Under it** | the scenario's total, and how many of its players have a figure |

**It is only there once the eleven differs from the real one.** A scenario opens
on the lineup as it is, and until somebody on the pitch is swapped, added or
sold there is nothing to judge. Selling from the bench does not bring it up, and
putting the real eleven back takes it away. A swap that comes out even does
read *0 Pkt.*

It sits in the **header** because that is on every tab, the pitch included,
where the budget block is not drawn. It fits the header's own two lines, so it
costs no height. It is worked out on every render from the state it describes —
a sale, a drag, *Optimieren* and *Verwerfen*, a bid switched off all move it at
once. The real eleven still counts a player marked as sold: losing him is what
the figure is there to show.

The sum is [`pointsVerdict`](../../src/lib/expectedPoints.ts), two
`expectedPointsTotal`s, so the total is **the pitch chip's by construction**.
The target and the counted bids' players need nothing special:
[expected points](squad.md#erwartete-punkte) are looked up by player id, owned
or not.

**Gaps are said, not filled.** A player with neither a guess nor a prediction
adds nothing, and the fraction says so, as the chip's does — in amber here:

| Fraction | Means |
| -------- | ----- |
| `11/11` | everybody in the scenario's eleven has a figure |
| `10/11` in amber | one of them has none and counts as nothing |
| `Basis 10/11` in amber | the scenario is complete, but the **real** eleven has a gap, so the difference is off by that player |

The tooltip and the screen-reader text spell out both sides. A short lineup
reads `10/10` and is the plain difference: like the chip, it charges nothing
for an empty slot. With no figure on either side — no matchday yet, no
prediction file, a competition the model does not cover — there is no verdict
at all, because a zero would claim the two elevens are worth the same.

*Optimieren*'s own total can be higher than this one: it stands a fit player's
season average in for a missing prediction, so that he is not benched for it.

## Saving the eleven for real

An eleven worked out here can be made the real one from the header, instead of
being rebuilt by hand on the squad page. The ✓ (*Als echte Aufstellung
übernehmen*) is on every tab, and only **while there is something to save**: the
owned part of the scenario's eleven is not the eleven Kickbase has.
[`lineupChange`](../../src/lib/lineup.ts) is that comparison. It is about *who*
is fielded, which settles the formation as well, since a formation is only the
count of the players' positions. Selling somebody who was on the bench anyway
therefore brings up no button.

**Only owned players are saved.** The target and the counted bids' players can
stand on this pitch, but not on Kickbase's. They are left out before the
comparison and before the write, and **nobody is put in their place**: who
covers until the transfer lands is the manager's to decide. A player marked as
sold is still owned; he is simply not in the eleven, so the save benches him.

An eleven with gaps goes out the way the
[squad page's](squad.md#persistence) does, through the same
[`lineupWrite`](../../src/lib/lineup.ts): eleven slots inside a real formation
that can hold it, or `/lineup/clear` when nobody owned is left.

**It asks first.** [`ApplyLineupDialog`](../../src/components/squad/ApplyLineupDialog.tsx)
says that the real lineup will be overwritten and names everybody who moves:

| Group | Who |
| ----- | --- |
| **Kommt rein** | owned, fielded here, not in the real eleven |
| **Geht raus** | in the real eleven, not in this one |
| **Bleibt weg** · *Noch nicht in deinem Kader* | fielded here, but not owned |
| *n Plätze bleiben leer.* | every slot the saved eleven has nobody in |

The confirm is a plain button, without the tick a
[sale](squad.md#sale-calculator) needs: a sale is final, a lineup can be changed
back. It sends one request, and *Abbrechen* sends none.

| Then | |
| ---- | - |
| **Saving** | the dialog stays, and neither it nor the header's button can be pressed again, until the squad has been read back |
| **Saved** | the scenario closes, back to wherever it was opened from, as it does after a bid |
| **Refused** | the reason is in the dialog, and the scenario is as it was |

A **running matchday** is treated as on the squad page, which locks nothing: the
save is sent, and if Kickbase refuses it, its reason is shown.

## Getting here

Reached from the **calculator button** (*Durchrechnen*) in the bid dialog,
which navigates with `replace`, so the page it opens is what a back press
leaves rather than the sheet it was opened from. The player is in the path and
**required**: there is no scenario without a target.

**`?bid=` carries the figure over.** Whatever was already typed into the dialog
seeds the field here, so crossing to the page is not a retype. It is an initial
value and nothing more — the field takes it at mount and the query is never
written again, because a URL that tracked every keystroke would put a history
entry behind each one. Absent or not a number, the amount falls back to the
listing's baseline exactly as the dialog's does.

## The bids already standing

A manager with three live bids does not have the budget the app prints for him.
He has that budget minus three purchases that could all land tonight — so the
scenario counts them. A chip in the header says how many (`⚖ 2/3`), and opens
the panel that decides which:

```
┌─────────────────────────────────────────┐
│ img  Szenario              [⚖ 2/3 ⌃]  ✕ │
├─────────────────────────────────────────┤
│ 2 von 3 Geboten angenommen  −8,2 Mio ●─ │
├─────────────────────────────────────────┤
│ (img) Hofmann              −3,1 Mio  ●──│
│ (img) Undav                −5,1 Mio  ●──│
│ (img) Führich              −4,2 Mio  ──○│
└─────────────────────────────────────────┘
```

**Every bid counts until it is switched off**, because that is the honest
reading of *what if*; each is switchable, because the opposite reading is
honest too — bids are lost far more often than they are won, and a scenario
that insisted on counting them would be a different kind of wrong. The chip is
absent entirely when no bid is standing, which is most of the time.

**One bid at a time, not all or nothing.** The panel's first row flips the
lot, which is the quick answer and the only one a manager with a single bid out
needs. Under it is one row per standing bid, with the player's portrait, his
surname, *what was bid for him* and a switch — and that is where the real
question gets asked: *this* one I expect to win, those two I do not, so what
does that leave me? A single global switch could only ever answer the two
extremes of that, and with three bids out neither extreme is what the manager
believes.

The panel is **shut to begin with**: the chip's count is the whole answer most
of the time, and the panel takes its height from the page underneath. It is
capped at a third of the screen and scrolls inside, because the block it opens
in is pinned. It stays in the market's own order rather than sorting by amount,
because a list that reorders itself as you switch rows off is a list you lose
your place in. The first row's pill takes a third, **mixed** state — the knob
stopped halfway on a dimmed track — whenever some are counted and some are not,
and the figure beside it is always the **counted** sum, which is the one that
left the projected budget.

The exclusions are held as a **set of ids**, not a set of inclusions: a bid
placed or lost while the page is open then joins or leaves the reckoning on its
own, where a list of inclusions seeded at mount would silently drop it.

Switched-on bids move **two things**:

- the **projection**, which loses `Σ ownOffer` and says so in its working:
  *3 offene Gebote −12,4 Mio.*, a separate term from the *Gebot* being typed on
  the offer tab;
- the **squad**, because the players would arrive. They go to the
  [Aufstellung](#aufstellung) tab's bench — benched, like the target, since a
  bid that has not been accepted has not picked itself — and **not** to the
  [Kader](#kader) list, whose every row is a player you could sell and none of
  these is yours yet.

They are built from the **market listing** rather than a detail request each. A
market row already carries the name, the portrait, the club, the availability
mark and the lineup probability, which is everything the pitch draws; what it
cannot say is points, and the pitch never asks.

**They do not move the rules.** `committedElsewhere` — what the offer tab's
ceiling is measured against — stays the full sum whatever the switches say,
because Kickbase counts every live bid against the 33 % ceiling whether or not
this page is imagining it accepted. A rule that moved with a checkbox would be
a rule about the checkbox. Same principle as
[the rules are the real ones](#nothing-happens-here-except-the-bid-and-the-saved-lineup) below.

The panel opens from the **header** rather than in the budget block it is mostly
arithmetic for, because it is the only control every tab is subject to — and
the budget block is not drawn on the pitch, which is where its players appear.
A tab of its own, which is the other obvious place for a list this size, would
have the same fault from the other end: you cannot switch a bid off while
looking at the eleven it changes.

## The day the sales happen on

Market values move every night, and a squad's does not move as one: half of it
is climbing while the other half bleeds. So *when* you sell is a real question,
and the scenario lets it be asked — a row of day chips at the foot of the
budget block, and the whole page reprices itself onto the day you pick:

```
┌─────────────────────────────────────────┐
│ BUDGET NACH DEN VERKÄUFEN               │
│ 14.182.000 €                            │
│ Budget 1.900.000 € · 3 verkauft         │
│ +12.282.000 € (+310.000 € ggü. jetzt)   │
├─────────────────────────────────────────┤
│ VERKAUF  (Jetzt)(Fr., 3.)(Sa., 4.)(So.… │
└─────────────────────────────────────────┘
```

The figures are the **market-value forecast** — the same nightly
[litbase-foresight](player-detail.md#the-forecast-on-top) run the player page's
market tab heads its list with, one static JSON file per player, read through
the same cache entries. What is new is only that the scenario asks for the
**whole squad's** files rather than one player's.

**The chips are the run's days, not the calendar's.** The file carries five,
and the night takes one of them away at a time, so a picker built out of
`today + 1 … + 5` would offer a day half the squad has no number for. The
union of what the files actually hold, minus everything the recalculation has
already overtaken, is what gets a chip — which is why the forecasts are fetched
whether or not a day is picked. They are ~300-byte files on a CDN; the page
already fires one Kickbase detail request per player without a lineup
probability, against a far heavier endpoint.

**"Jetzt", not "Heute".** Kickbase moves every value at 22:00 German time, so
before then *today's* value is still a prediction and the figure on screen is
last night's — which is exactly why the first chip beside it can carry today's
own date. Two chips reading *Heute* and *Fr., 3.* on a Friday the 3rd would be
a riddle; a now and a date are not. It is the same cut `forecastAhead` makes on
the player page, made against the clock instead of against a history.

**Every row reprices, not just the total.** With a day picked, each Kader row
shows what *that* player would fetch on it, wearing the same `FC` chip the
player page's forecast rows wear, and the line underneath swaps the toolbar's
delta for the one comparison a future price has — its distance from the value
standing now. A total adding up to tomorrow's prices over a list showing
today's would be two answers on one screen. The toolbar's own
[value toggle](squad.md#24-h-oder-seit-kauf) goes away while that is on: neither
of its two answers is in the rows for it to switch between.

**A player the forecast cannot reach keeps his real value** — he joined after
the last run, or his file is a run older than the rest and stops short of the
last chip. He is counted at today's market value in the rows and in the sum,
and the working says how many such players there were (*2 ohne Prognose*): a
total that is part fact and part prediction has to say which parts. Answering
with the nearest day the file *does* hold would quietly mix two dates into one
figure.

**The delta is printed, not implied.** *(+310.000 € ggü. jetzt)* beside the
proceeds is the figure the whole control exists for — whether waiting is
actually the better move — and it is a few per cent of a squad, which is not
something anyone reads off two totals seen a minute apart.

**It is gone where there is nothing to pick:** outside the Bundesliga, which is
the only competition the run publishes for, and on the Aufstellung tab along
with the rest of the budget block. What day you sell on is not a question about
who you would field.

**Nothing else moves with it.** The bid's own rules, the 33 % ceiling and the
team value behind it are all still measured on today — see *the rules are the
real ones* below. The sale day is the scenario's arithmetic, not Kickbase's.

## Optimieren

The button in the budget block works the scenario out itself — see
[`optimizeScenario.ts`](../../src/lib/optimizeScenario.ts). Its
[dialog](../../src/components/squad/OptimiseDialog.tsx) asks which of two
questions it should answer:

| Mode | Sells | Fields |
| ---- | ----- | ------ |
| **Budget ausgleichen** (default) | as little as closes the gap, never a locked player | the best eleven that leaves affordable |
| **Nur beste Elf** | nobody, and clears sales already marked | the best eleven out of the whole squad, whatever the budget says |

Best means the most expected points. In both modes the eleven may include the
target and the counted bids' players. The locks are hidden in the second mode,
where there is nothing for them to protect, and kept for the next run that does
sell. *Verwerfen* in the summary puts the scenario back, marked sales included.

## Nothing happens here, except the bid and the saved lineup

The sales are **hypothetical**. Nobody is sold, no `POST` is sent, the squad
and the budget are untouched. Marking a player is a set of ids in memory.

Rearranging the lineup is hypothetical too, and it is the one that needed saying
in code: the editor runs as a **sandbox** — `useLineupEditor({ persist: false })`,
see [`useLineupEditor`](../../src/components/squad/useLineupEditor.ts). Without
that flag the page would quietly post every drag over the manager's real lineup
on a 600 ms debounce, players he does not own included.

**Two things are real, and each is a button that says so:**

| Button | Sends |
| ------ | ----- |
| *Bieten* / *Gebot ändern*, *Gebot zurückziehen* | `POST …/offers` and the `DELETE`, the market's own mutations, unchanged |
| ✓, then *Übernehmen* | one `POST …/lineup` (or `…/lineup/clear`) — see [saving the eleven](#saving-the-eleven-for-real) |

The asymmetry is the point: the scenario exists to be *decided*, and these are
the decisions. Sales are not among them; those are made on the squad page.

**The overdraft is named, not implied.** Kickbase lends against team value and
charges interest on the overdraft, so a negative budget is a normal state and
the projection takes **three** colours rather than two: green while the
purchase fits, amber while it borrows, red past `floor(basis × 0.33)` — team value, less an already negative budget — where
the bid would be refused outright. Under the figure sits the allowance itself —
*Minus möglich bis −32,9 Mio. (33 % vom Teamwert)* — and beside it what the
ceiling leaves for this player once every other standing bid is counted. Same
rule from the two ends a manager thinks about it from: how deep may I go, and
what may I write in the field. Both lines are absent when team value is
unknown, which is the only honest thing to say then.

The same allowance line is now under the field in the
[bid dialog](market.md#the-bid-dialog) too, for the reader who never opens this
page: *Erlaubt … – 34.000.000 €* on a budget of two million is unreadable
without it.

**The rules are the real ones.** The 90 % floor, the league's underpay setting
and the 33 % ceiling — see [what Kickbase refuses](market.md#what-kickbase-refuses)
— are checked against the budget and team value **as they stand**, not as the
scenario imagines them. Kickbase would refuse a bid funded by a sale that has
not happened, and a submit button that let one through would be lying about
which of the two figures on screen the server reads. So both are visible: the
projected budget is what the manager is planning with, and the field's own hint
is what the server will allow.

## One scenario, three tabs

The shared [`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx), as on the
[squad](squad.md#the-bottom-bar) and [market](market.md) pages, and the active
tab is the last segment of the path:

| Tab | Purchase | Sale |
| --- | -------- | ---- |
| Gebot | `/whatif/:playerId` | — |
| Kader | `/whatif/:playerId/squad` | `/squad/whatif` |
| Aufstellung | `/whatif/:playerId/lineup` | `/squad/whatif/lineup` |

The bar navigates with `replace`, so a back press leaves the scenario instead
of walking through every tab visited in it, and each tab's link carries the
query along, so `?bid=` stays put. The **Kader** tab wears the number of
players sold as its badge, where the other two tabs can see it.

They were head tabs until 2026-12-29, on the argument that these are steps in
one piece of work rather than views of data that is simply there. The state is
still shared, but that is no reason for a second kind of tab: the page is the
squad page's two views plus a bid, and switches them the same way.

**The scenario is component state, so a tab switch must not remount the page.**
It does not, because every route above is a sibling rendering the same
`<WhatIfPage />` element, which React keeps mounted.
[`WhatIfPage.test.tsx`](../../src/pages/WhatIfPage.test.tsx) checks it on the
app's own route entries.

Only the tab that is showing is mounted, so none of the state can live in a
tab. Three pieces of it, held by the page:

- the **bid**, typed on one tab and felt on the budget line above the next;
- the **sales**, marked on the Kader and paid into that same line;
- the **lineup**, which the sales take players out of and the purchase adds one
  to.

### Gebot

The bid dialog's contents, on a page:
[`OfferFields`](../../src/components/market/OfferFields.tsx) is shared between
the two so there is one implementation of the field, its bounds, the
market-value difference and the ± shortcuts. What differs is the frame and the
buttons — and where the withdraw lives: the dialog puts it as an ✗ on the field
it undoes, the page has room for a labelled *Gebot zurückziehen*.

**Every exit is a back press.** *Bieten*, *Gebot zurückziehen* and *Abbrechen*
all `navigate(-1)`, landing on the market the dialog was opened from, as does
the ✕ in the header. The scenario is memory only, so a forward press
builds a **fresh** one out of whatever the squad and the market then say — the
sales it imagined are not waiting to be re-imagined.

### Kader

The squad page's own list ([`PlayerListTab`](../../src/components/squad/PlayerListTab.tsx))
in **calculator mode, permanently**: `forSale` is never `null` here, so the
mode never has to be entered — the page *is* the mode. A tap on any row marks
that player as sold in this scenario; the row takes the accent outline the sale
calculator uses.

**The green shirt is the scenario's, not the saved lineup's.** It is lit for
exactly the players on the third tab's pitch, whoever put them there — a drag,
the swap dialog, *Optimieren* — and goes out the moment a player is marked as
sold. Un-marking him puts him back where he stood, unless his place has been
filled since: then he stays on the bench. Until 2026-12-29 a sold player kept
his shirt, and coming back could make a twelfth man; see
[`useLineupEditor.test.tsx`](../../src/components/squad/useLineupEditor.test.tsx).

Each row ends in the squad page's
[two-deep fixture track](squad.md#tap-it-for-five), the next two opponents, and
a tap on it brings up the next five, as it does there. It is the one part of
the row that does not sell him. The expected points are those of the first of
the two.

With a [sale day](#the-day-the-sales-happen-on) picked, every row prints what
that player would fetch on it instead of what he is worth now.

The **target is not in this list.** Every row here is a player you could sell,
and he is the one you are buying — he appears where that means something, on
the bench of the third tab. (He carries one placeholder figure wherever he is
drawn, a profit of `±0`, because there is no purchase price to be up or down on
yet.)

### Aufstellung

The pitch ([`LineupTab`](../../src/components/squad/LineupTab.tsx)), seeded from
the real `lo` slots — so it opens on the eleven that is actually fielded — and
fed the squad **minus** whoever the Kader tab has sold. Two consequences, both
of them the reason the tabs are on one page:

- a player marked for sale **leaves the pitch** the moment he is marked, and is
  not on the bench either;
- the **target is available**, benched, and can be brought on like anyone else
  — including through the swap dialog when his position is full.

The formation rules, the incomplete-lineup penalty and the swap dialog are the
squad page's, unchanged. The one thing missing is the *Speichern …* line, and
that is the sandbox: nothing is saved until the header's
[✓](#saving-the-eleven-for-real) is pressed. The projected-budget block is
gone from this tab as well — the pitch sizes itself down to the window, and
those were four lines of height taken from the view that has least of it.

## The sale scenario

`/leagues/:leagueId/squad/whatif`. **Nothing is being bought, so there is no bid
to send.** The one request this version can make is
[saving the eleven](#saving-the-eleven-for-real); the sales stay hypothetical
here as well.

It exists because the [sale calculator](squad.md#sale-calculator) on the squad
page answers half the question. *What would I have* is arithmetic it can do in
its own header bar. *Who would I be fielding* needs the pitch, a bench the sold
players have left, and a lineup editor that saves nothing on its own — and that is a page
rather than a mode, which is why the flask is a link.

What differs from the purchase, and nothing else does:

- **No *Gebot* tab**, and the scenario opens on the Kader rather than on it.
- **The header carries a flask instead of a portrait.** A sale scenario is
  about the squad, and the squad has no one face; the subtitle reads
  *Verkäufe, durchgerechnet*.
- **The projection loses its bid.** The label is *Budget nach den Verkäufen*,
  the working is the budget and the proceeds, and the overdraft lines are gone
  with the bid — selling only ever moves a budget upwards, so there is no floor
  to warn about. Before anything is marked the working says *Spieler zum
  Verkaufen antippen*, the same nudge the sale calculator puts under its own
  total, so a figure that equals the budget does not read as a page that failed
  to load.
- **Unless bids are standing**, which is the one thing that spends money here.
  With any of the [offers](#the-bids-already-standing) counted, the label
  becomes *Budget nach den Transfers* and the overdraft allowance comes back —
  the *Gebot höchstens* half of that line does not, since there is no bid to
  bound. The same per-bid list is in this scenario's header too: *what if the
  two I expect to win land and I sell these three to pay for them* is the
  fuller version of the question this page exists for.
- **The sale day is the same control**, and it is this scenario it was built
  for: *what would these three bring if I held them until Sunday* is the whole
  question a sale-only scenario is asking.
- **The market is not waited for.** The listing and the team value are the
  purchase's business; this scenario needs the squad and the budget, which it
  already has, so it renders as soon as they land.

The Kader tab is the same permanently-on calculator, the Aufstellung tab the
same sandbox pitch, and a player marked on the one leaves the other the moment
he is marked. That last sentence is the whole feature.

## Not built

**The scenario is not shareable and does not survive a refresh.** The target is
in the URL and so is the opening bid; the sales and the arranged XI are not. Putting them there would
mean a query string long enough to be its own bug, and the page is a decision
taken in one sitting.

**Team value does not move with the sales.** The 33 % ceiling is computed from
team value as it stands, which is the honest thing for a *rule*, but it means
the ceiling shown does not reflect a scenario that sells half the squad. That
is the same conservatism the rules paragraph above describes, noted here
because it is the one figure a manager might expect the scenario to move.
