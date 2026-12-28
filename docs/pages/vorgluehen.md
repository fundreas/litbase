# Vorglühen

[← Back to index](../README.md) ·
Route `/leagues/:leagueId/vorgluehen` ·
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
| The fan-out | [`useVorgluehen.ts`](../../src/api/hooks/useVorgluehen.ts) | Fetches the coming matchday from eight endpoints, reports progress, assembles a `PreviewInput` |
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
[matchcenter.md](matchcenter.md#which-matchday-is-current)). A forecast for the matchday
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

Five rules settle which pages make the story, and they are
[the report's](dritte-halbzeit.md#the-pages), applied by the same function:
fixed first and last page, a floor of three slots for the `fun` group, then
spotlight, then priority, at most three from any one group. The tie-break is
seeded by the matchday, so one matchday always replays the same story.

Two things are the Vorglühen's own:

- **The running order is written out by hand**
  ([`catalogueFor`](../../src/lib/vorgluehen/preview.ts)), not one file's
  catalogue after another's. The old concatenation opened every story on
  *Lücken im Kader*, *Bank-Dilemma* and *Wackelkandidaten* — three rust pages
  in a row — and closed it on a block of `fun`. The reader's pages now
  alternate a problem with something to look forward to, the duel pages come
  straight after them, and the pub pages are mixed into the league's.
- **No two pages of one colour in a row** where a neighbour can help:
  [`spreadTones`](../../src/lib/vorgluehen/preview.ts) pulls a page at most two
  places forward when the next one would repeat the colour. The first and last
  pages never move.

### What spotlight means here

**Striking for this reader, this week** — not "the reader is on this page",
which nearly every *me* page set and which therefore stopped separating
anything.

| Page | Spotlit when |
| ---- | ------------ |
| *Lücken im Kader* | always — it is a job, and the reader can still do it |
| *Bank-Dilemma* | the gain is 40 points or more |
| *Wackelkandidaten* | a starter is injured, suspended or not in the squad — a 35 % start chance is worth a page, not the front of the story |
| *Das Wiegen* | always (duel leagues) |
| *In Reichweite*, *Dein Tipp*, *Angstgegner*, *Eigenbeschuss* | never — they compete on priority |
| League pages | the reader is at the top or bottom of the ranking that *is* the joke: *Lazarett*, *Geisterelf*, *Klumpenrisiko*, *Teuerste Bank*, *Formbarometer*, *Was heute reißen kann*; *Rekordjagd* only when the league record is the reader's to take. Pages where the reader is merely *in* the list (*Debütanten*, *Kaderumbau*, *Neu in der Elf*, *Kriegskasse*) get a few points of priority instead |

### Which measure a page uses

The **Misst** column below says what each page's figures are:

| Value | Means |
| ----- | ----- |
| **Tabelle** | the league's own table — **duel points in a duel league**, with Kickbase points as the tie-break; Kickbase points in a classic one. One comparison, [`compareTable`](../../src/lib/story/standings.ts), shared with the report and with [RankingPage](ranking.md) |
| **Prognose** | the model's expected points, which are Kickbase points in every league — that is what the model predicts |
| **Euro** | market value |
| **Verfügbarkeit** | who is fit, suspended or unlikely to start |
| **Transfers** | buys and sales since the previous matchday's last kick-off, off each manager's own transfer log |

In a duel league the two can disagree on purpose, and *In Reichweite* says so
in its footnote: the gap to the manager above is in **duel points**, and the
swing the model offers is in **Kickbase points**. Collapsing them into one
number would be a lie about one of them.

### Fixed

| Page | Scope | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Die Prognose** 🔮 (first) | Me | Prognose | The eleven's expected points with the model's band, the predicted place among the league's elevens, the reader's own season average beside it, the eleven's top-rated player, and the gap to the predicted winner. In a duel league the duel leads instead | never — without a forecast, or with nobody fielded, it becomes a plain *Dein Spieltag* with the kick-off, the slots filled and what the empty ones cost |
| **Das Orakel** 🧙 (last) | League | Prognose | The predicted matchday table with **one pre-match title per manager** — *Favorit*, *Schlafmütze*, *Außenseiter*, *Sorgenkind*, *Großeinkäufer*, *Wundertüte*, *Beamter* — chosen by appeal plus margin the way the [Siegerehrung](dritte-halbzeit.md) chooses. Those are won alone; whoever holds none is the *Verfolger* (second) or a *Graue Maus*, so nobody with an eleven stands bare. Managers with no eleven stay in the table, at the bottom, marked *keine Elf*. When the top two are inside each other's bands the caption calls it a *Münzwurf* instead of naming a winner | no forecast, or fewer than two managers have named a team |
| **Das Orakel** 🧙 (duel leagues) | League | Prognose | The same prediction read as pairings: predicted winner and margin per duel (no titles — the rows are pairings, not managers) | no pairing is named |

The Orakel used to sign off with *die Dritte Halbzeit rechnet am Sonntag nach,
wer recht hatte*. It cannot — see [below](#phase-2-is-not-buildable) — so the
line is gone.

### Me

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Lücken im Kader** 🕳️ | lineup | Prognose | Empty slots and what they cost (−100 each), with the best bench player for each. **Highest priority in the catalogue** — it is the one page with a job rather than a point of view | the lineup is full, **or the matchday is live** — see the open question in [Offen](#offen) |
| **Bank-Dilemma** 🪑 | lineup | Prognose | The best **legal** eleven over all ten formations against the saved one. The biggest single change is the page; the next ones follow as *Die nächsten Wechsel*. A bench player for a starter **of the same position** is a swap; one that only fits by changing the shape is called a change of formation, with the new shape named (*4-3-3 statt 4-4-2*). Players who would only fill an empty slot are *Lücken im Kader*'s and stay out of the figure | the saved eleven is already the best, or the gain is under 15 points |
| **Wackelkandidaten** 🤕 | lineup | Verfügbarkeit | Starters who are injured, suspended or under a 40 % start chance, each with the best replacement on the bench. A fit man reads *30 % Startchance*, not *fit* | every starter is fit and likely |
| **Dein Tipp gegen das Modell** 🎯 | forecast | Prognose | Where the reader's own stored guesses differ most from the model, biggest optimism against biggest pessimism | fewer than two own guesses for this matchday |
| **Angstgegner** 😰 / **Lieblingsgegner** 😈 | forecast | Prognose | The most striking record of an owned starter against the club he faces, over every season Kickbase holds; the eleven's other striking records follow as *Noch mehr Geschichte* | fewer than three meetings, or under 25 points' difference from his own average |
| **Eigenbeschuss-Gefahr** 🤦 | fixtures | Prognose | A **forward** — or a midfielder the model expects 100 or more from — against the reader's own keeper or defender of the **opposing** club in the same fixture. The clash with the most forecast on it leads, further clashes are listed, and the priority grows with the stake | it does not occur |
| **Dein Spielplan** 📺 | fixtures | Prognose | The eleven by kick-off slot, and which slot carries the most of the forecast | fewer than two slots |
| **In Reichweite** 🔭 | table | Tabelle | The gap to the manager above and the lead on the one below. **Classic league**: set against the model's difference between the two elevens. **Duel league**: a gap level on duel points is given in Kickbase points and marked *duellpunktgleich*, and instead of comparing the reader's eleven with a neighbour who is not their opponent, the page asks the model about **each manager's own duel** — the reader's, the one above's, the one below's | before matchday 2, or fewer than three managers |

### League

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Lazarett** 🚑 | squads | Verfügbarkeit | Managers ranked by doubtful players **in the saved eleven**, the whole squad's count as the second line, the telling player named on each row | nobody has two doubtful starters |
| **Frühstarter** 🐓 | fixtures | Prognose | Who has the most players in the first kick-off, each row naming them with their forecast, and the punchline naming whoever has nobody in it | the matchday has started |
| **Spiel der Liga** 🎪 | fixtures | Prognose | The real fixture with the most **fielded** players in it (the bench no longer counts), and the managers with the most riding on it, by name | no fixture has fielded players from three managers |
| **Vereinsbrille vorab** 🔭 | fixtures | Prognose | The manager most stacked on one club, and that club's opponent with its table position | nobody has three from one club in their eleven |
| **Tabellenrechner** 🧮 | table | Tabelle | The places that can change hands. In a classic league that is where the gap sits inside the model's own spread. In a **duel league** a gap of four is out of reach, **three draws level** (and the Kickbase points then decide), one or two can be passed with a win, and a gap of **zero** is given in Kickbase points as *duellpunktgleich* rather than *0 Duellpunkte zurück* | no two neighbours are within reach, or before matchday 2 |
| **Formbarometer** 🌡️ | form | Tabelle | The hottest and coldest manager over the last three matchdays. In a duel league the **figure is the duel points taken** — the thing it is ranked by — with the scores in the lines; without real past pairings it reads like a classic league | before matchday 4, or fewer than two managers have three |
| **Rekordjagd** 🥇 | form | Prognose | The league's matchday record, whether anybody's band reaches it this week, and — as *Nah an der eigenen Bestmarke* — every manager whose band reaches their **own** season best. Measured at the top of the band, because a record is a good afternoon | fewer than three matchdays played, or nobody can reach anything |
| **Debütanten** 🆕 | transfers | Transfers | Signings still held by their buyer, with fee, expected points and points per million, and the best buy by that measure as the punchline. **The figure adds up exactly the players listed**; past eight rows the caption says how many it covers | no window (matchday 1), or nobody signed anybody still in their squad |
| **Kriegskasse** 💸 | transfers | Transfers | Buys against sales per manager since the last whistle, the biggest deal on each row (a sale with what it made against the manager's own purchase), the league's balance as the figure, and the week's biggest buy as the punchline | no window, or nobody dealt |
| **Die Liga setzt auf …** ❤️ | squads | Prognose | The club the league's elevens expect most from, the **manager most exposed** to it, the clubs that play this weekend with **nobody from the league in them** — by name, on the card — and the next clubs as runners-up | fewer than three clubs represented |
| **Linien-Vorschau** 📐 | forecast | Prognose | Which line carries each eleven's forecast, named after it — *Bollwerk*, *Motor*, *Sturmtank* — with the line's best man; an eleven with **no forward** is called out by name | no forecast, or fewer than two elevens |
| **Mauerblümchen** 🌼 | forecast | Prognose | The highest-forecast players nobody in the league owns, and which of them are on the market right now | no forecast file |
| **Protz und Underdog** 💰 | squads | Euro | The **eleven's** market value against its forecast **without** the empty-slot penalty — it used to divide the eleven's forecast, penalty included, by the whole squad's value | fewer than three managers |

### Der Spaß

The `fun` group has a **guaranteed floor of three slots** — the same
arrangement the report's has, and for the same reason: none of these can
honestly claim a priority above the league table, so under a straight sort they
were never read. It used to hold three pages, two of which needed signings, so
in a quiet league the floor was empty. It holds seven now, and four of them
need nothing but the lineups.

| Page | Group | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Was heute reißen kann** 🔥 | fun | Tabelle | The running streaks this matchday can extend or end. A win is a duel win in a duel league — off the **real past pairings** — and winning the matchday in a classic one — **winning runs only**, because not winning the matchday is what all but one manager do every week — falling through to the podium where nobody has won three in a row. A run as long as the fetched window reads *mindestens* | nobody is on a run of three |
| **Die Geisterelf** 👻 | fun | Verfügbarkeit | The shame card: every manager who leaves slots empty, or has fielded a man who is injured, suspended or not in the squad — by name. A manager with no eleven at all leads it | every eleven is full and fit |
| **Kanonenfutter und Schützenfest** 💣 | fun | Tabelle (Bundesliga) | Who sent the most fielded players against the Bundesliga leader, and who the most against the bottom club, with the players named | the club table is not known, or either end has nobody facing it |
| **Klumpenrisiko** 🎳 | fun | Prognose | Per manager, the one player carrying the biggest share of the eleven's forecast | no forecast, or fewer than two elevens |
| **Die teuerste Bank** 🛋️ | fun | Prognose + Euro | Forecast and market value left on each bench, the best of it named. The forecast twin of the report's *Bankdrücker* | fewer than two benches, or nobody's is expected to score |
| **Der Kaderumbau** 🔨 | fun | Transfers | How much of each squad is new since the last whistle **and who left it**, by name | no window, or nobody bought or sold |
| **Neu in der Elf** 🎰 | fun | Prognose | Which of this week's signings are already in the eleven, and what the model expects from them | no signing is fielded |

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

**Streaks and form read real past pairings.** *Was heute reißen kann* and
*Formbarometer* used to replay every past score against **this** week's
pairing, which produced runs that never happened — a manager "beat" this
week's opponent on matchdays the two never met. In a duel league the fan-out
now fetches `/ranking?dayNumber=N` for the last **five** finished matchdays
(`duelHistory`), and both pages read the pairings those matchdays actually had.
Where they cannot be had, both fall back to the classic-league reading rather
than invent results.

> **Untested against a real duel league**, for the third time in this
> codebase. Neither league the probing token reaches plays duels — the same gap
> [the report](dritte-halbzeit.md#duel-leagues) records — and here it is worse,
> because probe 2 could not even establish that `hhoui` is set before kick-off.
> The duel builders were run against the real league with a **synthetic**
> pairing overlaid, which proves they do not crash on real data and nothing
> more. The 2026-12-15 duel changes — real past pairings, the Formbarometer
> figure, *In Reichweite*'s per-duel lines, the Tabellenrechner's three cases —
> are covered by unit tests only. The duel-points ranking has not been run at all:
> `hhsp` is read as the running total, by analogy with `sp`, and that reading
> is reasoned rather than observed. They start from `duelPairs`, which returns an empty list when nothing
> names an opponent, so a league where the field turns out to be absent loses
> these four pages and keeps the rest of the story.

### Once the matchday is live

The story stays open until the final whistle and stops pretending nothing has
happened: *Frühstarter* and *Lücken im Kader* drop out, and every forecast
page's footnote reads *Prognose, Stand vor dem Anpfiff*. No live scores — the
[live pages](squad.md#live-tab) do that. *Das Wiegen* and *Die Prognose* leave
the running matchday out of the form and the season average, so a live score
is never counted as form. *Die Geisterelf* stays: it is about the league, not
about a lineup the reader could still fix.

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

- **Availability is the model's, then Kickbase's.** The pointcast `status`
  where the model has a row for the player; Kickbase's own `st` where it has
  none ([codes](../api/codes.md#availability-st-and-the-entries-of-stl):
  1 injured, 2 and 4 doubtful, 8 suspended). Before, a player without a model
  row came out *ohne Einschätzung* even with Kickbase saying he was injured.
  `st: 128` stays undecoded and *ohne Einschätzung*.

The empty-slot penalty **is** counted into an eleven's forecast, unlike the
squad page's chip. The figure here is compared against other managers', and a
nine-man lineup that quietly left out its −200 would be ranked above elevens it
is going to lose to. Pages about **the players themselves** — *Protz und
Underdog*, *Klumpenrisiko*, *Linien-Vorschau* — leave it out, because nobody
standing on the pitch is worse for a gap.

**The band** — *Spanne des Modells* on *Die Prognose*, *Das Wiegen* and the
*Tabellenrechner* — combines the eleven as independent spreads:
`low = total − √Σ(xP − p20)²`, `high = total + √Σ(p80 − xP)²`, penalty
subtracted last. It used to add up every `p20` and every `p80`, which assumed
all eleven have their bad afternoon at once and gave a band about three times
as wide. The spread is always the model's, also round a player the reader put
their own guess on. Independence is an assumption — two players of one club
are not independent — which is why the page still says *Spanne*.

## The fetch plan

Nothing is fetched before the button is tapped. For matchday `N` in a league of
`M` managers, all `GET`, all read-only:

| # | Request | Count | Gives |
| - | ------- | ----- | ----- |
| 1 | `/v4/leagues/{l}/ranking?dayNumber=N` | 1 | standings, squad values, duel pairings — **and every manager's eleven** |
| 2 | `/v4/leagues/{l}/managers/{u}/squad` | `M` | squads, positions, market values, `st`, and `lo` for who is fielded |
| 3 | `/v4/leagues/{l}/managers/{u}/performance` | `M` | form, streaks, the personal best, the season average |
| 4 | `/v4/leagues/{l}/managers/{u}/transfer` | `M` × 2 pages | **buys and sales since the previous matchday's last kick-off** — not fetched on matchday 1 |
| 5 | pointcast `/v1/matchday/N.json` | 1 | every forecast, every status, every kick-off |
| 6 | `/v4/competitions/1/matchdays`, `…/table` | cached | the fixtures, the clubs, the Bundesliga table |
| 7 | `/v4/leagues/{l}/market` | 1, usually cached | what is on sale, for *Mauerblümchen* |
| 8 | `/v4/leagues/{l}/players/{p}/performance` — **the viewer's eleven only** | ≈ 11 | the record against this weekend's opponent |
| 9 | `/v4/leagues/{l}/ranking?dayNumber=N−5…N−1` — **duel leagues only** | ≤ 5 | real past pairings, for streaks and form |

A ten-manager league is about **56 requests** (61 in a duel league) — still a
fraction of the report's 260, because nothing here needs a per-player
breakdown.

**Row 4 replaced the activity feed.** The signings used to come from
`activitiesFeed?filter=15&max=300`: one request, but it names managers by
display name only and the builders never applied a date cut-off to it, so a
player bought five matchdays ago appeared under *Seit dem letzten Spieltag*
and *Debütanten* summed weeks of spending. The per-manager log is what the
report's *Transferbilanz* already reads (`fetchTransferLog`, same cache entry);
each entry is kept when it is after the **previous matchday's last kick-off**
(`SeasonMatchday.end`), and a sale is closed against the manager's own last
purchase of the player. The feed request is gone — nothing else here read it.
A failed log drops that manager's deals and never the story.

Everything new in the pub half — *Geisterelf*, *Kanonenfutter*,
*Klumpenrisiko*, *Teuerste Bank*, *Linien-Vorschau*, *Rekordjagd*, the Orakel's
titles — reads payloads that were already fetched. *Kriegskasse* reads row 4.
They run through the same [concurrency limit of six](../../src/lib/limiter.ts).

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
- **The 2026-12-15 overhaul was run live afterwards**, on the five-manager
  classic league with matchday 14 upcoming, through `assemble` and
  `buildPreview`. The transfer window held: nobody had dealt since matchday
  13's last kick-off, so *Debütanten*, *Kaderumbau* and *Kriegskasse* dropped
  out, and with the window opened to October they showed the one buy and four
  sales the logs carry. Three of five managers fielded fewer than eleven, which
  is what *Geisterelf* and the Orakel's titles were read against. That run
  found six slips — a *Bestmarke 0 Pkt* row, managers left without an Orakel
  title, *12 Spieltage ohne Sieg* reported as a streak, and three pieces of
  grammar — all fixed in the same change.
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
the decision is his. The Orakel used to sign off promising the check anyway;
since 2026-12-15 it does not, and *Orakel gegen Wirklichkeit* stays open below.

## Offen

- **Can a lineup still change once the matchday is live?** For players whose
  club has not kicked off yet, the Kickbase app may allow it. If it does,
  *Lücken im Kader* should stay once live (for slots whose candidates have not
  played) instead of dropping out. Not guessed at — the page still drops out,
  and the question is with Andreas.
- **Orakel gegen Wirklichkeit** — marking last week's forecast in the report —
  needs a frozen pointcast copy per matchday, which is a change in the
  pointcast repo; see [Phase 2 is not buildable](#phase-2-is-not-buildable).
- **The 2026-12-15 overhaul has not run against live data.** First things to
  look at: the transfer window against a real week of deals (row 4 of the
  fetch plan), *Geisterelf* and the Orakel's titles in league 13145405 (three
  of five managers field fewer than eleven), and whether the running order
  still opens on a mix of colours.
- **Duel leagues, unverified**: whether `/ranking?dayNumber=N` for a *past*
  matchday carries `hhoui` and `mdp` the way the report assumes; the
  Formbarometer's duel figure; *In Reichweite*'s per-duel lines; the
  Tabellenrechner's level, three and one-or-two cases. All drop to the classic
  reading or out when a pairing is missing.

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
