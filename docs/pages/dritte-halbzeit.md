# Dritte Halbzeit

[← Back to index](../README.md) ·
Route `/leagues/:leagueId/dritte-halbzeit?day=N` ·
[`src/pages/DritteHalbzeitPage.tsx`](../../src/pages/DritteHalbzeitPage.tsx)

One closed matchday of the league, retold as a swipeable story of about sixteen
pages — the reader's own weekend first, then the league's, then the pub. A "Spotify Wrapped"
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
  │ Sechzehn Seiten über dein Wochenende und   │
  │ das der Liga: Held und Depp, Serien,       │
  │ Unsinns-Tabellen, was liegen blieb …       │
  ├────────────────────────────────────────────┤
  │            ▶  Bericht starten              │
  └────────────────────────────────────────────┘
```

**Above the picker**, during the winter break and in the Bundesliga only, sits
a one-line banner in the light `lager` field: the
[Saison-Wrapped](saison-wrapped.md), the league's first fourteen matchdays,
with its own button and its own running state. It is outside the picker and
the pager because it does not depend on the selected matchday.

Once the report's button is tapped, the story takes the whole screen:

```
  ┌────────────────────────────────────────────┐
  │ ▬▬ ▬▬ ▬▬ ── ── ── ── ── ── ── ──   ⇪   ✗  │  ← the bar sits ABOVE the
  ├────────────────────────────────────────────┤    card, not over it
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

## Only closed matchdays — and the other card for the rest

Closed, and only closed, gets a report. A **live or an upcoming** matchday
instead gets the [Vorglühen](vorgluehen.md)'s card in the same slot: the same
weekend from the other side, lit in `night` where this one is `grass`, with
*Vorglühen starten* on it. The report's own line survives underneath — *Der
Bericht kommt ab dem Abpfiff am Sonntag, 7. Dezember* — so a reader who came
for the report is still told when it arrives.

That slot used to hold a **disabled** *Bericht starten*, which was a button
whose whole purpose was to say no. Nothing about the closed case changed.

This page defaults to the competition's **current** matchday, which is the
upcoming one from the moment the previous has been played — so between a final
whistle and the next kick-off the Vorglühen card is the landing state, and
nobody has to turn the picker to find it. There is deliberately **no second
drawer entry**: *Dritte Halbzeit* leads to the page that carries both cards.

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

The catalogue is **far longer than the story on purpose** — around fifty
builders for about sixteen slots. Five rules settle the running order:

1. **The first and last page are fixed** — the reader's own matchday, and the
   honours. Neither competes and neither counts against a group.
2. **The `fun` group gets three slots before the competition starts.** Streaks,
   the nonsense tables and the window's activity carry lower priorities than
   the league table by their nature, so under a straight sort they lost every
   week. A floor is not a quota: if only one `fun` page built at all, one is
   what the story gets.
3. **Spotlit pages come first.** A builder sets `spotlight` when *the reader*
   is at one end of its ranking. A league-wide table they sit in the middle of
   is the page they tap past.
4. **Then priority**, which each builder raises for itself when its numbers are
   striking.
5. **At most three pages from any one group.** Without this a league with busy
   breakdowns produces five event tallies in a row — the same question with a
   different number on it, five times.

What survives is then replayed in **catalogue order**, so the story always runs
from the reader outwards to the league.

**A page can follow another** (`follows`, since 2026-12-17): it does not
compete at all, and is played straight behind its lead whenever the lead makes
the story — outside the sixteen and the group cap, so the story is one page
longer that week. A dropped lead takes it along into *Alle Karten*, right
behind it. Only *Sieg verschenkt* uses it, behind *Hätte, hätte,
Fahrradkette*, because Andreas wants the two read together.

**A page can be pinned** (`pinned`, since 2026-12-21): it does not compete
either, and is played at its place in the catalogue whenever it builds —
again outside the sixteen and the group cap. Only *Die Effizienzmaschine* uses
it, because Andreas wants that card in the story every week.

