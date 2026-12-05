# Vorglühen

[← Back to index](../README.md) ·
Route `/leagues/:leagueId/vorgluehen[?play=1]` ·
[`src/pages/VorgluehenPage.tsx`](../../src/pages/VorgluehenPage.tsx)

The matchday about to be played, told as a swipeable story of about sixteen
pages — the reader's own weekend first, then the league's, then the pub. The
pre-matchday twin of the
[Dritte Halbzeit](dritte-halbzeit.md), and the name is the pun that one already
makes: the Dritte Halbzeit is the drinking after the match, Vorglühen is the
drinking before it. (Andreas floated *Aufwärmen*; *Vorglühen* was proposed back
and not objected to. The name lives in one constant,
[`VORGLUEHEN`](../../src/lib/story/identity.ts).)

## The shape of it

The same three layers as its twin, and two of the three are literally the same
code:

| Layer | Where | What it does |
| ----- | ----- | ------------ |
| The fan-out | [`useVorgluehen.ts`](../../src/api/hooks/useVorgluehen.ts) | Fetches the coming matchday from seven endpoints, reports progress, assembles a `PreviewInput` |
| The builders | [`lib/vorgluehen/`](../../src/lib/vorgluehen/) | **Pure.** One function per page; each returns `null` when its data is too thin. `buildPreview` picks the running order |
| The player | [`components/dritte/`](../../src/components/dritte/) | **Reused unchanged** — full-screen pages, segments, tap, swipe, keyboard, and the share button |

What the two stories share now lives in [`lib/story/`](../../src/lib/story/):
the six page shapes and four colour fields
([`types.ts`](../../src/lib/story/types.ts)), the five ordering rules and the
*Alle Karten* overview ([`order.ts`](../../src/lib/story/order.ts)), what a
league's table means
([`standings.ts`](../../src/lib/story/standings.ts)), and the two stories'
names ([`identity.ts`](../../src/lib/story/identity.ts)). The report imports them
under the names it always used, so
[`report.test.ts`](../../src/lib/dritteHalbzeit/report.test.ts) did not change
by a character.

What is **not** shared is the input and the groups. A report is about points
that were scored and this is about points that have not been; nothing in a
`ReportPlayer` means anything here except his name. The groups differ for the
same reason — a forecast has no *anatomy* and no *timing*, and it has a
*forecast* group the report has no use for.

## Layout

```
  Vorglühen
  12. Spieltag · Fr, 4. Dez., 20:30
  ─────────────────────────────────────────

  ┌────────────────────────────────────────────┐
  │ 🔥                                         │
  │ Der Spieltag,                              │  ← one card, lit in `night`
  │ vorweggenommen                             │    where the report is `grass`
  │ Sechzehn Seiten über dein Wochenende,      │
  │ bevor es losgeht: was deine Elf bringt,    │
  │ wer wackelt, welche Serien reißen können … │
  ├────────────────────────────────────────────┤
  │           ▶  Vorglühen starten             │
  └────────────────────────────────────────────┘
```

## Where it is reached from

**The card sits on the Dritte Halbzeit page.** That page used to show a
disabled *Bericht starten* for a live or an upcoming matchday — a button whose
whole purpose was to say no. The same slot now carries the Vorglühen's card,
lit in its own colour, and the report's line survives underneath it (*Der
Bericht kommt ab dem Abpfiff am Sonntag, 7. Dezember*), so a reader who came
for the report is still told when it arrives.

**There is no second drawer entry.** The *Dritte Halbzeit* entry leads to the
page that carries both cards, and a second entry would make two features out of
one gesture.

The plan that this was built to worried that the reader would have to turn the
picker to find the card. They do not: the Dritte Halbzeit page defaults to the
competition's **current** matchday, which is the upcoming one from the moment
the previous has been played, so between a final whistle and the next kick-off
the Vorglühen card *is* the landing state.

## There is no matchday picker

