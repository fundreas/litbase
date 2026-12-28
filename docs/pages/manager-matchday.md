# Manager matchday

[← Back to index](../README.md) ·
Routes `/leagues/:leagueId/matchcenter/managers/:managerId?day=N` ·
`…/:managerId/live?day=N` ·
[`src/pages/ManagerMatchdayPage.tsx`](../../src/pages/ManagerMatchdayPage.tsx)

**One manager's matchday, and nothing else**: who, how many points, which
place on the day, and what is still to come; their eleven on the pitch with the
bench under it; and a live log of that eleven.

Opened by tapping a manager in the [Matchcenter](matchcenter.md#rangliste)'s
ranking, **in every league**. In a duel league the figures on the right of that
row still open the duel. The page answers the question a row of one matchday's
ranking raises: *how did they get those points, and what is still coming?*

## Layout

```
  ┌──────────────────────────────────────────────┐
  │ (A)  Peterpan007  du                  978  › │  ← the summary: the whole
  │      3. Platz · 12. Spieltag · Live   Pkt    │    card opens the full
  │      3 laufend · 4 offen                     │    manager page
  └──────────────────────────────────────────────┘
  ┌──────────────────────────────────────────────┐
  │ ⚔ (D) Danger du           12. Spieltag · Live │  ← duel leagues only, and
  │                                      291:250 │    only with an opponent
  └──────────────────────────────────────────────┘

        the pitch — the full manager page's Aufstellung, unchanged
        the bench under it

  ┌───────────────────┬───────────────────┐
  │  👕  Aufstellung   │  ∿  Live          │        ← fixed to the viewport
  └───────────────────┴───────────────────┘
```

At 360px the summary keeps the name and the state line to one line each and
truncates both. The points and the chevron take a fixed column on the right,
so a long name cannot push the figure off the card.

## Two views

| Tab | Route | What |
| --- | ----- | ---- |
| **Aufstellung** | bare | The eleven on the pitch and the bench under it |
| **Live** | `/live` | The [live log](#live) of the eleven |

The view is a **path segment** and the matchday is in `?day=`, on every tab
link, the arrangement of the [duel page](duel-detail.md) this one is modelled
on. Each view survives a refresh and a shared link, and switching views never
drops the matchday. A breakdown dialog open over either view is in the hash
(`#player:<id>`), so it survives a refresh too.

**Live is in the bar from the matchday's first kick-off on, and stays after
the matchday ends.** That is the duel page's rule, for the duel page's reasons:
a finished matchday's log is its story. Before the first kick-off it is not in
the bar. Its URL still works and says so.

A missing or nonsensical `?day=` falls back to the competition's current
matchday, the rule every matchday page here follows. The ranking endpoint
answers `200` for a nonsense day with every per-matchday field missing, so an
unchecked day would show a manager who scored nothing.

## The summary

[`ManagerMatchdaySummary`](../../src/components/manager/ManagerMatchdaySummary.tsx).
**Every figure on it is the matchday's**, never the season's:

| Line | From | When |
| ---- | ---- | ---- |
| Name, *du* on your own page | the matchday's standings row | always |
| `978 Pkt` | `mdp` | from kick-off; `–` before it, rather than a `0` that would look like a result |
| `3. Platz` | `mdpl`, the row's list position while it reads `0` | from kick-off |
| `12. Spieltag · Live` | the schedule | always: *Live*, *Beendet* or *Noch nicht angepfiffen* |
| `3 laufend · 4 offen` | the roster's counts, [`lineupProgressLabel`](../../src/lib/lineupProgress.ts) | while the matchday runs |

The points and the placement come off the **same cache entry** the
[Matchcenter's ranking](matchcenter.md#rangliste) row was drawn from, through
the **same placement rule** (`matchdayPlacementAt` in
[`managerMatchday.ts`](../../src/lib/managerMatchday.ts)). So the page cannot
name a different place than the row it was opened from.

**The whole card links to the full [manager page](manager-detail.md)**, with
`?day=`, so its Aufstellung opens on the same matchday. It is the largest
target the head of the page can offer a thumb, and nothing else on the card
competes for the tap, the way the halves of the duel's scoreline link their
managers.

**The duel strip** follows in a duel league: the strip the full manager page's
header carries, opening that matchday's duel. It is the same component, and
[`managerDuelOn`](../../src/lib/managerMatchday.ts) is the same function behind
both. It is absent outside duel leagues and for a manager the matchday left
without an opponent (an odd-sized league). The outcome is only claimed once the
matchday is over, because a duel level at `0` in the third minute is not a draw.

## Aufstellung

[`ManagerLineupTab`](../../src/components/manager/ManagerLineupTab.tsx), the
**full manager page's own pitch**, unchanged: the eleven in four bands, the
squad's remaining players on a full-width bench under it, the matchday total on
the corner plate, the pitch subtitle chip, full screen, and a tap on any
portrait or bench row opening the player's
[match breakdown](player-detail.md#the-match-breakdown) dialog. There is no
second pitch. See [Manager — Aufstellung](manager-detail.md#aufstellung) for
how it is drawn and where the eleven comes from.

**No matchday picker.** The page is one manager on one matchday, reached from
one matchday's ranking. Stepping through a manager's matchdays is what the
full page's Aufstellung tab is for, one tap away through the summary.

## Live

```
  ⌖ 1.240                                          ← projected final, while
  EREIGNISSE                                    ✳    a match is still to come
   ⚽  ┃(Kane) Kane                  +100
  72' ┃       Tor (Stürmer)         Σ 118
   │  ┃       978
  ── ↑ seit du weg warst: du +84 ──
  61' ┃(Sané) ← ausgewechselt · endet bei 12
  ── Abpfiff BVB–FCB: du +312 ──
```

[`ManagerLiveTab`](../../src/components/manager/ManagerLiveTab.tsx) over
[`LiveLog`](../../src/components/live/LiveLog.tsx): **the duel's live log with
one side instead of two**. Everything about the rows is the
[duel's Live tab](duel-detail.md#live): every action of the eleven newest
first, the minutes on a spine, each player's own match total after it, the
score after it, substitutions, a row per final whistle with what the eleven
took out of that match, the *seit du weg warst* divider, the five-point filter,
and a tap opening the breakdown.

**What a single side drops is everything that compares**:

- **No tug of war.** It is a share of a combined total, and one side's share is
  always all of it.
- **No sparkline.** It draws the *gap* between two sides. One side has no gap,
  and a running total would only restate the score column.
- **No lead changes.** These fall out of the arithmetic rather than being
  switched off: [`buildDuelLog`](../../src/lib/duelLive/log.ts) is written over
  an array of sides, and with one side, side 0 is always ahead, so no
  lead-change row is ever produced.
  [`log.test.ts`](../../src/lib/duelLive/log.test.ts) holds the one-side case.

What stays above the events is the **projected final** (`⌖`) while any match
is still to come. The `n laufend · n offen` the duel puts beside it is already
in the summary one row up.

It is a parameter on the existing log rather than a copy of it: `LiveLog`
takes one side or two, and only its header branches. The per-player arithmetic
and the rows were already written for any number of sides. The colour is the
accent on your own page and muted on anybody else's.

**The `BVB–FCB` labels** of the whistle rows come from
[`matchLabelOf`](../../src/components/live/matchLabel.ts), shared with the
duel's tab.

## What it costs

Arriving from the Matchcenter's ranking is nearly free. Every query here is
keyed the way the ranking, the duel page or the full manager page already keys
it:

| What | Key | Aufstellung | Live | Shared with |
| ---- | --- | :-: | :-: | ----------- |
| The matchday's standings | `qk.rankingDay(league, day)` | ✓ | ✓ | **the Matchcenter ranking you came from**. Polled while the matchday is live |
| The season standings (`isDuelMode`) | `qk.ranking` | ✓ | ✓ | the events page, the Rangliste, every manager page |
| The season's fixtures | matchdays | ✓ | ✓ | every matchday page |
| The [roster](../../src/api/hooks/useManagerRoster.ts) | `qk.managerSquad`, `qk.matchdaySquad`, then the per-player points | ✓ | ✓ | the full manager page's Aufstellung, the duel page, the Matchcenter's player counts |
| The eleven's actions | `qk.playerCenter(league, player, day)` | – | ✓ | the duel's Live tab |
| Market values on the plates | per player | only with the chip on *Marktwert* | – | the full manager page, the duel page, every player page |

**While the matchday runs** the roster costs one request a tick, because the
snapshot carries the running scores for the whole squad. The Live tab adds the
action feeds of the **fielded players who are on the pitch**, only while the
tab is open, through
[`useDuelLiveEvents`](../../src/api/hooks/useDuelLiveEvents.ts) handed this one
roster. Its poll stops when the tab is left.

Both views need the roster: the log is built over the fielded eleven, and its
scores are derived backwards from the manager's total.

## Two kinds of league

The page is the same in both, apart from the duel strip. In a league without
duels the summary is the whole head of the page. Nothing else on the page reads
the league's mode.

## Relationship to the manager page

|  | [Manager](manager-detail.md) | Manager matchday |
| --- | --- | --- |
| Subject | the manager across the season | one matchday of them |
| Route | `/managers/:managerId[/…]` | `/matchcenter/managers/:managerId[/live]` |
| Tabs | six | two |
| Matchday picker | on the Aufstellung, every matchday | none |
| Reached from | any name or face: standings, duel scoreline, owners, the feed | a row of the Matchcenter's ranking, and of the feed's matchday sheet |
| Lights in the drawer | *Rangliste* | *Matchcenter*, by prefix |

Both are kept. The full page's Aufstellung tab stays as it is: it is the way to
step through a manager's matchdays, upcoming ones included, and every other
place that names a manager still leads there.

## States

| State | Rendering |
| ----- | --------- |
| Loading (schedule, season or matchday standings) | `SkeletonList` |
| Loading (roster) | The summary, then a `SkeletonList` where the pitch goes |
| Error | `ErrorState` with retry |
| A manager the matchday's standings do not list | `EmptyState` *Manager nicht gefunden*, with a link to the Matchcenter's ranking at the same matchday |
| No squad for the matchday (before the manager joined) | `EmptyState` *Keine Aufstellung für diesen Spieltag* |
| Live before kick-off, reached by URL | The log's idle state, *Noch kein Anpfiff* |
| A matchday not yet started, reached by URL | The roster's current lineup, points `–`, no placement. The Matchcenter's ranking never links here: it offers kicked-off matchdays only |

## Unconfirmed

- The [Matchcenter's open question](matchcenter.md#unconfirmed) applies: in a
  league without duels the matchday points are confirmed per matchday, but not
  that they move during a running matchday.

## Possible extensions

- A ranked list of the eleven, like the duel's Rangliste. It was left out
  because the duel's version is built around two rosters, and the pitch and
  bench already carry every player's figure.
- A switch bar of the matchday's other managers, as the duel page has for the
  other duels.
