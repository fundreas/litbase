# Dritte Halbzeit

[← Back to index](../README.md) ·
Route `/leagues/:leagueId/dritte-halbzeit?day=N[&play=1]` ·
[`src/pages/DritteHalbzeitPage.tsx`](../../src/pages/DritteHalbzeitPage.tsx)

One closed matchday of the league, retold as a swipeable story of about ten
pages — the reader's own weekend first, then the league's. A "Spotify Wrapped"
for a Kickbase matchday, which is what Andreas asked for; the name is the
German for the drinking and arguing that follows a match, and the design is
built out of that rather than out of the music app.

## The shape of it

Three layers, deliberately kept apart so the middle one can be tested without a
browser:

| Layer | Where | What it does |
| ----- | ----- | ------------ |
| The fan-out | [`useDritteHalbzeit.ts`](../../src/api/hooks/useDritteHalbzeit.ts) | Fetches one matchday from six endpoints, reports progress, assembles a `ReportInput` |
| The builders | [`lib/dritteHalbzeit/`](../../src/lib/dritteHalbzeit/) | **Pure.** One function per page; each returns `null` when its data is too thin. `buildReport` picks the running order |
| The player | [`components/dritte/`](../../src/components/dritte/) | Full-screen pages, progress segments, tap, swipe, keyboard |

The middle layer has no React and no network in it, which is what lets
[`report.test.ts`](../../src/lib/dritteHalbzeit/report.test.ts) exercise every
drop rule against a hand-written league rather than against a weekend that
happens to have the right shape.

## Layout

```
  ‹   11. Spieltag ⌄                     ›     ← the picker IS the page
      Fr, 21. Nov. – So, 23. Nov. · Beendet      heading, as on Spieltag
  ─────────────────────────────────────────

  ┌────────────────────────────────────────────┐
  │ 🍺                                         │
  │ Der Spieltag,                              │  ← one card, lit like the
  │ nacherzählt                                │    story it opens
  │ Zehn Seiten über dein Wochenende und das   │
  │ der Liga: Held und Depp, was auf der Bank  │
  │ liegen blieb, wer am meisten verschenkt …  │
  ├────────────────────────────────────────────┤
  │            ▶  Bericht starten              │
  └────────────────────────────────────────────┘
```

…and once it is tapped, the story takes the whole screen:

```
  ┌────────────────────────────────────────────┐
  │ ▬▬▬ ▬▬▬ ▬▬▬ ─── ─── ─── ─── ─── ───    ✗  │  ← one segment per page
  │                                            │
  │ Deine Elf                                  │  ← kicker
  │ Held und                                   │
  │ Depp                                       │  ← title, 900 weight
  │                                            │
  │      (face)              (face)            │
  │       Musiala            Schlotterbeck     │
  │        182                  −24            │
  │       Held                 Depp            │
  │ ──────────────────────────────────────     │
  │ 206 Pkt auseinander                        │
  │ 67'  Goal (Midfielder)              +50    │
  │ 23'  Mistake before Goal            −12    │
  └────────────────────────────────────────────┘
      ↑ tap left third = back, right two thirds = forward
```

## Only closed matchdays

The button is **disabled for a live or an upcoming matchday** and says when it
opens: *Ab dem Abpfiff am Sonntag, 23. November*.

Closed means every fixture of the matchday reports `st: 2`, i.e. the existing
`matchdayState(...) === 'finished'`. It is **not** Kickbase's Monday scoring
entry: the scores freeze at the final whistle and `?dayNumber=N` serves the
settled figures from that moment, so waiting for the feed's *Spieltag N ist
beendet* row would hold the report back a day and a half for nothing.

`lfmd` on the `/ranking` payload is **not** the last finished matchday and must
not be used for this — see [leagues.md](../api/leagues.md).

A matchday from before the league existed answers with no `sp`/`mdp` and
`tv: 0` for everyone. That is not a crash: every builder drops out, and the
story is the opening page plus the honours.

## The pages

The catalogue is **longer than the story on purpose** — around thirty builders
for about ten slots. The first and last page are fixed; everything else
competes on a `priority` each builder sets for itself, raising it when its
numbers are striking or when **the viewer** is at one end of its ranking. What
survives is then replayed in **catalogue order**, so the story always runs from
the reader outwards and does not reshuffle itself from one matchday to the
next.

