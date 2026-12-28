# Matchday

[← Back to index](../README.md)

`/leagues/:leagueId/matchday` · `/leagues/:leagueId/matchday/ranking`

Every match of one matchday, live while they are being played, and the way into
[one match in detail](match-detail.md).

This is the only screen in the app that is about **football** rather than about
Kickbase. Nothing on it depends on the league except the URL it lives under —
which is deliberate, because the league is how you got here and the crest under
your finger is why you stayed.

## Two views

A bottom tab bar, the same
[`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx) the squad, duel and
match-detail pages dock:

| Tab | What |
| --- | ---- |
| **Spiele** | The fixtures, grouped by day — everything below |
| **Rangliste** | The [best players](#rangliste) of the selected matchday |

Two questions, not one page scrolled twice. *Spiele* answers "how did the games
go"; *Rangliste* answers "who actually scored", which is a competition-wide
ranking with no relationship to the grouping-by-day the fixtures are built
around. Stacking them would have meant one heading sitting above two lists that
disagree about what they are ordered by.

The view is a **path segment**, as on the squad and duel-detail pages, so each
is linkable and survives a refresh. `?day=` and `?pos=` ride along on the tab
links, so switching views keeps both the matchday you were looking at and the
[position chip](#the-position-chips-are-five-lists--made-two-different-ways)
you had picked.

## The matchday lives in the URL

`?day=` in the query string, not in component state, exactly as on
[Duels](duels.md): a weekend can be linked to, shared with the league, and
survives a refresh. The control is the shared
[`MatchdayPicker`](../../src/components/MatchdayPicker.tsx) — a step either
side, a drawer of all 34 behind the label — and **both views carry it**, on the
one `?day=`, so stepping back a matchday keeps whichever view you were reading.

The requested day is **validated against the real schedule** before it is used.
A hand-edited `?day=99` falls back to the competition's current matchday rather
than selecting nothing and rendering as an empty page.

That is also how another page links **into** a particular weekend: a row of a
manager's [Leistung](manager-detail.md#leistung) list — their season, in a
league that plays no duels — carries `?day=N` for the matchday the points were
scored on, so a figure on a manager's page opens the nine fixtures behind it.

> The picker moved out of `components/duels/` when this page was built. It was
> never duel-specific; it just had one caller.

## A countdown before it starts

```
┌────────────────────────────────────────────┐
│ ⏱ ANPFIFF IN          Fr., 8. Jan. · 20:30 │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │   3    │ │   04   │ │   12   │ │   07   │ │
│ │  TAGE  │ │  STD.  │ │  MIN.  │ │  SEK.  │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ │
└────────────────────────────────────────────┘
```

On the *Spiele* view, a matchday that has **not begun** carries a banner above
its fixtures: the days, hours, minutes and seconds left until its first
kick-off — `start` on the matchday's entry in the season schedule, which is the
earliest kick-off of its fixtures.

- **Only while `matchdayState` is `upcoming`.** A live or finished matchday has
  nothing to count down to, and the *Rangliste* does not offer upcoming
  matchdays at all.
- **Inside the pane**, so it turns with the fixtures on a swipe, and a
  neighbouring matchday dragged in shows its own.
- **A clock, not a sentence.** One tile per unit, the figure large and the unit
  small under it, on a card tinted with the accent. The heading line names what
  is counted to and when it is (`kickoff(start)`).
- **The seconds are the live part**: accent-coloured, and the figure pops on
  every tick (`animate-pop-in`, off under `prefers-reduced-motion`).
- **The days tile appears only when there are days** (`1 Tag`, `3 Tage`), and
  the grid goes from four columns to three. Hours, minutes and seconds are
  padded to two digits so no tile changes width.
- **It removes itself at zero.** [`MatchdayCountdown`](../../src/components/matchday/MatchdayCountdown.tsx)
  renders nothing once the moment has passed, without waiting for the
  schedule's next poll; the rows under it turn live on their own.
- **The clock is [`useTick`](../../src/lib/useTick.ts)**, one tick a second,
  read through the app's clock — so a development profile that moves time moves
  the countdown too. The split into units is
  [`countdownParts`](../../src/lib/countdown.ts), which rounds a started second
  up: the display reaches zero at the kick-off, not a second before.

## Grouped by day

```
SA, 5. SEP.
┌────────────────────────────────────────────┐
│ [crest] FC Bayern     2:1   Dortmund [crest]│
│                       ● 67'                 │
├────────────────────────────────────────────┤
│ [crest] Leverkusen    0:0   Union    [crest]│
│                       ● 67'                 │
├────────────────────────────────────────────┤
│ [crest] Leipzig      –:–    Freiburg [crest]│
│                      18:30                  │
└────────────────────────────────────────────┘

SO, 6. SEP.
┌────────────────────────────────────────────┐
│ …                                           │
└────────────────────────────────────────────┘
```

A Bundesliga matchday is not nine matches, it is a Friday evening, a Saturday
and a Sunday — so the fixtures are grouped by **calendar day**, one card per
day, with the date as the heading. A flat list sorted by time says the same
thing while making the reader work out where the breaks are.

It was grouped by **distinct kick-off** first, which is a finer cut than
anybody thinks in: a normal Saturday is 15:30 and 18:30 and that is one
afternoon, not two afternoons, and the finer grouping turned nine fixtures into
five headings over one or two rows each. The day is what a reader plans around.
The time did not go anywhere — it is on the row, in the
[clock](#a-row-is-two-crests-a-score-and-a-clock), where it belongs to the
fixture rather than to a heading; for a match already played, where the clock
reads *Beendet*, the kick-off is named in the row's tooltip.

The grouping is done in the **reader's own timezone**
([`dayKey`](../../src/lib/format.ts)). The API dates kick-offs in UTC, so a
Saturday 20:30 in Germany is `18:30Z`, and slicing the ISO string would land it
on the right day only by luck — and on the wrong one from November.

The groups come out of a `Map` keyed by that day, filled in list order. The list
is already sorted by kick-off, so insertion order *is* render order both within
a day and between days — no second sort, and the groups cannot disagree with
the rows about the sequence.

Each day's fixtures sit **flush in one card**, divided by hairlines, with the
heading outside it: the [list idiom](../infrastructure.md#the-list-idiom) the
whole app uses. A **running** match takes the accent edge down its left, where
it used to take a tinted border around a card of its own.

## A row is two crests, a score and a clock

[`MatchCard`](../../src/components/matchday/MatchCard.tsx). Home on the left,
away on the right, the score between them — the arrangement every fixture list
in football uses, and the reason
[`MatchdayMatch`](../../src/api/models.ts) keeps home and away where they are
instead of resolving an "opponent" the way a player's fixture does.

**Crest *and* label**, which departs from the app's usual wordless
[`FixtureBadge`](../../src/components/squad/FixtureBadge.tsx). That badge
answers "who is my player up against", where the crest is a reminder of
something already known. Here both clubs are equally unknown and two crests at
30px are a guessing game.

The score column is a **fixed width** so the numbers line up down the list: a
column of centred `2:1`s that shifts by a character whenever a club's name is
longer reads as a broken table.

[`MatchClock`](../../src/components/matchday/MatchClock.tsx) is the third state
carrier, and the only thing on the page that moves:

| State | Drawn as |
| ----- | -------- |
| Not kicked off | the kick-off **time** — `18:30`, and `–:–` for the score |
| Running | a **pulsing dot** and the minute, both in accent, plus a tinted card edge |
| Over | *Beendet*, quietly |

A running match also gets an accent border on the card, so a matchday half
played reads as "these three are on" in one look rather than one dot at a time.

## Data

| What | Where from | Cost |
| ---- | ---------- | ---- |
| The fixtures | `useMatchdayMatches(cid, day)` → `/competitions/{cid}/matchdays` | **Nothing new** — a third `select` on the season payload the squad page, the duel picker and the player pages already share |
| The live score and minute | `useLiveMatches(matches)` → `/matches/{mi}/details` × N | One request per **started** match; a finished one is fetched once and held, only a running one polls |
| The ranking, matchday being played | `usePlayerRanking(…)` → `/competitions/{cid}/players` | **One request per position chip**, cached per chip, and only on the Rangliste view — the Spiele view is the front door and does not pay for a list it never renders |
| The ranking, any earlier matchday | `usePlayerRanking(…)` → `{pointcast}/v1/rankings/matchday/{day}.json` | **One static file**, cached an hour, carrying the overall top 100 *and* a top 100 per position — the five chips are five readings of it rather than five fetches |
| The clubs in it | `useTeamDirectory(cid)` → `/competitions/{cid}/table` | Shared cache entry with the [Saison](season.md) page; club names for the ranking's second line |
| Who owns them | `useRanking(id)` + `useMatchdayLineups(id, day, managerIds)` | One cached request for the managers, then **one per manager** — the same fan-out and the same cache entries the [match lineup](match-detail.md) uses |

So an upcoming matchday costs **zero** requests beyond the cached season list,
and a matchday with one late kick-off still running costs one request a tick
rather than nine. The live rate is **10 s**, one constant in
[`polling.ts`](../../src/api/polling.ts), gated per running match.

**The list goes live on its own.** The fixture-list query starts polling ten
minutes before the current matchday's first kick-off rather than only once
something is running — without that head start nothing re-read the clock, and a
page left open since the morning kept showing `–:–` through the whole afternoon.
The reasoning is on `isMatchdayLive()` in
[`useMatchday`](../../src/api/hooks/useMatchday.ts) and in more detail under
[match detail](match-detail.md#getting-from-upcoming-to-live-without-a-reload).

`useLiveMatches` used to take the team-keyed fixture map and now takes any
sequence of things carrying a match id, a kick-off and a finished flag — which
is what lets a fixture *list* drive it as naturally as a player's fixtures do.

## Rangliste

```
  ‹   2. Spieltag ⌄                      ›
      5.–7. Sep. · Beendet
  ─────────────────────────────────────────

  ( Alle )  ( TW )  ( ABW )  ( MF )  ( ANG )

  1  [img] Maza                    319
        MF                          ← the crest is behind the row
  2  [img] Vagnoman        (ᴍ)     290
        ABW
  3  [img] Grüll                   290
        MF

  Kickbase liefert die besten 25 je Kategorie.
```

The competition's **best players**, points descending, each row a link to that
player, with the player's **club watermarked behind the text** — the crest at
13 %, cropped by the row and faded out before the score, from
[`ClubWatermark`](../../src/components/player/ClubWatermark.tsx), the same
badge the [market](market.md#two-crests-and-they-mean-different-things) row
carries.

**The club is no longer spelled out** under the name. The crest says which club
at a size an 11px grey name never competed with, and printing both was the
badge and the caption for one picture — on a phone it was also the half of that
line that truncated. The name stays in the row's tooltip, for the reader a
badge does not reach.

Rank, portrait, name over position, score on the right —
deliberately the club page's *Punktesammler* row, because the same question in
a different scope should not look like a different kind of list. The second
line differs: there it is position and market value, here it is position and
**club**, since a competition-wide list is the one place where "who does he
play for" is not already answered by the surrounding screen.

### No ownership switch here

[Saison](season.md#the-ownership-switch) carries one above this same list —
*Alle Spieler* / *Vergeben* / *Frei* — and this page deliberately does not.

The filter can only mean what the badges mean, and here they mean **who fielded
him that weekend**: the fan-out reads the lineups as they stood on the selected
matchday. A control labelled *Frei* over that would make a claim about the
transfer market out of a fact about one afternoon's squads — and on an old
matchday it would be answering a question about a market that has moved on
since. On the season list the badge is current ownership outright — the
managers' own squads, no matchday in it — so *Frei* means what it says there
and the switch is offered there and nowhere else. The page passes no handler and
[`PlayerRankingTab`](../../src/components/ranking/PlayerRankingTab.tsx) draws no
control.

### Two sources, one list

Kickbase serves exactly one ranking and it is always the **current** matchday's.
So an earlier matchday is answered from
[pointcast](../pointcast.md#rankings) instead — the same static tree on GitHub
Pages that already serves the app's expected points, which since October 2026
also publishes a points ranking per matchday and for the season to date.

> Until then this was the app's own job: a committed `data/rankings/` tree,
> rebuilt by a script that read every player's performance history. Both are
> gone. The arithmetic was always pointcast's kind of work, and a repo is a bad
> place to keep a data set that has to be refreshed every weekend by hand.

| Selection | Source | Rows | Position chips |
| --------- | ------ | ---- | -------------- |
| The matchday being played | Kickbase, live | 25 | a request each |
| Any earlier matchday | pointcast | 100 | readings of one file |

[`usePlayerRanking`](../../src/api/hooks/usePlayerRanking.ts) is the seam, and
the only place in the app that knows there are two sources — everything
downstream of it sees one shape.

**The split is by time, not by preference.** Kickbase is the only source that
moves while matches are running; pointcast rebuilds once a night, so during a
matchday its newest file is last night's. The matchday in play therefore comes
from the API and everything settled from the files, which is the same rule as
before with a different store behind it.

**The row counts differ, and are left differing.** 25 is Kickbase's cap and no
parameter raises it; pointcast publishes 100 per list. Padding one list or
trimming the other would invent a consistency the data does not have, so a
footnote under the rows says which you are reading instead.

**A matchday with no file yet says so.** The run is nightly, so the matchday
that finished on Sunday evening can be in this state for a few hours, and a
competition pointcast does not cover never leaves it. It gets a sentence and a
way back to a matchday that does have one, not an error box with a retry that
cannot help.

### The faces come from the clubs

**Neither source pictures every row by itself**, and the two fail differently.
Kickbase's live list carries a `pim` per row and that path is current. The
pointcast files carry no image at all — they name players, they do not picture
them — and until 2026-12 the app answered that by guessing the CDN's id-keyed
pool, `pool/playersbig/{id}.png`.

**That pool is frozen.** Probed 2026-12-02 over the season's best hundred:
79 have a file, and of those 72 were last written in 2024, three in 2022 and
four in 2025 — nothing since. The hashed `pim` Kickbase serves for those same
hundred was re-cut in July–September 2026, all of it. So the Rangliste was
showing kits two to four seasons old, and old clubs for anyone who had moved,
while *Mein Team*, the market and the lineup — which all read `pim` — showed
this season's. That is the bug, and the helper that guessed those URLs is gone
from [`cdn.ts`](../../src/api/cdn.ts), whose doc comment had asserted the
opposite since 2026-10-03.

So the faces are filled in from the **clubs' own squads** instead:
`GET /v4/leagues/{leagueId}/teams/{teamId}/teamprofile` is every player of one
club with a current `pim`, and **eighteen of them cover the whole Bundesliga**
— the season's top 100 spans all eighteen, so there is no cheaper complete
answer. They are the same cache entries the [club page](team.md) fills.

**Only the clubs that are actually missing a face are asked.**
[`usePlayerPortraits`](../../src/api/hooks/usePlayerPortraits.ts) is handed the
clubs whose rows have no image, or whose image is itself a `pool/` path (some
`pim` values are), so the matchday being played costs **nothing extra** — the
live list already pictured itself — and only a pointcast list pays. A player no
club lists, one who left mid-season, keeps initials, which is the honest answer
the pool used to fake with a four-year-old photograph.

### The picker is the page heading

*2. Spieltag*, a chevron, the dates and the state — in the place the page title
used to be, on **both views**, with a rule under it doing the separating a
heading's whitespace used to.

The title was doing nothing the control below it was not already doing better:
**Spieltag** over a control reading **2. Spieltag** is the same word twice with
the useful half in the smaller type. The picker's own doc comment had claimed
since it was written that *the heading of the page is itself the control*; this
is that, finally drawn. It renders as an `h1` **wrapping** the trigger — a
heading is flow content and a button may only hold phrasing, so nesting them
the intuitive way is invalid markup and the accordion pattern is not.

`variant="heading"` also takes the tiles off the step arrows. Three bordered
boxes across the top of a page read as a toolbar; two ghost arrows either side
of a title read as a title.

> **There was a *Spieltag* | *Saison* toggle here** for a day, `?scope=season`
> onto the endpoint's `sorting=1`. It moved to
> [Saison](season.md#rangliste), where it is a sibling of the league table
> rather than a second scope bolted onto a screen built around one selected
> matchday. Same component, same chips, one parameter's difference — see
> [`PlayerRankingTab`](../../src/components/ranking/PlayerRankingTab.tsx),
> which is now shared between the two pages.

The top three carry the accent colour and nothing else does. A podium reads as
a podium without medal glyphs, and three tinted rows in twenty-five stay
legible where three icons would just be more to look at.

### Swipe to turn the matchday

**Drag the content sideways and the neighbouring matchday comes in under your
thumb** — left for the next one, right for the previous, on both views, Spiele and Rangliste alike.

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
on the tap, on the pick, or on the thumb lifting past the threshold. Waiting
the fifth of a second for the animation would make every arrow tap feel like a
dropped frame. The pager holds the page you are leaving in place while it
slides away, so the heading can be a turn ahead of the content without the
content jumping. During a drag that has not been released the heading still
reads the matchday you are on — nothing has been decided yet.

**Nothing is ever queued.** A tap that arrives while a slide is still running
finishes it where it stands and goes straight to the new matchday without
animating: somebody stepping through five matchdays is asking for the fifth,
not for five slides.

**The content follows the finger from the first millimetre.** That is the
point of it. A page that merely jumps to the next matchday on a completed
swipe is a feature nobody finds, because nothing on screen suggests the swipe
would do anything; a page that moves says *there is more this way* before you
have decided to go there. Past the halfway-ish mark (22% of the screen, never
less than 56px) the release lands on the new matchday; short of it the page
springs back. With nothing that way — matchday 1, matchday 34 — the drag
rubber-bands against the wall instead.

**What slides in is a real page, not a mock of one.** The pane either side is
[the same component](../../src/pages/MatchdayPage.tsx) as the one you are looking at,
mounted for its own matchday and running its own queries: a skeleton while
they load, the matchday itself the moment it is in cache. By the time the
gesture lands, the request is already in flight.

It is mounted **only once a drag has resolved to the horizontal axis**, so a
tap or a scroll fetches nothing, and it is `inert` while it slides — scenery,
not a second page of tap targets. A pane being dragged past does not poll for
live scores: that is for the matchday you land on, and the swipe may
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

### The owner badge is the point

`(ᴍ)` above is the **owning manager's avatar** — the same
[`OwnerBadge`](../../src/components/matchday/OwnerBadge.tsx) the
[match lineup](match-detail.md#ownership-is-the-point) uses, with the viewer's
own players taking the accent ring. Every badge is drawn at full opacity — a
player somebody owned but left out is told apart by its wording, not by a fade
that only made a 16px face harder to recognise.

That slot carried the player's **club crest** first, which was redundant on
sight: the club is already named on the line below. The manager's avatar turns
a list of strangers into a list about the league — *two of the top ten are
somebody's, and one of them is mine* — which is the only thing on the screen
that a Kickbase table does not already tell you.

**An unowned player gets nothing there**, not a crest fallback. A column that
held "either a club or a manager" would take a moment's reading to tell which,
where an empty slot reads instantly as *nobody has him*. The slot keeps its
width either way so the scores stay in a column. In most leagues most of the
twenty-five will be unowned, and that is exactly what makes the filled rows
worth looking at.

Ownership costs the league standings — one cached request, shared with every
page that names a manager — plus the
[matchday-lineup fan-out](../../src/api/hooks/useMatchdaySquad.ts), one request
per manager. The same fan-out the match lineup pays, sharing the same cache
entries, and it is scoped by the view: the component only exists while the
Rangliste is open, so nothing is asked for until it is.

### It costs one request

`/competitions/{cid}/players` returns the ranking **already sorted**, so this
view is a single small response. That is the only reason it is cheap enough to
sit behind a tab anyone might tap: per-player matchday points otherwise come
from [`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts), which
fans out one request per player and would have meant several hundred across
nine fixtures. It polls at the live rate while the matchday runs.

