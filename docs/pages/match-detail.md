# Match detail

[← Back to index](../README.md)

```
/leagues/:leagueId/matchday/:matchId           → Events
/leagues/:leagueId/matchday/:matchId/lineup    → Aufstellung
/leagues/:leagueId/matchday/:matchId/ranking   → Ranking
/leagues/:leagueId/matchday/:matchId/live      → Live, from kick-off on
```

One match: the scoreline, everything that happened in it, and both team sheets
with **the league's own managers marked against the players they had**.

Four routes, one component — the active tab is read out of the segment, so each
view is linkable and survives a refresh, the same convention the
[squad](squad.md), [duel detail](duel-detail.md) and
[player](player-detail.md) pages follow. The tabs are a
[`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx), which is the app's
control for switching between views of one page.

The first three answer three different questions about the same match — *what
happened*, *how were the two teams set up*, *who actually scored the points* —
and the last is the duel page's combined ranking applied to a fixture instead of
a pairing. **Live** is the fourth, and the duel's too: what happened, in
Kickbase points rather than in football.

## The URL carries a match id and nothing else

The matchday is looked up from the season's fixture list —
`useSeasonMatch(cid, matchId)`, one more `select` on the payload that is already
cached — and everything matchday-scoped on the page hangs off that answer: the
fixtures the points hook measures against, and the matchday its `ph` lookup is
for — see [duel detail](duel-detail.md#where-the-points-come-from) for
how that array is indexed.

A link to a match therefore needs no `?day=` and **cannot carry a wrong one**. A
match id that is not in the fixture list gets an `EmptyState` with a way back,
which is the honest reading of a hand-edited URL.

## Opening a match costs no request

`GET /v4/matches/{matchId}/details` is keyed `qk.matchDetails(matchId)` and the
**raw response** is what sits in the cache. Two hooks read it:

- [`useLiveMatches`](../../src/api/hooks/useLiveMatches.ts) reduces it to a
  score, a minute and per-player event tallies — what a *player row* needs, on
  the [matchday list](matchday.md) and on both duel pages.
- [`useMatchDetails`](../../src/api/hooks/useMatchDetails.ts) maps the whole
  thing: the club names, both real-world team sheets and the full event feed.

Because the mapping happens in `select` rather than in the `queryFn`, tapping a
match on the list issues **nothing** — the list already fetched it for the
score. That is the same treatment the season fixture list gets, for the same
reason.

`useLiveMatches` skips an upcoming match entirely, because there is no score in
it. This page wants it anyway, for the team sheets — Kickbase publishes those
about an hour before kick-off.

## What actually updates while a match is on

Everything on the page that can change does, every **ten seconds** — the one
rate in [`polling.ts`](../../src/api/polling.ts):

| What | Source | Poll while running |
| ---- | ------ | ------------------ |
| Score, minute, event feed | `useMatchDetails` → `/matches/{mi}/details` | 10 s |
| Match state (`st`), the goals fallback | the season fixture list | 60 s — the whole season, fetched for one boolean |
| Per-player points | `useMatchdayPoints` → `/playercenter/{pid}`, one query per player | 10 s each — **~36 requests a tick** |
| Ownership badges | `useMatchdayLineups` | **never** — Kickbase locks lineups at kick-off, so there is nothing to re-read |
| Manager names and avatars | `useRanking` | never |

So the Events tab grows a row within seconds of each goal, the scoreline and
the minute climb in the header, and every plate on the pitch and every row of
the ranking re-reads its points. The Ranking tab **re-sorts** as they arrive,
which is the one place a live update visibly moves the page.

**This is the app's heaviest traffic by a distance.** A full fixture's
thirty-six players poll together, so a match page left open on the Aufstellung
or Ranking tab spends roughly 36 requests every ten seconds — a few hundred a
minute — for as long as the match runs. It is bounded (only players whose own
match is under way, and it stops dead at the final whistle) and it pauses in an
unfocused tab, but it is the number to look at first if Kickbase ever starts
refusing requests. The rate lives in one constant so the trade can be re-made
in one edit.

Polling pauses when the tab is not focused (React Query's default) and a return
to the window refetches at once, so a match watched in a background tab catches
up rather than accumulating a minute of requests per minute away.

### Getting from *upcoming* to *live* without a reload

This was broken and is the subtlest thing on the page, so it is worth writing
down. `staleTime` and `refetchInterval` are re-evaluated only when a query
refetches or when an observer re-renders. A flat `refetchInterval: false` before
kick-off is therefore a **dead end**: no timer, so nothing re-reads the clock, so
a page opened at 20:29 was still showing *18:30* at 20:45.

Worse, the two queries that could have rescued each other were deadlocked. The
fixture list decides its own poll from a clock-based `isMatchdayLive()`,
re-evaluated on any observer re-render — but with nothing running there was no
re-render to trigger it, and the match query that would have caused one was
itself asleep.

Both ends now watch the clock in the ten minutes before a kick-off:

| Match state | `staleTime` | Poll |
| ----------- | ----------- | ---- |
| Running | 0 | 10 s |
| Finished | `Infinity` | — |
| Kick-off within 10 min | 5 min | 10 s |
| Kick-off further off | 5 min | 5 min |

One request a minute for ten minutes buys a page that goes live on its own, and
the same change starts the fixture list — which then starts the points fan-out.
The [matchday list](matchday.md) gets it for free, since it reads the same
fixture-list query.

**The state comes from the fixture list, not from `mst`.** `st` on the season's
fixtures is what the whole app treats as the truth about whether a match is on,
and it is what [`npm run dev:live`](../infrastructure.md#development-profiles)
rewrites. `mst` on the match payload is the server's own word and would
disagree with a simulated matchday — a replayed match reports itself finished
while the app is deliberately treating it as live. So `fixtureState(match)`
decides the state and the match payload supplies the minute, which the fixture
list has no notion of.

## The switch bar

[`MatchSwitchBar`](../../src/components/matchday/MatchSwitchBar.tsx), above the
scoreline: **every fixture of the matchday as a pill** — home crest, score,
away crest — in a row that scrolls sideways.

```
  ┌─────────────────────────────────────────────────┐
  │ (FCB) 2:1 (BVB) │(RBL) 0:0 (SGE)│ (SCF) Sa (M05) │ →
  └─────────────────────────────────────────────────┘
        ringed = the match you are on
```

A detail page reached from a list is a page you leave by going *back*, and the
next thing most people do with a matchday is look at the next game in it. The
bar turns that round trip into one tap, and the
[duel page](duel-detail.md#the-switch-bar) carries the same control over its
own matchday's pairings.

**The match on screen is in the bar too**, ringed in the accent and carrying
`aria-current="page"`. It is the anchor: without it the row's order would say
nothing about where you are, and tapping along it would shuffle the chips under
the finger. The ringed chip is scrolled into the middle of the row whenever it
changes — navigating between fixtures does not remount the page, so an effect
on the active id is the only moment the row hears about it.

**The tab rides along.** `…/lineup` on one match opens `…/lineup` on the next;
a reader comparing two team sheets is not dropped back onto the events.

**It costs no request.** `useMatchdayMatches(cid, day)` is one more `select` on
the season payload this page already read its own fixture from.

**Where the score comes from, and the one place it may lag.** The chip you are
on takes the match payload the page is already polling, so it and the scoreline
below it cannot disagree. The others take the fixture list's goals, which
refresh once a minute while the matchday is live
([`MATCHDAY_STATE_POLL_MS`](../../src/api/polling.ts)) — a goal elsewhere can
be up to a minute old in the bar. The alternative was `useLiveMatches` fanning
out eight more requests every ten seconds on the page that already runs the
heaviest fan-out in the app, which is a lot to pay for a signpost whose real
score is one tap away.

A matchday with a single fixture — a rescheduled game on its own — has nothing
to switch to and gets no bar.

## The header

[`MatchScoreHeader`](../../src/components/matchday/MatchScoreHeader.tsx). Crests
over names, the score at 3xl between them, and one line underneath:

| State | The line under the score |
| ----- | ------------------------ |
| Not kicked off | `Sa, 5. Sep. · 18:30` — the full kick-off |
| Running | a **pulsing dot**, *Live*, the minute, and the matchday |
| Over | *Beendet*, and the matchday |

One shape for all three, so switching tabs or watching a match tick over does
not shift the page under the reader. The club **names** only exist on the match
payload (`t1n`/`t2n`), so the header shows the fixture list's three-letter
symbols for the moment before it lands.

## Events — the timeline

[`MatchTimelineTab`](../../src/components/matchday/MatchTimelineTab.tsx),
ordered by [`matchTimeline()`](../../src/api/models.ts).

**Newest first.** The case that matters is the live one: what just happened
belongs where the eye lands, not at the bottom of a list that has been growing
for two hours. So the final whistle heads the list once it has blown and the
kick-off closes it.

**Two sides around a spine.** The home club's events swing left and the away
club's right, mirrored, with the minute on the vertical rule between them:

```
      Musiala  ⚽ │67'│
Tor · Kimmich     │   │
                  │63'│ ⇄  Sané
                  │   │    Wechsel · für Olise
        Kimmich  🟨 │58'│
```

The glyph sits nearest the centre and the names run outward, so the two columns
face each other rather than reading as one list indented twice — one
`flex-row-reverse` on the home half, not two orderings of the same markup.

The reason it earns the width is that **the side replaces the crest**. Which
club an event belongs to is answered by where the row sits, in the same
left/right arrangement the header above it already established, so nothing has
to be read to know whose goal it was. The narrow-screen cost is real and paid
deliberately: each side gets a little under half of ~350px, so a long name
truncates where a single full-width column would have fitted it. Two lines per
event keep that manageable — the player on the first, what he did on the second.

The spine is drawn **once behind the whole list**, not per row: a segment per row
would break at every gap and at every marker, and it has to line up with the
minute column in all of them. `left-1/2` is exact because the row grid is
`1fr auto 1fr` — the centre column is centred by construction. The minute sits
on an opaque `bg-canvas` chip so the rule does not run through the digits.

An event the feed attributes to **no club** — not observed, but the payload
allows it — spans the whole width rather than being guessed onto a side.

The marks are the app's shared
[`EventGlyph`](../../src/components/player/statGlyphs.tsx)s, so a ball here
means the same thing as a ball on a player's match row and in his season grid.
**Substitutions get the shared `SwapMark`** — green arrow right for the player
coming on, red arrow left for the one going off. They are excluded from the glyph
scale on purpose, because on a *player* a swap says where he was rather than what
he did; on a match timeline it is one of the events the reader came for. The pair
is horizontal because on and off the pitch is lateral movement, and the same mark
is used on the lineup's bench rows and pitch corners so the notation is learned
once.

### The second name on a row

The feed folds a related player into an entry as `rev`: the assist behind a
goal, the player coming off in a swap. It is rendered as a **name only and never
a link**, because `rev.pi` is `"0"` even when `rev.pn` names somebody — there is
no id to navigate to. A 5:1 whose feed held five goal events and no assist
events is what established that assists arrive this way rather than as entries
of their own.

### The structural markers

Anpfiff, Halbzeit and Abpfiff are **derived from the match's state, not read
from the feed**, and drawn as full-width dividers rather than as events.

The feed does carry match-level entries — they are the ones with `pi: "0"` — and
**their `ke` codes are now known**: `10` kick-off, `11` end of the first half,
`12` start of the second, `13` full time, and `26` an added-time announcement
carrying `amn` minutes. See
[Codes](../api/codes.md#match-level-ke-pi-0).

Deriving the three markers is now a **choice, not a workaround**, and it stays
the right one for a reason the codes do not change: the derivation depends only
on the fixture's own state, which is what
[the live development profile](../infrastructure.md#development-profiles)
rewrites. A timeline that read the feed's markers would go blank outside the
few hours a week a real match is on, and `npm run dev:live` would stop
exercising it.

All three moments are implied by data the app already trusts:

- **Anpfiff** — the match has started at all, and the kick-off time comes from
  the fixture. Always the last row.
- **Halbzeit** — between the last event at or before minute 45 and the first
  after it, and only once the match has actually reached half-time (finished, or
  past minute 45). A second half in which nothing has happened yet still gets
  the divider.
- **Abpfiff** — the fixture reports finished. Always the first row.

> **Probe closed** (2026-09-05, match `11947`). The codes are identified, and
> reading them would still be a one-line change to `mapMatchDetail` — the shape
> is already there. What the probe also found is a reason to be careful if you
> make it: **the feed is sorted by `mt` descending, not chronologically**, so
> `ke: 12` (minute 45) arrives after `ke: 11` (minute 48). Rendering the
> markers in array order would put *Halbzeit* on the wrong side of the second
> half's start.

Before kick-off the timeline is empty and says so, with the kick-off time.

## Aufstellung — both team sheets

[`MatchLineupTab`](../../src/components/matchday/MatchLineupTab.tsx). One pitch,
home at the top attacking down, away at the bottom attacking up — the
[duel](duel-detail.md#layout) arrangement, for the same reason: two
elevens stacked as lists lose the shape of a fixture, and the shape is most of
what a lineup is for. **Eight bands**, four per half, and the card sizing has to
be told so or every portrait is budgeted twice the height it has.

From **`lg` up the pitch turns on its side**: home on the left, away on the
right, attacking towards each other — the scoreline's own arrangement, and the
benches' underneath. See
[Landscape from `lg` up](squad.md#landscape-from-lg-up).

Each portrait carries three things and no more:

- the **name and the points** on the plate — the points `–` rather than `0`
  while they are unknown, because a match that has not kicked off is not a
  blank performance. The name is what makes the pitch readable across: half
  these faces belong to the club you do not follow, and neither the owner badge
  nor the number says *which player* you are looking at. It is what the pitch's
  floor grew to `min-h-[34rem]` for — eight bands of two-line plates — and on
  the narrowest phone it is about four characters of surname, with the whole
  name in the tooltip. Since 2026-12-14 that 34rem is only the floor: on the
  page the portrait pitch **grows to what its width can carry**, up to one
  screen, the same way the
  [duel's](duel-detail.md) does — so on a 375×844 phone the portraits are
  about 54px rather than 30;
- the **owning manager**, top-left;
- a **tab behind the portrait**, on its right (since 2026-12-14) — the one
  the rosters wear, see [squad](squad.md#was-unter-dem-namen-steht), here in
  **two tiles of its own** because this pitch has no opponent to spend one
  on. **On top**: a pulsing green dot while he is on the pitch in a running
  match, and once it is over the **minutes he played**, written `67′`.
  **Beneath**: how he came to be in the match — a shirt for the starting
  eleven, a right arrow for *came on*, a left arrow for *went off*, the
  armchair for an unused substitute. It replaces the swap arrow wherever the
  lineups are known;
- the **card's outline in his points band**, once he has a figure — red,
  white, lime, green, gold; see
  [squad](squad.md#was-unter-dem-namen-steht). Until then the ring says home
  (white) or away (accent);
- a **swap arrow**, top-right, when the event feed says he was substituted —
  green or red, and which one it can be depends on the arrangement below.

### The action breakdown

**A portrait is a button now, where it used to be a link to the player's page.**
It opens the [breakdown](player-detail.md#the-match-breakdown) of the number on
its plate — every action Kickbase credited him with in this match, and what each
was worth.

The plate's figure was the one thing on this screen nothing explained, and on a
page opened to read a *match* the actions come before the profile. The player's
page has not gone anywhere: the dialog's header **is** him — face, name and
total — and it is a link there, one tap on. That is the same reading every
pitch in the app gives it, the [duel lineup](duel-detail.md#the-action-breakdown)
and the [squad's live view](squad.md#live-tab) included: the match is the screen
you are standing on, so the header points the other way.

The dialog opens for **any** player on the pitch, owned or not, because
`/playercenter/{pid}` answers for any player — which is what made this possible
here at all.

**The bench rows open it too**, and for the same reason they stopped being links
to the player's page. A substitute's figure is exactly as unexplained as a
starter's, and on this screen it is often the more interesting of the two: a
number against a man who came on in the 70th minute is the whole story of his
afternoon, and a blank against one who never left the bench is the answer to
"why nothing". A bench row that answered neither when tapped — and answered a
third question instead — was the one card on the page behaving differently from
every other. The player's page is still one tap on, from the dialog's header.

### The pitch follows the substitutions — while the match is running

A player who is taken off drops to the bottom of his club's bench; the man who
replaced him takes a place in the band his position calls for. The eleven on
the grass is therefore the eleven currently on it — a pitch still showing the
man who came off in the 46th, with his replacement sitting below scoring the
points, describes a match that is not being played. A portrait can then only
carry a **green** arrow: nobody on that pitch has left it.

Two edges are worth knowing about this arrangement. A substitute is moved onto
the grass only once **his position is known** — normally immediately, from the
match payload's `pos`, otherwise when his player detail lands a moment later;
until then he stays on the bench with his green arrow rather than becoming a
portrait the pitch has no band for. And the whole thing rests on `role`, so it
inherits the confidence [`resolveSwaps`](#who-came-off) has: where the outgoing
player is ambiguous, nobody leaves and that side shows twelve — odd to look at,
which is the point, and better than benching the wrong man.

### Before and after, it does not

Rearranging a **settled** match is not a fresher answer, it is a wrong one. The
question "who is out there right now" belongs to a match being played; a match
that is over is a record, and the eleven the club actually named is the fact a
reader came for. A pitch drawn the other way shows four players who started on
the bench in a formation nobody ever picked. Before kick-off the rearrangement
is a no-op anyway — there are no substitutions yet.

So the grass keeps the **named eleven**, and the bench carries the story
instead: the substitutes who came on are lifted to the **top of the column, in
the order they came on**. The head of the bench then reads down the
afternoon — 46', 63', 78' — and the players with a figure worth reading are the
ones met first, rather than scattered through fourteen names by whatever order
the payload chose. Below them the never-used substitutes keep the club's own
order, because the sort is stable.

Both ends of each substitution stay visible, each in the place it belongs: the
man who was replaced on the pitch with a **red** arrow beside a figure that
stopped climbing when he walked, the man who replaced him at the top of the
bench with a green one.

Which arrangement applies is decided by
[`fixtureState`](../../src/api/models.ts) on the **fixture**, not on the match
payload — the fixture list is authoritative for it, and `/matches/{id}/details`
does not even echo its own id. Either way the arranging happens once, in
[`useMatchLineup`](../../src/api/hooks/useMatchLineup.ts), so the bench columns
and the ranking cannot disagree with the pitch.

No names and no event badges. At twenty-two portraits on a phone a name under
each is unreadable and a row of badges beside a 30px avatar is worse. The
tooltip and the accessible name carry the lot — name, score, owner, every event
and the swap — which is the one place the width is free, and it is where
`MatchPlayer.events` earns its keep.

The **bench** goes underneath as two columns, home left and away right, matching
the header's arrangement (a portrait pitch has to stack the teams to make them
face each other; the corner labels bridge the two). [Full
screen](#full-screen) they move beside the grass instead. Rows rather than portraits, so
each gets a name. What it holds follows from the two arrangements above: while
the match runs, whoever is *not on the pitch right now* — the substitutes who
never came on, and under them the ones taken off; otherwise the club's own bench
with the arrivals lifted to the top. Worth the space three times over — a
manager's own player among them answers "why did he score nothing", a row with
an arrow carries a figure that means something other than a full match, and each
row shows its **owning manager** as its own inline avatar. A row is a button
like a portrait, opening the same [breakdown](#the-action-breakdown).

Inline, not as a corner badge — that is the one place the pitch's treatment does
not transfer. A 26px badge on a 60px portrait is legible; the same badge on a
24px bench avatar is 12px of mush, which is precisely how the
[lineup-probability icon failed](squad.md#lineup-probability-prob) on the squad
pitch. A row has width for a second avatar, so it gets one.

### The corner labels

Crest, three-letter symbol, and **what that club's players scored in this
match** — the sum of every known figure in the team sheet, substitutes included.
A substitute who came on and scored did so for this club; one who never left the
bench contributes nothing, because his points are `undefined` rather than `0`.
The total is `–` until the first figure lands and then climbs as the fan-out
arrives, which is also what the spinner under the pitch is saying. It comes from
[`teamPoints`](../../src/components/matchday/teamPoints.ts), shared with the
ranking's per-club headings.

It answers the question the score cannot: *where in this fixture were the
points*. Nothing else on the screen adds up the two teams.

Where they sit follows the pitch. Portrait stacks the halves, so the labels
stack with them: home top-left, away bottom-left, each against its own half.
**Landscape puts both along the bottom** — home at the left corner, away at the
right, one line in the order the scoreline names them.

The **top-right** corner is free in both, and it is the way into
[full screen](#full-screen).

The corner used to carry what these notes called the **formation** (`ts1`/`ts2`)
and that is gone: a dashed run of digits at 10px reads as a date. It reads as one
because it **is** one — `ts1`/`ts2` are each club's team-sheet publication time,
settled by [a live probe](../api/matches.md#il-means-nothing-here-the-sheet-itself-is-the-signal)
on 2026-09-11. The formation is not in this payload at all; the shape of the
bands underneath is the only answer the page has, and a rough one is enough.

### Ownership is the point

`OwnerBadge` — the manager's own avatar, on the player's portrait. This is the
whole reason the screen is worth more than a link to kicker.de: a Bundesliga
eleven means nothing to a manager until they can see which of those players are
*someone's*, and whose.

An avatar rather than a name or a colour. Twenty-two portraits leave no room for
a name, and a colour key would have to be learned — while a manager's avatar is
already how they are identified in the drawer, the standings and every duel. The
signed-in user's own players take the **accent ring**, so "which of these are
mine" is answered without reading anything at all.

### It is the matchday's lineup, not today's squad

The badge asks **who had this player on this matchday** — a different question
from who owns him now, and it took three attempts to answer. Both wrong answers
are worth keeping, because both looked right:

| Source | Why it looked right | Why it was wrong |
| ------ | ------------------- | ---------------- |
| `oui` on the player detail | Free — the points fan-out fetches that response anyway | It is who owns him **today**. A matchday from three weeks ago badged everyone transferred since with his *new* manager and reassigned the points they scored. |
| `us` on the matchday snapshot | One request, and reads as a league-wide gift: every manager with the players in their lineup | It **ignores `dayNumber`** and reports the lineups as they stand *now*. Same class of bug, one layer deeper — and the one that produced "it's still the current lineup". |
| Each manager's own `lp`/`nlp` under `?dayNumber=` | — | Nothing. It is verified to honour the parameter, and it is what the app uses. |

So [`useMatchdayLineups`](../../src/api/hooks/useMatchdaySquad.ts) is a **fan-out
of one request per manager in the league** — ten to twenty — over
`GET /leagues/{id}/users/{uid}/teamcenter?dayNumber=`. That is what the API
charges for the truth here. Three things make it acceptable:

- It is the **same cache entry** `useMatchdaySquad` uses,
  `qk.matchdaySquad(leagueId, managerId, day)`, so a manager already looked at on
  the duel page this session is free, and so is the signed-in user on the current
  matchday.
- A matchday's rosters are **history**: nothing polls, and a settled entry is
  re-read only on focus after five minutes.
- The manager list is `useRanking`, already fetched for the names and avatars.

**`lp` and `nlp` are both read**, so the badge distinguishes a player who was
*fielded* from one merely *owned and left out* — the second is **worded**
differently, because it answers "why did he score me nothing" rather than "he
played for me", and it is **struck through**: a diagonal slash across the
manager's avatar, the one mark a reader already reads as "does not count". It
used to be drawn faded instead; at this size the fade cost the face its
legibility, which is the badge's whole job, so the face is now at full strength
and the distinction is drawn *over* it.

**Before the matchday kicks off, the slash reads the current lineup.** The
snapshot then has `lp` empty and the whole squad in `nlp` — ownership is right,
but every owned player read as *left out*, and every badge on an upcoming match
was struck through. Kickbase keeps one current lineup per manager until the
matchday's first kick-off locks it, and
[`/ranking?dayNumber=`](../api/leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now)
serves it for the whole league in one request (the same cache entry the duels
page reads). So while every fixture of the matchday is still upcoming, *fielded*
means *in his eleven right now*; once the first match starts, the snapshot has
the locked elevens and takes over. While that request is in flight nobody is
struck through — the slash is a claim, and "not known yet" is not one.

`oui` survives as the **last resort**, for a matchday the snapshot has nothing at
all for (out of range, or before the league existed). `needsOwner` on the points
fan-out is set *only* in that case, so the thirty-six extra pre-kick-off requests
happen only when there is no alternative.

Three sources, three sentences — see
[`ownerLabel`](../../src/components/matchday/ownerLabel.ts) and
[`OwnerSource`](../../src/api/models.ts):

| Claim | Wording |
| ----- | ------- |
| In that manager's eleven that matchday | *In der Aufstellung von X an diesem Spieltag* |
| Owned by him then, left out | *Im Kader von X, nicht aufgestellt* — avatar struck through |
| His today (fallback only) | *Gehört X* — present tense, because that is all it knows |

One trap worth naming: `oui` is the *string* `"0"` rather than an absent field
when nobody owns the player. Read naively it is a truthy id matching no manager,
and every free agent would show as owned; it lives in exactly one place,
`toOwnerId()`. And a manager the standings do not list gets **no badge** rather
than one reading a raw id.

### What the lineup costs

Two fan-outs, both of which the two team-sheet tabs share:

| What | Requests |
| ---- | -------- |
| Points, per player | ~36 — twenty-two starters plus both benches, via [`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts) |
| Ownership, per manager | 10–20 — one matchday snapshot each, via [`useMatchdayLineups`](../../src/api/hooks/useMatchdaySquad.ts) |
| The standings | 1, cached, shared with the events page and the ranking page |

