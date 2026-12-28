# Duel detail — "Duell"

[← Back to index](../README.md) ·
Routes `/leagues/:leagueId/duels/:duelId?day=N`, `…/:duelId/ranking`,
`…/:duelId/h2h` and `…/:duelId/live` ·
[`src/pages/DuelDetailPage.tsx`](../../src/pages/DuelDetailPage.tsx)

One duel from the [Matchcenter](matchcenter.md)'s list, opened: both elevens, a combined
player ranking, the two squads [compared](#vergleich), and — while the matches
run — a [live log](#live) of what both elevens are doing to the score.

## Layout

```
  (D) 834:824 (G) │ (M) 712:903 (K) │ ⋯   ← the matchday's other duels
  (A) Danger du        :        GOATstaller (A)
      834                              824
      4 laufend · 2 offen      3 laufend · 1 offen
  1. Spieltag · Live

  ┌──────────────────────────────────────────┐
  │ (A) Danger du ⌖1.240 🪙98,200 M €        │   whose half, where it is
  │                (Raab)                    │   heading, and what the
  │                  9                       │   eleven cost — keeper, top
  │      (Anton) (Koch) (Tah) (Kimmich)      │   defence
  │        158     44    31      88          │
  │  ⋯                                       │
  │             (Kane)  (Sané)               │   attack
  │              215      12                 │
  │ ─────────────────────────────────────────│   halfway line
  │           (Guirassy) (Olise)             │   attack, facing back
  │               76        41               │
  │  ⋯                                       │
  │                (Nübel)                   │   keeper, bottom
  │                  64                      │
  │ (A) GOATstaller ⌖1.180 🪙101,400 M €     │
  └──────────────────────────────────────────┘

  DANGER DU 🪑 🪙142,500 M €   GOATSTALLER 🪑 🪙138,900 M €
  ┌───────────────────────┐    ┌───────────────────────┐
  │ (a) Karaman        🪑 │    │ (a) Führich        92 │
  │ (a) Burkardt        4 │    │ (a) Grimaldo       🪑 │
  └───────────────────────┘    └───────────────────────┘

  ┌──────────────────────────────────────────┐
  │     👕            🏆            ⚖        │   the bottom tab bar
  │ Aufstellung    Rangliste    Vergleich    │
  └──────────────────────────────────────────┘
```

**One pitch, two elevens facing each other.** The first manager's keeper is at
the top and the second's at the bottom, so the two attacks meet at the halfway
line the way a real fixture is drawn. It is **eight bands**, not four: the top
half runs keeper → defence → midfield → attack downwards (`ROW_ORDER_MIRRORED`)
and the bottom half runs the usual way up (`ROW_ORDER`). The card sizing in
[`pitchMetrics`](../../src/components/squad/pitchMetrics.ts) has to be told
`rows: 8`, or every portrait is budgeted twice the height it has and the lot
gets clipped.

From **`lg` up the pitch turns on its side** and the two halves sit *left and
right* instead — the first manager on the left, which is where the header's
scoreline already has them. Same eight bands, drawn as columns; see
[Landscape from `lg` up](squad.md#landscape-from-lg-up).

**Portraits carry a picture, a name and one figure.** The figure is the points,
what he is **expected** to score while his match is still to come, or the
kick-off time when nothing expects anything of him — see [the one figure a
player gets](#the-one-figure-a-player-gets) — and it is tinted accent while
that player's match is running.

The name went on because a pitch exists to be **read across**, and 22 faces at
the size eight bands leave are 22 strangers without one: the figure answers
*how many* and never *who*. It costs the card a second line of text, which is
why the plate is sized `plate: 'named'` and the avatar floor is 30px rather
than the 26px a bare figure allowed — and why the pitch's own floor grew from
30rem to `min-h-[34rem]`, which is exactly eight floor-sized cards plus the
grid's padding. On the narrowest phone that leaves about four characters of
surname, which is enough to tell two portraits apart; the whole name is in the
card's tooltip, as it always was. A fixture badge would still be noise here and
is still not drawn.

**34rem is only the floor now: on the page, the portrait pitch grows to what
its width can carry** (2026-12-14). Eight bands in a fixed 34rem ran out of
height long before a phone ran out of width, so all 22 portraits sat at the
30px floor with the grass mostly bare. `pitchHeightForWidth()` in
[`pitchMetrics.ts`](../../src/components/squad/pitchMetrics.ts) asks the other
way round — the largest card a row of five fits across, bounded by one screen
less 96px of page chrome — and the grid takes that as its `min-height`. On a
375×844 phone that is a 54px portrait with a 12px name on a 744px pitch; on a
667px-tall one it stays near the floor. Full screen and landscape are handed a
box and fill it as before.

**Each corner chip also carries where that eleven is heading** — `⌖ 1.240`,
`SUM(coalesce(real points, the reader's guess, the model's prediction))` over
the fielded eleven ([`projectedPointsTotal()`](../../src/lib/expectedPoints.ts)).
A duel read before the weekend is two projections against each other, and the
scoreline in the header can only ever be two facts about the past. The
manager's name gives up width for it (`max-w-28` truncates): four digits of
projection beat the last four letters of a name on this pitch. Both chips
disappear once every match is settled, and the composition is in the tooltip.

**Telling the sides apart** takes two things: the ring around each portrait
(white on top, accent below) and a small manager chip in each half's corner.
The chips exist because the header pairs the managers *left and right* while a
portrait pitch has to stack them *top and bottom* — something has to bridge
those two arrangements, and a legend would cost a row of height the pitch
cannot spare. (On a landscape pitch the two arrangements finally agree, and the
chips sit **side by side along the bottom**, left and right, reading as one line
in the order the header names them.)

Each chip is also **a link to that manager**, matchday and all — see
[Manager](manager-detail.md). It is the only thing on this pitch that names a
manager (the portraits are the players' and belong to the breakdown), and where
it leads is the same eleven drawn at twice the size with a bench you can read.

The portraits and the bench rows themselves are shared with that page: the card,
the plate and the bench row live in
[`RosterPitch`](../../src/components/roster/RosterPitch.tsx), so one player
cannot be a different size or colour on two screens one tap apart. What stays
here is the arrangement — eight bands, two benches side by side — which is the
part a duel does differently.

### The action breakdown

**Tapping a portrait opens the actions behind its number** — the same
[breakdown](player-detail.md#the-match-breakdown) the player page draws, from
`events[]` on the player centre.

It is the answer to what these plates always begged: they carry a points figure
and nothing else, and a duel is read precisely to find out where those points
came from. A tap now says *Tor (ABW) +100, Ballverlust −1, Minutenbonus +10*
rather than leaving 239 to stand there unexplained. It works mid-match too —
the endpoint serves the running tally with its events, so the list grows as the
match does.

**The header is the player** — his face, his name, his total — and it links to
[his page](player-detail.md). On a duel the fixture is usually beside the point
and the man is not, and a pitch of twenty-two portraits is exactly where a
sheet has to confirm *which* one you tapped. Every pitch in the app now reads
the same way; only the player's own page differs, where the header would lead
to the page under it and the match line takes the link instead.

Portraits were not tappable at all before this, so nothing was taken away. A
player whose club has no match that matchday has no actions to show and stays
inert.

**The bench rows open the same dialog.** They were deliberately inert at first —
the argument being that a tap on this page belongs to the pitch — and that was
wrong for the reason the bench is drawn at all: a bench outscoring the eleven is
the most interesting thing a duel can tell you, and *why did he score nothing*
is the question these rows exist to raise. A substitute's number was the one
figure on the page that could not be opened.

### This replaced two stacked lists

The lineup view used to be two `RosterCard`s: a header per manager over eleven
rows, each with a fixture, a status word and a position. Those rows carried
more per player and still lost what a duel is about — the shape of two teams
against each other, and where the points are coming from. The pitch answers
that in one look, and the [Rangliste](#the-ranking-tab) is one tap away for
the per-player detail, so nothing is actually gone.

### The bench: two columns, left and right

Below the pitch, one column per manager — **first manager left, second
right**, matching the header rather than the pitch. Stacked rows rather than a
sideways-scrolling strip, because two benches side by side are meant to be
*compared*: rows at matching heights read against each other, and nothing hides
off the edge waiting to be swiped into view. A row has the width for a name
where a portrait on the pitch does not, so these carry one.

Bench players are dimmed as a set — the column heading says what they are, and
repeating "Bank" down every row is noise. A manager with a full eleven and
nothing spare gets *Alle Spieler aufgestellt* rather than an empty box.

**The heading's right-hand end carries the whole squad's market value** at
kick-off — see [below](#the-market-values-dated-to-the-kick-off). It is pushed
there with `ml-auto` rather than by making the heading a `justify-between` row,
so the manager's name is what gives way when the column is narrow and the two
columns' figures keep the same right edge.

### The market values, dated to the kick-off

**On the grass and on the bench, not in the header.**
[`DuelMarketValueFigure`](../../src/components/duels/DuelMarketValueFigure.tsx)
is one figure — a coin glyph and a sum — drawn in two places per manager:

| Figure | Where | What it counts |
| ------ | ----- | -------------- |
| **Elf** | that side's corner name plate on the pitch, on a line of its own under the manager | the eleven that was fielded |
| **Kader** | that manager's [bench heading](#the-bench-two-columns-left-and-right), pushed to the right end of the row | every player he held that matchday |

The eleven's value belongs *on the grass* because the grass is what it is a
fact about — the question it answers is *what did he put out there*, and
reading it off a strip somewhere else makes you look away from the thing it
describes. The squad's belongs on the bench for the mirror reason: the bench is
the half of the squad the pitch cannot show, and a twenty-two-player total
sitting over eleven portraits reads as the eleven's.

**The two bench headings are one grid row**, so the two squad totals sit at the
same height and can be read straight across — the same reason the rows under
them are stacked rather than scrolled. The two plate figures face each other
across the halfway line for the same reason.

**The plate has two lines.** The top one is the pair that is read together —
the manager, and the projection saying where his eleven is heading — and the
money sits under it. It rode beside the projection at first, and the row was
simply too long: a name, a four-digit projection and `12,346 M €` is more than
the corner of a pitch can hold on a phone, and what gave way was the manager's
name, truncated to `max-w-20` on a pitch whose whole job is telling two
managers apart. Stacked, the name has its `max-w-28` back and the plate wears
`rounded-lg` instead of the pill, which is the shape the
[manager page](manager-detail.md)'s own total plate has always had. The money
is drawn at `text-white/70` against the projection's full colour — the
projection is what moves over a weekend and is watched; the value does not move
and is there to be found.

**There was a strip under the scoreline** for about a day — three columns,
*Elf* over *Kader*, a caption naming the valuation day. It read well and it was
in the wrong place: it cost a block of height at the top of a page whose content
wants to be a pitch, to say something the pitch itself could carry.

**So the Rangliste has no market values.** That tab has neither an eleven nor a
bench to hang them on, and the figures do not follow it — the previous strip
belonged to neither tab and showed on both. The
[full-screen](#full-screen) pitch keeps the plates, and keeps the bench totals
too wherever the benches come along, which is landscape.

**Each figure carries its own date.** Kickbase moves every market value nightly
at **22:00 German time**, so a matchday kicking off on Friday evening is played
on **Thursday night's** figures. Quoting today's value against a matchday three
weeks old would be quoting a number nobody could have been deciding on. The rule
is [`standingDay`](../../src/api/models.ts)'s, already written down for dating a
transfer against the market ([Player — Transfers](player-detail.md)); this page
hands it the matchday's first kick-off, and the valuation day it comes back with
is what the tooltip and the screen-reader label name. There is no room on a
plate for a caption, which is why the date moved into the tooltip when the
strip went.

**The same lookups feed the plates on the grass.** Set the pitch's corner chip
to *Marktwert* ([Kader — Was unter dem Namen steht](squad.md#was-unter-dem-namen-steht))
and every portrait's second line carries that player's own value for the
matchday, out of the very map these two totals are summed from. It costs this
page nothing: the requests are already made.

A total the lookups could not complete is marked `≈` and its tooltip says how
many players are missing from it. That happens for a matchday older than the
year of history the API serves, and for a player whose request failed: the sum
is still the best answer available, and blanking it over one player out of
twenty-two would be worse than an honest undercount. Nothing is drawn at all
until the figures land — a `0 €` on a pitch plate is a claim.

### Header

**Each half of the scoreline is a link to that manager** —
[Manager](manager-detail.md), carrying `?day=`. On this page there is nothing
else a tap on a half could mean: the duel is what you are already looking at,
so the face, the name and the total together are one target, which is the
largest a two-column header can offer a thumb.

The scoreline is otherwise unchanged except that **`n laufend · n offen` moved
into it**, under the manager it belongs to. It used to sit inside each roster card, which
the pitch replaced; it reads better here anyway, since it qualifies the total
directly above it — 40 points behind with four matches to play is winning. The
line is simply absent until the rosters land, and gone once the matchday is
over. A zero is dropped rather than printed — `3 offen`, not
`0 laufend · 3 offen` — and a manager with nobody playing and nobody to come
reads **`Alle durch`** (2026-12-20). The count is
[`countLineupProgress`](../../src/lib/lineupProgress.ts), the same function
the [Matchcenter](matchcenter.md)'s cards use.

**There is no back link.** It cost a row at the top of a page whose content
wants to be a pitch, to duplicate what the browser's back gesture and the nav
drawer already do.

### Full screen

The control in the pitch's top-right corner — the one the two name plates leave
free — gives it the whole window
([`FullscreenPane`](../../src/components/ui/FullscreenPane.tsx), shared with
[match detail](match-detail.md#full-screen)). Twenty-two portraits on a phone
are as small as this app ever draws a player, and the header, the benches and
the app's own bar are what they are small *for*. Full screen those step aside,
the pitch measures the viewport, and the sizing search hands every card the
extra room.

The bar that replaces the app header carries the **two managers and their two
totals** — the reason to be looking at all — and drops the placement, the leader
emphasis and `n laufend · n offen`, which are one tap back. The totals are
Kickbase's own for the matchday, the same figure the page shows, so the number
does not change when the pitch grows.

The ✗ is the only control, and Escape and the back gesture do the same thing. It
is a dialog rather than a route on purpose: full screen is a way of *looking* at
what is already on the page, so closing it lands you exactly where you were,
mid-tab and mid-scroll, without spending an entry in the history stack.

**On its side, the benches come along** — manager one's column, the grass,
manager two's, in the order the header pairs them, which on a landscape pitch is
also which half of the grass is whose. Full screen the pitch has the whole
window, so a column either side costs it little (on a desktop the portraits stay
at their 96px ceiling), and this is the one view with nothing underneath to
scroll to — so the half of a duel the grass cannot show comes with it. Each
column takes a fixed 9rem, 12rem where the window is `lg` or wider, and scrolls
inside itself rather than squeezing the pitch.

**Upright they stay behind:** they are rows of names, which the page underneath
already does well, and eight bands plus two columns in a portrait window is that
page again.

## The switch bar

[`DuelSwitchBar`](../../src/components/duels/DuelSwitchBar.tsx), above the
scoreline: **every pairing of the matchday as a pill** — one face, both totals,
the other face — in a row that scrolls sideways.

```
  ┌───────────────────────────────────────────────────┐
  │ (D) 834:824 (G) │ (M) 712:903 (K) │ (S) 666:701 (T)│ →
  └───────────────────────────────────────────────────┘
        ringed = the duel you are on
```

The [match page](match-detail.md#the-switch-bar)'s twin, and deliberately the
same control: same pill, same accent ring on the one you are on, same sideways
scroll. A league reads its duels the way it reads a matchday — one after
another — and that round trip through the [list](matchcenter.md) is what both bars
remove.

**Your own duel keeps the half-accent border** the list's card wears, so it can
be found in a strip of ten faces. The duel on screen takes the full ring and
`aria-current="page"`, and is scrolled into the middle of the row when it
changes.

**The tab and the `?day=` ride along**, the same rule the bottom tabs follow:
switching pairings keeps both the view you were reading and the matchday you
were reading it for.

**It costs no request, and the totals are live.** `useDuels(leagueId, day)` is
the query this page already ran to find its own pairing — every other duel came
with it, live poll included, so a chip cannot disagree with the scoreline below
it. Before the first whistle every total is `0`, so the bar shows `–:–` rather
than ten pairs of zeroes.

The avatars are plain rather than [starred](../../src/components/manager/ManagerAvatar.tsx):
at 18px a crown of gold stars is a smudge, and the titles are on every face one
tap away. A league of two has only this duel and gets no bar.

## The routes are the views

```
/leagues/:leagueId/duels/:duelId          → Aufstellung (the pitch)
/leagues/:leagueId/duels/:duelId/ranking  → Rangliste
/leagues/:leagueId/duels/:duelId/h2h      → Vergleich
/leagues/:leagueId/duels/:duelId/live     → Live, see below
```

Four routes, one component, the view derived from the segment — the same
convention as the [squad page](squad.md), for the same reason: each is linkable
and survives a refresh. Switching uses `replace`, so back leaves the page
rather than walking through every visit. The **pitch stays the default** and is
the one view with no segment of its own; the others are named by theirs
([`SEGMENT`](../../src/pages/DuelDetailPage.tsx) is the one table both the tab
links and the [switch bar](#the-switch-bar) read it out of, so a pairing
switched on *Vergleich* lands on *Vergleich*).

**The control is a [`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx)**,
the app's control for views of one page — the same bar the
[squad](squad.md#the-bottom-bar) and [match detail](match-detail.md) pages
carry. It replaced a one-button, two-glyph toggle in the header, which was the
right control while these were two *readings* of one screen and the wrong one
once they became two sub-pages: the bar names both destinations instead of
leaving one to a tooltip, and it sits where a thumb already is on a screen you
scroll.

The toggle did not disappear so much as move down a level — the
[Rangliste](#the-ranking-tab) now uses one for its own two arrangements. Which
is the division this page should have had all along: **the bar for where you
are, a toggle for how it is arranged.**

`?day=` is on **every tab link**, not just the current URL. A tab that dropped
it would land on the competition's current matchday while the reader was
looking at another one — the same duel id, a different week, and no visible
sign of the switch.

The bar is **fixed to the viewport**, so it is on screen wherever the page is
scrolled to — see [It is fixed, not sticky](squad.md#it-is-fixed-not-sticky) for
what that replaced. The content between the scoreline and the bar still sits in
a `min-h-0 flex-1` box, but for the pitch's sake now rather than the bar's.

`duelId` is **both manager ids sorted and joined with `-`** — the same string
the list page uses as a React key, so the URL needs no lookup table and a link
resolves for anyone in the league. `?day=` rides along exactly as on the list;
the pairing is read from the very same `useDuels` query the list ran, so
arriving here costs nothing for the duel itself.

**The URL stayed at `/duels` when the list moved.** The list of duels is the
[Matchcenter](matchcenter.md) now, at `/matchcenter`, and the old list URLs
redirect there — but these routes did not move with it: every link into a duel
(the Matchcenter's cards and ranking, a manager's header and season of duels,
the Vergleich's earlier meetings) and every shared duel link kept working
untouched. The drawer keeps *Matchcenter* lit here through
`alsoMatches: ['duels']`, and the *Duell nicht gefunden* state's way back goes
to the Matchcenter at the same `?day=`.

That id being derivable from two manager ids is what lets a second screen link
straight in: a row of a manager's [season of duels](manager-detail.md#duelle)
builds it from the page's manager and the opponent on that matchday, and lands
on the duel with `?day=` already set. It costs nothing there either — the tab
filled that matchday's cache entry to draw the row.

A duelId whose pairing does not exist on the selected matchday — a link kept
from another week, where the two managers are not drawn against each other —
renders an `EmptyState` with a way back, not an error.

## Player status

| Status | Means | Source |
| ------ | ----- | ------ |
| `bench` | The manager did not field them | the snapshot's `nlp` list |
| `open` | Fielded, their club has not kicked off | fixture kick-off in the future |
| `playing` | Fielded, match in progress | kick-off passed, not reported finished |
| `finished` | Fielded, match over | fixture `st === 2` |
| `substituted` | Taken off | **nothing produces this yet** — see below |

**These are hardly ever words on screen any more.** A row shows the match's
own [scoreline](#a-row-is-two-marks-and-two-numbers) instead, which says the
same thing and more — "Läuft" cannot tell you it is 2:1 — and the bench is the
[armchair](../../src/components/player/BenchMark.tsx). On the **pitch** the
state is a tint: a running player's points are accent-coloured and everything
else is white, because there is no room for anything else under a portrait.

The union keeps its German labels for tooltips and screen-reader text, where a
mark needs spelling out.

### Unverified: `Ausgewechselt`

Nothing in any observed payload distinguishes a player taken off from one still
on the pitch. The manager squad carries only availability (`st`: 0 fit, 2 out,
with `stxt` naming the injury), and the per-player live fields are absent
outside a running matchday — every probe here was run between matchday 1
finishing and matchday 2 kicking off.

The status is therefore **in the union, labelled and styled, but never
returned**. Wiring it up is a change to
[`duelPlayerStatus()`](../../src/api/models.ts) alone once the field is
identified during a live matchday. Candidates to check then: `st`/`mst` on
`teamcenter/myeleven` (which carries per-player match state but only for the
signed-in user), and `st` on `/v4/competitions/{id}/players`, where a value of
`5` appears on players who completed a match.

**There is now a fourth candidate, and it is a real one.** The match's own event
feed states substitutions outright, and the
[match lineup](match-detail.md#who-came-off) already reads them: the incoming
player by id, the outgoing one by name against the starting eleven. That feed is
per *match*, not per player, so a duel would need it for every fixture a
manager's eleven touches — which the page already fetches through
`useLiveMatches` for the scoreline. So the wiring is: pass the player's own
`live` match into `duelPlayerStatus()` and read his substitution out of it.

## The one figure a player gets

Every player has exactly one slot for a number — the plate under a portrait,
or the right-hand column of a row — and four things can go in it.
`playerFigure()` in [`models.ts`](../../src/api/models.ts) decides which, in
this order:

> On a pitch the **opponent's crest** is the lower-right half of the portrait
> itself, and the chip in the top-right corner can hand the plate's second
> line to the kick-off or the market value instead — see
> [Was unter dem Namen steht](squad.md#was-unter-dem-namen-steht). The table
> below is what *Punkte* resolves to; it also governs the bench rows, which
> keep their figure in either reading, and any player who already has points,
> whose plate shows them whichever way the chip is set.

| Shown | When | Why this order |
| ----- | ---- | -------------- |
| **Points** | they are known | The most informative thing available, benched players included — a bench that outscored the eleven is why benches are on screen at all |
| **The armchair** ([`BenchMark`](../../src/components/player/BenchMark.tsx)) | benched, no points | A kick-off time would mislead: his match starting changes nothing, because his points will never count |
| **[Expected points](squad.md#erwartete-punkte)** | fielded, match still to come, and a figure exists for him | *What for* beats *when*: 22 identical `Sa` plates say almost nothing, and 22 expected figures say what the two elevens are worth. The **target glyph** rides in front of the number, orange for the model's prediction and accent green for the reader's own guess — without it a coloured number on a pitch is what points already scored look like |
| **Kick-off** (`20:30` today, `So` before that) | fielded, match still to come, no expected figure | Answers the question the dash left hanging. On a Friday evening most of a lineup has not kicked off |
| **`–`** | nothing to say | No fixture that matchday, or a match under way whose points have not arrived |

The glyph sits **in the plate, not in the portrait's corner**: that corner
belongs to [the club's team sheet](#the-clubs-team-sheet), which appears in
exactly this window — the hour before a kick-off — and a second badge there
would have to displace the one mark that can say a fielded striker is not in
the eighteen. It is sized from the plate's own font
([`pitchMetrics`](../../src/components/squad/pitchMetrics.ts)), so it tracks a
10px phone plate and a 16px desktop one instead of being a speck at one end and
a dinner plate at the other.

The expected figure is the one entry in the table that is **not** about this
matchday's events, so it is the one with a second condition on it:
[`isBeforeKickoff()`](../../src/api/models.ts) — no points yet *and* the
fixture still ahead. It never sits next to a real score, and it is never shown
for a matchday whose matches are over. On a **row**, where there is width for
both, it does not take the kick-off's place at all: the chip goes in front of
the figure column and the column stays a column. The bench gets one too, in
the row's chip form beside the armchair — an expected 240 next to *did not
count* is precisely the question a bench is on screen to raise.

**Points are never `0` for a player who has not scored.** That distinction is
why `DuelPlayer.points` is optional: printing `0` would claim they played and
failed to score. A player who genuinely did not feature carries `hp: false` in
the API and also stays `undefined` — and `0` really does render as `0`, for
someone who played and scored nothing.

The kick-off is **the time on the day it is played, and the weekday before
that** — `17:30` today, `So` for a match still two nights away
([`kickoffShort()`](../../src/lib/format.ts)), in the reader's own timezone and
never the date. The slot is about five characters wide on a phone plate, so it
holds one of the two, and which one is wanted depends entirely on the distance:
today, the time is the whole question; on any other day it is the wrong answer
to a question nobody asked. Eleven portraits reading `17:30` on a Friday
evening say the lineup all kicks off at once, which is exactly the impression a
matchday spread over three days must not give. The full kick-off rides along as
the tooltip and the screen-reader text.

"Today" is read against the app's own clock (`nowMs()`), so the
dev [time machine](../../src/dev/timeMachine/index.ts) sees the same one
everything else does.

**The bench is a mark, not a word.** The armchair — the same glyph the squad
page's bench section is headed with — replaces *Bank* wherever a player is
labelled as benched: in the figure column, and as the status on a row. It had
to compete for width with a name, a fixture and a score, and a mark says it in
a tenth of the space; the word rides along as screen-reader text and as the
tooltip. **And the status mark is dropped when the figure is already that
mark** — a benched player with no points would otherwise carry two armchairs
across one row. One who *did* score keeps both, because there the figure is a
number and the mark is what says it did not count.

A real score is drawn at full contrast and a placeholder stays quiet, so the
eye finds the numbers first.

## The expected points in the header of the breakdown

Tapping a portrait opens the
[action breakdown](player-detail.md#the-match-breakdown), and its header shows
**both** expected figures for that player and that matchday beside the real
total: the reader's own guess in accent green, the model's prediction in
orange, each as the chip the squad rows draw. They sit on the match line, under
his name — they are about the matchday rather than about the fixture, which is
why they stay outside the link that line can carry.

Both, unusually. Everywhere else in the app a guess overrules a prediction and
the reader is shown one number — that is the whole arrangement. Here the
question is *how did the two of us do*: before kick-off they are what the plate
that opened the sheet was showing, and after the final whistle the figure that
actually happened is sitting right next to them.

Nothing is shown for an **archived season**: guesses are filed under a matchday
number and nothing else, so "matchday 3" is the running season's, and printing
it over a 2019 match would be a fabrication. `seasonId` is set only for
archived seasons, which makes it the gate.

## The club's team sheet

For roughly the last hour before a kick-off there is one fact nobody's points
and no scoreline can carry: **whether the club has actually named the player.**
[`TeamSheetMark`](../../src/components/player/TeamSheetMark.tsx) draws it, on
this page, on the [squad page's live view](squad.md#live-tab) and on a
[manager's lineup](manager-detail.md) — the three screens built on a roster, all
fed by the same hook, so the mark cannot appear on one and not another.

| Mark | Means | Where it is drawn |
| ---- | ----- | ----------------- |
| ✓ green | In the starting eleven | Corner of the portrait on both pitches; inline on a row |
| 🪑 grey | On the club's bench | as above |
| ✗ red | Not in the matchday squad at all | as above |
| *nothing* | The club has not named a team yet, or the match has kicked off | — |

**It appears for the starters too**, and that is deliberate: eleven quiet
checks are what make one cross mean something. A mark that only ever showed bad
news would leave its absence ambiguous — nothing to report, or nothing known
yet? — and an hour before kick-off those are very different answers.

**It is a filled disc; the manager's bench mark is a bare glyph.** Both can
appear on one row and both can be an armchair, but they are said by different
people: [`BenchMark`](../../src/components/player/BenchMark.tsx) is *your*
manager leaving a player out of *your* eleven, this is *his club* leaving him
out of *theirs*. Weight says who is speaking; the tooltip says the rest
("Vereinsaufstellung: Ersatzbank").

### Where it comes from

[`useTeamSheets`](../../src/api/hooks/useTeamSheets.ts) →
`GET /v4/matches/{matchId}/details`, the **same payload and the same cache
entry** [`useLiveMatches`](../../src/api/hooks/useLiveMatches.ts) fills. The two
are complementary halves of one request:

- `useLiveMatches` takes every match that **has** kicked off, and reads the
  score, the minute and the events — throwing the lineups away.
- `useTeamSheets` takes every match still **to** kick off, and reads only the
  lineups.

The windows are disjoint by construction, so no match is ever asked for twice.

Only matches within **two hours** of kick-off are fetched, at a five-minute
tick — the sheets appear about an hour out, and polling all nine matches of a
matchday from Friday morning would be two days of requests to learn nothing.
Because a window decided from the clock has to be told when the clock moves —
the dead end [`useMatchDetails`](../../src/api/hooks/useMatchDetails.ts)
documents at length, and there is no other poll running on these pages before
the matchday's first kick-off — a request-free heartbeat re-reads the clock
every five minutes while a match is still waiting outside the window.

### The gate was `il`, and `il` is not a thing

These marks drew **nothing at all** from the day they were written until
2026-09-11. The gate was `il`, on the reading that the flag means "these
lineups are official rather than predicted", and the failure mode was picked so
that a wrong reading would cost silence rather than a lie. It cost silence, for
weeks — and silence is indistinguishable from a quiet Tuesday, which is the trap
in choosing that failure mode and then not watching it.

Twenty minutes before Union–Schalke kicked off, with both sheets published and
eleven names a side in the payload, **`il` was `false`** — the same `false` it
reads nineteen hours before a match, on a match finished a week earlier, and on
all 306 fixtures of the season. It is not the lineup flag; nothing observed here
has ever set it. The full probe is in
[the API notes](../api/matches.md#il-means-nothing-here-the-sheet-itself-is-the-signal).

**The gate is now the sheet itself**: both clubs' starting elevens populated.
Outside the publication window the arrays come back *empty*, so they already say
the one thing that needed saying. The same probe retired the worry that made
`il` look necessary — Kickbase serves **no predicted lineup** on this endpoint,
only empty arrays and then the real thing, so a populated array cannot be a
guess drawn as a fact. (Its projection is a *picture*, `t1pli`/`t2pli`, which no
list can be read out of.) `hasOfficialSheets()` is still the one place the
decision is made, and it requires **both** sides: a half-filled payload would
turn the silent club's eleven into eleven men dropped from the squad.

**The timing is measured now rather than assumed.** `ts1`/`ts2` are each club's
publication timestamp, and they landed 57 and 56 minutes before kick-off (65 and
63 on the finished match) — comfortably inside the two-hour fetch window.

## The squad it shows is the matchday's

Both rosters come from the **matchday snapshot**,
`GET /v4/leagues/{leagueId}/users/{userId}/teamcenter?dayNumber={n}`, read
through [`useMatchdaySquad`](../../src/api/hooks/useMatchdaySquad.ts). `lp` is
the eleven that was fielded that matchday and `nlp` the rest, for **any**
manager in the league — so a matchday from four weeks ago lists the players who
played it, not today's squad.

### The one thing the snapshot cannot do, and the fallback for it

**`lp` is empty until the matchday starts.** Probed six hours before kick-off:
the snapshot returned `lp: []` with all fifteen players in `nlp`, while
`/squad` plainly had eleven fielded with `lo` `0…10`. So it fills at or after
the first kick-off, and before then there is nothing in it to draw.

`canUseMatchdaySquad()` in [`models.ts`](../../src/api/models.ts) decides,
per manager:

| Snapshot | Matchday | Source |
| -------- | -------- | ------ |
| no lineup in it | any | today's squad and its `lo` |
| has a lineup | settled (`st === 2` on every fixture) | **the snapshot**, whatever the count — a manager who fielded nine really did field nine |
| has a lineup | still running | **the snapshot**, once it holds at least as many players as are fielded today |
| empty both lists | any | today's squad — this is a matchday before the league existed |

The third row is the guard that matters. If `lp` turns out to fill *per match*
rather than all at once, a half-filled lineup would otherwise be drawn as the
whole team, with the rest wrongly on the bench and an empty-slot penalty to
match. Comparing against today's fielded count catches exactly that, because
Kickbase locks the lineup at kick-off — so during a matchday `lo` is both
complete and current, and the right yardstick.

**An earlier version gated on the matchday being *finished*.** That was safe
and too crude by half: a live matchday fell back to today's squad, and so did
every matchday under `dev:live`, since the simulation marks the replayed one
unfinished on purpose. The data was sitting there and the app refused it.
Testing completeness rather than the clock fixed both.

`isSettled` deliberately reads the API's own `st === 2` rather than comparing
kick-offs to the clock, so a [simulated clock](../infrastructure.md#development-profiles)
cannot make a matchday look settled when it is not.

### What this replaced, and why it is worth remembering

Until 2026-09-04 this page had a visible compromise, and the reasoning behind
it was sound but built on a wrong premise. `managers/{uid}/squad` serves a
squad only as it stands now (`?dayNumber=` is accepted and ignored), and the
notes concluded that nothing else existed — so a past matchday listed *today's*
eleven with that matchday's points beside each player, under a banner
explaining the mismatch.

It was not a small error. Measured on a real league, matchday 1: one manager's
current eleven scored **1434** on a matchday they actually took **824** from,
having rebuilt the team since.

The premise was wrong because the earlier probing missed one spelling. It
covered `managers/{uid}/squad?dayNumber=` and `teamcenter/myeleven` (own user
only) plus eighteen 404s — but not `users/{userId}/teamcenter`, which differs
on *both* segments. `users/{uid}/squad` really is a 404, which made the whole
`users/…` branch look dead. The lesson generalises: in this API a route's
spelling is not predictable from its neighbours, so a 404 on one shape says
nothing about a sibling.

`HistoricalNotice` and the `isHistorical` check are gone from the page — a
settled matchday now shows the truth rather than an apology. What remains
true:

1. **The manager totals still come from the standings.**
   `DuelRoster.totalPoints` is Kickbase's own `mdp`. Now that the rows are the
   real ones the two *should* agree, up to the 100-point-per-empty-slot
   penalty — which makes summing the rows a genuine cross-check, and a
   worthwhile [extension](#possible-extensions).
2. **Empty is not zero.** The endpoint answers 200 with both lists empty for a
   matchday it has nothing for — one before the league existed, or out of
   range. `MatchdaySquad.isEmpty` carries that, and the page renders an
   `EmptyState` saying so rather than two blank teams.

### Positions, and the sold players that went missing

The snapshot does not reliably carry `pos` — it is present on
`teamcenter/myeleven`'s entries and absent from the day-scoped variant's — so
it is back-filled from two sources, in order:

1. **Today's squad** (`useManagerSquad`), which is read anyway as the
   live-matchday roster source, so this costs no request.
2. **The player's own detail**, which
   [`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) already
   fetches for the points and which carries `pos`. It hands back a
   `positionByPlayerId` map as a by-product.

The second source exists because of a bug worth remembering. A player
**transferred away since** the matchday is in the snapshot but in nobody's
current squad, so his position was `undefined` — and the pitch places players
by filtering each band on `position`, so he matched no band and was **silently
dropped**. The ranking view listed him correctly all along, which is what made
it look like a data problem rather than a rendering one: same rosters, same
points, one view showing him and the other not.

So the fan-out now takes a `needsPosition` flag per player and fetches him even
when his match cannot have produced points yet — the answer does not depend on
any match having started. On a settled matchday every player is fetched for the
points anyway, so this adds requests only for a sold player on a matchday still
to be played.

`DuelPlayer.position` stays optional even so: if neither source answers, a row
renders `–` for the label and the pitch leaves the player out rather than
guessing. `toPosition()`'s midfield default would have put a stranger in the
middle of the park and looked deliberate.

## Where the points come from

There are **two** per-player scores in this API and they answer at different
times. Getting that wrong is what had every live page in the app showing `–`
through a whole matchday.

| | `ph` on `/players/{pid}` | `p` on `/playercenter/{pid}` and on the squad snapshot |
| --- | --- | --- |
| While the match runs | **nothing** — `{hp: false}`, no `p` at all | the running tally |
| Once it is over | the settled score | frozen, and **never reconciled** |

Measured live on 2026-09-05 during matchday 2: a player on the pitch had his
score climb 23 → 105 → 110 on the player centre while `ph[0]` stayed
`{hp: false}` throughout. A player whose fixture had already finished read `-8`
on the running tally against `-14` from `ph`, `tp` and `/performance` alike.

**The running tally wins while the matchday is unsettled**, and `ph` takes over
once every fixture is finished. Three sources agreeing on `-14` sounds decisive,
but Kickbase is still counting the `-8`: the manager totals it publishes sum the
running tallies exactly — 430 against a published `mdp` of 430, checked
mid-matchday against this very page's header. Showing the settled score early
would make the rows stop adding up to the total above them and disagree with the
official app about a number both are showing. The two converge anyway once a
matchday is played out.

The switch is by **matchday, not by match**: a fixture that finishes on Friday
still contributes its running tally to a total that moves until Sunday night.

### What it costs

**Nothing extra, on this page.** The running tally arrives per *squad* on the
[matchday snapshot](#the-squad-it-shows-is-the-matchdays) this page already
fetches for both managers, so a live duel spends **two requests a tick** on
points rather than thirty — the snapshots are simply polled at the live rate,
and the rows are then guaranteed to agree with the header, since both come from
the one payload. `livePoints` on a points subject is how a caller says so;
[`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) skips the
per-player request for anyone it covers.

The per-player fan-out is what is left over, and its rules still hold:

1. **A player whose club has not kicked off is not fetched.** There is nothing
   to read, so an upcoming matchday issues **zero** player requests.
2. **A settled player is fetched once**, `staleTime: Infinity` for the session.
3. **Only players on the pitch are polled**, per player rather than per page, so
   a matchday with one late kick-off costs one request a tick rather than
   twenty-two.

[Match detail](match-detail.md) has no per-squad shortcut — most of a fixture's
twenty-two belong to nobody — so it pays the per-player rate against
`/playercenter/{playerId}`, which answers for any player, owned or not.

### Indexing `ph`

**`ph` is newest first**, and `ph[0]` is the matchday the response is current
for — `day` on the payload itself. The index therefore counts *back* from there
(`matchdayEntry`), and a matchday older than the array reads `undefined`. The
array is dense: one entry per matchday up to `day`, with `{ hp: false }` and no
`p` for a matchday the player missed *and* for one his club has not kicked off
in yet.

It was read as `ph[day - 1]` until 2026-09-05, on the opposite and wrongly
documented ordering. That is right for exactly one matchday — index `0` either
way — and from the second onward it served **the previous matchday's points**,
on this page and on [match detail](match-detail.md) alike, while the scoreline
above it stayed correct because that comes from the standings. Two payloads
settle the ordering, both measured against `/performance`, which carries an
explicit `day` per entry:

| Player | `ph` | `/performance` |
| ------ | ---- | -------------- |
| Heskey — played MD2, missed MD1 | `[{hp:true,p:-14},{hp:false}]` | MD1 –, MD2 **-14** |
| Vermeeren — MD2 not kicked off | `[{hp:false},{hp:true,p:25}]` | MD1 **25** |

Vermeeren is the decisive one: his club had not played matchday 2 and he still
has an entry for it, at the front.

The cache key is `qk.playerDetail(leagueId, playerId)` with **no matchday** in
it: one response carries every matchday's points, so all matchdays share the
entry and stepping through a season re-reads nothing.

The hook is shared with the squad page's [live view](squad.md#live-tab), which
is the same job for one manager instead of two. Everything above holds there
too — the rules are the hook's, not this page's.

## Data

| Query | Endpoint | Shared with |
| ----- | -------- | ----------- |
| `useDuels` | `/leagues/{id}/ranking?dayNumber=` | [Matchcenter](matchcenter.md) — already warm |
| `useMatchdaySquad` ×2 | `/leagues/{id}/users/{uid}/teamcenter?dayNumber=` | [Squad — live tab](squad.md#live-tab), [Manager](manager-detail.md) |
| `useManagerSquad` ×2 | `/leagues/{id}/managers/{uid}/squad` | positions only — see [above](#positions-still-come-from-todays-squad); the [manager page](manager-detail.md#kader) renders the same entry |
| `useMatchdayFixtures` | `/competitions/{id}/matchdays` | squad page, duel picker |
| `useMatchdayPoints` ×N | `/leagues/{id}/players/{pid}` | [Squad — live tab](squad.md#live-tab) |
| `useLiveMatches` ×N | `/matches/{mid}/details` | every started match — [Matchday](matchday.md) |
| `useTeamSheets` ×N | `/matches/{mid}/details` | every match about to start — [above](#the-clubs-team-sheet) |
| `useRosterMarketValue` ×N | `/leagues/{id}/players/{pid}/marketvalue/365` | [Player — Marktwert](player-detail.md); see [below](#what-the-dated-values-cost) |
| `useSeasonSchedule` | `/competitions/{id}/matchdays` | same cache entry as `useMatchdayFixtures` — the kick-off the values are dated to |
| `useMatchdayMatches` | `/competitions/{id}/matchdays` | **Vergleich only** — the same cache entry again, for the clubs' names and crests |
| `useDuelHistory` ×N | `/leagues/{id}/ranking?dayNumber=` | **Vergleich only** — one per past matchday, each the entry [Matchcenter](matchcenter.md) and a [manager's season](manager-detail.md#duelle) fill; see [What the cheap cards cost](#what-the-cheap-cards-cost) |

`useManagerSquad` is how the app reads another manager's lineup today. It is
**not** the only way, though this file said so until 2026-09-04:
`users/{uid}/teamcenter?dayNumber=` ([above](#the-squad-it-shows-is-the-matchdays)) serves any
manager's team for any matchday. `teamcenter/myeleven` really is own-user-only —
`userId`, `uid`, `u` and `dayNumber` are all silently ignored there, and 18
other path spellings answer 404, which is what the old claim was based on.

`useManagerSquad` does carry a `mu` block naming both duel managers, which is
how the current pairing could be read without the standings — the app uses the
standings anyway, because those work for every matchday.

**All of it now goes through one hook per manager.**
[`useManagerRoster`](../../src/api/hooks/useManagerRoster.ts) holds everything
above for *one* side — the source split, the poll, the points — and
`useDuelRosters` is two of those with the results paired. The split happened
when the [manager page](manager-detail.md) needed exactly one side: every rule
here is a fact about a manager's matchday rather than about a duel, and the
second copy of it would have been the copy that drifted. The points are now
fanned out per side rather than over both squads at once, which is **the same
set of requests** — a player cannot be in two managers' squads, and the queries
are keyed by player id either way.

`useMatchdayFixtures` reads the same cache entry as `useCurrentMatchday` and
`useSeasonSchedule` through a third `select`. Its selector closes over `day`,
so it is memoised with `useCallback` rather than being a module constant — the
other two selectors are constants precisely because they close over nothing.

### What the dated values cost

One request per player per side — around **forty on this page**, the same
unavoidable fan-out the points make, and for the same reason: there is no bulk
source for a *historical* market value, and the league-scoped
`/marketvalue/365` is the only endpoint carrying one at all. The squad payload's
`mv` is today's figure and answers a different question.

They are keyed by `qk.playerMarketValue`, the entry the
[player page's chart](player-detail.md) fills, and held for half an hour against
data that moves once a day. So switching tabs, stepping through the matchday's
other duels on the [switch bar](#the-switch-bar) and coming back from a player
page all cost nothing, and a reader who has been through a few player pages
pays for the overlap once. Nothing is fetched until the schedule has said when
the matchday began — `at: undefined` switches every query off.

### Deliberately not memoised

The rosters and the points map are rebuilt on every render. `useQueries`
returns a fresh array each time, so neither can be memoised on its own input
without inventing a surrogate key — and a signature-string memo is harder to
trust than the thirty object allocations it saves. Nothing here is on a hot
path: the page re-renders on a once-a-minute poll and on a tab switch.

## A row is two marks and two numbers

Every player row — in the [Rangliste](#the-ranking-tab), in the bench columns,
and in the squad page's live list, since they are all
[`DuelPlayerRow`](../../src/components/duels/DuelPlayerRow.tsx) — reads:

```
(portrait)  Anton
            🏠 (crest)  2:1                    158
```

The second line **used to be `ABW @ ELF`**: a position abbreviation, a `vs`/`@`
and the opponent's three-letter symbol, plus a status word. It now carries

- the opponent's **crest**, wearing a house or an aeroplane in its corner
  ([`FixtureBadge`](../../src/components/squad/FixtureBadge.tsx), the app's
  wordless fixture — a crest is recognised faster than three letters), and
- the match's own **scoreline**
  ([`MatchStateBadge`](../../src/components/player/MatchStateBadge.tsx)):
  a faint `–:–` before kick-off, a **pulsing dot** with the running score and
  the **minute** while it is on, the final score once it is over, and
- his **club's team sheet**, in the hour it exists and the match has not
  started ([`TeamSheetMark`](../../src/components/player/TeamSheetMark.tsx)) —
  see [The club's team sheet](#the-clubs-team-sheet), and
- what the player **did** — goals, own goals, assists, cards — as the same
  glyphs the [player page](player-detail.md) draws, from the match's own event
  feed.

Three pieces of text became two marks and a number, and the row gained the one
thing it never had: how that match is actually going. The score is read from
the player's own side of the fixture, so `2:1` always means his club is
winning.

**The position went with them.** It is the least useful thing about a player in
a list ranked by points, and it is one tap away on his own page. The scoreline
and the crest are wordless, so both carry the state and the kick-off as their
tooltip and as screen-reader text.

### Where the live numbers come from

[`useLiveMatches`](../../src/api/hooks/useLiveMatches.ts) →
`GET /v4/matches/{matchId}/details`, **one request per match** (nine for a
matchday) rather than per player, polled at the shared live rate only while a
match is running and fetched once and held for a finished one.

The score used to come from the fixture list, which is the whole season and
cached for an hour — an hour-old number beside a pulsing "live" dot. The
fixture is still the fallback, which is right the moment a match is over and
nothing can change, and it is still the source of every match's *state*: that
payload now goes stale at once and polls while the current matchday is under
way, since `st` is what says a matchday is finished.

The score is read from the player's **own side** (`liveScoreFor`), so `2:1`
always means his club is winning, and the minute reads `90+'` past ninety
rather than the API's raw `95`.

The events are the same `ke` codes as the player page's `k`, verified on a
finished 5:1 whose feed decoded to four goals plus an own goal one way and one
goal the other — which is that scoreline exactly. Substitutions are in the feed
and deliberately not drawn: `toEventTallies()` drops them, because they say
where a player was rather than what he did.

## The ranking tab

Every player of the duel, best first, benches included — in either of **two
readings**, switched by a [`PairToggle`](../../src/components/ui/PairToggle.tsx)
above the list. The same two the [match ranking](match-detail.md#two-readings-one-toggle)
offers, for the same reasons, and now the same control.

| Reading | What it is for |
| ------- | -------------- |
| ***Gemeinsam*** (default) | The two squads **interleaved**. Whose players occupy the top of a combined table says more about how a duel is going than two separate lists can — it is the one arrangement that makes the comparison itself visible. Each row carries the owning manager's avatar next to the score, the only thing telling otherwise identical rows apart |
| ***Nach Manager*** | Split, first manager above second, **each numbered from 1**. The reading for "who carried my team today" — a question the combined list buries as soon as the other side has run away with the matchday |

**The row is the app's ranked-list row.** The placement sits on the left in the
type every other ranking in the app gives it — `1.`, bold and quiet, rather
than the bare 11px `1` it was, which set the one thing the list is ordered by
in the smallest text on the row. Beside it the **portrait is flush**: full
height of the row, bleeding to its edge and masked so it dissolves into it, the
same picture the [market](market.md), the [Kader](squad.md), the
[match ranking](match-detail.md#ranking--who-actually-scored) and a club's
roster draw. A ranked list of twenty-six players is read to recognise them, and
a 34px circle with padding round it was the smallest face in the app.

Full height means **the row's**, not the row's content box. The portrait was
the right picture in the wrong box for a while: the row carried its padding on
the flex container the portrait sat in, so `self-stretch` stretched it to a
height eight pixels short top and bottom and the one list that was supposed to
match every other list was the one with a letterboxed face in it. The padding
now belongs to the text column beside it, which is the arrangement the match
ranking already had — portrait, then a padded lane — and the gap in front of
the text is `pl-1.5` rather than the full `gap-2.5`, because the picture's
inner edge is already fading out and a full gap on top of a fade reads as a
hole.

**The restarting numbers are the point of the split.** A player carrying `14`
because thirteen of the *opponent's* outscored him answers a different question
from the one this reading is opened for. It is the same reasoning the match
ranking's per-club split rests on.

**No manager avatar on the rows in the split reading.** In the combined list it
is the only thing distinguishing two rows; under a heading that already names
the manager it is one fact repeated down a whole column.

**The heading itself is the link to that manager**, the whole row of it: it is
the one thing in this reading that names them, and the rows beneath it are the
players' and lead to the players.

Each section's total is `totalPoints` — **Kickbase's own figure from the
standings, not the sum of the rows beneath it.** That is deliberate: it is the
number the page header shows and the number the duel is decided on, so the two
cannot drift apart while the rows fill in, and a sum of a list that includes the
bench would be neither.

The choice is remembered in `localStorage` and deliberately **not** in the URL —
a preference, not a place, so a shared link opens in the reader's own reading
rather than the sender's. It keeps its own key rather than sharing the match
ranking's: the two views are alike, but a habit on one need not follow to the
other.

**Bench players are included** in both, tagged `Bank`. They scored what they
scored, it just did not count, and omitting them would make this tab disagree
with the lineup tab about who exists. Players with no points yet sort **last**
rather than as zero — not knowing is not the same as nothing.

### Expected points beside the real ones

A player whose match is still to come carries the pre-match
[expected-points chip](squad.md#erwartete-punkte), as on the lineup tab. Once
his match has kicked off — he has a figure, or his fixture's clock has passed
kick-off — the list still ranks him by **real points** and keeps them as the
row's figure, and his expectation stays beside them as a **secondary figure**:
11 px, the target glyph, orange for pointcast's prediction and accent green
for your own guess, resolved by the same
[`expectedPointsView`](../../src/lib/expectedPoints.ts). A player whose
points have not landed yet keeps his expectation; one with neither a guess nor
a prediction has none. Both readings carry it. The live view of your own squad
does not — the row takes it only when the ranking asks
(`expectedAfterKickoff`).

In *Nach Manager* each heading gets the same beside `totalPoints`: the
eleven's **expected total**, small and coloured by `projectedTextClass` (green
as soon as any part is your guess). It is summed by
[`rosterExpectedPoints`](../../src/components/duels/duelExpectedPoints.ts)
over the **starting eleven and nothing else** — the players Kickbase's total
counts — and appears once one of the eleven has kicked off.

Every figure's accessible description names both numbers — *Erwartet: 80
(Prognose) · erzielt: 45*. Display only: a guess for a started matchday is not
edited here. A matchday whose pointcast file is missing shows no secondary
figures; one whose forecast was
[backfilled](../pointcast.md#frozen-forecasts-and-the-archive) gets one line
under the list saying the forecast was calculated afterwards.

## Vergleich

[`DuelCompareTab`](../../src/components/duels/DuelCompareTab.tsx) —
**the duel read sideways**: a dozen small answers to *who is actually winning
this, and why*. The pitch shows the shape of the two teams and the Rangliste
ranks the twenty-two players; neither says that one manager's defence has
scored twice the other's, that a bench was worth 300 points, or that these two
have met twice already this season and split it.

```
  ┌──────────────────────────────────────────┐
  │ KRÄFTEVERGLEICH                          │
  │   834        PUNKTE        824           │
  │ ▰▰▰▰▰▰▰▰▰│▰▰▰▰▰▰▰▰▰                      │
  │  98,2 M €     ELF      101,4 M €         │
  │ ▰▰▰▰▰▰▰▰│▰▰▰▰▰▰▰▰▰                       │
  │  … Bank, Erwartet                        │
  ├──────────────────────────────────────────┤
  │ NOCH OFFEN                               │
  │   240      AUSSTEHEND       80           │
  │ (A) Danger du        GOATstaller (A)     │
  │ 7 beendet · 2 laufend · 2 offen   …      │
  │ ▰▰▰▰▰▰▰▰▰▰▰▰▰▰░░░░░░                     │
  │ Siegchance 71 % : 29 % · Projektion 1.074│
  ├──────────────────────────────────────────┤
  │ MANNSCHAFTSTEILE                         │
  │    64        TOR          9              │
  │   321      ABWEHR       288              │
  │   … Mittelfeld, Angriff                  │
  ├──────────────────────────────────────────┤
  │ TOP UND FLOP │ VEREINS-DUELL │ FORM │ …  │
  └──────────────────────────────────────────┘
```

**One rule, every card: manager A left, manager B right** — the order the
[header's scoreline](#header) establishes. The headline figures are
[`MirrorRow`](../../src/components/duels/DuelCompareCard.tsx)s: two bars growing
out of a shared centre line, scaled against the larger of the two, so the
leader's is always full width and what is read is the *gap*. Two bars side by
side at opposite ends of a card would make the reader compare two lengths; a
common baseline in the middle does it for them. A figure that is not known
draws a dash and **no bar at all**, and so does a negative one — a bar growing
leftwards out of the centre of a mirrored pair is indistinguishable from the
opponent's, and an axis is more than a row of a card can earn.

**It never invents a figure.** A card with nothing to say returns `null` rather
than drawing dashes: twelve dashes under twelve headings read as a page that
failed to load, and one dash among real figures reads as a manager who scored
nothing.

### Which points figure, and why there are two

Two numbers are in play on this page and they are **not** interchangeable:

| Figure | What it is | Where it is used |
| ------ | ---------- | ---------------- |
| `totalPoints` | Kickbase's own matchday total from the standings — what the [scoreline](#header) shows, the number the duel is decided on, the [empty-slot penalty](../../src/lib/lineup.ts) included | *Kräftevergleich*, the win probability |
| The eleven's row sum | The fielded players' own points added up (`lineupPoints`) | every **ratio** — points per million, over/under, dependence, the bench |

A ratio has to divide by the value of the same eleven it counts, and dividing a
*penalised* total by them would quietly charge the manager for a slot he left
empty. So the tape shows the first, every ratio uses the second, and the two
are never mixed inside one figure.

Everything that is still ahead is measured with
[`projectedPointsTotal`](../../src/lib/expectedPoints.ts) — the real score
where one exists, the reader's own guess or the model's prediction where it
does not. That is the one measure that works at all three ends of a weekend
without a card changing its mind, and it is the same figure the pitch's corner
plates already carry.

### The insights, and what each one is

| Card | Formula | Shown |
| ---- | ------- | ----- |
| **Kräftevergleich** | Four mirrored bars: `totalPoints`, the eleven's kick-off value, the bench's (`squad − lineup`), and `SUM(expected)` over the eleven | always; a figure not yet known is a dash |
| **Noch offen** | Per side `finished / playing / open` over the fielded eleven, plus `SUM(max(0, expected − scored))` over the matches not over — see [the win probability](#the-win-probability) | until the matchday is settled |
| **Mannschaftsteile** | Tor / Abwehr / Mittelfeld / Angriff, each side's line through `projectedPointsTotal`, with who takes it | always; a line nobody fielded is `0` and still drawn |
| **Top und Flop** | Best and worst **scorer of the fielded eleven**; players with no score are skipped, and the flop is dropped where it would be the same man | once points exist |
| **Punkte pro Million** | `lineupPoints ÷ (lineup value ÷ 1 000 000)` | once points exist **and both** sides can be valued |
| **Soll und Haben** | `lineupPoints − SUM(expected)` over the same eleven | once points exist, unless nothing was expected of either |
| **Abhängigkeit** | `best scorer ÷ lineupPoints`, absent where that total is nought or less | once points exist |
| **Auf der Bank gelassen** | The best **legal** eleven out of the whole squad against the one that played — see [below](#the-best-legal-eleven) | once points exist |
| **Vereins-Duell** | Fielded players grouped by `fixture.matchId`, keeping the matches **both** managers are in; plus each side's clubs with more than one player | always, when there is either to show |
| **Bisherige Duelle** | Earlier meetings this season, the record, the points aggregate and the widest win — see [the cheap cards](#what-the-cheap-cards-cost) | always; a first meeting is a sentence |
| **Form** | Each manager's last five **duel results**, newest first, and their average over every finished matchday | once a matchday is over |

**Every player is a link to his page and every manager to theirs**, matchday
and all, exactly as on the other two views. The player chip is a reduced
[`DuelPlayerRow`](../../src/components/duels/DuelPlayerRow.tsx) — the same
portrait and the same destination, without the fixture, the scoreline and the
team sheet, which are more furniture than one name in a half-width card can
hold.

### The best legal eleven

*Auf der Bank gelassen* is not "the eleven highest scorers". A Kickbase lineup
has to be one of the ten [formations](../../src/lib/lineup.ts) — one keeper,
and a defence, midfield and attack of legal sizes — so four strikers on the
bench cannot all come on. Every formation is tried and the best-scoring
selection wins, which is **exact** rather than approximate: the four lines are
independent, so the top scorers of each line are optimal within a formation,
and there are only ten formations to try.

A player with no `position` is in nobody's line and is simply left out, the
same thing the [pitch](#positions-and-the-sold-players-that-went-missing) does
with him. Where two formations score the same because the players to fill the
difference do not exist, the one that fields **more** players wins — otherwise
a squad holding two defenders would be labelled a 5-4-1.

**Whether it would have flipped the duel** holds the opponent still: this
manager fields his best eleven, the other fields exactly what he fielded.
Anything else is two counterfactuals at once and cannot be read as a sentence.
Both sides of that test are row sums, for the reason above. A best eleven is
never worse than the one that played, so the outcome can only move in the
manager's favour and the card can say *Hätte das Duell gedreht* without
qualifying it.

### The win probability

Deliberately crude, and the card says so under it (*Grobes Modell … keine
Wettquote*). [`winChance`](../../src/lib/duelCompare/outstanding.ts):

```
margin = (points₀ + outstanding₀) − (points₁ + outstanding₁)
spread = 80 × √(unfinished fielded players, both sides)
P(side 0 wins) = 1 / (1 + e^(−1.702 · margin / spread))
```

Three decisions, all of them on purpose:

- **The projection is the midpoint.** Each side's expected final score is what
  it has plus what is still to come, so a duel level *on projection* is a coin
  toss whatever the two current scores are. "Forty behind with four matches to
  play is winning" is the whole reason this card exists.
- **Outstanding is what a player has left to give**, `max(0, expected −
  scored)`, not his whole forecast: a striker on 90 at half time against a
  forecast of 120 has 30 left, and counting the 120 again would add points
  already standing in the scoreline. The floor at nought is the other half —
  a player who has beaten his forecast does not owe the total anything back.
- **The spread grows with the square root of the unfinished players**, the way
  independent errors add, at a round 80 points of standard deviation each.
  Kickbase matchday scores spread over roughly 0–250, and 80 is the order of
  magnitude rather than a fitted figure; what the model has to get right is the
  *shape* — a 300-point gap with one match left is all but settled, the same gap
  with twenty-two to play is not.
- **The curve is logistic**, `1.702` being the constant that makes it track the
  normal distribution to within a percentage point. Far closer than the inputs
  deserve, and it avoids an error-function approximation nobody could check by
  eye.

With nothing left to play the spread is nought and the answer is the scoreline:
1, 0, or ½ for a dead heat.

### What the cheap cards cost

*Bisherige Duelle* and *Form* are the only things on this tab that ask the
network anything, through
[`useDuelHistory`](../../src/api/hooks/useDuelHistory.ts):
**one request per past matchday, and not one more.**

There is no endpoint for a season of pairings — `ranking?dayNumber=` carries
one matchday's standings with the opponent inside it — so this is that request
fanned out, exactly as a manager's
[season of duels](manager-detail.md#duelle) does it. Crucially it is the **same
cache entry**, through the shared `rankingDayQueryOptions`: a reader who has
been through a manager's *Duelle* tab, or stepped across a few matchdays on the
[Matchcenter](matchcenter.md), pays for the overlap once, and a matchday already seen
costs nothing at all. Only matchdays that have **started** and that lie
**before** the one being read are asked for, and the fan-out is mounted on this
tab alone — the pitch and the Rangliste never pay for it.

The rows land one matchday at a time and the cards fill in, with the same
*Noch n Spieltage werden geladen …* line the manager page uses. A single
matchday that fails is one meeting missing; the card errors only if every
matchday does.

**Everything else is free.** Both rosters, the kick-off market values and the
expected points are what the page already holds, and the matchday's fixtures —
which is where the clubs' names and crests for *Vereins-Duell* come from — are
a third `select` over the very payload `useSeasonSchedule` fetched to find the
matchday. There is **no per-player fan-out of any kind** on this tab, and no
poll of its own: the figures move when the page's own poll moves them.

### What is not on it

**Table stakes** — where each manager would stand in the league table after a
win, a draw or a loss — was specified and left out, because it cannot be
derived cleanly from what is available. The table is ranked on `hhsp`, the
season's duel points, and **the season fields of `ranking?dayNumber=` describe
the table as it stands now whatever day is asked for** (see
[`MatchdayStandings`](../../src/api/models.ts)) — so there is no way to read the
total *before* this matchday out of any payload. Whether `hhsp` already
includes the running matchday's `hhmp` is unverified, and the two readings
differ by exactly the three points the card would be about. A scenario table
that is silently three points out on every row is worse than no scenario table,
so there is none.

Also deliberately absent: goals and assists per player, and anything else
needing `/leagues/{id}/players/{pid}` beyond what the page already fetches.

### When each card appears

| State | Rendering |
| ----- | --------- |
| Before kick-off | Forecast-led: *Kräftevergleich*, *Noch offen*, *Mannschaftsteile* on expected points, *Vereins-Duell*, *Bisherige Duelle*, *Form*. The cards that need real points are **absent**, not empty |
| Live | Everything, on the page's existing poll |
| Settled | The same, minus *Noch offen* — there is nothing left to come |
| History still loading | The two cheap cards carry a spinner line; the rest of the tab is already drawn |
| First meeting of the season | *Erstes Duell der Saison* in place of the record |

The rosters' own loading, error and empty states are the page's and are shared
with the other two views — see [States](#states).

## Live

```
  (A) Danger du   834 : 824   GOATstaller (A)      ← the header, unchanged
  ████████████████▌░░░░░░░░░░░░░░                  ← tug of war
  ⌖ 1.240 · 4 laufend · 2 offen      3 laufend · 1 offen ⌖ 1.180
  ╭ gap over the matchday, dots on highlights ╮
  EREIGNISSE                                    ✳
   ⚽  ┃(Kane) Kane                  +100
  72' ┃       Tor (Stürmer)         Σ 118
   │  ┃       834 : 824
  ══ Führungswechsel — du führst 834:824 ══
  68'      −18                       Tah (Tah)┃
   │       Σ −9               Rote Karte      ┃
   │                          834 : 824       ┃
  ── ↑ seit du weg warst: du +84 · GOATstaller +31 ──
  61' ┃(Sané) ← ausgewechselt · endet bei 12
  ── Abpfiff BVB–FCB: du +312 · GOATstaller +198 ──
```

**What the duel is doing right now**, as a log: every action of both elevens
that moved the score, newest on top, **the minutes on a spine down the left**
and the rows in the width that remains — **the first manager's against the
spine, the second's against the right edge**, mirrored, so the left-and-right
of the header is kept. Each row carries the player, the action — in full,
wrapping rather than truncated — its points, **the player's own match total
after it** (`Σ`), and **the duel's score after it**; tapping one opens that
player's [breakdown](player-detail.md#the-match-breakdown). A stripe on the
row's outer edge in its manager's colour (the viewer's is the accent; with no
viewer, muted and gold) and that manager's figure in bold in the score say
whose row it is again. The viewer's players also wear the accent ring, as on
the pitch.

The log used to split around a centre spine — the first manager's rows left,
the second's right, as the [match timeline](match-detail.md) draws a match. It
halved the room every row had, and a name beside *Torschuss aufs Tor
(Mittelfeld)* in 170px truncated both. Andreas asked for the spine on the left
on 2026-12-13, and the same day for the rows to keep their sides.

The same log, over a match's two clubs, is the
[match detail's Live tab](match-detail.md#live--the-kickbase-log), and over
**one** manager's eleven the
[manager matchday's](manager-matchday.md#live) — which keeps the rows and drops
the tug of war and the gap sparkline, both of which need a second side. All
three are [`LiveLog`](../../src/components/live/LiveLog.tsx).

It exists because the pitch answers *where do we stand* and nothing answered
*what just happened*: a total moving by 18 with no word about why is the most
common question a live duel raises.

### When it is in the bar

**From the matchday's first kick-off on, and for good after** — the matchday
is `live` or `finished`. It used to be in the bar only while a fielded player
had a match running; a finished matchday's log is its story, so it stays
(Andreas, 2026-12-13). Before the first kick-off it is not in the bar; its URL
still works and says so in an `EmptyState`.

### What is on it

- **Tug of war.** One bar split by each side's share of the combined total,
  sliding when it changes; under it, per side, the
  [projected final](#the-expected-points-in-the-header-of-the-breakdown) (`⌖`,
  `projectedPointsTotal`) while any match is still to come, and *n laufend ·
  n offen*. A negative total counts as nothing for the split.
- **Momentum sparkline.** The gap (first minus second manager) after every
  entry, zero in the middle, each half washed in its side's colour, a dot on
  every highlight with the row as its tooltip. The x-axis is entries, not
  minutes — a Saturday's five matches share no minute — so a busy stretch is
  wide and a quiet one narrow. Inline SVG.
- **Event rows**, filtered as the breakdown is: actions worth five or more
  either way by default, the ✳ toggle for everything, ten and up in heavy type
  — the same [thresholds](../../src/lib/eventFilter.ts) and the same
  [toggle](../../src/components/player/EventFilterToggle.tsx), not a copy. An
  emptied list says how many rows it is hiding and offers them.
- **Highlights instead of notifications.** A goal, assist, own goal, red or
  yellow-red card, saved or missed penalty gets a tinted row (green or red by
  its points), its mark from the shared
  [glyphs](../../src/components/player/statGlyphs.tsx), and a short pop when it
  arrives while the tab is open. No push, no sound, no vibration. They are
  shown at either filter setting.
- **Double-edged rows.** A goal and the goals conceded it cost the *other*
  manager's keeper and defenders — same match, same minute (±1) — are one card
  with every impact in it, each striped in its own side's colour and each with
  its own `Σ`, because it was one thing that happened. A striker scoring against his own manager's keeper stays two
  ordinary rows: one score moved, and two rows say that.
- **Substitutions**, worth nothing and shown regardless of the filter:
  *eingewechselt*, and *ausgewechselt · endet bei 12* with the points he leaves
  on (the awards at the whistle can still add to them).
- **Lead changes**, a full-width divider every time the leader flips or the
  sides draw level, with the score at that moment and worded from the reader's
  side — *du führst*, *GOATstaller führt*, *Ausgleich*.
- **Final whistles**, one divider per finished match with a fielded player from
  either side, with what each manager took out of it. It waits for the awards
  Kickbase writes just after the whistle.
- **"Seit du weg warst"** — the newest row seen is remembered per league, duel
  and matchday (localStorage, `litbase.duelLive.lastSeen.v1`, the last forty
  kept, shared with the match page's log). On return a dashed divider sits **under everything new**, above the
  first row already seen, with each side's swing since. The marker advances
  when the tab is left or the document is hidden — never while it is being
  read, which would sweep the divider away the moment something arrived.

A reversal (`cei`) is **never a row and always in the arithmetic**: the entry it
takes back stays where its points arrived, struck through, and the takeback
moves the score later without a row of its own.

### The order is `ei`, and it is exact

`ei` turned out to be one global sequence — the order Kickbase wrote the
entries in, across every match of the matchday
([probed 2026-12-11](../api/players.md#ei-is-one-clock-for-the-whole-matchday-and-ke-rides-on-the-big-events)).
So the log sorts on it and needs no kick-off arithmetic: two matches playing at
once interleave correctly, a 10th-minute goal in the 18:30 game sits above an
80th-minute one in the 15:30 game, and a revision credited after the whistle
sits where it moved the score. The minute printed on a row is the payload's
`mt`; a revised entry (`att` 1 or 3) carries the breakdown's ↻ beside it.

### The scores are derived backwards

The score after the newest entry **is the header's total**, and each older one
subtracts everything newer on its side — reversals included. Summed forwards
from zero, the log would drift from the header with every entry it does not
hold (a payload still in flight, an entry with no `ei`, a header that already
counts a point the poll has not brought); derived backwards, the top row agrees
with the header by construction and any gap collects at the bottom. The lead
changes, the sparkline and the "seit du weg warst" swing all read the same
series, so none of them can disagree with the header either. The header's total
is Kickbase's own running figure (the standings), which is the tally the player
centre's `p` sums to while the matchday is open — see
[Which one wins](../api/players.md#which-one-wins).

### Codes, not names

What counts as a highlight, a substitution, a whistle and a goal conceded is
read off the codes in [`eventCodes.ts`](../../src/lib/duelLive/eventCodes.ts):
`ke` first — the player centre carries it on goals (`1`), own goals (`2`),
cards, saved penalties (`7`), substitutions (`8`/`9`) and full time (`13`) —
and `eti` sets for what has no `ke` (a missed penalty, a goal conceded) or was
not in the sample (an assist, a red card). Never the catalogue's titles, which
are localised and move.

### Data, and what it costs

| What | Endpoint | Rate |
| ---- | -------- | ---- |
| Every action of a fielded player **on the pitch** of a running match | `/v4/leagues/{lid}/playercenter/{pid}?dayNumber=` | every **10 s**, per player, only while this tab is open and the window visible |
| …taken off (the feed's substituted-off event, or his own payload's) | the same | **once**, then not until his match is over |
| …whose match is over | the same | until his payload holds the whistle (the awards come with it — a player taken off still gets them), at most three hours past kick-off; then held |
| …whose match has not kicked off | — | nothing |
| The names | `/v4/live/eventtypes` | once, cached a day |

**Only the players on the pitch are polled** (Andreas, 2026-12-13). A duel has
no team sheet in hand, so a fielded player is assumed on until something says
otherwise: the match feed naming him as substituted off, or a substituted-off
entry in his own payload — the first poll after he leaves stops his. The
policy is one predicate, `isPolled` in
[`useLiveEvents`](../../src/api/hooks/useLiveEvents.ts), shared with the
match page and unit-tested.

**This tab pays for its own poll**, and that was a decision rather than a
default. The rest of the page reads its points from the
[matchday snapshot](#where-the-points-come-from) — one request per manager —
which switches the per-player poll off, so `eventsByPlayerId` is empty
everywhere else on this page. The actions exist only per player. Three options
were on the table (2026-12-11): poll the player centre while the tab is open, do
it at 30 s, or build the log from the match feed alone, which has goals, cards
and substitutions but no points. Andreas chose the first. The hook is
[`useDuelLiveEvents`](../../src/api/hooks/useDuelLiveEvents.ts) over the shared
[`useLiveEvents`](../../src/api/hooks/useLiveEvents.ts), mounted by the
tab and nothing else, keyed `qk.playerCenter` — the entry the breakdown reads,
so opening a row costs nothing. The match feed is not read at all: the
substitutions and the whistle are in the player centre too.

**No count badge on the tab.** It would need the events while another tab is
open, which is the poll this design keeps off those tabs.

### In development

The [time machine](../infrastructure.md#development-profiles) replays a
played matchday, and a replayed player centre would hand over the whole match
at once. Its [player-centre rewinder](../../src/dev/timeMachine/transforms/playerCenter.ts)
cuts each payload at the instant — on `ei`, with the second half told by its
`ke` 12 marker — so rows arrive, leads change and the divider has something to
mark. The header totals come from the standings, which the
[ranking rewinder](../../src/dev/timeMachine/transforms/ranking.ts) derives
from the same cut player centres, so log and header agree at every instant.

## States

| State | Rendering |
| ----- | --------- |
| Schedule or duel loading | `SkeletonList rows={8}` |
| Rosters loading | The header and toggle render; `SkeletonList` in place of the pitch, the ranking or the Vergleich |
| Error | `ErrorState` with retry |
| Pairing not on this matchday | `EmptyState` with a link back to the list |
| Matchday the API has no squads for | `EmptyState` — `isEmpty`, not an error; see [above](#the-squad-it-shows-is-the-matchdays) |
| Live, before the first kick-off | `EmptyState` *Noch kein Anpfiff* |
| Live, events loading | `SkeletonList rows={6}` under the header |
| Live, filter hides every row | One line naming the threshold and the count, with *Alle zeigen* |
| Vergleich, past matchdays still arriving | The tab is drawn; the two history cards carry a spinner line — see [When each card appears](#when-each-card-appears) |

Points arriving late do **not** block the rows: a player renders with `–` and
fills in, which is what keeps a live page from flashing a skeleton every minute.

## Possible extensions

- Sum the fielded rows and compare against the official `mdp`. Now that the
  rows are the real ones the two should agree up to the empty-slot penalty, so
  a mismatch means something is wrong — and this is the check that would have
  caught the historical-lineup gap years earlier than reading the docs did.
- **Read points from the snapshot.** A `p` field on its player entries would
  collapse the per-player fan-out below to one request per manager. Unconfirmed
  on a played matchday, hence unused — see
  [`TeamcenterPlayer`](../../src/api/types.ts).
- Use `stxt` from the player detail (already fetched) to explain an unavailable
  player: "Hip bruise – misses FCA (A)".
- Goals and assists per player; the player detail carries `g` and `a`.