**Two matchdays do not look the same** for three reasons: the drop rules (a
weekend with no red card has no card page), the priorities (computed from that
weekend's numbers), and a tie-break seeded by the matchday. The last one
matters more than it sounds — a mid-table reader in a quiet league can leave a
dozen pages on identical priorities, and a stable sort would then serve the
same sixteen every week. The seed is deterministic, so one matchday always
replays the same story.

### Which measure a page uses

The **Misst** column says what each page's figures are, and there are only five
answers:

| Value | Means |
| ----- | ----- |
| **Tabelle** | the league's own table — **duel points in a duel league**, with Kickbase points as the tie-break; Kickbase points in a classic one. One comparison, [`compareTable`](../../src/lib/story/standings.ts), shared with [RankingPage](ranking.md) so a story and the table can never disagree |
| **KB-Punkte** | Kickbase points, in **both** kinds of league. These are questions about scoring, not about the competition |
| **Ereignisse** | counts of things that happened — goals, fouls, lost balls. The same question in either kind of league |
| **Euro** | market value, or euros per point |
| **Transfers** | deals done in the window between the two matchdays |

| Page | Scope | Misst | What it shows | Drops out when |
| ---- | ----- | ----- | ------------- | -------------- |
| **Anpfiff** | Me | Tabelle | Points, matchday place, gap to the league average and to the winner, the table before → after | never — a manager who sat it out gets the *nicht angetreten* variant |
| **Held und Depp** | Me | KB-Punkte | Best and worst starter, with their biggest actions | fewer than two starters, or they all scored the same |
| **König und Kellerkind** 👑 | League | KB-Punkte | The best and the worst fielded player of the whole league, with their two biggest actions each | fewer than four fielded players, or they all scored the same |
| **Der Hunderter-Klub** 💯 | League | KB-Punkte | Every fielded player on 100 points or more, and whose he was | fewer than two |
| **Nullnummern** 🥚 | League | KB-Punkte | Starters who **played** and still scored nought or fewer, per manager. Those the club never used are *Tribünengäste* | fewer than two in the league |
| **Ein-Mann-Show** | League | KB-Punkte | Largest share of a manager's points from one player | fewer than two managers scored |
| **Bankdrama** | League | KB-Punkte | Points left on the bench, and the worst single benching — measured against the weakest starter at a position the benched man could legally have taken | nobody benched a scorer |
| **Was wäre wenn** | Me | KB-Punkte | The best eleven the viewer's squad could have fielded, over all ten formations, and where it would have placed | positions unresolved, or the real eleven already was the best one |
| **Hätte, hätte, Fahrradkette** 🚲 | League | KB-Punkte | **The league's perfect elevens**: per manager the best eleven their squad could have fielded over all ten formations, ranked best first, with the real score and the gap beside it. The figure is the biggest gap, the note the closest to perfect. **Each row opens that manager's eleven** — see [The page behind a row](#the-page-behind-a-row) | fewer than three managers can be computed — see below |
| **Sieg verschenkt** 🎁 | League | KB-Punkte | **Every manager the perfect eleven would have turned into a winner** — of their duel in a duel league, of the matchday in a classic one — narrowest miss first, with the real score and the margin. Each row opens the same eleven as on *Hätte, hätte, Fahrradkette*, and the card is always **played straight after it** — see the ordering rules | nobody's perfect eleven would have won anything |
| **Plansoll** 📐 | League | KB-Punkte | **Every manager's eleven against pointcast's frozen forecast**: Soll (sum of `xP` over the eleven), Ist (`mdp`) and the signed difference, furthest above the forecast first. Under each name the player who pulled hardest that way. The figure is the *Überflieger* (or, if nobody beat the forecast, the *Bruchlandung*); the note names the *Bruchlandung* and the *Punktlandung* — see [Plansoll](#plansoll) | no frozen forecast for the matchday, a competition pointcast does not cover, or fewer than three managers covered |
| **Lückenbüßer** | League | KB-Punkte | Points handed back for empty slots, −100 each | every lineup was full |
| **Protzkader und Sparfüchse** | League | Euro | Squad value at kick-off, with points per million beside it | fewer than two managers played |
| **Kursrakete und Absturz** | League | Euro | Squad value `N-1` → `N` — the whole squad, so buying and selling moves it too | no previous matchday |
| **Kursrakete der Startelf** 📈 | League | Euro | The same for the **eleven alone**: each fielded player's value at the previous matchday's kick-off against this one's. Pure price movement, no transfers in it | fewer than two managers have a fielded player with both values |
| **Schnäppchen und Fehlkäufe** | League | KB-Punkte | Players new this week, by points, with fee and points per million | nobody signed anybody |
| **Verkauft und explodiert** | League | KB-Punkte | Players let go since `N-1` and what they then scored | nothing that left scored |
| **Die, die entkamen** | League | KB-Punkte | Best Bundesliga players nobody in the league owned | the pointcast file is not published yet |
| **Joker gegen Luxus** | League | KB-Punkte | The cheapest starter who outscored the dearest one | no market values, or nobody cheap beat him |
| **Sünderkartei** | League | Ereignisse | Fouls, cards, handballs, penalties conceded | no such action, or no breakdown came back |
| **Chancentod und Ballverlierer** | League | Ereignisse | Big chances missed, woodwork, offsides, mistakes, lost balls — and what they cost | as above |
| **Zauberfüße** | League | Ereignisse | Goals, assists, deadly passes, big chances created, long range | as above |
| **Elfmeterkrimi** | League | Ereignisse | Penalties scored, missed, saved, won | no penalty event |
| **Die Wand** | League | Ereignisse | Goalkeepers: saves, penalties saved, goals conceded | no keeper was fielded |
| **Vereinsbrille** | League | KB-Punkte | The manager with the most starters from one club, and how that club's fixture went | nobody with three from one club |
| **Spiel des Spieltags** | League | KB-Punkte | The real fixture that paid the league the most | no squad named a fixture |
| **Glückspilz und Pechvogel** | League | KB-Punkte | The narrowest gap in the matchday table | fewer than three managers played, **or the league plays duels** |
| **Form-Kurve** | Me | KB-Punkte + Duellbilanz | This matchday against the viewer's own season | before matchday 3, or fewer than three played |
| **Halbzeitmeister** ⏱️ | League | KB-Punkte | The table as it stood at half-time of every fixture, against the final one — who led at the break and who gained or lost most after it | fewer than two managers played, no breakdowns, **or the second half changed no places** |
| **Nachspielzeit-Helden** ⏰ | League | KB-Punkte | Points from actions after the 85th minute, per manager, plus the player who scored most of them | nothing arrived late |
| **Früh geduscht** 🚿 | League | Ereignisse | The starter who left the pitch earliest — substituted or sent off | nobody started and left, or the earliest exit was after the hour |
| **Punkte-Anatomie** 🧬 | Me | KB-Punkte | The viewer's score split into Angriff, Spielaufbau, Abwehr, Tor, Boni and Minuspunkte — six buckets that add up to it exactly | any starter has no breakdown, or the six do not reconcile with the score |
| **Fleißbienchen** 🐝 | League | KB-Punkte | The highest-scoring player with no goal and no assist | nobody qualifies |
| **Minuspunkte-König** 📉 | League | KB-Punkte | The manager whose starters lost the most points, and what the cards alone cost | nobody lost a point |
| **Abwehrbollwerk** 🧱 · **Sturmflaute** 🌬️ · **Mittelfeldmotor** ⚙️ | League | KB-Punkte | **Three tables, one per line**, ranked per player of that line so a five-man defence does not win by turning up. The attack is drawn *worst first*. Each row names the line's best man | fewer than two managers, or more than 30 % of positions unknown |
| **Prunkstück und Baustelle** 🏗️ | League | KB-Punkte | Each manager's best line and worst line by name, and the gap between them — plus the line most of the league has as its problem | as above |
| **Joker stechen** 🎭 | League | Ereignisse | Goals by players who came off their **club's** bench | no substitute scored |
| **Tribünengäste** 🪧 | League | Ereignisse | Starters whose club never put them on, per manager | everybody played |
| **Teuerster Flop** 💔 | League | Euro je Punkt | Euros per point — the dearest starter who returned the least, big, with **places two to five as a short list under him** | fewer than three starters over 2 Mio. €, or the dearest one delivered |
| **Eigenbeschuss** 🤦 | League | Ereignisse | A manager's attacker scored in a fixture where he had also fielded the opposing keeper or a defender | it did not happen, or positions are unknown |
| **Lieblingsverein der Liga** ❤️ | League | KB-Punkte | The Bundesliga club whose players paid the league's managers the most | fewer than three clubs represented |
| **Rekordjagd** 🥇 | Me / League | KB-Punkte | A new personal best for the viewer, or the league's highest matchday score of the season | neither record was set |
| **Abstand zur Spitze** 🔭 | Me | Tabelle | How the gap to the leader and to the table neighbours moved, and the player who made the difference. In a duel league a gap between two managers **level on duel points is given in Kickbase points** — see [Duel leagues](#duel-leagues) | no previous matchday, or fewer than three managers |
| **Transferbilanz** 💰 | League | Euro | **Realised transfer profit and loss since the previous matchday**: every sale of the window against what that manager once paid, per manager, with the deal that explains each row | nobody sold a player with a known purchase price |
| **Transferfieber** 🤝 | League | Transfers | Who dealt most and spent most since the previous matchday, and the best quick flip of that window | nobody made two deals |
| **Kurssprung nach Abpfiff** 📊 | League | Euro | The fielded player whose market value rose most in the days after the matchday | fewer than two daily values after the last kick-off, or fewer than three players have any |
| **Sparfüchse** 🦊 | League | KB-Punkte je Euro | **The whole league, ranked** by points per million of the market value he actually *fielded* — the bench is not in the divisor any more | fewer than two managers have a fielded value |
| **Die teuerste Elf** 💎 | League | Euro | The whole league, ranked by what each one put on the pitch, with points per million beside it | as above |
| **Die Effizienzmaschine** ⚡️ | League | KB-Punkte je Minute | The whole league, ranked by the eleven's points divided by the minutes those players spent on the pitch, to two places — the matchday's cut of the [Saison-Wrapped](saison-wrapped.md#the-cards)'s card. Minutes are Kickbase's own where the pointcast ranking file lists the player (it carries the top hundred), else the estimate off his breakdown that *Die Minutentabelle* uses; a player with neither counts on neither side | fewer than two managers have known minutes |
| **Das Nachspiel** 🧾 | League | KB-Punkte | The whole league, ranked by the net points Kickbase added to or took from the eleven **after the final whistle** (`att: 3` on the breakdown, see [the player page](player-detail.md#corrections-after-the-whistle-are-one-row)) — most gained first, most lost last. No extra requests: the breakdowns are already loaded. Kickbase corrects for about three days, so the card moves until then | no breakdowns, or nobody's eleven was corrected |
| **Torjäger-Tabelle** ⚽️ | League | Ereignisse | The whole league, ranked by goals from the starting eleven, with assists beside them | no breakdowns, or nobody scored |
| **Die Kartenlese** 🟥 | League | Ereignisse | The whole league, ranked by bookings — a red weighted as three, a second yellow as two | no breakdowns, or nobody was booked |
| **Serien** 🔥 | League | Tabelle | **The streak page.** The longest running winning and losing runs; a winning run that ended this weekend and **who ended it**; a losing run that ended and after how long; and a run that is now the season's longest. A win is a duel win in a duel league; in a classic one it is winning the matchday, and because that is rare the podium and the bottom third are tracked too | fewer than three matchdays, or nothing is running and nothing snapped |
| *the Unsinns-Tabellen* 🫳🪓🚩… | League | Ereignisse | **Sixteen silly full-league rankings**, one per entry in `NONSENSE_STATS`: lost balls, fouls, offsides, woodwork, missed big chances, saves, tackles won, fouls suffered, corners won, mistakes, handballs, shot assists, substitutions on and off, minutes played, and starters the club never used. Only fielded players count | the league produced too few of that thing, or no breakdowns |
| **Der große Umbau** 🔧 | League | Transfers | Places of the eleven that changed between `N-1` and `N`, per manager, with each one's best newcomer | no previous lineups, or nobody changed anything |
| **Der Einkaufswagen** 🛒 | League | Transfers | Who bought the most since the last matchday, and what it cost | nobody bought anybody |
| **Der Abverkauf** 🏷️ | League | Transfers | Who sold the most, and what it brought in | nobody sold anybody |
| **Direkteinsteiger** 🎰 | League | KB-Punkte | Signings that went straight into the eleven, ranked by what they scored there | nobody fielded a new signing |
| **Siegerehrung** | League | gemischt | One honour per manager, drawn from **every statistic the report holds, from the top and from the bottom of each**. The **Rote Laterne** goes to the manager who finished last and is read out last. A manager alone at neither end of anything is **left off the page** — see below | never |
| **Alle Karten** 🗂️ | League | — | **After** the closing page: every page a builder filled and the selection left out, each row tappable | nothing was dropped |

Two rules run through all of them:

- **Only fielded players count towards a manager.** A benched player's yellow
  card did not happen to his manager. The bench's *points* are still counted,
  on Bankdrama, because that is the page about them.
- **The viewer is worth points of priority.** A ranking the reader tops or
  props up is a better page than the same ranking with them in the middle.

### The page behind a row

*Was wäre wenn* asks the reader alone what their best eleven was worth;
**Hätte, hätte, Fahrradkette** —
[`perfekteElf.ts`](../../src/lib/dritteHalbzeit/perfekteElf.ts) — asks
every manager, with the same brute force
([`perfectEleven`](../../src/lib/dritteHalbzeit/helpers.ts)). *Bankdrama*
counts the bench's points whether or not a legal formation could have used
them; this page only counts what one could.

- **Sorted by the perfect eleven's points**, best first. Andreas asked for
  "sorted" without naming the key, and the figure and the note carry the other
  ranking — the biggest gap and the smallest.
- **The real score is `mdp`**, empty-slot penalties included; the perfect
  eleven has no empty slots. A manager whose gap is partly −100 per hole reads
  *1 Platz leer, …* under the name, and the line under that names the best
  benched scorer the perfect eleven would have played.
- **Ties go to what was actually done**: a benched man level with a starter
  stays benched, and a formation level with the one played does not replace
  it. So the perfect eleven differs from the real one only where it scores
  more.
- **Duel leagues** stay on Kickbase points. The rows no longer say which
  duel was lost by less than the gap: since 2026-12-17 that is its own card,
  **Sieg verschenkt**, at Andreas's request. It lists every manager whose
  perfect eleven would have won outright what they lost, drew or shared — the
  duel in a duel league, the matchday (against the best other score) in a
  classic one. The rival's score stays as it was; they had their own bench.
- **Left out**: a manager whose squad has under 70 % of positions known (the
  line pages' threshold), or **any player with points and no position** — a
  scorer the brute force cannot place might belong in the eleven. A past
  matchday's `teamcenter` has no `pos`, and the pointcast ranking file lists
  only the top 100 per position, so since 2026-12-17 the pointcast's
  `v1/players/index.json` (today's position of ~475 players) fills in the
  rest. Before that, every man who did not score was unplaced, and on
  matchday 13 of Andreas's league two of three squads fell under the 70 %
  rule — *Sieg verschenkt* showed nobody where it should have shown two.
  Fewer than three managers left drops the page.

**A tap on a row opens that manager's eleven** — any manager's, not only the
reader's. The rank row carries an optional `detail` page
([`RankRow`](../../src/lib/story/types.ts)), which makes it a real button whose
click stops before the player's page-turn layer, and the player mounts the
page **directly after the ranking**: one tap on the left third, or one swipe,
is the way back, and the segments grow by one while it is open. Tapping a
second row replaces it. Nothing else uses `detail`, so the Vorglühen is
unchanged.

The page behind it is the seventh shape, `lineup`: the eleven on the app's
[`Pitch`](../../src/components/squad/Pitch.tsx) in four rows, attack at the
top, with the formation in the corner; men who sat on the **Bank** that day
picked out with the accent ring and a tag; the formation set against the one
played (*4-3-3 statt 4-4-2*); and *Hätten Platz machen müssen* — the
starters it drops — under it. It is shareable like any card. The ranking's
own PNG shows plain rows: no chevrons, no buttons.

It is not the squad page's sized pitch, which measures its box with a
`ResizeObserver` — the exported copy is rendered off-screen for one frame and
has nothing to measure.

### Plansoll

[`plansoll.ts`](../../src/lib/dritteHalbzeit/plansoll.ts) holds every
manager's eleven to the forecast pointcast
[froze at the matchday's first kick-off](../pointcast.md#frozen-forecasts-and-the-archive).

- **The model's figures only**, never the reader's own guesses — the guesses
  live on one device, and this page has to read the same for every manager in
  the league and in a shared image. `useDritteHalbzeit` reads the matchday's
  `/v1/matchday/N.json` and hands it in as `ReportInput.forecast` (player id
  → `xP`) **only when the file says `frozen`**: a file still being rewritten
  might already know the result it is meant to be measured against.
- **Soll** is the sum of `xP` over the eleven the manager fielded, the bench
  left out; **Ist** is `mdp`, empty-slot penalties included, since an empty
  slot is a planning failure too. A fielded player the model skipped counts as
  nought expected.
- **Coverage** is the perfect elevens' rule: a manager is left out when under
  70 % of his eleven have a forecast (`POSITIONS_KNOWN_SHARE`). Fewer than
  three managers left drops the page.
- **The rows** run from the largest positive difference to the largest
  negative, each with Soll, Ist and the signed difference. The line under the
  name is the player with the largest own `points − xP` in the row's direction
  — the biggest overshoot for a manager above his Soll, the biggest miss for
  one below it — among the players the forecast covers.
- **Three titles**, each held by at most one manager. *Punktlandung* is
  settled first — the smallest absolute difference — so a manager five under
  his Soll is a Punktlandung rather than a crash. *Überflieger* is then the
  largest positive difference among the rest, *Bruchlandung* the largest
  negative. The titles prefix the holders' second lines; the Überflieger
  carries the figure, the other two the note. If nobody beat the forecast, the
  Bruchlandung takes the figure.
- **Backfilled**: matchdays 1–13 of 2026/27 have a forecast recreated after
  the fact. The kicker then reads *Die Elf gegen die nachträglich berechnete
  Prognose* instead of *… die Prognose vom Anpfiff*.

### Something for everyone

The closing page hands out **one honour each, and only to managers who earned
one** — [`siegerehrung.ts`](../../src/lib/dritteHalbzeit/siegerehrung.ts).

`honoursOf` walks every statistic the report holds and names whoever is
**alone at the top — or alone at the bottom — of each**.

**A manager gets exactly one of them, and it is chosen rather than found.**
Somebody who leads five things is not shown five titles — that is a table, and
the tables are on the other pages. `appealOf` scores every honour a manager
holds as the sum of two things, and the highest is read out:

| Part | What it is |
| ---- | ---------- |
| The title's **appeal** | An editorial figure per title. *Spieltagssieger* and the *Rote Laterne* are pinned above everything. Below them: **rare** beats common (a streak, a rout, an empty slot), a **joke at somebody's expense** beats a plain fact (*Schießbude* over *Luxuself*), and the nonsense tables share one modest value |
| The **margin** | How clearly this manager won it — the lead over the runner-up as a share, worth up to 30 points |

So the choice differs per manager and per weekend: *Bankdrücker* by five
points loses to *Holzfäller* with five times anybody else's fouls, because the
second is the thing that actually happened to them. The margin can reorder
neighbours; it cannot lift a nonsense table over a streak.

The page is read out best first, so the three medals land on the three
strongest titles, and the *Rote Laterne* last.

Three rules did not change:

- **A tie is not a title.** Two managers level on lost balls have each lost
  exactly as many as somebody else.
- **No consolation prize.** Whoever is alone at neither end of anything is not
  on the page, and the footnote counts them. *Last* place needs at least three
  managers — last of two is second.
- **Only fielded players count.**

**What changed on 2026-12-15 is the first honour of a duel league.** It used
to be *Duellsieger*, for everybody who won their pairing — half the field,
every week, the same word. It is now the **last** entry on the list: what a
winner is called when nothing more particular can be said about their weekend.
The highest score of the round is *Spieltagssieger* in both kinds of league.

The honours, grouped as `honoursOf` collects them (the order only breaks
ties — `APPEAL` in the file decides):

1. **Spieltagssieger** and the **Rote Laterne** — the best and the worst score.
2. Duel leagues: **Abrissbirne** and **Watschenmann** (the two ends of the
   biggest margin), **Zittersieger** (the narrowest win), **Pechvogel** (the
   loser who outscored other winners), **Dusel-Sieger** (the lowest-scoring
   winner).
3. **Serientäter** and **Dauerleidender** — the running streaks.
4. The players: Glücksgriff, Rohrkrepierer-Halter, Ein-Mann-Show,
   Hunderter-Sammler, Nullnummern-Sammler. Then Bankdrücker and Lückenbüßer.
5. The breakdowns: Kartenkönig, Torjäger, Vorlagengeber, Halbzeitmeister,
   Spätzünder, Nachspielzeit-Held, Minuspunkte-König, Schießbude.
6. The lines: Abwehrbollwerk, Sturmflaute, Mittelfeldmotor, Sturmtank, Tag der
   offenen Tür.
7. Money: Sparfuchs, Geldverbrenner, Luxuself, Billigheimer, Kursrakete,
   Kurssturz.
8. The window: Börsenguru, Verzocker, Shoppingkönig, Ausmister, Umbauleiter.
9. The sixteen nonsense tables from the top — Ballverlust-Beauftragter,
   Holzfäller, Abseitskönig … Tribünenwirt — and six of them **from the
   bottom**: Klebefuß, Chorknabe, Zweikampf-Allergiker, Der Unberührbare,
   Egoistentruppe, Kurzarbeiter.
10. **Duellsieger**, for a duel winner still without a title.

### Alle Karten

Sixteen pages out of fifty-odd that were built. **The rest are one tap away**:
after the Siegerehrung comes an overview listing every page the selection left
out — emoji, title and kicker — and tapping a row opens it. Swiping back from
there lands on the overview again, which is where the next row the reader wants
is.

It is appended by the player rather than built by a builder, because nothing
can know which pages were dropped until the selection has run:
`selectStory` returns them as `dropped`, and
[`alleKarten`](../../src/lib/story/order.ts) turns that list into a page. The
Vorglühen gets the same page from the same function.

It is the one page with no share button: it is navigation, and there is nothing
on it to send to a group chat.

### Duel leagues

**A duel league ranks by duel points.** `hhsp` decides the table and Kickbase
points are only the tie-break between two managers level on it — which is how
`useRanking` sorts the standings and what
[RankingPage](ranking.md) falls back to wherever it has to re-sort. Several
pages of this report used to rank or compare by Kickbase points regardless, so
a story could call a manager second on one screen while the Tabelle in the same
app called them fifth.

That comparison now lives in one place,
[`compareTable`](../../src/lib/story/standings.ts), and every page marked
**Tabelle** in the table above goes through it: *Anpfiff*, *Abstand zur
Spitze*, *Serien* and *Was sich bewegt hat*. *Form-Kurve* and *Rekordjagd* keep
their Kickbase figures — they are about scoring — and gain a line saying what
the score was actually worth: the duel it won or lost, and the season's duel
record.

**Winning the matchday means winning your duel** — but half the field does
it, so on the closing page *Duellsieger* is only the fallback; see
[Something for everyone](#something-for-everyone).

**Level on duel points is the usual case, not the exception.** Duel points
come three at a time, so table neighbours are mostly level, and *Abstand zur
Spitze* used to tell them they were "0 Duellpunkte" apart. A gap between two
managers level on duel points is now given in **Kickbase points** — the
tie-break the table itself falls back to — and marked *duellpunktgleich*. The
headline figure does the same. And the leader's own lead is measured against
the runner-up; it used to be measured against the leader, i.e. always nought.

Four more pages join the catalogue and *Glückspilz und Pechvogel* leaves it:
the narrowest gap in the matchday table is the question a duel league answers
with its pairings instead. The opening page leads with the reader's own duel.

| Page | Misst | What it shows | Drops out when |
| ---- | ----- | ------------- | -------------- |
| **Klatsche des Spieltags** | KB-Punkte | The biggest margin of the round, winner and loser face to face | no duels |
| **Krimi** | KB-Punkte | The closest duel, and the lowest-scoring starter of the winner's eleven whose points still covered the margin — the man whose absence would actually have flipped it | the closest margin is over 25 points |
| **Losglück und Lospech** | KB-Punkte | Winners most of the field outscored, and losers who beat most of the field | neither happened |
| **Was sich bewegt hat** | Tabelle | The duel table itself — ranked by duel points with Kickbase points as the tie-break — with each row's movement beside it. It no longer needs `hhpl`: a league whose standings carry none gets the table without the arrows | fewer than two managers have duel data |

The duel league's own *Serien* page is gone, merged into the
[*Serien*](#the-pages) page every league gets: it and the classic league's
*Siegesserien* were the same page asked twice, and neither of them told the
interesting half — which run just snapped, and who snapped it.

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
| 7 | pointcast `/v1/rankings/matchday/N.json`, `/v1/matchday/N.json` | 2 | every Bundesliga scorer, with positions; the frozen forecast for *Plansoll* |
| 8 | `/v4/live/eventtypes` | cached | the event catalogue |
| 9 | `/v4/competitions/1/table`, `/v4/leagues/{l}/squad` | 2 | club names and crests, the viewer's positions |
| 10 | `/v4/leagues/{l}/managers/{u}/performance` — **one per manager** | M | every manager's points per matchday: the season pages |
| 11 | `/v4/leagues/{l}/ranking?dayNumber=…` per earlier matchday | `N` | duel streaks — **duel leagues only** |
| 12 | `/v4/leagues/{l}/managers/{u}/transfer?start=…` — per manager, paged until empty | ≥ 2·M | every completed deal with its fee: *Transferbilanz* |

Row 12 was added on 2026-12-15 for *Transferbilanz*. The activity feed (row
6) could not do it: it names managers by display name and holds no purchase
older than its own reach, and a sale is only a profit against what the player
once cost. The log is newest first and its page size is undocumented, so it is
walked until a page comes back empty. A sale of a player dealt out at league
start has no purchase to stand against and is counted in the footnote, not
booked as profit. *Kursrakete der Startelf* costs nothing: the value series
of every fielded player (row 5) is read at a second moment.

Row 10 is the **only request the second wave of pages added**; everything else
they need was already being fetched. **The third wave — the full-league
tables, the streaks, the sixteen nonsense statistics, the window's activity and
Alle Karten — added none at all**, which was the constraint it was built
under. The lineups of `N-1` and `N` were both already in hand (row 3), the
deals come out of the one activity-feed call (row 6), the counts come off the
breakdowns that were already fetched (row 4), and the duel table's running
points (`hhsp`) were already on the standings payload (row 2) and simply were
not being read. **No breakdown is fetched for a bench player**, here as
before. Two routes were available for it — one
`/ranking?dayNumber=` per matchday played (`N`, and growing all season) or one
`/performance` per manager (`M`, and not) — and the second wins by matchday 11
in a ten-manager league, is the same cache entry the manager page fills, and
carries Kickbase's own `tw` "won the matchday" flag.

A ten-manager league is roughly 260 requests. They run through a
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

### What the captured catalogue corrected

The classifier was first written against the plan's prose. Checking it title by
title against the catalogue in
[`test-data/eventtypes/`](../../test-data/eventtypes/README.md) — 169 distinct
titles — found five mistakes, every one of them silent:

| Title | Was | Is |
| ----- | --- | -- |
| `Goal Set up (Striker)` | a goal | an assist |
| `Team Goal` | a goal | the club scoring, credited to the whole eleven |
| `Own Goal forced` | an own goal | forcing one, which is a credit |
| `Left Post` / `Right Post` | unclassified | the woodwork |
| `Fouled last third` | a foul committed | being fouled |

`Shot Assist` is now its own category rather than an assist: it is a pass that
led to a *shot*, it is the commonest creative entry in the catalogue, and
counting it would have left almost nobody eligible for *Fleißbienchen*.

The same catalogue is where the **structural** entries come from — `Auf Bank`,
`Eingewechselt`, `Ausgewechselt`, `Starting 11`, `Erste Halbzeit des Spiels
beendet`. They carry `p: 0`, so `toPlayerMatchBreakdown` throws them away and
the report reads them off the raw payload first. They are what *Früh geduscht*,
*Tribünengäste*, *Joker stechen* and the half-time cut are built on, and
several of them are **German in an otherwise English catalogue** — which is the
clearest evidence yet that nothing may assume one language.

### The German catalogue, checked — and what it had been doing

`ti` is localised and the app asks for `de-DE`, so the catalogue arrives
German. Until 2026-12-15 the German needles were guesses, and one of them was
wrong in the loudest way available:

| Title | English | Was read as | Is |
| ----- | ------- | ----------- | -- |
| `Tor kassiert` | Goal conceded | **a goal** | a goal conceded |
| `Tor eingeleitet (MF)` | Goal Set up / Secondary Assist | a goal | `secondAssist`, the pass before the assist |
| `Absichtliche Vorlage (Bonus)` | Intentional Assist | a second assist | nothing — a bonus paid on top of the assist |
| `Elfmeter verwandelt` | Penalty scored | a penalty, not a goal | counted with the goals: it arrives *instead of* the goal entry |
| `Shot on goal` (English) | — | a goal | nothing |
| `Teamtor`, `Großchance kreiert/vergeben`, `Pass des Todes`, `Gewonnener Zweikampf`, `Ecke rausgeholt`, `Elfmeter rausgeholt`, `Fernschusstor (Bonus)` | | unclassified | their categories |

Every player on the pitch gets one `Tor kassiert` per goal against, so every
page that counted goals — *Torjäger*, *Zauberfüße*, *Joker stechen* — counted
the goals **against** as well, eleven times over. That is what made one
matchday look like the whole season. All 190 distinct German titles are now
paired by id with the English ones, and
[`events.test.ts`](../../src/lib/dritteHalbzeit/events.test.ts) holds the real
spellings. "Tore" everywhere means `goalsOf`: goals from play plus converted
penalties.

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
and `finale` — plus two that are navigation: `index` (*Alle Karten*) and
`lineup`, the eleven behind a row of *Hätte, hätte, Fahrradkette*. A report whose every page is its own layout is one nobody can
read at speed; what should change from page to page is the number, not where to
look for it.

**A `stat` page puts its subject on a stage** — since 2026-12-16, and in the
Vorglühen too, which draws with the same component. The face is centred, 96 px
inside a ring and a glow in the page's accent, the name under it and the big
figure under that; the block takes whatever height the lines and runners-up
leave, instead of sitting at the foot of the page under empty space. A `stat`
page without a face is its figure alone, centred the same way. It is the
`Stage` of [`StoryPage.tsx`](../../src/components/dritte/StoryPage.tsx),
shared with the [Saison-Wrapped](saison-wrapped.md)'s rankings, where it also
carries a medal.

**A `rank` page gets the stage too**, one of two ways. With a headline
`figure`, that figure is centred on it and the list follows whole. Without
one, **the list's first row goes on the stage** — face, name, its value set
large, its second line as a pill — and the list starts at the second.

Not every ordered list is a ranking, though: kick-off slots run by the clock,
duel pairings by the draw. Nothing on the page says which it is except the
**bars** — a builder that ranks draws each bar against the best, so a ranking
starts on its longest bar. `rankHero` reads exactly that: the first row is a
winner when its bar is the longest on the page. A list without bars, or one
that does not start on its longest (*Kursrakete und Absturz* when the fall was
bigger than the rise), stays a plain list; so does a first row that opens a
page of its own, which has to remain a button. A builder that knows better
sets `hero` on the page.

None of this has been looked at in a browser by the agent.

The counts on the tally pages are drawn as a **Strichliste** — four uprights and
a stroke through them, the way a German pub table keeps score of rounds. It
reads at a glance where a six-category bar chart does not, and above 25 it gives
up and prints the figure, because forty strokes is a texture rather than a
count. Lost balls get there most weekends.

Four things carry the playfulness, and each one does a job as well:

- **An emoji on an ink tile** above every title, tipped four degrees. Ten
  full-screen pages are hard to tell apart at a glance, and a glyph is the
  fastest thing on a page to recognise — it is what a reader scrubbing the
  segments navigates by. The tile is ink rather than the field, so the glyph
  keeps its contrast on all four.
- **A struck `VS` disc** between the two sides of a head-to-head, with
  hairlines running out to each face. It was a slash, which read as a fraction
  rather than as a fixture.
- **Mown stripes** across the field at 93°, at 5 % opacity — paper texture, not
  a pattern, and never parallel to anything the layout does.
- **Medals on the honours.** The first three titles of the closing page get
  🥇🥈🥉; below third there is no medal, because there is no fourth medal.

**One piece of motion per page**: the big figure counts up, through the
existing [`useCountUp`](../../src/components/matchday/useCountUp.ts). Nothing
auto-advances — a report about your own weekend is read at your own speed, so
the segments show *where you are*, not a timer running out.

### What gives way when a row runs out of width

Most rows of the report are **a face, then a figure, then a line about it** —
*Vorlagengeber · 3 Vorlagen in der Elf*, *so lange war noch niemand dran*. The
figure is short and the line about it is a sentence, so on a phone the three
of them do not always fit, and something has to give. The order is fixed, in
[`StoryParts`](../../src/components/dritte/StoryParts.tsx):

| | What happens | Why |
| --- | --- | --- |
| The **figure** | never breaks, never shrinks | it is the point of the row, and half a number is a different number |
| The **caption** under it | wraps, up to three fifths of the row | half a sentence says nothing, so it is given a second line rather than an ellipsis |
| The **name** | truncates | half a name still names somebody — *Schlotterb…* is unmistakable |
| The **avatar** | never moves | it is what the eye finds the row by |

It is held by CSS alone, with no measuring and no character counts: the
trailing column may shrink, its floor is its *min-content* width — which the
`whitespace-nowrap` figure sets — and it is capped at `max-w-[60%]`. The name
beside it truncates because it is the only thing left that can.

Captions are set `text-pretty` so a two-line wrap does not leave one word
alone on the second, and `break-words` catches the compound noun German
eventually produces that is wider than the column holding it.

## Getting through it

Long pages — a league of twelve managers, the honours, a tally with six groups
— **scroll vertically**. Only the body does: the emoji, the title and the
footnote stay where they are, so the reader's eye starts in the same place on
every page.

Two things had to be true for that to work on a phone, and neither was:

- The body was a flex box with `justify-content: flex-end`, which pins content
  to the bottom when it fits and overflows **upwards past the container's own
  start edge** when it does not — and nothing can scroll to content above its
  start. The top rows were simply gone. The bottom-weighting now lives on an
  inner box with a minimum height instead, so overflow goes downwards.
- The page turn was two invisible full-screen buttons laid over the page, and a
  finger landing on one of them could not pan the list underneath, because the
  list was not the button's scrollable ancestor. The turn now reads the tap's
  own x-coordinate off the page layer, and the two buttons survive only as
  `sr-only` controls for keyboard and screen-reader users.

| Gesture | What it does |
| ------- | ------------ |
| Tap the right two thirds | forward |
| Tap the left third | back |
| Swipe left / right | forward / back |
| → / ← | forward / back |
| Escape, or ✗ | leave |
| A row of *Alle Karten* | open that card |
| A row with a › | open the page behind it, mounted as the next page |
| The share button, top right | [hand this card over as a PNG](#teilen) |

The segments at the top are a **progress bar, not a control**. They were tap
targets, each jumping to its page; they now sit in a bar **above** the card
rather than floating over its first two centimetres, where a card's emoji,
kicker and title are and where they used to collide with them. A row of sixteen
two-pixel targets is not something anybody hits on purpose on a phone anyway,
and the way back is the left third of the screen.

The tap split is uneven on purpose: forward is what almost every tap means, so
it gets the thumb's natural landing zone.

**There is no replay button.** The last page used to float a *Nochmal* over the
honours — the one page a reader actually stops on — and the segments already do
the job: any of them jumps straight to its page, and the first one restarts the
story.

## Teilen

**Experimental, and in one commit so it can be taken out again in one.** Every
card carries a share button: one tap turns that card into a PNG and opens the
phone's native share sheet with it, so a page of the report reaches the
league's group chat without a screenshot and without the chrome in it.

| | |
| --- | --- |
| The button | [`ShareButton.tsx`](../../src/components/dritte/ShareButton.tsx) |
| The image | [`useCardImage.tsx`](../../src/components/dritte/useCardImage.tsx), [`StoryExportCard.tsx`](../../src/components/dritte/StoryExportCard.tsx) |
| The faces | [`exportImages.ts`](../../src/components/dritte/exportImages.ts), [`ExportAvatar.tsx`](../../src/components/dritte/ExportAvatar.tsx) |
| The pure parts | [`share.ts`](../../src/lib/dritteHalbzeit/share.ts), tested in [`share.test.ts`](../../src/lib/dritteHalbzeit/share.test.ts) |
| The proxy route | `/kb-cdn/` in [`nginx.conf`](../../openresty/nginx.conf) |

### What the image is

The card, and only the card: same field, same type, same numbers — **settled**,
not caught mid-count. No ✗, no progress segments, no share button, no tap
zones. A long card scrolls on screen and the image holds all of it, not the
visible third.

It is **540 × at least 960 CSS pixels at `scale: 2`** — a 1080-wide portrait
PNG, the shape every chat app expects, and the same picture whichever phone
made it. A ranking of the whole league grows past the minimum rather than
clipping; past **eighteen rows** it stops growing and the footnote says how
many are not in the picture, because a 540-wide card several thousand tall is
shown as an unreadable thumbnail. The **reader's own row is always kept**, even
when it falls outside the cut — a card that silently dropped the person sharing
it would be the one failure worth avoiding. Sixteen is the largest league
Kickbase sells, so in practice the cut only bites on the longest of the
nonsense tables. One line is added that is not on the card: *Dritte Halbzeit* on the
left, the league and the matchday on the right, inside the page's own field and
ink so it reads as part of the card rather than as a watermark.

### A second copy, not a filtered screenshot

The two ways to do this are to snapshot the node already on screen and tell the
library to skip the chrome, or to render a second copy laid out for a picture.
**This renders a copy**, and all three reasons are things the first way gets
wrong:

1. **The live card is clipped.** A long page scrolls inside a fixed-height box,
   and a snapshot of it is a snapshot of what the reader happened to be looking
   at.
2. **The live card is the phone's size.** The type scales with `vw`, so the
   same page shared from a small phone and a large one would be two different
   pictures. The three clamped sizes are now CSS variables —
   `--dh-title-size`, `--dh-figure-size`, `--dh-duo-size` — which
   `[data-dh-export]` pins to the top of each clamp.
3. **The live card is mid-animation.** The field is lifting into place and the
   big figure is counting up. `freezePage` hands the copy figures that do not
   animate, so nothing has to be timed.

The cost is one extra React render of a few dozen nodes, off-screen, once per
card. The gain is that the chrome never has to be marked or filtered, because
it is not in that tree at all.

The copy is parked at `position: fixed; left: -10000px` — **not** `display:
none` (no layout at all) and not `opacity: 0` (a computed style the clone would
faithfully copy).

### The library

[`modern-screenshot`](https://github.com/qq15725/modern-screenshot) 4.7,
imported with `await import(…)` inside the hook, so it is its own 24 kB chunk
and a reader who never opens a report never downloads it. It was picked over
`html-to-image` — the same `foreignObject` technique, from which it is a
rewrite — for `scale`, for `fetchFn`, and for being the one of the two still
being fixed. Both copy *computed* styles onto the clone, which is what makes
this app's `oklch()` colours, `var(--dh-*)` variables and radial-gradient
floodlight survive the trip.

**Fonts are switched off** (`font: false`), and that is correct rather than a
shortcut: this app ships **no** `@font-face` at all. `--font-sans` is
`'Inter var', 'Inter', ui-sans-serif, system-ui, …` — Inter where the device
has it, the system sans otherwise — and a clone inherits exactly that. Left on,
the library would walk every stylesheet hunting fonts that are not there. **If
a web font is ever added to the app, this line has to come out**, or shared
cards will fall back to the system sans.

### The CDN problem

`https://kickbase.b-cdn.net` **sends no `Access-Control-Allow-Origin`** —
verified 2026-12-04 against a real crest: `HTTP 200`, `content-type: image/png`,
no CORS header of any kind. That costs nothing while a portrait is merely
displayed, and it is fatal the moment the card becomes a PNG: the fetch is
refused and an image drawn from it taints the canvas so it cannot be read back.

So there is a second location on the proxy, `/kb-cdn/`, forwarding to the CDN
with the same CORS treatment as `/kb-api/` and the opposite caching — `public,
max-age=2592000, immutable`, because those paths are content-hashed. It takes
GET and HEAD and nothing else, and it strips `Authorization` and `Cookie` on
the way out, because nothing there is per-user.

**On screen the faces still come straight from the CDN.** The proxy route is
used by the export and by nothing else, so it carries a dozen images per shared
card rather than every avatar of every session. Locally the URL is derived:
`VITE_API_BASE_URL` ending in `/kb-api` means the CDN proxy is its sibling
`/kb-cdn`. `VITE_CDN_EXPORT_BASE_URL` overrides that, and the Pages deploy sets
it as a secret because the production proxy's API prefix is `/api`; see
[Configuration](../infrastructure.md#configuration).

Every image is fetched **before** the copy is rendered and handed to it as a
`data:` URL, so the library never fetches anything and there is no cross-origin
pixel in the tree when the canvas is read. **A face that cannot be fetched is
not an error**: it is simply missing from the map, and `ExportAvatar` draws the
initials — the same fallback [`Avatar`](../../src/components/ui/Avatar.tsx)
uses on screen, spelled out again because Radix's appears on an `error` event,
a frame or two after the snapshot would have been taken. The card still becomes
a PNG, with one circle of initials in it.

### Why the image is made before it is asked for

iOS opens a share sheet only inside the **user activation** of the tap that
asked for it, and that activation does not survive an `await` — which rendering
a card to a canvas certainly is. So the PNG is made while the reader is still
looking at the card, 700 ms after it settles, and the tap does nothing but hand
over a `File` that already exists.

The delay is not about the count-up — `freezePage` has already dealt with that.
It is that a reader tapping through sixteen pages to find the one they want would
otherwise start ten exports, each fetching a dozen portraits.

A tap on a button that is **not** ready does not fail and does not queue: the
spinner is already saying what is happening, and the share goes on the next
tap. Queueing would open a sheet seconds after the gesture that asked for
it — on iOS, not at all.

### The three ways out

| | When | What the reader is told |
| --- | --- | --- |
| `navigator.share({ files })` | `navigator.canShare({ files })` says yes | nothing — the sheet is its own feedback |
| Clipboard | no file sharing, but `ClipboardItem` and `clipboard.write` | *Bild in die Zwischenablage kopiert* |
| Download | neither | *Bild gespeichert* |

A **cancelled** share sheet is not an error and shows nothing (`AbortError`). A
sheet that *refuses* the file — some Android builds do, for a type they have no
target for — falls through to the clipboard and then to the download. A render
that failed outright says *Bild konnte nicht erstellt werden*, and the next tap
tries again.

The file is named for what it is:
`dritte-halbzeit-sunday-league-11-spieltag-held-und-depp.png`. A reader who
shares three cards of one weekend gets three names, where a phone handed
`image.png` twice quietly keeps one.

### The button

Top right, 44 px, in the player's **chrome** bar, immediately left of the ✗.
It began bottom right, floating, where a thumb already is — and there it sat
on top of the last line of the card, which is usually the line the card was
built around. Up in the bar it is in the same place on every page, it costs
the card no layout, and the row was already reserved space. Being a *sibling*
of the tap layer rather than a child of it is what keeps a tap on it from
turning the page, and being outside the exported copy is why it is not in the
picture. Its label is `Karte teilen`.

The confirmation line is the one piece that stays floating: it is a sentence,
not an icon, so it hangs centred just under the chrome bar and fades after a
couple of seconds.

## Swiping between matchdays

**Everything below the picker turns with a swipe**, the same
[`SwipePager`](../../src/components/ui/SwipePager.tsx) as on
[Spieltag](matchday.md) and [Matchcenter](matchcenter.md). The picker stays outside the
pager as a sibling, so the heading names the new matchday while the cards
slide; its arrows and its list go through the pager's `turn()`, so a tap and a
swipe animate the same way. The neighbour that comes in under the thumb is the
same card for that matchday, drawn without anything running.

**A swipe selects the matchday and nothing else.** It goes through the same
`selectDay` as the picker, which stops a running report —
it never starts a story. The swipe belongs to the page; inside a story the
player's own swipe turns its pages, and the story is a full-screen dialog over
the pager, so the two never compete.

## The running state is not in the URL

Whether the report is running is **component state** — the matchday it was
started on — exactly like the [Saison-Wrapped](saison-wrapped.md)'s. A refresh
lands on the picker with nothing fetched, and the reader presses the button
again: the report costs about two hundred requests, and a reload is not a
request for them. (It used to be `&play=1` in the query string, which replayed
the whole fan-out on every refresh.) Closing the story clears it, and so does
stepping the picker — a different matchday is a different report.

The [feed's companion row](events.md#the-dritte-halbzeit-row) still opens the
report at once, because tapping it already is the button. It passes one-shot
navigation state,
[`START_ON_ARRIVAL`](../../src/lib/story/useStartOnArrival.ts), which the page
reads on mount and then wipes from the history entry — browsers keep
`history.state` across a reload, so leaving it there would be `?play=1` again.
The report's Vorglühen card opens the [Vorglühen](vorgluehen.md) the same
way.

## States

| State | What shows |
| ----- | ---------- |
| Schedule loading | the picker's own placeholder |
| Matchday not closed | the card, with a disabled button and the date it opens |
| Fetching | a percentage, a bar, and *n von m Abfragen* — seconds, not milliseconds, so a spinner would be the wrong shape |
| Standings failed | the app's `ErrorState` with a retry |
| One breakdown failed | nothing: that page drops out, the report plays |
| Ready | the story opens by itself — the reader already tapped |
| Season card, no matchday closed yet | its button disabled, with the date of the first final whistle |
| Season card, running | the same progress card in its place, counting the season's requests |

## Offen

- **When the report should unlock.** It unlocks at the final whistle, as the
  plan proposed. The alternative is waiting for Kickbase's Monday scoring entry
  in the feed, which is tidier but a day and a half later. Andreas' call.
- **The duel pages, and the duel-points ranking, need a look at a real duel
  league** before they can be trusted — see the note above. The new piece is
  `hhsp` on `/ranking?dayNumber=N`: it is read as *the running duel total
  after matchday N*, by analogy with `sp`, and that reading has not been seen.
  If it turns out to be the total *before* the matchday instead, the table on
  *Was sich bewegt hat* and the gap on *Abstand zur Spitze* are a matchday
  stale and nothing else breaks.
- **The whole report was run against a live league on 2026-12-15** — a
  classic league of five, matchdays 6, 7 and 12 — and the counts are those of
  one matchday. Still unseen: a **duel** league (the account has none), so
  the duel honours and the *duellpunktgleich* gaps are unit-tested only.
- **Hätte, hätte, Fahrradkette has not been run against a live league**, and
  neither the card nor the tap has been seen in a browser: the agent token had
  expired and Andreas chose to skip the live run. It is unit-tested
  ([`perfekteElf.test.ts`](../../src/lib/dritteHalbzeit/perfekteElf.test.ts),
  [`StoryPlayer.test.tsx`](../../src/components/dritte/StoryPlayer.test.tsx)).
  The two things to look at first: how many managers survive the
  *no scorer without a position* rule on a past matchday — the pointcast file
  lists only the top 100 per position, so a bench man on a few points may be
  unplaceable — and whether `mdp` equals the eleven's points less the
  empty-slot penalty, which the gap assumes.
- **Positions on a past matchday.** `teamcenter` drops `pos`, pointcast lists
  only players who scored, so a league with many unused starters falls under
  the 70 % the line pages need and gets none of the four.
- *(Older note, kept for the parts still true.)* The token
  in the agent container expired on 2026-09-10 and was still expired when
  these pages were built, so every one of them was written against the
  captured catalogue and the fixtures, not against a weekend. The half-time
  cut, the substitution facts and the structural titles are the parts most
  worth checking first.
- **`Penalty saved` without the `(GK)` suffix** is ambiguous: it is probably
  the *taker's* penalty being saved, which would make it a miss rather than a
  save. It is currently counted as a save. One live matchday with a saved
  penalty settles it.
- **Nothing about the share button has been seen on a real phone.** It was
  built in an agent container with no Docker and no working API token, so the
  proxy could not be started and no report could be opened. The pure parts are
  unit-tested and the app typechecks, lints and builds; the picture itself —
  what the PNG actually looks like, whether the emoji tile survives the
  `foreignObject` trip, whether iOS opens the sheet from the prepared file —
  has been reasoned about and not looked at. First things to check: a card
  with portraits on it, a long card that scrolls, and the sheet on an iPhone.
- **Emoji in an exported card.** The tile above every title is a system emoji,
  and a browser rasterising an SVG `foreignObject` does not always render
  colour emoji the way it does on the page. If they come out blank or
  monochrome, the fix is to draw the glyph to a canvas and inline it as an
  image, not to drop the tile.
- **The third wave was not run against the live API either**, for the same
  reason: no valid token. The sixteen nonsense statistics in particular lean on
  the structural entries (`cameOnAsSub`, `leftAtMinute`, `didPlay`) for the
  substitution and minute tables, and those are the parts of the breakdown this
  repo has reasoned about most and observed least. A single real matchday would
  settle all three at once.
- **`Alle Karten` has not been seen on a phone.** At sixteen story pages a
  league with busy breakdowns can drop thirty-odd, which is a long scrolling
  list of buttons inside a layer that also interprets taps and swipes. The row
  stops the click from reaching the tap layer; whether a *drag* that starts on
  a row scrolls the list rather than turning the page is the thing to check.
- **Leagues above five managers, and matchdays older than 92 days**, are
  untested. The market-value series is fetched over 365 days (the app's
  existing window), so an old matchday should resolve, but it has not been
  seen.
