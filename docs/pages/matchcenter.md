# Matchcenter

[← Back to index](../README.md) ·
Routes `/leagues/:leagueId/matchcenter?day=N` · `/leagues/:leagueId/matchcenter/ranking?day=N` ·
[`src/pages/MatchcenterPage.tsx`](../../src/pages/MatchcenterPage.tsx)

One matchday of the league: how every manager is doing on it, live while it
runs. **In every league** — the ranking is the page everywhere, and a league
that plays duels gets its pairings as a second view. See
[Two kinds of league](#two-kinds-of-league).

Tapping a manager in the ranking opens [their matchday](manager-matchday.md):
the summary, their eleven and bench, and a live log of that eleven.

The page was *Duelle*, at `/duels`, in duel leagues only. A league without
duels then had no way to see how the managers were doing on a matchday, though
the matchday ranking and the live view are just as useful there — only the
pairings are duel-specific. The old URLs [redirect](#old-urls).

## Two kinds of league

| League | Views | Bare URL | `/ranking` | Tab bar |
| ------ | ----- | -------- | ---------- | ------- |
| Plays duels | **Duelle** and **Rangliste** | Duelle | Rangliste | yes |
| Does not | **Rangliste** only | Rangliste | Rangliste | **none** |

**One name in both.** The drawer entry reads *Matchcenter* in every league, so
the menu does not change shape when you switch between a duel league and a
normal one — it used to gain and lose *Duelle*.

**No bar with one tab.** A tab bar offering a single entry is a label
pretending to be a control. Outside duel leagues the page is the ranking and
nothing else: no tabs, no duel cards, no *Ohne Gegner*, no duel outcome on the
rows — nothing on the page mentions duels at all. The picker, the swipe and the
live poll are exactly the duel league's.

**Both URLs mean the ranking there**, and neither redirects to the other: a
league with one view has nothing to tell them apart from, and a hop would be
all a redirect bought. The page's own links in such a league use the bare one.
The rule is one function,
[`matchcenterView`](../../src/lib/matchcenter.ts), with its tests.

### Which kind this is, and why the page waits for it

Whether a league plays duels is read off the **season standings**
(`useRanking().isDuelMode`, `hhpl` present — see
[Ranking](ranking.md#duel-mode)). It used to be read off the page's own
matchday response, which cost nothing while the page existed only in duel
leagues. It cannot work now: which matchday the page asks for depends on the
view — the pairings start on the competition's current matchday, which may not
have kicked off; the ranking on the newest one that has — and in a league
without duels the view depends on the mode. Reading the mode off the matchday
response would mean asking for the wrong matchday first and then again.

So the page waits for the season standings, drawing the skeleton both views
share — a picker-shaped bar and a list — and **never the wrong view**: no duel
cards flashing in a normal league, no tab bar appearing and vanishing. It is
seldom a wait: the events page, the Rangliste, every manager page and the
[manager matchday](manager-matchday.md) read the same entry. On a cold load
straight to the URL it is one round trip before the matchday's own.

## Two views

In a duel league, a bottom tab bar, the same
[`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx) the matchday, squad
and detail pages dock:

| Tab | What |
| --- | ---- |
| **Duelle** | The pairings — everything below |
| **Rangliste** | The [matchday's standings](#rangliste): every manager, best first |

Two questions, not one page scrolled twice. *Duelle* answers "how is my duel
going"; *Rangliste* answers "who won the weekend", which the pairings answer
only two managers at a time. The second **re-orders the whole field**, which is
exactly what the first does not do, so stacking them would have put one heading
above two lists that disagree about what they are sorted by.

The view is a **path segment**, as on the matchday, squad and duel-detail
pages, so each is linkable and survives a refresh. `?day=` rides along on both
tab links, so switching views keeps the matchday you were looking at rather
than snapping back to the current one.

They do not offer the **same** matchdays — see
[The Rangliste stops at kick-off](#the-rangliste-stops-at-kick-off).

## Layout

```
  ‹   2. Spieltag ⌄                      ›     ← the picker IS the page
      Fr, 4. Sep. – So, 6. Sep. · Live           heading, on both views
  ─────────────────────────────────────────

  ┌────────────────────────────────────────────┐
  │ (A) Peterpan007    ⚔     Danger du     (A) │  ← accent border: your duel
  │     978 Pkt                    834 Pkt     │
  │     ● 8 · 2 offen         ● 3 · 4 offen    │  ← only while the day runs
  ├────────────────────────────────────────────┤
  │ (A) Max            ⚔          Olaf     (A) │
  │     ✓ 948 Pkt                  906 Pkt     │
  └────────────────────────────────────────────┘

  ┌───────────────────┬───────────────────┐
  │   ⚔  Duelle       │  ☰  Rangliste     │       ← fixed to the viewport
  └───────────────────┴───────────────────┘
```

A duel card is **two mirrored halves** around a divider — avatar outside, text
turned to face the middle. That is what makes it read as a duel rather than as
two list rows that happen to share a border. Both names truncate: a phone at
360px leaves roughly 110px per side, and manager names are not short.

### Title stars

Every manager face on this page — both sides of a duel card, the *Ohne Gegner*
rows and the Rangliste rows — is the
[`ManagerAvatar`](../../src/components/manager/ManagerAvatar.tsx) of the
[season standings](ranking.md#title-stars), so a manager who has won this
league carries one small gold star per title on the avatar's rim here as well.
The count is `swc` on the same `/ranking` payload the duels are built from,
carried onto each `DuelSide` as `titles` — so it costs nothing extra here.

**The whole card is a link** to [Duel detail](duel-detail.md), carrying the
selected matchday with it — not a chevron in the corner, because a duel row on
a phone is a big target and every part of it means "this duel".

It stayed that way when managers got [pages of their own](manager-detail.md):
this card's subject is the **pairing**, not either manager, and splitting a
mirrored two-column card into three targets would make every tap a question
about which one you meant. The scoreline one tap in links both managers.

**Your own duel is pulled to the front** and outlined in `border-accent/50`.
It is the one the page was opened for; making it findable by scanning rather
than reading is the whole point on a phone. The rest keep the hook's order,
which is by the better-placed of the two managers, so the top of the duel table
comes first.

## The subtitle switches on kick-off

This is the page's one real rule:

| Matchday | Subtitle under each name |
| -------- | ------------------------ |
| Started (live or finished) | `978 Pkt` — that matchday's points, live while it runs |
| Not started | `4. Platz` — the manager's current standing |

Before kick-off every score is `0`, and printing "0 Pkt" ten times would say
nothing at all. The standing is what is actually known at that moment, so that
is what is shown. The placement is the **duel table** position (`hhpl`) where
there is one — in a duel league that *is* the league's table — falling back to
the points placement (`spl`).

### Marking who is ahead

Once the matchday has started the leading side's points are set in
`font-semibold text-ink` against the other's `text-muted`, and a finished duel
adds a green `CircleCheck`. Never colour alone: the
[ranking page](ranking.md#duel-outcome) settled that colour is not a cue
everyone gets. What the emphasis *means* is spelled out for screen readers
("– gewonnen" / "– in Führung"), which would otherwise get a bare number and no
way to tell who is winning.

The leader is decided by comparing the two managers' matchday points, exactly
as `duelResultOf()` does on the ranking page — not by reading `hhmp`. See
[Which field is the duel points](ranking.md#which-field-is-the-duel-points).
Before kick-off both sides are level at `0`, so `duelLeader()` returns nothing
and the card must gate on `hasStarted` before reading "level" as a draw.

## Players on the pitch, and players still to come

While the matchday is being played, each manager gets a third line under their
score: **`● 3 · 4 offen`** — how many of their fielded eleven are on a pitch
right now, behind the same pulsing dot every live surface in the app uses, and
how many have not kicked off.

It answers the question a live duel list raises and the score alone cannot. 40
points behind with eight players on the pitch is not the same position as 40
behind with none — and 40 behind with four clubs still to kick off is a third
thing again: the first number says what is *happening*, the second says what is
still *coming*, and the scoreline says neither. The
[detail page](duel-detail.md) makes the same distinction about *matches*
(`n laufend · n offen`); here it is about **players**, which is the finer
figure.

**Finished players are not counted.** They are already in the score above, and
a third number for them would be the one figure on the card that says nothing
the figure above it does not.

### Two numbers in 86px

That is what a 360px card leaves per side once the 44px avatar is out, and it
is the whole design problem — `978 Pkt · 8 im Einsatz` never fit beside the
points, which is why the line sits under them in the first place.

So the pulsing dot does the work a word would: it says *playing*, and the count
beside it needs no label. The open count keeps one, because nothing else on the
card would say what it is. The words come back when a number is alone on the
line and can afford them:

| What is true | The line |
| ------------ | -------- |
| Some playing, some to come | `● 3 · 4 offen` |
| Some playing, nothing left | `● 3 im Einsatz` |
| Nothing playing, some to come | `4 offen` |
| Neither | `Alle durch` — his score is final while the other's may not be |

The dot **pulses only while somebody is actually on a pitch** — between the
Saturday blocks the line is a quiet `4 offen`. Colour carries nothing on its
own: the accent marks the playing count and the muted grey the open one, and a
screen reader gets the sentence — *3 Spieler in laufenden Spielen, 4 Spieler
noch nicht angepfiffen* — because two numbers and a dot are not one.

### What it costs

[`useMatchdayPlayerCounts(leagueId, competitionId, day, userIds, isLive)`](../../src/api/hooks/useMatchdayPlayerCounts.ts)
→ one `managers/{userId}/squad` and one `teamcenter?dayNumber=` snapshot per
manager, so a page of five duels is twenty requests — and the gate is what
makes that acceptable:

- **Nothing is fetched unless the matchday is live.** Before the first whistle
  every fielded player is open, which is eleven for everybody and not news —
  the card shows the standings instead. After the last one there is nothing
  left to say.
- That gate used to be narrower: *a fixture actually running*, on the
  reasoning that between the Saturday blocks nobody is on a pitch. True of the
  playing count and wrong about the open one — the gap between the 15:30 block
  and the 18:30 kick-off is exactly when *who has somebody left* is the whole
  question, and the old gate answered it with silence.
- **The squads are held, not polled.** Five minutes, under the *same query
  keys* the [duel page](duel-detail.md) uses, so opening a duel from this list
  finds both managers' squads and snapshots in cache already.

**The eleven is the one the duel page draws** (fixed 2026-12-20). The card used
to read `lo` off today's squad alone, while the detail page reads the matchday
snapshot's `lp` and only falls back to `lo` — two sources, and so two answers
whenever they drift (a fielded player sold since kick-off is gone from the
squad and still in `lp`). Andreas saw the card and the page behind it disagree.
Both now pick the source by the same rule (`canUseMatchdaySquad`) and count
with the same function,
[`countLineupProgress`](../../src/lib/lineupProgress.ts).

A player counts when he is **fielded** and his club has a fixture on this
matchday — running for the first number, not yet kicked off for the second.
Bench players are in the stadium too but cannot move the duel, and a fielded
player whose club has no fixture at all (a bye, a rescheduled game) counts in
neither: he is not playing and he is not going to. Which fixtures are where
comes from the matchday list the picker already loaded, via `fixtureState()`
against the clock — so a match kicking off moves a player from one column to
the other at the next of the page's once-a-minute renders, with no extra
request.

A manager whose squad has not arrived yet is **absent from the map**, not zero,
so the card shows nothing rather than briefly claiming he has nobody left.

The "Ohne Gegner" managers do not get the line — they have no duel for the
number to qualify.

## The matchday picker

The heading block *is* the control: tapping it opens a drawer listing all 34
matchdays. A separate "Spieltag wählen" button beside a static label would
spend a second row of a phone screen saying the same thing twice.

### It is the page heading

`variant="heading"` — the [shared picker](../../src/components/MatchdayPicker.tsx)
takes the `h1`'s size and weight, on **both views**, exactly as on
[Spieltag](matchday.md#the-picker-is-the-page-heading). **There is no page title
above it and no subtitle beside it.** A title reading *Duelle* over a control
reading *2. Spieltag* spent a row of a phone screen on the word already lit in
the drawer, and everything either view shows is about the one selected matchday.

The old subtitle — *Live-Punkte, minütlich aktualisiert* / *Endstand des
Spieltags* / *Noch nicht angepfiffen* — said the same thing the picker's own
caption already says: the date range, then **Live** / **Beendet** / **Offen**
from [`matchdayState()`](#has-it-started). One line instead of two, and the
state now sits next to the matchday it describes.

### The Rangliste stops at kick-off

Pairings are drawn for the whole season, so *Duelle* offers all 34 matchdays. A
**ranking** of a matchday nobody has played is a column of zeroes presented as
a result, so the Rangliste is handed a schedule narrowed to the matchdays that
have kicked off — `matchdayState(entry) !== 'upcoming'` — and the steps and the
drawer both read that narrowed list, so they cannot disagree about what is
reachable.

`?day=` is shared between the views, and it *can* name an unplayed matchday.
Arriving on the Rangliste with one selected falls back to the **newest matchday
that does have a ranking**, rather than rendering a picker whose label is not
in its own list. Same rule and same reasoning as the matchday page's own
[Rangliste](matchday.md#the-picker-is-on-both-views-now).

**In a league without duels this is the whole page**, so the Matchcenter there
opens on the newest matchday that has kicked off: on a Thursday before
matchday 12, it shows matchday 11's result, and matchday 12 joins the picker at
its first whistle. There is no countdown either — that strip belongs to an
upcoming matchday, which only the pairings offer.

Before the season's first kick-off there is nothing to pick: the Rangliste
renders a plain *Rangliste* heading and an empty state, because a picker over
an empty range would be a heading reading "undefined. Spieltag".

The drawer opens from the **right**. Left belongs to the app's navigation, and
two drawers arriving from the same edge read as the same surface.

Each row carries the matchday number, its date range and a state chip —
**Beendet** / **Live** (with a pulsing dot) / **Offen**. The competition's
current matchday is tagged `aktuell`. The selected row scrolls itself into view
on open, via a ref callback: the drawer mounts when it opens, 34 matchdays do
not fit on a screen, and opening the list at matchday 1 in April would be
useless.

### A countdown under it

While the matchday the picker names has **not begun**, a slim strip sits flush
under the picker's rule, as wide as the page: `ANPFIFF IN  3 Tage 04:12:07`,
counting down to the matchday's first kick-off. It is the same component as on
the matchday page, with the same rules — see
[Matchday — A countdown before it starts](matchday.md#a-countdown-before-it-starts).
Only the pairings can show it: the Rangliste does not offer upcoming matchdays.

### A step either side

`‹` and `›` flank the label, from
[`StepButton`](../../src/components/ui/StepButton.tsx). Stepping to the
neighbouring matchday is what this control is used for nearly every time, and
routing that through a drawer of 34 rows was three taps and a scroll to see
last week.

They are **disabled, not hidden**, at matchday 1 and 34: an arrow that vanishes
takes the layout with it and shifts the label sideways as you walk the season.
Each one names its **destination** rather than its direction — "3. Spieltag",
not "zurück" — since that is both the tooltip and the accessible name.

The neighbours are read out of the schedule by index rather than computed as
`selectedDay ± 1`, so a gap in the fixture list can never step onto a matchday
that does not exist.

The same control flanks the season picker on the
[player's performance tab](player-detail.md#the-season-picker), which had the
identical problem.

### Swipe to turn the matchday

**Drag the content sideways and the neighbouring matchday comes in under your
thumb** — left for the next one, right for the previous, on both views, Duelle and Rangliste alike.

It is the same step the arrows take: both read the schedule the current view
offers, through `neighbourMatchday()` in
[`models.ts`](../../src/api/models.ts), so the two can never disagree about
what is reachable. The arrows stay, because a gesture with no visible control
is not something a page may rely on. The reason for the gesture is that the
picker is the page *heading*: its steps sit at the top of the screen, which is
the one place a thumb holding a phone cannot reach.

**The heading stays put; only the content below it moves.** It used to travel
with the list, picker and all, which read as the whole app sliding rather than
as one page turning — and took off screen the one thing naming where you were
headed. So the picker is a sibling of the pager rather than part of its pane,
and a swipe that starts on the heading turns nothing. That is accepted: the
heading is one row of a phone screen, and it carries two arrows that do the
same job.

**The arrows and the drawer animate the same turn.** Tapping *next* slides the
content exactly as a finished swipe does, which is how the buttons teach that
the gesture is there at all; picking the eleventh matchday out of the drawer
slides the eleventh in — from the left if it is behind you — rather than the
one next door. So what slides in is not always a neighbour.

**The label changes the moment the turn is decided**, not when the slide ends:
on the tap, on the pick, or on the thumb lifting past the threshold. The pager
holds the page you are leaving in place while it slides away, so the heading
can be a turn ahead of the content without the content jumping. During a drag
that has not been released the heading still reads the matchday you are on —
nothing has been decided yet.

**Nothing is ever queued.** A tap that arrives while a slide is still running
finishes it where it stands and goes straight to the new matchday without
animating.

**The content follows the finger from the first millimetre.** That is the
point of it. A page that merely jumps to the next matchday on a completed
swipe is a feature nobody finds, because nothing on screen suggests the swipe
would do anything; a page that moves says *there is more this way* before you
have decided to go there. Past the halfway-ish mark (22% of the screen, never
less than 56px) the release lands on the new matchday; short of it the page
springs back. With nothing that way — matchday 1, matchday 34 — the drag
rubber-bands against the wall instead.

**What slides in is a real page, not a mock of one.** The pane either side is
[the same component](../../src/pages/MatchcenterPage.tsx) as the one you are looking at,
mounted for its own matchday and running its own queries: a skeleton while
they load, the matchday itself the moment it is in cache. By the time the
gesture lands, the request is already in flight.

It is mounted **only once a drag has resolved to the horizontal axis**, so a
tap or a scroll fetches nothing, and it is `inert` while it slides — scenery,
not a second page of tap targets. A pane being dragged past does not poll for
live scores, and asks for nobody's players-on-the-pitch counts: that is for the matchday you land on, and the swipe may
carry on past this one.

[`SwipePager`](../../src/components/ui/SwipePager.tsx) is most interesting for
what it refuses to do:

- **Take the gesture off something that already scrolls sideways.** A drag
  starting inside an element that can scroll horizontally and has somewhere
  left to scroll — the position chips, every `CHIP_ROW`, the fixture tracks —
  is not the pager's. `data-no-swipe` opts an element out for any other
  reason. Getting those rows to scroll on a real phone took a report from one;
  paginating the page out from under them would take it straight back.
- **Set `touch-action`.** It intersects down the ancestor chain, so a `pan-y`
  on the pager would cancel out exactly the `pan-x` those rows depend on. The
  horizontal drag is claimed with `preventDefault()` on a non-passive listener
  instead — which is why the touch listeners are attached by hand rather than
  as React props.
- **Keep a gesture that started vertical.** The axis is resolved once, within
  10px, and a vertical drag is the browser's for the rest of the touch.
- **Fire on two fingers** (a pinch-zoom on its way), or on a mouse: a mouse
  drag across a page is a text selection and a trackpad's two-finger swipe is
  the browser's own history gesture.
- **Animate for a reader who asked it not to.** Under
  `prefers-reduced-motion` nothing follows the finger, and an arrow, a drawer
  row or a swipe past the threshold simply turns the page.

The [bottom tab bar](../../src/components/ui/BottomTabBar.tsx) stays outside
the pager: it is `fixed`, and a transformed ancestor would make it a
containing block and drag the bar across the screen with the page.

### Which matchday is "current"

**The default comes from the competition, not from the ranking.** The two
disagree:

| Source | Field | With matchday 1 played and 2 not yet kicked off |
| ------ | ----- | ----------------------------------------------- |
| `/v4/competitions/{id}/matchdays` | `day` | `2` — the upcoming one |
| `/v4/leagues/{id}/ranking` | `day` | `1` — the last **scored** one |

The spec asks for "the current one from the competition", which is the first —
and it is also the right default for a picker, because it is the matchday
people are about to watch.

### Has it started?

From the fixtures' kick-off times, not from a flag. Fixtures carry `st`, but
only `0` (upcoming) and `2` (finished) have ever been observed, so a matchday
*in progress* is not distinguishable from `st` alone.
[`matchdayState()`](../../src/api/models.ts) therefore reads:

- `finished` — every fixture reports `st === 2`
- `live` — the earliest kick-off has passed
- `upcoming` — otherwise

It is a **function, not a stored flag**, deliberately. The matchday list is
cached for an hour, so a boolean computed at map time would go stale inside its
own cache window.

While a matchday is `live` the duel query polls at the shared live rate
(`refetchInterval`), and its `staleTime` drops to zero. A settled matchday
cannot change and is held for five minutes.

## Rangliste

```
  ‹   2. Spieltag ⌄                      ›
      Fr, 4. Sep. – So, 6. Sep. · Beendet
  ─────────────────────────────────────────

  1.  (A) Peterpan007                  978
          ✓ Gewonnen vs. Danger du   3 Duellpkt
  2.  (A) Max                          948
          ✓ Gewonnen vs. Olaf        3 Duellpkt
  3.  (A) Olaf                         906
          ✗ Verloren vs. Max         0 Duellpkt
```

[`ManagerRankingTab`](../../src/components/ranking/ManagerRankingTab.tsx) —
every manager of the league, ordered by the points they scored **on the
selected matchday** (`mdp`). The counterpart of the matchday page's
[`PlayerRankingTab`](matchday.md#rangliste): that one ranks the competition's
*players* for a matchday, this one ranks the league's *managers* for it.

**One card, rows flush inside it**, divided by hairlines — the
[list idiom](../infrastructure.md#the-list-idiom), with the viewer's own row
marked by a tinted ground and a 2px accent edge down the left.

**Not the same table as [Rangliste](ranking.md).** That page is the league as
it stands — cumulative, duel-table-ordered, unaffected by which matchday you
were looking at. This is one matchday in isolation, which is the reading this
page is already about.

**A row opens that manager's matchday**, in every league:

| League | Placement, face, name, outcome | The figures on the right |
| ------ | ------------------------------ | ------------------------ |
| Plays duels | [the manager's matchday](manager-matchday.md), `?day=` and all | [the duel](duel-detail.md) those points were scored in, `?day=` and all |
| Does not — or a manager without an opponent | the whole row is one link to [the manager's matchday](manager-matchday.md) | |

The manager half opened the season-long [manager page](manager-detail.md)
until the [manager matchday](manager-matchday.md) existed. A row of *one
matchday's* ranking raises a question about that matchday — how did they get
those points, what is still to come — and the matchday page answers it where
the season page needed a tab and a picker. The season page is one tap further,
from the summary. **The same in both kinds of league**, so the ranking behaves
the same wherever it is read.

Where there is a duel the row keeps two targets: nested links are not HTML, so
each half sits under what it is about, which is the only way two targets in one
row can be guessed rather than learned. Both clear the 44px minimum. **Where
there is none** the figures join the manager's link rather than being a dead
patch at the row's end — the only spot in the list a tap would do nothing.

The duel's id is rebuilt from the pair with `duelIdOf()`, the same string
[`mapDuels`](../../src/api/hooks/useDuels.ts) produces, so no lookup table is
needed. The outcome is resolved by `duelResultOf()`, on the matchday points both
managers actually scored — see
[Which field is the duel points](ranking.md#which-field-is-the-duel-points).

**The outcome is only claimed once the matchday is over.** *Gewonnen* is past
tense, and a duel under way has not been won by anybody — level at `0` in the
third minute would read as *Remis*, which is the one thing it is not. While the
matchday runs a row names the opponent and stops there; who is ahead is what
the list's own order says, and the duel card on the other tab is where a live
duel is meant to be read.

The **duel points earned** (`hhmp`, 3 or 0) sit under the score as the second
figure, and the matchday's own points are the headline, because that is what
the list is ranked by. Outside duel leagues the second line is simply *Pkt*.

### The placement is Kickbase's where there is one

`mdpl` is the API's own placement for the matchday, so it is preferred over
counting rows: two managers level on points then share a place instead of being
told apart by the sort. It reads `0` for a matchday nobody has scored in yet —
the first minutes of a live one, most of all — and the row index stands in
there, which keeps a ranking of zeroes numbered `1…10` rather than `0…0`. The
rule is `matchdayPlacementAt` in
[`managerMatchday.ts`](../../src/lib/managerMatchday.ts), which the
[manager matchday](manager-matchday.md)'s summary reads too, so the page a row
opens cannot name a different place than the row did.

**No players-on-the-pitch line on these rows.** The duel cards carry one; here
it would be a fan-out of two requests per manager, for a view that is the whole
page in a normal league. It is left out until it is asked for.

## Old URLs

The page was `/duels` and `/duels/ranking`. Both are **loader redirects** now
([`router.tsx`](../../src/routes/router.tsx)), rebuilding the path from
`params` as `/lineup` and `/table` do, and carrying the **query string whole**
— `legacyDuelsTarget()` in [`matchcenter.ts`](../../src/lib/matchcenter.ts) —
so a bookmarked `/duels?day=11` opens matchday 11 rather than the current one:

| Old | New |
| --- | --- |
| `/duels?day=N` | `/matchcenter?day=N` |
| `/duels/ranking?day=N` | `/matchcenter/ranking?day=N` |
| `/duels/:duelId…` | unchanged — [duel detail](duel-detail.md) did not move |

The duel detail routes stayed where they were: every duel link in the app and
every shared one kept working without a redirect, and the drawer keeps
*Matchcenter* lit there through `alsoMatches: ['duels']`, which also lights the
redirect on its way through. React Router ranks the static `duels/ranking`
above `duels/:duelId`, and a duel id is two ids joined with `-`, so neither
redirect can swallow a duel.

In a league without duels the old URLs used to bounce to the events page; now
they land on the Matchcenter, which shows the ranking there.

## The matchday lives in the URL

`?day=N`, not component state, so a duel weekend can be linked to and survives
a refresh — the same reason the league id is in the path. Selecting a matchday
uses `replace`, so the back button means "leave the page" rather than walking
back through every matchday that was looked at.

An absent or nonsensical `day` **falls back to the competition's current
matchday** rather than erroring. That is not politeness: the ranking endpoint
answers `200` for `dayNumber=0`, `35` or `99` with every per-matchday field
quietly missing, so an unvalidated `day` would render a page of empty duels
instead of an error. The page checks the requested day against the real
schedule before asking for it.

## Data

One request builds **both views**: `/v4/leagues/{leagueId}/ranking?dayNumber={day}`,
read by [`useDuels`](../../src/api/hooks/useDuels.ts) or
`useMatchdayStandings` depending on the view. On top of it:

- **the season standings**, for the league's mode — an entry most pages have
  already filled; see [Which kind this is](#which-kind-this-is-and-why-the-page-waits-for-it);
- **the per-manager squad fan-out** behind
  [the player counts](#players-on-the-pitch-and-players-still-to-come), which
  stays asleep unless the matchday is being played — and which the Rangliste
  asks for **nobody**, since the line it feeds is on the duel card. So a league
  without duels never pays for it.

**The API is the same in a league without duels**, minus the duel fields:
`mdp` / `mdpl` on `?dayNumber=` are that matchday's, probed in exactly such a
league and held to its capture by
[`useDuels.test.ts`](../../src/api/hooks/useDuels.test.ts). That they move
**during** a running matchday there was observed only in a duel league — see
[Unconfirmed](#unconfirmed).

### One response, two readings

The pairings and the ranking are the same `us` array. So the **response** is
what sits in the cache and each hook maps it in `select` — the arrangement
[`useSeasonSchedule`](../api-layer.md#query-hooks) and `useMatchDetails`
already use, and the reason switching tabs issues no request at all:

| Hook | Reading | Sorted by |
| ---- | ------- | --------- |
| `useDuels` | Pairings, via `hhoui` | the better-placed of the two |
| `useMatchdayStandings` | Managers, one row each | `mdp`, that matchday's points |

Both map a manager with the *same* [`toRankedManager`](../../src/api/hooks/useRanking.ts)
the season table uses, so a field added for one page cannot be missing on the
other. Only the sort differs.

Each selector is **memoised on the matchday**: React Query memoises `select` on
the function's identity, and an inline arrow would re-map on every render and
hand back fresh objects — which this page holds across renders and fans out
over.

Each hook is left **idle on the view that does not draw it** — the Rangliste's
on the Duelle tab, the pairings' on the Rangliste — passed `undefined` for its
league id, which is how every hook in the app waits. The mapping is not free,
and in a league without duels the pairings are never mapped at all. Switching
views still issues no request: the entry is the same.

**There is no duel endpoint.** `?dayNumber=` on the standings is the whole
source — probed, with `/duels`, `/duels/{day}`, `/ranking/{day}`,
`/matchdays/{day}`, `/battles`, `/h2h` and `/ranking/duels` all answering 404.
See [API layer](../api-layer.md#endpoints-probed-but-unused).

With the parameter, the same standings payload comes back scoped to that
matchday: `hhoui` names **that matchday's** opponent and `mdp` holds that
matchday's points. Confirmed on a live league — days 1 and 2 return different
pairings for the same ten managers.

[`useSeasonSchedule(competitionId)`](../../src/api/hooks/useMatchday.ts)
supplies the picker. It shares a cache entry with `useCurrentMatchday` — same
query key, two `select` functions — so the squad page having been visited makes
this page's schedule free, and vice versa. Both selectors are **module-level
constants**: React Query memoises `select` on the function's identity, and an
arrow created during render would re-map on every render.

### Pairing

`hhoui` is mutual, and verified so: on a real matchday every manager's opponent
named them back, and ten managers resolved to exactly five duels with none left
over. `mapDuels()` is still defensive — each manager is consumed once, and one
whose opponent is missing from the payload lands in `byes` rather than in a
half-empty card or silently dropped. `byes` renders as an "Ohne Gegner" section
below the duels and is normally empty; an odd-sized league is the case it
exists for.

Within a duel the sides are ordered by table position, so the better-placed
manager is always on the left. The duel's `id` is both manager ids sorted and
joined, which keeps React keys stable no matter which side the loop reached
first.

## States

| State | Rendering |
| ----- | --------- |
| Loading (schedule or season standings) | A picker-shaped placeholder plus `SkeletonList rows={6}` — the same for both views, so the wrong one never flashes; the heading *is* the picker, so a title about to be replaced by something else would be the wrong placeholder |
| Loading (the matchday) | Each view's own skeleton inside the pager — duel cards or ranking rows |
| Error | `ErrorState` with retry, whichever query failed |
| Not a duel league | The Rangliste alone, no tab bar |
| No pairings for the matchday | `EmptyState` — "Für diesen Spieltag sind noch keine Paarungen ausgelost." |
| Rangliste before the first kick-off | `EmptyState` — "Noch kein Spieltag gespielt", under a plain `Rangliste` heading |
| Rangliste with no points in the payload | `EmptyState` — "Für diesen Spieltag liefert Kickbase keine Punkte." |

## Unconfirmed

- **`mdp` moving live in a league without duels.** The per-matchday fields are
  confirmed there on settled matchdays; the live updates were seen in a duel
  league. The page polls the same way in both, and would show a ranking that
  updates only after the whistle if a normal league's response turned out to
  lag.
- **Whether `hhpl` / `hhsp` are as-of-the-matchday or current.** They come back
  identical for every `dayNumber`, but with a single matchday scored that
  proves nothing. The page treats them as *current* standing, which is what the
  pre-kick-off subtitle claims to show; if they turn out to be historical, the
  subtitle on a past matchday is showing history and reads correctly anyway.
- **`hhmp`'s draw value.** A win is `3` and a loss `0` — confirmed across all
  five duels of a played matchday against `mdp`. A draw is presumably `1`, and
  none has been observed. Nothing on this page depends on it.

## Possible extensions

- Show the running duel-point total (`hhsp`) per side — already mapped as
  `duelPoints` and currently unrendered.