| Page | Scope | What it shows | Drops out when |
| ---- | ----- | ------------- | -------------- |
| **Anpfiff** | Me | Points, matchday place, gap to the league average and to the winner, the table before → after | never — a manager who sat it out gets the *nicht angetreten* variant |
| **Held und Depp** | Me | Best and worst starter, with their biggest actions | fewer than two starters, or they all scored the same |
| **Ein-Mann-Show** | League | Largest share of a manager's points from one player | fewer than two managers scored |
| **Bankdrama** | League | Points left on the bench, and the worst single benching — measured against the weakest starter at a position the benched man could legally have taken | nobody benched a scorer |
| **Was wäre wenn** | Me | The best eleven the viewer's squad could have fielded, over all ten formations, and where it would have placed | positions unresolved, or the real eleven already was the best one |
| **Lückenbüßer** | League | Points handed back for empty slots, −100 each | every lineup was full |
| **Protzkader und Sparfüchse** | League | Squad value at kick-off, with points per million beside it | fewer than two managers played |
| **Kursrakete und Absturz** | League | Squad value `N-1` → `N` | no previous matchday |
| **Schnäppchen und Fehlkäufe** | League | Players new this week, by points, with fee and points per million | nobody signed anybody |
| **Verkauft und explodiert** | League | Players let go since `N-1` and what they then scored | nothing that left scored |
| **Die, die entkamen** | League | Best Bundesliga players nobody in the league owned | the pointcast file is not published yet |
| **Joker gegen Luxus** | League | The cheapest starter who outscored the dearest one | no market values, or nobody cheap beat him |
| **Sünderkartei** | League | Fouls, cards, handballs, penalties conceded | no such action, or no breakdown came back |
| **Chancentod und Ballverlierer** | League | Big chances missed, woodwork, offsides, mistakes, lost balls — and what they cost | as above |
| **Zauberfüße** | League | Goals, assists, deadly passes, big chances created, long range | as above |
| **Elfmeterkrimi** | League | Penalties scored, missed, saved, won | no penalty event |
| **Die Wand** | League | Goalkeepers: saves, penalties saved, goals conceded | no keeper was fielded |
| **Vereinsbrille** | League | The manager with the most starters from one club, and how that club's fixture went | nobody with three from one club |
| **Spiel des Spieltags** | League | The real fixture that paid the league the most | no squad named a fixture |
| **Glückspilz und Pechvogel** | League | The narrowest gap in the matchday table | fewer than three managers played, **or the league plays duels** |
| **Form-Kurve** | Me | This matchday against the viewer's own season | before matchday 3, or fewer than three played |
| **Siegerehrung** | League | At most one honour per manager — Spieltagssieger, Bankdrücker, Kartenkönig, Holzfäller, Sparfuchs, Lückenbüßer, Torjäger, Rückhalt. The **Rote Laterne** goes to the manager who finished last, and only to them. A manager who tops no ranking is **left off the page** — see below | never |

Two rules run through all of them:

- **Only fielded players count towards a manager.** A benched player's yellow
  card did not happen to his manager. The bench's *points* are still counted,
  on Bankdrama, because that is the page about them.
- **The viewer is worth points of priority.** A ranking the reader tops or
  props up is a better page than the same ranking with them in the middle.

### Nobody gets a prize for turning up

The closing page hands out **at most one honour each, and only to managers who
earned one**. The honours are tried in order of what they are worth and a
manager already holding one is skipped, so the matchday winner cannot sweep
four of them; the *Rote Laterne* is given out second, before any other honour
could take the last-placed manager off the list.

A manager who topped nothing is then simply not on the page. There was a
consolation line for them — their placement under the invented title
*Mittelfeld* — and it made the real honours worth less. An empty-handed
manager leaves the pub empty-handed.

### Duel leagues

Six more pages join the catalogue, *Glückspilz und Pechvogel* leaves it, and
the opening page leads with the reader's own duel instead of their place.

| Page | What it shows | Drops out when |
| ---- | ------------- | -------------- |
| **Klatsche des Spieltags** | The biggest margin of the round, winner and loser face to face | no duels |
| **Krimi** | The closest duel, and the lowest-scoring starter of the winner's eleven whose points still covered the margin — the man whose absence would actually have flipped it | the closest margin is over 25 points |
| **Losglück und Lospech** | Winners most of the field outscored, and losers who beat most of the field | neither happened |
| **Serien** | Running winning and losing streaks after this matchday | fewer than three matchdays played |
| **Was sich bewegt hat** | The duel table's movement, `hhpl` of `N-1` → `N` | no previous matchday |