Neither has a bulk alternative that answers the right question.
`/leagues/{id}/players`, `?ids=` and every other shape answer 404 for points;
`us` on the snapshot *is* bulk for ownership and reports today's lineups, which
is why it is not used.

**This page cannot take the shortcut the squad-shaped pages do.** Their live
points ride along on a matchday snapshot they fetch anyway — one request per
manager for a whole squad — but a fixture's twenty-two players mostly belong to
nobody, so there is no squad to read them out of. `/playercenter/{playerId}`
answers for **any** player, owned or not, which is what makes this page possible
at the per-player rate. See
[duel detail](duel-detail.md#where-the-points-come-from) for the two sources and
which one wins when.

Three things keep it honest:

1. **The tab pays for itself.** The fan-out lives in a component that only
   mounts on `/lineup`, so the timeline never fetches a lineup nobody is looking
   at — the same split the squad page uses for its live view.
2. **The cache is shared.** These are the `qk.playerDetail(leagueId, playerId)`
   entries every other page fills, and they are not matchday-scoped, so a player
   already looked at this session is free and stepping between matchdays
   re-reads nothing.
3. **Only running players poll.** A settled player is fetched once and held for
   the session; the poll is attached per player, so a finished match costs
   nothing to keep open.

The one rule this page can **override** is "no points yet, so do not ask":
`needsOwner` fetches a player before his match has kicked off. It is set only
when the matchday snapshot came back with nothing at all — the last-resort
ownership path — and the standings have to have resolved first, or the empty
fan-out would look like "the snapshot found nothing" on every first render and
fire the expensive fallback before withdrawing it.

### Who came off

The feed states the **incoming** player outright — a substitution event carries
his id, and observed payloads hold one per substitution with no outgoing
counterpart at all — so *came on* is a fact.

The player going the other way is only ever a **name** in `rev`. He is matched
by last name against the starting eleven of the same club, and **only when that
name is unique in it**: two starters sharing a surname make the match ambiguous
and neither gets an arrow, because an arrow on the wrong player is worse than
none. If Kickbase ever emits the outgoing code, it is honoured directly and the
name matching never gets the chance to be wrong.

The event's **minute** is kept alongside the role, and only for arrivals — it is
what the settled bench sorts on. A departure has no place in that order, so it
carries none.

This is also, incidentally, the first real source for the state
[duel detail](duel-detail.md#unverified-ausgewechselt) has wanted all along.

### When there is no lineup yet

Kickbase publishes team sheets around an hour before kick-off; until then the
payload's lineup arrays are simply empty. That is not an error and not a team of
nobody — and for the whole of the week in which a Kickbase manager actually sets
his own lineup, it was also the only thing this tab had to say.

**So the pitch draws the predicted elevens instead**, from
[pointcast](../pointcast.md#expected-lineups): one file per club per matchday,
rebuilt nightly, with the bench behind each eleven and the starter every bench
player is nearest to displacing. See
[`ExpectedMatchLineup`](../../src/components/lineup/ExpectedMatchLineup.tsx).

It is the same pitch, the same sizing search and the same eight bands as the
real thing — a prediction is only useful if it can be read against the sheet it
stands in for — and everything that differs is what a guess has to say for
itself:

- an orange dashed note **above** the grass, the app's one notation for
  *predicted*, which is also what the [expected-points](squad.md#erwartete-punkte)
  chip wears;
- **the same card as the real pitch**: **Kickbase's** `prob` tier in the wing
  behind the portrait, where the squad and duel pitches put *will he start* —
  read off the club squads the portraits already come from, so it costs no
  request. The run's own tier is not drawn: one notation for one question.
  (The wing used to carry pointcast's start chance under it as well, which the
  sliver the portrait leaves cut to `7%`.)
- a **toggle above the grass** (and in the full-screen bar) for the plate's
  second line: the **expected points**, where the real pitch puts points —
  your own guess green, pointcast's prediction orange, behind the target glyph
  so it never reads as a score — or pointcast's **start chance** as a full
  `78 %`. Each corner plate adds its eleven's points up next to the
  **formation**;
- the **owning manager** top-left, exactly as on the real pitch: the predicted
  sheets go through the same `useMatchLineup`, so before the lock the slash
  follows each manager's current eleven; the availability cross or red card
  top-right.

Under it the two benches are drawn as the **substitutions they would produce**,
each row a sentence: *Díaz → für Saibari*, with Kickbase's tier badge, his
expected points and pointcast's start chance beside it, and his owner on the
portrait.

**Either real sheet wins the moment it exists.** The branch is on the sheets
themselves, so a fixture with one club's eleven published falls straight back to
the official pitch — a fact beats a prediction even next to an empty half.
Matchdays the run has not predicted 404, which is read as "no prediction" and
leaves the sentence that has always stood here, with the prediction named as the
other thing that is missing.

`il` on the payload claims the sheets are *official* rather than
predicted, but it reads `false` on matches played weeks ago — closer to a flag
set around kick-off than a durable fact. This tab does not act on it: it draws
whatever sheets it is given, and qualifying them would be a claim about the
flag. The one place that *does* act on it is
[the team-sheet mark](duel-detail.md#il-is-the-gate-and-it-is-the-uncertain-part)
on the duel and live pages, where a predicted lineup shown as a fact would be a
real error — and there it is gated so that an `il` that never turns true simply
shows nothing.

Players the pitch **cannot place** — no `pos` on the match payload and no detail
response yet — are counted in a line under it. Dropping them silently is how
sold players once went missing from the duel lineup, and defaulting them into
midfield would put a stranger in the middle of the park and look deliberate.

### Full screen

The control in the pitch's top-right corner gives it the whole window
([`FullscreenPane`](../../src/components/ui/FullscreenPane.tsx), shared with
[duel detail](duel-detail.md#full-screen)). Twenty-two portraits on a phone are
as small as this app ever draws a player, and everything around them — the
scoreline, the benches, the tab bar, the app's own header — is what they are
small *for*. Full screen those step aside, the pitch measures the viewport, and
the same sizing search hands every card the extra room.

The bar that replaces the app header carries the **two clubs, the score, and
the one line that differs by state**: the full kick-off before, a pulsing *Live
· 67'* while it runs, *Beendet* after. Same sources and same precedence as
[the header](#the-header) above the pitch — the state from the fixture list, the
score and the minute from the match payload — so the two cannot disagree.

The ✗ closes it, and so do Escape and the back gesture. It is a dialog rather
than a route on purpose: full screen is a way of *looking* at what is already on
the page, so closing it has to land you exactly where you were, mid-tab and
mid-scroll, without spending an entry in the history stack.

**A second control takes the browser's own full screen.** The pane is
`fixed inset-0`, which fills the *viewport* — on a phone, the screen minus the
URL bar and the system chrome. The Fullscreen API claims the rest, and a tap is
what asks for it.

It is a tap and not something the pane does on opening, which was tried first
and does not work: **full screen requires transient user activation**, and an
effect running after the dialog has mounted is a gesture the browser has
stopped counting. The promise rejects, and rejects *silently* — so it appeared
to work on the one lenient browser and did nothing on the others. A click
handler is a gesture by definition.

Three things follow from making it a control, and they are worth more than the
tap:

- it is **reversible** — drop back to the page's chrome without closing the
  pitch, where before, leaving full screen and leaving the match were one act;
- it **says which state it is in**, which an implicit request that may or may
  not have been granted cannot;
- **Escape means one thing again.** In full screen the browser eats the first
  Escape to leave it; when entering was automatic that keypress left the reader
  looking at the pane, having pressed the key that closes it. Two levels, two
  presses, no special case.

The **document** goes full screen, not the dialog: a fullscreen element is the
only subtree painted, and everything Radix portals — the player breakdown the
big pitch opens — is a sibling of the pane rather than a child, so it would
render where nobody is looking. Where the API is absent, which is every iPhone,
the control is not drawn at all.

**On its side, the benches come along** — home's column, the grass, away's
column, left to right in the order the bar above names them, which is where a
substitute stands anyway. It is worth the grass's width here and nowhere else:
full screen the pitch has the whole window, so a column either side costs it
little (on a desktop the portraits stay at their 96px ceiling), and this is the
one view with nothing underneath to scroll to — who is on and who is not, on
one screen. Each column takes a fixed 9rem, 12rem where the window is `lg` or
wider, and scrolls inside itself: a club may name twelve substitutes, and those
must not squeeze the pitch.

**Upright they stay behind.** They are rows of names, which the page underneath
already does well, and eight bands plus two columns in a portrait window is that
page again.

### The event stream

Full screen, while the match is **running**, a strip under the bar announces
what just happened — one action at a time:

```
67′  (◯)  Grimaldo   Erfolgreicher Pass            +1
```

[`LiveEventTicker`](../../src/components/matchday/LiveEventTicker.tsx) draws it,
[`useLiveEventTicker`](../../src/components/matchday/useLiveEventTicker.ts)
decides what goes in it.

**It costs no request.** This is the whole reason it exists here rather than
anywhere else: the Aufstellung tab is *already* re-reading
[`/playercenter/{pid}`](../api/players.md#get-v4leaguesleagueidplayercenterplayerid)
for all twenty-two players every ten seconds to put a number on each portrait,
and each of those payloads carries `events[]` — the actions that number is made
of. Until now [`useMatchdayPoints`](../../src/api/hooks/useMatchdayPoints.ts)
read `p` and dropped the rest; it now returns them as `eventsByPlayerId`, a
by-product in the same class as the position and the owner it already hands
back. The only addition on the wire is `/v4/live/eventtypes`, one shared entry
cached for a day, which is what turns `eti: 4249` into a German sentence.

There is **no other source**. The match's own feed (`/matches/{mi}/details` →
`events[]`) carries goals, cards and substitutions and nothing finer — see
[Matches](../api/matches.md#there-is-no-live-player-event-endpoint). Passes,
duels, fouls, shots and interceptions exist **only** per player, on the player
centre.

#### The points land with the notification

The strip is only half of it. **The figure on the portrait moves at the moment
its action is named**, counting up in green or down in red, and the club total
in the pitch's corner moves with it.

That is a change from how this worked until 2026-09-20, and the old behaviour
is worth naming because it is the obvious one: the poll landed, all
twenty-two portraits took their new totals *at once*, and the strip then spent
the next twenty seconds working through the actions that had caused them. The
number changed, and then — several actions later, or never, if the queue
overflowed — something explained it. Two halves of one event, told out of
order, which is the one thing a live screen must not do.

So the batch is **replayed** instead. The figures are wound back by everything
still queued and released one action at a time.

##### Displayed points are not authoritative points

Two numbers now exist per player and the distinction is the whole design:

| | Where it comes from | When it moves |
| --- | --- | --- |
| **Authoritative** | `p` on the player centre, via [`useMatchLineup`](../../src/api/hooks/useMatchLineup.ts) | in a lump, every 10s |
| **Displayed** | authoritative **minus** what is still queued | one action at a time |

The trailing layer lives **beside the ticker**, and
[`MatchLineupTab`](../../src/components/matchday/MatchLineupTab.tsx) overlays it
on the sheets it hands the pitch — deliberately *not* in `useMatchLineup`, where
`points` is attached to a player and which would be the obvious place. That hook
is shared with the [ranking tab](#ranking--who-actually-scored) and with this
tab's own inline pitch, neither of which is replaying anything: a trailing
figure there would have two tabs quoting different numbers for the same player
in the same match, and the ranking animating rows nobody had been told about.

##### The invariant: drained means equal

> **When the replay queue drains, displayed points are exactly authoritative
> points.**

It has to hold because the replay is allowed to be lossy in *notifications* and
must never be lossy in *points*. Three things make notifications go missing:

- **reversals** (`cei`) change a total and are deliberately never announced, so
  a player can gain or lose points with no announceable event at all;
- **over-budget windows drop notifications** (below);
- any arithmetic disagreement between the summed `p` of the actions and the
  total Kickbase states for the player.

The invariant is held **by construction rather than by a reconciliation step**.
Nothing accumulates a displayed figure: `pointsBehind` is the sum of the `p` of
every event still queued *behind* the one on the bar, and the pitch draws
`authoritative − pointsBehind`. An empty queue is an empty map. So a reversal is
in no queue and lands the moment the poll brings it; a dropped event leaves the
queue and its points land that instant; and drift cannot exist, because the
authoritative figure is the *base* of every sum rather than a value being
chased.

#### The replay schedule

The batch has to drain before the next poll lands, so each action gets
`10s ÷ (actions in the batch)`, clamped:

| | | Why |
| --- | --- | --- |
| **Max** | 3000ms | Up from a flat 2000ms. Two seconds is right for a queue that is usually behind; once the points landed *with* the notification, most windows turned out to be quiet ones. |
| **Min** | 400ms | About one comfortable fixation — the name and the sign of the number. Below it the strip stops being readable and starts strobing, and the count on the plate never settles. |

The budget is fixed **when the batch arrives**, not recomputed as the queue
drains: five events at 2000ms becoming four at 2500ms becoming three at 3000ms
is a twelve-second window inside a ten-second poll.

**Over budget — more than 25 announceable actions in one tick — notifications
are dropped, never points.** The overflow goes from the middle, oldest first, so
the queue stays a window on the newest; and because a plate's figure is
*authoritative minus what is still queued*, a dropped event has its points land
that instant. The reader loses the sentence, not the number.

The alternative was **coalescing** — merging a player's consecutive actions into
one row with the summed delta. It keeps every point attached to a notification
and invents a notification that never happened: *Erfolgreicher Pass +4* for four
separate passes, or one row naming whichever of a pass, a foul and an assist
happened to be last. The strip's contract is that a row is *an action*, and a
match busy enough to overflow is exactly when a reader is least able to notice
it has quietly stopped being one. The complete record is the
[timeline](#events--the-timeline) and each player's own
[breakdown](#the-action-breakdown), both unchanged.

**Order within a window** is by minute, then by `<playerId>:<ei>` for stability.
`mt` is the only clock on a player-centre event — there is no timestamp field —
so the replay spreads a batch back over ten seconds but cannot recover where
inside them each action really fell.

#### The animation

Colour and digits only. **The plate's box never changes**: the pitch sizes its
portraits to the box it is given and re-runs that whole search whenever it
changes ([`usePitchBox`](../../src/components/squad/pitchMetrics.ts)), so an
animation that grew a plate by a pixel would resize twenty-two portraits on
every action of the afternoon. The figures are set in tabular numerals (`nums`)
for the same class of reason — a counter ticking 9 → 10 must not shift what is
beside it.

The count takes 60% of its slot, capped at 360ms: 240ms at the 400ms floor,
360ms from 600ms up. It has to be settled well before the next action is
announced, or the reader is watching two things at once. The tint —
`text-positive` / `text-negative`, the same pair the strip puts on the action's
own points badge — fades a beat after the count lands, because a plate that
stays green has stopped describing a moment and started describing a player.

**`prefers-reduced-motion` snaps, it does not skip.** The app's
[global rule](../../src/index.css) collapses CSS animations to nothing and a
`requestAnimationFrame` loop sails straight through it, so the query is read in
[`useCountUp`](../../src/components/matchday/useCountUp.ts): the figure goes to
its new value immediately and completely. The **colour stays**, deliberately —
green-for-up is not motion, it is the other half of what the change means.

#### Two more rules

- **Nothing already on the payload is announced.** The first read of a match in
  progress carries every action since kick-off, hundreds of them; opening the
  pitch in the 70th minute must not replay the afternoon. So the first payload
  that has events is a **seed**: every `ei` in it is recorded as seen and
  nothing is drawn. From then on, only ids that were not there before.
- **Two kinds of entry never appear**: reversals (an entry carrying `cei` —
  Kickbase re-classifying something it already reported, which read aloud is the
  scoring system's second thoughts rather than the match) and zero-point
  structural entries (kick-off, the halves, added time, full time, on and off
  the bench). The same two the breakdown dialog drops, for the same reasons.

**The strip keeps its height between events**, showing the app's pulsing live
dot and *Live-Events*. That is not decoration: it is the same box-stability rule
the animation follows — a strip that appeared and vanished every few seconds
would have twenty-two portraits breathing all afternoon.

### The bell

The one control in that bar besides the ✗, and the only opening in
[`FullscreenPane`](../../src/components/ui/FullscreenPane.tsx)'s rule that the
bar carries nothing but *close*: it acts on this screen instead of leaving it.
A bell means the stream is running, a struck-through bell that it is not; it is
drawn only while the match is live, because there is nothing to silence
otherwise.

The choice persists — `liveEventStream` in
[the preferences object](../../src/preferences/preferences.ts), default on — so
it holds for the next match too. It is **not** on the
[preferences page](preferences.md): it is a decision made while being
interrupted, and the reader who has had enough of successful passes wants them
gone from the screen they are looking at, not after a trip to a settings list.

Switched off, the bar and the strip both go, and the **ids keep being
recorded** — which is what makes the bell instant in both directions. Turning it
back on shows the next thing that happens, never the twenty minutes of football
the reader chose not to watch.

**The points stop trailing with it.** A silenced stream has nothing to be in
step with, so the queue is emptied, the overlay goes, and the pitch shows the
authoritative figures plainly — in a lump every ten seconds, with no counting
and no tint, exactly as the inline pitch and a settled match always do. Because
the held-back points live *in* the queue, emptying it releases them in the same
breath: there is no window in which the bell has been switched off and a
portrait is still showing a number the poll has moved on from.

## Ranking — who actually scored

[`MatchRankingTab`](../../src/components/matchday/MatchRankingTab.tsx). Every
player in the match, best first, **both benches included**, in either of two
readings.

It exists for the reason the [duel's ranking](duel-detail.md#the-ranking-tab)
does: the pitch answers "how are the two teams set up", a ranked list answers
"who actually scored the points", and those are different questions.

### Two readings, one toggle

| View | What it is | For |
| ---- | ---------- | --- |
| **Gemeinsam** (default) | Both clubs interleaved in one numbered list | "Who scored the points in this match" — a list where one side takes the top six says something two separate lists cannot |
| **Nach Verein** | Home above away, each list numbered **from 1**, each headed by its crest and the club's **total** | "Who was this club's best today" — which the combined list buries whenever the other side has run away with the match |

The numbering restarting per club is the whole point of the split: a player
carrying `14` because thirteen opponents outscored him is answering the other
question.

The heading's total closes the same question at club level. Split into two
lists, the two columns of figures stop adding up to anything the eye can
compare, so the comparison is drawn instead. It is the same
[`teamPoints`](../../src/components/matchday/teamPoints.ts) the pitch's corner
labels show — substitutes included, `–` until the first figure lands, climbing
as the fan-out arrives — extracted so the two tabs cannot disagree about the
same club in the same match.

The control is [`PairToggle`](../../src/components/ui/PairToggle.tsx) — the
app's one-button, two-glyph control, also the
[live view](squad.md#live-tab)'s pitch/list switch — sitting right-aligned
above the list. The choice is remembered
in `localStorage` (`litbase.matchRanking.view`) and deliberately **not** in the
URL: it is a preference, not a place, so a link to a match opens in the
reader's own reading rather than the sender's.

```
 1  (portrait)  Musiala          158
                [crest] ⚽ 🏃      (owner)
 2  (portrait)  Kimmich          121
                [crest] 🏃 🟨     (owner)
```

A row is a portrait, the name, and a second line carrying the **club crest**
(which of the two he belongs to — the one thing a combined list takes away and
has to give back), the **event glyphs**, and an arrow if he was swapped. Then the
**owning manager** and the score. Unlike the duel's row it needs no scoreline
beside the crest, because every row in this list is the same match.

**Arrows only — no `S11` chip.** In a single match a role exists only where
there was a substitution, so the chip landed on exactly the players who were
*taken off* and on none of the ten beside them who also started: it read as a
distinction that is the opposite of what it means. The mark is suppressed with
`showStart={false}` on
[`MatchRoleMark`](../../src/components/player/statGlyphs.tsx), which keeps the
tooltip and the accessible name spelling the role out in full. The chip still
earns its place on a **player's** page, where the rows are many matches and
"started" is genuinely one of the answers.

The event glyphs live here rather than on the pitch: a row has the width for
them and a 30px portrait does not.

Players with no points sort **last**, not as zero, and two unknowns fall back to
the name so the order stays stable while the fan-out lands one player at a time.

### Before kick-off it ranks the predictions

Between the sheets being published and the first whistle — the hour this tab is
most worth opening, because a lineup is still yours to change — every figure in
the match is unknown. The list was twenty-two dashes in alphabetical order, and
a ranking ordered by surname is not a ranking.

So for exactly that window the figure column carries
[expected points](squad.md#erwartete-punkte) and the list is **ranked by them**:

| | |
| --- | --- |
| Your own guess for that player | wins, always — accent green |
| Otherwise the [pointcast](../pointcast.md) prediction | orange, dashed edge |
| Neither | `–`, and he sorts to the foot of the list |

That precedence is not this list's to invent. It is
[`expectedPointsView`](../../src/lib/expectedPoints.ts) — the same resolution
the Kader, the market, a club's roster and both duel views read — so a player
you have overruled on your own squad is overruled here too, and the figure is
the one cached file per matchday rather than a request of this page's own.

**It is drawn the way a real score is drawn** — in the score's place, at its
size and weight, so the list before kick-off is the same list as after it with
predictions in it. Only the target glyph and the two colours (your guess green,
the model's orange) say it has not happened yet. It **replaces** the dash
rather than sitting beside it: a column of dashes beside a column of
predictions would be the same emptiness printed twice.

**Only while the fixture is `upcoming`.** Once a match is running its figures
are facts, and a list mixing one club's real scores with the other's
predictions would rank the two against each other as though they were the same
kind of number. The predictions stop ranking at kick-off, which is also the
moment the first real figure arrives to take their place — they stay on the row
as the yardstick, [below](#after-kick-off-the-expectation-stays-beside-the-points).
The state comes from the fixture, like everything else on this page — so
`npm run dev:live` exercises both sides of the switch.

In *Nach Verein* the club heading follows the rows: its total becomes the
**projection**, the sum of the same figures, drawn as the target glyph and the
feature's two colours rather than as a bare bold number. Substitutes are in it
exactly as they are in the real total — a bench player's prediction is already
weighted by how likely he is to play, so it is the club's expected yield and
not eighteen starters. The pitch's corner label still reads `–` in that window
and the two do not contradict each other: one says *no points yet*, the other
*expected to bring*, and only the second is a claim this tab is in a position
to make, because only this tab is ordering by it.

**Before the team sheets, it ranks the predicted squads.** Without sheets the
list used to be an `EmptyState`, for the whole week in which its expected points
are most worth reading. Now
[pointcast's expected lineups](../pointcast.md#expected-lineups) — the files the
[Aufstellung](#when-there-is-no-lineup-yet) tab draws in that window — stand in
for the sheets: each club's expected eleven as its starters and its expected
bench as its substitutes, with the players expected to miss the squad left out.
They go through the same `useMatchLineup` as real sheets, so owners and
positions come out exactly as they would for the real thing, and the list wears
the same orange note as the predicted pitch. The moment either club names a
team, the real sheets take over. A club with no prediction file has no rows;
with neither, the `EmptyState` remains.

### After kick-off the expectation stays beside the points

Once the fixture is running or finished the list ranks by **real points**, and
the real points stay the row's figure. The expectation moves beside them as a
**secondary figure**: smaller (11 px against the score's 14), with the same
target glyph and the same two colours — your guess green, pointcast's
prediction orange, through the same
[`expectedPointsView`](../../src/lib/expectedPoints.ts) the pre-match list
reads. So *80* in orange next to *45* reads as "the model said 80, he got 45".

| Player | Secondary figure |
| --- | --- |
| Scored | His expectation, beside his points |
| Match running, points not in yet | His expectation, beside the `–` |
| No guess and no prediction | None |

In *Nach Verein* the club heading gets the same: beside the real total, the
**expected total**, small, coloured by `projectedTextClass` — green as soon as
any part is your own guess. It is summed by
[`teamExpectedPoints`](../../src/components/matchday/teamPoints.ts) over
**exactly the players the real total counts** — everyone with a figure,
starters and substitutes alike — so a substitute who never came on is in
neither number and a starter whose points are still in flight joins both
together. The two can therefore be compared at any moment of the match.

Every secondary figure carries an accessible description that names both
numbers — *Erwartet: 80 (Prognose) · erzielt: 45*, or *· noch keine Punkte*.
It is display only: a guess for a match that has started is not edited from
here.

Past matchdays have their forecast because pointcast now
[freezes and keeps it](../pointcast.md#frozen-forecasts-and-the-archive); a
matchday whose file is missing simply shows no secondary figures. When the
file is **backfilled** — recomputed after the fact, as for matchdays 1–13 of
2026/27 — one line under the list says so: *Die Prognose für diesen Spieltag
wurde erst nachträglich berechnet.*

**It shares the pitch's queries.** Both tabs are rendered by one `SquadsView`
inside the page, so flicking between them costs nothing — they are two readings
of the same set of requests, exactly as the duel page's two views are.

## Live — the Kickbase log

[`MatchLiveTab`](../../src/components/matchday/MatchLiveTab.tsx), drawn by the
same [`LiveLog`](../../src/components/live/LiveLog.tsx) as the
[duel's Live tab](duel-detail.md#live), with the two clubs where the duel has
two managers: a tug-of-war bar of the clubs' Kickbase totals, a sparkline of
the gap, and every Kickbase action of every player who has been on the pitch,
newest first — the minute on a spine down the left, the home club's rows
against it and the away club's against the right edge, each striped in its
club's colour (home muted, away gold), the action in full, its points, **the
player's own total after it** (`Σ`) and both clubs' totals after it. A goal
and the goals conceded it cost the other club's keeper and defenders are one
card. Lead changes, substitutions, the whistle with what each club took out of
the match, and the "seit du weg warst" divider (keyed per match) all behave as
on the duel's. Tapping a row opens the player's breakdown.

Where the [Events](#events--the-timeline) tab is the match as football
reports it — goals, cards, swaps — this is the match as Kickbase scores it:
the shot on target, the tackle won, the goal conceded that cost a keeper five.

**In the bar from kick-off on, and for good after.** Before kick-off it is not;
the URL works and says there is nothing yet.

**The clubs' totals are the sums of their players' actions.** There is no
Kickbase figure for a club, so there is nothing to derive backwards from as the
duel does from its header; a player's payload is the whole of his match, so
the sum cannot drift.

### Who is asked about, and who is polled

| Who | Rate |
| --- | ---- |
| A starter, or a substitute the feed brought on, **on the pitch** of a running match | every **10 s**, while this tab is open and the window visible |
| …taken off ([who came off](#who-came-off)) | **once**, then not until the match is over |
| Everyone who played, once the match is over | until his payload holds the whistle and its awards, then held |
| The bench that never came on | **never** |

Who started and who came on are the team sheets and the match feed this page
already polls — [`resolveSwaps`](../../src/api/hooks/useMatchLineup.ts), the
same resolution the pitch follows. The policy itself is the shared
[`useLiveEvents`](../../src/api/hooks/useLiveEvents.ts). Keyed
`qk.playerCenter`, so a payload the Aufstellung tab's points fan-out has already
fetched is not fetched again, and opening a row's breakdown costs nothing.

## States

| State | Rendering |
| ----- | --------- |
| Fixture list loading | `SkeletonList rows={8}` |
| Match id not in the season | `EmptyState` with a link back to the matchday |
| Match payload loading | Header renders; `SkeletonList` in its place |
| Match payload error | `ErrorState` with retry |
| Points still arriving | The pitch renders; a spinner and *Punkte werden geladen …* under it |
| No team sheets yet, Ranking tab | `EmptyState` — the pitch has its own sentence on the grass |
| Sheets out, not kicked off | Rows ranked by [expected points](#before-kick-off-it-ranks-the-predictions); club headings show the projection |
| Sheets out, no prediction and no guess | `–` as before, and those players sort last |
| Running or finished | Ranked by real points; the [expectation beside them](#after-kick-off-the-expectation-stays-beside-the-points), and beside each club total |
| Running or finished, forecast backfilled | The same, and one line under the list saying so |

## Possible extensions

- **Added-time markers.** `ke: 26` carries `amn`, the minutes announced at the
  end of each half (`3` and `6` on match `11947`). The timeline has no *+3* row
  and could have one — this is the only one of the newly-identified match-level
  codes that would say something the derived markers do not.
- **The per-event points breakdown**, which is now buildable. The player
  centre's `events[]` gives `eti` + `p` per action, `/v4/live/eventtypes` names
  the `eti`, and the `p` values sum exactly to the player's matchday points
  (129 events, 239 points, verified). A "why did he get 239?" sheet behind a
  player's row on the pitch is the natural home for it — see
  [the join](../api/matches.md#the-join-that-was-missing).
- **A team page** behind each crest, which the matchday list wants too.
