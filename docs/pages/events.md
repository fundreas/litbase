# Events

[← Back to index](../README.md) · Route `/leagues/:leagueId/events` ·
[`src/pages/EventsPage.tsx`](../../src/pages/EventsPage.tsx)

**The league's event log, and nothing else** — the landing page of a league.

## What this page used to be

It was the *Dashboard*: four stat tiles (budget, team value, points, placement)
over a top-three preview of the standings, with the feed added underneath. All
of it came off on 2026-09-07, because none of it was the only place to read
what it said:

| What it showed | Where it already was |
| -------------- | -------------------- |
| Budget, team value | The app header, on every page |
| Points, placement | [Rangliste](ranking.md), in full and for everyone |
| Squad size | A number nobody arrives asking for |
| Top three | [Rangliste](ranking.md), one tap away |

What was left was a summary of pages that summarise themselves. The feed is the
one thing here that exists nowhere else: what has happened in the league since
you last looked. So it *is* the page.

The old URL `/leagues/:leagueId/dashboard` still resolves — it redirects, since
it is what bookmarks and shared links point at. The drawer entry is
*Aktivitäten*.

## Layout

```
  Feed

  ( Alle ) ( 📰 News ) ( Transfers )

  ┌─────────────────────────────┐
  │ (📰) Olise fit für Samstag  │
  │      Michael Olise · Fit    │
  │ (🏆) Tormaschine            │
  │      +250.000 €  vor 5 Min. │
  │ (🏳) Spieltag 2 ist beendet │
  │      Du wurdest 1.          │
  │ ▌P▌ Adeline      → (L)      │
  │     5,6 Mio. €    vor 3 Std.│
  │ ▌P▌ Güther       ← (Y)      │
  │     2,4 Mio. €       gestern│
  │ …                           │
  │         ── lädt weiter ──   │
  └─────────────────────────────┘
```

The heading is **Feed**, and there is no subtitle.