> **Untested against a real duel league.** The league available for probing
> plays no duels, and the API token in the agent container had expired when
> this was built, so none of the six could be run against live data. The
> pairing logic is the app's existing, verified one
> ([`useDuels`](../../src/api/hooks/useDuels.ts)) and the pages on top of it are
> reasoned from the documented fields. A duel's **result** is always computed
> by comparing the two `mdp` values rather than read off `hhmp`, because `hhmp`
> has one value nobody has ever observed — a draw is *presumably* `1`.

## The fetch plan

Nothing is fetched before the button is tapped. The page itself costs one
request — the season schedule every page of the app already holds — so the
picker can be stepped through a whole season for free.

For matchday `N` in a league of `M` managers, all `GET`, all read-only:

| # | Request | Count | Gives |
| - | ------- | ----- | ----- |
| 1 | `/v4/competitions/1/matchdays` | cached | the closed check, the fixtures, the first kick-off |
| 2 | `/v4/leagues/{l}/ranking?dayNumber=N` and `…=N-1` | 2 | points, placements, team value at kick-off, duel pairings |
| 3 | `/v4/leagues/{l}/users/{u}/teamcenter?dayNumber=N` and `…=N-1` | 2·M | squads, lineups, points per player, each player's fixture |
| 4 | `/v4/leagues/{l}/playercenter/{p}?dayNumber=N` | ≈ 11·M | every scoring action of every **fielded** player, plus the departed ones |
| 5 | `/v4/leagues/{l}/players/{p}/marketvalue/365` | ≈ 11·M | each starter's value at kick-off |
| 6 | `/v4/leagues/{l}/activitiesFeed?filter=15&max=1000` | 1 | transfer fees |
| 7 | pointcast `/v1/rankings/matchday/N.json` | 1 | every Bundesliga scorer, with positions |
| 8 | `/v4/live/eventtypes` | cached | the event catalogue |
| 9 | `/v4/competitions/1/table`, `/v4/leagues/{l}/squad`, `/v4/leagues/{l}/managers/{me}/performance` | 3 | club names and crests, the viewer's positions, the viewer's season |
| 10 | `/v4/leagues/{l}/ranking?dayNumber=…` per earlier matchday | `N` | duel streaks — **duel leagues only** |

A ten-manager league is roughly 250 requests. They run through a
[concurrency limit of six](../../src/lib/limiter.ts) — probed as safe: 43
breakdowns at six in parallel finished in half a second with no throttling.
A larger league is **untested**.

Every entry is an ordinary React Query entry under the app's existing keys with
`staleTime: Infinity` (a closed matchday is history), so a manager whose squad
has already been looked at this session, or a player whose chart has, costs
nothing — and re-opening the report after closing it is instant.

### Two departures from the plan this was built to

- **Breakdowns only for the eleven**, not for the bench. The report counts only
  fielded players towards a manager, and the bench's *points* are already on
  the `teamcenter` payload. That halves the heaviest stage.
- **The fixture a player played comes off `teamcenter`'s `mi`**, not out of the
  breakdowns, so *Spiel des Spieltags* costs nothing of its own.

Both are why the estimate above is 250 requests rather than the 320 the plan
budgeted.

## Classifying the actions

Kickbase's event catalogue lists 621 entries and the same action appears under
many ids — one per game mode, plus suffixes (`"3 Play"`, `"PlusOne"`,
`"1-ON-1"`) and per-position spellings (`"Goal (Striker)"`). So the report
builds an `eti → category` map **from the titles**, once, in
[`events.ts`](../../src/lib/dritteHalbzeit/events.ts). The titles are English
whatever `Accept-Language` says.

Matching is "first rule whose needle is in the title", and the order is the
whole algorithm: `Own goal`, `Goal conceded` and `Mistake before Goal` all
contain *goal* and none of them is one.

This is the opposite of what the single-action dialog on the player page does,
and both are right: that one tells three specific full-time awards apart, where
three ids are easier to pin than three titles a translation pass could move.
Here the question is *which of 25 kinds of thing is this*, and no list of ids
survives that.

