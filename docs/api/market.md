# Transfer market

[← API index](README.md)

Listings, bids, and the three rules Kickbase refuses a bid on. Everything here
is league-scoped, and the whole write surface was mapped by probing — an
`OPTIONS` request answers with an `Allow` header, and a wrong verb answers
`405` naming the right one.

| Method | Path | Auth | Used |
| ------ | ---- | ---- | ---- |
| `GET` | [`/v4/leagues/{leagueId}/market`](#get-v4leaguesleagueidmarket) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/market`](#post-v4leaguesleagueidmarket) | Bearer | yes |
| `DELETE` | [`/v4/leagues/{leagueId}/market/{playerId}`](#delete-v4leaguesleagueidmarketplayerid) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/market/{playerId}/offers`](#post-v4leaguesleagueidmarketplayeridoffers) | Bearer | yes |
| `DELETE` | [`/v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}`](#delete-v4leaguesleagueidmarketplayeridoffersofferid) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}/accept`](#post-v4leaguesleagueidmarketplayeridoffersofferidaccept) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}/decline`](#post-v4leaguesleagueidmarketplayeridoffersofferiddecline) | Bearer | yes |
| `POST` | [`/v4/leagues/{leagueId}/market/{playerId}/sell`](#post-v4leaguesleagueidmarketplayeridsell) | Bearer | yes |

**Two naming conventions, on adjacent endpoints.** Listing a player takes the
abbreviated `{ pi, prc }`; bidding on one takes the spelled-out `{ price }`.
Sending `{ playerId, price }` to the first answers `500 NotFound`; sending
`{ prc }` to the second answers `400 InvalidData`. There is no rule here to
learn — only the two shapes.

---

## `GET /v4/leagues/{leagueId}/market`

Every listing currently on the market, plus the metadata a buying decision
needs.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `it` | array | The listings |
| `nps` | number | Players in the signed-in manager's squad |
| `tv` | number | The manager's team value, in €. **The base of the 33 % ceiling** |
| `mvud` | string | When market values are next recalculated, ISO 8601 — **nightly, 20:00 UTC**. Names only the *following* run |
| `dt` | string | The next matchday's deadline, ISO 8601. Verified against the fixture list: it is the matchday's first kick-off |
| `day` | number | Current matchday |
| `sn` | string | Season, e.g. `"26/27"` |

### `it[]` — one listing

| Field | Type | Description |
| ----- | ---- | ----------- |
| `i` | string | Player id |
| `n` | string | Last name |
| `fn` | string | First name |
| `tid` | string | Club id |
| `pos` | number | Position — see [Codes](codes.md#position-pos) |
| `mv` | number | Market value, in € |
| `mvt` | number | Market-value trend — see [Codes](codes.md#market-value-trend-mvt). **The direction only; no amount** |
| `prc` | number | Asking price, in €. On a computer listing this equals `mv` |
| `exs` | number | **Seconds until the listing expires** — a real countdown, decrementing one per second between polls. **Only computer listings carry it**; a manager's listing has no `exs` at all and stands until they withdraw it or accept an offer |
| `dt` | string | Listed at, ISO 8601 |
| `st` | number | **✗** Listing status |
| `u` | object | **The seller** — `{ i, n, uim, isvf, vft }`. **Absent for computer listings, which is what identifies them.** Nothing in the payload names "Kickbase"; the absence *is* the fact |
| `ofc` | number | Offers standing on the listing — but **only the ones this account may see**, which on a computer listing means its own and nothing else. A listing showing `0` up to expiry was then bought by another manager over the asking price, so `0` means "you have not bid", not "nobody has" |
| `ofs` | array | The offers this account may see — same visibility rule as `ofc`. See below |
| `uop` | number | **This account's own offer**, in € — present only while one stands |
| `uoid` | string | Id of this account's own offer, needed to withdraw it. **Equals the user id** |
| `isn` | boolean | **New to the market today**, i.e. `dt` after the most recent 00:00 UTC. *Not* "listed by a user" — the marker for that is `u` |
| `p` · `ap` | number | Season points and average. Absent for a player yet to appear |
| `pim` | string | Portrait, CDN-relative |
| `prob` | number | Lineup-probability tier — see [Codes](codes.md#lineup-probability-prob) |
| `plpim` | string | The **team's** probable-XI poster, CDN-relative |
| `ts` | string | Last update of the lineup-probability assessment, ISO 8601 |
| `iposl` | boolean | **?** "Is position locked". `false` on every listing observed |

#### `ofs[]` — one offer

| Field | Type | Description |
| ----- | ---- | ----------- |
| `u` | string | Bidding manager's user id |
| `unm` | string | Bidding manager's display name |
| `uoid` | string | Offer id — for one's own offer this is the user id again |
| `uop` | number | Offer price, in € |
| `st` | number | **✗** Offer status. `0` on every offer observed |

**No `uim`** — the bidders are named and not pictured, so the
[Gebote tab](../pages/market.md#the-selling-side-when-there-is-one--gebote)
fills the faces from the standings. And note which side of the market each
kind of entry sits on: on a **computer listing** `ofs` holds one's own bid and
nothing else, while on **one's own listing** it is what the league has bid —
the whole seller's side, arriving on the market response for free. That the
latter appears at all is the visibility rule's documented reading and is
**unproven** (**?**): probed 2026-09-08 against three own listings, none of
which had a bid on it.

### The 24-hour change

**`tfhmvt` is not on this payload** — the market carries `mvt`, the direction,
and no amount. The [Market page](../pages/market.md#the-24-hour-change-costs-a-fan-out)
therefore fans out one [player-detail](players.md) request per listing, about
twenty, cached half an hour under the same key the squad and player pages use.

### Used by

[`useMarket`](../../src/api/hooks/useMarket.ts) → [Market](../pages/market.md).
**The one polled query in the app**, at 30 seconds — a market page is a page you
leave open while a listing runs out.

`exs` is a snapshot of the response, so the model converts it to an **absolute
instant** against the clock at fetch time; seconds-left read back off a cached
response would be as stale as the response.

---

## A listing nobody bought leaves no trace

**There is no signal for it anywhere in the API**, and that was looked for
before it was given up on. A client that wants to tell *bought by X* from
*nobody bought him* has only a timeout.

What a **sale** leaves is plain: a type-`15` entry on
[`/activitiesFeed`](leagues.md#get-v4leaguesleagueidactivitiesfeed) with
`data.t === 1`, naming the buyer (`byr`), the fee (`trp`) and the player
(`pi`), landing within about 15 seconds of expiry — verified end to end on
2026-09-04 (*Da Costa*, expiry `13:26:45Z`, feed entry `13:27:00Z`).

What a listing that did **not** sell leaves is nothing at all:

| Where one might look | What is there |
| -------------------- | ------------- |
| `/activitiesFeed` | **nothing.** No `15` entry, and no entry of any other type |
| `GET /market` | the listing is simply **absent** from the next response, exactly as a sold one is |
| [`/players/{id}`](players.md) | unowned — which is also what he was while listed |
| Budget, squad | unmoved, to the euro |
| A **relisting** | happens hours later, with a fresh `dt` and a fresh `exs`, and is indistinguishable from any other new listing |

Measured on 2026-09-08 against two Kickbase listings due to expire in seven
minutes, each carrying a minimum bid (`mv + 1`) from a test account whose squad
sat at the `mppu` cap — see
[the full-squad note](#a-full-squad-is-not-checked-here--it-is-enforced-by-silence),
which is the same probe read for a different question. Neither settled, and
**neither left a mark of any kind**. The `st` field on a listing (listing
status) is the one candidate that has never been seen at anything but its
usual value and might in principle carry this; it is **✗** unprobed, because a
listing's `st` can only be read while the listing still exists.

So [`settlementOf`](../../src/api/settlement.ts) waits **45 seconds** past
expiry — three times the measured settlement delay — and reads the silence as
"nobody bought him". If a signal is ever found, that is the function to change
and this is the section to correct.

---

## `POST /v4/leagues/{leagueId}/market`

Put one of your own players up **for auction**, at a price you set. Fired by
the [player page's seller panel](../pages/player-detail.md#what-the-owner-can-do).

**Auth** Bearer.

### Request body

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `pi` | string | yes | Player id. One of **yours** — anybody else's answers `500 NotFound` |
| `prc` | number | yes | Asking price, in € |

```json
{ "pi": "123", "prc": 123123 }
```

**Wire-style names.** `{ playerId, price }` answers `500 NotFound`.

### Response `200`

`{}`. Nothing to read back — the listing shows up on
[`GET /market`](#get-v4leaguesleagueidmarket) and, per player, on
[`/players/{id}/transfers`](leagues.md#where-a-bid-of-your-own-can-be-read-back)
as `iotm: true` with `prc` set.

> ### Sending it again **re-prices** the listing.
>
> It is not refused and it does not stack: five prices in a row on one already
> listed player, each read back on the next request. So there is no
> withdraw-then-relist dance, and the app's *Preis ändern* is this same call.

> ### The price is bounded by the integer, and by nothing else.
>
> Probed 2026-09-08 on a player worth 500 000, each value read back afterwards:
>
> | `prc` | Answer |
> | ----- | ------ |
> | `0`, `1`, `100`, `250 000` (half the value), `2 000 000 000` | `200`, listed at exactly that |
> | `2 147 483 647` (`2³¹ − 1`) | `200` |
> | `2 147 483 648`, `-1` | `500` `err: 5020` `InvalidMarketValue` |
>
> **None of the three bid rules apply here.** The 90 % floor and the 33 %
> ceiling govern what may be *offered*; what a seller *asks* is his own
> business, and a player may be listed at a euro. See
> [`checkAskingPrice`](../../src/lib/offerRules.ts), which enforces the integer
> bound and says nothing else.

### Used by

[`useListPlayer`](../../src/api/hooks/useMarketListing.ts) → the
[player page](../pages/player-detail.md#what-the-owner-can-do).

---

## `DELETE /v4/leagues/{leagueId}/market/{playerId}`

Withdraw your own listing. No request body; answers `200 {}`.

**The spec's guess that it might be idempotent is correct** — it wondered
whether a repeat answers `204` or `404`. Probed 2026-09-08: a second `DELETE`
answers `200 {}` again, so a double tap is harmless.

Standing bids go with the listing. What Kickbase tells the bidders, if
anything, has not been established (**?**).

### Used by

[`useWithdrawListing`](../../src/api/hooks/useMarketListing.ts) → *Vom Markt
nehmen*, at the foot of the price dialog.

---

## `POST /v4/leagues/{leagueId}/market/{playerId}/offers`

Bid on a listing.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `playerId` | string | The listed player |

### Request body

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `price` | number | yes | Offer price, in € |

```json
{ "price": 1776380 }
```

**Spelled out**, unlike almost everything else on this API. The abbreviated
`{ prc }` is rejected with `400 InvalidData`.

### Response `200`

| Field | Type | Description |
| ----- | ---- | ----------- |
| `ofi` | string | The new offer's id. **For one's own offer this is the user id** |

Bidding **costs nothing up front**: the budget is debited only when the listing
settles, so an offer placed and withdrawn leaves no trace on the account. That
is what makes it safe to expose as a plain button.

**A re-bid on the same player replaces its predecessor** rather than adding to
it — probed: a bid at the full 33 % ceiling was accepted on a listing that
already held one.

> ### A full squad is not checked here — it is enforced by silence.
>
> `mppu` on [`/leagues/{id}/overview`](leagues.md#get-v4leaguesleagueidoverview)
> caps the squad, `16` in the test league. With the squad **at** that cap the
> endpoint still answers `200 { ofi }`, the bid reads back in `ofs[]`, and the
> client is told nothing at all.
>
> It is at **settlement** that it fails, and it fails without a word: probed
> 2026-09-08 with `mv + 1` on two listings expiring in seven minutes, both the
> only bid standing. Neither sold. No `15` entry reached the feed, the budget
> did not move by a euro, the squad stayed at 16, and both players left the
> market unowned rather than going to the one manager who had bid for them.
>
> Nothing in the API says this is coming — not an error on the `POST`, not a
> flag on the listing. A client that lets a full squad bid is offering a button
> that does nothing, and the manager finds out by watching the listing expire.

### What Kickbase refuses

Three rules, each with its own error name, **all served as HTTP 500**, and all
probed to the euro on 2026-09-05 against two leagues that disagree on the first
of them:

| Rule | `err` · `errMsg` | Bound |
| ---- | ---------------- | ----- |
| Underpaying, in a league that forbids it | `5080` `UnderpayNotAllowed` | offer ≥ market value |
| Underpaying, where it is allowed | `5060` `NinetyPercentRuleExceeded` | offer ≥ `floor(mv × 0.9)` |
| Borrowing too far | `5050` `ThirtyThreePercentRuleExceeded` | Σ standing offers ≤ budget + `floor(tv × 0.33)` |

Which of the first two applies is
[`upe` on `/leagues/{id}/overview`](leagues.md#upe--the-one-rule-the-market-has-to-know).

The rounding is not academic: on a player worth 1 973 756 the API took
1 776 380 and refused 1 776 379. The ceiling is exact too: with a budget of
150 000 000 and a team worth 99 771 034 the ceiling was 182 924 441
= `b + floor(tv × 0.33)`; at 180 000 000 committed elsewhere, a second bid of
2 924 442 was refused and 2 924 441 was taken.

**The 33 % ceiling counts every standing bid at once**, which is why the client
checks it up front — nobody tracks that sum in their head. See
[`offerRules.ts`](../../src/lib/offerRules.ts).

Two corners are **not** probed (**✗**), for want of a manager listing at the
time: whether the underpay floor on a *user's* listing is measured against the
market value or the asking price (the client assumes market value, which is
what the rule is named after), and what happens to a standing bid when the
seller accepts a different one.

### Used by

[`usePlaceOffer`](../../src/api/hooks/useMarketOffers.ts) → the bid dialog on
[Market](../pages/market.md#the-bid-dialog).

---

## `DELETE /v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}`

Withdraw your own offer. No request body, empty response.

**Auth** Bearer.

### Path parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| `leagueId` | string | League id |
| `playerId` | string | The listed player |
| `offerId` | string | The offer — `uoid` on the listing, which for your own offer is your user id |

This is the app's **only `DELETE`**, so it goes through the axios instance
directly rather than growing a `del()` helper with a single caller.

### Used by

[`useWithdrawOffer`](../../src/api/hooks/useMarketOffers.ts) → the **X** in the
bid dialog.

---

## `POST /v4/leagues/{leagueId}/market/{playerId}/sell`

Sell one of your own players **straight back to Kickbase**, at his market
value. This is what the squad page's [sale calculator](../pages/squad.md#selling)
fires, one request per player, behind a confirming tick.

**Request body: none.** Empty is what the app sends.

| | |
| --- | --- |
| Verb | `POST`, and only `POST`: `OPTIONS` answers `405` with `allow: POST` |
| Body | unknown, sent empty — see below |
| Answers | `200` on success; `500 NotFound` for a player the account does not own |

**The body was never confirmed, deliberately.** A sale cannot be undone, so it
was not fired against a player the account owns. What *was* established without
selling anything: with no body **and** with `{}`, a player the account does not
own answers `500 NotFound` — the ownership check, not a validation error — so
an empty body reaches at least that far. If Kickbase turns out to want a price
in there, this is the first place to look.

Note that the two public v4 collections disagree with each other and with the
server on this path: one documents a `DELETE` named *Accept Kickbase Offer*, the
other a `POST` that *lists* the player on the market. The `Allow` header settles
it.

---

## `POST /v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}/accept`

Accept a bid on your own listing: the player goes to that manager, the money
comes to you.

**Auth** Bearer. **Request body: none**, sent empty.

| | |
| --- | --- |
| Verb | `POST`, and only `POST`: `OPTIONS` and `GET` both answer `405` with `allow: POST` |
| Answers | `500 NotFound` for an offer id that does not exist. The success path is **unproven** — see below |

`offerId` is `uoid` on the listing, which for a manager's own offer is their
user id.

> ### The success path has never been fired (**?**).
>
> Producing a real bid needs a second account bidding on the first, and
> accepting cannot be undone — so what was established is the verb, and that a
> made-up offer id hits the existence check rather than a validation error. If
> Kickbase wants a body here, that is the first thing to try.
>
> This is why the dialog behind it is a
> [confirming tick](../../src/components/ui/ConfirmCheckbox.tsx), and why
> `NotFound` is re-worded on the way out: the shared copy for that name is
> about a league that no longer exists, and here it means the bid is gone.

### Used by

[`useAcceptOffer`](../../src/api/hooks/useMarketListing.ts) → the
[player page](../pages/player-detail.md#what-the-owner-can-do).

---

## `POST /v4/leagues/{leagueId}/market/{playerId}/offers/{offerId}/decline`

Turn a bid down. The player stays yours, the listing stays up, and the bid is
gone.

**Auth** Bearer. **Request body: none**, sent empty.

| | |
| --- | --- |
| Verb | `POST`, and only `POST`: `OPTIONS` answers `405 allow: POST`, as on the accept |
| Answers | `500 NotFound` for an offer id that does not exist. The success path is **unproven** (**?**), for the accept's reason — a real bid needs a second account |

**Identical to the accept in every respect the wire shows** — path bar the last
segment, verb, empty body, existence check — and the opposite of it in outcome.
Two things about it are **unknown** and cannot be settled from one account:
whether the bidder is told, and whether he may then bid again.

Declining and simply leaving the bid to stand are not quite the same: the bid
that stands can still be accepted later, by a tap on the same row.

### Used by

[`useDeclineOffer`](../../src/api/hooks/useMarketListing.ts) → the
[player page](../pages/player-detail.md#what-the-owner-can-do), behind the
second question in the bid dialog.
