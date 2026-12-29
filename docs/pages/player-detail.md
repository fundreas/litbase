# Player detail

One player, in four views — five with [LigaInsider's news](#news).

```
/leagues/:leagueId/players/:playerId              → Details
/leagues/:leagueId/players/:playerId/performance  → Leistung
/leagues/:leagueId/players/:playerId/market       → Markt
/leagues/:leagueId/players/:playerId/transfers    → Transfers
/leagues/:leagueId/players/:playerId/news         → News, where there is any
```

Five routes, one component
([`PlayerDetailPage`](../../src/pages/PlayerDetailPage.tsx)), with the active
view read out of the URL — the same arrangement as
[Squad](squad.md) and [Duel detail](duel-detail.md), and for the same reasons:
every view is linkable, survives a refresh, and opens in a new tab on a middle
click.

Reached by tapping a row on the **Kader** tab of the squad page. There is **no
in-page back link**: the browser's own back is a system gesture on a phone and
a hardware button on Android, and an in-page chevron duplicated it while
spending the first line of a small screen.

## Why this page has a bottom bar

[Navigation](../routing-and-layout.md#navigation) explains why the *global*
bottom bar was removed: it duplicated the drawer and ate a row of height on
every screen, including the pitch that needs it most.

None of that applies here. This bar is not navigation between pages but between
four views of one player; it exists only while this page is open; and the page
is a long scroll under a thumb, which is exactly where a docked control belongs.
The [squad page](squad.md#the-bottom-bar) docks one on the same terms, and both
use [`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx).

It is `sticky`, not `fixed`. Fixed positions against the viewport and would lie
across the sidebar at `lg` and up, where the content is a column in the middle
of the screen. Sticky keeps the bar inside that column and still rides the
bottom of the viewport while the page scrolls.

## Requests

Five, all keyed under `qk.playerDetail(leagueId, playerId)` so one
`invalidateQueries` drops the whole page — which is exactly what every write on
the [seller panel](#what-the-owner-can-do) does. Four of them are gated on the
tab that needs them.

| Endpoint | Fetched | Carries |
| -------- | ------- | ------- |
| `/v4/leagues/{lid}/players/{pid}` | always | Profile, season totals, availability, lineup probability, **owner id** |
| `/v4/leagues/{lid}/players/{pid}/performance` | Details + Leistung | Every season, every fixture |
| `/v4/leagues/{lid}/players/{pid}/marketvalue/365` | everywhere but Leistung | A year of daily values, purchase price, profit/loss |
| `/v4/leagues/{lid}/players/{pid}/transferHistory` | when owned, and on Transfers | Every hand the player has passed through, all seasons — [cut to this one](#the-season-cut-and-why-it-is-1-july) in the mapping |
| `/v4/leagues/{lid}/players/{pid}/transfers` | on Transfers, **for one's own player** | Whether he is listed, at what, and the bids standing on him — polled at 30 s while a listing stands |
| `/v4/leagues/{lid}/market` | shared — the shell polls it on every page | The listing on **somebody else's** player, the viewer's bid on it and his team value, for the [buyer's panel](#what-a-buyer-can-do). Costs this page nothing |
| `/v4/leagues/{lid}/overview` | on Transfers | `upe`, whether this league allows bidding under the market value. Ten minutes, shared with the events page |
| `/v4/leagues/{lid}/playercenter/{pid}?dayNumber=&seasonId=` | on opening a [match breakdown](#the-match-breakdown) | Every scoring action of one match, and what each was worth |
| `/v4/live/eventtypes` | with the first breakdown | Names for all 621 event types. One shared entry, cached for a day |
| `/v4/leagues/{lid}/scoutedplayers` | always | The ids on the viewer's [scout list](#the-scout-toggle), for the toggle in the header. Keyed under the **league**, not the page, and shared with the [market](market.md#the-scout-mark) |

One more request is **not** Kickbase's and not keyed under the page:
`https://fundreas.github.io/litbase-foresight/data/{pid}.json`, the
[market-value forecast](#the-forecast-on-top), fetched on the Markt tab only
and keyed by *competition* rather than league.

The performance history is the page's largest response — a twelve-season career
runs to about 110 kB uncompressed — and Details needs it for three things: the
[current-matchday strip](#current-matchday-strip), the points and minutes on
the Spiele rows, and the appearance count. The two tabs that use none of it,
Markt and Transfers, go without.

The market values are the opposite case: **three tabs want them**, because a
fee only means something next to what the player was worth the day it was paid.
One cache entry serves the chart, the owner panel and every row of the
transfer list.

The profile is the **same query key the squad page already fills** for its
lineup-probability badges (`useStartProbabilities`) and injury tooltips
(`useStatusReasons`), so arriving from a squad row usually costs no request at
all. The header renders the moment it lands, so switching tabs never blanks the
page — only the panel below waits.

### League-scoped, not competition-scoped

`/v4/competitions/{cid}/players/{pid}` returns a byte-identical body **minus
`oui`**, the owning manager. Everything on this page except ownership could
come from either; the league spelling is used throughout so one cache key
covers the lot. (The competition spelling needs no league membership, which
makes it the one to probe with.)

## Header

Shared by all four tabs, so a market chart is never a chart of nobody.

The **club is a 56 px crest at the far right, with no name beside it**. A
Bundesliga crest is the most recognisable thing about a club and at that size is
read faster than its name, so spelling the name out next to it spent a line of a
phone-width header saying the same thing twice. The name survives as the
image's `alt` and as the initials the fallback draws when the crest fails to
load. (It used to ride at the end of a 12 px meta row in the same grey as
everything else, which for a page whose whole subject is one footballer made his
club the quietest thing on it; the crest-only treatment is the other end of that
correction.)

The **position is the abbreviation** — `MF`, not `Mittelfeldspieler` — in a chip
on the given-name line, `POSITION_LABEL` being the form every squad row and pitch
tile already uses. The spelled-out name was long enough to push the given name
off a phone-width line; it stays as the chip's `title`.

### The scout toggle

At the end of the chip line under the name, pushed to the far right beside
[*Vergleichen*](#the-compare-chip): *Scouten*, or *Gescoutet* with the
binoculars filled in once he is on the list. It is the only **write** in the
app that happens on a bare tap — see
[the scout list](../api/players.md#the-scout-list) for the two verbs behind
it.

**No dialog, because there is nothing to confirm.** Every other Kickbase write
the app makes moves money: bidding, listing, selling back. A scout mark costs
nothing, is invisible to the rest of the league, and is undone by tapping the
same chip again, so a confirmation step would be ceremony around a bookmark.

**In the header rather than on a tab.** Marking a player is a judgement about
the whole of him, made as readily off his market chart as off his points — a
control that disappeared when the tab changed would be hunted for. It is also
why the chip line is now rendered on every player, where it used to appear only
when there was a warning or a probability to show: the row below the name has a
fixed meaning, *what is true of him and what you can do about him from here*,
with the statements at the left and the actions at the right.

**It says its state in words**, where the mark on a market row is a bare glyph.
A glyph is only unambiguous once you have been told what it means, and this is
where that is learned; a control that changes state on a tap should also say
which state it is in rather than leaving it to be inferred from a tint.
`aria-pressed` carries the same thing to a screen reader, which is what lets one
chip do the work of two buttons.

**It waits for the list before claiming he is not on it.** Until the scout list
lands, *nicht gescoutet* would be a guess, and a guess that is acted on sends
the wrong verb — so the chip is disabled while that query is in flight. A list
that fails to load leaves it usable: adding is what the control is for, and a
`POST` on an already-marked player is a no-op (probed).

**A write in flight does not disable it.** The chip has already flipped —
[`useIsScouted`](../../src/api/hooks/useScoutedPlayers.ts) counts a pending
mark as made — and tapping straight back is a thing a thumb is allowed to do.

**A refused write is said out loud**, in one line of `negative` beside the chip.
The star is the whole feedback of this control, so rolling it back silently
would read as a tap that missed.

The mark is instant either way — a removal is written straight into the cached
list, an add rides on the pending mutation — and the old state comes back if
the server refuses. See
[`useScoutPlayer`](../../src/api/hooks/useScoutedPlayers.ts) and
[the API layer](../api-layer.md#query-hooks). A toggle that waits a round trip to
fill in feels broken on a phone.

**Where the list itself is read** is the market page's
[*Scouting* view](market.md#the-scout-list--scouting), which is the same query
entry drawn as rows.

### The compare chip

**Vergleichen**, immediately left of the scout toggle and the same size and
weight: a link to the [comparison](player-compare.md) with this player fixed
as A, which opens on its picker so the second player can be chosen from his
own squad, the market, a rival, a club or a name search.

It is in the header for the reason the scout toggle is — wanting to measure a
player against another one is a judgement about the whole of him, not about the
tab in front of you — and so it is reachable from all four tabs. The two
controls are deliberately of equal weight: neither is *the* thing to do with a
player, and a primary button beside a chip would have said otherwise.

A real `Link`, not a handler that navigates, so middle-click and *open in new
tab* work and the destination shows on hover; and an ordinary push rather than
a `replace`, because the comparison is a page of its own and a back press
belongs on this player. The market's own door into the same page does replace
— see [the bid dialog](market.md#the-bid-dialog).

### The lineup poster

The probability chip is rendered **on the Details tab only**. It is a statement
about the *next* matchday, and above a career points history or a market-value
chart — both of them about what has already happened — it read as one more
number on the page rather than the thing it is. Details is where someone goes to
ask "does he play?", so that is where the poster stays a tap away.

The **probability chip opens the projected starting eleven** for the player's
club, full screen — Ligainsider's poster and
[pointcast's own prediction](../pointcast.md) side by side, the same dialog and
the same pair the [club page](team.md#the-projected-eleven) draws.

`plpim` is a 1280×1809 poster of the whole team, not a per-player icon: every
player at a club carries the identical hash — verified live, Kimmich and
Musiala return the same file and four other clubs return four different ones —
and `GET /v4/base/predictions/teams/{cid}` serves the same hashes keyed by
`tid`. An earlier attempt to use it as a corner badge on a portrait therefore
put the same unreadable thumbnail on all 25 players at a club, and was
rightly dropped. At full size it is a different proposition: the projected XI
with a tier badge beside every name — including the `prob` this very chip
displays, which is read off that poster. So the chip is the way in, and the
poster gets the whole screen.

**Fit, then zoom.** It opens fit to the screen so the shape of the formation
reads first; tapping the image switches to natural width inside a scroll
container. That second step is what makes the names legible on a phone — 1280 px
of poster in a 390 px viewport is a third of a pixel per pixel, and no amount of
`object-contain` fixes it. Native pinch-zoom still works on top, and the zoom
resets on close so reopening never drops you into the middle of a poster with no
idea where you are.

**The image is the only control.** A zoom button in the bar said the same thing
twice on a screen holding exactly one tappable object: the cursor already turns
to a magnifier on a pointer device, and on a touch screen a full-bleed photo is
something people pinch and tap without being asked.

The dialog is `fixed inset-0` rather than the app's usual centred card: it is
one large image and nothing else, and a padded panel would spend the width that
is the entire point.

**The chip is a button when there is something to open** — the poster, the
predicted eleven, or both.

It hung on the poster alone at first, and that is a thinner thread than it
looks: `plpim` is absent for an account without Membership, in the off-season,
and for a club nobody has assessed — all normal, none an error — and on each of
those the chip quietly stopped being tappable with nothing to say why.
pointcast publishes an eleven for every club with a fixture ahead of it, so the
way in now survives a missing poster, and a club with both shows them beside
each other.

The prediction is fetched for the player's **next fixture** — the first on his
profile that has not kicked off — on the Details tab only, and it is the same
cache entry the club page fills, so a reader arriving from there pays nothing.
Where there is genuinely neither projection the chip is the static label it
always was, rather than a button onto an empty screen.

### Current matchday strip

Under the identity, and **only while the matchday is actually being played**.
It answers three questions with one strip: has he played, is he playing, and if
not yet — when.

"Being played" is the schedule's own reading — `matchdayState` is `live`: the
first kick-off of the matchday has passed and not every fixture reports
finished. Between matchdays the strip would be a permanent line in the header
saying nothing the Spiele card does not already say. His own club may kick off
later that weekend, which is why all three states below stay reachable while
the matchday is live. The matchday list is the same cache entry the squad page
fills, so the check costs no request.

The fixture itself is the profile's `mdsum` entry with `cur: true`.

| State | Left | Right |
| ----- | ---- | ----- |
| Upcoming | `Sa, 5. Sep. · 18:30` | the matchday number |
| Running | pulsing dot, *Läuft*, accent-tinted card | points so far |
| Finished | the role marks (`S11`, →, ←) plus minutes and event badges | points |

**"Läuft" is inferred from the clock, not reported.** No observed field
distinguishes a match in progress: fixtures carry `mdst`, and only `0` (not
played) and `2` (finished) have ever been seen. Kick-off having passed on an
unfinished fixture is what live means here — the same reading `fixtureState`
uses across the app, which was widened to accept a `PlayerMatch` rather than
gaining a near-identical twin. There is no live *minute* either: Kickbase
serves minutes played only once the match is over, so a running match shows its
points and stays quiet about the clock.

The fixture comes from the profile, so the strip appears with the rest of the
header; the points and minutes inside it fill in when the performance request
lands.

## Details tab

| Block | Source |
| ----- | ------ |
| Status notice | `stxt` — German prose from Kickbase, rendered verbatim |
| Marktwert card | `mv` with `tfhmvt` beneath it |
| Punkte card | `tp` with `ap` beneath it |
| Manager | `transferHistory` + `marketvalue/365` — see [Ownership](#ownership) |
| Saisonstatistik | `sec` (÷60), `g`, `a`, `y`, `r`, `cs`, plus appearances in the header |
| Spiele | the days `mdsum` names, rendered as full match rows |
| News auf LigaInsider | **only without a proxy** — a link out to his ligainsider page; with one, the [News tab](#news) replaces it |

**Spiele are the same rows as the Leistung tab.**
[`PlayerMatchRow`](../../src/components/player/PlayerMatchRow.tsx) is shared, so
a match never looks like a different kind of thing depending on which tab you
found it on — and the played ones carry points, minutes, role and event badges
rather than just a scoreline. `mdsum` says *which* fixtures ("around now": the
one just played and the next two) and the season's performance list supplies
the detail, matched by matchday. The card is a skeleton until that lands, not a
list that grows numbers a second later. A day the performance list has no entry
for falls back to a fixture-only row of the same shape.

The first two are **one card each, not two tiles**. A market value and its
24-hour move are one fact read two ways, as are a points total and its average;
splitting each pair across two bordered boxes made a row of four containers
that all looked equally important and left the reader pairing them up by eye.
The derived number sits below the thing it derives from, and only it takes the
green/red. `MarketValueCard` is shared with the Markt tab so the two lead with
the same widget.

**Zeroed counters are omitted by the API, not sent as `0`.** A player who has
not featured this season carries no `tp`, `ap`, `sec`, `g`, `a`, `y`, `r` or
`cs` at all, while one who has carries all of them including the zeroes. Every
one is optional in the DTO and defaulted in the mapper.

`pes` sits with the goalkeeper fields and is **not rendered**: the name says
"penalties scored", the company it keeps says "saved", and every player in the
probe had `0` because the season was one matchday old. The confirmed half of
that — a saved penalty — shows up as a per-match event instead.

**The last row leaves the app, and only where the app has nothing better.**
Injuries, line-up hints and transfer talk are written up on
[ligainsider.de](../ligainsider.md); the row opens the player's page there in a
new tab. Where a proxy in front of that site is configured it is **not rendered
at all** — the [News tab](#news) is the way there, and its heading links on to
the same page, so a row here would be a third copy of one idea. It is also
absent for a player the link table does not know, rather than present and
apologetic.

## News

**LigaInsider's news about this player, inside the app** — the headlines from
his own page there, each opening the piece on ligainsider.de in a new tab.

The tab exists only where `VITE_LIGAINSIDER_BASE_URL` names a proxy *and* the
link table knows this player; where it does not, the route redirects to Details
the way `teams/:teamId/live` redirects outside a running match, so the URL is a
dead end exactly where the tab is missing. Both conditions are one answer from
[`useLigainsiderTarget`](../../src/api/hooks/useLigainsiderNews.ts), so the tab
in the bar, the page and the link-out row on Details can never disagree about
which of the two the reader gets.

Each row is the title, then the category and the timestamp LigaInsider printed
(`03.12.2026 - 10:48`, German local time, as given), with the comment count at
the end. *Ältere News laden* follows the site's own pagination.

**The card's heading is the way out**: *News zu Michael Olise* is itself a link
to his page on ligainsider.de, in a new tab, with the app's external-link
arrow. It is the one part of the view on screen whatever the list is doing, so
loading, empty and error states all keep it — which is what the whole thing
falls back to.

**It costs the page nothing else.** The tab fetches no Kickbase payload at all
— not the performance history, not the market values — and the HTML it does
fetch goes through a bare `fetch`, never the axios client, so the reader's
bearer token is not sent to a third party. Held five minutes. The markup it
reads, and how it is parsed, is [ligainsider](../ligainsider.md).

## Leistung tab

A season picker over a list of every fixture the player's club played that
season, whether or not they took part in it.

The picker is the header itself, following
[`MatchdayPicker`](../../src/components/MatchdayPicker.tsx) — the thing
you are looking at is the thing you tap. Seasons come back **oldest first** and
are reversed, so it opens on the running season.

Each row: matchday, home/away, opponent crest and name, result and W/D/L chip,
the player's role, minutes, event badges, and points.

Points read `–`, never `0`, for a match the player took no part in. `0` would
claim they were on the pitch and scored nothing, which is a different — and
much worse — thing to be told about your striker.

### The matches still to come

A season list is not only a record: the fixtures below today are the ones a
reader can still act on, and they carry two things of their own.

**A figure where the dash was.** What he is expected to score in that
fixture — the reader's own guess if he has made one, the model's
[prediction](squad.md#woher-die-prognose-kommt) otherwise — as the same chip
every Kader draws, accent green for his and orange for the model's.

**A tap enters it** — one step further along than it used to. An upcoming row
opens [the breakdown](#the-match-breakdown), the same sheet a played row opens,
on the one line it can honestly show for a match that has not begun; the **⌖**
in that sheet's header is what opens the
[expected-points dialog](squad.md#where-it-is-entered). It went through this
page's own `#expected:<matchday>` hash until the guess moved into the
breakdown, and this page keeps its part of why the feature belongs here: it is
the only screen in the app that shows one player's whole run of fixtures, so a
run of three away trips can still be priced in one sitting.

| Row | Tap opens | Why |
| --- | --------- | --- |
| Played | [the breakdown](#the-match-breakdown) | The actions behind the number |
| Still to come | the breakdown, and the **⌖** in it | There are no actions yet; there is a decision |
| Sat out, finished | nothing | Neither applies |

**The model reaches exactly one row.** The pointcast publishes the *coming*
matchday and nothing beyond it, so the request is made for the player's next
fixture — if that is the published matchday a prediction comes back, and
otherwise it is a 404 and the rows keep whatever the reader entered himself.
One request, into the same cache entry every squad screen reads. Guesses, by
contrast, come from `localStorage` for every matchday at once, which is why a
row three weeks out can carry one.

Only the **running season** gets either. Guesses are filed under a matchday
number with no season beside it, so a 2019 matchday 3 is this season's matchday
3 as far as the store is concerned — and an archived season's rows are all
finished anyway.

### The match breakdown

**Tapping a match he played opens every scoring action Kickbase credited him
with in it**, and what each was worth —
[`PlayerMatchEventsDialog`](../../src/components/player/PlayerMatchEventsDialog.tsx).

This is the one number on the page that could never be explained. A defender's
239 is arrived at through a hundred and eleven small things — a pass into the
final third, a possession lost, a goal conceded, and once in a while the goal
itself — and none of them were anywhere in the app. Kickbase serves the lot:
`events[]` on the [player centre](../api/players.md#get-v4leaguesleagueidplayercenterplayerid),
per action and per minute, named through the
[event-type catalogue](../api/matches.md#get-v4liveeventtypes).

```
┌──────────────────────────────────────────┐
│ (face)  Guerreiro          238 Punkte →  │  the header, a link to the player
│         ✈ (crest) Leipzig 1:3 · 2. Sp[✗] │
├──────────────────────────────────────────┤
│   0′  Startelf                       +5  │
│   1′  Geklärt (außerhalb 16er)       +3  │  scrolls
│   3′  Ballverlust                    −1  │
│       Tor kassiert                   −5  │  ← minute printed once per moment
│   5′  Pass gegn. Hälfte              +1  │
│  94′  Tor (ABW)                    +100  │
│  96′  Spiel verloren                −15  │
│       Minutenbonus                  +10  │
├──────────────────────────────────────────┤
│  3 Korrekturen während des Spiels …      │
└──────────────────────────────────────────┘
```

**The names arrive in German**, and for free: the catalogue is localised from
the `Accept-Language` the [client](../../src/api/client.ts) already sends, so
`4240` is *Ballverlust* here and *Possession lost* to an English client. Nothing
in the app translates anything — worth knowing before someone starts a lookup
table.

**It adds up, exactly.** The rows sum to the total in the header — 111 rows
against a stated 239, checked — which is what makes it worth drawing rather
than a selection of highlights. Getting there takes three rules, all in
[`toPlayerMatchBreakdown`](../../src/api/hooks/usePlayerMatchEvents.ts):

1. **Reversals are netted out.** Kickbase re-scores by *appending a correction*
   rather than editing, so a raw breakdown says *Ball intercepted +5* and *Ball
   intercepted −5* a line apart — its revision history, not an account of the
   match. Pairs are dropped **only when they negate exactly**, which is what
   keeps the total provably unchanged; the footnote says how many went.
   Takebacks decided **after the whistle** are the exception — see
   [below](#corrections-after-the-whistle-are-one-row).
2. **Zero-point entries go.** All eight in the probed match were the fixture's
   own structure — kick-off, the halves, added time, full time, and whether he
   started or sat on the bench. The row that opened the dialog already says how
   he played.
3. **Latest first.** The payload's own order is by `ei` descending, which is
   neither chronological nor anything else useful — minutes ran 1, 1, 1, 70, 96
   in the first five entries. So it is sorted, newest at the top, ties broken on
   `ei` for stability.

   It ran forwards until 2026-09-20, on the reasoning that a match read
   afterwards is a report and a report runs chronologically. True of the match,
   false of the *question*: the dialog is opened off a number that just moved,
   and the action that moved it was the last one — at the bottom of a hundred
   rows, behind a scroll. Reading up recovers the afternoon in order; nothing
   recovers a cheap glance at the most recent action.

**The minute is printed only when it changes**, so a burst of actions in one
minute reads as a single moment rather than five rows restating `45′`. That is
what makes a hundred rows scannable: the gutter becomes a timeline instead of a
repeated number.

#### Full-time awards come out of the timeline

Two rows on the probed fixture — *Minuten gespielt +10*, *Spiel verloren −15* —
sit in a block of their own under **Nach Schlusspfiff**, above the match.

They were the top two rows of the timeline until 2026-09-20, above a 94th-minute
goal worth a hundred points. **Not a sorting bug**: their `mt` is `96`, the
whistle, so a newest-first list was putting them exactly where they belonged and
the list was the wrong shape for them. They are not *late* events, they are *not
events* — they are the match's own accounting — and the fix is to stop
pretending they have a minute at all. With them lifted out, the timeline leads
with the goal.

What identifies them is [`att: 2`](../api/players.md#the-events-array), the
attribution phase. Which award it is comes from `eti` and **never from the
name**: the catalogue is localised and it moves — every one of these titles was
German a month before it was probed and is English now. `4270` is stable,
*"Played Minutes Bonus"* is not.

| `eti` | Award | Icon | Observed |
| --- | --- | --- | --- |
| `4270` | Minuten gespielt | `Timer` | +10 ✔ |
| `4267` | Spiel verloren | `ThumbsDown` | −15 ✔ |
| `4264` | Spiel gewonnen | `Trophy` | **catalogue only, never seen** (**?**) |

**The set is treated as open.** No probed match was won, and a clean-sheet award
is a plausible fourth member that has not been seen either. Anything else
arriving with `att: 2` is drawn from the catalogue's own name with no icon — a
row that still tells the truth — rather than being dropped or forced into one of
these three.

The block has **no minute gutter**; the column that would hold it holds the
icon, which is the same width and says something true. Everything else is the
timeline's — the name, the figure, the weight rule, the tabular column — so it
reads as part of the same list rather than a second design. The order is fixed
in code, playing time then result, not the payload's: two rows read as a header
block only if they read the same way every time.

It is **mounted only when there is something in it.** A match in progress has no
awards yet, and an empty block with a rule under it is furniture describing
nothing.

#### Corrections after the whistle are one row

Everything Kickbase decides **after the final whistle** (`att: 3`) is summed
into a single **Nachträgliche Korrektur(en)** row, the last of the *Nach
Schlusspfiff* block — which is where Kickbase's own app puts it, and the answer
to *what changed after the game*. On the probed match that is four entries
(+5, +3, −1, −5) and a row reading **+2**.

Those entries are not in the timeline, and a takeback among them does **not**
net out the action it cancels: the *+1* and *+5* of the first minute stay where
the match put them, and the row is what undoes them. So the rows still sum to
the header total. A net of zero gets no row.

Taking them out of the list is an option on the mapper (`rollUpCorrections`),
set only by the dialog; 3. Halbzeit and Saison-Wrapped read the same mapper
without it and keep their lists as they were. The net figure itself is always
reported, which is what 3. Halbzeit's *Das Nachspiel* sums.

**?** That `att: 3` means *after the whistle* exactly rests on four entries of
one match — see [the API page](../api/players.md).

#### Credits decided during the match stay in the timeline, marked

`att: 1` is decided during the match, and it would be easy to lift those out
too. They belong where they are: **their minute is genuine** — a Shot Assist at
27′ granted at half time — and *credited later* is a different claim from
*happened later*.

Of the probed match's six, three were takebacks and are gone with their
partners, counted in the footnote (*… Korrekturen während des Spiels
herausgerechnet*). What survives gets a `RefreshCcw` in the minute gutter beside
its minute, plus a spoken *(nachträglich gutgeschrieben)* for a reader the glyph
says nothing to.

#### The halves are divided

Ninety minutes is a long list to read as one run, and the halves are the
division a reader already has in their head: *what did he do after the break* is
a question about a football match in a way that *what did he do in rows 40 to
80* is not. So **2. Halbzeit** and **1. Halbzeit** each get a rule, rather than
one label between them — a list that only reaches one half still says which.

The boundary comes from `mt`, not from the fixture's own half markers. The
markers exist (`ke` 11 and 12) but are dropped before the list is built, being
worth `p: 0`, and on the probed payload their own minutes disagree: `ke: 12`
carries `mt: 45` and `ke: 11` carries `mt: 48`, which cannot both be the
interval. The actions' minutes are consistent and every one of them falls on the
side of 45 it should. **?** First-half stoppage is folded into `45` there rather
than running to 45+3; a payload reporting `46` for it would put that row under
the wrong rule, and none has been seen.

#### The event filter, and the two thresholds

A toggle in the dialog's header, left of the ✗ — the `Astroid` glyph, always
the same glyph, with its **colour** as the state:

| | Shows | |
| --- | --- | --- |
| accent | **≥ 5 points** either way | his afternoon, ~20 rows |
| muted | everything | the complete record, ~100 rows |

It starts **filtered**, and it acts on the **timeline only**. The full-time
awards above are a two-row fixed block, not part of the hundred rows the filter
exists to thin, so the hidden count and the "would this do anything" test are
both computed over the in-match rows alone.

The unfiltered state swapped the mark for a plain `Circle` for part of
2026-09-20. A control whose *shape* changes reads as two different buttons
rather than one button in two states, which is the wrong thing to say about a
toggle sitting in a header nobody is looking at.

**Two numbers, two jobs.** Five decides what is on the page; ten decides what
the page points at.

- **Five is the filter.** Below it is the texture of a football match — the
  passes, duels, interceptions and fouls a midfielder accrues sixty of, each
  meaningless alone and collectively most of a hundred-row list. Five and up is
  his afternoon in about twenty rows: the duels won, the chances created, the
  ball lost in his own half.
- **Ten is the emphasis.** Ten is where Kickbase's own scale changes character —
  at ten and above the entries are *events* rather than texture: the goal, the
  assist, the penalty, the card, the goal conceded. Those rows are set in heavy
  type, the name bold and the figure extra-bold, **at both settings of the
  filter**, so the goal is findable whether or not the passes are on screen.

Both compare the **absolute** value, so a −18 is as big as a +18. Filtering for
what mattered is not a request to be shown only good news, and the worst thing
that happened to a player is the row most likely to explain his afternoon.

Ten was the filter's own threshold first, and briefly the top of a three-way
cycle (everything · five · ten). It did not earn a setting: a bar that high
leaves four rows and sometimes none at all — a midfielder can have a good
afternoon with nothing in it above ten — and hiding at ten threw away the
context that makes the ten mean anything. Emphasis keeps the context and still
lets the eye land, and it costs no setting.

Four details keep it honest:

- **Default on is an opinion, and the deliberate one.** A filter that starts off
  is a feature; a filter that starts on says what the list is for. This one is
  opened off a number that needs explaining, not to be read end to end. One tap
  restores the whole record, unchanged underneath.
- **It is outside the scroll area**, which is the half of its placement that is
  not taste. It is the one control that can explain an empty list, and inside
  the list it would scroll away from the emptiness it caused — gone within a
  flick of a hundred rows. It was a labelled chip in a band of its own between
  the header and the list until 2026-09-20; the band cost a row and a half of a
  sheet that is mostly list, on the screen size that can least spare it.
- **An icon owes back the words it dropped.** `title` and `aria-label` carry the
  setting's name *and* the count it is hiding — *Ab 5 Punkten · 71
  ausgeblendet*. `aria-pressed` carries the state, which colour alone cannot;
  it came off while the control was a three-way cycle, where a
  pressed/not-pressed state would have said nothing true about a middle setting,
  and went back on with the second state.
- **Colour is the only visual carrier**, which is a thing to be careful with and
  is carried here by three others: `aria-pressed` and the accessible name say it
  outright, and the list underneath visibly grows or shrinks on the tap. The
  feedback is the content — the strongest signal on the screen and the one the
  reader is actually watching.
- **It is not drawn when it would do nothing.** A match whose every action
  clears five gets no toggle. And when the filter empties a list that had rows —
  a player whose whole afternoon was below the bar — the list says *that*,
  naming the threshold and the count, rather than repeating the "no scoring
  actions" message, which would be a lie the reader has no way to catch. That is
  the one moment the figure is load-bearing, and it is on screen rather than in
  a tooltip.

The minute gutter stays quiet throughout — a timeline with some of its minutes
shouted is a worse timeline — and the figures are tabular (`nums`), so a row
going heavy does not shift the column.

**The header is the player.** His face, his name, his total — because that is
whose sheet this is. It used to lead with the opponent's crest and name, which
read as a dialog about the *match*: opened from a pitch of twenty-two portraits,
where every card on screen belongs to the same fixture, the one thing it needed
to confirm was *which man you tapped*, and that was the one thing it did not
say. The match is still there, as the line underneath — venue, crest, opponent,
score, matchday — which is where a qualifier belongs. The ✗ sits beside the
header rather than inside, so one target navigates and the other closes.

**One link, and it is whichever direction the reader has not already got.**
From a pitch the header is a link to **his page**: the match is the screen
underneath, and the obvious next question is who he is and what he has been
doing all season. From the player's own page that is reversed — the header
would lead to the page it is sitting on — so the header goes quiet and the
**match line** takes the target instead.

That second case is **only offered for the running season.** The match page
resolves a fixture from the current season's list, so a 2019 match id lands on
its "not found" state; an archived season's line is not a link at all rather
than one that looks tappable and dead-ends. The header's own link to his page
has no such limit, because his page is his page in any season.

**The archive is reachable even so**, which is the find that made this worth
building: `?seasonId=` alongside `dayNumber` serves any season the player has
appeared in, back to 2017/2018 in the squad probed. So a breakdown opens on a
2018 fixture as readily as on last Saturday's.

**Every row but one he sat out.** A finished match he took no part in has
nothing but the match's own structure, so a tappable row there would promise a
list and deliver an empty state. A fixture still to come has no actions either
and *is* tappable — see below, where that empty state has a job. A substitute
who came on and never touched the score is the third real empty case, and says
so in words.

The same rows appear on the [Details tab](#details-tab)'s *Spiele* card and
behave identically there, because they are the same component and a match should
not be a different kind of thing depending on the tab it was found on.

**And the dialog is now shared with four pitches.** Tapping a portrait — or a
bench row — on [duel detail](duel-detail.md#the-action-breakdown), the
[match lineup](match-detail.md#the-action-breakdown), a
[manager's lineup](manager-detail.md#aufstellung) or the
[squad's live view](squad.md#live-tab) opens the same breakdown of the same
endpoint. What differs is only which half of the header is the link, and it is
whatever the screen has not already answered:

| Opened from | The link is | Because |
| ----------- | ----------- | ------- |
| Player page | the **match line** | you are on the man; the fixture is the unknown |
| Any pitch | the **header**, to the player | the match is the screen you are standing on |

#### And before kick-off, where the guess is entered

A match that has not begun has nothing to explain, so the body is one line —
*Das Spiel hat noch nicht begonnen.* What the header has instead is a **⌖**,
which opens the
[expected-points dialog](squad.md#where-it-is-entered) for this player on this
matchday.

```
┌───────────────────────────────────────────┐
│ (face) Musiala             – Punkte  ⌖  ✗ │  ← ⌖ opens the guess
│        ✈ (BVB) · 12. Spieltag   ⌖120      │
├───────────────────────────────────────────┤
│       Das Spiel hat noch nicht begonnen.   │
└───────────────────────────────────────────┘
```

**Why here.** A guess is about one player in one match. This sheet already *is*
one player in one match, already knows the matchday, and already prints the
reader's guess and the model's prediction on the line under the name — so
putting the way in beside them makes those three figures one screen. It was
reached from the fixture crest at the end of a Kader row until 2026-10-22; that
crest is about the *schedule*, and it now carries
[two opponents and a tap that shows five](squad.md#the-fixture-track--two-deep-five-on-a-tap).

**When the ⌖ is drawn**: the match has not kicked off, and the season is the
running one. After kick-off the question has started answering itself; an
archived season has no guess to file at all, because guesses are keyed by
matchday with no season beside them.

It is **lit accent when a guess is already stored** and muted when the field
would open empty — the same rule, and the same 36px square, as the
[event filter](#the-event-filter-and-the-two-thresholds) beside it. The two can
share that square because they never appear together: a match with no actions
in it has nothing to filter.

**It opens over this sheet rather than instead of it.** Radix nests dialogs, so
the guess is the dismissable layer on top and Escape or a tap outside closes it
and leaves the breakdown standing behind — the match the guess is about is
still on screen. The nested dialog is plain `useState` rather than a second
hash: one hash inside another has to be unwound in the right order to get back.

**What it is handed.** `playerId`, `playerName` and the matchday come from the
sheet's own props. The fixture is rebuilt from
[`BreakdownFixture`](../../src/api/hooks/usePlayerMatchEvents.ts), which gained
`opponentId` and `opponentSymbol` for the purpose — the dialog's summary line
links to the opponent's club page and needs the id. The season average and
total ride down as optional props from the two callers that know them (this
page's two tabs); a pitch knows neither, and the dialog drops its calibration
line rather than inventing one.

### The season picker

The header is the control, as on the [Matchcenter](matchcenter.md#the-matchday-picker):
tap the season you are looking at and the full list opens in a drawer. Flanking
it are `‹` and `›` from
[`StepButton`](../../src/components/ui/StepButton.tsx), because stepping one
season is what the control is mostly used for, and a drawer is a lot of
ceremony for that.

**The arrows are chronological, the array is not.** `seasons` comes back newest
first, so the *older* season is the next index **up** — the two steps are
crossed over relative to the array so that left always means back in time, the
way it does on the matchday picker. They disable at the ends of a player's
career rather than disappearing, so the label beside them does not shift.

### The points scale

Kickbase points have no natural ceiling and no scale a newcomer knows: 87 is a
quiet afternoon, 340 is the best game of someone's season, and nothing about
the digits says which. So the figure is **coloured**, and a bar along the
bottom edge of the card repeats the same colour at the same width.

| Points | Band | Colour |
| ------ | ---- | ------ |
| `< 0` | `negative` | red |
| `0`–`99` | `low` | white |
| `100`–`199` | `good` | lime |
| `200`–`299` | `strong` | green |
| `300`+ | `elite` | gold |

Boundaries are **inclusive at the bottom** — 100 is already lime — so a score
sitting exactly on one reads as the achievement it just reached rather than the
one it just left. The ramp is deliberately not dark→bright: white is the
unremarkable middle, and the top band is gold because a 300-point game is a
trophy, not just more green. Colours are literals rather than theme tokens, for
the reason the probability badge uses literals: five steps, and the palette has
one green, one red and one amber.

The bar's scale is **the player's own career best, or 150, whichever is
larger** (`pointsScaleFor`). A shared scale would flatten most players into a
stub — a defender topping out at 120 never filling a bar sized for a striker's
400 — so each is measured against himself; the 150 floor stops the reverse,
where a season best of 40 would draw a full bar and read as a triumph. It is
taken across **every** season, so switching seasons does not silently rescale
the bars underneath you.

A **negative score does not grow the bar**: it gets a short fixed marker
instead. Scaling by magnitude would draw a long bar for a bad game, and a long
bar reads as good however it is coloured — the red figure beside it carries the
amount. Rows for matches that were never played get no bar at all rather than
an empty track.

### Per-match status (`st`)

**A different scale to the availability `st`** described in
[Squad](squad.md#availability-st), despite the shared key. Established from the
payload's own internal agreement across 60 players' full careers:

| `st` | Meaning | How it was established |
| ---- | ------- | ---------------------- |
| `0` | Fixture not played yet | No `mp` and no `p` at all |
| `1` | Missed it, injured | Every currently-injured player probed (an ACL tear, a shoulder injury) carries it for the matchday they missed |
| `3` | Came on | All 266 observed carry `SUBSTITUTED_IN`; median 29 minutes |
| `4` | Did not play | `0'`, no points, and the player was fit — rested, doubtful or left out |
| `5` | Started | Never carries `SUBSTITUTED_IN`; the only value routinely reaching 90+ minutes |

`4` deliberately does **not** claim a place on the bench, and the row shows no
bench mark for it. Counting a full roster's statuses per matchday — with each
player's club resolved from `pt`, so nobody who spent that season at an
opposing club is miscounted — puts `3 + 4` at **eleven players on seven of
thirty-four matchdays**, and a Bundesliga bench holds nine. So `4` covers the
unused substitute and the player left out of the squad alike, and nothing in
any payload separates them. An armchair icon would tell the reader his striker
was among the substitutes on days he was not in the squad at all.

The model adds a state the wire does not have: a **starter who was taken off**.
`st` stays `5` for them and only the `SUBSTITUTED_OFF` event gives it away, so
`PlayerMatchRole` resolves `started` / `substitutedOff` / `substitutedIn` /
`substitutedInAndOff` once, centrally.

On the row those become **marks, not words**:

| Role | Mark |
| ---- | ---- |
| Started | `S11` chip |
| Started, then taken off | `S11` ← (red) |
| Came on | → (green) |
| Came on, then taken off | → ← |
| Did not feature | ✕ |
| Out injured | *Verletzt* |

The row already holds an opponent, a scoreline, minutes, event badges and a
points total, and "Startelf" and "Ausgewechselt" — nine and thirteen
characters — pushed the badges off the end of a phone. The marks also compose,
which the words do not: a starter taken off keeps the chip *and* gains the
arrow. The pair is **horizontal, green on and red off** — a player walks on from
the touchline and off to it, so left/right reads as a substitution where up/down
(what these were first drawn as) reads as promotion and demotion. It is the
shared `SwapMark`, so the same arrow means the same thing on a
[match](match-detail.md) timeline and lineup. Only an injury is still spelled out; it is the one non-appearance with a
cause, and the cause is why the reader is looking. Full wording stays in the
tooltip and the accessible name throughout.

### Event codes (`k`)

Decoded by correlation, not from documentation: each code's occurrences across
a season were counted against the season totals on `/players/{id}` for 60
players. The four marked *exact* matched every player with no exceptions.

| Code | Event | Evidence |
| ---- | ----- | -------- |
| `1` | Tor | exact match with `g` |
| `2` | Eigentor | **inferred** — 8 occurrences, all defenders; no counter exposes own goals |
| `3` | Vorlage | exact match with `a` |
| `4` | Gelbe Karte | exact match with `y` |
| `5` | Gelb-Rot | never appears without a `4` beside it |
| `6` | Rote Karte | heavily negative points, player off early, and both suspended players had one |
| `7` | Elfmeter gehalten | only ever on goalkeepers |
| `8` | Eingewechselt | on all 266 matches with `st: 3` and no others |
| `9` | Ausgewechselt | only alongside a start or an `8` |
| `25` | Zu null | exact match with `cs` |

`8` and `9` are **not** drawn as badges — they say where a player was, not what
he did, and the role column already carries that. Repeats collapse: a two-assist
match is one badge with a `2` on it, not two identical marks.

### One mark per statistic

[`statGlyphs.tsx`](../../src/components/player/statGlyphs.tsx) owns the marks,
and everything that counts a thing uses the same one: the badge on a match row,
the cell in Saisonstatistik, and the season summary under the picker. A reader
who learns that a ball means a goal on a row should not meet a second symbol
for the same idea three cards further down, and a season total that disagreed
visually with the rows it sums would read as a different statistic.

Cards are literal rectangles rather than icons — a yellow card *is* a yellow
rectangle, and Gelb-Rot is drawn as the two halves it is so it cannot be
mistaken for either card alone. Everything else is a lucide glyph, which stays
crisp at 11 px and takes its colour from a theme token. In the stat grid the
mark sits on the *label* line, not beside the figure: next to the values it
made the numbers themselves hard to compare across a row.

## Markt tab

Current value and 24-hour change, a window toggle, the chart, the twelve-month
extremes, and a dated list — [headed by the forecast](#the-forecast-on-top) for
the days that have not happened yet.

**No manager panel.** It had one, repeating the Details tab's Manager card a
scroll further down; ownership lives in one place now. See
[Known gaps](#known-gaps) for the two figures that went with it.

### One request, four windows

`/v4/leagues/{lid}/players/{pid}/marketvalue/{days}` **only answers for
`365`.** Every other value probed — 1, 7, 30, 90, 180, 366, 1000, and 0…6 as an
enum — returns HTTP 200 with an empty `it` and zeroed metadata, which is easy to
mistake for "this player has no history". So 1M / 3M / 6M / 12M are slices of
one response, not four requests.

`dt` is **days since the Unix epoch**, not a timestamp: `20698` is 2026-09-02.

### Chart and list are sampled differently

| | Density | Why |
| --- | --- | --- |
| Chart | every day in the window | A line built from every tenth point over a year loses exactly the spikes worth looking at |
| List | every `step` days — 1 / 3 / 5 / 10 | 365 rows is not a list anyone reads |

Sampling walks **backwards from today**, so the newest day is always a row
whichever window is selected. Both come from the same slice, so the two never
disagree about the period. Each row's change is that day's 24-hour move, not
the move across the step.

The chart is inline SVG rather than a library: one series, no axes to speak of,
and the smallest library that draws it is larger than the rest of the page. The
path lives in a `preserveAspectRatio="none"` viewBox so it fills any width with
no arithmetic, with `vectorEffect="non-scaling-stroke"` keeping the stroke even
despite the stretch; every label is HTML outside the SVG, because text cannot
survive that stretch. Touching or hovering anywhere on it reads out that day.

### The forecast on top

The list is **headed by the next few days**, newest first like everything below
them, each row wearing an `FC` chip:

| | |
| --- | --- |
| Source | [litbase-foresight](https://github.com/fundreas/litbase-foresight), a static JSON tree on GitHub Pages — not Kickbase |
| URL | `{forecastBase}/data/{playerId}.json`, `VITE_FORECAST_BASE_URL` |
| Shape | six entries: the **real latest value** first, then five predicted days |
| Coverage | competition `1` (Bundesliga) only — the deployed run publishes no other |
| Freshness | one run a night, 22:10 / 22:40 Berlin, after the ~20:00 UTC recalculation |

The hook is [`usePlayerForecast`](../../src/api/hooks/usePlayerForecast.ts) and
it uses `fetch`, not the axios instance: every interceptor on that one — bearer
token, 401 re-auth, Kickbase error mapping — is wrong for a foreign static
host that wants no token and answers `404` in plain HTTP terms.

**The first entry of the file is a real value, not a forecast.** It is the
newest market value the run could see, with the date Kickbase stamped it, and
it is the value the model forecast *from* — so it is kept as the anchor and
only the five behind it become rows.

**A forecast can overlap the history it arrives with**, and the overlap is
dropped rather than listed twice. A run that beats the recalculation forecasts
from yesterday's values, so its first predicted day is *today* — and by the
time the app reads the file, Kickbase may have stamped today for real. A real
value always wins; `forecastAhead` keeps only the days after the last one in
the history and re-measures the first survivor's change against it, so the
delta column still adds up to the series on screen.

**Nothing waits for it.** No skeleton, no error box, no retry: a missing file
(a player who joined after the last run, a league in another competition, a
run that failed) resolves to `null` and the tab is exactly what it was before.
Both shapes of "missing" are caught — a `404`, and a `200` of `<!doctype html>`
from a dev server or SPA fallback that rewrote the unknown path — the same pair
[archived rankings](ranking.md) have to handle.

**The chart is left alone.** A predicted day drawn into the same line as the
history would make the model's guess look like a measurement; the list can say
`FC` on the row, a single-stroke line cannot say it at all.

**The same files price a whole squad elsewhere.** The
[scenario](whatif.md#the-day-the-sales-happen-on) asks for one per owned player
so that its sales can be dated to a day in the next five —
`useSquadForecasts`, the same query keys, so a squad looked at twice is fetched
once.

### All-time high and low

Computed from the series, **not read off `lmv`/`hmv`**. The API returns days
from before the player entered the competition as `mv: 0` and takes the plain
minimum over them, so `lmv` is `0` for anyone who joined the league inside the
last year — confirmed on two real players. The mapper strips the `mv: 0`
placeholders first and derives both ends from what is left.

## Transfers tab

Every hand the player has passed through **in this league, this season**,
newest first — [`PlayerTransfersTab`](../../src/components/player/PlayerTransfersTab.tsx)
over one `transferHistory` request.

### The season cut, and why it is 1 July

`transferHistory` reaches back as far as the **league** does, which across a
season change is more than anybody wants to scroll. Neither the endpoint nor the
league payload dates a season, so the boundary is derived from the fixture list
by [`seasonStart`](../../src/api/models.ts): **the most recent 1 July at or
before the first kick-off**, in UTC.

**Not matchday one**, which is the tempting answer and the wrong one. The
Bundesliga stops in May and starts again in August, while leagues form and trade
through **July** — a cut at the opening whistle would throw away a pre-season
window that holds a good share of a season's deals. The gap between two seasons
is the one part of the year the fixture list says nothing about, and 1 July sits
squarely in it. Reading the year off the schedule rather than hard-coding it
also keeps the rule honest for a competition that opens in January: there the
answer is the July before, which is what "most recent" gives.

**No schedule, no cut.** Until the matchday list lands the whole history shows;
a boundary the app has not worked out is not a reason to hide a transfer.

### One row per event, not per owner

The wire is a chain of ownership events that names only the manager who
**received** the player, and a sale back to Kickbase names nobody at all — see
[the API note](../api/players.md#the-seller-is-never-named--it-is-the-previous-entrys-owner).
So who *sold* has to be recovered, and
[`toTransferHistory`](../../src/api/models.ts) does it as a fold: walk
oldest-first carrying the current holder, hand each entry the holder it found,
then reverse for display.

That is not bookkeeping for its own sake. It is the only thing separating a
purchase **off Kickbase's market** from one **out of a manager's squad** —
Maksimovic was released a minute after being granted and bought three days
later, and a naive "previous entry's manager" reading would have credited that
sale to a manager who no longer had him.

**The fold runs before the season cut, over everything the API sent.** A player
bought last season and sold in this one is a sale *by the manager who bought him
then*, and filtering the wire's entries first would have discarded the only
record of who that was. So dropped entries still shape the rows that survive
them, and the oldest row on the tab can name a manager whose own purchase is not
listed above it.

Each row is therefore:

| Part | What it is |
| ---- | ---------- |
| Face and name | **The manager who acted** — the buyer on a purchase, the seller on a sale. Never Kickbase, unless the chain opens with a sale and there is nobody else to name |
| Under it | Where the player came from or went — *Von Marvin*, *Von Kickbase*, *An Kickbase verkauft*, *Startkader*, *Freigegeben* — and when, to the minute |
| Right, top | The fee, or `–` where none was paid |
| Right, under | The **difference to the market value standing at that moment** — the previous evening's recalc for anything settled before ten at night, which is the figure the manager was looking at. See [`marketValueAt`](../../src/api/models.ts) |

Faces come from the [standings](../api/leagues.md#get-v4leaguesleagueidranking),
not the payload: `uim` arrived on about one manager in five, so without the fill
the tab is a column of initials. A manager who has since **left the league** is
not in the standings any more and keeps whatever the history carried.

### What the owner can do

Above the list, and **only for the manager who owns the player**, sits the one
part of this page that writes anything:
[`PlayerOwnerActions`](../../src/components/player/PlayerOwnerActions.tsx). The
tab is otherwise a record of what has already happened; this is where the next
entry in it gets made.

| Control | Endpoint | Confirmation |
| ------- | -------- | ------------ |
| *An Kickbase* | [`POST …/market/{pid}/sell`](../api/market.md#post-v4leaguesleagueidmarketplayeridsell) | **Tick, then tap** |
| *Auf den Markt* / *Preis ändern* | [`POST …/market`](../api/market.md#post-v4leaguesleagueidmarket) | Tap |
| *Vom Markt nehmen* | [`DELETE …/market/{pid}`](../api/market.md#delete-v4leaguesleagueidmarketplayerid) | Tap |
| Tapping a bid | [`POST …/offers/{oid}/accept`](../api/market.md#post-v4leaguesleagueidmarketplayeridoffersofferidaccept) | **Tick, then tap** |
| *Gebot ablehnen*, in that dialog | [`POST …/offers/{oid}/decline`](../api/market.md#post-v4leaguesleagueidmarketplayeridoffersofferiddecline) | **A second question**, in place of the action row |

All five live in
[`PlayerSaleDialogs`](../../src/components/player/PlayerSaleDialogs.tsx) and all
five invalidate the whole league key: a player changing hands moves the squad,
the budget, the market, this page and the feed at once.

**Two ways out, presented as two buttons.** Selling to Kickbase is at the market
value, now, to nobody; listing is an ask that other managers answer. The choice
is made before the figure rather than inside one dialog with a mode.

**A tick before the tap, for the two that cannot be undone.** The same
[`ConfirmCheckbox`](../../src/components/ui/ConfirmCheckbox.tsx) the
[squad's sale calculator](squad.md#selling) uses, for the same reason — and in
the accept's case doubly so, because its success path is the one request here
nobody has ever watched work (see below).

**A bid has two answers, and they are not the same weight.** Accepting needs the tick.
Declining is a plain button under the bid — the quiet position *Vom Markt
nehmen* holds in its own dialog — and pressing it **takes the action row over**:
the accept and the cancel go, a hairline is drawn, and the row asks *Gebot von
… wirklich ablehnen?* over *Abbrechen* and a red *Ablehnen*. Leaving the
original pair on screen underneath would offer three conclusions to a
yes-or-no question, and *Annehmen* is the last thing that should sit within
reach of a thumb aiming at *Ablehnen*. Backing out returns to the bid rather
than closing the dialog: the question was about the decline, not about being
here.

Nothing changes hands when a bid is turned down — the player stays yours, the
listing stays up — so a tick would be theatre. It is still somebody's bid being
thrown away, which is more than one tap should be able to do. The dialog
carries **no warning panel**: it had one, and it was about the accept, sitting
under a dialog that now asks two questions and warning about only one of them.

**Listing commits nothing**, so it is a plain tap, and withdrawing sits at the
foot of the same dialog rather than becoming a third button on the page: it
belongs to the listing, and only exists while there is one. Re-listing is how a
price changes — Kickbase re-prices a standing listing on a second `POST` — so
*Preis ändern* is the same call as *Auf den Markt*.

**The price dialog rounds up as well as steps.** Above the market's eight
[± shortcuts](market.md#the-bid-dialog) sits *Aufrunden auf* with two buttons,
`1 Mio.` and `100k`, each marked with an arrow into a ceiling line. They are a
destination rather than a delta: `4.837.000 €` becomes `5.000.000 €` or
`4.900.000 €` in one tap, where the `+` rows ask the seller to work out the
difference first — and an asking price is a figure picked out of the air, so the
ones people pick are round. Already-round is left where it is; the tap means
"make this round" and a figure sitting on a million should not jump to the next
one. No hold-to-repeat, unlike the steps: a second tap does nothing.

**A seller may ask what he likes.** The 90 % floor and the 33 % ceiling that
govern [bidding](market.md#the-bid-dialog) say nothing about asking: probed
across the whole integer range, and only the integer bounds it. A price under
the market value gets a note — Kickbase would have paid more outright — not a
block, because underselling to a particular manager is a real move.

**The same bids are on the market page**, in its
[*Gebote* tab](market.md#the-selling-side-when-there-is-one--gebote) — every
listed player at once rather than the one this page is about. The rows are
literally the same component
([`ReceivedOfferRow`](../../src/components/market/ReceivedOfferRow.tsx)) and
both tap through to the same two dialogs; what differs is only which players
are on screen.

**The bids poll at thirty seconds while a listing stands**, the market page's
cadence for the market page's reason: the interesting change comes from other
managers. The poll is driven by the response, so a player sitting quietly in a
squad costs one request and then nothing. The bidders arrive as bare ids and are
matched against the standings for a face, exactly as the transfer rows are.

> **Neither answer to a bid is proven** (**?**). `OPTIONS` establishes both
> verbs and a made-up offer id answers `500 NotFound` on both, but producing a
> real bid needs a second account bidding on the first, and accepting cannot be
> undone. Whether declining tells the bidder, and whether he may bid again, is
> unknown for the same reason. Equally, that `ofs` shows *other* managers' bids on one's own listing
> is read off the market payload's identical field rather than measured here —
> so an empty list means "none Kickbase is showing you".

### What a buyer can do

The other side of the same tab, and **only on somebody else's player while a
listing stands**:
[`PlayerBidActions`](../../src/components/player/PlayerBidActions.tsx). Until
it existed the only way to bid on a player was to find him again on the market
page — on a page that has just spent four tabs arguing whether he is worth
having.

| Line | What it says |
| ---- | ------------ |
| Header, right | How long the listing has left, to the minute, and the clock time it ends at — or *offen bis Verkauf* on a manager's listing, which has no expiry at all |
| *Marktwert* | The value, with the 24-hour move beside it (`tfhmvt`, off the profile this page already holds) |
| *Aufgerufen* | The asking price, and the gap to the market value where the two differ — red over, green under |
| *Verkäufer* | The manager, with their face, or Kickbase's own mark |
| *Dein Gebot* | The standing bid in the accent, with its distance from the market value — *noch keins* when there is none |

| Control | Endpoint | Confirmation |
| ------- | -------- | ------------ |
| *Bieten* / *Gebot ändern* | [`POST …/market/{pid}/offers`](../api/market.md#post-v4leaguesleagueidmarketplayeridoffers), through the market's own dialog | Tap, then the dialog |
| *Zurückziehen* | [`DELETE …/market/{pid}/offers/{oid}`](../api/market.md#delete-v4leaguesleagueidmarketplayeridoffersofferid) | Tap |

**The bid form is the market page's**, unchanged:
[`OfferDialog`](../../src/components/market/OfferDialog.tsx) on
`#offer:<playerId>`, with the same field, the same
[three rules](market.md#what-kickbase-refuses) checked against every keystroke,
and the same doors out to *Durchrechnen* and *Vergleichen*. A second
implementation of it would be a second place for the 33 % ceiling to be got
wrong.

**Withdrawing gets a button of its own here**, where the dialog hides it as an
✗ on the amount field. A panel is not a dialog: taking a bid back is one of the
two things a reader who already has one came to do.

**It costs no request.** Everything on it — price, expiry, seller, the viewer's
own bid and the id needed to withdraw it — comes out of the market payload the
shell's [offer notice](../../src/components/layout/OfferNotice.tsx) already
polls on every page of a league, so the panel is as fresh as the market page
and adds nothing to the four requests above. The one extra is the league
overview, for `upe` — whether this league allows bidding under the market value
— held ten minutes and usually already fetched.

**The 33 % ceiling counts every other bid**, which is why the rules are built
from the whole market payload rather than this listing: the sum of all standing
offers is what Kickbase measures. This listing's own bid is taken back out of
that sum, because re-bidding replaces an offer rather than adding a second one.

**From zero the panel says *abgelaufen* and both buttons go dead.** The auction
settled to whatever stood at that instant; the card stays until the next poll
takes the listing away, because one that vanished mid-sentence would read as a
bid that went through.

**How many others have bid is not shown.** `ofc` counts the offers *this
account may see*, which on somebody else's listing is one's own or nothing —
both a "1" and a "0" would read as news about the competition.

### The colour flips with the direction

Over the market value is a paper loss for a buyer and a win for a seller, so
the same sign means opposite things on the two kinds of row and the colour
follows the **acting manager's side**, not the sign: an *Aufpreis* on a purchase
is red, the same figure on a sale is green. It is the one place in the app where
a positive delta can be red, and `premiumTone` is the four lines that decide it.

The comparison needs the year of market values, which the tab does **not** wait
for: the rows render with their fees and grow the second figure when that
request lands. A deal older than the year Kickbase serves simply keeps the fee
on its own — the same limit the
[transfer sheet](../pages/events.md) runs into on the events page.

## Ownership

Shown on the Details tab as the **Manager card**: the manager on the left, the
purchase price as the figure on the right, the running profit or loss under it,
and nothing else. It is one line by request — a breakdown of the purchase under
it made a summary into a panel.

**The manager's half of the line is a link to their page** —
[Manager](manager-detail.md), where the rest of their squad and their eleven
are. The price on the right stays put: it is a fact about *this deal*, not
about the manager, and one target per meaning is the rule this app follows
wherever a row has two of them.

The model still computes more than the card shows —
`marketValueAtPurchase` and `purchasePremium` — because the arithmetic is the
interesting part and the wiring is done; nothing renders them at the moment.
See [Known gaps](#known-gaps).

Assembled from **three** sources, because no single one has it:

| Wanted | Where it comes from |
| ------ | ------------------- |
| Who owns them | `transferHistory` — the last entry that is not a release |
| What they paid | `marketvalue/365`'s `trp` |
| Profit / loss | `marketvalue/365`'s `prlo` |
| Market value at the purchase | the history itself, read through `marketValueAt` — the entry in force at that moment, which for an afternoon buy is the **previous** day's stamp |
| Over- / underpay | `trp − marketValueAtPurchase` |

**`trp` means different things in the two payloads, and only one of them is a
price.** `transferHistory` reports `trp: 0` for a squad dealt out when a
manager joined; `marketvalue/365` reports the basis Kickbase actually books,
which for a real purchase *is* the fee. Verified against two live buys: a
player bought for 80.000.000 € reports exactly that, and `mv − trp` reproduces
`prlo` here and `mvgl` on the squad row to the euro.

For a player **handed out at league start** (`idp: true`, a single
`TRANSFER_TYPE.GRANTED` entry in the history) nobody paid anything — Kickbase
books the basis at that day's market value, and `prlo` stays `0`. Quoting it as
a purchase would invent a transfer, so the card says *Startkader* and the
over/underpay line is suppressed.

When the purchase predates the year of history the market value on the day is
unknowable, and the card says so rather than showing a blank cell.

`transferHistory` names the owner, but not every entry carries `unm`/`uim`. The
standings (`useRanking`) always do, so they fill the gaps.

## Transfer types (`t`)

| `t` | Meaning |
| --- | ------- |
| `0` | Handed over without a fee — the squad dealt at league start |
| `2` | **A deal, either direction**: a purchase when `u` names the manager who got them, a sale back to Kickbase when it does not. The only type carrying a fee |
| `3` | Released for nothing; carries no `u`. Observed a minute after a `GRANTED`, i.e. a manager leaving |

**The sale was the assumed gap and it is not one** — `2` is both halves, and `u`
is the difference. Established on 2026-09-08 by pairing every entry in two
leagues with the [activity feed](../api/leagues.md#get-v4leaguesleagueidactivitiesfeed)'s
`t: 15` transfers, which name the direction, the seller and the fee outright.

`1` and anything above `3` still presumably exist, so unknown values are not
guessed at: they render as a neutral *Wechsel*.

## Team names

Opponents arrive as an id and a crest; no fixture payload carries a full name,
and there is **no `/v4/competitions/{id}/teams` endpoint** (404). `useTeamDirectory`
builds the lookup from the league table instead, which means it only knows
*this season's* clubs — a relegated side in an older season resolves to
nothing. Every consumer therefore pairs the name with the crest the payload
itself carries and treats the name as the optional half.

## States

| State | Rendering |
| ----- | --------- |
| Profile loading | `SkeletonList rows={6}` for the whole page |
| Profile failed | `ErrorState` with a retry |
| Tab loading | Header stays; `SkeletonList` in the panel |
| Tab failed | Header stays; `ErrorState` in the panel |
| No market history | `EmptyState` on the Markt tab |
| No season data | `EmptyState` on the Leistung tab |
| Never owned by anyone | `EmptyState` on the Transfers tab |
| Fewer than two data points | The chart says so rather than drawing a dot |

## Known gaps

- **`PlayerOwnership.marketValueAtPurchase` and `purchasePremium()` are still
  computed and still unrendered.** The [Transfers tab](#transfers-tab) now shows
  the same arithmetic per deal, which covers the current owner's purchase along
  with every earlier one, so the two are duplicates of each other rather than a
  missing feature — the open question is only whether the Manager card wants a
  third line, or the chart a marker at the purchase date.
- **What a manager-to-manager sale looks like on the wire is unproven.** Neither
  probed league produced one; the fold names the right seller under either
  reading, but nothing has confirmed which one Kickbase writes. See
  [the API note](../api/players.md#the-seller-is-never-named--it-is-the-previous-entrys-owner).
- **Nothing links here from the market, duel or ranking pages yet.** The route
  takes any player id in the competition, so wiring another entry point is one
  `<Link>`.
- **`pes` is unresolved** — see [Details tab](#details-tab).
- **Own goal (`k: 2`) is inferred**, not confirmed: no counter on any endpoint
  exposes own goals, so there is nothing to correlate against.
- The competition-scoped `performance` and league-scoped `performance` were
  compared byte-for-byte and are identical. If that ever diverges, the league
  one is what this page reads.