> **Where the plan and the API disagreed.** The hand-over this feature was
> built from recorded `ti` as English "regardless of app language". It is not:
> this repo's own
> [earlier probe](../api/matches.md#get-v4liveeventtypes) found the same id
> answering *Ballverlust* to a `de-DE` request and *Possession lost* to an
> `en-US` one, and the app's client sends `de-DE` — so in the app the
> catalogue arrives **German**. The plan's probe simply sent no
> `Accept-Language`.
>
> Every rule therefore carries needles in both languages, which also means the
> ordering problem exists twice: *Eigentor*, *Gegentor*, *Torschussvorlage*
> and *Fehler vor dem Gegentor* all contain **Tor** and none of them is a goal.
> The German spellings are the expected ones and have **not** been checked
> against a live `de-DE` catalogue — the token in the agent container had
> expired. They fail safe: an unrecognised title is uncategorised, which
> empties a tally group and drops its page rather than filing a goal under
> fouls.

## The look

The report is the **one surface in the app that does not follow the theme**. It
is a lit screen held at arm's length, a page at a time; a report that went white
on the light theme would be a different product on the same data.

Four colour fields, declared in [`index.css`](../../src/index.css) and switched
by `data-dh-tone` on the page element. Which one a page wears is **information,
not decoration**:

| Field | Means |
| ----- | ----- |
| `grass` | the reader's own matchday, under floodlights |
| `night` | a ranking of the whole league |
| `lager` | anything measured in euros, and the closing honours |
| `rust` | what went wrong: cards, fouls, misses, benched points |

Each field carries its own ink, because `lager` is the one light field and a
constant ink would be illegible on it.

**Five page shapes between thirty builders** — `stat`, `duo`, `rank`, `tally`
and `finale`. A report whose every page is its own layout is one nobody can
read at speed; what should change from page to page is the number, not where to
look for it.

The counts on the tally pages are drawn as a **Strichliste** — four uprights and
a stroke through them, the way a German pub table keeps score of rounds. It
reads at a glance where a six-category bar chart does not, and above 25 it gives
up and prints the figure, because forty strokes is a texture rather than a
count. Lost balls get there most weekends.

**One piece of motion per page**: the big figure counts up, through the
existing [`useCountUp`](../../src/components/matchday/useCountUp.ts). Nothing
auto-advances — a report about your own weekend is read at your own speed, so
the segments show *where you are*, not a timer running out.

## Getting through it

| Gesture | What it does |
| ------- | ------------ |
| Tap the right two thirds | forward |
| Tap the left third | back |
| Swipe left / right | forward / back |
| → / ← | forward / back |
| Escape, or ✗ | leave |
| A segment | jump to that page |
| **Nochmal**, on the last page | start again |

The tap split is uneven on purpose: forward is what almost every tap means, so
it gets the thumb's natural landing zone.

## `&play=1`

`play=1` in the query string **is** the page's running state — there is no
component state recording it. That is what makes the
[feed's companion row](events.md#the-dritte-halbzeit-row) and the page's own
button the same gesture: both end at `?day=N&play=1`, and the page needs no
effect to reconcile an arriving URL with what it was already doing. Closing the
story takes the flag out again, so a refresh lands on the page rather than
replaying it. Stepping the picker drops it too — a different matchday is a
different report.

## States

| State | What shows |
| ----- | ---------- |
| Schedule loading | the picker's own placeholder |
| Matchday not closed | the card, with a disabled button and the date it opens |
| Fetching | a percentage, a bar, and *n von m Abfragen* — seconds, not milliseconds, so a spinner would be the wrong shape |
| Standings failed | the app's `ErrorState` with a retry |
| One breakdown failed | nothing: that page drops out, the report plays |
| Ready | the story opens by itself — the reader already tapped |

## Offen

- **When the report should unlock.** It unlocks at the final whistle, as the
  plan proposed. The alternative is waiting for Kickbase's Monday scoring entry
  in the feed, which is tidier but a day and a half later. Andreas' call.
- **The six duel pages need a look at a real duel league** before they can be
  trusted — see the note above.
- **The German event titles** in
  [`events.ts`](../../src/lib/dritteHalbzeit/events.ts) are spellings, not
  observations. One run against a live `de-DE` catalogue would confirm or
  correct them, and
  [`events.test.ts`](../../src/lib/dritteHalbzeit/events.test.ts) is where the
  answer goes.
- **Leagues above five managers, and matchdays older than 92 days**, are
  untested. The market-value series is fetched over 365 days (the app's
  existing window), so an old matchday should resolve, but it has not been
  seen.