### Twenty-five is the API's number

Not a `.slice()` taken here. The endpoint returns exactly that many, and no
parameter raises the cap — `max`, `limit`, `start`, `count`, `size`, `top`,
`page`, `offset` and `n` were each probed and each answered the identical rows.
It holds for every position, which is why the footnote names the source rather
than the screen promising a count in the heading: the number is 25 or 100
depending on where the rows came from.

### The position chips are five lists — made two different ways

*Alle · TW · ABW · MF · ANG*, above the rows.

**Live, each chip is a request**, and has to be. `?position=` is the other
parameter the endpoint honours and the twenty-five cap applies to **each
filtered list separately**, so *ABW* is not the defenders out of the overall
twenty-five but the top twenty-five defenders — most of whom the *Alle* list
has no room for. Between them the chips reach **93 distinct players** where the
unfiltered call reaches 25. A `.filter()` over the rows already in hand would
have shown four or five names per position and called it a ranking.

**In the archive each chip is a filter**, for the mirror-image reason: the file
holds every player who scored that matchday, so there is no cap to get past and
four more fetches would buy nothing that is not already in memory.

Live, each chip is its own cache entry: one looked at once comes straight back,
and only the one on screen polls. Where the chips sit is deliberate either way:
**inside the ranking, above the rows they change** — not up beside the matchday
picker, which changes what the whole screen is about rather than which slice of
it you see.

