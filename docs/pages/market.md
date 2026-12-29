# Market — "Transfermarkt"

[← Back to index](../README.md) · Route `/leagues/:leagueId/market` ·
[`src/pages/MarketPage.tsx`](../../src/pages/MarketPage.tsx)

**Status: implemented.**

## What it does

**Kickbase's listings, soonest to expire first.** That order is the page's
whole argument: a computer listing settles the instant its countdown reaches
zero, to the highest bid standing at that moment and with no second round, so
the listings about to close are the only ones you can still do anything about.

**One payload, up to five views.** The market response holds three different
things in one array, and only the first belongs in a list ordered by urgency —
a fourth view answers the same question about the players you have already
picked out, and a fifth asks it of every player nobody owns:

| View | Route | What is in it |
| ---- | ----- | ------------- |
| *Markt* | `/market` | Kickbase's own listings — the ones with a clock |
| *Manager* | `/market/managers` | what the rest of the league is selling — [below](#what-the-league-is-selling--manager) |
| *Scouting* | `/market/scouted` | the players on your scout list — [below](#the-scout-list--scouting) |
| *Lab* | `/market/lab` | every player no manager owns, best predicted first — [below](#the-scouting-lab--lab) |
| *Gebote* | `/market/offers` | your listings, and the league's bids on them — [below](#the-selling-side-when-there-is-one--gebote) |

A manager's listing has **no expiry at all** — it stands until he withdraws it
or takes a bid. Mixed into the market list it could only sort last: a heap at
the bottom of a page that spends every row above it counting down, telling you
to hurry about one listing and nothing whatever about the next. Split off, each
list gets the ordering its own kind of listing deserves. `/market` is the front
door, because Kickbase's market is what the page is opened for, and the other
tabs appear only when there is something in them
([below](#the-bar-and-which-tabs-it-has)).

Each row of the market list carries what a buying decision actually needs, on
three lines in two lanes:

```
┌──────┬──────────────────────────┬─────┬────────┐
│      │╭────╮                    │     │        │
│  👤  ││ABW │     7,846 M €     │ FCB │ 9 Std. │
│      │╰────╯31    ↘ −390.000 € │ 🏠  │ 22:48  │
└──────┴──────────────────────────┴─────┴────────┘
   who      him · what he costs    gegen    when
          ╰─ his club, behind the name
```

Left of every line is **him** — name, position, and the two marks about the
coming matchday. Right of it is **what he costs** — the one money figure, and
the one thing about that figure the figure does not say. His club's crest is
watermarked **behind it**, down the left of the lane. The
two lanes never cross, so the eye reads straight down one of them instead of
hunting a number that moved. Beyond them: **who he plays**, home or away, and
**when this settles** — or, on a manager's listing, whose it is.

### The third line is the matchday line

A market row used to say everything about a player except the two things that
decide whether he is worth buying *this week*: **will he start**, and **what
will he score**. Both were already on the Kader and neither was here, so the
same player read one way in the squad and another on the market.

They share a line because they are one thought — *will he play, and what will
it be worth* — and neither half is worth reading without the other. They are
drawn exactly as [the Kader](squad.md) draws them, because a player met in two
places must not need two vocabularies:

- the **lineup-probability tier** as a glyph, the five-step Ligainsider scale,
  colour *and* shape, no label
  ([`StartProbabilityBadge`](../../src/components/squad/StartProbabilityBadge.tsx));
- the **expected points** as a chip, orange while the figure is the model's
  and accent green once the reader has overruled it
  ([`ExpectedPointsBadge`](../../src/components/squad/ExpectedPointsBadge.tsx)).

Either is simply absent when there is nothing to say — no assessment, no
Membership, a competition the model does not cover.

The chip is **read-only here.** On one's own Kader the panel it sits in is a
button that opens the sheet; this row has spent every part of itself on the
bid. The guess is entered from the player's own page, and a row with three
targets would make every tap a question about which one was meant.

**Neither costs the page a request.** `prob` rides on the market payload
itself, and the listings it omits are filled from `qk.playerDetail` — the very
cache entries [the 24-hour move](#the-24-hour-change-costs-a-fan-out) has
already fetched for every listing. The expected points are one static file per
competition and matchday, the same one the Kader reads.

### The red mark — verletzt, angeschlagen, gesperrt

The one fact on a row that can make the whole listing not worth bidding on,
and the market was the last list in the app without it: a buyer who misses it
pays the market value for a player who will not kick a ball this weekend.

It is drawn **against the name**, where [the Kader](squad.md) already puts it
and immediately before the scout mark — the same
[`PlayerStatusBadge`](../../src/components/squad/PlayerStatusBadge.tsx) the
squad, the expected eleven and every club page use, so a player met on the
market and the same player met in the Kader need one vocabulary:

- a **white cross in a red disc** for an injury, a knock or a rehab —
  the first-aid mark, which needs no legend;
- a **red card** for a suspension (`st: 8`).

Three shades of red for three kinds of unavailability would be a legend nobody
reads: they differ in severity but not in what the reader has to do about it.
The specifics ride in the tooltip, in Kickbase's own words.

**It costs the page nothing to know.** The market payload already carries `st`
on every listing, so the mark is drawn on the first render, before any lookup
lands. Only the **reason** has to be fetched — `stxt` lives on the player
detail and nowhere else — and only for the listings that are actually marked
([`useStatusReasons`](../../src/api/hooks/useStatusReasons.ts)). A market of
twenty fit players costs zero requests; the handful it does ask for are the
very cache entries the [24-hour change](#the-24-hour-change-costs-a-fan-out)
has already fetched for every listing, so the market page pays for none of it
twice. A reason that never arrives leaves the badge on the code's own label.

**It is not the probability badge**, which sits a line below it on the
matchday line, and the two must not be confused: *verletzt* is a fact, *starts
with probability 2* is somebody's estimate, and an injured player often
carries no `prob` at all.

### The position filter

Five chips over both buying lists — *Alle · TW · ABW · MF · ANG* — in the
query string as `?pos=`, so *Stürmer auf dem Markt* can be linked to and
survives a refresh. It is the same control, in the same place and from the
same labels, as [the player ranking's](ranking.md); the market is simply the
one list you read looking for a *slot* rather than for a player, and twenty
rows of mixed positions make "who is cheap at the back" a scan rather than a
glance.

The cut is applied to what is **drawn**, never to what is fetched: every hook
on the page is keyed by the whole payload, so switching chips costs no request
and nothing on screen reloads. The bottom bar keeps counting the *unfiltered*
lists, so a filter that empties a side does not take its tab away under the
thumb about to use it — the view says so itself instead, in its own words,
with the chip row directly above as the way out.

`?pos=` rides along when the bar switches between *Markt* and *Manager*: the
question "who is available at the back" does not change because the seller
does. The chips write with `replace`, so twenty taps leave one history entry
and *back* means "off the market" rather than "the previous chip". *Alle* is
not written to the URL at all — a parameter naming the absence of a filter is
noise in a link somebody shares. **Not on *Gebote***: those are your own
players, and you know what they play.

### The scout mark

A player on the viewer's [scout list](../api/players.md#the-scout-list) marks
the **whole row** — a gold edge down the left, a gold ground behind it, and a
filled gold badge with the binoculars right after his name — on both buying
views, the *Markt* list and *Manager*. It is how the page answers the question
somebody scrolling twenty listings is actually asking: *is this one of the
players I already decided to watch?*

**The row, not just the name**, because that question is asked while
*scrolling*. A glyph beside the name is read once the row has already been
stopped at, which is exactly the work the mark was supposed to save; the tinted
ground is what carries down a long list at speed. It is the notation a standing
bid already uses — the edge and the ground say *this row concerns you*, the
colour and the glyph say how — so the page gains no new vocabulary, only a
second word in the one it has.

**The badge stays against the name.** Being scouted is a fact about *him*, not
about the coming match, so it sits with his name rather than down among the
matchday marks, and it takes the room the name was going to truncate at — the
cheapest width on the row, and only on the handful of rows that carry it.

### When a row is both scouted and bid on

Only one edge can be drawn, and the **bid takes it**: it is the fact with a
deadline on it and the one about money. The ground goes with it, so such a row
is accent like any other row you have bid on — and the gold badge beside the
name is what still says you were watching him. That is why the badge is filled
and ringed rather than a bare glyph: it has to hold its own against a tinted
row.

**Binoculars rather than a star.** Every other mark on this row is spoken for,
and the one thing a scout mark must not do is read as one of them: the
**accent** edge and tint mean *you have bid on him*, **amber** under a price
means *above the market value*, and **gold stars** are league titles, worn by
managers' avatars. A tint alone could therefore not carry this, however loud it
is — so the glyph is what names the mark and the colour only reinforces it, the
same rule [the probability badge](#the-third-line-is-the-matchday-line) follows,
and the one the app keeps for anything a reader who cannot separate red from
green has to tell apart. Gold because this is the only mark on the row the
reader *put there themselves*.

**It is not a control.** Scouting is done on the player's own page
([the toggle](player-detail.md#the-scout-toggle)), where the decision is made
with his history in front of you; a row that toggled it would be a fourth tap
target on a row that already has two.

**It costs the page one request**, `/v4/leagues/{lid}/scoutedplayers`, cached
ten minutes and shared with the player page — which writes the cache itself, so
coming back from marking somebody finds the list already right. A failure draws
no marks and says nothing: this page is about what is for sale, and a missing
mark looks exactly like an unmarked player. Your own listings in *Gebote* carry
no mark — a player you own is not one you are watching for.

### Two crests, and they mean different things

**His own club is the watermark behind the row's text**; the crest in the
**panel is the opponent**, at crest size and wearing the home-or-away chip. They used to
be the same object at two sizes — a 16px badge at the end of the name's line
and a 30px one in the panel — which is a distinction a reader should not have
to make by measuring.

```
┌──────┬──────────────────────────┬─────┬───────┐
│      │╭────╮                    │     │       │
│  👤  ││ABW │     7,846 M €     │ FCB │ 9 Std.│
│      │╰────╯31    ↘ −390.000 € │ 🏠  │ 22:48 │
└──────┴──────────────────────────┴─────┴───────┘
        ╰─ his club, behind the name
```

It lives in [`ClubWatermark`](../../src/components/player/ClubWatermark.tsx)
and every list of players that knows its players' clubs now draws it — one's
own [Kader](squad.md), a [rival's](manager-detail.md#kader), and the
[matchday](matchday.md#rangliste) and season rankings — so a player met on the
market and the same player met anywhere else is placed the same way.

The 16px crest answered *which Müller* in principle and not in practice: a
Bundesliga badge at that size is a coloured speck, and it was taking width from
the one line that must not truncate. In the background it costs the row
**nothing** and is about 84px tall instead of 16.

**Behind the text, not behind the player.** It was tried behind the portrait as
well, and for a while both were drawn at once so they could be judged against
each other on a real market. The Kickbase cutouts are transparent PNGs, so a
badge there fills the space *around* the figure — which is how every football
card ever printed has arranged exactly these two things, and it did look like
one. It lost anyway: that column is already a picture, and a second one under
it costs the player his legibility to state a fact the row states elsewhere.
Behind the lane the badge has ground of its own.

Three things keep it from becoming noise:

- **Cropped, not shrunk.** 111 % of the row's height, centred, so 90 % of the
  badge is on screen and about 5 % goes past each end. Air around a watermark
  is the thing the eye finds first, and an overshoot that is symmetric makes
  the crop a frame rather than an event — earlier versions anchored to one
  edge, and the cut was all you saw.
- **It sits at the left of the lane and fades towards the right**, by a mask
  rather than a second element, so it never ends on an edge of its own: it
  picks up where the portrait's own fade leaves off, the money column keeps
  clean ground, and it stays well clear of the fixture panel's crest at the far
  end of the row — beside which it read as a second copy of the same thing.
- **13 % opacity**: enough to read the shape and the club's colours at a
  glance, not enough to compete with the text over it.

It is decorative and `aria-hidden`. The club's **name** rides on the bid
button's own label (*Für Guerreiro (Borussia Dortmund) bieten*) and on the
lane's tooltip, so nothing is lost to a screen reader, or to a reader who does
not know the badge.

His club is the one thing here the market payload names (`tid`) and does not
picture, so it comes from the season's table through
[`useTeamDirectory`](../../src/api/hooks/useCompetition.ts): one request,
cached ten minutes, and the same cache entry the league table, the club pages
and the Spieltag already read. A club the current table does not hold has no
watermark, which is how every consumer of that directory treats it.

### The opponent is the listing's, not the page's

The crest in the panel is **the match the listing is bought for** — the first
matchday that has not kicked off when the listing expires, not the matchday the
competition currently calls its own.

The two part company every weekend. A matchday stays "current" until its last
final whistle, so from Friday evening onwards the transfer market is selling
into a matchday that is already being played: a bid won on Saturday at 18:00
hands you a player whose match kicked off at 15:30 without him. Showing that
match as *who he plays* is showing a fixture the buyer cannot have. The rule
is therefore the listing's own clock — **the match on matchday X, where X
begins after the listing expires** — which on a matchday afternoon means the
rows below the *Anpfiff* hairline name a different opponent from the rows
above it. That is exactly the split the hairline is drawn for, and it is now
readable in the rows themselves rather than only in their order.

A manager's listing has no clock, so it is measured against **now**: he settles
it when he chooses, and the best that can be said is "the matchday a deal
struck today would deliver into". That is the same rule every other list of
players in the app now applies to its own fixture badges — see
[the squad page](squad.md#the-opponent-is-the-next-one-not-the-current-matchdays) —
so a player met here and the same player met in a Kader cannot name two
different opponents.

Nothing on the crest can show *which* matchday at a glance — it is a crest —
so the badge's label and tooltip name it (`Auswärtsspiel gegen FCB (4.
Spieltag)`), which is also what a screen reader reads. The whole lookup comes
out of the season fixture list that is already cached for the hour
([`useSeasonFixtures`](../../src/api/hooks/useMatchday.ts), the same entry the
Kader and the Spieltag page read), so the correction costs no request.

Past the end of the season, and for a club with no fixture on that matchday,
the panel shows its "no match" dash.

### The height it cost, and where it went

Three lines and two new marks are pure addition to a row that was already
full, so the row grew from 52px to 76px — and the space went to the two things
that were suffering most.

The **portrait** took the same increase (`w-14` → `w-18`, on a row half again
as tall): the sources are 1100×800 landscape and the box cover-crops them, so
every pixel of both dimensions is a pixel of face.

The **name** has a line to itself. Four columns and a two-line money block
left it about fifty pixels, so nearly every name arrived truncated — on the
one page whose first question is *who is on the market*. The subtitle under
the price dropped to 11px, the size the countdown panel already gives its own
second line, and the fixture panel to the width of a bare crest: on a 360px
phone the matchday marks against a three-digit overnight move spend everything
there is.

**The last panel answers the question the listing's kind leaves open.** For
Kickbase's, that is *when does this settle?* A manager's has no answer to it —
he decides — and the words that used to sit there (*offen · bis Verkauf*) spent
the panel saying that nothing was known. So it answers the thing he *does*
settle: his price against the market value, `+8 % über MW`. See
[below](#what-the-league-is-selling--manager).

**One figure, not three.** It is your own offer if you have made one, else what
a manager is asking, else the market value — which is what a computer listing
charges anyway. Price, market value and offer stacked in one column made the
eye reconcile three numbers of which two were usually identical; the 24-hour
move sits under the survivor as its subtitle, being the one thing about that
figure the figure itself does not say.

**Nobody is named "Kickbase".** A computer listing has no seller on the wire,
and printing the house name in that slot says nothing you could act on — the
absence of a manager *is* the fact. The position takes the line instead, and
shares it when there is a manager to name.

**The list is cut where the clock matters.** Because it is ordered by expiry it
is also a timeline, so two moments cut it into **groups**: the nightly
**market-value recalculation** and the matchday's **first kick-off**. A row's position against them is the point — a listing settling
after the recalculation is settled against a value nobody knows yet, and one
settling after kick-off is a player who may already have played the matchday
you were buying him for. Both instants come off the market response itself
(`mvud` and `dt`, the latter verified against the fixture list), so neither
costs a request. A milestone already past is dropped rather than drawn at the
top, where it would be a line about nothing.

### A card per group, rows flush inside it

Within a group the listings sit **directly one after another**, divided by
hairlines — the shape the [activity feed](events.md) has. Twenty separate cards
with 8px of page between them made every gap a small question about whether the
next row belonged to the same set; closed up, nothing separates two rows inside
a group at all.

**Each group is its own card**, which is what makes a group look like one: it
opens and it *closes*, so the last listing before the kick-off has a rounded
bottom edge under it and the set is seen rather than inferred. The moment that
divides two groups is named on a **rule between the cards** — a horizontal line
with the label and the time in its gap, belonging to neither side.

That rule was briefly drawn *inside* one long card instead, as a tinted band
running border to border. It read as a table's section heading, which says
something weaker than the truth: the listings above settle under one set of
facts and the ones below under another, so they are separate blocks, not
sections of one list. A separator with the card's own vertical borders at each
end is a table; a line between two blocks is a break.

Two consequences for the row itself. It carries **no border and no rounding of
its own** — the card is `overflow-hidden`, which clips the first and last rows
to its corners and is what lets a row bleed a portrait to its own edge. And a
**standing bid** is marked by a tinted ground plus a 2px accent edge down the
left rather than by an outline around the card it no longer has; the edge is
drawn transparent on every other row, so a marked listing does not shift its
contents against its neighbours.

The *Manager* tab is one card and the same rows, with nothing to group by: a
manager's listing has no clock, so the whole list is one group ordered by the
premium.

The recalculation is **drawn every night it happens**, not just the next one:
`mvud` names only the following run, but listings reach two and a half days out
— three recalculations — and a row sitting after the second deserves different
caution than one sitting after the first. The rest follow at a day's spacing,
which is the cadence the field has been observed to keep (20:00 UTC), and stop
at the last listing that has an expiry at all.

**The heading counts what you have promised.** Beside the budget, and only when
at least one bid stands, sits what would be left **if every one of them won**.
Kickbase counts every standing bid against **one** ceiling — budget plus 33 %
of team value — so the figure is three different situations and takes three
colours: accent while the bids fit inside the budget, **amber** once they
borrow past it, which the game allows, and **red** past the ceiling, where the
next bid is refused outright. The last needs no action to reach: the nightly
recalculation moves team value, and the ceiling with it, under bids already
standing.

**Two targets, split at the portrait.** Tapping the picture opens the player's
page — the reference move, the one you make to read a scoring history before
deciding. Tapping anywhere else opens the bid dialog, because bidding is what
the market is *for* and it deserves the large target.

The price shown is the asking price until you have bid, and **your own offer**
once you have — see `offerBaseline` in [`models.ts`](../../src/api/models.ts).
The question changes after you bid: not "what would this cost" but "what did I
say I would pay". A row you have bid on takes the **accent outline** the squad
page uses for a player marked for sale — a label under the price said the same
thing somewhere you had to look for it, and an outline is seen while scanning.

### The bid dialog

[`OfferDialog`](../../src/components/market/OfferDialog.tsx) opens seeded with
that same baseline, so the default action is "buy it at the number on the row".
It names the market value and its 24-hour move; the **asking price only appears
when it differs** from the market value, which on a computer listing it never
does — the same number under two labels invites a hunt for a difference that is
not there.

Under the field, with the budget and the window the rules leave, sits **how far
into the red the league lets you go**: `floor(basis × 0.33)`, printed as a
depth. The basis is team value, less the budget where that is already negative
— 80 Mio. of squad at −20 Mio. lends against 60 Mio., so 19,8 Mio. It is said out loud rather than left to be deduced from the upper bound
— a manager with two million in the bank reading *Erlaubt … – 34.000.000 €* has
no way to tell whether that is generosity or a bug. It is neither: it is the
overdraft Kickbase lends against team value, and it is why a legal bid can be
several times the budget. Absent when team value has not arrived.

**Durchrechnen** leaves the dialog for the
[what-if page](whatif.md): the same bid with the whole squad behind it — what
you would sell to fund it, and who he would displace. The fields are literally
the same component
([`OfferFields`](../../src/components/market/OfferFields.tsx)), so the figure
and the rules do not change on the way across.

**Vergleichen** sits under it, the second ghost button and the other half of
the same question: a bid is only worth making relative to somebody, and the
[comparison](player-compare.md) is where *him or the one I already have* is
answered. It opens that page with this listing's player fixed as A, and
carries **no** amount — a comparison is about two players, and the figure in
the field is about this one.

Both leave with `replace`, because the page either of them opens is where the
decision is now being made: a back press should find the market, not the sheet
it was opened from. They are stacked rather than set side by side — at phone
width two ghost buttons on one line truncate their own labels, and these are
two different questions rather than two phrasings of one.

Eight shortcut buttons step the amount by ±1, ±1 000, ±10 000 and ±100 000, in
**two rows of four** — every `+` together, every `−` beneath it, the steps in
the same order both times, so a finger that has learnt where `+1k` is finds
`−1k` directly under it. Two flex rows rather than one eight-cell grid: the row
*is* the group, which is what it looks like, and it cannot collapse to one
button per line if a single column-count utility fails to reach the stylesheet.
A
hundred thousand is the unit market values move in overnight; ten thousand is
what you reach for when a hundred overshoots and a thousand takes ten taps,
which is most of the time; a thousand is haggling range; and one euro exists
because a tie goes to the higher bid.

They **repeat while held**, like a keyboard key: 400 ms before the first repeat,
then every 60 ms. Reaching a five-figure adjustment a euro per tap is not
something to ask of anyone. The step goes through the functional form of
`setAmount`, because the interval is installed once per press and a captured
amount would add the same step to the same number for as long as the finger
stayed down.

### The difference from the market value

Between the field and the keypad, one line: **how far the bid sits from the
market value**, green above and red below.

It is the whole question a bid *is*, and the dialog could not previously answer
it without arithmetic — the market value is in the description at the top, the
bid is in the field, and they are seven-digit numbers ten lines apart. Nobody
subtracts those in their head while a listing counts down.

**It is not in the field's hint line**, which is where it would naturally go.
That line is replaced by the error when a bid breaks one of the rules below —
and a bid rejected for being under the 90 % floor is exactly the moment *how far
under* is worth reading. So it gets a row of its own and is always there.

Exact to the euro, like the bounds above it: the bottom row of the keypad steps
by one, and a compact figure would round that into no visible change at all.
The **sign carries the meaning and the colour reinforces it**, the rule every
two-way mark in the app follows — a green/red pair alone is unreadable to about
one man in twelve. A bid *at* the market value is neither and stays quiet, and
an empty field shows a dash rather than reading `−4.500.000 €` at someone
mid-keystroke.

Three ways out, and they differ:

| Control | Does |
| ------- | ---- |
| *Abbrechen* | closes the dialog, changes nothing |
| *Bieten* / *Gebot ändern* | `POST`s the amount in the field |
| **X**, at the end of the field | withdraws the offer that already stands |

The X only appears when there is an offer to withdraw. It rides the input's
`trailing` slot rather than joining the two buttons below: it acts on the
amount it sits beside, and it is not one of the dialog's two conclusions.

Bidding costs nothing up front — the budget is debited only when the listing
settles — which is what makes a plain button the right affordance. An amount
**above the budget is not refused**: Kickbase lends against team value, and the
dialog says so instead. What it does refuse is the three things Kickbase
refuses, below.

### What Kickbase refuses

Three rules, each with its own error name, all served as HTTP 500 and all
**probed to the euro on 2026-09-05** against two leagues that disagree on the
first of them. They live in
[`offerRules.ts`](../../src/lib/offerRules.ts), and the same three names are
mapped to German in [`errors.ts`](../../src/api/errors.ts).

| Rule | Refused with | Bound |
| ---- | ------------ | ----- |
| Underpaying, in a league that forbids it | `5080` `UnderpayNotAllowed` | offer ≥ market value |
| Underpaying, where it is allowed | `5060` `NinetyPercentRuleExceeded` | offer ≥ `floor(mv × 0.9)` |
| Borrowing too far | `5050` `ThirtyThreePercentRuleExceeded` | Σ standing offers ≤ budget + `floor((tv + min(budget, 0)) × 0.33)` |

**Which of the first two applies is a league setting: `upe` on
`/leagues/{id}/overview`.** It is the only place the rule is exposed —
`/leagues/{id}/settings` holds the league's configuration but is admin-only
(500 `NotFound` for everyone else), and neither `/me` nor the market payload
mentions it. Both leagues probed followed their own flag exactly: with
`upe: false`, 499 999 on a player worth 500 000 was refused; with `upe: true`,
1 776 380 on a player worth 1 973 756 was taken and 1 776 379 was not, which is
`floor(mv × 0.9)` and pins the rounding. The two leagues also differ in `gpm`
(Classic vs. Anfänger), so whether `upe` is a setting an admin can flip or a
consequence of the game mode is **not settled** — it is the field that reports
the truth either way.

**The 33 % ceiling counts every bid at once, not one at a time.** This is the
rule the page cannot leave to the server, because nobody tracks the sum. With a
budget of 150 000 000 and a team worth 99 771 034 the ceiling was
182 924 441 = `b + floor(tv × 0.33)`, exactly: at 180 000 000 committed
elsewhere, a second bid of 2 924 442 was refused and 2 924 441 was taken. A
**re-bid on the same player replaces** its predecessor rather than adding to it
— a bid at the full ceiling was accepted on a listing that already held one.
That probe ran on a positive budget. **A negative budget comes off the base
before the 33 %** — `floor((tv + b) × 0.33)` — which is the game's rule as
Andreas states it, not one the probe covered.

Two corners are **not** probed, for want of a manager listing at the time:
whether the underpay floor on a user's listing is measured against the market
value or the asking price (the client assumes market value, which is what the
rule is named after), and what happens to a standing bid when the seller
accepts a different one.

### Countdowns

`exs` is a snapshot of the response, so the model converts it to an **absolute
instant** (`expiresAt`) against the clock at fetch time; seconds-left read back
off a cached response would be as stale as the response. The page holds one
interval for the whole list and passes `now` down, so twenty rows cannot drift
apart. Under an hour the countdown takes the accent.

Only Kickbase's listings reach the countdown at all — a manager's shows its
premium over the market value instead. The "runs until it sells" wording
survives as the fallback for a listing with no seller *and* no `exs`, which the
wire has never sent: a dash there would read as a load still in flight.

**Hours are the largest unit** — `41 Std.`, never `1 Tag`. The question a
countdown answers is "can I still think about this", and that is arithmetic
against the hours in an evening; rounding 41 hours down to a day throws away
most of what was asked.

**The last three minutes count seconds** (`2:45`, from
`COUNTDOWN_SECONDS_FROM` in [`format.ts`](../../src/lib/format.ts)), and the
page's interval drops from ten seconds to one to keep them honest. That is the
only window where the exact figure changes what you would do — a listing
settles at zero to whatever stands at that instant, and "1 Min." held still for
sixty seconds while the thing being watched quietly ended. The switch happens
thirty seconds *before* the seconds appear, so the first one drawn is right
rather than `2:51` where `3:00` belonged.

### A listing that has run out resolves, then leaves

At zero the auction is over: Kickbase settles it to whatever stood at that
instant, and no bid, no change of bid and no second look is possible any more.
But the list is only re-read every thirty seconds, so until the next poll the
payload still carries the closed auction — and the row sat there showing
`abgelaufen`, a price, and a *Bieten* button that would have been refused.

The row used to simply blur away at zero, and that answered the wrong half of
the question. The moment to act had passed, yes — **but nobody was ever told
who got the player.** A page whose whole argument is the clock ended every
countdown by deleting the row.

**So the row stays at zero and resolves in three beats.**

1. **Settling.** The row goes `inert` — bid button gone, portrait link with it
   — and the countdown panel becomes a quiet, slowly pulsing *wird vergeben …*.
   Everything else on the row is untouched: the name, the position, the market
   value and the marks all stand, because nothing about them has changed yet.
2. **Reveal.** Either the buyer's **face pops into the panel** where the clock
   was, his name at the end of the player's own line, the **fee** where the
   price stood and, under it, how far that fee sat over or under the market
   value — the same wording and the same colours [the feed's transfer
   row](events.md#the-fee-is-not-left-to-speak-for-itself) uses, because it is the
   same event and two accounts of it would be one too many. If the signed-in
   manager won, the row says **Gehört dir!** in green, takes a green edge and
   rings his face. If he was *bidding* and lost, the line under the fee says by
   how much the winner cleared him — a figure that exists nowhere else, since
   the market payload forgets a losing bid the moment the listing settles.
   Or, where nobody bought him, a **Kickbase mark** in the panel and *zurück an
   Kickbase* on the matchday line, muted and with no fee at all.
3. **Leave.** The old **blur** — opacity, a 6px blur and a hair of scale over
   420ms, no movement — and the row is dropped. The blur is still the point:
   nothing on the page moved to make this happen, and a row that slid away
   would claim a movement that did not occur.

The reveal is held about **three seconds** for a sale and **two** for a listing
nobody bought: there is more to read on a sale, and it is the outcome somebody
watching the clock was waiting for. The holds are plain timers, so under
`prefers-reduced-motion` — where the global rule cuts every animation to
0.01ms — the three states still each get their moment and simply swap without
movement. A reader who asked for no motion did not ask to be told less.

**Nothing moves the rows around it.** Every state fits the row's existing
three-line, four-column shape — the outcome takes the room the name was going
to truncate at, the fee takes the price's place, the two deltas take the
overnight move's line — so a list settling four listings in the same minute
stays still until each row actually leaves.

#### Who won, and where that comes from

The market payload never names a buyer. The league's event log does, as a
type-`15` entry about fifteen seconds after expiry, so
[`useSettledTransfers`](../../src/api/hooks/useSettledTransfers.ts) asks
`/activitiesFeed` for a short page of **transfers only**, every three seconds,
**and only while at least one row is settling**. One query for the page, so
four rows closing together cost one request, and it stops the moment the last
of them has resolved. It is deliberately *not* the events page's infinite
query: a poll pointed at that cache entry would drop a reader's loaded pages
under them every three seconds. Only the mapper is shared.

The matching is a pure function,
[`settlementOf`](../../src/api/settlement.ts), with
[tests](../../src/api/settlement.test.ts) — both ways of being wrong are
invisible on screen. A feed entry settles this listing when it is a **purchase
of this player** dated **no earlier than thirty seconds before the listing's
expiry**; the time bound is what keeps a purchase of the same man two days ago,
sitting in the same feed, from being read as this auction's. Where no entry has
appeared **forty-five seconds** after expiry, the silence is read as *nobody
bought him* — which is a timeout and not a signal, because [there is no
signal](../api/market.md#a-listing-nobody-bought-leaves-no-trace).

The buyer arrives as a display name and no picture, so he is matched against
the standings for a face exactly as [the feed](events.md) does it, and falls
back to initials for a manager who has since left. The standings are only
fetched once a listing is inside its last few minutes — the page has no other
use for them.

When a winner is found the **activities feed is invalidated**, and if the
winner was the signed-in manager, his **budget and squad** with it: he is a
player heavier and a fee lighter, on two queries that would otherwise sit on a
two-minute staleTime.

#### The snapshot, and why the page needs one

The market is re-polled every thirty seconds and **a settled listing is not in
the next payload**. A row driven by the payload alone would therefore vanish in
the middle of its own reveal. So the page copies the listing out of the
response in the render that first sees its clock at zero, keyed by **player id
plus expiry**, and renders that copy in its old position in its milestone group
until the row says it has left. Keyed by the auction rather than the player,
because Kickbase may list the same man again while the last one is still
resolving — that is a new listing, with a future expiry, and it shows as a live
row beside the departing one.

**The counts stop at zero, not when the row leaves.** From the instant a
countdown reaches zero the listing stops counting towards the position counts,
the tab bar and the *nach Geboten* total, while its row is still on screen
resolving: it is settled, and nothing about it is yours to spend any more. The
row's own accent edge goes with it, for the same reason — a bid that has been
beaten is not standing.

**A listing already more than a minute past zero when the page mounts is simply
dropped**, with no reveal. The reader watched nothing, and resolving it with an
animation would be telling a story about something that happened while the
screen was dark.

Only Kickbase's listings can reach any of this. A manager's has no expiry to
run out, and one's own stands until it is withdrawn.

The market query also **polls every 30 seconds**, the only polled query in the
app: this is a page you leave open while a listing runs out, and nothing else
would take the settled ones off it. React Query pauses the interval while the
tab is in the background.

### The 24-hour change costs a fan-out

`tfhmvt` lives only on the player detail endpoint — the market payload carries
`mvt`, the *direction*, and no amount. So
[`useMarketValueChanges`](../../src/api/hooks/useMarketValueChanges.ts) issues
one request per listing, about twenty, cached half an hour under
`qk.playerDetail`. That is the same cache entry the squad, player and
probability lookups use, so a manager arriving from their own squad pays for
the overlap once.

The **lineup probability rides along for free** on the back of it.
[`useStartProbabilities`](../../src/api/hooks/useStartProbabilities.ts) fills
only the listings whose `prob` did not arrive on the market payload, and it
asks for them under the same `qk.playerDetail` key this fan-out has already
populated — so the badge costs zero additional requests, and would cost zero
even if Kickbase stopped sending `prob` on the market entirely.

## The data

[`useMarket(leagueId)`](../../src/api/hooks/useMarket.ts) →
`/v4/leagues/{leagueId}/market`, mapped to a `Market`: the `listings` below,
plus `marketValueUpdateAt`, `matchdayStartAt` and `day` — the response's own
`mvud`, `dt` and `day`, resolved to epoch millis so they compare directly
against a listing's `expiresAt`. Those are what the milestone rules are drawn
from. `teamValue` (`tv`) rides along too: it is the base of the 33 % ceiling,
and this is the one response the page already fetches that carries it.

The scout marks come from
[`useScoutedSet(leagueId)`](../../src/api/hooks/useScoutedPlayers.ts) →
`/v4/leagues/{leagueId}/scoutedplayers`, read as a set of player ids — one
request for the page, one set lookup per row. The same entry, read as rows
rather than ids, is the whole of the [*Scouting* view](#the-scout-list--scouting).
Its shape was **probed live on 2026-12-07** and is written up on
[the API page](../api/players.md#the-scout-list).

The club crests come from a third,
[`useTeamDirectory`](../../src/api/hooks/useCompetition.ts) →
`/competitions/{id}/table`, read as a `teamId → { id, name, image }` map. It is
the same cache entry the league table and the club pages use, cached ten
minutes; until it lands the rows simply show no crest.

The league's underpay setting comes from a second query,
[`useLeagueDetails`](../../src/api/hooks/useLeague.ts) → `/overview`, as
`allowsUnderpay`. It is cached ten minutes and the events page has usually filled
it already; until it lands, the dialog enforces no underpay rule at all rather
than guessing at one.

Each listing:

| Field | Meaning |
| ----- | ------- |
| `id`, `firstName`, `lastName` | Player identity — the market payload has first names, unlike the squad |
| `teamId`, `position` | Club and position (`'gk' \| 'def' \| 'mid' \| 'fwd'`) |
| `marketValue` | Current market value, € |
| `marketValueTrend` | `'up' \| 'down' \| 'flat'` |
| `price` | Asking price, € — may differ from market value on user listings |
| `expiresAt` | When the listing settles, epoch ms. **`undefined` on a manager's listing** — see below |
| `listedAt` | When it went up, ISO 8601 |
| `seller` | `{ id, name, image }`, **`undefined` for computer listings** |
| `status` | 0 = fit, otherwise injured/suspended/away |
| `offerCount` | Offers **this account can see** — see below |
| `ownOffer`, `ownOfferId` | This account's standing bid, and the id needed to withdraw it |
| `image` | Player image, CDN-relative |
| `startProbability` | Lineup-probability tier 1..5 from `prob`, when the payload carries it — gaps filled from the player detail, see below |

`staleTime` is **30 seconds** and the query polls at the same rate — prices and
countdowns are the most time-sensitive data Kickbase exposes.

The wire payload carries more still (`MarketPlayer` in
[`types.ts`](../../src/api/types.ts)), unmapped because nothing renders it yet:

| Wire field | Meaning |
| ---------- | ------- |
| `isn` | **New to the market today** — see the correction below |
| `p`, `ap` | Season points and average; absent for a player yet to appear |
| `plpim`, `ts` | The club's whole probable-XI poster and when it was last assessed — **not** a per-player icon, see [Codes](../api/codes.md#lineup-probability-prob) |
| `ofs[]` | The offers this account may see: `{ u, unm, uoid, uop, st }` |
| `iposl` | Position locked. `false` on every listing observed |

and the response has a top-level block beside `it`: `nps` (own squad size),
`tv` (own team value, **mapped** — the 33 % ceiling is measured against it),
`mvud` (when market values are next recalculated — 20:00 UTC), `dt` (the next
matchday deadline), `day`, `sn` (season).

## When a listing is sold

Two kinds of listing sit in the same array and they settle differently.

**Computer listings** (`seller === undefined`) carry `exs`, and it is a real
countdown — polled once a minute it decrements by exactly 60. So the sale time
is knowable in advance:

```
soldAt = <time the response arrived> + exs seconds
```

Verified end to end on 2026-09-04: *Da Costa*, listed `2026-09-02T05:26:45Z`,
counted down to zero at `13:26:45Z`, was gone from the next poll, and the
league feed recorded the sale at `13:27:00Z` — settlement lands within ~15 s of
expiry. Listing durations are not uniform (12 h to 2½ d were seen in one
league), so `dt + fixed duration` does **not** work; `exs` is the only source.

**Manager listings** (`seller` present) carry **no `exs` at all**. They stand
until the seller withdraws them or accepts an offer, so there is no sale
timestamp to predict — only `dt`, when it went up. The UI has to handle a
missing countdown rather than render `undefined`; the type says `exs: number`
today, which is wrong.

The *actual* sale, with its exact timestamp, is recorded in the league's event
log — `GET /v4/leagues/{leagueId}/activitiesFeed`, newest first, ~67 entries
deep, paged with `?start=&max=`. Type `15` is a completed transfer:

```json
{ "i": "12560937044", "t": 15, "dt": "2026-09-04T13:27:00Z",
  "data": { "pi": "1540", "pn": "Da Costa", "tid": "18",
            "t": 1, "trp": 12000000, "byr": "Marvin" } }
```

`data.t` is the direction — `1` bought off the market (`byr`, no seller), `2`
sold back to it (`slr`, no buyer) — and `trp` is the fee actually paid. Other
types in the feed: `3` a player being listed, `5`/`13` managers joining, `26` a
league milestone, `28` the league's founding. Per player, the same events are
available as
[`playerTransfers`](../../src/api/endpoints.ts) (`transferHistory`).

## Two things the old notes had wrong

**`isn` is not "listed by a user".** It marks a listing that is **new to the
market today**: it is `true` for exactly those whose `dt` falls after the most
recent 00:00 UTC, checked against 43 listings across two leagues. The marker
for a manager's listing is the presence of `u` (`seller`), nothing else. A
fresh listing appears roughly once an hour and the market holds ~21.

**`offerCount` is not "offers already placed".** It counts only the offers this
account is allowed to see, which on a computer listing means its own bid and
nothing else. *Da Costa* above showed `ofc: 0` in every poll up to expiry and
was then bought for 12.0 M against an asking price of 10.6 M — somebody else's
bid, invisible the whole time. Read `0` as "you have not bid", never as
"nobody has".

## Buying and selling — the endpoints, probed

The whole surface, read off the `Allow` header an `OPTIONS` request returns —
a wrong verb answers 405 and names the right one:

| Path (under `/v4/leagues/{leagueId}`) | Verb | Body | Answers |
| ------------------------------------- | ---- | ---- | ------- |
| `market` | GET | — | the listings |
| `market` | POST | `{ pi, prc }` | `{}` — lists your player |
| `market/{playerId}` | DELETE | — | `{}` — withdraws your listing |
| `market/{playerId}/offers` | POST | `{ price }` | `{ ofi }` — the offer id |
| `market/{playerId}/offers/{offerId}` | DELETE | — | `{}` — withdraws the offer |

Note the **inconsistent body spellings**: listing a player takes the wire-style
`{ pi, prc }` and rejects `{ playerId, price }` with a 500 `NotFound`, while
placing an offer takes the plain `{ price }` and rejects `{ prc }` with a 400
`InvalidData`. The offer id that comes back is just the bidder's user id, and
it reappears as `uoid` on the listing.

Neither a listing nor an offer moves money: budget was unchanged at every step,
and only settlement at expiry debits it.

All five were exercised against the test account on 2026-09-04 (list a player,
bid on a computer listing, withdraw both) and the account was restored — squad,
budget and lineup byte-identical to the capture taken first.

The page uses the two offer rows —
[`usePlaceOffer` and `useWithdrawOffer`](../../src/api/hooks/useMarketOffers.ts),
both invalidating `qk.market(leagueId)`. `useWithdrawOffer` is the app's only
`DELETE` and calls the axios instance directly rather than growing a `del()`
helper for one caller.

## What the league is selling — "Manager"

**Every listing put up by another manager, and nothing Kickbase put up
itself**: `/market/managers` —
[`ManagerListingsTab`](../../src/components/market/ManagerListingsTab.tsx). It
is the same rows as the market list, reading the same payload, and it is a
different purchase. A computer listing settles by itself at a fixed instant, to
whatever stands then; a manager's stands until he does something about it. The
first is a deadline and the second is an offer, and an ordering built on the
deadline has nothing to say about the offer.

**Ordered by the ask against the market value, cheapest first — the ratio, not
the difference.** An ask of two million is a bargain on one player and robbery
on another, and the premium over the market value is the figure that tells them
apart at every price. It is also the manager's own decision made visible: he
picked the number, where Kickbase charges the market value flat, so it is the
first thing worth knowing about his listing.

**The premium is drawn in the row**, in the panel Kickbase's listings spend on
their countdown:

```
┌────┬─────────────────────────────┬────┬────────┐
│ 👤 │ Kohr           8,400 M €    │ 🏠 │  +8 %  │
│    │ ABW · Marvin  ↘ −390.000 €  │ FCB│ über MW│
└────┴─────────────────────────────┴────┴────────┘
```

An ordering the reader cannot see is a mystery, and this one is the point. A
**percentage** rather than a sum, because that is what the sort compares and a
compact euro delta would not fit the panel; the exact difference is in the
panel's tooltip. Rounded to whole percent — 0.4 % over is at the market value
for every purpose — and the **word carries the direction as well as the sign**,
because a green/red pair alone is unreadable to about one man in twelve.
**Amber** for a premium rather than red: paying over the market value is what
buying from a manager normally costs, not an error, and red belongs to what
Kickbase would refuse. Green below, quiet at.

That panel is where the **seller's face** used to be, on a row that could turn
up anywhere in one mixed list. The face was answering "whose listing is this,
Kickbase's or a person's?" — which is now what the tab itself answers. His name
stays on the row's second line.

The row is otherwise unchanged, bid dialog included: a bid on a manager's
listing is the same bid, seeded the same way and counted against the same 33 %
ceiling, so both buying views share the page's `#offer:` dialog.

**Your own listings are not here.** They are the *Gebote* tab's subject, and a
row built for buying would be the wrong thing to do with them.

## The bar, and which tabs it has

The view is a **path segment**, switched by a
[`BottomTabBar`](../../src/components/ui/BottomTabBar.tsx) as on every other
multi-view page: the thumb is already at the bottom of a list you scroll, and
each view is then linkable and survives a refresh.

**A tab appears only when its side is inhabited**, and the bar only when two of
them are — a tab that opens an empty view is a question with one answer, and a
one-tab bar spends a row of screen height offering no choice. So a manager who
is only buying from Kickbase sees no bar at all, exactly as before; the league
selling something adds *Manager*, a scout list with anybody on it adds
*Scouting*, a Bundesliga league adds *Lab*, and a listing of his own adds
*Gebote*. The order is fixed and the optional tabs are inserted into it rather
than appended, because it is the market's own order: the house, the league, the
players you are watching, the players nobody has, then you.

**The Lab is the one tab that does not wait for a payload.** The pool of
players nobody owns is never empty, so "inhabited" would always be true; what
decides it is whether the [pointcast](../pointcast.md) publishes for the
competition at all, which is the Bundesliga and nothing else. Elsewhere the tab
is not drawn, and a URL that reaches `/market/lab` anyway keeps the tab and is
told why ([below](#the-scouting-lab--lab)).

**Five tabs still fit a 360px phone.** With the menu shortcut beside them the
bar switches to its dense spacing, and the shortcut is a thin 32px cell rather
than a sixth tab: what is left is about 59px a tab, and *Scouting*, the longest
label, needs about 50 of them at 11px.

**An empty scout list is no tab, not an empty state.** A manager who has never
marked anybody is not being taught a feature by a view with nothing in it, and
the place the feature *is* taught is the toggle on a player's own page.

A view reached **by URL** keeps its tab and the bar whatever the data says, so
a bookmark to a side that has since emptied still has a way back rather than
being a dead end. Each of the five routes is registered unconditionally for
the same reason — no route can know what the payload holds.

**Two tabs carry a badge**, and both count something that lands while you are
looking at another view:

- *Gebote* — the bids standing on your listings.
- *Scouting* — the players on your list who have turned up on the market
  **since you last opened it** ([below](#the-badge-and-what-it-remembers)).

*Manager* has none. A listing appearing there is news about the league, not
something waiting for an answer from you, and a badge that counts everything
counts for nothing. Both badges are silent at zero.

## The scout list — "Scouting"

Route `/leagues/:leagueId/market/scouted` ·
[`ScoutedListTab`](../../src/components/market/ScoutedListTab.tsx) ·
[`ScoutedRow`](../../src/components/market/ScoutedRow.tsx) ·
[`scoutedList.ts`](../../src/components/market/scoutedList.ts)

**The players you have marked, and where each of them is.** Kickbase's own
*Scoutliste*, read as a view of the market rather than a page of its own: it
is the same question the market asks — *who can I buy* — narrowed to the
players you already decided to care about. Anywhere else and you would have to
leave the market to find out.

```
[ ⚙ Auf dem Markt · Ohne Besit… │ Marktwert ]   [ 🗑 Leeren ]   ← the two controls

┌──────┬──────────────────────────┬────────┬───┐
│      │ Füllkrug  [neu am Markt] │ 3 Std. │   │
│  👤  │ ANG          26,78 M €   │ 22:48  │ 🗑│
│      │ Von Kickbase angeboten   │        │   │
└──────┴──────────────────────────┴────────┴───┘
   who     him · what he is worth    when    off
```

Three lines in the same two lanes the market rows use, so the two lists read
as one app: the name, the market value over the position, and **who has him**
on the line a market row spends on the overnight move. The asking price, when
there is one, sits at the right of that third line in the accent — it is the
one figure on the row that can be acted on today. At the end, past the panel,
a bin ([below](#removing-a-player-from-the-row)).

**The whole row opens his page.** There is no second destination worth
splitting it for: a scout list is read to decide *about* a player, and his page
is where the history that decides it lives. Bidding stays on the two market
views, which is where a bid is a thing you can actually make.

### One request, and a join

The scout endpoint answers with a small player row each — name, club, position,
market value, availability, **who owns him** and **whether he is listed** — so
the list costs **one request** however many players are on it. See
[the API page](../api/players.md#the-scout-list).

What it does not carry is a **price or an expiry**. Those come from the market
response the page has already fetched for its other views, joined by player id
in [`scoutedRows`](../../src/components/market/scoutedList.ts). A marked player
the market payload has not caught up with keeps his "auf dem Markt" line and
simply shows no figures — the two sources poll separately, and a guessed price
would be worse than a missing one.

**It is the one view that renders before the market has landed**, and after the
market has failed: its own query is what it is built from, and the listings are
only the join. A market still in flight is a scout list with three figures
missing rather than a skeleton. Its own query is the one it waits on and the
one it reports: a skeleton while the list is in flight, an `ErrorState` with a
retry if it fails.

**Reached by URL with nothing on the list** — a bookmark, a link — it says the
list is empty and where marks are made, since the tab that would normally stand
in for that is not drawn for an empty one.

### Sort and filter — one button, one sheet

[`ScoutedFilterSheet`](../../src/components/market/ScoutedFilterSheet.tsx)

Three questions, ten options, all behind a single button at the top of the
list:

| Question | Param | Options |
| -------- | ----- | ------- |
| Sortieren nach | `?sort=` | *Zuletzt hinzugefügt* (default), *Name (A–Z)*, *Position*, *Marktwert* |
| Transfermarkt | `?on=` | *Alle* (default), *Auf dem Markt*, *Nicht auf dem Markt* |
| Besitz | `?own=` | *Alle* (default), *Ohne Besitzer*, *Einem Manager gehörend* |

The default is never written to the URL — a parameter naming the absence of a
choice is noise in a shared link — and every write uses `replace`, so twenty
changes of mind leave one history entry behind.

**Why a sheet and not chip rows.** Three questions as chips is three labelled
rows above the list: on a phone that is most of the first screen, the list a
reader came for starts below the fold, and two of the three rows are answering
a question nobody is currently asking. The market's own **position chips**
stay chips — one question, five one-word options, changed constantly while
scanning. That is the case a chip row is for, and this is not it.

The button is **not** the bare word *Filter*. It prints what is currently being
shown (*Auf dem Markt · Ohne Besitzer*) with the ordering after a divider, and
takes the accent while anything is hidden. A chip row gave that away for free;
a button has to earn it back, or the state of the list becomes invisible.

**Inside the sheet the options wrap**, and they are the only ones in the app
that do. The no-wrap rule exists because a wrapped row in a page header eats
vertical space the list needs, and because landing the swipe on a real phone
took a report from one — neither applies inside a sheet that is already the
whole decision and has room to be tall. A horizontally scrolling row in a modal
hides options behind a gesture nobody expects there.

**It applies as you tap**, with no *Anwenden*: each choice is one of three in
its group, the list behind the sheet is redrawn before it closes, and banking
the changes would need a cancel as well.

**The two cuts intersect.** *Auf dem Markt* plus *Ohne Besitzer* is "free
agents Kickbase has listed", which is an ordinary thing to go looking for —
and the reason they are two controls rather than one list of five options:
*is he for sale* and *does anybody own him* are different questions, and
`onm`/`iotm` answer them independently
([below](#the-owner-panel)).

The **position chips** the other buying views carry are deliberately absent:
this list is already cut to a handful of players you chose by hand, and cutting
it again by position is what the *Position* sort does without hiding anybody.

### "Zuletzt hinzugefügt" is the response's own order

There is **no timestamp anywhere on the scout endpoint**. The sort is
therefore not a sort at all — it is the API's order left alone — and it was
[verified to be newest-first](../api/players.md#the-order-is-newest-first-and-it-is-the-only-date-there-is)
before it was given that name: players marked seconds apart come back
newest-first regardless of id, with id-ascending as the only tie-break among
marks made inside the same second.

The other three orderings **break their ties on that same order**, so two
defenders sort newest-marked first and so do two players sitting on the
half-million floor — a great many unlisted players share that figure, and an
ordering that reshuffled itself between renders would be worse than no
ordering.

*Name (A–Z)* sorts with `localeCompare(…, 'de')` rather than `<`: code-point
order files *Özcan* and *Ünal* after Z, which is not where a German reader
looks for them.

### No "seit dem Scouten" figure, and why

The obvious column — *what has his market value done since I marked him* —
**is not here**. It needs an instant to measure from, and the API has none: no
scouted-at on the list, nothing on the writes, no value captured at the mark.
The [market-value history](../api/players.md#get-v4leaguesleagueidplayersplayeridmarketvaluetimeframe)
would supply the other half of the sum perfectly well; the half that is missing
is the one that cannot be derived.

A figure computed from a date this app invented — first time *litbase* saw him
on the list, say — would look measured and would not be, and would be wrong for
every player marked in the Kickbase app. So the column does not exist and
neither does the sort.

### The owner panel

The payload names a player's owner and gives **no owner id**, so the face at
the end of the row is found by matching the name against the standings
([`useRanking`](../../src/api/hooks/useRanking.ts), fetched only on this view
and cached ten minutes). A name the standings do not hold draws initials, the
same bargain the [feed](../../src/components/events/ActivityFeed.tsx) makes.

The panel answers *when* where there is a when — a Kickbase listing settles at
a fixed instant, and the countdown is the market row's, down to the clock time
under it. A manager's listing never settles by itself, so it shows whose he is;
a player nobody owns and nobody has listed says `frei`.

`onm` and `iotm` are two different questions and all four combinations occur —
see [the table](../api/players.md#onm-and-iotm-are-two-different-questions).
The row's third line spells each of them out:

| State | Line |
| ----- | ---- |
| free, unlisted | *Niemandem gehörend* |
| on Kickbase's market | *Von Kickbase angeboten* |
| owned, not for sale | *Gehört Marvin* |
| a manager is selling | *Marvin bietet ihn an* |

### The badge, and what it remembers

The tab counts **players on your list who have turned up on the market since
you last opened it**. Nothing on Kickbase's side records when anybody last
looked at anything, so what is kept — per league, in local storage — is the
**set of ids that were listed at the last visit**
([`useScoutedSeen`](../../src/components/market/useScoutedSeen.ts)). A listing
comes and goes; a player who was already on the market an hour ago is not news
now, even though the market has turned over twice since.

Opening the list **is** the acknowledgement, and it is taken on arrival rather
than on leaving: a reader who opens it and closes the app has been told. The
gold edge on the new rows does not move while they look — the set is read once
when the page mounts, and the write goes past it.

**A reader with nothing remembered gets no badge**, rather than one counting
their whole list. "All of this is new" is true, useless, and impossible to
clear by looking.

### Removing a player, and taking it back

**Swipe a row left** to take a player off the list
([`SwipeToRemove`](../../src/components/ui/SwipeToRemove.tsx)) — the row
follows the thumb from the first millimetre over a red ground that brightens
once lifting would commit, which is the whole of the affordance. The gesture
resolves to one axis within 10px so a vertical drag still scrolls the list, and
it claims the horizontal one with `preventDefault()` on a non-passive listener
— which is also what stops an iOS home-screen app reading it as *back*, the
same problem the chip rows solve the same way.

A touch gesture has no accessible form, so the row also carries a **bin
button** in a 36px column at its end. The removal is optimistic: the mutation
drops the entry from the cached list before the request goes out, and a refusal
puts it back with a line under the list saying so.

#### The undo toast

**The row leaving is the right feedback for the act and no feedback at all for
*which* player.** So a removal that the server confirms raises a
[`Toast`](../../src/components/ui/Toast.tsx) above the bottom bar — *Füllkrug
ist nicht mehr auf deiner Scoutliste* — with **Rückgängig** beside it, for six
seconds. It is the app's first toast, and the shape of event it is for is
narrow: an action that succeeded, left nothing on screen, and can be reversed.

- **It waits for the server**, where the row did not. "He is off your list" and
  an offer to put him back are both untrue of a write Kickbase refused, and
  that case has its own line under the list.
- **The undo is optimistic and complete**, because the row that comes back is
  the row the server gave us in the first place — held onto by the view for
  exactly this. It is the one add on the scout list that is written into the
  cache; every other one waits for the refetch, since a player id is not enough
  to build an entry from without inventing three of its fields
  ([API layer](../api-layer.md#query-hooks)).
- **He comes back at the top**, not at his old place, because re-marking him
  makes him the most recent mark and the list is newest-first. The optimistic
  write puts him where the server will.
- **A second swipe restarts the clock** rather than stacking a second toast:
  it is keyed on the player, so it is always about the last one removed.

### Emptying the whole list

A **bin disc at the right-hand end of the control line**, above the list — not
under it. It was under it first, on the reasoning that a destructive bulk
action belongs past the thing it destroys; that was wrong in practice, because
a list twenty rows long then hides it behind the whole of itself, and somebody
who has decided to be done with the list will not scroll to the bottom looking
for the way out.

**It says *Leeren*.** A bare bin disc was tried first and is not enough: this
is the one control on the view that cannot be undone, and a glyph has to be
recognised before it can be avoided. The filter beside it gives up the width
instead, truncating its summary — a filter with a shortened label is still a
filter, where a bin without a word is an unlabelled risk.

What keeps the two apart is then **weight, not shape**: the filter is the
line's subject and takes the accent while it is hiding somebody; this stays
`faint` at rest and only goes to the negative border, tint and glyph under the
finger. A red button sitting permanently over a list makes the list look like
it is in trouble.

The spoken label is longer than the visible one — *Scoutliste leeren — alle 14
Spieler entfernen* — because a screen reader has no list in front of it to say
what is being emptied or how much of it. The
[dialog](../../src/components/market/ClearScoutListDialog.tsx) it opens names
the act and the number again before anything happens, asking for a **two-second
hold** rather than a tap.

It is the second thing in the app that cannot be taken back, and the first was
selling a player, which had this
[`HoldButton`](../../src/components/ui/HoldButton.tsx) first (and has since
moved to a [tick](squad.md#selling)), for the same reason: a
confirmation dialog is answered by the reflex that got you there, and two
seconds of deliberate contact is a different kind of answer.

**There is no undo here when a single removal has one.** One player is one
`POST` and the row to restore is in hand; twenty would be twenty requests
against a list the app no longer holds a copy of, and a half-failed restore is
worse than none. The dialog says so rather than leaving it to be found out.

It calls the **bulk `DELETE`** on the collection — the one scout path this
reference had listed as declared-but-never-called. It was probed with it:
`200 {}`, and idempotent on an already-empty list.

> **A private note per player was built and then taken out again** on the same
> day, at Andreas's call: it would not be used. Kickbase has nowhere to put one
> anyway — the scout paths take no body at all, the player id *is* the request
> — so it had been local to one browser, which is most of why it was not worth
> the row it cost.

## The Scouting-Lab — "Lab"

Route `/leagues/:leagueId/market/lab` ·
[`ScoutingLabTab`](../../src/components/market/ScoutingLabTab.tsx) ·
[`scoutingLab.ts`](../../src/components/market/scoutingLab.ts)

**Every player no manager in the league owns, ordered by what the pointcast
expects him to score on the coming matchday.** The *Markt* view shows the dozen
players Kickbase has listed today; this shows the whole pool they are drawn
from, and where today's dozen rank in it. A listing worth chasing stands out
by its rank, and a strong free player who is not listed yet is one to watch
for. Named *Lab* because *Scouting* is taken by the scout list, which stays as
it is.

```
[ 7  Auf dem Markt ]                          ← the one filter

┌──────┬─────────────────────────┬─────┬──────┐
│      │ 1 Kleindienst ANG 3 Std.│     │  ◎   │
│  👤  │                8,21 M € │ FCB │ 182  │   ← listed: accent edge,
│      │ ★ Startelf 82 %  Gebot  │ 🏠  │ Pkt. │     asking price, time left
├──────┼─────────────────────────┼─────┼──────┤
│      │ 2 Stach MF              │     │  ◎   │
│  👤  │                4,10 M € │ SVW │ 151  │   ← not listed: market value
│      │ ? Fraglich              │ ✈   │ Pkt. │
└──────┴─────────────────────────┴─────┴──────┘
```

### One sort, one tie-break

**Expected points, highest first, and nothing else to choose — and the
reader's own figure wins.** Where he has typed a guess for the matchday, that
is the figure the row shows and the list sorts by; everywhere else it is the
pointcast's `xP`. The same rule as every other expected-points screen
([`expectedPointsView`](../../src/lib/expectedPoints.ts)): a guess is the
reader correcting the model, and a list ordered by the figure he has overruled
would be ordering by a number he no longer believes. (The first version sorted
by the raw pointcast only; Andreas reversed that on 2026-12-14.) Equal
predictions are common at the bottom of the file, so ties break on market
value, then name (German collation), then id — a total order, so rows never
swap between renders.

**The page's matchday, or the next one when its file is gone.** The run
publishes only the coming matchday and drops the last, so from the morning
after a matchday's first kick-off `useCurrentMatchday` still names the one
being played (13, on 2026-12-14) while only 14 has a file. On a 404 for the
page's day the Lab asks for the next one, and a line above the list names the
matchday the figures are for, so the switch is never silent.

A player the file has no prediction for is not in the list.

### Three sources, one join

| Source | Gives | Cost |
| ------ | ----- | ---- |
| [`usePointcast`](../../src/api/hooks/usePointcast.ts) | the whole Bundesliga's predictions | one static file, the same cache entry the market rows' matchday marks read |
| [`useLeagueOwnership`](../../src/api/hooks/useLeagueOwnership.ts) | player → manager, off every manager's squad | one request per manager, only while the Lab is mounted |
| the market payload | Kickbase's live listings (`seller` absent) | nothing — the page already holds it |

**Nothing is drawn until every squad has arrived.** Absence from the ownership
map only means "free" once the map is complete; a half-loaded one would offer
half the league's players as free agents. The view waits on a skeleton until
`isComplete`, and says so if a squad fails, with a retry.

The market is only a join, so — like the scout list — **the Lab returns before
the market query's pending and error branches**. A market still in flight is a
list whose listed rows light up a moment later. The one exception is the
filter: with it on, "nobody is listed" would be said before the listings had a
chance to arrive, so it waits for the market and reports the market's error.

### Rows, and what a tap does

The **expected points** are the row's subject: the panel at the end, with the
model's 20–80 % range in its tooltip. It is **a button of its own** — a sibling
of the row's link or bid button, not inside it — and opens the
[expected-points sheet](../../src/components/squad/ExpectedPointsDialog.tsx) at
`#expected:<playerId>`, the same dialog the Kader uses, filed under the
matchday the prediction is for. A saved guess re-sorts the list at once. The
colour says whose figure it is, as the badge does everywhere: the forecast
amber for the model's, the accent — with *deine* under it — for the reader's
own. The rank leads the name, because on a list of three hundred
"where is he in it" is half of what the figure means.

The third line is **will he play**, in two voices side by side: Kickbase's own
lineup tier as its icon — star, check, question mark, exclamation mark, cross,
the [`StartProbabilityBadge`](../../src/components/squad/StartProbabilityBadge.tsx)
the Kader and the market rows draw — then the model's reading: *Verletzt*,
*Fraglich*, *Gesperrt*, *Fehlt* when the file says so, otherwise its start
chance. The tier comes off the **club squads** (`teamprofile` carries `prob` on
every player, probed 2026-12-14) that the rows already fetch for portraits —
same query keys, so no extra request — and a listing's own `prob` wins where
the market payload carries one.

Between the lane and the points sits **the opponent**: his club's fixture on
the matchday the prediction is for, as the market rows draw it — the opponent's
crest with a home-or-away chip — out of the season schedule the page already
holds.

A **listed** row wears the accent — edge and ground, the colour the app spends
on "you can act on this" — shows the **asking price** in the money column, the
**time left** at the end of the name's line, and **your standing bid** when
there is one. Tapping it opens the same [bid dialog](#the-bid-dialog) the
*Markt* rows open, at the same `#offer:` hash; the portrait still opens his
page. An **unlisted** row is one link to his page — there is nothing to bid
on. The page's clock runs on this view too, so the countdowns move.

### The two toggles

**Auf dem Markt** cuts the list to the players Kickbase has listed right now,
with their number on the chip. It lives in the query string as `?on=market` —
the scout list's spelling of the same question — so it survives a refresh;
*off* writes nothing.

**Mein Kader** adds rather than cuts: the viewer's own players are laid into
the list wherever their predictions put them, as a yardstick — a free player's
figure means most against the players you would drop for him. The chip
carries how many of yours the file has a figure for. `?own=mine`, the scout
list's ownership parameter with a value of its own.

An own row is set apart **in ink, not a colour** — an ink edge on the raised
`surface-2` ground and a *Kader* pill after the name — because every colour is
already spoken for here: accent is "listed, you can bid", gold the scout list,
green a win. It links to his page like any unlisted row. The ownership map
knows the viewer (`useLeagueOwnership` is passed his id), which is what lets
his players back in while every other manager's stay out.

**Together** they are the comparison the second toggle is for — what is for
sale today against what you already have — so *Auf dem Markt* keeps the own
rows. It never shows *only* them: with nobody listed, the empty state says so.
The caption above the list counts both, *7 auf dem Markt + 15 aus deinem
Kader*. Toggling either starts the list again at its first batch.

### Batches, and why portraits are the reason

The list is drawn **25 rows at a time**, and the next batch when the end comes
within 400px of the screen (an `IntersectionObserver` sentinel, with a button
for whatever has none). Everything is in memory already; what the batches
bound is the **club squads**. The pointcast file pictures nobody and carries
no Kickbase tier, so
[`usePlayerPortraits`](../../src/api/hooks/usePlayerPortraits.ts) and
`useClubStartProbabilities` beside it ask the clubs of the rows on screen for
their squads, and scrolling is what pulls in the next clubs.

### When he was last on the market — a look back

Most players in the Lab cannot be bought until Kickbase happens to list them,
so the money line carries, small and faint at its left, **when each one was
last on the market**. Context only: it is **not a sort criterion** — the list
stays ordered by expected points — and **not a forecast**. Kickbase publishes
no rule for when a player is listed again, and the line's tooltip says so,
because "seit: 40 Tagen" beside a price reads easily as "due any day now".

**The source** is six weeks of the league feed, listings and transfers only —
`activitiesFeed?filter=3,15&start=…&max=500`, paged until the oldest entry is
past the window or the feed ends
([`useMarketHistory`](../../src/api/hooks/useMarketHistory.ts)). Six weeks were
359 and 482 entries in the two leagues probed on 2026-12-14, so one request.
Fetched only while the Lab is open, held for an hour, under its own query key
(`marketHistory`) so a settling auction does not refetch it.

**The rule** reads each player's **newest** entry
([`lastOnMarket`](../../src/components/market/scoutingLab.ts)). Everybody in
the Lab is free today, which is what makes one entry enough:

| Newest entry | Means | Row says |
| ------------ | ----- | -------- |
| `3` — listed | Kickbase listed him and nobody bought him | *Bei Kickbase seit: 12 Tagen* |
| `15`, `t: 2` — sold to Kickbase | back at Kickbase that day, not listed since | *Bei Kickbase seit: 5 Tagen* |
| none in the window | — | *Bei Kickbase seit: über 6 Wochen* |
| `15`, `t: 1` — bought by a manager | contradicts the squads, which say he is free | nothing |

**One wording for both kinds of entry.** The first version said *zuletzt
gelistet vor 12 Tagen* for one and *seit 5 Tagen bei Kickbase* for the other,
and to the reader those were the same thing said twice: either way he has been
Kickbase's, and unlisted, since that day. So both are *Bei Kickbase seit:*,
counted from the newest entry — the day a listing went up, or the day a
manager sold him back. The tooltip carries the date. *1 Tag* in the singular,
*heute* for today rather than "0 Tagen"; days are calendar days on the
reader's wall, not 24-hour periods.

**A player listed right now carries the line too**, so every row says the same
thing and a listing reads as *freshly back* or *gone unsold before*. His
newest entry is the running listing, which says nothing about how long he has
been Kickbase's, so it is skipped and the **next older** entry decides — an
earlier listing, or the sale back — with *über 6 Wochen* when there is none.
The cut is **by time, not by position**: every entry from the market
listing's own start (`listedAt`, the market's `dt`) on is ignored. The feed is
cached for an hour, so a listing that went up minutes ago may not be in it yet,
and "skip the newest" would then skip the wrong one; the market's `dt` and the
feed's entry were equal to the second on both listings probed (2026-12-14), so
the cut is exact. A listing without a `dt` gets no line. On a listed row the
line keeps its small faint type: the price and the countdown, both in the
accent, stay what the eye lands on.

Nothing is said about the reader's own players under *Mein Kader*, who are not
for sale. A feed that
**ends inside the window** (a young league) only vouches for what it holds:
*Bei Kickbase seit: über 9 Tagen*, counted from its oldest entry, and nothing
at all under a day. **Loading or failed**, the line is simply absent;
the list never waits for it.

**Checked against the real feed (2026-12-14).** The brief assumed a sale to
Kickbase leaves a listing (`3`) followed by the sale (`15`, `t: 2`). It does
not: all 4 sales to Kickbase in the test league have **no** listing before
them — selling to Kickbase is immediate. The rule holds anyway, since the sale
is then the newest entry by itself. Those 4 players were relisted 37–52 days
later. Across both leagues a player relisted after a listing waited 19 days at
the least and 51 and 71 days at the median — but with about ten listings a day,
six weeks still cover most of the pool: 407 of 409 Lab players in the test
league had a listing inside the window, 332 of 445 in the other.

### Empty and waiting states

| State | What it says |
| ----- | ------------ |
| Not the Bundesliga | *Das Lab gibt es nur in der Bundesliga* |
| Matchday, prediction or squads in flight | skeleton |
| No file for the matchday (404) | *Noch keine Prognose für den N. Spieltag* |
| The file failed otherwise | the error, with a retry |
| A squad or the standings failed | *Die Kader der Liga konnten nicht geladen werden …*, with a retry |
| The filter leaves no free player | *Gerade steht keiner davon auf dem Markt* |

## The selling side, when there is one — "Gebote"

**Your players, and what the league has bid for each of them**:
`/market/offers` —
[`OwnListingsTab`](../../src/components/market/OwnListingsTab.tsx), the tab
that appears the moment a listing of your own is up and carries the badge
counting the bids on it.

It is **the third cut of the same payload, and costs no request.** A listing
names its seller (`u`) and the signed-in manager's id is on the session, so
"mine" is a filter — [`ownListingsOf`](../../src/api/models.ts); the bids
arrive with them in `ofs`. The thirty-second poll — already running for the
market list — is what keeps the tab live.

**You are told about a bid without being here.** The shell's
[offer notice](../routing-and-layout.md#the-notification-row) is a row under
the app bar, on every page of the league — this one included — counting the
bids standing on your listings and linking straight to this view. It reads them out of this same
payload with the same query key, which is what makes the market's poll run
app-wide: a bid stands until it is answered or pulled, and a view nobody opens
on the off-chance is not where it should first be seen. Its count and the badge
on the *Gebote* tab come from one function
([`offersReceived`](../../src/api/models.ts)) so the two cannot disagree.

One card per listed player: the player and the ask as the header, the bids
under it, highest first, and a closing line comparing the best of them with the
price asked. Two things to tap, which are the seller's two decisions:

| Tapped | Opens |
| ------ | ----- |
| The player | The **price dialog** — [`ListPlayerDialog`](../../src/components/player/PlayerSaleDialogs.tsx), re-pricing and *Vom Markt nehmen* included: the same dialog the [player page](player-detail.md#what-the-owner-can-do) opens, not a second implementation of it |
| A bid | The **accept-or-decline dialog**, [`AcceptOfferDialog`](../../src/components/player/PlayerSaleDialogs.tsx) — hold to accept, a second question to decline |

Both are addressed **by id and resolved against the current listings** rather
than held as the object that was tapped: the market refetches under an open
dialog every half minute, and a withdrawn listing or a pulled bid closes its
dialog instead of settling against a snapshot. The bid rows are shared with the
player page ([`ReceivedOfferRow`](../../src/components/market/ReceivedOfferRow.tsx)),
and their **faces come from the standings** — `ofs` names the bidders (`unm`)
and does not picture them, the reverse of the transfer history's problem.

> **That other managers' bids appear in `ofs` at all is unproven** (**?**).
> Probed 2026-09-08 against three own listings, which had no bids to carry — a
> solo test league produces none. The per-player endpoint the player page uses
> says exactly the same thing about the same field, so an empty card means
> "none Kickbase is showing you".

The rest of the selling side is on the
[player page's Transfers tab](player-detail.md#what-the-owner-can-do), next to
the player being sold: putting him up in the first place, and selling **back to
Kickbase** at market value — which is also on the squad's
[sale calculator](squad.md#selling), firing `POST /market/{playerId}/sell` per
player behind a two-second hold.

## Not built yet

**A price-band filter.** The position chips are built
([above](#the-position-filter)); a band would be the other obvious cut, and
twenty-odd rows do not need it yet.

**A "nur fitte Spieler" cut.** Now that the rows say who is injured, hiding
them is one chip away — but an injured player with three weeks to go is still
worth buying cheap, so the mark may well be the whole of what was needed.

**Filtering the *Manager* tab by seller.** With three managers selling four
players each it would earn its keep; a solo test league produces nothing to
filter. The sort by premium is the ordering that answers the buying question,
and grouping by manager would answer a different one.

**A "seit dem Scouten" column on the *Scouting* view**, and the sort that would
go with it. Not a matter of effort: the scout endpoint carries no timestamp of
any kind, so there is no instant to measure a market-value move from. It stays
here because the day Kickbase adds one, the
[history endpoint](../api/players.md#get-v4leaguesleagueidplayersplayeridmarketvaluetimeframe)
already supplies the other half of the sum. See
[above](#no-seit-dem-scouten-figure-and-why).

> Marking a listing of your own in the *Markt* list used to sit here: the rows
> are built for buying, and one of yours read like anybody else's. The
> three-way split settled it — your listings are no longer in either buying
> view, only in *Gebote*.
