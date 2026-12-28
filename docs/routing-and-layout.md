# Routing and layout

[← Back to index](README.md)

## Route table

Defined in [`routes/router.tsx`](../src/routes/router.tsx) using
`createBrowserRouter` — react-router in library mode, no framework layer.

```
/login                              public, redirects away if signed in
/register                           public, redirects away if signed in
/token-login                        public, also while signed in — how to sign
│                                   in with a token from play.kickbase.com
/token-login/open                   public, also while signed in —
│                                   #t=<Kickbase token>, where the bookmarklet
│                                   lands
│
└─ <RequireAuth>                    everything below needs a session
   ├─ /                             → last used league, else /leagues
   ├─ /leagues                      → first league, else "no leagues"
   ├─ /join                         browse and join leagues
   └─ /leagues/:leagueId            <LeagueProvider>
      └─                            <AppShell>
         ├─ (index)                 → events
         ├─ events      ?filter=news|transfers — the feed's chips, Alle
         │               being the absent default
         ├─ league      the league itself: rules, members, battles
         ├─ squad     ┐ same component, tab from the segment
         │  ├─ lineup │
         │  └─ live   ┘ only while a matchday is being played, else → squad
         ├─ lineup      the pitch's old URL, kept as a redirect
         ├─ market
         ├─ ranking   ┐ same component, view from the segment
         │  └─ battles┘ ?battle=<type> — one side competition's standings
         ├─ dritte-halbzeit  ?day=N — the matchday's report, as a story
         │                    started by the button only, never the URL
         ├─ vorgluehen  the coming matchday, forecast as a story
         │               button only, no ?day=, and a closed
         │               matchday redirects to its dritte-halbzeit
         ├─ matchcenter ?day=N — Duelle in a duel league, Rangliste elsewhere
         │  ├─ ranking          the matchday's manager ranking
         │  └─ managers
         │     └─ :managerId    one manager's matchday; `/live` the second tab
         ├─ duels      the Matchcenter's old URL (and `/ranking`), kept as a
         │  │                   redirect with the query string
         │  └─ :duelId          both manager ids joined with "-"
         │     └─ ranking       second tab of the same component
         ├─ matchday   ?day=N — every fixture of one matchday
         │  ├─ ranking          the matchday's 25 best players
         │  └─ :matchId         one match; the matchday is looked up from it
         │     └─ lineup        second tab of the same component
         ├─ table       the Bundesliga table's old URL, kept as a redirect
         ├─ managers
         │  └─ :managerId       one manager; five tabs from the segment
         │                      ?day=N — the matchday the lineup tab shows
         ├─ preferences the reader's own settings; no drawer entry
         ├─ players
         │  └─ :playerId        one player; four tabs from the segment
         │     └─ news          LigaInsider's news; only with a proxy
         │                      configured, else → the player
         ├─ compare
         │  └─ :playerId        pick the player to compare him with
         │     └─ :otherId      the two of them, side by side
         │                      ?src=, ?manager=, ?team=, ?q= — the picker's
         │                      source and its step
         └─ teams       the season: every club as a table
            └─ ranking  the season's 25 best players
            └─ :teamId          one club; four tabs from the segment
               ├─ squad
               ├─ matches
               ├─ live          only while one of its fixtures runs, else → the club
               └─ news          LigaInsider's news; only with a proxy
                                configured, else → the club
/*                                  404
```

### Why the league id is in the path

Putting it in context alone would mean a refresh loses it, a bookmark is
useless, and a link shared between managers opens the wrong league. With it in
the path, all three resolve correctly, and the context is *derived* from the
URL rather than the other way round.

## Modals in the URL

The same argument one level down: an open sheet is part of where you are, so it
belongs in the address rather than in a component's `useState`.
[`useHashModal`](../src/lib/useHashModal.ts) keeps it in the **hash** —
`/leagues/1/events#activity:9f2c` — and reads `isOpen` back out of it instead
of remembering it:

```tsx
const sheet = useHashModal('activity')       // #activity or #activity:<id>

sheet.open(activity.id) //  push  → the sheet opens
sheet.isOpen            //  read  → is this modal's layer in the hash
sheet.id                //  read  → what it was opened for, decoded
sheet.close()           //  pop   → back to the URL it was opened from
<Dialog open={sheet.isOpen} onOpenChange={sheet.setOpen} />
```

Three things follow that a boolean cannot give:

- a **refresh** — or a link sent to someone else — reopens the sheet the reader
  was in, however deep;
- the **back gesture** dismisses what is on top of the page instead of leaving
  the page, which is what it means everywhere else on a phone;
- and the thing being looked at is **named**, so "the transfer I was just
  reading" has an address.

The page does not remount on a hash change, so scroll position, the tab in view
and the query cache all survive in both directions.

**The hash is a stack.** `#fullscreen/player:4711` is the full-screen pitch
with a player's breakdown on top of it — the one case where a sheet opens over
another one. Each layer is `key` or `key:id`, outermost first; opening pushes a
layer and closing drops it *and anything above it*. Where the hook pushed the
entry the app is on, closing goes **back** rather than replacing, so a back
press after closing does not spend itself repainting the same screen. Where it
did not — a refresh, a shared link — the hash is dropped in place instead.