**A short list is not a truncated one.** *TW* comes back with 18 rows on a live
nine-fixture matchday, because that is every keeper who played rather than a
slice of them. The archive says 18 there too, for the same reason and from a
different source.

The chip lives in the URL as `?pos=`, beside `?day=` and for the same reasons —
*2. Spieltag, Torwarte* is worth linking to, and it survives a refresh and a
trip to the fixtures and back. An unrecognised value falls back to *Alle*.

### The picker is on both views now

The endpoint takes a position but **no matchday at all** — `dayNumber`,
`matchId`, `mi` and six more spellings were each probed and each answered the
identical rows. While that was the whole story the picker was *hidden* on this
view: a control that visibly does nothing is worse than its absence, because it
would imply the list below had followed.

With [pointcast](../pointcast.md#rankings) behind it the control does
something, so it is the same [`MatchdayPicker`](../../src/components/MatchdayPicker.tsx)
on the same `?day=` as the fixtures — step a matchday and the ranking follows;
switch views and you keep the day you were on.

**The two views do not offer the same matchdays.** The fixtures exist for all
34; a ranking exists from kick-off onwards. So the Rangliste is handed a
schedule narrowed to the matchdays that have one — steps and drawer alike — and
a `?day=` pointing at an unplayed matchday falls back to the newest that does,
rather than drawing a picker whose label is not in its own list. Before the
season's first kick-off there is no picker at all, just a line saying so.

### The owner badge across matchdays

On a **past matchday it is historically correct**, which is worth saying
because nothing else on the screen is fetched per matchday: the fan-out reads
`teamcenter?dayNumber=`, the lineup *as it stood*, so a row from matchday 1
shows who fielded him on matchday 1.

It is the one thing on the screen that could quietly have been *now* instead of
*then*, which is why it is worth stating: the badge answers "who fielded him
that weekend", not "who owns him today".

The matchday number travels **with the list** (`day` on the response) rather
than being read off the season schedule, so the page shows the endpoint's own
answer to "which matchday is this" and a disagreement between the two would be
visible rather than silent.

## The score is the live one wherever there is one

The season fixture list carries goals as well (`t1g`/`t2g`), and it is cached
for an hour because it is the whole season. On a running match that would put an
hour-old number next to a pulsing dot. So the match's own payload wins, and the
fixture stays the fallback — which is exactly right the moment a match is over
and nothing can change, and it is all there is for the second before the live
answer lands.

## States

| State | Rendering |
| ----- | --------- |
| Schedule loading | Heading + `SkeletonList rows={9}` |
| Schedule error | `ErrorState` with retry |
| Matchday with no fixtures | `EmptyState` — the shape allows it, the API has not been seen to return it |
| Ranking loading | `SkeletonList rows={10}` |
| Ranking, nobody has scored yet | `EmptyState` — what an upcoming matchday looks like before kick-off |
| Ranking, a past matchday picked | `EmptyState` naming the current matchday, with a tap to switch to it |

Live scores arriving late never block the rows: a match renders with the
fixture's own score and refreshes in place, which is what keeps a live page from
flashing a skeleton every minute.

## Possible extensions

- **The league's players on a fixture row.** A count of how many owned players
  are involved in each match would say where a matchday is going to be decided
  before you tap in. It needs the ownership fan-out the
  [detail page](match-detail.md#ownership-is-the-point) does per match, which is
  too much for nine of them at once — unless a bulk ownership source turns up.
- **A team page** behind each crest, which the `TODO` in
  [`litbase.specs.md`](../../litbase.specs.md) already names.
