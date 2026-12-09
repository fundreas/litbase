# ligainsider — the news, read through a proxy

[← Back to index](README.md)

[ligainsider.de](https://www.ligainsider.de/) writes up what Kickbase does not:
injuries, line-up hints, transfer talk, one page per player and a news page per
club. The app reads both and shows them as a **News** view of the
[player](pages/player-detail.md#news) and the [club](pages/team.md#news) — and
where it cannot, it links out instead.

```
https://www.ligainsider.de/michael-olise_37170/               ← a player's page, news included
https://www.ligainsider.de/fc-bayern-muenchen/1/verein/news/  ← a club's news
```

| | |
| --- | --- |
| Table | [`public/ligainsider.json`](../public/ligainsider.json), shipped with the app |
| Built by | `npm run ligainsider` — [`scripts/ligainsider/build.mjs`](../scripts/ligainsider/build.mjs) |
| Read by | [`useLigainsider`](../src/api/hooks/useLigainsider.ts) (the table), [`useLigainsiderNews`](../src/api/hooks/useLigainsiderNews.ts) (the pages), [`useSquadNews`](../src/api/hooks/useSquadNews.ts) (your own squad, for the [feed](pages/events.md#news-in-the-feed)) |
| Parsed by | [`lib/ligainsider/news.ts`](../src/lib/ligainsider/news.ts), tested against [`test-data/ligainsider/`](../test-data/ligainsider/) |
| Rendered by | [`LigainsiderNewsTab`](../src/components/ligainsider/LigainsiderNewsTab.tsx) — the *News* tab of both pages; [`ActivityFeed`](../src/components/events/ActivityFeed.tsx) — news rows in the [activity feed](pages/events.md#news-in-the-feed); [`SquadNewsToasts`](../src/components/layout/SquadNewsToasts.tsx) — the toast |
| Fallback | [`LigainsiderLink`](../src/components/LigainsiderLink.tsx), the link out where there is no proxy |
| Refresh | By hand, after a transfer window — see [Keeping it current](#keeping-it-current) |

## Why it needs a proxy

**ligainsider sends no CORS headers.** A browser on `fundreas.github.io` may
*send* a request to `ligainsider.de`, but it hands the response to the page only
if that response carries `Access-Control-Allow-Origin` — and only the answering
server can put it there. ligainsider does not (its pages, its CDN and its
internal `apiesi` endpoints were all probed), so the browser discards the HTML
before any script sees it. Nothing on the Pages side can change that: the header
has to come from the site being read.

That was the whole argument for linking out and nothing else, and it held for as
long as this app had no server of its own. It no longer does. The
[proxy](infrastructure.md#ligainsider-goes-through-the-proxy-as-well) that was
built for Kickbase — which stopped sending CORS headers in autumn 2026 — answers
a third prefix, and ligainsider's pages come through it like anything else.

```
browser ──► <VITE_LIGAINSIDER_BASE_URL>/michael-olise_37170/ ──► https://www.ligainsider.de/michael-olise_37170/
        ◄── HTML + Access-Control-Allow-Origin             ◄── HTML
```

`GET` and `HEAD` only; `Authorization` and `Cookie` stripped on the way out,
`Set-Cookie` on the way back; ligainsider's own redirects rewritten so they stay
inside the prefix. See [`openresty/nginx.conf`](../openresty/nginx.conf).

### The variable is the switch

`VITE_LIGAINSIDER_BASE_URL` — `http://localhost:3018/li-web` in development, a
host of its own in production — is read in
[`src/lib/env.ts`](../src/lib/env.ts) and **nowhere else**. It has **no
default** and is **never derived from `VITE_API_BASE_URL`**, unlike the CDN
prefix: the CDN is a sibling of the API on the same machine and always will be,
ligainsider is a third party read on its own terms.

**Unset means no news.** No tab, no route, no fetch — and the player and club
pages end in the LigaInsider row they always ended in: a link to ligainsider.de
in a new tab. That is not a degraded mode to apologise for. It lands the reader
on the very page the headlines are on.

| | Bottom bar | Row at the foot of the page |
| --- | --- | --- |
| Variable set, id in the table | a *News* tab | — |
| Variable unset, or id unknown | — | links out, new tab |

**Exactly one of the two, never both.** With the news in the app the way there
is the tab, and the news view's own heading links on to ligainsider.de — a row
at the foot of the Details tab pointing at the same place would be the third
copy of one idea on one screen. Both conditions are answered once by
[`useLigainsiderTarget`](../src/api/hooks/useLigainsiderNews.ts), so the row,
the tab and the page can never disagree about which case this is.

## The two pages, and what is read off them

Verified against the live markup on **2026-12-07** (desktop) and
**2026-12-09** (mobile), which are the dates of the four saved pages under
[`test-data/ligainsider/`](../test-data/ligainsider/).

**Always request with a trailing slash** — without one ligainsider answers a
301. (The proxy rewrites that redirect back into its own prefix, so it works
either way; it is still a wasted round trip.)

### A phone gets a different page, and the app does not get a say

> This cost a release. The parser knew one template, the app is built for a
> phone, and a phone is served the other one — so the News tab and the feed's
> news rows read *keine News* on the one device the whole app is for, while a
> `curl` from a laptop returned nine perfectly good articles.

ligainsider answers a **mobile user agent with a `302` to `/mobile/…`** and
serves that path entirely different markup:

```
GET /li-web/waldemar-anton_5837/        (iPhone UA)
 → 302  Location: …/li-web/mobile/waldemar-anton_5837/      ← rewritten by the proxy
 → 200  …different classes, different nesting, no comment counts
```

Three consequences, and all three are settled in
[the parser](../src/lib/ligainsider/news.ts):

- **It cannot be avoided.** `fetch` follows redirects, and the user agent is
  the browser's to send. Asking for the desktop template would mean lying
  about the device.
- **So each parser tries the layouts it knows and takes the first that yields
  anything** (`firstLayout`). Markup sniffing is not a hack here — it is the
  only question there is to ask.
- **The `/mobile/` prefix is stripped off every path.** It is a rendering
  variant, not an identity, and the mobile page's own `<link rel="canonical">`
  agrees; the app uses the path as the article's identity — the
  de-duplication key, the feed row's id, the seen-set the
  [toasts](#what-counts-as-new) are diffed against — so two devices must agree
  on what an article is called. Nothing is lost: the plain path answers with
  the mobile page on a phone anyway.

### A player — `<base>/<player path>/`, page *n* at `…/<n>/`

| What | Desktop — `.news_container .news_row` | Mobile — `.news_post_row` |
| ---- | ----- | ----- |
| Title, and the article's link | `.news_column_left h3 a` | `.news_post_info a`, inside a `strong` |
| Category | the `alt` of `.news_icon img` — "Sonstiges / Interview / Persönliches", "Angeschlagen", "Fit" | the same |
| Date | `.news_column_mid span`, `03.12.2026 - 10:48` | `.news_post_column.float-end span`, `Gestern \| 08.12.2026 15:17` |
| Comments | `.comment_item small` | **not printed at all** |

Both `href`s are site-relative; the mobile one carries the `/mobile/` prefix,
which comes off.

A player's page carries **other players' articles** where he is mentioned in
them, and the link is the article's — so a row on Olise's page may well open a
piece filed under Luis Díaz. That is the source's arrangement and the app keeps
it.

### A club — `<base>/<team path>/verein/news/`

Each item is a `.feature_column` on **both** templates. Everything inside it
moved:

| What | Desktop | Mobile |
| ---- | ----- | ----- |
| Title, and the article's link | `a.newsboxlink`, with the `h3` inside | `.feature_column_info strong a` |
| Player | `a.profile_link_box span` | `.feature_column_info span a` |
| Status | the `alt` of `.social_left_icon img` — "Angeschlagen" | the `alt` of `.plus_icon img` |
| Time | `.player_photo_social small.float-start`, **relative**: "Vor 1 Std.", "Gestern" | the same |
| Photo | `.player_photo img`, `src`, on `cdn.ligainsider.de` | the same element, **lazy** — the address is in `data-original` |
| Comments | `a.small_comment_top small` | `.feature_social_right a small` |

**Not every `.feature_column` is an article.** The desktop grid carries empty
ones where the page puts its advertising; they have no link in them, which is
what drops them. The first card of a club's list is the **club's own** news
rather than a player's, on both templates.

### Both — the pagination

`.news_pagination_right a` holds *Weiter* then *Ende*, on all four pages. The
app follows the first of the two, as a path, and stops when there is none: on
the last page both are `javascript:void(0)`. **Read, not counted** — the lists
number themselves differently (`/michael-olise_37170/2/` against
`/fc-bayern-muenchen/1/verein/news/2/`) and following the link the page offers
needs to know neither shape. The links carry a fragment — `#news` on the
desktop template, `#newsarea` on the mobile one — which is stripped, as is the
`/mobile/` prefix.

### Times are printed as ligainsider writes them

`Vor 3 Std.` on a club's page, `03.12.2026 - 10:48` on a player's. Neither is
turned into an instant **by the parser**: the first is already relative to the
moment the page was fetched, the second is German local time with no zone on
it, and a News tab that re-printed either would be inventing precision the
source did not offer.

The [activity feed](pages/events.md#news-in-the-feed) is the one reader that
cannot live with a string — a row has to sort against transfers — so it reads
the player page's stamp through a function of its own,
[`articleInstant`](#times-become-instants-but-only-here). `time` on the article
stays exactly as written.

## How it is parsed, and why that is safe

[`lib/ligainsider/news.ts`](../src/lib/ligainsider/news.ts) is a **pure
function**: an HTML string in, typed articles out. No fetching, no React, no
`document` of the app's own.

- **`DOMParser`, never `innerHTML`.** `parseFromString` builds an *inert*
  document — no script runs, no image loads, nothing is fetched — and only text
  and `href`s are read back out of it. No HTML from ligainsider ever reaches the
  app's own DOM, and there is no `dangerouslySetInnerHTML` anywhere in the
  feature.
- **Links are vetted.** An `href` is taken only if it is a path of
  ligainsider's own. `javascript:`, another host and a protocol-relative
  `//host/…` are all dropped, which is also what retires the pagination's
  `javascript:void(0)`.
- **Soft hyphens come out.** ligainsider hyphenates its headlines in the markup
  (`Star&shy;telfein&shy;satz`); the app's rows are narrower and wrap by
  themselves, and the character survives a copy-paste and a search.
- **Markup that no longer matches yields an empty list, never a crash.** Every
  field is read through a selector that may match nothing, and the page says
  "keine News" rather than failing. That is also its one weakness, and it is
  worth saying plainly: a template nobody knew about is *indistinguishable*
  from a player with no news. The mobile layout went unnoticed for exactly
  that reason — see [the box above](#a-phone-gets-a-different-page-and-the-app-does-not-get-a-say)
  — so when the News view is empty on a device, the first thing to check is
  what that device was actually served.

The [tests](../src/lib/ligainsider/news.test.ts) run the parser against the two
saved pages in `test-data/ligainsider/` under `jsdom`, which parses HTML to the
spec the way a browser does. When ligainsider redesigns, re-save the fixtures
and whatever the expectations then say is the new shape of the page.

## What the app does with it

One component for both, [`LigainsiderNewsTab`](../src/components/ligainsider/LigainsiderNewsTab.tsx),
with a `kind`:

- a list of headlines — title, then a quiet meta line of **who** (club page
  only), **what sort of news** and **when** — with the comment count at the end
  and the player's face in front on the club page;
- **a tap opens the article on ligainsider.de itself**, in a new tab. Never the
  proxy: it serves no stylesheet, no pictures and no comments, and landing a
  reader there would be handing them a worse copy of the page they asked for;
- *Ältere News laden* fetches the next page, which is why the query is an
  infinite one. Articles are **de-duplicated by path**: the lists are paged by
  offset over a feed that is still being written, so an item posted between two
  requests arrives twice;
- loading, empty and error states, and **through all three** the card's own
  heading — *News zu Michael Olise*, itself a link to his page on
  ligainsider.de with the app's external-link arrow after it. The header is the
  one part of the view that is on screen whatever the list is doing, which is
  why the way out lives there rather than in a row underneath: it is the
  fallback the whole feature degrades to.

The query is [`useLigainsiderNews`](../src/api/hooks/useLigainsiderNews.ts) —
**a bare `fetch`, not the axios client**, held for five minutes, retried once.
The client attaches the reader's Kickbase bearer to everything it sends, and
that token has no business on a third party's server; the proxy strips it on the
way out for the same reason, so the app should not be sending it in the first
place. Same division as [`usePointcast`](../src/api/hooks/usePointcast.ts) and
the table hook itself, neither of which is Kickbase either.

## The squad's news, in the feed and in a toast

The two tabs above are pull: you open a player, you read his news. The third
reading of the same pages is **push** — the news about *your own* players,
shown as rows in the [activity feed](pages/events.md#news-in-the-feed) and
raised as a toast when one arrives while you are somewhere else.

[`useSquadNews(leagueId)`](../src/api/hooks/useSquadNews.ts) is the whole data
side of it:

- the squad comes from [`useSquad`](../src/api/hooks/useSquad.ts), each
  player's path from the table above, and **a player the table does not know is
  skipped silently** — there is no row to apologise in;
- **the first page only, ever.** Page two is yesterday's, and the player's own
  News tab is the archive;
- `useQueries`, through [`Limiter`](../src/lib/limiter.ts) at **four at a
  time**. Six is the figure the limiter was probed at against Kickbase; four
  here, because the far end is somebody else's web server;
- the same bare `fetch` the news tab uses, extracted as
  [`fetchLigainsiderPage`](../src/api/hooks/useLigainsiderNews.ts) — **no
  `Authorization`, `credentials: 'omit'`**. The axios client attaches the
  reader's Kickbase bearer to everything it sends, and that token has no
  business on a third party's server;
- under **`qk.squadNewsPage`**, a sibling of `qk.ligainsiderNews` and
  deliberately not the same key: that one holds an *infinite* query whose cache
  entry is `{ pages, pageParams }`, and a single page written under it would
  leave the News tab reading a shape it does not have.

### Times become instants, but only here

A player's page writes `03.12.2026 - 10:48` on the desktop template and
`Gestern | 08.12.2026 15:17` on the mobile one — German wall-clock time with no
zone on it either way — and `LigainsiderArticle.time` keeps whichever arrived
exactly as written, because that is what the News tab shows. The **feed** needs the opposite: a news row
has to sort against transfers that arrive as UTC.

So [`articleInstant`](../src/lib/ligainsider/news.ts) reads the stamp as
`Europe/Berlin`, DST-correct, with **no date library** — `Intl` has the zone's
rules, so a guess is formatted back into Berlin, the distance is read off, and
the guess is corrected by it. Twice, because the first correction can cross a
DST boundary. The nonexistent hour in March shifts forward; the doubled hour in
October is taken as the second of the two. Anything that is not that exact
shape — a club page's *"Vor 3 Std."*, a date the calendar does not have —
yields `undefined`, and **an article with no instant is left out of the feed**
rather than placed at a guessed time. The
[tests](../src/lib/ligainsider/news.test.ts) cover a winter date, a summer
date, both switch days and the rubbish.

### Polling, and the one switch

```ts
// src/api/hooks/useSquadNews.ts
export const SQUAD_NEWS_POLLING: boolean = true
export const SQUAD_NEWS_POLL_MS = 3 * 60_000
```

`SQUAD_NEWS_POLLING = false` turns off **both** the polling and the toasts and
nothing else: no interval, no watcher, nothing on screen. News in the feed and
the *News* chip keep working, refreshed by the ordinary five-minute staleness.

The queries are mounted by
[`SquadNewsToasts`](../src/components/layout/SquadNewsToasts.tsx) in the
[app shell](routing-and-layout.md#the-squad-news-toast), so the poll runs on
**every page**, not only on the feed — which is the whole point of a thing that
is supposed to find you elsewhere.

**What that costs LigaInsider**, stated plainly:

| | |
| --- | --- |
| Per tick | One page per squad player — about **15 requests** |
| Interval | **3 minutes**, four in flight at a time |
| While the tab is hidden | **Nothing.** `refetchIntervalInBackground` is left off deliberately, and React Query pauses the interval |
| With the switch off | Nothing but what a reader opening the feed asks for |

So a tab left in front for an hour is roughly 300 page reads; a phone in a
pocket is zero. **On a phone it is two hops per page**, because ligainsider
redirects the plain path to `/mobile/…` — see
[A phone gets a different page](#a-phone-gets-a-different-page-and-the-app-does-not-get-a-say).
The redirect is cheap and the alternative would be storing a device-specific
path in the table, which would be wrong the moment the same account opened the
app on a laptop. If that ever needs to come down, the knobs in order are the
interval, then the limiter, then reading fewer players.

### What counts as new

[`newArticles`](../src/lib/ligainsider/newArticles.ts) is a pure function with
[its own tests](../src/lib/ligainsider/newArticles.test.ts), because every way
it can be wrong is a way the reader would see — most of all nine toasts at once
from a baseline that was dropped and rebuilt.

- **The first successful page per player is the baseline and emits nothing.**
  Opening the app must not announce everything that has ever happened.
- **A player bought mid-session gets his own silent baseline** on his first
  fetch.
- **A failed fetch is not a baseline and does not clear one** — the proxy being
  down for a minute is not news.
- **Neither is a success that parsed to nothing.** A redesign yields an empty
  list rather than an error, and treating that as a baseline would arm the same
  nine toasts for the next good fetch.
- Articles are identified by **`path`**, and the set only ever grows — an item
  that scrolls off the first page and comes back is not new the second time.

**Nothing is persisted.** The seen-set is a ref and dies with the tab, which is
the honest reading of what these toasts are: *"this arrived while you were
here"*, not *"you have not read this"*. Switching leagues starts over.

### The toast

Player name, then the headline, on whatever page the reader is on. Tapping it
opens **that player's News tab and closes the toast**; the ✕ closes it and does
nothing else. Several in one tick show one after another; **more than three**
become a single *"N neue News zu deinem Kader"* that links to the feed with the
*News* filter selected — which is why that filter lives in the URL.


## The table

```json
{
  "generatedAt": "2026-10-09T16:40:00.000Z",
  "baseUrl": "https://www.ligainsider.de",
  "teams":   { "2":    { "id": "1",     "path": "fc-bayern-muenchen/1", "name": "FC Bayern München" } },
  "players": { "8329": { "id": "37170", "path": "michael-olise_37170" } }
}
```

Keys are **Kickbase ids**; `path` is what hangs off `baseUrl`. The hook turns
each entry into a **site-relative path** — `/michael-olise_37170/`,
`/fc-bayern-muenchen/1/verein/news/`, a club's with `verein/news/` appended
because a player's news is on his own page and a club's is one page further in
— and into the absolute URL on ligainsider.de that the link out uses. The path
is the form that matters: the proxy and the site differ only in what sits in
front of it, and it is the form ligainsider's own pagination writes.

Everything else in the file is for reading the file, not for the app.

The row renders only for an id the table knows. A player the script could not
place, or a league in a competition ligainsider does not cover, gets no row at
all rather than a row saying so.

## How it is built

Neither site knows the other's ids, so the script joins them by **name within
club**.

1. **Kickbase's side** is the pointcast player index,
   [`/v1/players/index.json`](https://fundreas.github.io/litbase-pointcast/v1/players/index.json):
   every Bundesliga player's id, last name and club id, with no token and no
   league. (It lists the players the model predicts for, which is every one
   with a market value — a youth keeper on his first day may be missing.)
2. **ligainsider's side** is the eighteen squad pages. The Bayern page is a
   fixed seed; the other seventeen are discovered from the club navigation on
   it, so a promoted club turns up by itself.
3. **Clubs are paired** by how many last names their squads share, greedily
   from the largest overlap down, each ligainsider club taken once. A pairing
   under eight shared names fails the run rather than being guessed. In
   practice every club pairs on 21 to 29 of its names.
4. **Within a pair**, the Kickbase last name is matched against the *end* of
   the ligainsider full name, both folded to plain ASCII (`Pavlović` →
   `pavlovic`, `Đurić` → `duric`). `diaz` fits `luisdiaz`; `kim` does not fit
   `joshuakimmich`. A name that fits nobody is tried once more as a whole
   *word* anywhere in the name, which is what places `Minjae` on `Minjae Kim`
   and `Amaimouni` on `A. Amaimouni-Echghouyab`.
5. **What is left** is printed, and settled by hand in
   [`overrides.json`](../scripts/ligainsider/overrides.json): a Kickbase id
   to a ligainsider id. Two brothers at one club (`El Mala`), two players of
   one surname (`Becker` at Schalke, `Friedrich` at Union), and the few spelt
   differently on the two sites (`Konoplia` / `Konoplya`, `Castello Jr.` /
   `Castello Lukeba`).

**Not the `<title>`.** The squad pages' `<title>`, `og:title` and canonical
link name the *wrong club* on most of them — eight came back as "VfL
Wolfsburg", the Augsburg page is titled "Eintracht Frankfurt" — presumably a
server-side cache keyed on something other than the club. The body is right,
so the club's name is read from the heading in it, and the players from their
links.

The script fetches with half a second between squad pages and a user agent
that names this repository. `robots.txt` disallows nothing.

## Categories, as icons

ligainsider files every article under one category and marks it with an icon;
the parser reads that icon's `alt` into `tag` as free text.
[`lib/ligainsider/category.ts`](../src/lib/ligainsider/category.ts) maps the
text onto a closed set of keys and
[`NewsCategoryIcon`](../src/components/ligainsider/NewsCategoryIcon.tsx) draws
them — as the corner badge of a news row in the [feed](pages/events.md), and in
front of the meta line of the *News* tab.

Counted on 2026-12-09 over the first news page of 90 players and three pages of
every club's news, some 1,450 articles:

| Label on ligainsider | Share | Icon | Colour |
| --- | --- | --- | --- |
| Sonstiges / Interview / Persönliches | 57 % | speech bubbles | neutral |
| Angeschlagen | 22 % | bandage | warning |
| Fit | 7 % | pulse | positive |
| Aufbautraining | 5 % | dumbbell | warning |
| Verletzung | 4 % | medical cross | negative |
| Schwerer angeschlagen | 2 % | bandage | negative |
| Rote Karte | 1 % | card | negative |
| Nicht im Kader · Tribünengast / Nicht im Kader | 1 % | crossed-out person | negative |
| Einsatzchancen | < 1 % | shirt | accent |
| Verhandlungen / Verträge / Rechtliches | < 1 % | signed document | neutral |
| Raus aus der Liga | < 1 % | exit | neutral |
| Gerüchte | < 1 % | question bubble | neutral |
| 5. Gelbe Karte | < 1 % | card | gold |
| Gelb-Rote Karte | < 1 % | card | gold and negative |
| *anything else, or none* | — | **newspaper** | accent |

The labels are matched loosely — lower-cased, on the word that identifies them
— because the two pages spell the same category differently and one label
carries a trailing space. **A label that matches nothing gets the newspaper**:
the list is a sample of a site that can add a category any day, and a new one
must not cost a row its icon. Adding one is a line in each of the two files
above and a case in
[`category.test.ts`](../src/lib/ligainsider/category.test.ts).

## Keeping it current

The table goes stale at the two transfer windows and whenever a youth player is
promoted. Re-run it, read the lines it prints, add overrides for anything it
could not place, and commit the file:

```
npm run ligainsider
```

A run that finds the markup changed — a squad page with fewer than fifteen
players, a navigation with other than eighteen clubs, a club that pairs badly —
exits non-zero and writes nothing, so a broken run cannot replace a good file
with an empty one.

The **parser's** fixtures are the other thing that goes stale, and on somebody
else's schedule. They are two files in `test-data/ligainsider/`, re-saved
through the proxy:

```
curl -s "$VITE_LIGAINSIDER_BASE_URL/michael-olise_37170/" \
  > test-data/ligainsider/player-michael-olise_37170-<date>.html
curl -s "$VITE_LIGAINSIDER_BASE_URL/fc-bayern-muenchen/1/verein/news/" \
  > test-data/ligainsider/team-fc-bayern-muenchen-1-news-<date>.html
```