**A dismissed sheet does not come back on a forward press.** Going back does
not delete the entry the modal was open in — it is still sitting ahead of the
reader, and forward (or the forward swipe on iOS) would reopen what they just
dismissed. The History API cannot drop it: only a `pushState` truncates what is
ahead, and pushing puts a second identical entry under the reader, which would
spend their next *back* press repainting the screen they are already looking
at. Back is used constantly on a phone and forward hardly at all, so the entry
is marked **spent** instead: a forward press onto it opens nothing — the modal
is declined during render, so no frame of it is ever painted — and the layer
comes out of the URL in place, so the address matches the screen and a refresh
there cannot bring the sheet back either. It is short-lived in any case; any
ordinary navigation truncates the stack ahead and throws the entry away.

A link *inside* a hash modal needs no `onClose`: it changes the URL, the hash
goes with it, and the modal closes by construction. Those links carry `replace`
so the destination swallows the modal's entry — otherwise the way back out of a
player's page leads through the sheet it was opened from. A link that *pushes*
leaves the sheet's entry behind rather than ahead, and going back to it does
find the sheet open again — the entry was never dismissed.

| Hash | Where |
| ---- | ----- |
| `#activity:<id>` | [Events](pages/events.md) — the transfer, achievement and matchday sheets |
| `#match:<matchId>` | [Player](pages/player-detail.md) — a match's points breakdown |
| `#player:<playerId>` | The breakdown behind a portrait on the [squad's live](pages/squad.md#live-tab), [duel](pages/duel-detail.md), [manager matchday](pages/manager-matchday.md) and [match](pages/match-detail.md) pitches |
| `#fullscreen` | The duel and match pitches, full screen |
| `#poster` | The projected eleven, on a [player](pages/player-detail.md) and on a [club](pages/team.md) |
| `#legend`, `#formations` | The [squad](pages/squad.md)'s symbol legend and formation reference |
| `#offer:<playerId>` | [Transfermarkt](pages/market.md) — the bid dialog |

The [manager page](pages/manager-detail.md)'s lineup tab reuses three of these
unchanged — `#fullscreen`, `#player:<id>` and the stack of the two — because it
draws the same pitch as a duel does with one eleven on it.

**Two kinds of modal are deliberately left on `useState`**, and both fail the
one test that matters — whatever the modal shows has to be recoverable from the
URL, because a refresh will reopen it with nothing but an id in hand:

- the **confirmations** — a sale, a swap, taking a player off the pitch,
  joining a league — are asked about a selection that a refresh throws away,
  and re-asking a question about a selection nobody can see is worse than not
  restoring it;
- the **pickers** — matchday, season, and the nav drawer — exist to change
  where you are, and their way out is a choice rather than a dismissal. Their
  selection navigates, and a close racing that navigation would undo it.

## Landing without a league

Three components cooperate so the user never has to choose a league when there
is an obvious answer.

**[`HomeRedirect`](../src/routes/HomeRedirect.tsx)** handles `/`. It reads the
remembered league id from `localStorage` synchronously — no query, so no
loading state — and redirects to it, or falls through to `/leagues`.

**[`LeagueGate`](../src/pages/LeagueGate.tsx)** handles `/leagues`. It
resolves rather than asks: fetch the league list, then `<Navigate>` to the
first league's events page. It only renders a screen for the three cases where
there is nowhere to send the user — loading, error, or an account in no
league. See [League gate](pages/league-gate.md).

**[`LeagueProvider`](../src/league/LeagueProvider.tsx)** validates
`:leagueId` against the fetched memberships. An id that is not in the list
(left the league, typo, stale bookmark) redirects to `/leagues`.

These three cannot loop. The worst case is a stale remembered id:

```
/  →  /leagues/999/events  →  /leagues  →  /leagues/4127831/events
      (stale, not in list)        (resolves)   (id taken from the live list)
```

The second hop can only ever target an id that came from the live list, so it
terminates. All redirects use `replace`, so the back button does not walk back
through them.

## Guards

**[`RequireAuth`](../src/auth/RequireAuth.tsx)** renders an `<Outlet />` when a
session exists, otherwise redirects to `/login` carrying
`state.from` so login can return the user to where they were headed. Because
the session hydrates from `localStorage` synchronously during the first render,
there is **no "checking…" state** — a returning user goes straight to the page
they asked for.

**`RedirectIfAuthenticated`** is the inverse, wrapping both `/login` and
`/register` so a signed-in user cannot sit on either.

The two [token sign-in](pages/token-login.md) routes have **no guard**. The
instructions are useful to anyone, and the landing page must not be behind
`RedirectIfAuthenticated`: a signed-in user who runs the bookmarklet has to
end up in the account the token names, not be sent on to the old one. The
token rides in the fragment, which survives nginx's fallback to `index.html`
([Building and deploying](deployment.md)).

`/login` and `/register` are eagerly imported rather than lazy — they are the
app's entry point, and a spinner before the login form would be worse than the
few kilobytes saved. The two token sign-in pages are lazy like the rest.

## League context

[`LeagueProvider`](../src/league/LeagueProvider.tsx) is a layout route: it
resolves the league, then renders `<Outlet />`. Consumers use
[`useActiveLeague()`](../src/league/useActiveLeague.ts), which throws outside a
league route rather than returning `undefined` — a bug surfaces immediately
instead of rendering blank fields.

```ts
const { league, leagueId, competitionId, leagues, switchLeague } =
  useActiveLeague()
```

`switchLeague(id)`:

1. Remembers the new id for the next visit.
2. Drops the departing league's cache (`removeQueries` on
   `['league', oldId]`).
3. Navigates to **the equivalent page** in the new league —
   `/leagues/A/market` becomes `/leagues/B/market`, falling back to
   `events` when the sub-path cannot be determined.

The provider also writes the active league id to storage on every mount, which
is what `HomeRedirect` reads.

## App shell

