# Squad — "Mannschaft"

[← Back to index](../README.md) · Routes `/leagues/:leagueId/squad`,
`/leagues/:leagueId/squad/lineup` and `/leagues/:leagueId/squad/live` ·
[`src/pages/SquadPage.tsx`](../../src/pages/SquadPage.tsx)

The signed-in manager's own players, in views that are **separate routes**,
switched by a [bottom tab bar](#the-bottom-bar):

| Route | View | Content |
| ----- | ---- | ------- |
| `/squad` | **Kader** | The full squad, as a grouped list (below) |
| `/squad/lineup` | **Aufstellung** | The interactive lineup on a pitch ([see below](#lineup-tab)) |
| `/squad/live` | **Live** | The running matchday, scoring as it happens ([see below](#live-tab)) — **only while one is being played** |

**The pitch is nested under the squad**, not a sibling at `/lineup`. It always
was the squad seen another way, the URL now says so, and the drawer's prefix
match in `isNavItemActive` lights *Mannschaft* for both without a special case.
The old `/lineup` is kept as a redirect — a route `loader` returning
`redirect()` rather than a relative `<Navigate>`, because how `..` counts a
pathless layout route is a subtlety that fails silently.

All three routes render the same component; the active view is derived from the
last path segment rather than held in local state, so each is linkable,
survives a refresh, and can be opened straight from the nav drawer. The bar
navigates with `replace`, so flicking between them does not fill the history
stack — back leaves the page instead of walking through every visit.

They all read the same `useSquad` query, so switching costs no request. The
list lives in [`PlayerListTab`](../../src/components/squad/PlayerListTab.tsx),
the lineup in [`LineupTab`](../../src/components/squad/LineupTab.tsx) and the
live view in [`LiveTab`](../../src/components/squad/LiveTab.tsx); the page
itself only owns loading, error and empty states plus the shell.

**The Kader and the pitch edit the same lineup.** The state and every mutation
live in
[`useLineupEditor`](../../src/components/squad/useLineupEditor.ts), held by an
inner `SquadViews` component and passed to both — a hook cannot sit behind the
page's loading and error returns, and the squad it seeds from only exists after
them. The swap dialog is rendered once at that level too, since either tab can
open it. Two copies of this state would let the views disagree; the list
previously dodged that by reading the server's `lo` instead, which lagged by a
save round trip.

The **live view is mounted outside `SquadViews`**, next to it, precisely
because it edits nothing: it has no use for the editor, the swap dialog, or the
probability and status lookups those two share, and mounting it inside would
have a read-only screen firing a fan-out of ~25 requests it never renders.

## The bottom bar

[`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx), shared with the
[player detail page](player-detail.md#why-this-page-has-a-bottom-bar).

This is not a return of the global bottom tab bar that
[Navigation](../routing-and-layout.md#navigation) describes removing — that one
duplicated the drawer and cost a row of height on every screen. This one
switches between views of the page you are already on, exists only while
that page is open, and sits where a thumb already is.

Each tab is a real `<Link>`, so every view is linkable and middle-clickable.

**The third tab comes and goes.** *Live* is only in the bar while a matchday is
being played, and it is **appended** rather than inserted between the two
permanent tabs — a tab that appears is easy to ignore, but two tabs that slide
sideways under a thumb which had learned where they are is not.

### It is fixed, not sticky

It was `sticky bottom-0`, and it was **reported scrolling out of view**.

Sticky only holds an element against the viewport while its containing block
still reaches past it, so it is never more reliable than the height chain above
it — and this one is unusually tangled: `min-h-dvh` on
[`AppShell`](../../src/components/layout/AppShell.tsx)'s root over a
`min-h-0 flex-1` row, then a well each page subdivides with more of the same.
Which link gives way was not run down. What settled it is that a bar whose
visibility depends on six ancestors agreeing about their heights is the wrong
shape of answer to "always on screen".

Loosening the chain is not available anyway: that `min-h-0` is what lets a pitch
size itself *down* to the window, which is most of what the lineup views are. So
the bar stops depending on the chain at all.

**It no longer asks anything of the page.** The old arrangement carried a
contract — wrap the content in a `min-h-0 flex-1` box or the bar sits halfway up
a short screen — which every page using it had to remember. The bar now reserves
its own footprint in the flow with a spacer, so the last row of a list clears it
and a short page still gets the bar at the bottom. The pages keep their
`min-h-0 flex-1` boxes because the *pitches* need them, not because the bar does.

At `lg` and up a fixed bar would lie across the [sidebar](../routing-and-layout.md#navigation),
so it starts where that column ends (`lg:left-64`) and centres its own contents
at the well's `max-w-well`, which lines the tabs up with the page above them at
every width.

The spacer carries `bleed-pb-safe`, which cancels the content well's own
`pb-safe`: the fixed bar covers that strip itself, and counting it twice would
leave a gap under the last row.

## Header — Kader only

| Element | Source | Notes |
| ------- | ------ | ----- |
| Title | — | *Mannschaft* |
| Subtitle | `useSquad` | `20 Spieler · 194,400 M € Gesamtwert` |
| Budget chip | `useLeagueManager` | **Green at or above zero, red below** |
| Legend button | — | Opens `SquadLegendDialog` |

**The lineup view has no header at all.** The pitch is the page there, and a
title, a squad count, a total value and a budget were four lines of height
taken from it on exactly the screens where it has least — for facts that are
either obvious (you are looking at your own team) or belong beside the transfer
decisions they inform, which is the Kader view. The legend button was the one
thing worth keeping and moves to the [bench heading](#lineup-tab).

The **budget chip** is its own small query (`/leagues/{id}/me`), which the
events page has usually filled already. Kickbase lets a budget go negative — an
overdrawn manager pays interest — so the sign is a state worth seeing without
reading the number, and it belongs next to the squad because every transfer
decision starts here.

Tapping it opens the [sale calculator](#sale-calculator).

## Sale calculator

*"What would I have if I sold these?"* — a mode, not a panel.

Tap the budget chip and the page header is **replaced** by the calculator:
tapping a player now marks him for sale instead of opening him, the lineup rail
disappears from the rows, and the bar keeps a running total. An ✕ leaves.

```
┌────────────────────────────────────────┐
│ ⌂  Mannschaft                    ☰  ⏻ │   the app header
├────────────────────────────────────────┤
│ 🧮  75,5 Mio. €        [Verkaufen]  ✕ │   pinned at --header-total
│     3 Spieler · 24,5 Mio. € Erlös      │
└────────────────────────────────────────┘
```

| Shown | From |
| ----- | ---- |
| The figure | `budget + Σ marketValue` of the selected players — green, or red if still negative |
| Subtitle | how many are marked and what they add up to; before anything is, the prompt to tap |

**Header-height and sticky.** The bar is `h-(--header-h)` — the same height as
the app header — and pins at `--header-total`, the header plus whatever the
notch adds, which is the offset the sidebar already uses. Scrolling a squad of
twenty looking for the next player to mark must not take the total off screen;
a total you have to scroll back up to read is one you stop consulting.

One figure, not three. The projected budget is the answer, the count and
proceeds are the working and go underneath at subtitle size, and the budget as
it stands is gone — it is one tap away, on the chip this bar replaced.

The bar is replaced rather than added to because the rows quietly change
what they do: a heading still reading *Mannschaft · 20 Spieler* over rows that
now select instead of navigate would be the wrong kind of quiet.

**The rows themselves look exactly as they always do**, lineup rail included —
whether a player is in your eleven is precisely what you weigh while deciding
to sell him, so hiding it took away the fact the mode is for. What changes is
only what a tap *does*: the whole row becomes one target that marks the player,
and the rail renders as a plain `<span>` with the same classes, because a
button cannot nest inside a button. One target, one meaning; a row that kept
two live controls would make every tap a question about which one you meant.

**Nothing on the bar is a transaction.** The figures are arithmetic on the
squad's own market values and no request is sent by marking anybody. Kickbase's
real sale price is whatever the market pays, which equals the market value only
for a sale back to the computer — which is exactly the sale *Verkaufen* makes,
and why the projected figure is honest for it.

*Verkaufen* appears the moment a player is marked, and does one thing: open the
[sale dialog](#selling). Nothing sells from the bar itself.

## Selling

[`SellDialog`](../../src/components/squad/SellDialog.tsx). The selection
**named**, the proceeds stated, and a confirm that has to be *armed* first.

```
┌──────────────────────────────────────┐
│ 3 Spieler verkaufen                  │
│ Erlös          24.512.000 €          │
│ Budget danach  75.512.000 €          │
│ ┌──────────────────────────────────┐ │
│ │ (o) Uduokhai      ABW    4,9 Mio │ │
│ │ (o) Bachmann      MF     652 Tsd │ │
│ │ (o) Tah           ABW   33,0 Mio │ │
│ └──────────────────────────────────┘ │
│ [☐ Ja, endgültig verkaufen         ] │
│ [ Abbrechen ] [     Verkaufen      ] │
└──────────────────────────────────────┘
```

The dialog lists the players **by name** rather than repeating the count. The
calculator is a mode you drift through, tapping rows and watching a number; the
tap that opened this dialog is the first one that meant anything, and *3
Spieler* will not catch the row marked two minutes ago and forgotten.

**The confirm has to be armed with a tick** —
[`ConfirmCheckbox`](../../src/components/ui/ConfirmCheckbox.tsx), *Ja, endgültig
verkaufen*, above the action row. *Verkaufen* is disabled until it is set, and
then a single tap fires the sale. A dialog asking "are you sure" is answered by
the same reflex that opened it: two taps in the same place, half a second apart.
The tick is a second, different target with a sentence of its own, so the answer
is given somewhere else before the button will take a tap.

It replaced a **two-second hold** on the button itself. That was awkward with a
mouse — nobody holds a mouse button down — and not much better on a phone, where
a long press competes with the system's own. The tick works the same with a
mouse, a finger and a keyboard.

A partial failure clears the tick: the dialog stays open on a shorter list,
which is a new question.

On the way through: one `POST` per player, **sequentially**, then the whole
league key is invalidated — the squad has lost players, `/me` has a new budget,
the lineup behind them has changed shape. Then the dialog closes and the
calculator mode ends. A **partial** failure keeps the dialog open and names who
did not go; the squad behind it has already dropped whoever did, so the list
shrinks to exactly what is left to explain.

### The endpoint, and what is not known about it

`POST /v4/leagues/{leagueId}/market/{playerId}/sell`, with **no body**.

The verb is established: `OPTIONS` on that path answers `405` with
`allow: POST`. That is worth stating because the two public v4 collections
disagree with each other *and* with the server here — one documents a `DELETE`
named *Accept Kickbase Offer*, the other a `POST` that lists the player on the
market. Only `POST` is allowed.

**The body was never confirmed, and deliberately so.** A sale cannot be undone,
so it was not fired against a player the account owns. What was established
without selling anything: with no body *and* with `{}`, a player the account
does not own answers `500 NotFound` — the ownership check, not a validation
error — so an empty body at least reaches that far. Anything more precise costs
a real player. If Kickbase turns out to want a price in there, this is the first
place to look.

Selection is a tinted ground and an accent edge down the left, no fill and no
checkbox: the row is already dense, tinting the whole surface would fight
everything on it, and a checkbox would add a second target to a row that is
itself the target.

State is one `ReadonlySet<string> | null` — `null` is "off" — so the mode and
the selection cannot disagree, and leaving drops the selection by
construction. Switching to the lineup view clears it: that view has no header
to show the total in.

## Kader — one grouped list

The squad as rows, grouped by position, with the
[what-if scenario](#was-wäre-wenn--the-sale-scenario)'s flask and the reading
switch above them.

```
  Mannschaft                    [51,0 Mio. €] [i]
  20 Spieler · 194,4 Mio. € Gesamtwert

  [⚗ Szenario]                         [⏱ 24 Std.]
  TW · 2
  ┌──────────────────────────────────┐
  │▮[img] Nübel          10,5 Mio. € │▣▫▫│
  │       ★  ◆12            +2,2 Mio │🏠 │
  └──────────────────────────────────┘
```

**There was a grid, and it is gone.** A second layout put every player's
portrait on a third of a screen and took away the three things the row is read
for — the lineup rail, the market value and its overnight move — leaving a wall
of faces that answered nothing a manager opens this page to ask. One layout
means the toolbar's remaining controls are never about something that is not on
screen, and the stored `litbase.squad.view` preference is gone with it.

What is left on that line is one switch over **what the rows say**, not over
how they are arranged: [24 h or seit Kauf](#24-h-oder-seit-kauf). There was a
second — *Werte oder Spielplan*, which swapped the money at the end of every row
for a strip of four opponent crests — and it is
[gone](#werte-oder-spielplan-removed). The line is drawn only when it holds
something: on the [scenario](whatif.md)'s own Kader, where every row is already
priced for a chosen day, it has nothing left to carry and the page gets the
height back.

### Was wäre wenn — the sale scenario

**⚗ Szenario**, at the left end of the toggle's own line, opening
`/leagues/:leagueId/squad/whatif`: the squad and the pitch as they would be
after a round of sales, none of which happen. It is the
[what-if page](whatif.md) with the purchase taken out of it — two tabs rather
than three — and it is documented there.

It is **a link, not a mode**, and that is the difference from the
[sale calculator](#sale-calculator) one control to its left on the header. The
calculator answers *how much would I have*, in place, without leaving the page,
which is the right shape for a question about one number. *Who would I be
fielding afterwards* needs the pitch, a squad the sales have been taken out of
and a lineup editor that writes nothing back on its own — that is a page, so the flask
goes to one and a back press is the way out.

A flask rather than a third calculator glyph: the wallet chip and the
calculator bar are already the arithmetic on this page, and a third one beside
them would say "one of these does sums" and nothing more. This one is an
experiment — nothing inside it is real until
[its lineup is saved](whatif.md#saving-the-eleven-for-real) on purpose.

It is **named**, unlike the two switches across the row. A destination has to
be guessed at from a lone glyph; each switch names the state it is in and
changes the page you are already on, so neither needs a word for where it goes.
Everything else about the three is the same — height, border, rounding — so
they read as one toolbar held apart at its two ends: where the squad can be
*taken* on the left, what the rows are *saying* on the right.

The link pushes itself left with `mr-auto` rather than the row being
`justify-between`. The switches' place is the right edge and they have to keep
it on the what-if page's own Kader tab, where there is no link beside them to
be spread away from.

The flask is **hidden while the sale calculator is on**. In that mode a tap on
a row already means "sell him"; a second, quieter door to a *hypothetical*
version of the same word would be the same verb with two meanings on one
screen.

### A card per position, rows flush inside it

The list's rows sit **directly one after another**, divided by hairlines, in one
card per position — the shape the [market](market.md#a-card-per-group-rows-flush-inside-it)
and the [activity feed](events.md) have. Twenty separate cards with 8px of page
between them made every gap a small question about whether the next row still
belonged to the position above; closed up, nothing separates two rows inside a
group at all, and the card's **rounded ends** are what make a position read as a
set — it opens, and under the last player it closes.

The heading stays outside the card, on the page, so each position is an
independent block rather than a section of one endless list.

Two consequences for the row itself. It carries **no border and no rounding of
its own** — the card is `overflow-hidden`, which clips the first and last rows
to its corners and is what lets a row bleed its portrait to its own edge. And a
player marked for sale in the [calculator](#sale-calculator) is marked by a
tinted ground plus a 2px accent edge down the left rather than by a ring around
the card he no longer has; the edge is drawn transparent on every other row, so
a marked row does not shift its contents against its neighbours.

## Grouping and ordering

Players are grouped by position in fixed football order — **TW → ABW → MF →
ANG** — and within each group sorted by market value descending, so the most
valuable player leads.

The order comes from a `POSITION_ORDER` constant rather than from the API,
which returns players in lineup-slot order. Empty groups are filtered out, so
a squad with no forwards shows no ANG heading.

Position codes and their German labels are centralised in
[`models.ts`](../../src/api/models.ts) (`toPosition`, `POSITION_LABEL`), not
duplicated here.

## Row anatomy

| Element | Source | Notes |
| ------- | ------ | ----- |
| Lineup rail | `editor.isFielded()` | Full-height **button**, accent-tinted with a solid shirt when fielded, faint outline when not |
| Image | `player.image` (`pim`) | Full-bleed portrait via `Avatar fill` — no padding, flush against the rail, inner edge masked |
| Name | `player.lastName` | Last name only — first names rarely fit |
| Status mark | `player.status !== 0` | `PlayerStatusBadge` — red card when suspended, white cross in a red disc otherwise, tooltip from `stxt` |
| Probability | `startProbability` (`prob`) | Glyph only, on its own line under the name — beside the expected-points chip |
| Market value | `marketValue` | Compact euros, tabular figures |
| Value change | `marketValueChangeDay` (`tfhmvt`) **or** `profitLoss` (`mvgl`) | Signed, coloured green/red, with a ↗/↘ mark; `–` when unknown, grey at zero. [Which of the two](#24-h-oder-seit-kauf) is the toolbar's choice |
| Club | `useTeamDirectory` | The crest **watermarked behind the row**, 13 %, cropped and faded — the same badge the [market](market.md#two-crests-and-they-mean-different-things) draws, from [`ClubWatermark`](../../src/components/player/ClubWatermark.tsx). It costs the row no width, which is why a Kader row can carry the club at all |
| Fixture panel | `useUpcomingMatchdays` | Full-height **button** on the right carrying the [opponent track](#the-fixture-track--two-deep-five-on-a-tap): the next **two** opponents, one behind the other, each a crest with its house/aeroplane chip. The leading one is the **next** opponent, see [below](#the-opponent-is-the-next-one-not-the-current-matchdays). A tap brings up five — it is always there now, the four-crest strip that used to replace it having [gone](#werte-oder-spielplan-removed) |
| Expected points | `localStorage` + [pointcast](#woher-die-prognose-kommt) | Chip **beside the probability glyph**, under the name — **orange** for the model's prediction, **accent green** once the reader has entered his own figure. The row only shows it; it is [entered elsewhere](#where-it-is-entered) |

The lineup rail is **always rendered** and only tinted when the player is
fielded, so rows stay aligned either way. It is also the row's lineup control:

| Rail tapped on | What happens |
| -------------- | ------------ |
| A benched player, position has room | Fielded immediately, saved |
| A benched player, position full | The **swap dialog** opens — same one the pitch uses |
| A fielded player | A **confirmation** first: *"Spieler aus der Aufstellung nehmen?"* |

**Adding is immediate; removing asks first.** The asymmetry is deliberate. The
rail is small, sits at the very edge of the row, and the rows scroll under a
thumb — a mis-tap on a fielded player would quietly bench him and cost 100
points, with nothing on this screen showing what had happened. A mis-tap that
*adds* someone is visible and free to undo, so it needs no dialog. On the pitch
a portrait is a large, deliberate target and the removal shows itself, so that
path stays immediate.

Membership comes from the shared editor, not from the server's `lo`, so an edit
made here is on the pitch the moment you switch across. An earlier version read
`lo` directly and showed stale rows for about a second after every edit, until
the save round trip and refetch landed.

### 24 h oder seit Kauf

The bottom-right figure answers one of **two** questions, and the control at
the right of the toolbar says which:

| Mode | Source | The question |
| ---- | ------ | ------------ |
| **24 h** (default) | `marketValueChangeDay` (`tfhmvt`) | What moved overnight — who is climbing, who is bleeding value and belongs on the market before the morning |
| **seit Kauf** | `profitLoss` (`mvgl`) | What he has made since he was bought — whether selling him today books a gain or crystallises a loss |

Both are signed and coloured, both carry the same ↗/↘ derived from their own
sign, and both are drawn by [`ValueDelta`](../../src/components/squad/ValueMode.tsx),
which is also what a rival's [Kader](manager-detail.md) uses — so a player
reads the same wherever he is met.

**Not a [pair toggle](../../src/components/ui/PairToggle.tsx)**, the two-glyph
control the app uses where a choice's two states *look like* what they do.
These two are both a signed amount of money in the same place: a clock and a coin side by side would say nothing about which
figure is in the rows, because neither glyph is the figure. So this one names
its state — `⏱ 24 h` / `🪙 seit Kauf` — and a tap swaps the label and every row
at once. It is the same shell as its two neighbours, so the three read as one
toolbar.

The choice is **remembered**, through the app's safe-localStorage wrapper
(`litbase.squad.valueMode`), and shared with the manager page: a reader
who picked *seit Kauf* on his own Kader did not mean "only here". It is not in
the URL — a preference, not a place.

It is **gone from the [scenario](whatif.md#the-day-the-sales-happen-on)'s
Kader** whenever a sale day is picked: every row there is then showing a *forecast*
price and its distance from the value standing now, and neither of this
control's two answers is among them.

For a long time the row had only the first of these, and that was deliberate:
profit is a fact about a trade made months ago and it never moves on its own,
while this page is read between matchdays for what changed overnight. What the
argument missed is the other half of what the page is for — deciding *whether
to sell* — where the purchase price is exactly the figure you want. The answer
was not to pick one but to make picking free. Profit is still on the
[player's own page](player-detail.md) too, next to the purchase price that
gives it meaning.

`tfhmvt` is **not documented on the squad endpoint**, so the model types it as
optional and an absent value renders as `–` rather than a false `0 €`. Its
sibling `sdmvt` (the same measure over seven days) is declared and unused.
`mvgl` *is* documented, and on one's own squad it is read as `mvgl ?? 0` — on
your own players "no gain" is a claim you are entitled to make.

The arrow is `TrendingUp`/`TrendingDown` derived from the sign of that same
figure — not `marketValueTrend` (`mvt`). An `mvt` arrow sat here once, in front
of the profit figure, and was removed: the two were different signals, so the
arrow read as if it qualified a number it had nothing to do with. Derived from
the amount it precedes, it cannot contradict it. `mvt` stays on the model for
anywhere it can stand on its own.

`moneyDelta()` formats the signed value and uses a real minus sign (U+2212)
rather than a hyphen, so negative figures align with positive ones in tabular
figures.

**Points and average are no longer on the row.** They read `412 Pkt · ⌀ 39`
under the name until the [player detail page](player-detail.md) gave season
scoring a whole tab of its own — per matchday, with minutes and events. This
page is about who is fit, who is likely to start and what they are worth, and
the row is quieter for keeping to that.

### Werte oder Spielplan, removed

The **right-hand end of a row** used to answer one of two questions, and a
second toolbar button said which: *Werte* — the market value with the
[24 h / seit Kauf](#24-h-oder-seit-kauf) figure under it — or *Spielplan*, the
next four opponents as one crest per matchday in place of the money.

**It is gone from this page.** The
[fixture panel](#the-fixture-track--two-deep-five-on-a-tap) the row already
ends in answers the same question better: two opponents stacked in the panel
itself and **five on a tap**, which is more of the schedule than the strip's
four ever showed — and it does it *without taking the price off the row*. The
strip could only exist by evicting the money and, with it, the delta button
above; a reader who wanted both had to toggle back and forth between two halves
of one row. A panel that opens over the row costs nothing and closes again.

What came with the switch and is gone with it: the eviction of the price, the
disappearance of the *24 h / seit Kauf* button while the strip was up, and the
`litbase.squad.reading` preference as far as this page is concerned.

**It is gone from [a rival's Kader](manager-detail.md#kader) too**, since
2026-12-28: those rows end in the same track and the same tap now, and the
switch, `useSquadReading` and the stored preference were deleted with it.
`UpcomingFixtures` stays — it is the strip the tap puts up.

## The fixture track — two deep, five on a tap

The panel at the end of a Kader row used to be **one crest**: the next
opponent, with the house or aeroplane chip on it. It is now a **track of two**,
the second offset 10px to the right of the first and at half its opacity.

```
          ┌──────┐
  … 32,4M │ ▣▒   │   ▣  next opponent, whole, at the badge's full 38px
          │ 🏠   │   ▒  the one after, 50 %
          └──────┘
```

A single crest answered *who on Saturday*. The track answers *and then who*,
which between matchdays is the question the list is actually read for — and it
answers it **without a reading of its own to switch into** and without taking a
pixel from the row. It is what made the
[Spielplan reading](#werte-oder-spielplan-removed) redundant here, and then
removable: a run read **down** the squad is five taps rather than one toggle,
and the price never leaves the row to pay for it.

| | Drawn | Width |
| --- | ----- | ----- |
| Leading crest | 38px — the fixture badge's own `lg`, unchanged from the single crest | `38` |
| The one behind | 38px, `left: 10`, opacity `0.5` | `+10` |
| | | **48px** — exactly `w-14` minus its `px-1` |

**Two rather than three**, which it was for about an hour. Three fitted only by
cutting the leading crest to 34px and the shift to 7, and the next opponent is
still the fact the row is carrying — four pixels off it to glimpse a third club
through a 7px sliver was the wrong trade. Two keeps the badge at full size and
leaves the sliver wide enough to recognise.

The crests are stacked **back to front** — `z-index` descending — so the
leading one keeps its venue chip unobscured while the one behind it shows its
own chip in the sliver sticking out to the right.

### Tap it for five

A tap on the panel opens a layer over it with the **next five** opponents,
drawn as crest-over-matchday-number columns — the notation a rival's Kader
still carries across its rows
([above](#werte-oder-spielplan-removed)), so what it brings up is something the
reader has met elsewhere rather than a new idea.

**A tap, not a hold.** It was a 420 ms press for about an hour, on the
reasoning that the panel's tap already belonged to the expected-points sheet.
That sheet has since moved to the
[match breakdown](player-detail.md#and-before-kick-off-where-the-guess-is-entered),
which left the panel one meaning — and a control with one meaning should use
the gesture nobody has to be told about. The hold, its travel threshold and its
click-swallowing went with it.

**Mechanics worth knowing:**

- The layer is **portalled to `body` and `fixed`**, measured off the panel's
  `getBoundingClientRect()`. The rows sit in a card with `overflow-hidden` —
  that clip is what gives a position its rounded ends — so anything positioned
  inside a row is cut off at its edge.
- It is pinned by its **right** edge to the panel's, above where there is room
  and below where there is not. The panel is the row's last column; a centred
  layer would hang off a phone screen, and clamping it would leave it pointing
  at nothing.
- It closes on the next `pointerdown` anywhere, on Escape, on a scroll and on a
  resize — the layer is anchored to a box that scrolling moves. The listeners
  go on in a `setTimeout`, so the tap that opened it cannot trip them on its
  way out.
- The layer takes **no pointer events**: it is a thing to read, not a thing to
  use, and a transparent target floating over the rows would eat the next tap
  meant for one of them. The dismissing tap therefore lands on whatever is
  underneath it, so the `click` that follows is **swallowed in the capture
  phase** — or a tap meant to put the tooltip away would open the player it
  landed on. The swallow outlives the layer, which is gone before the click
  arrives; until 2026-12-29 it was taken off with it and never fired. It is also
  what makes a second tap on the panel *close* the tooltip rather than re-open
  it.

**The tap is a pointer's, so it is not the only place the answer lives.** The
crest behind the leading one is `aria-hidden` as a picture — a second
"Auswärtsspiel gegen FCB" in the middle of a row is noise — and reads instead
as one sentence after it (*"Danach: 13. Spieltag auswärts gegen FCB, …"*)
covering all five.

**Where the panel is inert.** In the [sale calculator](#sale-calculator) the
whole row is one button and a tap anywhere on it means "mark him for sale",
this panel included. The [scenario](whatif.md#kader)'s Kader runs in that mode
permanently and is the exception (`canPeekWhileSelling`): the panel keeps its
tap there, since there is no leaving the mode to use it. And past the last
matchdays of a season, where there is nothing beyond the track to show, it
goes back to being a picture rather than a button that opens two crests the
reader can already see.

## The opponent is the next one, not the current matchday's

Every fixture badge on a player — the Kader's panel, the pitch plates, the
bench, the swap dialog, a rival's Kader, and the market's rows — names the
opponent of the **first matchday that has not kicked off**, which is
[`useUpcomingMatchday`](../../src/api/hooks/useMatchday.ts).

That is deliberately not the competition's *current* matchday. A matchday stays
current until its last final whistle, so from Friday evening to Sunday night
the current one is a matchday being played: a row saying *gegen FCB* on
Saturday at 18:00 names a match that kicked off at 15:30 without the reader
being able to do anything about it. What a row like that is read for is the
next match he can still plan for.

It is the same rule the [market](market.md#the-opponent-is-the-listings-not-the-pages)
applies to a listing, with the moment being *now* rather than the listing's
expiry — one rule, in one place
([`fixtureAfter`](../../src/api/models.ts) over
[`useSeasonFixtures`](../../src/api/hooks/useMatchday.ts)), so a player met on
the market and the same player met in the squad cannot name two different
opponents.

**The clock is read when the query's data changes, not on a timer.** That is
enough: the matchday list polls from ten minutes before a kick-off until the
last whistle, which is exactly the window in which the answer moves.

**What still follows the current matchday** is the *expected points* — the
figures are published per matchday and the guess a reader entered is filed
under one, so on a Saturday afternoon a row can show this matchday's figure
beside next matchday's opponent. Both are right about the question they answer;
they are simply two different questions.

## Header total

`Gesamtwert` is computed client-side by summing `marketValue` across the
squad — the API does not return a squad total on this endpoint. The league
selection payload has a `tv` field, but it is the *team value* used for
ranking and does not always equal the sum of current market values, so it is
deliberately not reused here.

## Erwartete Punkte

**What a player will score this matchday**, per player, added up over the
pitch. Two things wear that one chip:

| Figure | Where it comes from | Drawn |
| ------ | ------------------- | ----- |
| The **prediction** | [pointcast](#woher-die-prognose-kommt), a nightly model run published as static JSON — every player in the competition, no Kickbase involvement | **Orange** (`warning`), dashed edge |
| The reader's **own guess** | Typed into the sheet, kept in `localStorage` on this device | **Accent green**, solid |

**Colour is the distinction**, and it is the app's own two: `accent` green,
which everywhere else means *a figure you can act on and did*, for the
reader's guesses; `warning` orange for the model's. Both are theme tokens, so
both survive the light palette. The prediction keeps a **dashed** edge behind
the colour as well — orange against green is the one pair a red-green reader
cannot separate, and a chip of ten-pixel text in the corner of a row has
nothing else to go on.

**A guess always beats the prediction**, on the row, in the pitch total and in
the sheet's own field. That is the whole arrangement: the model supplies a
default so the numbers say something before anybody has typed anything, and
the reader overrules it one player at a time. Neither figure ever reaches
Kickbase, and no other manager sees either.

### Where it is entered

**It is entered from the [match breakdown](player-detail.md#and-before-kick-off-where-the-guess-is-entered)**
— the sheet that explains what a player did in one fixture, opened on a fixture
that has not happened yet. Its body is then one line saying the match has not
begun; its header carries a **⌖** and that is the way in.

```
┌───────────────────────────────────────────┐
│ [img] Musiala              – Punkte  ⌖  ✗ │  ← ⌖ opens the guess
│       ✈ (BVB) · 12. Spieltag  ⌖120        │
├───────────────────────────────────────────┤
│        Das Spiel hat noch nicht begonnen.  │
└───────────────────────────────────────────┘
```

That is a move, and the reasoning is the subject. A guess is about **one player
in one match**; this sheet already *is* one player in one match, already knows
the matchday, and already prints the guess and the prediction beside whatever
was really scored. The fixture crest on a Kader row, which used to carry the
tap, is about the **schedule** — it now shows a
[track of the next two opponents](#the-fixture-track--two-deep-five-on-a-tap)
and a tap that brings up five, which is one meaning rather than two.

The ⌖ is drawn **only before kick-off and only in the running season**:
afterwards the question has started answering itself, and an archived season
has no guess to file — guesses are keyed by matchday alone, so a 2019 matchday
3 would be filed as this season's. It is lit accent when something is already
stored and muted when the field would open empty, the same rule the event
filter beside it follows — and it takes the same 36px square, which the two can
share because a match with no actions in it has no filter.

**Where the sheet comes from.** Every row that can reach it is a
[`PlayerMatchRow`](../../src/components/player/PlayerMatchRow.tsx) on the
player's own page — the [Leistung tab](player-detail.md#leistung)'s whole
season of fixtures and the [Details tab](player-detail.md)'s handful around
now. Such a row is a button for a match he played *and* for one still to come;
only a finished match he sat out has nothing behind it.

| Screen | How it is opened |
| ------ | ---------------- |
| A player's [Leistung](player-detail.md#leistung) or Details tab | Tap **any fixture still to come** → breakdown sheet → **⌖** |
| Live pitches and duel plates, before kick-off | Tap the plate → the same sheet → **⌖** |
| A [rival's Kader](manager-detail.md#expected-points-on-somebody-elses-players) | The **target mark** at the end of the row, `#expected:<playerId>` — the one list with no match sheet of its own to reach |

A [club's roster](team.md#expected-points-a-club-at-a-time) **shows** the
figures and does not enter them, for the reason it never did: it is a scouting
list rather than a lineup, and the player's own page does it better with his
fixtures in front of you.

The rival's Kader still goes through
[`useExpectedPointsSheet`](../../src/components/squad/ExpectedPointsSheet.tsx),
the hash modal addressed as **`#expected:<playerId>`** — so the back gesture
closes it and a refresh under it puts it back. The breakdown's own ⌖ is plain
`useState` instead: it is a dialog opened from inside a dialog, and a second
hash under the first would have to be unwound in the right order to get back.

That hook's caller supplies a `resolve(playerId)`, which is what lets the URL
survive a refresh: the sheet reopens from an id alone against whatever the list
has since re-fetched, and quietly opens nothing when the id names a player who
has been sold out of it. What it hands back is an `ExpectedPointsSubject` — an
id, a name, the fixture and whichever of the two season figures that payload
has — deliberately **not** `SquadMember`, because a rival's Kader carries no
first name and the breakdown sheet, opened off a pitch, knows neither season
figure. The dialog drops the calibration line rather than inventing one.

| Part | Why |
| ---- | --- |
| Match summary | The crest, spelled out — *Heimspiel gegen FCB*, the matchday number and the kick-off. The badge is wordless on a row; a dialog has the width to say it, and on the list that has no crest it is the only place the fixture is named. **It is a link to the opponent's [club page](team.md)** — *what am I guessing against* is the question this line raises and that page answers — with a chevron to say so, and it closes the sheet on the way out. A bye has nothing to link to and stays a plain line |
| The field | Opens at the **prediction**, or at the guess already stored, or at **100** when there is neither. Text, not `type="number"`, so it can be cleared to retype; a leading minus survives, because Kickbase points genuinely go below zero |
| Prognose panel | Under the field, orange and dashed like the chip: the model's figure, its `p20 – p80` band, *Startelf* and *Einsatz* as percentages — and **Übernehmen**, which puts the figure back in the field once it has been nudged off it. Always present: *wird geladen …* while the file is in flight, *keine Prognose* for a player the model has nothing for |
| Season average | Under the field, `Ø 39 pro Spiel · 412 in dieser Saison` — the one figure in the sheet that is a fact about the past, and what a guess is calibrated against. Only what the caller knows: the player page hands both down through the breakdown sheet, a live pitch has neither, and the line shortens or goes rather than printing a dash |
| `+50 +10 +5` / `−50 −10 −5` | The market's [`AmountSteps`](../../src/components/ui/AmountSteps.tsx) at `scale="points"` — the identical control, hold-to-repeat included, on its own list of steps |
| **✗** on the field | Deletes the guess, exactly where the market's *withdraw* sits on the amount it takes back. Only there once something is stored, so it cannot be mistaken for "clear the field" — and what is left afterwards is the prediction, not an empty row |

**Opening on the prediction rather than on nothing** is the one substantive
choice here. An empty field asks the reader to invent a scale, and a guess is
an adjustment to what is already expected far more often than a number
invented from scratch — so the field starts where the model does and the
shortcut rows answer the only question left, *more than that, or less?* Where
the model has nothing to say it is a round hundred, which is roughly a good
matchday and puts the same question the same way.

The field **follows the default until it is touched**, rather than being
seeded once at mount: the prediction arrives over the network — usually
already cached by the list behind the sheet, but not always — and a figure
frozen at mount would show 100 to anyone who opened the sheet a moment too
early. The first keystroke or step pins the number, and nothing that lands
afterwards moves it.

### Where it shows

| Place | Rendering |
| ----- | --------- |
| Squad row | [`ExpectedPointsBadge`](../../src/components/squad/ExpectedPointsBadge.tsx) beside the lineup-probability glyph, under the name — target glyph plus the figure. **Orange** while it is the model's, **accent green** once it is the reader's. The two belong together: *will he play* and *what will he bring* are the same question asked twice |
| Pitch header | `⊙ 840 · 11/11` beside `11/11 aufgestellt`, the fielded players' figures summed. **Orange while every figure in it is the model's, accent green from the first guess entered over one** — a pure prediction must not wear the colour of the reader's own decisions. How many of them are his own is in the tooltip, not on the chip: a third figure in a pill that size is unreadable |
| [Rival's Kader](manager-detail.md#expected-points-on-somebody-elses-players) | The badge inside the row's target, and a fourth tile totalling **his** fielded eleven |
| [Club's roster](team.md#expected-points-a-club-at-a-time) | The badge inside the row's target. No total — a roster is not an eleven |
| [What-if](whatif.md) | Badges and the total both, and in the header the [points verdict](whatif.md#the-points-verdict) against the real eleven — all read-only: that list runs permanently in calculator mode, where a tap means "sell him in this scenario" |
| [Live view](#live-tab), [a rival's Aufstellung](manager-detail.md#aufstellung), the [duel pitch](duel-detail.md#layout) and its [ranking](duel-detail.md#the-ranking-tab) | For a player whose match **has not kicked off**: the figure takes the plate on grass — target glyph included, so it cannot be read as a score — and rides beside the kick-off time as a chip in a row. Gone the moment real points exist — see [the one figure a player gets](duel-detail.md#the-one-figure-a-player-gets) |
| Lineup totals — [live header](#live-tab), [a rival's corner plate](manager-detail.md#aufstellung), both [duel corners](duel-detail.md#layout) | `⌖ 1.240`: `SUM(coalesce(real, own guess, prediction))` over the fielded eleven. Where an eleven is **heading**, next to what it has scored; absent once every match is settled |
| [The lineup editor's pitch and bench](#lineup-tab) | On the plate under the portrait and on each bench card: glyph and figure, in the same two colours. On the plate it is the *Punkte* reading of [what stands under the name](#was-unter-dem-namen-steht) — it shared that line with the fixture crest until the three readings became a choice |
| [The action breakdown](duel-detail.md#the-expected-points-in-the-header-of-the-breakdown) | **Both** figures in the header — the reader's guess *and* the model's prediction — beside the real total. The one screen where the two are worth separating rather than resolved, and, before kick-off, [where the guess is entered](#where-it-is-entered) |

A player with **neither** figure shows no chip at all — a bye, a player the
model has no file for, a league outside the Bundesliga. In a Bundesliga league
the practical effect of the defaults is that every row has a chip within a
second of the page loading, and the orange ones are the ones nobody has
thought about yet.

The **fraction on the pitch chip is not decoration**: 640 points off four
figures and 640 off eleven are wildly different claims, and the total alone
cannot tell them apart. Only players on the pitch count — the bench scores
nothing — and the chip is absent entirely until at least one figure exists,
because a `0` over eleven players reads as a prediction of nothing.

### Woher die Prognose kommt

[litbase-pointcast](https://github.com/fundreas/litbase-pointcast) — a second
static JSON tree on GitHub Pages beside the
[market-value forecast](player-detail.md#the-forecast-on-top), and the same
kind of dependency: **not Kickbase, no token, CORS open to anyone**, so the
axios instance is deliberately bypassed for a plain `fetch`. Every interceptor
on it — bearer token, 401 re-auth, Kickbase error mapping — is wrong for a
foreign static host.

A nightly run trains a two-stage LightGBM model on the competition's own
history (`P(plays)`, `P(starts)`, points given an appearance, then quantiles)
and publishes one file per matchday:

| Path | Used |
| ---- | ---- |
| `/v1/matchday/{md}.json` | **Yes** — every player, one request per matchday |
| `/v1/matchday/current.json` | No — the app knows the matchday it is asking about, and a file named for it can never answer about the wrong one |
| `/v1/index.json`, `/v1/players/{id}.json` | No — model metadata and per-player features, nothing the squad screens show |

```jsonc
{
  "matchday": 3,
  "players": [
    { "playerId": "1685", "xP": 230.9, "p20": 103.9, "p50": 210.5,
      "p80": 274.7, "pStart": 0.644, "pPlay": 0.967 }
  ]
}
```

[`usePointcast`](../../src/api/hooks/usePointcast.ts) fetches and maps it:

| Decision | Why |
| -------- | --- |
| **The whole file, one request** | That is how it is published, and every screen that wants a prediction wants a squad's worth at once — twenty rows would otherwise be twenty requests. One cache entry per competition and matchday serves the Kader, a rival's Kader, a club's roster and the sheet on top of any of them |
| **Bundesliga only** (`competitionId === '1'`) | The run publishes for one competition. Checked before fetching, exactly as the forecast checks it, so a La Liga league does not pull 160 kB of players it does not own and hit on none of them |
| **Rounded to whole points** | The only resolution anything downstream has: the field takes digits, the badge prints an integer, and a stored `231` has to be comparable with an `xP` of `230.9` without a tolerance |
| **404 → `null`, never an error** | The run publishes the *coming* matchday, so asking for the one after it is a plain 404 — and the reader loses a default he never typed. `<!doctype html>` under a 200 is caught the same way, for a dev server that rewrote the unknown path |
| **`staleTime` one hour** | Nightly data behind Pages' ten-minute cache. Long enough that an afternoon of tapping costs one request, short enough that a session left open overnight picks up the new matchday |
| **`xP` is the only load-bearing field** | The band and the two probabilities describe the prediction rather than being it; a file that dropped one should cost the sheet a detail line, not the row its default |

`xP` is `P(plays) × E[points | plays]`, so a doubtful starter is **already
discounted** in the headline figure — `pPlay` is there to explain that number,
not to be applied to it a second time. `p50` is the middle of the
distribution and deliberately *not* `xP`; the sheet prints the `p20 – p80`
band, sorted, because the model is free to produce a ceiling below its median
for a player who mostly does not play.

The two halves are joined in
[`useExpectedPointsView`](../../src/components/squad/useExpectedPointsView.ts),
which every list that shows expected points calls, and the rule lives in one
function —
[`expectedPointsView`](../../src/lib/expectedPoints.ts): a stored guess wins,
otherwise the prediction, otherwise nothing. It hands back a **lookup** rather
than a merged record, because the file holds ~460 players and a screen asks
about twenty of them. What travels around the app is
`{ value, isOwn }` — never the bare number, so nothing can draw a prediction
as though the reader had decided it.

### Storage

[`lib/expectedPoints.ts`](../../src/lib/expectedPoints.ts), under
`litbase.playerExpectedPoints.v1`:

```jsonc
{
  "5":  { "237": 120, "1841": 85 },   // matchday → playerId → points
  "6":  { "237": 140 }
}
```

Keyed by matchday first, because that is the question asked of it: *what did I
put down this week*. The matchday number is the one
[`useCurrentMatchday`](../../src/api/hooks/useMatchday.ts) reports — the same
query every fixture crest on the page comes from, so the guess and the match
it is filed against can never disagree about which match is meant.

**Nothing is ever pruned.** Last week's guesses stay where they are once the
matchday rolls over; a season of them costs a few hundred bytes and is the raw
material for ever asking *how good are my guesses?*. The only removal in the
module is the ✗ on the field, which takes out exactly one entry (and the
matchday key with it, if that was the last guess in it).

It goes through the app's [safe storage wrapper](../../src/lib/storage.ts), and
the parsed value is treated as **untrusted** — `localStorage` is editable by
hand and outlives every version of this app, so anything that is not a finite
number under two levels of plain object is dropped on load.

Several components read it and one writes it, in different branches of the
tree and on three different pages — the rows, the pitch header, the rival's
tile, the sheet — so it is a module-level store read through
`useSyncExternalStore` rather than state lifted to a page. A write
updates all of them; a `storage` event adopts another tab's write; and the
in-memory copy is swapped **whether or not the disk write lands**, because a
guess that vanishes the moment it is typed is worse than one forgotten on the
next reload.

## States

| State | Rendering |
| ----- | --------- |
| Loading | `PageHeading` plus `SkeletonList rows={8}` |
| Error | `ErrorState` with a retry that refetches |
| Empty | *Kein Spieler im Kader* — buy players on the market |

Unlike [Events](events.md), this page has a single query, so an error
takes over the whole page. There is no partial view to preserve.

## Data

[`useSquad(leagueId)`](../../src/api/hooks/useSquad.ts) →
`/v4/leagues/{leagueId}/squad`, mapped to `SquadMember[]`. Default `staleTime`
of 2 minutes; the query refetches on window focus, so returning to the tab
picks up value changes.

## Unmapped fields available

`SquadPlayer` in [`types.ts`](../../src/api/types.ts) documents more than the
model currently exposes:

- `prob` — start probability 1–5, already mapped to `startProbability` but not
  rendered.
- `ofc` — offer count, mapped as `offerCount`, not rendered. Useful for
  showing "3 Angebote" on a listed player.
- `stl` — an additional status list beyond `st`. See [Availability (`st`)](#availability-st).
- `lo` — lineup slot order, now mapped as `lineupOrder` and used to seed the
  [lineup tab](#lineup-tab).
- `iotm` — player of the match.

## Lineup probability (`prob`)

Ligainsider's **Startelf-Wahrscheinlichkeit** is rendered on both tabs: as a
small circled glyph on the stats line of each squad row, and as a corner badge
on the player portraits on the pitch, in the drag ghost and on the bench cards.

An earlier attempt at this was removed, and the reason it failed is worth
keeping: it rendered **`plpim`**, which is not a per-player value at all.

### `plpim` is a team poster, not a player icon

Probed live on 2026-09-03 against
`GET /v4/competitions/1/players/{playerId}`. `plpim` is a **1280×1809
Ligainsider graphic of a club's whole projected XI** — a pitch diagram with
portraits, kick-off time and a substitution list. Every player at the same club
carries the **identical** hash: all five sampled Bayern players returned
`0355b790…`, all five Augsburg players `ca9b9b4a…`. `GET
/v4/base/predictions/teams/{competitionId}` serves the very same hashes keyed
by `tid`, which settles it.

So the old badge was a team poster crushed into a 14px circle, twenty-five
times over, showing at most one distinct image per club. The community docs
describing it as one of five per-player tier icons are wrong, and so was the
note that used to be in this file.

### `prob` is the per-player tier

The same response carries an undocumented **`prob`**: an integer **1–5, where
lower is more likely**. The tiers were confirmed by reading the badges
Ligainsider draws inside the poster and matching them against the field for the
whole Bayern roster — `prob: 1` is exactly the set with a blue star (Neuer,
Kimmich, Kane, Olise, Díaz), `prob: 2` exactly the green checks (Upamecano,
Pavlović), and so on.

| `prob` | Poster badge | App label | Rendered as |
| ------ | ------------ | --------- | ----------- |
| 1 | blue star | Sicher dabei | blue ★ |
| 2 | green check | Wahrscheinlich | green ✓ |
| 3 | orange ? | Fraglich | amber ? |
| 4 | red ! | Unrealistisch | red ! |
| 5 | black ✕ | Ausgeschlossen | near-black ✕ |

`toStartProbability()` in [`models.ts`](../../src/api/models.ts) narrows the
wire value to a `StartProbability` union and **degrades an unrecognised value
to `undefined`** rather than rendering an unstyled sixth badge — Ligainsider
can add a tier, and a squad page is not where that should surface.

The five tiers are told apart by **glyph as well as colour**. Five steps is more
than hue alone can carry, and roughly one man in twelve cannot separate the red
from the green.

### Where it comes from, and what it costs

`prob` is declared on `SquadPlayer` but **undocumented on the squad payload**,
so whether it actually arrives there is a question about a live response rather
than about the types.
[`useStartProbabilities`](../../src/api/hooks/useStartProbabilities.ts) is
written to survive either answer: players who already carry `prob` cost nothing
and only the rest are fetched, one
[`endpoints.leagues.player`](../../src/api/endpoints.ts) request each. If
Kickbase serves it on the squad, the hook fires zero requests and becomes a
no-op; if not, it is ~25 cached requests once every 30 minutes.

Rows render before the answers land, and never show an error. Absence is the
**normal** case and is indistinguishable on the wire from a failure — see
below — so a missing badge is simply a missing badge.

### Fallbacks

`prob` is absent for an account without Membership, in the off-season, and for
a player nobody has assessed yet. The three are identical on the wire.

`stxt` carries the reason behind a non-zero `st` when there is one, e.g.
*"Neurological dysfunction - individual training, misses DFB-Pokal match"*. It
is the tooltip on the [status mark](#availability-st), fetched by
[`useStatusReasons`](../../src/api/hooks/useStatusReasons.ts) for the
unavailable players only. Plenty of statuses carry no text, so the mark falls
back to a generic *"Nicht einsatzbereit"*.

Once `GET /v4/matches/{matchId}/details` reports `il: true` the lineup is
official and `t1lp`/`t2lp` (the XI) plus `t1nlp`/`t2nlp` supersede the estimate
with a hard in/out.

## Availability (`st`)

`st` is **a code, not a boolean**. `0` is fit; every other value is some flavour
of unavailable, and `stl` carries the same information as a list. This section
used to say the individual numbers had never been pinned down. They have been —
by pulling `/v4/competitions/1/teams/{tid}/teamprofile` for **all 18 Bundesliga
clubs (467 players)** and reading each distinct code's German `stxt` back off
the player detail:

| `st` | Count | `stxt` observed on it | Meaning |
| ---- | ----- | --------------------- | ------- |
| `0` | 398 | *(none)* | Fit |
| `1` | 22 | "Schulterverletzung – fällt 2-3 Wochen aus" | Injured |
| `2` | 30 | "Nach muskulären Problemen – verpasst M05 (H)" | Angeschlagen |
| `4` | 15 | "Nach Fußverletzung – absolviert erste Laufeinheit" | Aufbautraining |
| `8` | 2 | *(none)* | **Suspended** |

`8` carries no text, so it was pinned indirectly: both players holding it had a
red card (`MATCH_EVENT.RED_CARD`) in their club's most recent fixture. That is
also the one case the previous, deliberately-vague badge was designed to avoid
getting wrong.

The **power-of-two reading was right**. The observed run is 1, 2, 4, 8, and the
`128` seen earlier on `lineup/overview` fits the same ladder, which is why
`stl` exists as a list at all. `16`, `32` and `64` have not been seen and are
left unmapped.

The `5` once noted on `/v4/competitions/{id}/players` is **a different axis**,
now identified: that endpoint returns a matchday's performers and its `st` is
the *per-match* status (`PLAYER_MATCH_STATUS.STARTED`), not availability. See
[Player detail](player-detail.md#per-match-status-st).

**What the UI does with that.**
[`PlayerStatusBadge`](../../src/components/squad/PlayerStatusBadge.tsx) draws a
**red card** for `8` and the white-cross-in-a-red-disc for everything else. The
scale is deliberately not opened up further: injury, knock and rehab differ in
severity but not in what the manager has to do about them, and three shades of
red disc is a legend nobody reads. The tooltip still carries `stxt` verbatim,
and now falls back to the code's own label rather than a generic one.

`stxt` arrives in **German** because the client sends
`Accept-Language: de-DE` — without it Kickbase serves "Training deficit -
misses DFB-Pokal match" into an otherwise German UI. See
[API layer](../api-layer.md).

## Lineup tab

An interactive lineup: a pitch with the fielded players, a scrolling bench
below, and formation rules enforced on every tap.

### Persistence

Every change is written to Kickbase with
`POST /v4/leagues/{leagueId}/lineup`, via
[`useSaveLineup`](../../src/api/hooks/useLineup.ts). The body is

```json
{ "type": "4-4-2", "players": ["1235", "…"] }
```

— the formation label plus the starting eleven. The endpoint **replaces the
lineup wholesale** rather than applying a delta, which is what makes the
client's job tractable: every request is the complete intended state.

The docs do not say whether `players` is positional. Nothing suggests a slot
encoding, so the ids are sent grouped in formation reading order — keeper,
defence, midfield, attack — which is the only ordering that reads consistently
alongside `type`. Worth revisiting if the app ever shows the lineup in an
unexpected order.

A save failure surfaces as a red banner above the pitch and leaves the local
lineup untouched, so the user can retry by making another change rather than
losing their work.

#### The `players` array is positional

None of this is documented — the published spec shows only
`{ "type": "4-4-2", "players": ["1235"] }`. It was established by experiment
against a real account:

| Sent | Result |
| ---- | ------ |
| Fewer than 11 entries | `LineupNotEnoughPlayers` (err 4020, HTTP **500**) |
| `type` not a real formation (`5-3-1`, `2-1-0`, `""`) | Same error — rejected |
| `""` at index *n* | **Slot *n* left empty.** Saves fine |
| `null`, `"NULL"`, `"null"` at index *n* | Also read as empty |
| `"0"` or `"-1"` at index *n* | `LineupInvalid` (err 4030) — parsed as a player id |
| A player in a slot of the wrong position | **HTTP 200, and he is silently dropped** |
| All 11 entries empty | HTTP 200, but a **no-op** — the old lineup survives |

So the rules are:

1. `players` always has **exactly 11 entries**; the index *is* the slot that
   comes back as `lo`.
2. `type` must be one of the **ten real formations**, and it defines the slot
   layout — slot 0 keeper, then `def` defender slots, then `mid`, then `fwd`.
3. Empty slots are `""`.
4. Players must be grouped to match that layout, or they vanish without an
   error.

**A partial lineup is therefore perfectly saveable** — it just has to be posted
inside a legal formation big enough to hold it, with the unused slots empty.
That is the difference between
[`containerFormation()`](../../src/lib/lineup.ts) (what gets *declared*) and
`effectiveFormation()` (what the user is *shown*). Saving four players might
send `type: "4-3-3"` with eight empty slots while the header reads `2-1-0`.

Emptying the lineup still goes through `/lineup/clear`, because an all-empty
array does nothing.

Verified end-to-end: payloads built by the app's own `containerFormation()` +
`buildSlots()` were posted for 1, 4, 7, 10 and 11 players; every one returned
200 and persisted exactly the intended players in the intended slots.

#### Coalescing and ordering

Two problems come with "save on every change", and both are handled in
[`LineupTab`](../../src/components/squad/LineupTab.tsx):

- **A player who leaves the squad leaves the lineup.** `isFielded` answers
  from the pitch, never from the raw list of ids, so a player the scenario has
  sold loses his shirt with his place. His id is kept behind the others until
  the squad has him again; then he returns if a formation still has room.
- **Sandboxable.** `persist: false` makes the editor write nothing at all,
  which is what the [what-if page](whatif.md) fields a player the manager does
  not own with. Everything below applies to the real editor only.
- **Debounced (600 ms).** Building an eleven from scratch is eleven taps;
  naively that is eleven requests, each immediately superseded.
- **Serialised.** Since each payload is the whole lineup, an out-of-order
  response would leave the server holding a stale eleven. A queued save awaits
  the in-flight one before sending, so the last request to arrive is always
  the last edit made.

Verified by simulation: eleven rapid taps produce one request carrying the
final payload; spaced edits produce one request each, in order; a slow save
never overlaps the next and order still holds; a failed save does not block
the following one; and mounting without editing sends nothing.

#### The identity trap

The save effect keys off a **string** built from the payload, not the payload
object.

This is not a micro-optimisation. A successful save invalidates the squad
query, so `squad` refetches, `lineup` becomes a new array, and an effect
depending on that object would fire again — save, invalidate, refetch, save,
for ever. Refetch-on-window-focus would do the same. An intermediate version
of this code had exactly that loop.

Keying on content makes an unchanged lineup a no-op no matter how often its
objects are rebuilt, and `payload` is memoised on the same key so the effect's
dependency list stays honest instead of being suppressed.

### Seeding, and the goalkeeper bug

`lo` is a **0-based slot index, present only for fielded players.** Confirmed
against real squad payloads: a fielded eleven carries `lo` `0…10` and benched
players carry no `lo` at all. Slot 0 is the goalkeeper, so the index alone
encodes the formation:

```
lo:  0    1   2   3   4    5   6   7   8    9  10   │  (none) (none)
    GK  DEF DEF DEF DEF  MID MID MID MID  FWD FWD   │   GK     DEF
    └────────────── a 4-4-2 ────────────────────┘   └── bench ──┘
```

**Membership must therefore be `lo !== undefined`, never `lo > 0`.** The first
version of this used `(lo ?? 0) > 0`, which collapses "benched" (no `lo` →
`0`) and "goalkeeper" (`lo === 0`) into the same case — so the keeper was
dropped on every reload and a saved eleven came back as ten. That is exactly
the reported symptom, and it reproduces on the real payload shape: the old
filter yields 10 players with no keeper, the fix yields 11.

Seeded players are still re-validated against the formation rules one at a
time, so unexpected server data drops the players that do not fit rather than
rendering an illegal lineup. Seeding does not mark the state dirty, so it never
triggers a write.

The same slot layout confirms the send order: `orderPlayerIds()` groups keeper,
defence, midfield, attack, which reproduces `lo` `0…10` exactly. That ordering
was a guess when the POST was first wired; it is now verified.

### The rules

From Kickbase's help pages: a lineup is **11 players**, every formation needs
**at least 1 goalkeeper, 3 defenders, 2 midfielders and 1 forward**, and there
are **ten** formations. Those constraints plus a five-defender maximum leave
exactly ten combinations, which match the known list:

```
3-4-3   3-5-2   3-6-1
4-2-4   4-3-3   4-4-2   4-5-1
5-2-3   5-3-2   5-4-1
```

The list is therefore *derived* rather than transcribed — worth spot-checking
in the app if a formation ever looks wrong.

### No formation picker

The formation is **inferred from the players on the pitch** instead of chosen.
A partial lineup is legal whenever *some* formation could still absorb it:
four defenders are fine (4-4-2 and others), five are fine (5-3-2), six are not
because no formation plays six.

That is what makes "clicking a player automatically adds them" work — the
lineup reshapes itself, and a picker would only get in the way.

The label in the header is the **effective shape** — literally the counts on
the pitch, so a half-built lineup reads `2-1-0`. Once eleven players are
fielded it is provably one of the ten formations: the rules only admit counts
that fit *some* formation, and since every formation has ten outfield players,
a selection of ten that fits one must equal it exactly. That is also the label
sent to the API on save, so the stored formation is what the user actually
built rather than a guess.

An earlier version instead picked the nearest legal formation and drew empty
slots for the difference. Showing the effective shape is both simpler and more
honest.

### The incomplete warning

An incomplete lineup is legal and it saves — but **every empty slot costs 100
points**, so the banner quotes the actual figure. Nine players is not "two
empty places", it is *minus 200*, which is a bigger swing than most transfer
decisions. `emptySlotPenalty()` lives in
[`lib/lineup.ts`](../../src/lib/lineup.ts) beside the rest of the rules.

Whenever fewer than eleven players are fielded, the header itself carries the
warning:

```
9/11 aufgestellt  ⚠ −200                        4-4-0
└─ warning colour ┘└─ warning chip ┘
```

The `x/11 aufgestellt` label turns warning-coloured, and a warning-styled chip
beside it shows the points at stake with a triangle icon. There is no banner:
it occupied a full row above the pitch to say what two glyphs say, and the
pitch is the thing that should have the height.

The visible glyphs are `aria-hidden` and the **full sentence rides along as
`sr-only` text**, so assistive tech still gets everything the banner said —
including the different wording for the two causes:

| Situation | Screen-reader / tooltip text |
| --------- | ---------------------------- |
| Squad has ≥ 11, fewer fielded | *"2 leere Plätze kosten dich 200 Punkte."* |
| Squad itself has < 11 | *"Dein Kader hat nur 9 von 11 nötigen Spielern. 2 leere Plätze kosten dich 200 Punkte. Kaufe Spieler auf dem Transfermarkt."* |

Telling someone to pick more players when they only own nine is useless, so
that case names the real cause. Singular reads naturally (*"Ein leerer Platz
kostet dich 100 Punkte."*), and figures are `de-DE` grouped, so an empty
lineup reads *−1.100*.

**Known trade-off:** the same text is on the chip's `title`, which shows
nothing on touch. So on a phone the "buy players on the transfer market" hint
for an undersized squad is no longer visible — only the figure is. The
[placeholders](#placeholders-stand-for-mandatory-places-only) on the pitch
carry some of that meaning, but not the market pointer.

### Interaction

| Action | Result |
| ------ | ------ |
| Tap a bench player with room | Added; the formation label updates |
| Tap a bench player with no room | Swap dialog opens |
| Tap a player on the pitch | His page opens |
| Hold a player on the pitch | He falls onto the bench |
| Drag along his own row | Reordered live |
| Drag from the pitch to the bench | Benched |
| Drag from the bench to his own row, with room | Fielded |
| Drag from the bench onto a fielded player | The two are exchanged |
| Drop anywhere else, or press Escape | Nothing changes |
| Any change | Saved after 600 ms; a spinner shows while in flight |
| Bench player with no room | Same appearance as any other — the tap opens the dialog |

#### Drag and drop

[`useLineupDrag`](../../src/components/squad/useLineupDrag.ts) owns the
gesture. One function, `targetAt`, decides what a release at a point would do;
the cues read it on every move and the drop reads it again on release, so what
is shown is what happens.

**A player can only be dropped in his own position's row** — a defender in the
defence. The exception is a benched player let go **on** a fielded one: they
are exchanged whatever the other plays, and the newcomer goes to his own row,
not to where he was dropped. Within a position he inherits the exact slot
(`swapIn` in [`lib/lineup.ts`](../../src/lib/lineup.ts)). An exchange that
would leave no legal formation — an outfield player for the keeper — is not
offered; that is the same `removalCandidates()` the
[swap dialog](#the-swap-dialog) uses. A **full** row takes no drop beside its
players, only on them.

| Cue | Meaning |
| --- | ------- |
| Dashed outline on a row or the bench | He can be let go here |
| Solid bright outline | Letting go now puts somebody here |
| Bright ring on a portrait | He can be exchanged for this one |
| Faded portrait | Not a target |
| ⇄ on a portrait, *Tausch mit …* over the carried card | The exchange about to happen |
| Name chip in a row / beside *Bank* | Who is going to arrive there |

The bright green is its own token, `--color-drop`, the same in both themes: the
turf does not change with the theme, and the light accent disappears on it.

**On touch, the bench tells two pulls apart.** Sideways scrolls the strip
(`touch-pan-x`), upwards picks the player up. The page therefore does not
scroll from a bench card, only from the headings and gaps around them.

#### The bench ("Bank")

The bench holds **only players who are not fielded** — a player moves between
the pitch and the bench rather than appearing in both. It groups by position
(keeper, defence, midfield, attack) and sorts by market value within each
group, scrolling sideways.

Its heading is the **only chrome this view has**, so it carries two things: an
armchair glyph beside the word *Bank* on the left, and the legend button on the
right, orphaned when the page header went. The heading used to read *"Bank ·
tippen zum Aufstellen"*; the instruction taught the tap once and then repeated
itself forever, and the portraits already look like buttons.

**No bench card is ever dimmed or disabled.** Every one is tappable: if that
position is already full, the tap opens the swap dialog instead of adding
directly. Fading those cards would signal "unavailable" for something that
always does something.

When every player is fielded it says so instead of rendering an empty strip.

#### Next fixture

Bench cards, pitch players and the swap dialog all show who the player's club
faces this matchday, from
[`useCurrentMatchday`](../../src/api/hooks/useMatchday.ts) →
`GET /v4/competitions/{id}/matchdays`.

That endpoint returns the whole season plus a top-level `day` naming the
current matchday, and within a matchday **each team appears exactly once**
(verified: 18 teams across 9 fixtures, no repeats). So it inverts into a
`teamId → fixture` map, which is what lets any player be annotated from
nothing but their `tid` — the squad payload itself carries no fixture data at
all.

`t1` is the home team and `t2` the away team; both sides are inserted, each
from its own perspective, so `isHome` and the opponent are already resolved
before rendering.

[`FixtureBadge`](../../src/components/squad/FixtureBadge.tsx) is
**wordless** — the opponent's crest, wearing a **house** for home or an
**aeroplane** for away as a chip in its bottom-right corner. It used to print
the short symbol (`FCB`) too, but that ate the width that makes the crest
legible, and a crest is recognised faster than three letters. Because nothing
is spelled out visually, the whole badge is a labelled `role="img"`, so
assistive tech still gets "Heimspiel gegen FCB".

**The crest is the badge.** House and crest used to sit side by side at
comparable sizes, which gave the venue the same weight as the club — but the
opponent is the fact being read and home-or-away is a qualifier on it. So the
crest takes the whole slot and the glyph shrinks onto it, the way a flag sits
on a badge: the club at a glance, the venue on the second glance.

```
┌────────┐
│  crest │
│      ⌂ │   ← the chip, inside the crest's own box
└────────┘
```

The chip sits **inside** that box rather than overhanging it, so the badge's
footprint is exactly `crest × crest`. That is not fussiness: the pitch card's
height is computed from the crest size, and a couple of overhanging pixels
would push every band on the pitch.

| Where | Variant | Notes |
| ----- | ------- | ----- |
| Pitch plate | `metrics.badgeCrest`, `onPitch` tone | Second line under the name, beside the [expected figure](#erwartete-punkte); the chip takes the black wash the pitch's other corner marks use |
| Bench card | `md` | **Replaced** the average-points line, and now shares its own with the [expected figure](#erwartete-punkte): the opponent is why that figure is what it is, and together they are the decision to bring him on |
| Squad list, swap dialog | `lg` | Full-height panel on the right |
| Duel rows | `sm` | Beside the scoreline |

A team with no fixture that matchday renders `–` rather than breaking.

On the squad list the crest is also the way in to the
[expected-points sheet](#erwartete-punkte), and the expected points sit under
it.
Everywhere else the badge is a picture and nothing more.

Cached for an hour: one payload for the season, and it only shifts weekly.

#### The swap dialog

Selecting and confirming are **separate steps**: tapping a row only selects
it, and the dialog's own *Tauschen* button performs the swap. A mis-tap in a
scrolling list therefore costs nothing, and the button stays disabled until
something is chosen. *Abbrechen* dismisses without changing anything.

The rows are a `role="radiogroup"` of `role="radio"` buttons with
`aria-checked`, so the single-choice nature is announced rather than only
implied visually.

There is **no check mark**: the whole row carries the selected state via an
accent border plus a ring, which frees the right-hand side for a full-height
fixture panel. The border is always 2px so selecting cannot nudge the row's
height — the extra visual weight comes from a `ring`, which is drawn outside
the box and costs no layout.

Selection resets per visit by comparing the incoming player during render
rather than clearing it in an effect — so a freshly opened dialog never paints
with the previous visit's choice highlighted.

The dialog offers **only the players whose removal would actually make room** —
`removalCandidates()` tests each one by simulating the removal. From a full
4-4-2, fitting a fifth defender offers all ten outfield players (drop a
defender → 4-4-2 again, a midfielder → 5-3-2, a forward → 5-4-1) but **never
the keeper**, since 5-4-2 is not a formation. Fitting a second keeper offers
only the keeper.

Offering "everyone" would have been misleading, which is why the set is
computed rather than assumed.

### Pitch rendering

[`Pitch`](../../src/components/squad/Pitch.tsx) is inline SVG — no image
request, no scaling artefacts, and the line colours can use theme values. On a
phone it is drawn **vertically** (own goal at the bottom, attacking upward),
which is how a lineup reads in the hand; from `lg` up it turns on its side, per
[Landscape from `lg` up](#landscape-from-lg-up). Either way: a turf gradient,
mown bands, centre circle and both penalty areas.

**The pitch fills the available height.** `AppShell`'s `main` is a flex column,
and a `flex-1` + `min-h-0` chain runs from the page through the tabs into
`LineupTab` and `Pitch`. The `min-h-0` at each level is the load-bearing part:
a flex child defaults to `min-height: auto` and would refuse to shrink below
its content, so the pitch would overflow rather than fit. The bench below is
`shrink-0`, keeping its natural height, and the pitch absorbs whatever is
left — with a `min-h-72` floor so a short viewport scrolls instead of
collapsing.

The pitch is a **grid of four equal bands, one per position**, running
attack-first — FWD, MID, DEF, GK — and all four are always rendered.
`grid-rows-4` down a portrait pitch, `grid-cols-4` across a landscape one.

The grid claims its height with **`flex-1`, not `h-full`**. That distinction
was a real bug: as a flex item, `height: 100%` resolved against the grid's own
content rather than its parent, so it sat at its natural 394px inside a 479px
pitch and left a band of empty grass under the keeper — measured in the
browser, not guessed. Growing into the space fills it reliably.

Distributing however many rows happened to exist (`justify-around`) made the
geometry depend on the lineup: a team with no striker sat its midfield at a
different height from one that had a striker, which was obvious on a wide
screen. Fixed bands keep every player where the position says they belong.
Every band always has content, because the mandatory minimums below guarantee
at least one avatar or placeholder in each. A crowded band — five defenders on
a narrow phone — wraps and scrolls inside its own band rather than pushing the
others out of their share.

#### Players scale with the pitch

A fixed 44px portrait looked right on a phone and lost on a 1280px screen. The
whole card now scales — portrait, name, fixture badge and the remove overlay
are all derived from one number by `playerMetrics()`, so nothing is left
half-sized. Measured: 54px avatars with 10px names at 390px wide, 71px with
14px names at 1280px.

The name plate rides up over the portrait's lower edge by 15%, so the two read
as one object rather than a caption floating under a circle.

##### Plates span the card

The plate is **12px wider than the portrait** — it runs the full width of the
button, not the width of the face. It used to span the face exactly, which
looked tidy and left every plate too narrow for what it carries: a kick-off
`Sa 15:30`, a crest beside an expected figure, a name. Those clipped or
squeezed at the sizes where they matter most — a phone's duel pitch draws 39px
portraits, whose plates went from 39px to 51px.

**It costs nothing.** Those 12px were the button's own padding, already inside
the footprint the band's fit budgets per card, so no portrait shrank and no
font dropped — the only change is which part of the card the padding belongs
to. Two neighbouring plates keep the band's `gap-1` between them, the same 4px
that has always separated the cards. It also retired `PLATE_BLEED`, the 4px the
editor's plate used to borrow for its fixture-and-figure line.

The size comes from a `ResizeObserver` on the grid, then `fitAvatar()` takes
the largest size that satisfies **both** limits: the width the busiest band can
give each player, and the height a band has after the plate. It searches
downward rather than solving, because the font size and crest are clamped and
the height is therefore piecewise.

**Fitting exactly is what makes it stable**, and getting there took three
attempts worth recording:

1. Dividing the row width by the player count overshot — each button is wider
   than its avatar and the gaps need room too — so five defenders **wrapped**
   on a phone.
2. Wrapping turned width pressure into height, which fed back into the height
   limit: wider avatars → wrap → taller band → the formula allowed a wider
   avatar. That loop settled with an 854px pitch on an 844px screen. Rows are
   now `flex-nowrap` with `overflow-hidden`, so width can never become height.
3. Taking a flat 54% of the band overshot by ~2px. The card pushed the pitch
   taller, the page gained a scrollbar, the scrollbar narrowed the row, and the
   size oscillated between two values forever. Hence solving for a card that
   provably fits.

All three were caught by measuring in a real browser at 390×844 and 1280×900,
including re-measuring after a delay to prove the layout settles.

#### Was unter dem Namen steht

Every plate has two lines: **who he is**, and one line about his matchday. A
chip in the pitch's top-right corner decides what that second line says,
*Punkte*, *Anpfiff* or *Marktwert*:

| Reading | The line | Answers |
| ------- | -------- | ------- |
| **Punkte** (default) | once his match has kicked off, **what he has scored** — the running figure, the score with the [Prognose](#die-prognose-nachgerechnet) beside it once the match is over, and `0` while nothing has arrived; before kick-off **only** the [expected points](#erwartete-punkte) with their target glyph, or `–` | how is this eleven doing, and how right was the model |
| **Anpfiff** | the kick-off: the time if it is **today**, the weekday otherwise — or his score once it has begun | who is already done, who plays on Sunday |
| **Marktwert** | what he was worth **on that matchday** — today's figure where the matchday has not been played — behind a coin glyph, abbreviated to `12,3 M` | what is this eleven made of |

```
         (Kane)                  (Kane)                  (Kane)
       ┌─────────┐             ┌─────────┐             ┌─────────┐
       │  Kane   │             │  Kane   │             │  Kane   │
       │   215   │             │   Sa    │             │  12,3M  │
       └─────────┘             └─────────┘             └─────────┘
         Punkte                  Anpfiff                Marktwert
```

**The opponent is in the portrait, on every reading** (since 2026-12-14). The
circle is cut diagonally from top-right to bottom-left, **off-centre**: the
player keeps about two thirds of it, and the opponent's crest takes the
lower-right wedge, on a ground of **its own colours** — the crest enlarged and
blurred under a dark wash. Home or away is a **tab behind the portrait**: a rounded panel one layer
under the circle, showing past its right rim in two tiles — on top *will he
start* (the start probability, or the club's sheet once it exists) in the
mark's own colour, beneath it the house or the aeroplane on black. It reaches
12px past the face, which is the card's own side padding, so the portrait sits
at the card's left edge and the plate keeps its full width for the name.
Badges on the portrait, marks in the plate's two lines and a strip down the
plate's edge were all tried on 2026-12-14 and rejected. **The upper tile follows the match.** Before kick-off it is the start
probability, then the club's sheet. **While his match runs** it answers *is he
on the pitch right now*: a pulsing green dot if he is, the armchair for a
substitute still waiting, a red arrow out once he has been taken off, a cross
if he is not in the squad. **Once it is over** it is the **minutes he
played**, written `67′` — 90 for a starter who stayed on, 67 for one taken off
in the 67th, 23 for whoever replaced him; stoppage time is not counted — with
the armchair kept for an unused substitute and the cross for an absent one.
`matchdayMark()` in [`cornerMarks.ts`](../../src/components/player/cornerMarks.ts)
draws it and `resolveParts()` in
[`useMatchLineup.ts`](../../src/api/hooks/useMatchLineup.ts) reckons it, from
the lineups and substitutions `/v4/matches/{id}/details` carries for running
and finished matches alike (probed 2026-12-14: 11 + 9 a side and ten
substitution events on a finished match). The
[match's own pitch](match-detail.md) wears the same tab, without the opponent
wedge.

**The card's outline is his score** (since 2026-12-14), on the duel's, a
manager's and the match's own pitch. Before kick-off the ring is the side's —
white, or the accent for the lower half of a duel and the away club. From the
moment he has a figure, running or settled, the portrait's ring, the tab's
edge and a hairline inside the plate all take **one colour: his points band**
on the [player scale](player-detail.md) — red below zero, white up to 99, lime
from 100, green from 200, gold from 300. The side is then read from the half
of the pitch he stands in. A benched player has no figure and keeps the
side's ring. The colours are the dark theme's in both themes
(`pitchPointsColor()` in
[`pointsScale.ts`](../../src/components/player/pointsScale.ts)), because the
cards are black plates on grass either way.

The duel's and a manager's lineup pitch carry the start probability the
same way, for matches still to come. It is [`MatchupAvatar`](../../src/components/player/MatchupAvatar.tsx),
drawn by the lineup editor, the live view and the read-only rosters (duel,
manager). The crest used to be on the plate's second line, last only on the
*Anpfiff* reading; with it gone the line is plain text, so the plate is a few
pixels shorter and the sizing search hands those to the portrait. A player
with no match is the whole portrait.

**The money is dated like every other figure on a past matchday.** The pitches
that draw a matchday behind us look each player's value up as it stood when
that matchday kicked off — the same per-player lookups the duel page's two
totals are summed from, so a duel costs nothing extra and a manager's lineup
pays for them only while the chip is actually set to *Marktwert*. The squad's
own two pitches never look anything up: the editor is about the matchday to
come and the live view about the one being played, and in both the figure in
force is today's.

**Where there is no value, there is nothing** — a player whose year of history
does not reach that far back, one sold since, or a pitch whose lookups are
still in flight. The line stays empty rather than quietly
showing points instead, which would be the chip saying one thing and the plates
another. It is also the one reading that neither overrules nor is overruled: a
market value is as true after the final whistle as before it.

**The crest is only on the *Anpfiff* reading** (Andreas, 2026-12-13). It used
to lead the line on all three; beside a score or a value it was a second fact
crowding the one the reader had chosen, so it now stands only where the plate
is about the match to come and *who against* is half the answer. The line keeps
the crest's height on every reading, so the cards do not change size with the
chip.

**Kicked off means a number.** A player whose match is on or over shows what he
has scored, and `0` while there is nothing yet — a substitute still on his
club's bench, a starter who has not scored — rather than a blank that could
mean anything (Andreas, 2026-12-13).

**Points beat the whistle.** A player who already has points has already kicked
off, so his plate shows the points whichever way the chip is set: printing the
whistle he has been through would spend the line on the one fact about him that
has stopped mattering. The setting is really about the matches still to come,
and a half-played matchday sorts itself — the finished men show what they
scored, the rest show when they start.

#### Die Prognose, nachgerechnet

**Once a player's match is over, his plate carries both numbers** — what he
scored, and what the [Prognose](../pointcast.md) said he would:

```
       ┌─────────┐
       │  Kane   │
       │(BVB)215·118
       └─────────┘
        erzielt · Prognose
```

The score keeps the white it has always had; the prediction stands beside it in
the model's orange, the same colour it wears on a squad row and over a pitch
before kick-off. A forecast is a claim, and a claim nobody ever checks is
decoration — this is the one moment in the week where checking it costs a
glance instead of a trip to another screen, and a matchday of eleven such pairs
says more about the model than any single number could.

Three rules keep the pair honest:

- **The model's own figure, never yours.** Where you have typed an
  [expected-points guess](#erwartete-punkte) of your own, it still beats the
  prediction *before* kick-off — but it never stands in for it here. The point
  of the pair is marking the model against a result it could not see coming,
  and your guess marking its homework would say nothing.
- **Only after the whistle.** A running match is a tally still climbing, and
  the prediction is for ninety minutes; putting them side by side at minute 20
  would flatter or damn the model by the clock. The plate waits for the match
  to be finished *and* the points to be in.
- **It can simply be absent.** The [pointcast run](../pointcast.md) publishes
  the **coming** matchday and drops the ones behind it, so a matchday older
  than the current file is a pitch of plain scores again. Nothing announces
  that: the second figure is an extra on a line that was complete without it.

The tooltip and the screen-reader text spell the comparison out with the
deviation the plate has no room for — *215 Punkte · Prognose 118 (+97)* —
signed from the **player's** side, so `+` means he beat what was predicted of
him.

**One thing beside the crest, because one is what fits.** A plate is about fifty
pixels wide on a phone's eight-band duel pitch; a crest, a number *and* a time
is not a plate, it is a table. Whatever is not showing is still in the card's
tooltip and its screen-reader text, as it always was.

The settled pair is the one exception, and it is paid for rather than wished
away: it drops the target glyph the expected figure carries (the score next to
it already says which of the two is real), separates the numbers with a
hairline `·`, and lets the **prediction** be the half that truncates where the
plate is tightest. The number you came for is never the one that gets clipped.

**The choice is a [preference](preferences.md)**, not component state, so every
pitch in the app changes at once and the setting outlives the visit. A reader
who switched to the kick-offs on his own lineup did not mean "only here" — the
same reasoning as [24 h oder seit Kauf](#24-h-oder-seit-kauf) on the squad
rows. Its control is on the grass rather than on the preferences page for the
reason the ticker's bell is on the match screen: it answers a question you have
*while looking at an eleven*.

**Where the chip is.** The pitch's top-right corner, as the same smoked disc
the [full-screen button](duel-detail.md#full-screen) uses — beside that button
where there is one, and in its place full screen, where the question is at its
most pressing. Four pitches have it:

| Pitch | |
| ----- | - |
| [Aufstellung](#lineup-tab) | the editor, and the [scenario](whatif.md)'s copy of it |
| [Live](#live-tab) | one's own eleven while it plays |
| [Duel](duel-detail.md) | both elevens at once — twenty-two crests and twenty-two figures |
| [Manager](manager-detail.md#aufstellung) | a rival's eleven for any matchday |

The pitches that are about **one club** have neither the chip nor the crest: a
[match's](match-detail.md) two line-ups, a [club's live eleven](team.md#live),
and an [expected line-up](../ligainsider.md). Every player there has the same
opponent and the same kick-off, so both readings would print one answer eleven
times — those plates keep the plain `named` budget and spend their second line
on the figure.

**What it costs the layout.** A crest is taller than a line of text, and the
card sizing is a search that fits the busiest band exactly — so every pitch with
a crest on it is budgeted for one. The squad's two keep the `full` plate they
have always had. The duel's and the manager's take `crested`: the same height,
but the 30px portrait floor those eight-band pitches need rather than `full`'s
40px, because a 42px plate still holds a 14px crest beside three digits and
there is no reason a phone should lose portrait size for a mark that fits.

Bench rows are untouched by any of this: a row has the width for the crest, the
figure *and* the chips, which is the whole reason the bench reads differently
from the grass.

#### Landscape from `lg` up

From **`lg` (64rem)** — the same breakpoint the sidebar appears at, see
[routing and layout](../routing-and-layout.md#the-same-breakpoint-turns-the-pitches)
— every pitch in the app is drawn **on its side**, each band a column of
players instead of a row.

**And on a phone held sideways, full screen.** `usePitchOrientation()` takes an
`isFullscreen` flag and adds `(orientation: landscape)` to the test when it is
set, so turning the phone inside the
[full-screen pane](../../src/components/ui/FullscreenPane.tsx) turns the pitch
with it — which is the reason anybody turns a phone sideways looking at a
lineup. **Only full screen**: inline, a sideways phone still has a header, a
tab bar and a bench under the grass, so the pitch's own share of that window is
a short wide strip, and four columns in it read worse than four rows.

**Which end the keeper goes depends on how many elevens are on the grass**, and
the two answers are not the same rotation:

- **One eleven** — the [lineup editor](#lineup-tab), the [live pitch](#live-tab),
  a [manager's](manager-detail.md), a [club's team sheet](team.md) — is drawn
  **keeper at the far left, strikers at the right**, attacking rightwards
  (`singleTeamOrder()` hands back `ROW_ORDER_MIRRORED`). Turning the phone's
  pitch literally would have put the keeper on the right, which is backwards
  from how a team is written down and read: 4-4-2 runs from the back, and so
  does every formation graphic anyone has seen.
- **Two elevens** — [duel](duel-detail.md) and [match](match-detail.md) — have
  no such freedom, because the halves must face each other. Home keeps the
  mirrored order and away the normal one, so **home's keeper is at the far
  left and away's at the far right**, the two attacks meeting in the middle —
  which is also where the scoreline above already puts those two teams.

**It is a rearrangement, not a CSS `rotate`.** A rotated pitch would take every
name, number and badge with it and leave the reader tilting their head. So:

| | Portrait | Landscape |
| --- | --- | --- |
| Band grid | `grid-rows-4` / `-8` | `grid-cols-4` / `-8` |
| A band | a row of cards | a column of cards |
| Markings | 100×150 viewBox | 150×100 viewBox, drawn out separately |
| Corner plates | both left, stacked | both along the bottom, left and right |
| Sizing budget | bands cut from the height, players packed along the width | the two swapped |

All of it goes through `pitchMetrics`: `usePitchOrientation()` answers the
query once per pitch, `pitchGridClass()` / `PITCH_BAND_CLASS` give the two
layouts their classes — written out as literals, because Tailwind scans source
text and `grid-rows-${n}` is not a class it can see — and `fitPitchMetrics()`
takes an `orientation` that swaps which dimension the bands are cut from and
which the players are packed along. **Nothing about a card changes**: same
portraits, same plates, same search for the largest one that fits.

The sizing swap is the part that has to be right. In landscape the busiest band
is a *column* of five, so the pitch's height is what those five share and the
band's own width is what each card is measured against — the exact mirror of
portrait, gaps included. A landscape pitch therefore wants more height than a
portrait one before it hits the avatar floor (five stacked cards, not four
bands), which is why `Pitch` carries a taller floor in that orientation.

#### Placeholders stand for mandatory places only

A position short of the minimum every formation requires shows a dashed slot
labelled with the position and *offen*. With no striker fielded, one striker
placeholder appears; an empty pitch shows seven (1 keeper, 3 defenders, 2
midfielders, 1 forward).

The distinction matters. `POSITION_MINIMUMS` is **derived from `FORMATIONS`**
— the per-position minimum across all ten — so it cannot drift from the
formation list, and it comes out as exactly the 1/3/2/1 Kickbase documents.
Those are formation-*independent* facts, which is what makes them safe to
draw.

An earlier version filled out the remaining slots of an *assumed* formation
instead. That was removed because it implied a shape the user had not chosen —
a lineup of four defenders would sprout two more dashed defender slots purely
because 4-4-2 happened to be the closest match. Minimums have no such problem:
a complete eleven shows no placeholders in any of the ten formations, and
nothing is ever suggested that every legal formation does not require.

Placeholders are not interactive. A tap could not do anything unambiguous, and
the bench below is where players are picked.

That follows from showing the *effective* formation rather than a nearest legal
one: placeholders would have to be drawn against some assumed formation, which
would imply a shape the user has not chosen.

Each fielded player shows their image with a white ring, a name label on a
dark plate beneath (legible over grass), the status mark in the top-left corner
when not match-fit, and their next fixture.

**And what he is expected to score, on the same line as the fixture**: the
crest, then the target glyph and the figure, accent green for the reader's own
guess and orange for the model's prediction — the same figure the
[row one tab away](#erwartete-punkte) carries under the name. An eleven is chosen
against the alternatives and this is the pitch the choosing happens on, so the
figure belongs here most of all. A plate line rather than a corner badge,
because both corners of this portrait are taken (status mark, lineup
probability) and the middle is the remove control on hover.

**One line, not a third one**, and the reason is the portrait. The two are one
thought — *Bayern away, 141*: the opponent is why the figure is what it is. A
line of its own would also have cost about 13px of card, and cards are sized by
a search that fits the busiest band, so every pitch on a phone would have shrunk
to carry it. On one line the crest is still the tallest thing there, so the
figure rides inside a height budget that was already solved.

Width is what it costs instead, and the plate pays for it twice over: it drops
to `px-0.5`, and it **spans the whole card rather than the portrait** — 12px
wider than the face, per [Plates span the card](#plates-span-the-card). This
line is what that allowance was invented for, back when it was a 4px bleed for
the editor alone.

**The bench cards carry the pair too.** They used to show the fixture alone,
on the argument that a card that size fits one secondary fact and the opponent
is the one that decides whether to field him. The figure is that decision made
— it already has the opponent in it — so the two now sit together there as
well, which is also what makes the bench comparable to the pitch at a glance.

### Verified

The rule engine was checked against generated cases: all ten formations total
11 and meet the documented minimums, none duplicated, every formation is
reachable one player at a time and displays as itself, a second keeper /
sixth defender / seventh midfielder / fifth forward are all rejected, a full
lineup rejects everything, and the removal candidates are position-relevant.

The logic is pure and takes no React dependency, so it is ready for real tests
once a runner is added — see [Infrastructure](../infrastructure.md#not-yet-done).

## Live tab

`/leagues/:leagueId/squad/live` ·
[`LiveTab`](../../src/components/squad/LiveTab.tsx)

The manager's own team on the **running** matchday, scoring as it happens.

```
  1.284 Punkte  ⚠ −100                      [👕|≡]
  3. Spieltag · 4 laufend · 2 offen

  ┌──────────────────────────────────────────┐
  │              (Kane)  (Sané)              │   plate: name
  │               215      12                │   plate: points
  │                                          │
  │      (Olise) (Kimmich) (Grimaldo) …      │
  │        88       141        —             │
  │  ⋯                                       │
  │                (Nübel)                   │
  │                  64                      │
  └──────────────────────────────────────────┘
```

### When it exists

Only while the competition's current matchday is **between its first kick-off
and its last final whistle**. That is `liveMatchday()` in
[`models.ts`](../../src/api/models.ts), which is
[`matchdayState()`](#the-bottom-bar) reading `live` for the day the competition
itself calls current:

| Situation | Live tab |
| --------- | -------- |
| Before the first kick-off of the matchday | absent |
| First kick-off passed, some fixture unfinished | **present** |
| Every fixture reports `st === 2` | absent |
| Between matchdays | absent — `currentDay` has already moved to the next one |

It reads the season fixture list the page already has (`useSeasonSchedule`, a
third `select` over the same cache entry as `useCurrentMatchday`), so asking
the question costs **no request**.

It is a clock comparison against an hour-cached list, so the tab appears on the
next render after kick-off — a focus refetch, or the live view's own
minute-poll once open — rather than at the second. That is precise enough for a
matchday that runs across two days, and cheaper than a timer whose only job is
to make a tab appear.

**The route is registered unconditionally** and the page redirects to the Kader
when nothing is live, so a link kept from last Saturday lands on the squad
rather than on an empty pitch. Same pattern as `duels` in a non-duel league.
While the schedule is still loading the answer is "not known yet", not "no", so
that case renders a skeleton instead of redirecting.

### Developing against it

A live matchday happens for a few hours a week, so
`npm run dev:live` replays the most recently played one as if it were running:
real fixtures, real points, the tab present, matches in every state. See
[Development profiles](../infrastructure.md#development-profiles) — including
what it deliberately does not fake, and why a shifted clock alone is not
enough.

### Aufstellung — the pitch

The fielded eleven, each portrait carrying the points it has scored so far:
**picture, name, points**, in that order down the card.

The points replace the fixture badge that the editor's plate carries, and the
plate follows the same rule as the duel pitch: the points when they are known,
the **[expected points](#erwartete-punkte)** while the match is still to come —
the target glyph and the figure, orange for the model's prediction and accent
green for the reader's own guess —
the **kick-off** where no figure expects anything of him, and `–` only when
there is nothing to say, never `0` for a player who has not scored. See
[the one figure a player gets](duel-detail.md#the-one-figure-a-player-gets); on
grass that distinction is the difference between *hasn't kicked off* and
*played and scored nothing*.

A live matchday runs from a Friday evening to a Sunday night, so for most of
the hours this view is open half the eleven has not kicked off — which is
exactly the half whose plate used to hold nothing but a time.

**The header gained a second figure for the same reason:** `⌖ 1.240` beside
the running total, which is
`SUM(coalesce(real points, your guess, the model's prediction))` over the
fielded eleven ([`projectedPointsTotal()`](../../src/lib/expectedPoints.ts)) —
where the eleven is heading, not only where it stands. "200 behind" means
nothing without "and four still to play", and this is that sentence as one
number. Accent green once any part of it is a guess of the reader's own, orange
while it is all the model's, gone once every match is settled. It deliberately
does **not** fold in the empty-slot penalty: that is the chip next to it, and
one figure carrying both would agree with nothing else on the screen.

**Tapping a portrait opens the actions behind its number** — the same
[breakdown](player-detail.md#the-match-breakdown) the player page and the two
match pitches draw. Its header is the **player**: his face, his name and the
total the rows add up to, linking to his page, exactly as on every other pitch.
It used to link to the match on the argument that this is your own eleven and
the men are the one thing you already know — true, and still the wrong thing to
put in a header, which has to say whose sheet you are looking at before it
offers to take you anywhere. The matchday page is a tab away on the shell's own
navigation.

**The corner carries the club's team sheet** while one is out and the match has
not started, and nothing at all outside that hour: a green check for the
starting eleven, an armchair for the club's bench, a red cross for a player who
is not in the squad at all. The lineup is locked by then, so it is not
actionable for the running matchday — it is how you find out, at 14:30 on a
Saturday, that the striker you fielded is not going to play. Same mark, same
rules and the same source as on the duel page:
[The club's team sheet](duel-detail.md#the-clubs-team-sheet).

**A running match tints the ring and the figure accent-coloured, and nothing
else does.** It is the one state that is going to change, so it is the one
worth spotting from across the pitch; if every state were coloured, eleven
portraits would read as a warning light. An expected figure borrows the same
green when it is the reader's own guess, and the two can never be confused: a
match cannot be running and still to come at once.

The same four fixed bands and the same card sizing as the editor's pitch —
both go through [`pitchMetrics`](../../src/components/squad/pitchMetrics.ts),
which was extracted from `LineupTab` the moment a second pitch existed. Two
views of the same eleven drawing players at different sizes on the same screen
would look like a bug, and the measuring, the `fitAvatar` search and the
oscillation traps documented under [Pitch rendering](#pitch-rendering) are all
too hard-won to have a second copy of.

**No placeholders for the empty slots.** The editor draws them because they are
places you can still fill; here the lineup is locked, and a dashed slot reading
*offen* would invite a tap that cannot do anything. The missing points are
named once, in the header chip.

### Rangliste — every player, best first

The second view is the whole squad ranked by what it scored **including the
players who were not fielded**, tagged *Bank*.

That is the point of the view. A bench player scored what they scored, it just
did not count, and the only way to know whether the lineup was right is to see
them ranked against the eleven that played. Splitting the list into fielded and
benched sections would hide exactly that comparison. Players with no score yet
sort **last**, not as zero.

The rows are literally the duel page's
[`DuelPlayerRow`](../../src/components/duels/DuelPlayerRow.tsx), and the
players are its `DuelPlayer` model, because a live squad *is* one side of a
duel with the opponent left out: same statuses, same points rule, same bench.
The only field with no meaning here is `managerId` — there is one manager — so
that field became optional rather than a near-identical second model being
written. The rows carry the expected-points chip for the matches still to
come, in front of the figure column, exactly as they do on the duel page — and
with them the shared row's **flush portrait** and the placement drawn as `1.`
on the left in the type every ranking in the app gives it. Tapping a row, or a
portrait on the pitch, opens the player's own page; there is nothing on this
view to edit.

### The header

```
1.284 Punkte  ⚠ −100
3. Spieltag · 4 laufend · 2 offen
```

**The figure is the sum of the fielded rows**, not Kickbase's own matchday
total from the standings. On a live matchday the two describe the same eleven —
this *is* today's lineup, being played right now — and summing the rows keeps
the header consistent with the players underneath it as they fill in, one
request at a time. A spinner sits beside it while any of them is in flight,
because a total that is still climbing should not look settled. (The
[duel page](duel-detail.md#the-squad-it-shows-is-the-matchdays) takes the opposite
decision for the opposite reason: it also renders *past* matchdays, where
today's squad and that day's points do not add up to the official total.)

`n laufend · n offen` is the question a live view actually raises: 200 points
behind with four matches still to kick off is not the position 200 points
behind with none.

The **penalty chip** appears when fewer than eleven are fielded, because that
is the one way this sum and Kickbase's official total legitimately differ —
every empty slot costs 100 points, and the standings subtract them.

The two layouts are switched by the app's **one-button, two-glyph**
[pair toggle](../../src/components/ui/PairToggle.tsx), and the choice is
remembered in `localStorage`
(`litbase.squad.live.view`, default the pitch) through the app's safe wrapper.
Not in the URL: a layout is a preference, not a place.

### Data

| Query | Endpoint | Shared with |
| ----- | -------- | ----------- |
| `useSquad` | `/leagues/{id}/squad` | the other two views — already warm |
| `useSeasonSchedule` | `/competitions/{id}/matchdays` | `useCurrentMatchday`, duel picker |
| `useMatchdayFixtures` | the same cache entry, a third `select` | [Duel detail](duel-detail.md) |
| `useMatchdaySquad` | `/leagues/{id}/users/{uid}/teamcenter?dayNumber=` | [Duel detail](duel-detail.md) — **and the live points**, polled at 10 s |
| `useMatchdayPoints` ×N | `/playercenter/{pid}` live, `/players/{pid}` settled | [Duel detail](duel-detail.md#where-the-points-come-from) |
| `useLiveMatches` ×N | `/matches/{matchId}/details` | [Duel detail](duel-detail.md#where-the-live-numbers-come-from) |
| `useTeamSheets` ×N | the same endpoint, matches yet to start | [Duel detail](duel-detail.md#the-clubs-team-sheet) |

**The squad is the matchday's whenever it can be.**
[`useMatchdaySquad`](../../src/api/hooks/useMatchdaySquad.ts) reads the
snapshot endpoint, so a player sold after kick-off keeps the points he scored
for you and one bought mid-matchday does not appear with a borrowed `–`.

Today's squad is still read, for two things: every player's **position**,
which the snapshot does not reliably carry, and as the **fallback roster**
until the snapshot has a lineup in it — `lp` is empty before the matchday
starts, and `lo` is the only thing that knows the eleven until then. The switch
is `canUseMatchdaySquad()`, shared with the duel page, which is also where the
measurement behind it is written down.

A player **transferred away since** the matchday is in the snapshot but in no
current squad, so his position can be unknown. He keeps his points and his row
in the Rangliste; the pitch cannot place him and simply leaves him out.

The **match** state — the live score, the minute, the goals and cards on each
row of the Rangliste — comes from
[`useLiveMatches`](../../src/api/hooks/useLiveMatches.ts): one request per
match, nine for a matchday, polled only while a match is running. Before it,
scores came from the hour-cached fixture list and the minute had no source at
all.

**The live points come from the snapshot itself.** Its `p` per player is the
running tally Kickbase's own standings sum, so one polled request carries the
whole squad's scores — and the header total is then guaranteed to agree with the
rows under it, since both come from the one payload. That is why this query
polls at the live rate while a match is running and is left alone otherwise.

`ph` on the player endpoint carries **nothing at all** while a match is being
played, which is what had this view showing `–` through a whole matchday; see
[Where the points come from](duel-detail.md#where-the-points-come-from) for the
two sources and which wins when.

[`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) still owns the
per-player fallback and its cost rules: a player whose match has not kicked off
is not fetched, a settled one is fetched once, and only players on the pitch are
polled. On this view it is nearly idle — the snapshot has already answered for
everyone in it. It shares the `qk.playerDetail` cache entry with
[`useStartProbabilities`](#where-it-comes-from-and-what-it-costs), so a manager
who has been on the Kader view has already paid for most of these.

### States

| State | Rendering |
| ----- | --------- |
| Schedule loading, URL says `live` | `SkeletonList rows={8}` — not the Kader, which would flash the wrong view |
| No matchday running | Redirect to `/squad` |
| Fixtures failed | `ErrorState` with retry |
| Points still arriving | Rows render with `–` and fill in; a spinner in the header |
| Nobody fielded | The pitch says so instead of showing four empty bands |

## Possible extensions

- Sort or filter by [lineup probability](#lineup-probability-prob) — the tier is
  a number now, so "hide everyone who is `4` or worse" is a one-line filter.
- Surface `offerCount` so pending offers are visible without opening the
  market.
- A lineup/formation view using `lo` instead of the flat grouped list.
- Sort control (points, average, value, trend) — the grouping is currently
  fixed.
- **Read from `GET /v4/leagues/{id}/lineup/overview`** rather than deriving the
  lineup from the squad's `lo`. That endpoint returns `lp[]` with `lo` *and*
  `lst` (a per-slot validity flag — `0` for players who cannot play, e.g.
  `st: 128`), which the squad payload does not expose.
- **`POST /lineup/fill`** auto-fills a lineup. Note its body uses different
  field names to `POST /lineup`: `{ lud, pls }` rather than `{ type, players }`.
- **Confirm what the `st` codes mean** and give each kind its own mark — a
  plaster for an injury, a card for a suspension. See
  [Availability (`st`)](#availability-st): the values have never been observed
  systematically, so one mark stands for all of them today.
- Show `stxt` in the bench card's text as well, alongside the
  [probability badge](#lineup-probability-prob) already on its avatar. The
  bench card carries no status mark at all yet.
- Warn on save when the lineup contains players at tier `4` or `5`: the badge
  is passive, and an eleven with three excluded players is worth interrupting.
- Show goals, assists and minutes on the [live](#live-tab) rows — the player
  detail responses the points come from already carry `g`, `a` and the events,
  so nothing further would be fetched.
- Compare the live total against Kickbase's own `mdp` from the standings. Now
  that the rows are the matchday's real squad the two should agree up to the
  empty-slot penalty, so a mismatch would point at something genuinely wrong.
- **Offer past matchdays here.** The data layer already takes any `day`; what
  is missing is a way to choose one, and a decision about whether that belongs
  on this tab or on a screen of its own.
- **Score the guesses.** [Expected points](#erwartete-punkte) are kept per
  matchday and never pruned, so once a matchday is over the actual points are
  one query away and "you were 40 out on him" is a comparison nothing else in
  the app can offer.
- **Guess from the pitch too.** On this page the sheet opens from the Kader
  row only; a long press on a pitch portrait is free real estate, though the
  short press there already means "take him off".
- **A total on a rival's Aufstellung**, next to the one on your own pitch —
  the tab shows a *chosen* matchday, so it would have to appear only while
  that is the current one.