Unlike its twin, which can retell any closed weekend, this is only ever about
**one** matchday: the current one, as the competition defines it (see
[duels.md](duels.md#which-matchday-is-current)). A forecast for the matchday
after next would have no lineups behind it — Kickbase holds one lineup per
manager and it is this weekend's.

A **closed** matchday on this route — reachable by URL, or by leaving the page
open over a weekend — redirects to that matchday's Dritte Halbzeit, which is
the page that can answer for it.

## What the probes changed

The plan was written without touching the API and listed six assumptions. All
six were checked against the live API on **2026-12-04**, with matchday 12
upcoming and 11 the last one played. Three of them were wrong, and two of those
made the feature simpler rather than harder.

| # | The plan assumed | What was found |
| - | ---------------- | -------------- |
| 1 | `teamcenter` before kick-off serves only the squad, so a rival's eleven has to be **guessed** | Half right, and the conclusion wrong. `teamcenter?dayNumber=12` does answer `lp: []` with the whole squad in `nlp` — but [`/ranking?dayNumber=12`](../api/leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now) carries **every manager's eleven**, before a ball is kicked, in one request. **There is nothing to guess**, no *wahrscheinliche Elf* and no footnote saying so |
| 2 | `/ranking?dayNumber=N` probably carries duel pairings for an unplayed matchday | **Untestable.** Neither league this token reaches plays duels. The rest of the payload is plainly scoped to the day asked for, so a pairing is expected; it has not been seen. Every duel page drops out on a missing pairing rather than assuming one |
| 3 | The pointcast file might survive the matchday | **It does not.** `matchday/9`, `10` and `11` are all 404 with only `12` served. This is what [kills phase 2](#phase-2-is-not-buildable) |
| 4 | A rival's squad might carry `st` and `prob` | It carries **`st` and not `prob`**, across all four other managers. The [pointcast file](../pointcast.md#the-matchday-file-carries-far-more-than-the-app-reads) answers it instead — `status` and `pStart` for all 474 players in one unauthenticated request, already capped by the status. That is what every page here uses, for the reader and for a rival alike |
| 5 | Per-opponent history might need more than one request per player | **One request.** `/players/{id}/performance` carries every season, with `t1`/`t2`/`pt` on each fixture, so a record against one club is a fold over 100 kB. Affordable for the reader's eleven, not for a league's squads — which is exactly how *Angstgegner* is fetched |
| 6 | A yellow-card count might be on a payload already being fetched | **It is not.** `y` is on `/players/{id}` and nowhere cheaper, so the suspension warning would be eleven requests for one line. **The page was dropped**, which is the rule the plan itself set |

The findings are written up where they belong rather than here:
[leagues.md](../api/leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now),
[squad-and-lineup.md](../api/squad-and-lineup.md#an-unplayed-matchday-has-no-lineup-only-a-squad),
[players.md](../api/players.md#points-by-opponent-across-seasons-from-one-request)
and [pointcast.md](../pointcast.md#the-matchday-file-carries-far-more-than-the-app-reads).

## The pages

Five rules settle the running order, and they are
[the report's](dritte-halbzeit.md#the-pages), applied by the same function:
fixed first and last page, a floor of three slots for the `fun` group, then
spotlight, then priority, at most three from any one group, replayed in
catalogue order. The tie-break is seeded by the matchday, so one matchday
always replays the same story.

### Which measure a page uses

The **Misst** column below says what each page's figures are:

| Value | Means |
| ----- | ----- |
| **Tabelle** | the league's own table — **duel points in a duel league**, with Kickbase points as the tie-break; Kickbase points in a classic one. One comparison, [`compareTable`](../../src/lib/story/standings.ts), shared with the report and with [RankingPage](ranking.md) |
| **Prognose** | the model's expected points, which are Kickbase points in every league — that is what the model predicts |
| **Euro** | market value |
| **Verfügbarkeit** | who is fit, suspended or unlikely to start |
| **Transfers** | signings since the previous matchday |

In a duel league the two can disagree on purpose, and *In Reichweite* says so
in its footnote: the gap to the manager above is in **duel points**, and the
swing the model offers is in **Kickbase points**. Collapsing them into one
number would be a lie about one of them.

### Fixed

| Page | Scope | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Die Prognose** 🔮 (first) | Me | Prognose | The eleven's expected points with the `p20`–`p80` band, the predicted place among the league's elevens, the gap to the predicted winner. In a duel league the duel leads instead | never — without a forecast, or with nobody fielded, it becomes a plain *Dein Spieltag* with the kick-off, the slots filled and what the empty ones cost |
| **Das Orakel** 🧙 (last) | League | Prognose | The predicted matchday table, the reader's row marked, signed off with the line that the Dritte Halbzeit will mark it | no forecast, or fewer than two managers have named a team |
| **Das Orakel** 🧙 (duel leagues) | League | Prognose | The same prediction read as pairings: predicted winner and margin per duel | no pairing is named |

### Me

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Lücken im Kader** 🕳️ | lineup | Prognose | Empty slots and what they cost (−100 each), with the best bench player for each. **Highest priority in the catalogue** — it is the one page with a job rather than a point of view | the lineup is full, **or the matchday is live** (the lineup is locked and the page would be nagging about something nobody can fix) |
| **Bank-Dilemma** 🪑 | lineup | Prognose | The best **legal** eleven over all ten formations against the saved one, and the single swap that opens the gap | the saved eleven is already the best, or the gain is under 15 points |
| **Wackelkandidaten** 🤕 | lineup | Verfügbarkeit | Starters who are injured, suspended or under a 40 % start chance, each with the best replacement on the bench | every starter is fit and likely |
| **Dein Tipp gegen das Modell** 🎯 | forecast | Prognose | Where the reader's own stored guesses differ most from the model, biggest optimism against biggest pessimism | fewer than two own guesses for this matchday |
| **Angstgegner** 😰 / **Lieblingsgegner** 😈 | forecast | Prognose | An owned starter's record against the club he faces, over every season Kickbase holds | fewer than three meetings, or under 25 points' difference from his own average |
| **Eigenbeschuss-Gefahr** 🤦 | fixtures | Prognose | The reader's attacker facing the reader's own keeper or defender in one fixture | it does not occur |
| **Dein Spielplan** 📺 | fixtures | Prognose | The eleven by kick-off slot, and which slot carries the most of the forecast | fewer than two slots |
| **In Reichweite** 🔭 | table | Tabelle | Points to pass the manager above and to stay ahead of the one below, set against the forecast difference between the elevens. In a duel league the gaps are duel points and the swing is Kickbase points, and the footnote says so. Names the personal best when the forecast is within 10 % of it | before matchday 2, or fewer than three managers |

### League

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Lazarett** 🚑 | squads | Verfügbarkeit | Managers ranked by doubtful players, and anyone who cannot field eleven fit ones | nobody has two |
| **Frühstarter** 🐓 | fixtures | Prognose | Who has the most players in the first kick-off, and when it is | the matchday has started |
| **Spiel der Liga** 🎪 | fixtures | Euro | The real fixture with the most league-owned **market value** in it, and who owns what on each side | no fixture has players from three managers |
| **Vereinsbrille vorab** 🔭 | fixtures | Prognose | The manager most stacked on one club, and that club's opponent with its table position | nobody has three from one club in their eleven |
| **Tabellenrechner** 🧮 | table | Tabelle | The places that can change hands. In a classic league that is where the gap sits inside the model's own spread; in a **duel league it is exact** — a weekend hands out at most three duel points, so a gap of four is out of reach whatever the model thinks and a gap of three is in play whatever it thinks, and the page needs no forecast at all there | no two neighbours are within reach, or before matchday 2 |
| **Formbarometer** 🌡️ | form | Tabelle | The hottest and coldest manager over the last three matchdays. In a duel league they are ranked by the **duel points taken** over that window, with the scores kept beside them — a manager who scored 400 three times against three managers who scored 450 is on three defeats, not on a hot streak | before matchday 4, or fewer than two managers have three |
| **Debütanten** 🆕 | transfers | Transfers | Players signed since the last matchday, with fee, expected points and points per million | nobody signed anybody still in a squad |
| **Die Liga setzt auf …** ❤️ | squads | Prognose | The club the league's elevens expect most from — and how many clubs play this weekend with nobody from the league in them | fewer than three clubs represented |
| **Mauerblümchen** 🌼 | forecast | Prognose | The highest-forecast players nobody in the league owns, and which of them are on the market right now | no forecast file |
| **Protz und Underdog** 💰 | squads | Euro | Squad value against expected points — who gets the most out of the least | fewer than three managers |

### Der Spaß

Three pages in a group of their own, with a **guaranteed floor of three
slots** — the same arrangement the report's `fun` group has, and for the same
reason: none of them can honestly claim a priority above the league table, so
under a straight sort they were never read.

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Was heute reißen kann** 🔥 | fun | Tabelle | The running streaks this matchday can extend or end, and who has to do it. **Both kinds of league**: a win is a duel win in a duel league and winning the matchday in a classic one, falling through to the podium where nobody has won two in a row. It names the same streaks the report's [Serien](dritte-halbzeit.md#the-pages) does | nobody is on a run of three |
| **Der Kaderumbau** 🔨 | fun | Transfers | How much of each squad is new since the last whistle, and what it cost. The pre-match counterpart of the report's *Der große Umbau*, which cannot be asked before a matchday has been played | nobody signed anybody |
| **Neu in der Elf** 🎰 | fun | Prognose | Which of this week's signings are already in the likely eleven, and what the model expects from them. The bet the report's *Direkteinsteiger* settles afterwards | no signing is fielded |

*Was heute reißen kann* was a duel-league page until this change, which was
simply a gap: a classic league has streaks, the report had been reporting them
since it was written, and the forecast said nothing about them.

### Alle Karten

After the Orakel comes an overview of every page a builder filled and the
selection left out, each row tappable. It is the same page the report gets,
from the same function —
[`alleKarten`](../../src/lib/story/order.ts) over `selectStory`'s `dropped` —
and the player appends it rather than a builder producing it, because nothing
can know what was dropped until the selection has run.

### Duel leagues

**A duel league ranks by duel points**, with Kickbase points as the tie-break,
and that comparison now lives in one place,
[`compareTable`](../../src/lib/story/standings.ts), shared with the report and
with [RankingPage](ranking.md). Every page marked **Tabelle** goes through it:
*In Reichweite*, *Tabellenrechner*, *Formbarometer*, *Was heute reißen kann*,
and the three pages below, which used to fall back to `seasonPlacement`
wherever `hhpl` was missing and so called the manager with more Kickbase points
the favourite in a league that does not rank on them.

Three more pages join the catalogue.

| Page | Misst | What it shows | Drops out when |
| ---- | ----- | ------------- | -------------- |
| **Das Wiegen** ⚖️ | Prognose + Tabelle | The reader and their opponent face to face like a weigh-in: the two forecasts, squad values, form over five matchdays, and both duel-table places **with the duel points that bought them** | no pairing for the reader |
| **Topduell** 🥊 | Prognose | The pairing the model cannot call — smallest predicted margin, tie-broken by duel-table position | fewer than two pairings |
| **Favoritensturz?** 🪤 | Prognose vs. Tabelle | The pairing where the **duel-table** favourite is the forecast underdog | no such pairing |

> **Untested against a real duel league**, for the third time in this
> codebase. Neither league the probing token reaches plays duels — the same gap
> [the report](dritte-halbzeit.md#duel-leagues) records — and here it is worse,
> because probe 2 could not even establish that `hhoui` is set before kick-off.
> The duel builders were run against the real league with a **synthetic**
> pairing overlaid, which proves they do not crash on real data and nothing
> more. The duel-points ranking added in this change has not been run at all:
> `hhsp` is read as the running total, by analogy with `sp`, and that reading
> is reasoned rather than observed. They start from `duelPairs`, which returns an empty list when nothing
> names an opponent, so a league where the field turns out to be absent loses
> these four pages and keeps the rest of the story.

### Once the matchday is live

The story stays open until the final whistle and stops pretending nothing has
happened: *Frühstarter* and *Lücken im Kader* drop out, and every forecast
page's footnote reads *Prognose, Stand vor dem Anpfiff*. No live scores — the
[live pages](squad.md#live-tab) do that.

### When there is not enough

Under four pages the card says so instead of opening a three-page story:
*Noch nicht genug zu erzählen*. The case that produces it is a competition the
pointcast run does not cover — anything but Bundesliga — where nine of the
builders drop out at once.

## Two rules that run through everything

- **A guess is the reader's alone.** `expectedPointsView`'s rule — the stored
  guess wins over the model — applies to the **reader's own players and no
  others**, and it is enforced at the boundary: the fan-out attaches `ownGuess`
  to the viewer's squad and to nobody else's. A page comparing the reader with
  a rival therefore cannot weigh a private guess against the model and present
  the result as the model's opinion.
- **`xP` is never discounted twice.** The pointcast file caps `xP`, `pStart`
  and `pPlay` by the player's status before publishing them — matchday 12's 27
  suspended players all read `xP: 0.0` against a `pStartRaw` of up to `0.468`.
  Multiplying `xP` by `pPlay` would discount a discounted number again.

The empty-slot penalty **is** counted into an eleven's forecast, unlike the
squad page's chip. The figure here is compared against other managers', and a
nine-man lineup that quietly left out its −200 would be ranked above elevens it
is going to lose to.

## The fetch plan

Nothing is fetched before the button is tapped. For matchday `N` in a league of
`M` managers, all `GET`, all read-only:

| # | Request | Count | Gives |
| - | ------- | ----- | ----- |
| 1 | `/v4/leagues/{l}/ranking?dayNumber=N` | 1 | standings, squad values, duel pairings — **and every manager's eleven** |
| 2 | `/v4/leagues/{l}/managers/{u}/squad` | `M` | squads, positions, market values, and `lo` for who is fielded |
| 3 | `/v4/leagues/{l}/managers/{u}/performance` | `M` | form, streaks, the personal best |
| 4 | pointcast `/v1/matchday/N.json` | 1 | every forecast, every status, every kick-off |
| 5 | `/v4/competitions/1/matchdays`, `…/table` | cached | the fixtures and the clubs |
| 6 | `/v4/leagues/{l}/activitiesFeed?filter=15&max=300` | 1 | the signings |
| 7 | `/v4/leagues/{l}/market` | 1, usually cached | what is on sale, for *Mauerblümchen* |
| 8 | `/v4/leagues/{l}/players/{p}/performance` — **the viewer's eleven only** | ≈ 11 | the record against this weekend's opponent |

A ten-manager league is about **37 requests** — an order of magnitude below the
report's 260, because nothing here needs a per-player breakdown. **The `fun`
pages and the duel-points ranking added none**: the streaks come out of
`season` on each manager (row 3), the rebuilding out of the one activity-feed
call (row 6), and `hhsp` was already on the standings payload (row 1) and
simply was not being read. They run
through the same [concurrency limit of six](../../src/lib/limiter.ts).

Row 8 is the only expensive one by payload rather than by count: ~100 kB each.
It is the reader's eleven and never the league's, which is what keeps
*Angstgegner* affordable.

**`staleTime` is short here**, unlike the report's `Infinity`. A closed
matchday is history; an upcoming one is not, and squads and lineups change
until kick-off. The story is rebuilt when it is **reopened**, not on a timer
while it is being read — a story that re-ordered itself under the reader's
thumb would be worse than a stale one.

## Sharing

Every card exports as a PNG through the existing
[*Teilen* path](dritte-halbzeit.md#teilen), unchanged. The only two things that
differ are the footer, which reads *Vorglühen*, and the file name, which starts
`vorgluehen-` — both from `StoryIdentity`, threaded through the player.

## What was tested live, and what was not

Probed and built against the live API on **2026-12-04**, matchday 12 upcoming:

- **Two classic leagues**, five managers and two managers. The five-manager one
  produced a full ten-page story; the two-manager one produced six pages, with
  the Orakel correctly dropping out because only one manager had named a team.
- **Both matchday states**, by building the story with `isLive` both ways
  against the same real data: *Lücken im Kader* and *Frühstarter* leave when it
  is live, and the rest of the pages change their footnote.
- **Not a duel league** — see the warning above.
- **Not in a browser.** The builders, the selection and the mapping were run
  against the real API through a throwaway harness; the page itself, the card
  on the Dritte Halbzeit page, and the shared PNG have been reasoned about and
  not looked at.

## Phase 2 is not buildable

The plan's second phase was a new **Dritte Halbzeit** page, *Orakel gegen
Wirklichkeit*: the predicted matchday table beside the real one, the manager
who beat their forecast by the most, the one who fell furthest short, and how
many places the Orakel got right.

It depended on probe 3, and probe 3 failed. The pointcast file for a matchday
is **gone** the night after that matchday is predicted — verified: with
matchday 12 being served, `matchday/9`, `10` and `11` are all 404. So the
forecast cannot be recomputed after the fact, and the only honest way to mark
it would be for the client to store its own copy — which would make the page
work on one device, for one reader, only if they happened to open the Vorglühen
that week. That is not a feature, it is a lottery.

**The fix is on the pointcast side**: publish a frozen `kickoff` copy per
matchday that survives the run moving on, e.g. `/v1/matchday/{md}/final.json`.
That is [Andreas' own repo](https://github.com/fundreas/litbase-pointcast), so
the decision is his. Until then the Orakel signs off by promising the check and
the Dritte Halbzeit cannot keep the promise — which is noted here rather than
left as a surprise.

## Offen

- **The three duel pages and the duel-points ranking need a real duel league**,
  and so does probe 2. All of it is the same missing thing: a token that
  reaches one. The specific unverified reading is `hhsp` as the **running**
  duel total; if it turns out to be something else, the table on *In
  Reichweite*, *Tabellenrechner*, *Formbarometer* and *Favoritensturz* is
  wrong in a duel league and unaffected in a classic one.
- **Nothing has been seen in a browser.** The first things worth looking at are
  the card on an upcoming matchday, the same card once the Friday game has
  kicked off, a shared PNG with the `night` field on it, and *Alle Karten* at
  the end of a story that dropped twenty pages.
- **Formbarometer is half the page the plan asked for.** It names the hottest
  and coldest *manager* and not the hottest and coldest *player*: a squad row
  carries a season total and an average, never the last three matchdays, and
  the only per-player history is one request each. Half a page on the right
  data beat a whole one on an average that cannot tell a hot streak from a good
  September.
- **Club form is a table position, not a form guide.** *Vereinsbrille vorab*
  names the opponent's place and goal difference because the competition table
  carries nothing else; a real five-match form string would be one request per
  club.
- **`components/dritte/` is now the wrong name.** The player in it draws both
  stories and knows about neither, so the folder should be `components/story/`
  beside `lib/story/`. It is a rename of eight files and every import of them,
  and it is deliberately **not** in this change: a rename mixed into a feature
  is a diff nobody can read. Worth doing on its own.
- **`st: 128`.** One of the sixteen players in the probed squad carries
  Kickbase's undecoded `st: 128`, no `prob`, and no pointcast row at all. He
  counts as *ohne Einschätzung* and contributes nothing to a forecast, which is
  the right default and not an explanation.