It was the league's name over *Was in der Liga passiert ist* — the league's
front door naming itself. Both came off: the league is named in the
[header](../routing-and-layout.md#header) and at the top of the drawer on
every screen, so repeating it here spent the widest line on the page on
something the reader already knew, and the subtitle described a list that is
directly underneath and describes itself.

## Data

| Query | Supplies |
| ----- | -------- |
| [`useActivities(leagueId)`](../../src/api/hooks/useActivities.ts) | The event log, 25 entries a page |
| [`useRanking(leagueId)`](../../src/api/hooks/useRanking.ts) | Manager avatars for the transfer rows, by name; and whether the league plays duels |
| [`useAchievement(leagueId, type)`](../../src/api/hooks/useAchievements.ts) | Per achievement row: what it paid, how often it was earned |
| [`useMatchdayStandings(leagueId, day)`](../../src/api/hooks/useDuels.ts) | The ranking sheet a matchday row opens |
| [`usePlayerOffers(leagueId, playerId)`](../../src/api/hooks/usePlayerOffers.ts) | Your own **standing** bid, when a purchase sheet is opened |
| [`useActivityTransferDetail(leagueId, activityId)`](../../src/api/hooks/useActivityDetail.ts) | Per **purchase row**: the market value standing when the deal went through (`data.mv`), which is what the row's Aufpreis is measured against. On the sheet, also your own **beaten** bid |
| [`usePlayerMarketValue(leagueId, playerId)`](../../src/api/hooks/usePlayer.ts) | The market value on the day of the transfer — the same year of history the [player page](player-detail.md)'s market tab draws, from the same cache entry |
| [`usePlayerTransfers(leagueId, playerId)`](../../src/api/hooks/usePlayer.ts) | Per **sale row**, and again on the sale sheet: every hand the player has passed through — which is where the price the seller once paid is written down |
| [`useSquadNews(leagueId)`](../../src/api/hooks/useSquadNews.ts) | **LigaInsider's news about your own players** — one page per squad player, as feed rows. See [News in the feed](#news-in-the-feed) |

Only the first two load with the page. Of the rest, **two are asked per
transfer row** — the detail on a purchase, the transfer history on a sale —
because the figure each carries is what makes a transfer row worth reading;
see [The fee is not left to speak for itself](#the-fee-is-not-left-to-speak-for-itself).
The others are opened by the sheet a row opens.

## The rows

| Type | Row | Detail line | Leading | Tap |
| ---- | --- | ----------- | ------- | --- |
| Transfer — **buy** | **Adeline** | Fee, and the **Aufpreis or Abschlag** against the market value of the day, signed and coloured | The player's cutout, flush, as on the [market](market.md); on the right the dealing manager's avatar behind an arrow — **green, rightwards** | A sheet, see below |
| Transfer — **sale** | **Adeline** | Fee, and the **Gewinn or Verlust** against what the seller once paid, signed and coloured | The same portrait; the arrow **red, leftwards** | A sheet, see below |
| **Flip** | **Adeline** | `2,4 Mio. € → 2,9 Mio. €` and the margin, signed and coloured | The same portrait; on the right the manager behind a **both-ways arrow**, in the margin's colour | A sheet with the two halves dated, the margin, and both entries' comments |
| Joined / left | **Marvin** ist der Liga beigetreten · hat die Liga verlassen | — | Avatar, or a person icon | the **name** opens that [manager](manager-detail.md) — the one kind of entry that carries a manager's id |
| Matchday | **Spieltag 2** ist beendet | *Du wurdest 1.* — when you took part | **The manager who won the matchday, in a crown.** Flag until it lands | A sheet with the matchday's manager ranking, in **every** league — see below |
| Achievement | **Tormaschine** | `+250.000 €` in green, when it paid anything | Trophy, accent | A sheet: description, reward, how often earned |
| Login bonus | **Auflaufprämie** kassiert | Amount · day | Gift, accent — from the spec, never seen live | — |
| Founded | Liga **JSG Königslutter** gegründet | — | Tag | — |
| **News** | The **article's headline** | The player's name, and the category from `sm` up | His portrait with the article's **category icon in the corner** — a bandage for *Angeschlagen*, a pulse for *Fit*, a newspaper for a category the app does not know; see [the table](../ligainsider.md#categories-as-icons) | The **article on LigaInsider**, in a new tab — a link, not a sheet |

**Listings are left out.** A player going up for sale is nine feed entries in
ten — Kickbase lists one about every hour — and the market page is where those
belong. The hook sends the API's `filter` with every *other* decoded type, so
the pages that arrive are the rows that render; filtering client-side would
have produced empty pages that stopped the scroll while the feed went on.

Every row carries the time on the right — `vor 5 Min.`, `vor 3 Std.`,
`gestern`, then the weekday and date — from
[`relativeTime`](../../src/lib/format.ts). Types the app has not decoded are
dropped rather than shown as a code.

**A comment count sits left of the timestamp** when there is one: a speech
bubble and a number, from `coc` on the entry. Kickbase's feed carries comment
threads and this app has no view for them, so the badge says a thing is being
talked about rather than offering to open it. It is absent at zero, which is
what all 620 entries across two leagues have read — see
[the API note](../api/leagues.md#get-v4leaguesleagueidactivitiesfeed).

### Two rows that are one move

Managers trade against Kickbase for the margin: buy a player the market has
underpriced, sell him back inside the day, keep the difference. The feed logs
that as **two rows** — a buy and a sell of the same player — often far apart in
the list, and a reader has to hold the purchase in their head until the sale
scrolls past.

So the two are drawn as the one move they were. A pair is a **flip** when

- it is the **same manager** and the **same player**,
- the purchase was **off the market and the sale back to it** — neither entry
  names a second manager,
- and the sale came **no more than 24 hours** after the purchase.

The merged row sits at the **sale's** timestamp and the purchase row
disappears. It carries both prices and the margin between them, green on a gain
and red on a loss, the same way every other gain and loss in the app is
coloured; `#activity:` still resolves the vanished purchase's id, onto the flip
it became.

> **Kickbase is named by *not* being named.** A transfer entry carries `byr`
> *or* `slr`, never both — the side the payload leaves out is Kickbase (see
> [the API note](../api/leagues.md#get-v4leaguesleagueidactivitiesfeed)). So
> "no other manager on either side" is read as *the buy has no seller and the
> sale has no buyer*, which is the only statement the feed makes about it. A
> manager-to-manager deal has never been observed and would presumably carry
> both names; if one ever arrives it is excluded by the same test, without a
> change here.

[`mergeFlips`](../../src/api/models.ts) does the pairing, and is covered by
[unit tests](../../src/api/mergeFlips.test.ts) — it is the one part of this
that can be wrong invisibly, a mis-paired double flip reading as a plausible
row with the wrong margin.

**Sales are walked oldest first, each taking the nearest free purchase before
it.** That is what makes a player flipped *twice* inside a day come out as two
flips rather than one flip and two strays: the earlier sale claims the earlier
purchase before the later sale can reach past its own.

**It re-pairs the whole loaded list whenever a page arrives**, because a
purchase and its sale can land on different pages — and the sale, being newer,
comes first. A sale whose purchase has not been fetched yet simply stays a
plain sale and becomes a flip when the page carrying its purchase lands.
**Nothing fetches on its account**: a feed that paged itself forward hunting
for partners would walk to the league's founding on one unmatched sale.

The merge is **display only**. Nothing about it is stored or sent — the two
entries are kept whole on the row, which is what the sheet, the comment counts
and the thread read back.

### What a transfer row knows, and what it does not

The feed names the dealing manager but carries **no id and no avatar** for
them, so the row looks the name up in the standings for a face; a manager who
has since left keeps initials. A sale is always *to Kickbase* — the API has
never shown a manager-to-manager sale — so there is one manager per row.

#### The fee is not left to speak for itself

A price on its own says nothing: three million is a steal for one player and a
ruinous overpay for another. So the fee line carries **the judgement beside the
figure**, the way a flip row always has — and in the same two colours, read
from the dealing manager's side.

| Row | Shows | Read from | Red / green |
| --- | ----- | --------- | ----------- |
| **Buy** | The fee, then `+1,08 Mio. €` — what the buyer paid over or under the market value standing that day | `data.mv` on [`useActivityTransferDetail`](../../src/api/hooks/useActivityDetail.ts), the feed entry read singly | An **Aufpreis is red** — paying over the market value is a paper loss the moment he lands in the squad — a **discount green** |
| **Sale** | The fee, then `+480 Tsd. €` — what the player made his manager in the end | The purchase, dug out of [`usePlayerTransfers`](../../src/api/hooks/usePlayer.ts) and paired to this spell by [`saleLedger`](../../src/api/models.ts) | **Gewinn green, Verlust red** |

Both figures used to live in the sheet alone, on the reasoning that a feed of
transfers would otherwise fan out into one request per row. It now does fan
out, deliberately: the whole point of a feed is to be read *down*, and a reader
had to open every row to learn which of the day's deals were any good. Each is
one small response, held for five minutes, and the sale's is the same cache
entry the player page's Transfers tab and the sale sheet already use.

**Only the difference is printed, never both ends.** A flip row can afford
`2,4 Mio. € → 2,9 Mio. €` because it has no other fee to show; a sale row has
its own fee already, and a second price ahead of the verdict pushes the
player's name into an ellipsis on a phone. The purchase price is on the row's
`title` and spelled out in the sheet.

The buy's premium is measured against **Kickbase's own `mv` for the deal**
rather than a value looked up in the player's series: it is exact, it is one
small response instead of a year of daily values, and it is still there for a
transfer older than the year the market endpoint serves. The exact market value
sits on the row's `title`, for a reader who wants to check the subtraction.

> **A row that cannot say stays quiet.** No skeleton is held open for either
> figure and nothing is guessed: while a request is out, and if it never
> answers, the row shows the fee alone. A **granted** squad player is the one
> case that is silent by design — he was dealt out at league start and has no
> purchase price, and the basis Kickbase books instead is the market value of
> that day, which would cost the row the year of values it is avoiding. That
> profit is the sale sheet's to state.

**A purchase opens a sheet** with the player, the fee, the manager who won him,
**what he was worth that day**, **what you bid** — standing or beaten — and
**the comment thread**. The bid is why the sheet exists: it is the only thing
about a transfer that is not already on the row, and the question a feed of
other people's purchases raises.

**The player's face and name are the link to his page.** There was a *Zum
Spieler* row at the foot of the sheet, which put the way out as far as possible
from the thing it was about and spent a line saying what a tap on a portrait
says for free. Everywhere else in the app a player's picture is how you reach a
player.

**The sheet has no close button** — see
[`InfoDialog`](../../src/components/ui/InfoDialog.tsx). A sheet that asks
nothing has nothing to dismiss: tapping outside closes it, so does Escape, so
does the back gesture.

**A bid that still stands and a bid that lost come from different places**,
and the sheet asks both.

| The bid | Read from | Field |
| ------- | --------- | ----- |
| **Standing** — the listing has not settled | [`usePlayerOffers`](../../src/api/hooks/usePlayerOffers.ts) on `/players/{id}/transfers` — **note the spelling**, a different endpoint to the `transferHistory` the player page uses | `uop` |
| **Beaten** — another manager won him | [`useActivityTransferDetail`](../../src/api/hooks/useActivityDetail.ts) on `/activitiesFeed/{activityId}`, the feed entry read singly | `data.do` |

The first was established on 2026-09-07 by placing an offer on the test account
and withdrawing it again: with no bid the response carries `ofs: []` and no
`uop` at all.

The second was established on **2026-12-03** on a real account that had been
outbid, because the test accounts could not produce a lost bid. **The player
endpoint sweeps a losing bid the moment the sale settles** — it answered
`ofs: []` with no `uop` for a player bought away from the viewer hours earlier
— while the feed entry's own detail still carried `do`, the exact figure the
account's owner remembered bidding. It is not time-limited either: of the 111
purchases in that league's last ten days, **18 carried `do`**, the oldest nine
days back, every one of them won by another manager and every one below that
entry's fee. Not one purchase the viewer won carried it. The measurement is
written up under
[Where a bid of your own can be read back](../api/leagues.md#where-a-bid-of-your-own-can-be-read-back).

So the sheet shows **at most one bid line**: the standing bid while there is
one, the beaten bid — labelled **überboten**, against the fee that took the
player — otherwise.

> **The sheet never claims you did not bid.** When neither endpoint answers,
> the line is simply absent. The API does not distinguish "you did not bid"
> from "no longer kept", so neither does the sheet, and nothing is
> reconstructed from the app's own state.

The offers request is made **when the sheet opens**, not per row. The entry's
own detail is asked a row earlier — it carries the market value the purchase
row holds its fee against — and either way only for a **purchase**: a sale goes
back to Kickbase, so there was no contest and there is no bid of yours to
show.

### What a sale is worth to the manager who made it

A **sale** opens a sheet of its own. There is no bid on it — the sale was to
Kickbase, so there was no contest — and the question a sale raises instead is
whether the seller did well out of the player. That takes the *other* end of
the spell: what he had cost, and when.

The sheet is the purchase sheet's shape with the bid swapped for a ledger:

| Panel | Reads |
| ----- | ----- |
| Head | The player's face and name, over **his market value today** — the fee is labelled below, and the head is where a reader wants to know what he is worth now. Links to his page, as on the purchase sheet |
| Dealer | Red arrow, leftwards, out of the seller's squad |
| The sale | **Verkauft für** · the fee · then, when the day is inside the year of values, **Marktwert am** *Fr., 4. Sep.* and the distance to it |
| The ledger | **Gekauft für** · the price he paid, dated, with how long the player stayed · then **Gewinn** or **Verlust** |
| Thread | The same comments the purchase sheet has |

The purchase behind the sale is not in the feed entry — it carries the seller,
the player and the fee and nothing else — so it is dug out of the league's
transfer history by
[`saleLedger`](../../src/api/models.ts), which reads the chain
[`usePlayerTransfers`](../../src/api/hooks/usePlayer.ts) already serves the
player page's Transfers tab, from the same cache entry.

**The acquisition is the newest one that is not newer than this sale.** That is
what makes it right for a player traded more than once: a manager who bought,
sold, bought again and sold again has two spells in the chain, and the older
sale has to pair with the older purchase rather than with whatever he did next.
A sale entry names nobody as receiver, so it can never be mistaken for a
purchase.

The seller is matched **by id where the standings still know him, by name
otherwise** — the feed carries only a display name (`slr`), and a manager who
has left the league no longer resolves to a member. Two managers sharing a
display name would be indistinguishable, as everywhere else the feed names one.

> **A squad player has no purchase price.** Kickbase deals the starting eleven
> out for nothing and books the market value of that day as the basis — the
> same reading `prlo` uses on the [player page](player-detail.md). So the
> ledger's first line says **Marktwert bei Zuteilung** rather than pretending
> to a fee, and where that day predates the year of values there is no basis at
> all: the profit line is dropped and the sheet says why, rather than measuring
> against a zero that would read as the whole fee being profit.

When the chain holds no purchase by that manager, the ledger is replaced by one
muted line saying so. The sale, its market value and the thread still answer.

### What the fee was worth on the day

A fee on its own says nothing. `18,2 Mio. €` is a steal for one player and a
panic buy for another, and the answer is the market value **at the moment of the
transfer** — not today's, which has moved every night since and, for a transfer
a reader scrolls back to, describes a different player.

So the sheet reads the year of daily values
[`usePlayerMarketValue`](../../src/api/hooks/usePlayer.ts) already serves the
player page and quotes the entry that was **in force when the deal settled**:

| Line | Reads |
| ---- | ----- |
| **Marktwert am** *Fr., 4. Sep.* | The valuation standing at that moment |
| **Aufpreis** / **Abschlag** | Fee minus that valuation, signed — `+1,2 Mio. €` |

**The day named is usually the day before the transfer**, and that is the point
rather than a bug in the label — see the box below. A deal struck on Saturday
afternoon is judged against Friday evening's valuation, because that is the
figure that was on the screen while the manager decided.

**Red for an *Aufpreis*, green for an *Abschlag*.** Paying over the market value
is an instant paper loss in the squad the player lands in, so the colours run
the same direction as profit and loss everywhere else in the app, read from the
buying manager's side.

**On a sale the same panel flips**, because the sign means the opposite thing
to the manager who dealt: being paid over the market value is a win, so *Über
Marktwert* is green and *Unter Marktwert* red. The
[player's transfer tab](player-detail.md) reads it the same way, for the same
reason.

[`marketValueAt`](../../src/api/models.ts) does the lookup by walking to the
**last entry whose recalc had already run**, rather than matching the date
string: the series has gaps — days before the player entered the competition
come back as `mv: 0` and are stripped — and a gap should fall back to the last
real valuation instead of answering nothing.

> **The `dt` stamp is settled, and the walk follows it.** Kickbase recalculates
> values nightly at 22:00 German time (20:00 UTC in summer; `mvud` on the market
> response), and the 28 transfers in the test league pin what the stamp means:
> **a value stamped `dt = D` is what that evening's recalc produced, in force
> until the next one** — see
> [the API note](../api/leagues.md#which-resolves-the-dt-stamp-on-the-market-value-series).
>
> So a transfer settled *before* ten in the evening — nearly all of them — stood
> against `dt = D-1`, and the walk cuts the series there. It used to cut at the
> transfer's own date, which was one recalc too new: every afternoon deal was
> judged against a valuation that did not exist yet, and an *Aufpreis* could
> read as an *Abschlag* purely because the player moved overnight.
>
> **There is still a cheaper answer for this sheet specifically.**
> `GET /activitiesFeed/{activityId}` returns the frozen valuation itself, in
> the same response as the buyer and the fee, and it matched the daily series on
> all 25 transfers that could distinguish a day. It also carries the buyer's
> **user id**, which the feed row lacks and currently recovers by matching a
> display name against the standings. The walk stays because the
> [player's transfer tab](player-detail.md) and the ownership card have no
> activity id to look up and need the same arithmetic.

It costs no extra request for a reader who then opens the player — same query
key, same cache entry as the market tab. And when the transfer predates the year
the API serves, or the player's first valuation in the competition, the sheet
says so in a line instead of drawing an empty panel.

### The comment thread

Kickbase's feed carries a chat thread per entry and the app has never shown one.
Both transfer sheets do now — a purchase and a sale alike: the comments, and a
box that posts on Enter.

**A flip's thread is both entries' threads.** A purchase can have been
commented on while the player was still in the squad, and the sale afterwards;
the merged row shows both, interleaved by time, and the row's comment count is
the two added up. **A new comment goes to the sale**, which is where the row
sits. Nothing is merged on Kickbase's side — the two threads stay two threads
there.

**It is fetched only when the entry says it has comments.** `coc` reads `0` on
all 620 entries across both probed leagues, so fetching on open would be one
request per sheet to be told "none" every time. Writing one turns it on for that
sheet, because by then there is something to read.

> **The comment's shape is a guess, and the app says so when the guess misses.**
> Nobody has ever commented in either league and the published spec leaves the
> item schema empty (`items: {}`), so there are two sources and neither knows.
> [`toActivityComment`](../../src/api/hooks/useActivityComments.ts) reads the
> spellings this API uses for the same things elsewhere — `comm` for the text,
> because that is what the `POST` body calls it, then `c` and `cmt`, with
> `unm`/`uim`/`dt` for the author and the time. A field that matches nothing is
> simply not drawn, so a miss costs a line rather than the sheet; and when rows
> arrive whose text it could not find, the thread says that in words instead of
> showing a column of blanks. **One real comment settles all of it.**

**The `POST` has never been fired.** `{ comm }` is Kickbase's own published body,
not a measurement, and it stayed that way deliberately: a comment lands in a
real league in front of real people, `OPTIONS` answers `allow: GET, POST`, and
there is no `DELETE` and no single-comment route — a probe would have been
permanent. So the first real exercise of it is somebody writing a comment they
meant to write, which is the only honest test it was ever going to get.

Posting invalidates the feed, because the entry's own `coc` moves with it.

### The crowned face on a matchday row

The feed entry names nobody — it carries the matchday and your own placement
and stops. But the question a settled matchday raises in a league is who took
it, so the row leads with **the winning manager, wearing a crown**.

It is free. The standings come from `/ranking?dayNumber=`, which is the **same
cache entry** the sheet that row opens reads, and the same one the
[Matchcenter](matchcenter.md) fills. So the row pays for a request the sheet would
have made anyway, and opening the sheet afterwards costs nothing.

The flag stays when nobody scored: a matchday every manager sat out sorts
alphabetically, and crowning the first name in the alphabet would be inventing
a winner.

### The sheet a matchday row opens

**Every league gets it.** A duel league used to have the row navigate straight
to `/duels?day=N` instead — which meant the one mode where a settled matchday
raises the most questions was the mode that never got its answer in place: the
feed was left behind for a page, and the ranking was another tap after that.

So the row always opens the ranking, and the link that *was* the row's whole
behaviour now sits beside the sheet's title:

| League | Head link | Goes to |
| ------ | --------- | ------- |
| Duels | **Duelle** › | `/matchcenter?day=N` — the [Matchcenter](matchcenter.md), on the pairings for the matchday the sheet is about |
| Any other | **Rangliste** › | `/ranking` — the season table. The Matchcenter there would be this sheet's own ranking again, one page further away |

Following it closes the sheet: it is a view of the page being opened, and left
stacked it would put an overlay over the answer.

The rows are [`ManagerRankingTab`](../../src/components/ranking/ManagerRankingTab.tsx),
the same ones the [Matchcenter](matchcenter.md)'s Rangliste draws — so in a duel
league **each row also says how that manager's duel went**: won, drawn or lost,
as an icon *and* the word, over the opponent's name, linking to the duel in
detail. In every league a row's manager half opens that manager's
[matchday](manager-matchday.md). The outcome is resolved against the opponent named in `hhoui` on this
same response, and `hhoui` is per-`dayNumber` — so it is the pairing of the
matchday the sheet is about, not of the current one.

That line is gated on the matchday being finished, because level at `0` in the
third minute is not a draw. Here the gate is hard `true`: the feed only ever
names a matchday that is over.

> [!NOTE]
> A matchday you sat out arrives with no day at all, and `?dayNumber=0` answers
> a ranking with every per-matchday field stripped — ten managers on nought
> points. There is nothing to open, so that row is not a button.

### The Dritte Halbzeit row

Directly under every *Spieltag N ist beendet* entry whose matchday is closed
sits a second, tinted row:

```
  ┌────────────────────────────────────────────┐
  │ 👑  Spieltag 11 ist beendet        vor 2 T │
  │     Du wurdest 3.                          │
  ├────────────────────────────────────────────┤
  │ 🍺  Dritte Halbzeit                      › │  ← tinted, no timestamp
  │     Der Report zu Spieltag 11              │
  └────────────────────────────────────────────┘
```

It links to
`/leagues/:leagueId/dritte-halbzeit?day=11` with one-shot navigation state
that starts the [report](dritte-halbzeit.md) on arrival — not `&play=1`, so a
refresh there lands on the button instead of refetching — because somebody tapping *Der
Report zu Spieltag 11* has pressed the button already and a door that opens
onto another door is not a shortcut.

**It is a derived row, not a feed entry.** Kickbase knows nothing about it, so
it carries no timestamp of its own and opens no detail sheet — either would
claim it was something that happened in the league. What it has instead is a
chevron, because it is the one row in this feed that leaves the page. It is
tinted rather than bordered: it belongs to the entry above it, and a border
would read as the start of a new one.

It appears only for a **closed** matchday, which is the same test the report
page runs before enabling its own button — so the row cannot offer a report the
page would then refuse to play. The schedule it asks for is the one every page
of the app already holds, so the row costs nothing.

### The Saison-Wrapped row

```
  ┌────────────────────────────────────────────┐
  │ 🏆  Saison-Wrapped ist da        vor 2 T › │  ← tinted, dated at release
  │     Die Liga bis Spieltag 14 · nur bis …   │
  └────────────────────────────────────────────┘
```

The second row of the app's own, and unlike the companion row **it is an
event with a time**: the [Saison-Wrapped](saison-wrapped.md) has a release
date, so the row is a `FeedWrapped` dated at `WRAPPED_RELEASE` and merged into
the feed in time order by the same
[`mergeNews`](../../src/api/models.ts) walk that places the articles. It
therefore sinks down the feed as the league carries on.

It is there for exactly as long as the banner on Dritte Halbzeit is —
[`isWrappedOpen`](../../src/lib/wrapped/release.ts): from the release until
matchday 15 kicks off, in a Bundesliga league. Only under *Alle*; not under
*Transfers* or *News*, and not on a manager's Verlauf.

Tapping it links to `/leagues/:leagueId/dritte-halbzeit` with
`START_WRAPPED_ON_ARRIVAL` and **starts the wrapped on arrival** — one-shot
navigation state again, so a refresh lands on the banner instead of refetching
a season.

### Your placement comes from the standings, not the feed

`pl` on a matchday entry counts **from zero**, where every other placement in
this API counts from one. Nothing in the payload says so, and it cost a wrong
number on this row until it was caught against a real league.

Rather than trust a `+1`, the row reads `mdpl` out of the standings it is
already loading for the crown. That is Kickbase's own placement and it is
exactly what the sheet shows, so the row and the sheet can no longer disagree.
The zero-based `pl` survives only as the fallback for the moment before the
standings land.

### The achievement's money is a second request

The feed entry names and describes an achievement but says nothing about the
reward, and neither does the list endpoint. Only
[`/user/achievements/{type}`](../api/README.md#what-the-app-does-not-use)
carries `er`, so each achievement row asks for its own type through
[`useAchievement`](../../src/api/hooks/useAchievements.ts) — a handful of
requests in a feed of hundreds, held for an hour. The sheet the row opens reads
the same entry for the count, so opening it costs nothing more.

### It loads as you scroll

The feed runs back to the league's founding, so it is paged: **25 entries a
request**, the API's own default, fetched with `start`/`max` through a TanStack
**infinite query**. A sentinel under the last row asks for the next page when
it comes within 200 px of the viewport, and shows a spinner while it lands. A
page shorter than 25 is the end — the response carries neither a total nor a
cursor, so that is the only signal.

The sentinel is also a **Mehr laden** button: it is what a keyboard user or a
browser without `IntersectionObserver` gets, and it is what a *failed* page
falls back to — it reads *Erneut versuchen* and waits to be tapped, rather
than retrying itself from a sentinel that never left the screen.

### The feed is about you

Two types are **personalised** by Kickbase: the matchday entry carries *your*
placement (and an empty payload if you sat the matchday out), and the
achievement entries are *your* achievements — another manager's never appear.
So *Du wurdest 1.* is the API's word, not a lookup, and the card reads
differently for every member of the same league.

That is also why those entries appear on the **viewer's own**
[manager page](manager-detail.md#verlauf) and on nobody else's: attributing the
reader's own achievements to a rival would be worse than leaving them out.

## News in the feed

[LigaInsider](../ligainsider.md) writes up what Kickbase does not — injuries,
line-up hints, transfer talk — and the app already reads it per
[player](player-detail.md#news) and per [club](team.md#news). What it did not
do was *tell* anybody: a reader had to open a player to find out that he had
been ruled out on Thursday.

So the news about **your own squad** is a kind of feed row.
[`useSquadNews`](../../src/api/hooks/useSquadNews.ts) reads **the first page
of each squad player's own LigaInsider page**, and
[`toFeedNews`](../../src/api/models.ts) turns the articles into rows. Everything
about it fails quietly: no proxy configured, a player the table does not know,
a page that will not load — the feed is the feed it always was. **Nothing here
blocks or breaks the list**, and the feed renders while the news is still in
flight.

A news row carries the player's **portrait with a newspaper in its corner**,
because a news row and a transfer row about the same player are otherwise the
same face in the same place. (It is not, and must not become, a
*lineup-probability* badge — that was tried on avatars and rejected.) Tapping
it opens **the article itself on LigaInsider**, in a new tab — not that
player's News tab in the app, which is where it used to stop: the headline is
what was tapped, so the article is what opens.

Articles are **de-duplicated by path** — a player's page carries other players'
articles where he is mentioned in them, so one transfer story can sit on two
squad pages — and an article whose timestamp does not parse is **left out**
rather than guessed at. The stamp is German wall-clock time with no zone on it
(`03.12.2026 - 10:48`), so
[`articleInstant`](../../src/lib/ligainsider/news.ts) reads it as
`Europe/Berlin` through `Intl`, DST and all. The article's own `time` string is
untouched: the News tab still shows exactly what the page wrote.

### Where a news row sits, and why that depends on the paging

The two lists are paged on completely different terms. Kickbase's feed runs
back to the league's founding, twenty-five entries at a time; the news is one
page per player and that is all there is. Merging them naively would put
three-day-old news at the **bottom** of the loaded feed — and then, the moment
the next page arrived, those rows would **jump upwards** past the entries that
belong above them.

So [`mergeNews`](../../src/api/models.ts) states it as a rule:

| The Kickbase feed | What is shown |
| ----------------- | ------------- |
| **Has more pages** | Only news **newer than the oldest loaded entry** |
| **Exhausted** | Everything that is left |

The merge itself is a stable two-pointer walk, not a sort: Kickbase's own order
is left exactly as it arrived, with news inserted between entries. It is
covered by [unit tests](../../src/api/mergeNews.test.ts), because order is the
one property of a feed nobody checks and everybody relies on.

### The filter

Three chips above the card, and the selection lives in the URL as
`?filter=` — [`lib/feedFilter.ts`](../../src/lib/feedFilter.ts). *Alle* is the
default and writes no parameter.

| Chip | Shows | How |
| ---- | ----- | --- |
| **Alle** | Today's feed, with news merged into it | The decoded types as `?filter=`, plus the squad's news |
| **News** | Only the articles, newest first | **The Kickbase feed is not paged at all** — the query is disabled |
| **Transfers** | Only transfers, flips included | **Server-side**: type `15` alone as the API's `?filter=`, and part of the query key |

**Transfers is a server-side filter and had to be.** The API's `filter`
parameter takes event-type codes (see
[the API notes](../api/leagues.md#what-filter-can-and-cannot-do)), so narrowing
there means the pages that arrive are the rows that render, and a short page is
still the end of the feed. Picking transfers out of full pages here would have
produced empty screens that stop the scroll while the league's history goes on
below them. The filter is **part of the query key**, because entry 25 of the
whole feed and entry 25 of the transfers are different entries and `?start=` is
an offset into whichever list the server built.

**The News chip is absent where LigaInsider is not configured**, which is the
same condition that takes the News tabs off the player and club pages — see
[the variable is the switch](../ligainsider.md#the-variable-is-the-switch). A
link to `?filter=news` arriving in such a build falls back to *Alle* rather
than showing an empty view with no chip to leave it by.

Each chip has its own empty state: *Noch nichts passiert*, *Keine News*,
*Keine Transfers*.

**The URL is where the filter lives** for the reason every other chip row in
this app keeps its state there — a filtered list survives a refresh and can be
linked to — and for one reason of its own: the
[news toast](../routing-and-layout.md#the-squad-news-toast) raised on some
other page has to be able to point at *the feed, showing news*, and a link is
the only thing it can point with.

### The manager page's feed has none of this

**A manager filter is** the [manager page](manager-detail.md#verlauf)'s Verlauf
tab, which mounts this very component with a `manager` prop — and that variant
gets **no chips and no news**. A chip row there would filter a list that is
already a filter, and an article about a player in somebody else's squad is not
that manager's history.

It is also the one filter the API does not have: `userId`, `managerId` and a
dozen other spellings all answer the unfiltered feed, so that tab picks the
rows out of the pages already fetched and pages itself forward while nothing
has matched. What makes it worth it there is that the tab is *about* one
manager, so a list that fills in as it walks the feed is answering the question
the page asked. The costs are written down where the feature is.

## States

The whole page is one card, so its states are the feed's:

- **Loading**: four `Skeleton` rows. The heading renders immediately — the
  league name comes from context, not from a query.
- **Error**: an `ErrorState` with a retry, inside the card. Nothing else on the
  page can fail, since nothing else on the page loads.
- **Empty**: *Noch nichts passiert*, or the chip's own line — see
  [The filter](#the-filter). A league founded minutes ago genuinely has one
  entry, and after the type filter it can have none.
- **News failing costs nothing.** The articles are an addition to the feed, so
  a proxy that is down, a page that no longer parses and a squad that has not
  loaded yet all read the same way: a feed with no news rows in it. Nothing in
  the component reads the news query's error.

The manager avatars are the deliberate soft edge: `useRanking` failing costs
the transfer rows their faces and falls back to initials, and the feed reads
correctly without it.

## Possible extensions

- **More chips.** *Spieltage* and *Erfolge* are the same mechanism as
  *Transfers* — one type code as `?filter=`, one query key — and are left out
  only because nobody has asked for them.
- A matchday row could expand into the **whole matchday table** without
  `/ranking`:
  [`GET …/activitiesFeed/{activityId}`](../api/leagues.md#get-v4leaguesleagueidactivitiesfeedactivityid)
  answers every manager's placement and points for a type-`17` entry.
- **Comment threads on the other kinds.** Both transfer sheets read and write
  one — see
  [the API notes](../api/leagues.md#get-v4leaguesleagueidactivitiesfeed) — but
  the matchday and achievement sheets do not, and the rows that open no sheet
  at all (a manager joining, the login bonus, the founding) have nowhere to put
  one. `coc` is rendered as a count on every row regardless.
- `unreadCount` is mapped on both the manager and league models and is still
  not surfaced anywhere.