[`AppShell`](../src/components/layout/AppShell.tsx) is the chrome every league
page renders inside. It owns spacing, safe areas and scroll behaviour so pages
only handle their own content.

Phone and tablet — navigation is behind the hamburger:

```
┌─────────────────────────────────────┐
│ ☰   MADMASSCREM Sunday Leauge   (A) │  Header — sticky, backdrop blur
├─────────────────────────────────────┤
│                                     │
│           <Outlet />                │  max-w-well, px-3, pb-safe
│    (RouteErrorBoundary + Suspense)  │
│                                 ⋮   │  the pages, under the right thumb
└─────────────────────────────────────┘
```

The dots in that corner are the shortcut described in [The dots in the
corner](#the-dots-in-the-corner): the last tab of the page's own bottom bar
where it has one, and a small floating button where it does not.

From **`lg` (64rem)** up the drawer becomes a permanent column and the
hamburger goes away. The header keeps spanning the full width above both:

```
┌───────────────────────────────────────────────────────┐
│     MADMASSCREM Sunday Leauge                     (A) │  full-width header
├──────────────┬────────────────────────────────────────┤
│ ⬛ Liga     › │                                        │
│              │            <Outlet />                  │
│ Übersicht    │      max-w-well, centred in the rest   │
│ Mannschaft   │                                        │
│ Rangliste    │                                        │
│ ─────────    │                                        │
│ Liga beitr.  │                                        │
│              │                                        │
│ ───────────  │                                        │
│ Ticket erst.↗│  the footer, pinned                    │
│ Abmelden     │  sticky, h = 100dvh − header           │
└──────────────┴────────────────────────────────────────┘
```

### Two surfaces, one at a time

[`NavContent`](../src/components/layout/NavContent.tsx) holds the league card,
the page links and *Liga beitreten*. The **league card is a link** — it opens
[Liga](pages/league.md), the page about the league itself — and it used to
print the manager's budget under the name. That figure is gone: it is the
*manager's* money shown where the **league** is named, it is already on
[Transfermarkt](pages/market.md) where it is spent, and it made the league's
identity read as an account balance. The card is that page's only entry point,
which is why the page has no entry in `navigation.ts`. It is rendered twice — inside
[`NavDrawer`](../src/components/layout/NavDrawer.tsx) below `lg` and inside
[`NavSidebar`](../src/components/layout/NavSidebar.tsx) from `lg` up — so there
is one list of pages, not two that can drift.

### The footer: a ticket, and the way out

[`NavFooter`](../src/components/layout/NavContent.tsx) is pinned under the
scrolling list on **both** surfaces — the sidebar's bordered foot and the
drawer's `footer` slot — and holds two rows that are not pages:

| Row | What it is |
| --- | ---------- |
| **Ticket erstellen** ↗ | the project's [issue tracker](https://github.com/fundreas/litbase/issues) on GitHub, in a new tab |
| **Abmelden** | `signOut()`, red, see [Authentication](authentication.md) |

**Why the tracker is in the app at all.** There is no feedback form and no
backend that could receive one; the repo is public, so its issues page *is* the
channel. Putting it two taps from any screen is the difference between a bug
being reported and being muttered about.

**The list, not `/issues/new`.** Landing on the list means the reader sees
whether the thing is already filed before writing it up again, and GitHub's own
*New issue* button is the first thing on that page.

**It is also in the [`UserMenu`](#the-header)** behind the avatar, from
[one constant](../src/components/layout/navigation.ts) — two menus that point
the same link at different places is exactly the bug a shared constant makes
impossible. Both places for the same reason: it is about *the app*, not about
the league, which is what the foot of a nav and the face in the corner are both
for.

It is a real `<a target="_blank">` in both, not a handler that navigates — so
middle-click and *open in new tab* work and the target shows on hover — and it
carries the app's `ExternalLink` arrow, the same mark
[`LigainsiderLink`](../src/components/LigainsiderLink.tsx) ends with. In the
drawer it closes the drawer on the way out, as every other row there does.

**The switch is CSS, not JavaScript.** The sidebar is `hidden lg:flex` and the
hamburger is `lg:hidden`, so there is no flash on first paint and no layout
that depends on a resize handler having fired. Navigation reads the breakpoint
in JavaScript in exactly one place, and only to **close an already-open
drawer** when the window grows past it (rotating a tablet) — otherwise the
drawer would sit on top of the sidebar that just appeared, with the hamburger
gone. The `matchMedia` query in `AppShell` therefore has to stay in step with
those `lg:` classes.

### The same breakpoint turns the pitches

`lg` is also where **every pitch in the app turns on its side** — see
[Landscape from `lg` up](pages/squad.md#landscape-from-lg-up). That one is not
a class but a different arrangement of components and a different sizing
budget, so it does go through `matchMedia`, in
[`usePitchOrientation()`](../src/components/squad/pitchMetrics.ts) on top of
the general [`useMediaQuery()`](../src/lib/useMediaQuery.ts). One rule for all
six pitches, so a reader never meets one of each; and the same 64rem as the
sidebar, because "wide screen" should mean one thing in this app.

A **full-screen** pitch adds `(orientation: landscape)` to that test, so a
phone turned sideways with nothing else on the glass gets the sideways pitch
too. Inline it does not: a sideways phone still spends its height on the
header, the tab bar and whatever sits under the grass.

Three behaviours:

- **Navigation closes the drawer**, including via the browser back button.
  This is done by comparing the current pathname against a stored one *during
  render* rather than in an effect, so the drawer never paints for a frame on
  top of the new page.
- **Growing past `lg` closes it too**, per above.
- **Each page starts at the top**, via a `scrollTo` effect keyed on pathname.

## Header

[`Header`](../src/components/layout/Header.tsx) — sticky, translucent with a
backdrop blur, padded for notches with `pt-safe`. It spans the **full window
width** at every size and sits above both navigation surfaces, so the sidebar
starts underneath it rather than beside it.

Three custom properties in [`index.css`](../src/index.css) keep the offsets in
one place: `--header-h` is the bar itself, `--notice-h` is the notification row
below it, and `--header-total` adds the notch padding above the bar — which is
what anything sticking *below* the header needs, the sidebar included.

Three slots:

| Position | Component |
| -------- | --------- |
| Left | Hamburger button, opens the nav drawer — **`lg:hidden`** |
| Centre | [`LeagueSwitcher`](../src/components/layout/LeagueSwitcher.tsx) |
| Right | Magnifier → [Spieler suchen](pages/players.md), then [`UserMenu`](../src/components/layout/UserMenu.tsx) |

…and one more line under all three, when there is something to say — see
[The notification row](#the-notification-row).

The bar's contents are **not** capped to the content column's `max-w-well` any
more. With a sidebar down the left of a wide window, a centred bar left the
avatar floating in the middle of the screen instead of in its corner.

**The magnifier** is a plain `Link` to [Spieler suchen](pages/players.md), not
a button that drops a search field into the bar. Search is a page here: the
term lives in `?q=`, the result is linkable, and the back button is the way
out of it. It sits in the bar rather than in the drawer because it is wanted
*from* a page, mid-thought, and a search two taps deep is one nobody makes —
the same argument that puts *Einstellungen* behind the avatar beside it.

**`LeagueSwitcher`** is a Radix dropdown listing every league with its
placement and budget, a check mark on the active one. With only one league it
degrades to plain text — a dropdown with a single option is noise. This is
the app's only league switcher.

**`UserMenu`** is the avatar dropdown. Its **head row — the avatar, name and
email — is a link to the reader's own [manager page](pages/manager-detail.md)**,
the same page a row of the standings opens; below it,
[*Einstellungen*](pages/preferences.md),
[*Ticket erstellen*](#the-footer-a-ticket-and-the-way-out) and *Abmelden*, plus
a footnote showing when the session expires and whether it renews
automatically.
It is everything about **the reader** rather than about the league — which is
why the settings page is reached from here and has no entry in the drawer or
in the dots sheet, both of which list the league's pages. It deliberately has
**no** "switch league" entry — `/leagues` forwards straight into a league, so
such an item would bounce right back. It no longer carries *Neu laden*
either: every query refetches on its own schedule and the market polls, so the
row was the browser's own reload button spelled out in German.

### The notification row

[`OfferNotice`](../src/components/layout/OfferNotice.tsx) is a second line
inside the same sticky header, and it is nothing at all until **another manager
bids on a player you put on the market**:

```
┌─────────────────────────────────────┐
│ ☰   MADMASSCREM Sunday Leauge   (A) │  the bar
├─────────────────────────────────────┤
│ ⚖ 3 Gebote für 2 deiner Spieler › ✕ │  --notice-h, links to /market/offers
├─────────────────────────────────────┤
│           <Outlet />                │
```

A bid is the one thing in this app that **lands while you are looking at
something else and goes away if you ignore it** — it stands until you accept
it, decline it, or the bidder pulls it — and the only other place it shows is
the market page's [*Gebote*](pages/market.md#the-selling-side-when-there-is-one--gebote)
view, which nobody opens on the off-chance. So the count and the way there
belong to the chrome.

- **It is inside the `<header>`**, not a sibling under it, so it sticks with the
  bar rather than scrolling away.
- **The header is therefore taller while it is up**, and everything pinned
  below the header has to clear it: the sidebar, the squad's sticky sale
  calculator. That is done in CSS, not in props — the row marks itself
  `data-offer-notice` and `body:has([data-offer-notice])` redeclares
  `--header-total` with `--notice-h` added. Same `:has()` trick the shell uses
  to hide the floating dots under a docked bottom bar: no state to lift, and
  nothing for a page to remember.
- **It costs no request.** The bids arrive on your own listings in the market
  payload, so the row mounts
  [`useMarket`](../src/api/hooks/useMarket.ts) — the same query key the market
  page reads. One cache entry, one timer, **thirty seconds**, paused by React
  Query while the tab is in the background. The one poll in the app now runs on
  every page of a league, and arriving on *Transfermarkt* finds the list
  already fetched.
- **The ✕ dismisses the bids standing now**, not the notice. Three things bring
  the row back: **a new bid** (what is dismissed is a *set of offer ids*, so an
  id nobody has closed the row on is a bid unseen — a count would be fooled by
  one bid pulled and another placed between two polls), **a reload**, and
  **switching leagues**. The set is React state and **deliberately not
  persisted**: a bid stands until it is answered, so a dismissal that outlived
  the tab would bury a live offer for as long as it stood.
- **It stays up on the *Gebote* view too**, where the bids it counts are
  listed. Hiding it there read as the notice being consumed by the tap that
  opened the view, and took the count out of the chrome at the moment the
  reader was working through it.

### The squad news toast

[`SquadNewsToasts`](../src/components/layout/SquadNewsToasts.tsx) is the shell's
other arrival-while-you-are-elsewhere surface, and the app's **only global
toast host**. It sits at the foot of the shell rather than inside the header,
because unlike a standing bid a headline is a thing that happened once:

```
┌─────────────────────────────────────┐
│           <Outlet />                │
│                                     │
│ ┌─────────────────────────────────┐ │  ← raised lane: the news toast
│ │ Michael Olise: Fit und bereit ✕ │ │
│ └─────────────────────────────────┘ │
│ ┌─────────────────────────────────┐ │  ← base lane: a page's own toast
│ │ Spieler entfernt   Rückgängig ✕ │ │
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

- **It is mounted here so the poll runs everywhere.** The queries it observes
  are [`useSquadNews`](../src/api/hooks/useSquadNews.ts), LigaInsider's news
  about the reader's own players, re-read every three minutes and **paused
  while the tab is in the background**. On the feed those same query keys are
  what draws the [news rows](pages/events.md#news-in-the-feed), so the two
  share one cache entry and one timer. See
  [the docs](ligainsider.md#the-squads-news-in-the-feed-and-in-a-toast) —
  including the one constant that turns the whole thing off.
- **Two lanes, so nothing covers anything.** [`Toast`](../src/components/ui/Toast.tsx)
  takes a `raised` prop, and the global host is the only caller that passes it:
  a page's own toast — the scout list's undo, the report's share — keeps the
  lane above the bottom bar, and a news toast sits clear above it. The header's
  `OfferNotice` is at the other end of the screen entirely.
- **Tapping it navigates *and* closes**; the ✕ closes and does nothing else. A
  toast left standing over the page it just opened is the thing it was pointing
  at, covered up.
- **More than three articles in one tick become one toast** — *"N neue News zu
  deinem Kader"* — linking to `/leagues/:leagueId/events?filter=news`.

## The feed's filter is in the query string

`?filter=news` · `?filter=transfers` on `/leagues/:leagueId/events`, with
*Alle* as the absent default — [`lib/feedFilter.ts`](../src/lib/feedFilter.ts)
owns the spelling and the parsing.

It is in the URL for the reason every chip row in this app is (a filtered list
survives a refresh and can be sent to someone), and for one reason of its own:
the news toast above is raised on **some other page**, and the only way it can
point at *the feed, showing news* is a link. A filter held in component state
would have had nothing to link to. Unknown values fall back to *Alle*, so a
mangled link lands on the whole feed rather than on nothing.

## Navigation

Both surfaces read one config,
[`navigation.ts`](../src/components/layout/navigation.ts):

```ts
{ to: 'events',    label: 'Aktivitäten', icon: … }
{ to: 'squad',     label: 'Mannschaft',   icon: …, alsoMatches: ['players', 'lineup'] }
{ to: 'market',    label: 'Transfermarkt', icon: … }
{ to: 'ranking',   label: 'Rangliste',    icon: … }
{ to: 'matchcenter', label: 'Matchcenter', icon: …, alsoMatches: ['duels'] }
{ to: 'matchday',  label: 'Spieltag',     icon: … }
{ to: 'dritte-halbzeit', label: 'Dritte Halbzeit', icon: … }
```

**Dritte Halbzeit is last** because it is the thing you reach for *after* the
weekend rather than during it — and because most readers will arrive from the
[companion row in the activity feed](pages/events.md#the-dritte-halbzeit-row)
with the matchday already chosen, not from the drawer at all. It has no
sub-routes: the story is a full-screen layer over the page rather than a view
of its own, so there is nothing else to address. See
[Dritte Halbzeit](pages/dritte-halbzeit.md).

**[Vorglühen](pages/vorgluehen.md) has no entry of its own** and lights this
one. Its card is on the Dritte Halbzeit page — the two are the same weekend
from opposite sides, and the drawer's prefix match covers `vorgluehen` through
`alsoMatches`. A second entry would have made two features out of one gesture,
and would have had to be hidden on a closed matchday, which is a conditional
entry for no gain.

**Every entry is in every league.** There used to be one conditional entry,
*Duelle*, shown only where the league plays duels — which made the drawer call
`useRanking` and filter on a `requiresDuelMode` flag, and made the menu change
shape when you switched between a duel league and a normal one. That page is
now the [Matchcenter](pages/matchcenter.md): one matchday of the league, which
every league has, with the pairings as an extra view where there are pairings.
So the entry is the same everywhere, the flag is gone, and the navigation asks
the API for nothing.

**League-dependent views are the page's business, not the menu's.** Routes are
registered unconditionally — the table is built once, at module load, long
before any league is known — and a page decides what a URL shows once it knows
the league: the Matchcenter shows the ranking on its bare URL where there are
no duels, the squad's `/live` redirects when no matchday runs. This is the
pattern to copy.

**Only built pages are listed.** `players` (*Alle Spieler*) is still a
[`PagePlaceholder`](../src/components/PagePlaceholder.tsx) stub, and offering it
in the drawer promises a screen that is not there. Its **route is untouched** —
a direct URL still opens the stub — so it comes back by adding its entry here
once the page exists. `table` (*Bundesliga-Tabelle*) was the other stub; it is
now the table view of the [Saison](pages/season.md) page, and `/table`
redirects onto it.

**Detail routes keep their page lit.** `isNavItemActive()` matches a nav item's
segment exactly *or* as a path prefix, so `/matchcenter/ranking` and a
manager's matchday at `/matchcenter/managers/:managerId` all keep
**Matchcenter** highlighted — and so does the duel detail at
`/duels/3212306-2857817`, through `alsoMatches: ['duels']`: it stayed where it
was when its list moved. A drawer that goes blank as
soon as you tap into a row reads as having left the app. The rule is general,
so any future detail route inherits it without a per-item flag.

**Mannschaft** is the only entry for the *squad* page, even though it has three
routes: the tabs on that page are the natural way between the squad list, the
lineup and the [live view](pages/squad.md#live-tab), and a second drawer entry
for a sibling tab is noise. (It is the manager's own team; the *club* pages at
`/teams/:teamId` are a different thing, listed under **Teams** — see below.)
It therefore
resolves the active item with `isNavItemActive()` rather than `NavLink`'s own
matching. That helper also prefix-matches, so a page's detail routes keep its
entry lit: `/squad/lineup` and `/players/:playerId` both leave **Mannschaft**
highlighted, rather than the drawer going dark the moment you tap into a row.

**The [manager page](pages/manager-detail.md) has no entry either**, and its
list is *Rangliste* — so that entry carries `alsoMatches: ['managers']`. Unlike
the club page below, the prefix rule could not do this on its own: the page
lives at `/managers/:managerId`, beside `/ranking` rather than under it. Giving
it a parent route was the alternative and it would have meant
`/ranking/managers/:id`, which reads as a *view of the standings* rather than as
a manager, and would have put a list segment in the middle of every link to one.
So this is the one detail page that names its list explicitly.

**The [club page](pages/team.md) has no entry of its own**, and never will: a
drawer entry needs a single subject — *your* squad, *the* market — and a club
page has eighteen of them. It is a detail page like a player's, and one way in
is still the thing that names a club on the screen you are already on: the crest
in the [player header](pages/player-detail.md) and either crest on a
[match](pages/match-detail.md)'s scoreline.

It does now **light an entry**, though, because it has a list above it.
[Saison](pages/season.md) is registered as `/teams` with the club page at
`/teams/:teamId` **beneath** it rather than beside it, so the prefix rule above
keeps **Saison** highlighted for the club page and all four of its tabs —
however the reader got there. That was the one case the rule did not cover, and
the fix was giving the detail page a parent rather than giving it a flag.

There is **no global bottom tab bar**: it duplicated the drawer, ate a row of
screen height on exactly the small screens where the pitch needs it, and forced
a second, coarser notion of which entry was active (`/lineup` had no bar entry
of its own, so **Mannschaft** had to stand in for it). What the bottom *does*
carry, on every page, is three dots in the right-hand corner — a thin tab of a
page's own bar where there is one, a small floating button where there is not.
The pages behind one thumb, described in [The dots in the
corner](#the-dots-in-the-corner) below.

Several pages dock a bar **of their own**, which is a different thing:
[`BottomTabBar`](../src/components/ui/BottomTabBar.tsx) switches between views
of the page you are already on — Kader ⇄ Aufstellung ⇄ Live, the player page's
four tabs, the match page's three, the [duel page](pages/duel-detail.md)'s
Aufstellung ⇄ Rangliste ⇄ Vergleich, the [team page](pages/team.md)'s four, the
[manager page](pages/manager-detail.md)'s five in a duel league, and
the [market](pages/market.md#the-bar-and-which-tabs-it-has)'s Markt ⇄ Manager ⇄
Scouting ⇄ Gebote, the [Rangliste](pages/ranking.md#two-views)'s Rangliste ⇄ Battles —
rather than between pages, and exists only while that page is open. Two of those bars have a **conditional last tab**, appearing only while
something is being played: the squad page's *Live* while a matchday runs, and
the team page's while that club's own fixture does. Both are **appended**
rather than inserted, so the permanent tabs never move under a thumb that had
learned where they are.

The manager page's fourth tab is a third case: always there, but **named after
what the league makes of it**. One route, one component, and a label that reads
*Duelle* where the league plays them and *Leistung* where it does not — because
the list underneath is a season of duels in the first case and a season of
matchdays in the second. Hiding the tab outside a duel league, the alternative,
would have taken a whole season view away from the leagues that have no other
one; see [Manager](pages/manager-detail.md#duelle--leistung).

**Five tabs are the most a bar holds.** The row divides its width evenly, so
each tab takes a slice off every other one, and past five items — the manager
page, counting the dots — a label like *Aufstellung* no longer
fits on one line, which at a fixed row height means it is pushed out of the
row. So the bar **tightens** at that point rather than breaking: less padding
between the tabs, a slightly smaller label, and a label that truncates in every
arrangement. A sixth would want a different control, not a tighter one.

The market's bar is conditional as a **whole**, and so is each of its three
last tabs: *Manager* appears while the league is selling something, *Scouting*
while anybody is on your scout list, *Gebote* while a listing of your own is
up, and the bar itself only once two tabs are inhabited — a one-tab bar spends
a row of screen height offering no choice, and a tab that opens an empty view
is a question with one answer. They are **inserted in a fixed order** rather
than appended, the market's own: the house, the league, the players you are
watching, then you. At four plus the dots it is also the second bar to reach
the tightening described above, which is what the short label *Scouting* is
for.

It is the one bar with **badges**, both counting something that lands while
nobody is looking at that view: the bids standing on your listings on *Gebote*,
and on *Scouting* the players you are watching who have turned up on the market
since you last opened the list. A badge is drawn only above zero, and *Manager*
has none: a new listing there is news about the league, not something waiting
for an answer.

The bar is `fixed`, not `sticky` — it was reported scrolling out of view, and
sticky is only ever as reliable as the height chain above it. So it pins to the
viewport and starts where the sidebar ends (`lg:left-64`) rather than lying
across it, and it reserves its own footprint in the flow so the last row of a
list can be scrolled clear of it.

Pages can claim the leftover viewport height: `main` is a flex column, so a
page root with `flex-1` fills it. The [lineup](pages/squad.md#lineup-tab) uses
this, and gained a row of height when the bar went.

### The dots in the corner

Reaching another page on a phone was a stretch to the **top left** — the far
corner from a right thumb — followed by a pick from a drawer covering the
screen. Two deliberate moves for the app's most frequent act, the first of them
across the whole display, while the thumb sits parked in the opposite corner.

So the bottom right of every page holds three vertical dots, and the sheet of
pages they open is one component either way:
[`NavMoreMenu`](../src/components/layout/NavMoreMenu.tsx) — the gesture, the
sheet and the dim. Two wrappers of a dozen lines each decide only *where the
dots sit*, and the sheet is `absolute`, so it anchors to whichever positioned
box they hand it:

| | Where | What it looks like |
| --- | --- | --- |
| [`NavMoreTab`](../src/components/layout/NavMoreTab.tsx) | the outer cell of a page's own `BottomTabBar` | `w-8` against the tabs' `flex-1`, fenced off by a border on its inner side — **not** a view of the page, the one entry in the row that leaves |
| [`NavMoreFab`](../src/components/layout/NavMoreFab.tsx) | floating in the same corner, on pages with no bar | a 40px round button, `pb-safe` clear of the bottom edge — bordered, raised and translucent, because it has no bar to belong to and nothing reserves it room |

**Bottom right is the default, not a law.** `menuShortcut` in
[Einstellungen](pages/preferences.md) moves both to the left corner or takes
both away, and it is deliberately *one* setting for the two wrappers: they are
one thing to the reader, and a preference that moved only the tab would put
the shortcut in a different corner depending on which page you were on — the
exact inconsistency it exists to remove. `left` mirrors the whole cell, the
divider included, and the sheet grows from `origin-bottom-left`; `hide`
renders neither, which costs a reach rather than a way out, because the drawer
was always the complete surface.

Neither is passed in by a page: the bar adds its own tab, and the shell adds
the floating button. "Always there" is the whole point, and a page that had to
opt in would be the page where the reach comes back. Both are `lg:hidden`: from
`lg` up the sidebar is already on screen.

**Which of the two appears is decided in CSS**, and by the page's own markup
rather than by any state: a docked bar marks itself `data-bottom-bar`, the
shell root is a `group/shell`, and the floating button carries
`group-has-[[data-bottom-bar]]/shell:hidden`. Nothing to register, nothing to
keep in step — and it follows a bar that comes and goes with its data (the
[market](pages/market.md)'s does, once it has two views to offer) in the same
frame it appears, as well as the moment before a lazy page has mounted its own.

**No page reserves it room**, unlike a bar, which keeps its own footprint in
the flow. A strip of padding for a 40px corner button would come out of every
page's height, the pages that claim the window's leftover height for a pitch
included — which is where height is worth most and where this corner is grass.
It costs the right-hand end of a list's last row at the very bottom of a long
scroll, which is what a floating button costs everywhere, and is why this one
is small and translucent.

```
┌──────────────┐
│ 👤 Andreas   │   ← your own manager page, first and nearest the thumb
├──────────────┤
│ Aktivitäten  │
│ Mannschaft   │   ← thumb slides up; the row under it fills, the phone ticks
│ Transfermarkt│
│ Rangliste    │
└──────────────┘
   ▲                lift over a row  → that page opens
┌──┴──┬─────┬───┐
│ Markt│Gebote│ ⋮ │   lift on the dots → the sheet stays open
└──────┴─────┴───┘
```

**The press opens it, not the release.** From `pointerdown` the same unbroken
press can finish the job: slide up, and the row under the thumb fills and the
phone ticks as it is crossed; lift, and that page opens. The rest of the
gesture follows from what a thumb actually does:

| The thumb | What happens |
| --------- | ------------ |
| slides up over the rows | the row under it fills; a short buzz per row crossed |
| lifts over a row | that page opens |
| slides off the sheet | nothing is highlighted — but the sheet **stays**, because sliding out is how a choice is withdrawn |
| lifts outside | the sheet closes, nothing chosen |
| lifts on the dots, never having moved | a plain tap: the sheet is **left open** and its rows are ordinary links, so a second tap navigates |
| taps the dots again | put away — and a *press* from that state is a gesture again, so tapping it open costs nothing |

The last two are one event landing in different places, which is why the
release tests the dots' own rectangle — otherwise a tap would open the sheet on
the way down and close it again on the way up.

Three implementation notes, each of which the gesture does not work without:

- **The press is captured.** `setPointerCapture` on the dots keeps every
  `pointermove` and the `pointerup` coming to them however far away the thumb
  has moved, which is what makes this one press rather than a press that hands
  over to whatever it slides onto. It also means the sheet cannot scroll under
  the thumb mid-drag, since it never sees the touch.
- **The row under the thumb is asked of the document**, not of React: no row
  ever receives a pointer event, so `elementFromPoint` is hit-tested against a
  `data-nav-more-to` attribute that carries each row's path.
- **The dim is a portal on `body`.** The bar carries `backdrop-blur`, and a
  `backdrop-filter` makes its element the containing block for `fixed`
  descendants — an in-place dim would stretch to the bar's own box rather than
  to the window. It sits at `z-40`, and the bar raises itself to `z-50` while
  the sheet is out, so the bar stays lit with the sheet growing out of it. That
  is why the open state lives in `BottomTabBar` rather than in the menu: an
  element cannot raise its own parent. (The floating button has no parent to
  raise, so it keeps its own state and lifts itself.) Being up there also means
  any navigation puts the sheet away, the back button included — the same
  during-render pathname comparison the shell uses for the drawer.
- **The dim dismisses on the release, not the press.** It already swallows the
  press, so the row or button under a dismissing tap never sees a
  `pointerdown` — but a tap is a press *and* a release, and a dim that
  unmounted in between would leave the release to be hit-tested against
  whatever had become topmost, so a tap meant to close the sheet would open a
  player. Closing on `click` keeps the dim in the DOM for the whole tap: it is
  the tap's own target, the page gets nothing, and nothing is decided until the
  finger comes off — the rule the gesture follows too.

The sheet's **first row is the reader's own
[manager page](pages/manager-detail.md)**, wearing their own avatar instead of
a glyph and separated from what follows by a hairline. It is the row nearest
the thumb because it is the page most often wanted mid-game and the one the
app had no short way to — everywhere else it is reached through the standings,
or from behind the avatar in the far top corner, which is the reach the dots
exist to remove. A portrait rather than an icon, because it is the picture the
standings and the duels have already taught, and because the one row here that
is about *you* should not look like the ones about the league. It carries
`data-nav-more-to` like any other row, so the press-and-slide gesture lands on
it the same way; signed out, it is simply absent.

Under it the sheet lists **the pages**, from the same `navigation.ts` with the
same active-entry rules — the same list in every league. It
deliberately leaves out the rest of the drawer — the league card, *Liga
beitreten*, *Ticket erstellen*, *Abmelden*: none of them is what a thumb
reaches for mid-game, and every extra row pushes the top ones out of reach. The drawer stays the complete
surface, and the hamburger stays where it is.

[`NavDrawer`](../src/components/layout/NavDrawer.tsx) is built on
[`Drawer`](../src/components/ui/Drawer.tsx), which wraps Radix Dialog — so
focus trapping, scroll locking, `Escape` and `aria-modal` all come for free.
The [footer](#the-footer-a-ticket-and-the-way-out) — the ticket link and
logout — is pinned to its `footer` slot, the same component the sidebar pins
under its own list.

[`NavSidebar`](../src/components/layout/NavSidebar.tsx) is a plain `<aside>`,
16rem wide with a right border, sticky below the header and exactly the
viewport minus the header tall — so a long nav scrolls inside itself rather
than with the page, and logout stays pinned to its foot. No dialog machinery:
it is not a layer over the page, it *is* part of the page, and trapping focus
in permanently visible navigation would be wrong.

Both carry **Liga beitreten** → [`/join`](pages/join-league.md) below a
separator.
That one is declared inline rather than in `navigation.ts`, because every entry
there is built from the `/leagues/:leagueId/...` pattern and `/join` is
deliberately not league-scoped.

## Code splitting

Pages are lazy, declared in
[`routes/lazyPages.tsx`](../src/routes/lazyPages.tsx) — kept in a separate
file because a module that mixes components with plain values (like `router`)
breaks React Fast Refresh.

Two `Suspense` boundaries: one in `AppShell` around the outlet, and one in
[`App.tsx`](../src/App.tsx) around `RouterProvider` for the lazy routes that
render outside the shell (`LeagueGate`).

## Adding a page

1. Create `src/pages/MyPage.tsx`.
2. Lazy-export it from [`lazyPages.tsx`](../src/routes/lazyPages.tsx).
3. Add a child route under `AppShell` in
   [`router.tsx`](../src/routes/router.tsx).
4. Add an entry to [`navigation.ts`](../src/components/layout/navigation.ts) —
   that alone puts it in the drawer.

The page body itself:

```tsx
export function MyPage() {
  const { leagueId } = useActiveLeague()
  const { data, isPending, isError, error, refetch } = useSquad(leagueId)

  if (isPending) return <SkeletonList />
  if (isError) return <ErrorState error={error} onRetry={() => void refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="…" subtitle="…" />
      {/* content */}
    </div>
  )
}
```

## UI primitives

[`components/ui/`](../src/components/ui/) — all touch-sized, all theme-token
based.

| Component | Notes |
| --------- | ----- |
| `Button` | Variants `primary` / `secondary` / `ghost` / `danger`; sizes clear 44px |
| `Input` | Labelled, 16px font (no iOS zoom), error and hint slots, trailing slot |
| `Avatar` | Radix Avatar; resolves CDN paths, falls back to initials |
| `Drawer` | Radix Dialog as an off-canvas panel, left or right |
| `DropdownMenu` | Styled Radix dropdown, 44px rows |
| `ConfirmDialog` | Radix Dialog — bottom sheet on phones, centred from `sm` |
| `Tabs` | Styled Radix Tabs with equal-width segments |
| `FilterChip`, `FilterChipRow` | Toggleable filters in a sideways-scrolling row |
| `SwitchBar`, `SWITCH_CHIP` | The strip of siblings above a detail page — [match](pages/match-detail.md#the-switch-bar), [duel](pages/duel-detail.md#the-switch-bar) |
| `Card`, `CardHeader`, `StatTile` | Panels and the label-over-value tile |
| `PlacementChange` | Up/down mark for a table movement; nothing at all when it held |
| `Toast` | One line at the foot of the screen — an undo, or a headline that arrived. `raised` puts it in the lane above a page's own; see [The squad news toast](#the-squad-news-toast) |
| `Skeleton`, `SkeletonList` | Loading placeholders |
| `Spinner` | Inline SVG spinner |
| `LoadingState`, `ErrorState`, `EmptyState` | The three shared page states |
| `PageHeading` | Consistent title block — start every page with one |
| `PagePlaceholder` | Scaffold for a page with a query but no UI yet |
